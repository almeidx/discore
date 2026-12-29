import type { ComponentInteractionContext } from "../components/context.ts";
import type { CollectorOptions, CollectorStore } from "./collector-store.ts";

type EndReason = "timeout" | "max" | "manual";

/** Options for `ctx.collectComponents()`. */
export interface CollectComponentsOptions extends CollectorOptions<ComponentInteractionContext> {
	max?: number;
	onEnd?: (collected: ComponentInteractionContext[], reason: EndReason) => void;
}

/** Async iterator that yields component interactions. Call {@link stop} to end collection early. */
export interface ComponentCollector extends AsyncIterableIterator<ComponentInteractionContext> {
	stop(): void;
}

type Result = IteratorResult<ComponentInteractionContext>;

/** `waiting` always has at least one consumer; `ended` keeps the items nobody has read yet. */
type State =
	| { status: "buffering"; items: ComponentInteractionContext[] }
	| { status: "waiting"; consumers: ((result: Result) => void)[] }
	| { status: "ended"; items: ComponentInteractionContext[] };

export function collectComponents(
	store: CollectorStore<ComponentInteractionContext>,
	options: CollectComponentsOptions,
): ComponentCollector {
	const collected: ComponentInteractionContext[] = [];
	let state: State = { status: "buffering", items: [] };

	function end(reason: EndReason): void {
		if (state.status === "ended") return;
		clearTimeout(timer);
		store.unregister(collector);
		if (state.status === "waiting") {
			const { consumers } = state;
			state = { status: "ended", items: [] };
			for (const resolve of consumers) {
				resolve({ value: undefined, done: true });
			}
		} else {
			state = { status: "ended", items: state.items };
		}
		options.onEnd?.(collected, reason);
	}

	const timer = setTimeout(() => end("timeout"), options.timeout);

	const collector = {
		filter: options.filter,
		handle(ctx: ComponentInteractionContext) {
			collected.push(ctx);

			if (state.status === "waiting") {
				state.consumers.shift()!({ value: ctx, done: false });
				if (state.consumers.length === 0) state = { status: "buffering", items: [] };
			} else {
				state.items.push(ctx);
			}

			if (options.max !== undefined && collected.length >= options.max) {
				end("max");
			}
		},
	};

	store.register(collector);

	return {
		stop() {
			end("manual");
		},

		next(): Promise<Result> {
			if (state.status !== "waiting" && state.items.length > 0) {
				return Promise.resolve({ value: state.items.shift()!, done: false });
			}
			if (state.status === "ended") {
				return Promise.resolve({ value: undefined, done: true });
			}
			const { promise, resolve } = Promise.withResolvers<Result>();
			if (state.status === "waiting") {
				state.consumers.push(resolve);
			} else {
				state = { status: "waiting", consumers: [resolve] };
			}
			return promise;
		},

		return(): Promise<Result> {
			end("manual");
			return Promise.resolve({ value: undefined, done: true });
		},

		throw(e?: unknown): Promise<Result> {
			end("manual");
			return Promise.reject(e);
		},

		[Symbol.asyncIterator]() {
			return this;
		},
	};
}
