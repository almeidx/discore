import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	defineButton,
	defineCommand,
	defineCommandGroup,
	type AnyInteractionContext,
	type CommandContext,
	type CommandHooks,
	type GlobalHooks,
} from "../../src/index.ts";
import { buttonInteraction, chatInputInteraction, subcommandInteraction } from "../fixtures/interactions.ts";
import { createTestBot } from "../fixtures/test-bot.ts";

type Layer = "global" | "group" | "command";

/** What a layer's hooks return, or throw when given an `Error`. */
interface LayerResults {
	before?: false | Error;
	onError?: false | "respond" | Error;
	after?: Error;
}

function returnOrThrow<T>(result: T | Error): T {
	if (result instanceof Error) throw result;
	return result;
}

function recordingHooks(layer: Layer, order: string[], results: LayerResults = {}) {
	return {
		beforeCommand: () => {
			order.push(`${layer} before`);
			return returnOrThrow(results.before);
		},
		afterCommand: async () => {
			order.push(`${layer} after`);
			if (results.after) throw results.after;
		},
		onError: () => {
			order.push(`${layer} onError`);
			return returnOrThrow(results.onError);
		},
	};
}

/** A bot with one subcommand ("manage run") whose global, group and command layers all record their hooks. */
function createLayeredBot(options: {
	results?: Partial<Record<Layer, LayerResults>>;
	beforeInteraction?: GlobalHooks["beforeInteraction"];
	handlerError?: Error;
	afterInteractionError?: Error;
}) {
	const order: string[] = [];
	const results = options.results ?? {};
	const run = defineCommand({
		data: { name: "run", description: "d" },
		hooks: recordingHooks("command", order, results.command),
		handler: () => {
			order.push("handler");
			if (options.handlerError) throw options.handlerError;
		},
	});
	const group = defineCommandGroup({
		data: { name: "manage", description: "d" },
		hooks: recordingHooks("group", order, results.group),
		subcommands: [run],
	});
	const testBot = createTestBot({
		commands: [group],
		hooks: {
			...recordingHooks("global", order, results.global),
			beforeInteraction:
				options.beforeInteraction ??
				(() => {
					order.push("beforeInteraction");
				}),
			afterInteraction: async () => {
				order.push("afterInteraction");
				if (options.afterInteractionError) throw options.afterInteractionError;
			},
		},
	});
	testBot.api.interactions.reply.mock.mockImplementation(async () => {
		order.push("error response");
	});
	return { ...testBot, order, run: () => testBot.interact(subcommandInteraction("manage", "run")) };
}

it("starts a handler without before hooks in the same tick as the dispatch", async () => {
	let started = false;
	const button = defineButton({
		customId: "x",
		handler: () => {
			started = true;
		},
	});
	const { interact } = createTestBot({ interactions: [button] });

	const settled = interact(buttonInteraction("x"));

	assert.strictEqual(started, true);
	await settled;
});

