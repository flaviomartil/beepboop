import { Layer } from 'effect';
import type { ProjectionSink } from '@/persistence/durable/journal.ts';
import { Journal } from '@/persistence/durable/journal.ts';
import { DurableStorage } from '@/persistence/durable/storage.ts';
import type { LedgerStore } from '@/publication/ledger/service.ts';
import { journalLayout } from '@/release/adapters/do/keys.ts';
import { AlarmPlanner } from '@/release/services/coordinator/alarm-planner.ts';
import { CoordinatorLock } from '@/release/services/coordinator/coordinator-lock.ts';
import type { RepositoryRevisions } from '@/release/services/coordinator/executions.ts';
import { Executions } from '@/release/services/coordinator/executions.ts';
import { ledgerStore } from '@/release/services/coordinator/ledger-store.ts';
import { ReconcileHistory } from '@/release/services/coordinator/reconcile-history.ts';
import { ReleaseEventStore } from '@/release/services/coordinator/release-event-store.ts';
import { ReleaseSetStore } from '@/release/services/coordinator/release-set-store.ts';
import type { AuditTrail } from '@/release/services/coordinator/retry-queue.ts';
import { InboxQueue, ObserveQueue, TrackQueue } from '@/release/services/coordinator/retry-queue.ts';
import { RunBinder } from '@/release/services/coordinator/run-binder.ts';
import { SubscriptionIssues } from '@/release/services/coordinator/subscription-issues.ts';

export type CoordinatorServices =
	| LedgerStore
	| Executions
	| CoordinatorLock
	| InboxQueue
	| ObserveQueue
	| TrackQueue
	| Journal
	| ReconcileHistory
	| RunBinder
	| AlarmPlanner
	| ReleaseSetStore
	| ReleaseEventStore
	| SubscriptionIssues
	| DurableStorage;

const queues = InboxQueue.layer.pipe(Layer.provideMerge(TrackQueue.layer), Layer.provideMerge(ObserveQueue.layer));

export function coordinatorLayer(
	storage: DurableObjectStorage,
): Layer.Layer<CoordinatorServices, never, ProjectionSink | AuditTrail | RepositoryRevisions> {
	return Layer.mergeAll(ledgerStore, ReleaseSetStore.layer, ReleaseEventStore.layer, SubscriptionIssues.layer).pipe(
		Layer.provideMerge(RunBinder.layer),
		Layer.provideMerge(Layer.mergeAll(Executions.layer, CoordinatorLock.layer, queues)),
		Layer.provideMerge(AlarmPlanner.sources),
		Layer.provideMerge(Layer.mergeAll(Journal.layer(journalLayout), ReconcileHistory.layer, AlarmPlanner.layer)),
		Layer.provideMerge(DurableStorage.layer(storage)),
	);
}
