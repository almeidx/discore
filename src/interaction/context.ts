import type {
	CreateInteractionDeferResponseOptions,
	CreateInteractionFollowUpResponseOptions,
	CreateInteractionResponseOptions,
	CreateModalResponseOptions,
	EditInteractionResponseOptions,
} from "@discordjs/core";
import {
	MessageFlags,
	type APIInteraction,
	type APIMessage,
	type RESTPostAPIInteractionCallbackWithResponseResult,
} from "discord-api-types/v10";
import { createBaseContext, type BaseContext } from "../base-context.ts";
import type { Bot } from "../bot.ts";

export type InteractionCallbackResponse = RESTPostAPIInteractionCallbackWithResponseResult;

export interface InteractionContext extends BaseContext {
	interaction: APIInteraction;
	replied: boolean;
	deferred: boolean;
	/**
	 * Sends the initial response, or the answer to `defer()`, whose visibility it then keeps. Once the interaction has
	 * been answered, sends a follow-up message.
	 */
	reply(data: CreateInteractionResponseOptions): Promise<void>;
	defer(data: CreateInteractionDeferResponseOptions & { with_response: true }): Promise<InteractionCallbackResponse>;
	defer(data?: CreateInteractionDeferResponseOptions & { with_response?: false }): Promise<undefined>;
	defer(data?: CreateInteractionDeferResponseOptions): Promise<InteractionCallbackResponse | undefined>;
	followUp(data: CreateInteractionFollowUpResponseOptions): Promise<APIMessage>;
	editReply(data: EditInteractionResponseOptions): Promise<APIMessage>;
	deleteReply(): Promise<void>;
	fetchReply(): Promise<APIMessage>;
	showModal(data: CreateModalResponseOptions): Promise<void>;
}

/** `loading`: after `defer()`, until a message replaces the loading state. `deferred`: afterwards, or after `deferUpdate()`. */
type ResponseState = "unacknowledged" | "responded" | "loading" | "deferred";

const EDITABLE_FLAGS = MessageFlags.SuppressEmbeds | MessageFlags.IsComponentsV2;

/**
 * Sends the interaction's initial response, entering `state` before the request is sent. Throws if
 * the interaction was already acknowledged; rolls back to unacknowledged if the request fails.
 */
export type Acknowledge = <T>(
	method: string,
	state: Exclude<ResponseState, "unacknowledged">,
	send: () => Promise<T>,
) => Promise<T>;

export interface ManagedInteractionContext {
	context: InteractionContext;
	acknowledge: Acknowledge;
}

export function createInteractionContext(bot: Bot, interaction: APIInteraction): ManagedInteractionContext {
	const { api } = bot;
	let responseState: ResponseState = "unacknowledged";
	/** Settles with the request that answers `defer()`, while it is in flight. Never rejects. */
	let answering: Promise<void> | undefined;

	const acknowledge: Acknowledge = async (method, state, send) => {
		if (responseState !== "unacknowledged") {
			throw new Error(`Interaction was already acknowledged; ${method}() must be the first response`);
		}
		responseState = state;
		try {
			return await send();
		} catch (error) {
			responseState = "unacknowledged";
			throw error;
		}
	};

	/** Sends a request that replaces the loading state, if there is one. If it fails, the loading state is still there. */
	async function answer<T>(send: () => Promise<T>): Promise<T> {
		if (responseState !== "loading") return send();

		responseState = "deferred";
		const { promise, resolve } = Promise.withResolvers<void>();
		answering = promise;
		try {
			return await send();
		} catch (error) {
			// A failed deferral may have reset the state in the meantime.
			if (responseState === "deferred") responseState = "loading";
			throw error;
		} finally {
			answering = undefined;
			resolve();
		}
	}

	async function followUp(data: CreateInteractionFollowUpResponseOptions): Promise<APIMessage> {
		// Discord would let a follow-up that overtakes the answer take its place.
		while (answering) await answering;
		return answer(() => api.interactions.followUp(interaction.application_id, interaction.token, data));
	}

	async function defer(
		data: CreateInteractionDeferResponseOptions & { with_response: true },
	): Promise<InteractionCallbackResponse>;
	async function defer(data?: CreateInteractionDeferResponseOptions & { with_response?: false }): Promise<undefined>;
	async function defer(data?: CreateInteractionDeferResponseOptions): Promise<InteractionCallbackResponse | undefined>;
	async function defer(data?: CreateInteractionDeferResponseOptions): Promise<InteractionCallbackResponse | undefined> {
		return acknowledge("defer", "loading", () => api.interactions.defer(interaction.id, interaction.token, data));
	}

	const context: InteractionContext = {
		...createBaseContext(bot),
		interaction,

		get replied() {
			return responseState !== "unacknowledged";
		},

		get deferred() {
			return responseState === "loading" || responseState === "deferred";
		},

		async reply(data: CreateInteractionResponseOptions): Promise<void> {
			while (answering) await answering;
			switch (responseState) {
				case "unacknowledged":
					await acknowledge("reply", "responded", () =>
						api.interactions.reply(interaction.id, interaction.token, data),
					);
					break;
				case "loading":
					await answer(() =>
						api.interactions.editReply(interaction.application_id, interaction.token, toEditOptions(data)),
					);
					break;
				case "responded":
				case "deferred":
					await followUp(data);
					break;
			}
		},

		defer,

		followUp,

		async editReply(data: EditInteractionResponseOptions): Promise<APIMessage> {
			return answer(() => api.interactions.editReply(interaction.application_id, interaction.token, data));
		},

		async deleteReply(): Promise<void> {
			await answer(() => api.interactions.deleteReply(interaction.application_id, interaction.token));
		},

		async fetchReply(): Promise<APIMessage> {
			return api.interactions.getOriginalReply(interaction.application_id, interaction.token);
		},

		async showModal(data: CreateModalResponseOptions): Promise<void> {
			await acknowledge("showModal", "responded", () =>
				api.interactions.createModal(interaction.id, interaction.token, data),
			);
		},
	};

	return { context, acknowledge };
}

/** Leaves out what only a new message can have. */
function toEditOptions({
	flags = 0,
	tts: _tts,
	with_response: _withResponse,
	...data
}: CreateInteractionResponseOptions): EditInteractionResponseOptions {
	const editableFlags = flags & EDITABLE_FLAGS;
	return editableFlags ? { ...data, flags: editableFlags } : data;
}