describe("command hooks", () => {
	it("runs before hooks global → group → command and after hooks command → group → global", async () => {
		const { order, run } = createLayeredBot({});

		await run();

		assert.deepStrictEqual(order, [
			"beforeInteraction",
			"global before",
			"group before",
			"command before",
			"handler",
			"command after",
			"group after",
			"global after",
			"afterInteraction",
		]);
	});

	it("composes global and command hooks for a command outside a group", async () => {
		const order: string[] = [];
		const command = defineCommand({
			data: { name: "ping", description: "d" },
			hooks: recordingHooks("command", order),
			handler: () => {
				order.push("handler");
			},
		});
		const { interact } = createTestBot({ commands: [command], hooks: recordingHooks("global", order) });

		await interact(chatInputInteraction("ping"));

		assert.deepStrictEqual(order, ["global before", "command before", "handler", "command after", "global after"]);
	});

	it("passes the handler's context to every hook", async () => {
		const seen = new Map<string, AnyInteractionContext>();
		const record =
			(name: string) =>
			(ctx: AnyInteractionContext): void => {
				seen.set(name, ctx);
			};
		const layerHooks = (layer: Layer): Pick<CommandHooks, "beforeCommand" | "afterCommand"> => ({
			beforeCommand: record(`${layer} before`),
			afterCommand: record(`${layer} after`),
		});
		let handlerContext: CommandContext | undefined;
		const run = defineCommand({
			data: { name: "run", description: "d" },
			hooks: layerHooks("command"),
			handler: (ctx) => {
				handlerContext = ctx;
			},
		});
		const group = defineCommandGroup({
			data: { name: "manage", description: "d" },
			hooks: layerHooks("group"),
			subcommands: [run],
		});
		const { interact } = createTestBot({
			commands: [group],
			hooks: {
				...layerHooks("global"),
				beforeInteraction: record("beforeInteraction"),
				afterInteraction: record("afterInteraction"),
			},
		});

		await interact(subcommandInteraction("manage", "run"));

		assert.ok(handlerContext);
		assert.strictEqual(seen.size, 8);
		for (const [name, ctx] of seen) assert.strictEqual(ctx, handlerContext, name);
	});

	for (const cancelling of ["global", "group", "command"] as const) {
		it(`${cancelling} beforeCommand returning false skips later before hooks, the handler and every afterCommand`, async () => {
			const { order, run } = createLayeredBot({ results: { [cancelling]: { before: false } } });

			await run();

			const befores = ["global before", "group before", "command before"];
			assert.deepStrictEqual(order, [
				"beforeInteraction",
				...befores.slice(0, befores.indexOf(`${cancelling} before`) + 1),
				"afterInteraction",
			]);
		});
	}

	it("beforeInteraction returning false skips command hooks, the handler and afterInteraction", async () => {
		const { order, run } = createLayeredBot({ beforeInteraction: () => false });

		await run();

		assert.deepStrictEqual(order, []);
	});

	it("runs onError command → group → global, responds, runs after hooks, then rethrows", async () => {
		const { order, run } = createLayeredBot({ handlerError: new Error("boom") });

		await assert.rejects(run(), { message: "boom" });

		assert.deepStrictEqual(order, [
			"beforeInteraction",
			"global before",
			"group before",
			"command before",
			"handler",
			"command onError",
			"group onError",
			"global onError",
			"error response",
			"command after",
			"group after",
			"global after",
			"afterInteraction",
		]);
	});

	for (const throwing of ["command", "group", "global"] as const) {
		it(`runs the remaining after hooks and afterInteraction when the ${throwing} afterCommand throws`, async () => {
			const afterError = new Error("after failed");
			const { order, run } = createLayeredBot({ results: { [throwing]: { after: afterError } } });

			await assert.rejects(run(), (thrown) => thrown === afterError);

			assert.deepStrictEqual(order.slice(order.indexOf("handler") + 1), [
				"command after",
				"group after",
				"global after",
				"afterInteraction",
			]);
		});
	}

	it("rejects with the handler's error followed by every after hook error", async () => {
		const handlerError = new Error("handler failed");
		const commandError = new Error("command after failed");
		const interactionError = new Error("afterInteraction failed");
		const { run } = createLayeredBot({
			handlerError,
			results: { command: { after: commandError } },
			afterInteractionError: interactionError,
		});

		await assert.rejects(run(), (error) => {
			assert.ok(error instanceof AggregateError);
			assert.strictEqual(error.errors.length, 3);
			assert.strictEqual(error.errors[0], handlerError);
			assert.strictEqual(error.errors[1], commandError);
			assert.strictEqual(error.errors[2], interactionError);
			return true;
		});
	});

	it("rejects with only the after hook error when onError suppressed the handler's error", async () => {
		const afterError = new Error("after failed");
		const { run } = createLayeredBot({
			handlerError: new Error("handler failed"),
			results: { command: { onError: false, after: afterError } },
		});

		await assert.rejects(run(), (thrown) => thrown === afterError);
	});

	it("sends a beforeCommand error through onError and the error response, skipping the handler and every afterCommand", async () => {
		const error = new Error("before failed");
		const { order, run } = createLayeredBot({ results: { group: { before: error } } });

		await assert.rejects(run(), (thrown) => thrown === error);

		assert.deepStrictEqual(order, [
			"beforeInteraction",
			"global before",
			"group before",
			"command onError",
			"group onError",
			"global onError",
			"error response",
			"afterInteraction",
		]);
	});

	it("does not run the handler when onError suppresses a beforeCommand error", async () => {
		const { order, run } = createLayeredBot({
			results: { global: { before: new Error("before failed") }, command: { onError: false } },
		});

		await run();

		assert.deepStrictEqual(order, ["beforeInteraction", "global before", "command onError", "afterInteraction"]);
	});

	it("rethrows an onError hook's own error, skipping later onError hooks and the error response but not after hooks", async () => {
		const error = new Error("onError failed");
		const { order, run } = createLayeredBot({
			handlerError: new Error("boom"),
			results: { command: { onError: error } },
		});

		await assert.rejects(run(), (thrown) => thrown === error);

		assert.deepStrictEqual(order, [
			"beforeInteraction",
			"global before",
			"group before",
			"command before",
			"handler",
			"command onError",
			"command after",
			"group after",
			"global after",
			"afterInteraction",
		]);
	});

	it("passes the context and the thrown error to onError", async () => {
		const error = new Error("boom");
		const received: unknown[][] = [];
		let handlerContext: CommandContext | undefined;
		const command = defineCommand({
			data: { name: "ping", description: "d" },
			hooks: { onError: (...args) => void received.push(args) },
			handler: (ctx) => {
				handlerContext = ctx;
				throw error;
			},
		});
		const { interact } = createTestBot({
			commands: [command],
			hooks: { onError: (...args) => void received.push(args) },
		});

		await assert.rejects(interact(chatInputInteraction("ping")), error);

		assert.ok(handlerContext);
		assert.deepStrictEqual(received, [
			[handlerContext, error],
			[handlerContext, error],
		]);
	});

	for (const suppressing of ["command", "group", "global"] as const) {
		it(`${suppressing} onError returning false stops later onError hooks, the error response and the rethrow`, async () => {
			const { order, api, run } = createLayeredBot({
				handlerError: new Error("boom"),
				results: { [suppressing]: { onError: false } },
			});

			await run();

			const onErrors = ["command onError", "group onError", "global onError"];
			assert.deepStrictEqual(order, [
				"beforeInteraction",
				"global before",
				"group before",
				"command before",
				"handler",
				...onErrors.slice(0, onErrors.indexOf(`${suppressing} onError`) + 1),
				"command after",
				"group after",
				"global after",
				"afterInteraction",
			]);
			assert.strictEqual(api.interactions.reply.mock.callCount(), 0);
		});

		it(`${suppressing} onError returning "respond" stops later onError hooks and the rethrow, but not the error response`, async () => {
			const { order, run } = createLayeredBot({
				handlerError: new Error("boom"),
				results: { [suppressing]: { onError: "respond" } },
			});

			await run();

			const onErrors = ["command onError", "group onError", "global onError"];
			assert.deepStrictEqual(order.slice(order.indexOf("handler") + 1), [
				...onErrors.slice(0, onErrors.indexOf(`${suppressing} onError`) + 1),
				"error response",
				"command after",
				"group after",
				"global after",
				"afterInteraction",
			]);
		});
	}
});
