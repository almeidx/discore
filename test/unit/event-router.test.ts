import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { GatewayDispatchEvents } from "discord-api-types/v10";
import { defineEvent, type GlobalHooks } from "../../src/index.ts";
import { createTestBot } from "../fixtures/test-bot.ts";

function thrower(message: string) {
	return async () => {
		throw new Error(message);
	};
}

function errorMessages(error: unknown): string[] {
	assert.ok(error instanceof AggregateError);
	return Array.from(error.errors as Iterable<unknown>, (cause) => (cause as Error).message);
}

describe("event dispatch", () => {
	it("runs only the handlers registered for the dispatched event", async () => {
		const onMessage = mock.fn();
		const onGuild = mock.fn();
		const { dispatch } = createTestBot({
			events: [
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, handler: onMessage }),
				defineEvent({ event: GatewayDispatchEvents.GuildCreate, handler: onGuild }),
			],
		});

		await dispatch(GatewayDispatchEvents.MessageCreate, {});
		await dispatch(GatewayDispatchEvents.TypingStart, {});

		assert.strictEqual(onMessage.mock.callCount(), 1);
		assert.strictEqual(onGuild.mock.callCount(), 0);
	});

	it("runs handlers in ascending priority order, defaulting to 0", async () => {
		const order: string[] = [];
		const handler = (label: string) => () => {
			order.push(label);
		};
		const { dispatch } = createTestBot({
			events: [
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, priority: 10, handler: handler("10") }),
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, handler: handler("default") }),
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, priority: 5, handler: handler("5") }),
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, priority: -1, handler: handler("-1") }),
			],
		});

		await dispatch(GatewayDispatchEvents.MessageCreate, {});

		assert.deepStrictEqual(order, ["-1", "default", "5", "10"]);
	});

	it("starts every handler of an event before those of the next event", async () => {
		const order: string[] = [];
		const record = (label: string) => async () => {
			order.push(label);
		};
		const { dispatch } = createTestBot({
			events: [
				defineEvent({ event: GatewayDispatchEvents.GuildCreate, handler: record("create 1") }),
				defineEvent({ event: GatewayDispatchEvents.GuildCreate, handler: record("create 2") }),
				defineEvent({ event: GatewayDispatchEvents.GuildRoleUpdate, handler: record("role update") }),
			],
		});

		await Promise.all([
			dispatch(GatewayDispatchEvents.GuildCreate, {}),
			dispatch(GatewayDispatchEvents.GuildRoleUpdate, {}),
		]);

		assert.deepStrictEqual(order, ["create 1", "create 2", "role update"]);
	});

	it("does not settle the dispatch before every handler has", async () => {
		const { promise: slow, resolve: finish } = Promise.withResolvers<void>();
		const settled = mock.fn();
		const { dispatch } = createTestBot({
			events: [
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, handler: () => slow }),
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, handler: thrower("boom") }),
			],
		});

		const dispatched = assert.rejects(dispatch(GatewayDispatchEvents.MessageCreate, {}), { message: "boom" });
		void dispatched.then(settled);
		await new Promise((resolve) => setImmediate(resolve));
		assert.strictEqual(settled.mock.callCount(), 0);

		finish();
		await dispatched;
	});

	it("runs once handlers on the first dispatch only", async () => {
		const once = mock.fn();
		const always = mock.fn();
		const { dispatch } = createTestBot({
			events: [
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, once: true, handler: once }),
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, handler: always }),
			],
		});

		await dispatch(GatewayDispatchEvents.MessageCreate, {});
		await dispatch(GatewayDispatchEvents.MessageCreate, {});

		assert.strictEqual(once.mock.callCount(), 1);
		assert.strictEqual(always.mock.callCount(), 2);
	});

	it("removes a once handler even when it throws", async () => {
		const handler = mock.fn(thrower("boom"));
		const { dispatch } = createTestBot({
			events: [defineEvent({ event: GatewayDispatchEvents.MessageCreate, once: true, handler })],
			hooks: { onEventError: () => {} },
		});

		await dispatch(GatewayDispatchEvents.MessageCreate, {});
		await dispatch(GatewayDispatchEvents.MessageCreate, {});

		assert.strictEqual(handler.mock.callCount(), 1);
	});

	it("runs a once handler only once across overlapping dispatches", { timeout: 1000 }, async () => {
		const bothEntered = Promise.withResolvers<void>();
		let entered = 0;
		const earlier = () => {
			entered++;
			if (entered === 2) bothEntered.resolve();
			return bothEntered.promise;
		};
		const once = mock.fn();
		const { dispatch } = createTestBot({
			events: [
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, priority: 0, handler: earlier }),
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, priority: 1, once: true, handler: once }),
			],
		});

		await Promise.all([
			dispatch(GatewayDispatchEvents.MessageCreate, {}),
			dispatch(GatewayDispatchEvents.MessageCreate, {}),
		]);

		assert.strictEqual(once.mock.callCount(), 1);
	});

	it("runs a once handler registered twice once per registration", async () => {
		const handler = mock.fn();
		const once = defineEvent({ event: GatewayDispatchEvents.MessageCreate, once: true, handler });
		const { dispatch } = createTestBot({ events: [once, once] });

		await dispatch(GatewayDispatchEvents.MessageCreate, {});
		assert.strictEqual(handler.mock.callCount(), 2);

		await dispatch(GatewayDispatchEvents.MessageCreate, {});
		assert.strictEqual(handler.mock.callCount(), 2);
	});

	it("skips a once handler, but not a regular one, removed earlier in the same dispatch", async () => {
		const onceHandler = mock.fn();
		const regularHandler = mock.fn();
		const once = defineEvent({
			event: GatewayDispatchEvents.MessageCreate,
			priority: 1,
			once: true,
			handler: onceHandler,
		});
		const regular = defineEvent({
			event: GatewayDispatchEvents.MessageCreate,
			priority: 1,
			handler: regularHandler,
		});
		const remover = defineEvent({
			event: GatewayDispatchEvents.MessageCreate,
			handler: ({ bot }) => {
				bot.removeEvent(once);
				bot.removeEvent(regular);
			},
		});
		const { dispatch } = createTestBot({ events: [remover, once, regular] });

		await dispatch(GatewayDispatchEvents.MessageCreate, {});

		assert.strictEqual(onceHandler.mock.callCount(), 0);
		assert.strictEqual(regularHandler.mock.callCount(), 1);
	});

	it("rethrows a handler error when no error hook handles it", async () => {
		const { dispatch } = createTestBot({
			events: [defineEvent({ event: GatewayDispatchEvents.MessageCreate, handler: thrower("boom") })],
		});

		await assert.rejects(dispatch(GatewayDispatchEvents.MessageCreate, {}), { message: "boom" });
	});

	it("passes handler errors to onEventError instead of rethrowing", async () => {
		const payload = { content: "hi" };
		const onEventError = mock.fn<NonNullable<GlobalHooks["onEventError"]>>();
		const { dispatch } = createTestBot({
			events: [defineEvent({ event: GatewayDispatchEvents.MessageCreate, handler: thrower("boom") })],
			hooks: { onEventError },
		});

		await dispatch(GatewayDispatchEvents.MessageCreate, payload, 2);

		assert.strictEqual(onEventError.mock.callCount(), 1);
		const [ctx, error] = onEventError.mock.calls[0]!.arguments;
		assert.strictEqual(ctx.event, payload);
		assert.strictEqual(ctx.eventName, GatewayDispatchEvents.MessageCreate);
		assert.strictEqual(ctx.shardId, 2);
		assert.ok(error instanceof Error);
		assert.strictEqual(error.message, "boom");
	});

	it("runs the per-event onError before the global onEventError", async () => {
		const order: string[] = [];
		const { dispatch } = createTestBot({
			events: [
				defineEvent({
					event: GatewayDispatchEvents.MessageCreate,
					hooks: {
						onError: (_ctx, error) => {
							order.push(`event:${(error as Error).message}`);
						},
					},
					handler: thrower("boom"),
				}),
			],
			hooks: {
				onEventError: (_ctx, error) => {
					order.push(`global:${(error as Error).message}`);
				},
			},
		});

		await dispatch(GatewayDispatchEvents.MessageCreate, {});

		assert.deepStrictEqual(order, ["event:boom", "global:boom"]);
	});

	it("skips onEventError when the per-event onError returns false", async () => {
		const onEventError = mock.fn();
		const { dispatch } = createTestBot({
			events: [
				defineEvent({
					event: GatewayDispatchEvents.MessageCreate,
					hooks: { onError: () => false },
					handler: thrower("boom"),
				}),
			],
			hooks: { onEventError },
		});

		await dispatch(GatewayDispatchEvents.MessageCreate, {});

		assert.strictEqual(onEventError.mock.callCount(), 0);
	});

	it("does not rethrow when the per-event onError returns false and no global hook is set", async () => {
		const { dispatch } = createTestBot({
			events: [
				defineEvent({
					event: GatewayDispatchEvents.MessageCreate,
					hooks: { onError: () => false },
					handler: thrower("boom"),
				}),
			],
		});

		await assert.doesNotReject(dispatch(GatewayDispatchEvents.MessageCreate, {}));
	});

	it("keeps running later handlers after one throws", async () => {
		const second = mock.fn();
		const { dispatch } = createTestBot({
			events: [
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, priority: 0, handler: thrower("first boom") }),
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, priority: 1, handler: second }),
			],
		});

		await assert.rejects(dispatch(GatewayDispatchEvents.MessageCreate, {}), { message: "first boom" });
		assert.strictEqual(second.mock.callCount(), 1);
	});

	it("collects failures from several handlers into an AggregateError", async () => {
		const { dispatch } = createTestBot({
			events: [
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, priority: 0, handler: thrower("first") }),
				defineEvent({ event: GatewayDispatchEvents.MessageCreate, priority: 1, handler: thrower("second") }),
			],
		});

		await assert.rejects(dispatch(GatewayDispatchEvents.MessageCreate, {}), (error: unknown) => {
			assert.deepStrictEqual(errorMessages(error), ["first", "second"]);
			return true;
		});
	});

	it("collects a throwing per-event onError together with the handler error", async () => {
		const { dispatch } = createTestBot({
			events: [
				defineEvent({
					event: GatewayDispatchEvents.MessageCreate,
					hooks: { onError: thrower("hook boom") },
					handler: thrower("handler boom"),
				}),
			],
		});

		await assert.rejects(dispatch(GatewayDispatchEvents.MessageCreate, {}), (error: unknown) => {
			assert.deepStrictEqual(errorMessages(error), ["hook boom", "handler boom"]);
			return true;
		});
	});

	it("rethrows an error thrown by onEventError", async () => {
		const { dispatch } = createTestBot({
			events: [defineEvent({ event: GatewayDispatchEvents.MessageCreate, handler: thrower("boom") })],
			hooks: { onEventError: thrower("global hook boom") },
		});

		await assert.rejects(dispatch(GatewayDispatchEvents.MessageCreate, {}), { message: "global hook boom" });
	});
});
