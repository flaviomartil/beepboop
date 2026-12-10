import { Context, Effect, Layer } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { Keyspace } from '@/persistence/durable/keyspace.ts';
import { DurableStorage } from '@/persistence/durable/storage.ts';
import { Keys } from '@/release/adapters/do/keys.ts';
import type { AutomationEvent } from '@/release/domain/execution/types.ts';
import { Executions } from '@/release/services/coordinator/executions.ts';

export class ReleaseEventStore extends Context.Service<ReleaseEventStore, {
	readonly emitted: (id: string) => Effect.Effect<boolean, DomainError>;
	readonly record: (repositoryId: number, event: AutomationEvent) => Effect.Effect<void, DomainError>;
	readonly pending: (limit: number) => Effect.Effect<AutomationEvent[], DomainError>;
	readonly acknowledge: (id: string) => Effect.Effect<void, DomainError>;
}>()('beepboopbot/release/ReleaseEventStore') {
	static readonly layer = Layer.effect(
		ReleaseEventStore,
		Effect.gen(function*() {
			const storage = yield* DurableStorage;
			const executions = yield* Executions;
			return ReleaseEventStore.of({
				emitted: id => storage.has(Keys.releaseEmitted, id),
				record: (repositoryId, event) =>
					executions.commit(
						[{ entity: 'release', id: event.id, repositoryId, value: event }],
						[
							Keyspace.write(Keys.releaseEventOutbox, event.id, event),
							Keyspace.write(Keys.releaseEmitted, event.id, true),
						],
					),
				pending: limit =>
					storage.list(Keys.releaseEventOutbox, limit).pipe(Effect.map(entries => entries.map(entry => entry.value))),
				acknowledge: id => storage.remove(Keys.releaseEventOutbox, id),
			});
		}),
	);
}
