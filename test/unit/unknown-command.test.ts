import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { defineCommand, defineCommandGroup, type AnyCommandContext, type GlobalHooks } from "../../src/index.ts";
import {
	chatInputInteraction,
	messageCommandInteraction,
	subcommandInteraction,
	userCommandInteraction,
} from "../fixtures/interactions.ts";
import { createTestBot } from "../fixtures/test-bot.ts";

const unknown = {
	"slash command": chatInputInteraction("gone"),
	"subcommand of a known group": subcommandInteraction("mod", "gone"),
	"user command": userCommandInteraction("gone", "7"),
	"message command": messageCommandInteraction("gone", "8"),
};

function botWith(hooks: GlobalHooks) {
	const handler = mock.fn();
	const known = defineCommand({ data: { name: "known", description: "d" }, handler });
	const group = defineCommandGroup({ data: { name: "mod", description: "d" }, subcommands: [known] });
	return { handler, ...createTestBot({ commands: [known, group], hooks }) };
}

describe("onUnknownCommand", () => {
	for (const [kind, interaction] of Object.entries(unknown)) {
		it(`can respond to an unknown ${kind}`, async () => {
			const onUnknownCommand = mock.fn((ctx: AnyCommandContext) => ctx.reply({ content: "Unknown command." }));
			const { api, interact } = botWith({ onUnknownCommand });

			await interact(interaction);

			assert.strictEqual(onUnknownCommand.mock.calls[0]?.arguments[0].interaction, interaction);
			assert.deepStrictEqual(
				api.interactions.reply.mock.calls.map((call) => call.arguments),
				[[interaction.id, interaction.token, { content: "Unknown command." }]],
			);
		});
	}

	it("does not run for known commands", async () => {
		const onUnknownCommand = mock.fn();
		const { handler, interact } = botWith({ onUnknownCommand });

		await interact(chatInputInteraction("known"));
		await interact(subcommandInteraction("mod", "known"));

		assert.strictEqual(handler.mock.callCount(), 2);
		assert.strictEqual(onUnknownCommand.mock.callCount(), 0);
	});

	it("does not run when beforeInteraction cancels", async () => {
		const onUnknownCommand = mock.fn();
		const { interact } = botWith({ beforeInteraction: () => false, onUnknownCommand });

		await interact(unknown["slash command"]);

		assert.strictEqual(onUnknownCommand.mock.callCount(), 0);
	});

	it("passes its errors to onError, and runs no command hooks", async () => {
		const error = new Error("boom");
		const onError = mock.fn((_ctx: unknown, _error: unknown) => false);
		const commandHook = mock.fn();
		const { interact } = botWith({
			beforeCommand: commandHook,
			afterCommand: commandHook,
			onError,
			onUnknownCommand() {
				throw error;
			},
		});

		await interact(unknown["slash command"]);

		assert.strictEqual(onError.mock.calls[0]?.arguments[1], error);
		assert.strictEqual(commandHook.mock.callCount(), 0);
	});

	it("leaves other interaction hooks alone when it is not set", async () => {
		const beforeInteraction = mock.fn();
		const { interact } = botWith({ beforeInteraction });

		for (const interaction of Object.values(unknown)) await interact(interaction);

		assert.strictEqual(beforeInteraction.mock.callCount(), 0);
	});
});
