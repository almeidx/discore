import type { CreateInteractionResponseOptions } from "@discordjs/core";
import { MessageFlags } from "discord-api-types/v10";
import type { AnyInteractionContext, GlobalHooks, InteractionErrorResult, MaybePromise } from "../hooks.ts";
import { throwCollected } from "../throw-collected.ts";
import type { InteractionContext } from "./context.ts";

export type ErrorResponseOption =
	| CreateInteractionResponseOptions
	| ((ctx: InteractionContext, error: unknown) => CreateInteractionResponseOptions)
	| null
	| undefined;

const defaultErrorResponse: CreateInteractionResponseOptions = {
	content: "Something went wrong.",
	flags: MessageFlags.Ephemeral,
};

export async function sendErrorResponse(
	option: ErrorResponseOption,
	ctx: InteractionContext,
	error: unknown,
): Promise<void> {
	const response = option === undefined ? defaultErrorResponse : option;
	if (response === null) return;
	await ctx.reply(typeof response === "function" ? response(ctx, error) : response);
}

/** One level of handler hooks below the global hooks; levels are ordered outermost to innermost (handler). */
export interface HookLayer<TContext> {
	before?: ((ctx: TContext) => MaybePromise<boolean | void>) | undefined;
	after?: ((ctx: TContext) => MaybePromise<void>) | undefined;
	onError?: ((ctx: TContext, error: unknown) => MaybePromise<InteractionErrorResult>) | undefined;
}

/**
 * Runs an interaction handler between the global interaction hooks.
 * `before` hooks run outermost first and cancel on `false`; `onError` hooks run innermost first, then the
 * global `onError`, and suppress the error on `false`; otherwise `respondToError` answers the user and the
 * error is rethrown, unless a hook returned `"respond"`. A throwing `after` hook does not stop the remaining
 * ones. Errors are thrown once all hooks have run, as an `AggregateError` when there are several: the rethrown
 * error first, if any, then those of the `after` hooks.
 */
export async function runInteraction<TContext extends AnyInteractionContext>(
	ctx: TContext,
	hooks: GlobalHooks,
	layers: readonly (HookLayer<TContext> | undefined)[],
	handler: () => MaybePromise<void>,
	respondToError: (error: unknown) => Promise<void>,
): Promise<void> {
	if (hooks.beforeInteraction && (await hooks.beforeInteraction(ctx)) === false) return;

	const innermostFirst = layers.toReversed();
	const errors: unknown[] = [];
	let handlerRan = false;

	try {
		try {
			for (const layer of layers) {
				if (layer?.before && (await layer.before(ctx)) === false) return;
			}
			handlerRan = true;
			await handler();
		} catch (error) {
			let result: InteractionErrorResult = undefined;
			for (const layer of [...innermostFirst, hooks]) {
				if (!layer?.onError) continue;
				result = await layer.onError(ctx, error);
				if (result === false) return;
				if (result === "respond") break;
			}
			try {
				await respondToError(error);
			} catch {
				// the handler's error is what gets rethrown or was handled; a failed fallback response is secondary
			}
			if (result !== "respond") throw error;
		}
	} catch (error) {
		errors.push(error);
	} finally {
		if (handlerRan) {
			for (const layer of innermostFirst) {
				try {
					await layer?.after?.(ctx);
				} catch (error) {
					errors.push(error);
				}
			}
		}
		try {
			await hooks.afterInteraction?.(ctx);
		} catch (error) {
			errors.push(error);
		}
		throwCollected(errors, "Interaction failed");
	}
}
