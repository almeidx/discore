# @almeidx/discore

A lightweight, functional Discord bot framework built on [`@discordjs/core`](https://github.com/discordjs/discord.js/tree/main/packages/core).

## Features

- **Functional API** — No classes, just functions. `defineCommand`, `defineEvent`, `defineButton`, etc.
- **Type-safe options** — Command options inferred from definitions. `ctx.options.user` is typed automatically.
- **Component routing** — Regex-based `customId` matching with named capture groups as `ctx.params`.
- **Collectors** — `awaitComponent` and `awaitModal` (single, Promise-based) and `collectComponents` (async iterator).
- **Hooks** — Per-command and global `beforeCommand`/`afterCommand`/`onError` hooks; per-definition `onError` on components, events, and autocomplete.
- **Bot access** — Every handler and hook context exposes its owning `Bot` as `ctx.bot`.
- **Command publishing** — `publishCommands` maps definitions to the Discord API format.

## Requirements

- Node.js >= 22.19.0
- `@discordjs/core` >= 3.0.0-dev

## Install

```sh
npm install @almeidx/discore @discordjs/collection@dev @discordjs/core@dev @discordjs/rest@dev @discordjs/ws@dev discord-api-types
```

## Quick start

```ts
import { createBot, defineCommand, publishCommands } from "@almeidx/discore";
import { REST } from "@discordjs/rest";
import { WebSocketManager } from "@discordjs/ws";
import { GatewayIntentBits } from "discord-api-types/v10";

const token = process.env.DISCORD_TOKEN!;

const ping = defineCommand({
	data: {
		name: "ping",
		description: "Pong!",
	},
	handler: async (ctx) => {
		await ctx.reply({ content: "Pong!" });
	},
});

const rest = new REST().setToken(token);
const gateway = new WebSocketManager({ token, intents: GatewayIntentBits.Guilds });

const bot = createBot({ rest, gateway, commands: [ping] });
await publishCommands({ api: bot.api, applicationId: process.env.DISCORD_APP_ID!, commands: [ping] });
await gateway.connect({ gatewayInformation: await bot.api.gateway.getBot() });
```

## Interaction callback responses

Pass `with_response: true` to `defer` when the handler needs Discord's interaction callback response. It does not
include the loading message, only its id. Use `ctx.fetchReply()` for the message itself.

```ts
const response = await ctx.defer({ with_response: true });
const messageId = response.interaction.response_message_id;
```

Without `with_response: true`, `defer` resolves to `undefined`.

After `defer`, the first `reply` edits the loading message, which stays ephemeral or public as deferred. Later replies
are follow-up messages.

## Bot access

Every context exposes the exact `Bot` instance returned by `createBot()`. This includes command, component,
modal, autocomplete, collector, event, and hook contexts.

```ts
const ping = ctx.bot.ping;
const commands = ctx.bot.commands;
```

The existing `ctx.api` and `ctx.gateway` properties remain available.

`bot.client` is a `@discordjs/core` `Client` on the same gateway, for requests that go through it:

```ts
const { members } = await ctx.bot.client.requestGuildMembers({ guild_id: guildId, user_ids: userIds });
```

## Command publishing

`bot.publishCommands(applicationId)` publishes every command of the bot globally. Pass `{ guildId }` to publish them to one guild instead.

## Mixed command publishing

`commandToPayload` converts a Discore definition without publishing it. Use it when an application needs to
combine Discore commands with commands managed by another framework in one bulk overwrite.
Subcommand localization metadata is not yet preserved for command groups; see [Planned improvements](#planned-improvements).

```ts
import { commandToPayload } from "@almeidx/discore";

const body = [...legacyCommandPayloads, ...discoreCommands.map(commandToPayload)];
await bot.api.applicationCommands.bulkOverwriteGlobalCommands(applicationId, body);
```

## Error handling

Handler errors are surfaced by default. Discore sends the configured error response, or empty autocomplete choices for autocomplete handlers, then rethrows the original error. An `onError` hook can change that with its result:

| Result      | Error response                          | Rethrow |
| ----------- | --------------------------------------- | ------- |
| none        | sent                                    | yes     |
| `"respond"` | sent                                    | no      |
| `false`     | not sent, the hook has responded itself | no      |

For example, this logs every error once, tells the user, and keeps the bot running:

```ts
const bot = createBot({
	rest,
	gateway,
	commands,
	hooks: {
		onError(_ctx, error) {
			console.error(error);
			return "respond";
		},
	},
});
```

If an `afterCommand` or `afterInteraction` hook throws, the remaining ones still run; when that leaves several errors, the rejection is an `AggregateError` with the rethrown error first, if any, then those of the hooks.

The rethrown error rejects the gateway dispatch listener. By default that becomes an unhandled promise rejection, which terminates a Node.js process -- register an `onError` hook that returns `"respond"` or `false`, a `process.on("unhandledRejection")` handler, or enable `captureRejections` on the `WebSocketManager` and listen to its `error` event if you want the bot to keep running. An error thrown by one handler no longer prevents other handlers (such as `defineEvent` handlers for the same gateway payload) from running; when several handlers fail on one payload, the rejection is an `AggregateError`.

## Unknown commands

Discord can send a command that the bot no longer defines, for example while an updated command list spreads. Discore ignores these unless there is an `onUnknownCommand` hook:

```ts
const bot = createBot({
	rest,
	gateway,
	commands,
	hooks: {
		onUnknownCommand: (ctx) => ctx.reply({ content: "Unknown command.", flags: MessageFlags.Ephemeral }),
	},
});
```

## Events

All handlers of an event start in the same tick, ordered by `priority`, and do not wait for each other. A handler therefore never starts after one of a newer event. Put work that has to happen in sequence into one handler.

`InteractionCreate` event handlers and the handler of the interaction itself do not wait for each other either.

The `onEventError` hook receives handler errors from every event; `ctx.eventName` says which one failed.

## Typed options

```ts
import { defineCommand } from "@almeidx/discore";
import { ApplicationCommandOptionType } from "discord-api-types/v10";

const ban = defineCommand({
	data: {
		name: "ban",
		description: "Ban a member",
		options: [
			{ name: "user", type: ApplicationCommandOptionType.User, description: "Target user", required: true },
			{ name: "reason", type: ApplicationCommandOptionType.String, description: "Ban reason" },
		],
	},
	handler: async (ctx) => {
		// ctx.options.user: { user, member } (required — always present)
		// ctx.options.reason: string | undefined (optional)
		// An option with `choices` is a union of their values.
		await ctx.reply({ content: `Banned <@${ctx.options.user.user.id}>` });
	},
});
```

## Components

Buttons, select menus, and modals use regex patterns with named capture groups:

```ts
import { defineButton } from "@almeidx/discore";
import { MessageFlags } from "discord-api-types/v10";

const verify = defineButton({
	customId: /^verify:(?<userId>\d+)$/,
	handler: async (ctx) => {
		const userId = ctx.params.userId; // extracted from the regex match
		await ctx.reply({ content: `Verified ${userId}!`, flags: MessageFlags.Ephemeral });
	},
});
```

## Collectors

```ts
const response = await ctx.awaitComponent({
	filter: (i) => i.customId === "confirm",
	timeout: 30_000,
});

// Or iterate over multiple interactions:
const collector = ctx.collectComponents({
	filter: (i) => i.customId.startsWith("vote:"),
	timeout: 60_000,
});

for await (const interaction of collector) {
	await interaction.reply({ content: "Recorded!", flags: MessageFlags.Ephemeral });
}
```

Modals are collected the same way -- show the modal, then await its submission:

```ts
await ctx.showModal({
	title: "Feedback",
	custom_id: "feedback-modal",
	components: [/* ... */],
});

const submission = await ctx.awaitModal({
	filter: (i) => i.customId === "feedback-modal",
	timeout: 300_000,
});

const message = submission.fields.getRequired("message");
await submission.reply({ content: "Thanks for the feedback!" });
```

`awaitComponent`, `awaitModal`, and `collectComponents` reject (or end) with a `CollectorTimeoutError` when the timeout elapses -- wrap them in `try/catch` if a timeout is an expected outcome (see `examples/config-command.ts`).

## Planned improvements

- Support externally managed gateway dispatch.
- Allow applications to inject typed services into handler contexts.
- Configure bot-level response defaults such as allowed mentions.
- Return callback responses from the remaining initial acknowledgement helpers.
- Preserve localization metadata throughout command groups and nested subcommand groups.

## More examples

See the [`examples/`](./examples) directory.

## Development

```sh
pnpm install
pnpm test              # node:test suite
pnpm run lint          # oxfmt --check && oxlint
pnpm run build:typecheck
pnpm build             # tsdown -> dist/
```

## License

[Apache-2.0](./LICENSE)
