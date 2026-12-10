import { Clock, Context, Effect, Layer, Predicate } from 'effect';
import { CoordinatorClient } from '@/automation/coordinator-client.ts';
import { releaseAutomationEvent } from '@/domain/automation-events.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { mergePublications } from '@/release/domain/execution/execution.ts';
import type { AutomationEvent, Execution, ReleaseReference } from '@/release/domain/execution/types.ts';
import { ReleaseHistory } from '@/release/domain/history.ts';
import { releaseEventId } from '@/release/domain/identity-keys.ts';
import { Executions } from '@/release/services/coordinator/executions.ts';
import { ReconcileHistory } from '@/release/services/coordinator/reconcile-history.ts';
import { ReleaseEventStore } from '@/release/services/coordinator/release-event-store.ts';

export class ReleaseEventOutbox extends Context.Service<ReleaseEventOutbox, {
	readonly owed: (execution: Execution) => Effect.Effect<boolean, DomainError>;
	readonly capture: (execution: Execution) => Effect.Effect<void, DomainError>;
	readonly events: Effect.Effect<AutomationEvent[], DomainError>;
	readonly acknowledge: (id: string) => Effect.Effect<void, DomainError>;
}>()('beepboop/automation/ReleaseEventOutbox') {
	static readonly layer = Layer.effect(
		ReleaseEventOutbox,
		Effect.gen(function*() {
			const store = yield* ReleaseEventStore;
			const executions = yield* Executions;
			const history = yield* ReconcileHistory;

			const completedExecutions = Effect.fnUntraced(function*(execution: Execution) {
				if (!execution.version) return;
				const required = execution.releaseSet?.mustPublish
					?? execution.configuration.streams[execution.stream]?.mustPublish
					?? [];
				if (!required.length) return;
				const id = releaseEventId({ ...execution, version: execution.version });
				if (yield* store.emitted(id)) return;
				const releases = yield* history.current.pipe(
					Effect.filterOrElse(
						Predicate.isNotUndefined,
						() => executions.all.pipe(Effect.map(entries => new ReleaseHistory(entries))),
					),
				);
				return releases.completed(execution, required);
			});
			const capture = Effect.fnUntraced(function*(execution: Execution) {
				if (!execution.version) return;
				const completed = yield* completedExecutions(execution);
				if (!completed) return;
				const id = releaseEventId({ ...execution, version: execution.version });
				const references = completed.flatMap(e => e.release ? [e.release] : []);
				if (references.some(r => r.tag !== references[0]?.tag || r.releaseId !== references[0]?.releaseId)) {
					return yield* precondition('Conflicting release identities');
				}
				const release: ReleaseReference = {
					id,
					...(execution.releaseSet ? { group: execution.releaseSet.group } : {}),
					repository: { id: execution.repositoryId, name: execution.repository },
					stream: execution.stream,
					commit: execution.sourceSha,
					version: execution.version,
					...(references[0]?.tag ? { tag: references[0].tag, releaseId: references[0].releaseId } : {}),
					publications: yield* mergePublications([], completed.flatMap(e => e.publications)),
					artifacts: [...new Map(completed.flatMap(e => e.artifacts).map(a => [a.id, a])).values()],
				};
				const event: AutomationEvent = {
					occurredAt: (yield* Clock.Clock).currentTimeMillisUnsafe(),
					id,
					source: execution.repository,
					event: releaseAutomationEvent,
					version: execution.version,
					release,
				};
				yield* store.record(execution.repositoryId, event);
			});
			yield* executions.onCommitted(({ execution }) =>
				execution.state === 'succeeded' ? capture(execution) : Effect.void
			);
			return ReleaseEventOutbox.of({
				owed: execution => completedExecutions(execution).pipe(Effect.map(completed => completed !== undefined)),
				capture,
				events: store.pending(100),
				acknowledge: store.acknowledge,
			});
		}),
	);
}

export class ReleaseEventSink extends Context.Service<ReleaseEventSink, {
	readonly deliver: (event: AutomationEvent) => Effect.Effect<void, DomainError>;
}>()('beepboop/automation/ReleaseEventSink') {}

export const deliverReleaseEvents = Effect.fnUntraced(function*(repositoryId: number) {
	const coordinators = yield* CoordinatorClient;
	const sink = yield* ReleaseEventSink;
	for (const event of yield* coordinators.releaseEvents(repositoryId)) {
		yield* sink.deliver(event);
		yield* coordinators.acknowledgeReleaseEvent(repositoryId, event.id);
	}
});
