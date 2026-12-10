import { Context, Effect, Layer } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { DurableStorage } from '@/persistence/durable/storage.ts';
import { Keys } from '@/release/adapters/do/keys.ts';

export class SubscriptionIssues extends Context.Service<SubscriptionIssues, {
	readonly opened: (id: string) => Effect.Effect<boolean, DomainError>;
	readonly markOpened: (id: string) => Effect.Effect<void, DomainError>;
}>()('beepboopbot/release/SubscriptionIssues') {
	static readonly layer = Layer.effect(
		SubscriptionIssues,
		Effect.gen(function*() {
			const storage = yield* DurableStorage;
			return SubscriptionIssues.of({
				opened: id => storage.find(Keys.subscriptionIssue, id).pipe(Effect.map(stored => stored?.kind === 'readable')),
				markOpened: id => storage.put(Keys.subscriptionIssue, id, true),
			});
		}),
	);
}
