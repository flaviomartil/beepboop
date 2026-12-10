import { Context, Effect, Layer } from 'effect';
import type { ExecutionId } from '@/domain/execution-id.ts';
import { executionIdentifier } from '@/domain/execution-id.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { Committed } from '@/persistence/durable/journal.ts';
import { Keyspace } from '@/persistence/durable/keyspace.ts';
import { DurableStorage } from '@/persistence/durable/storage.ts';
import type { ReleaseSetRecord, ReleaseWake } from '@/release/adapters/do/keys.ts';
import { Keys } from '@/release/adapters/do/keys.ts';
import { Executions } from '@/release/services/coordinator/executions.ts';

export interface StoredReleaseSet {
	readonly preparationId: ExecutionId;
	readonly record: ReleaseSetRecord;
}

export type StoredReleaseWake =
	| { readonly kind: 'readable'; readonly preparationId: ExecutionId; readonly wake: ReleaseWake }
	| { readonly kind: 'unreadable'; readonly preparationId: ExecutionId };

export class ReleaseSetStore extends Context.Service<ReleaseSetStore, {
	readonly get: (preparationId: ExecutionId) => Effect.Effect<ReleaseSetRecord | undefined, DomainError>;
	readonly all: Effect.Effect<StoredReleaseSet[], DomainError>;
	readonly commitWithWake: (
		entries: readonly [Committed, ...Committed[]],
		preparationId: ExecutionId,
		due: number,
	) => Effect.Effect<void, DomainError>;
	readonly wakeAll: (preparationIds: readonly ExecutionId[], due: number) => Effect.Effect<void, DomainError>;
	readonly wakes: Effect.Effect<StoredReleaseWake[], DomainError>;
	readonly clearWake: (preparationId: ExecutionId) => Effect.Effect<void, DomainError>;
	readonly deferWake: (preparationId: ExecutionId, wake: ReleaseWake) => Effect.Effect<void, DomainError>;
}>()('beepboopbot/release/ReleaseSetStore') {
	static readonly layer = Layer.effect(
		ReleaseSetStore,
		Effect.gen(function*() {
			const storage = yield* DurableStorage;
			const executions = yield* Executions;
			const wakeAt = (preparationId: ExecutionId, due: number) =>
				Keyspace.write(Keys.releaseWake, preparationId, { due });
			return ReleaseSetStore.of({
				get: preparationId => storage.get(Keys.releaseSet, preparationId),
				all: storage.list(Keys.releaseSet).pipe(
					Effect.map(entries =>
						entries.map(({ id, value }) => ({ preparationId: executionIdentifier.make(id), record: value }))
					),
				),
				commitWithWake: (entries, preparationId, due) => executions.commit(entries, [wakeAt(preparationId, due)]),
				wakeAll: (preparationIds, due) =>
					preparationIds.length
						? storage.writeAll(preparationIds.map(preparationId => wakeAt(preparationId, due)))
						: Effect.void,
				wakes: storage.entries(Keys.releaseWake).pipe(
					Effect.map(entries =>
						entries.map((entry): StoredReleaseWake =>
							entry.kind === 'unreadable'
								? { kind: 'unreadable', preparationId: executionIdentifier.make(entry.id) }
								: { kind: 'readable', preparationId: executionIdentifier.make(entry.id), wake: entry.value }
						)
					),
				),
				clearWake: preparationId => storage.remove(Keys.releaseWake, preparationId),
				deferWake: (preparationId, wake) => storage.put(Keys.releaseWake, preparationId, wake),
			});
		}),
	);
}
