import { DurableObject } from 'cloudflare:workers';
import { Effect, Layer, ManagedRuntime } from 'effect';
import type { RunIdentity } from '@/auth/actions-oidc.ts';
import { Alarm } from '@/automation/alarm.ts';
import { ApprovalGate } from '@/automation/approval-gate.ts';
import { Dispatcher } from '@/automation/dispatcher.ts';
import { ExecutionControl } from '@/automation/execution-control.ts';
import { GitHubReleases } from '@/automation/github-releases.ts';
import { Inbox, InboxRouter } from '@/automation/inbox.ts';
import { ManagedPreparationRunner } from '@/automation/managed-preparation-runner.ts';
import { PreparationWriter } from '@/automation/preparation-writer.ts';
import { PublicationRecheck } from '@/automation/publication-recheck.ts';
import { Reconciler } from '@/automation/reconciler.ts';
import { RefPublication } from '@/automation/ref-publication.ts';
import { ReleaseCommits } from '@/automation/release-commits.ts';
import { ReleaseEventOutbox } from '@/automation/release-event-outbox.ts';
import type { ReleaseSetWorkflowParams } from '@/automation/release-set-workflow-launcher.ts';
import { ReleaseSetWorkflowLauncher } from '@/automation/release-set-workflow-launcher.ts';
import { ReleaseSets } from '@/automation/release-sets.ts';
import { RunCallbacks } from '@/automation/run-callbacks.ts';
import { RunObservation } from '@/automation/run-observation.ts';
import type { AutomationBindings } from '@/automation/service.ts';
import { Automation, applicationLayerFromUnparsedBindings } from '@/automation/service.ts';
import { SetupEdits, SetupRebuild } from '@/automation/setup-edits.ts';
import { TagSigning } from '@/automation/tag-signing.ts';
import type { BinaryProgress, PackageTagPage, StreamGates } from '@/contract/views.ts';
import type { ApprovalReadiness } from '@/domain/approval-readiness.ts';
import type { Actor } from '@/domain/audit.ts';
import { beepboopActor } from '@/domain/audit.ts';
import type { ManagerName } from '@/domain/catalog.ts';
import type { ExecutionId } from '@/domain/execution-id.ts';
import type { Edit } from '@/domain/inventory.ts';
import type { PreparationResult } from '@/domain/preparation-result.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { logRecovered } from '@/domain/problems/failure-log.ts';
import type { ClaimStep, NextStep, PublishReport, ReportStep } from '@/domain/publication-ledger-protocol.ts';
import type { RecoveryAction } from '@/domain/recovery-actions.ts';
import type { RefPlan, RefState, TagSignerBinding } from '@/domain/refs.ts';
import type { CheckChoice } from '@/domain/release-gates.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { TagSigner } from '@/github/signing.ts';
import type { InboxEvent } from '@/github/webhooks.ts';
import { jsonLogging } from '@/kernel/logging/json-logging.ts';
import type { SqlDatabase } from '@/persistence/d1/database.ts';
import { ProjectionStore } from '@/persistence/d1/projection.ts';
import { migrateStoredDistTags } from '@/persistence/durable/dist-tag.ts';
import { ProjectionSink } from '@/persistence/durable/journal.ts';
import { migrateStoredPublishKinds } from '@/persistence/durable/publish-kind.ts';
import { migrateStoredPypiPurls } from '@/persistence/durable/pypi-purl.ts';
import {
	migrateStoredExecutionsToReleaseStageName,
	repairStoredExecutionNeedsJobsKeysAfterReleaseStageRename,
} from '@/persistence/durable/release-stage-name.ts';
import type { Publication } from '@/publication/domain/publication.ts';
import { PublicationLedger, RegistryVerification } from '@/publication/ledger/service.ts';
import { PublishPacing } from '@/publication/publish-pace.ts';
import { verifyPublication } from '@/publication/registries/verify.ts';
import { projectionRules } from '@/release/adapters/d1/completions.ts';
import { Keys } from '@/release/adapters/do/keys.ts';
import type { DistributionArtifact, DistributionFile } from '@/release/domain/distribution-files.ts';
import type { ApprovalMode } from '@/release/domain/execution/approval-mode.ts';
import type { Artifact, AutomationEvent, Execution, PreparationOutcome } from '@/release/domain/execution/types.ts';
import { refsRequest } from '@/release/domain/refs-request.ts';
import type { ReleaseSetMember } from '@/release/domain/release-set.ts';
import { Background } from '@/release/services/coordinator/background.ts';
import { CoordinatorLock } from '@/release/services/coordinator/coordinator-lock.ts';
import { RepositoryRevisions } from '@/release/services/coordinator/executions.ts';
import type { CoordinatorServices } from '@/release/services/coordinator/layer.ts';
import { coordinatorLayer } from '@/release/services/coordinator/layer.ts';
import { AuditTrail } from '@/release/services/coordinator/retry-queue.ts';
import { pendingSetupEditStoreInDurableStorage } from '@/server/durable/pending-setup-edit-store.ts';
import type { PublishBudget } from '@/server/durable/publish-budget.ts';
import type { SetupEdit } from '@/setup/types.ts';

export interface CoordinatorBindings extends AutomationBindings {
	DB: SqlDatabase;
	OWNER_ID: string;
	RELEASE_WORKFLOW: Workflow<ReleaseSetWorkflowParams>;
	PUBLISH_BUDGET: DurableObjectNamespace<PublishBudget>;
	SIGNER?: TagSignerBinding;
}
type CoordinatorContext =
	| Automation
	| Alarm
	| ApprovalGate
	| Inbox
	| SetupEdits
	| ExecutionControl
	| Dispatcher
	| ManagedPreparationRunner
	| PublicationRecheck
	| Reconciler
	| ReleaseEventOutbox
	| RunObservation
	| CoordinatorServices
	| AuditTrail
	| Background
	| PreparationWriter
	| PublicationLedger
	| ReleaseCommits
	| GitHubReleases
	| RefPublication
	| ReleaseSets
	| ReleaseSetWorkflowLauncher
	| RunCallbacks
	| TagSigner
	| TagSigning;
type CoordinatorEffect<A, E = never> = Effect.Effect<A, E, CoordinatorContext>;

const repositoryRevisions = Layer.effect(
	RepositoryRevisions,
	Effect.gen(function*() {
		const automation = yield* Automation;
		return RepositoryRevisions.of({
			get: repositoryId => automation.store.repositories.get(repositoryId),
			inventoryAt: execution => automation.inventoryAt(execution),
		});
	}),
);

const auditTrail = Layer.effect(
	AuditTrail,
	Effect.gen(function*() {
		const automation = yield* Automation;
		return AuditTrail.of({
			record: (action, target, failure) =>
				automation.store.audit(beepboopActor, action, target).pipe(logRecovered(failure, { target })),
		});
	}),
);

const registryVerification = Layer.effect(
	RegistryVerification,
	Effect.gen(function*() {
		const automation = yield* Automation;
		return RegistryVerification.of({
			verify: (repository, repositoryId, publication) =>
				verifyPublication(
					publication,
					automation.dependencies.transport,
					automation.gateway.verification(repository, repositoryId),
				),
		});
	}),
);

const projectionSink = Layer.effect(
	ProjectionSink,
	Effect.gen(function*() {
		const automation = yield* Automation;
		return ProjectionSink.of({ apply: rows => new ProjectionStore(automation.store.db, projectionRules).apply(rows) });
	}),
);

export class AutomationCoordinator extends DurableObject<CoordinatorBindings> {
	readonly #runtime: ManagedRuntime.ManagedRuntime<CoordinatorContext, DomainError>;
	constructor(
		ctx: DurableObjectState,
		env: CoordinatorBindings,
		infrastructure?: Layer.Layer<Automation, DomainError>,
	) {
		super(ctx, env);
		void ctx.blockConcurrencyWhile(async () => {
			await migrateStoredExecutionsToReleaseStageName(ctx.storage, Keys.execution.prefix);
			await repairStoredExecutionNeedsJobsKeysAfterReleaseStageRename(ctx.storage, Keys.execution.prefix);
			await migrateStoredPublishKinds(ctx.storage, { execution: Keys.execution.prefix, ledger: Keys.ledger.prefix });
			await migrateStoredDistTags(ctx.storage, [
				Keys.execution.prefix,
				Keys.ledger.prefix,
				Keys.releaseEventJournal.prefix,
				Keys.releaseEventOutbox.prefix,
			]);
			await migrateStoredPypiPurls(ctx.storage, [
				Keys.execution.prefix,
				Keys.releaseSet.prefix,
				Keys.ledger.prefix,
				Keys.releaseEventJournal.prefix,
				Keys.releaseEventOutbox.prefix,
				Keys.outbox.prefix,
			]);
		});
		this.#runtime = ManagedRuntime.make(
			Layer.mergeAll(
				jsonLogging,
				RefPublication.packageTagSchedule.pipe(
					Layer.provideMerge(
						Alarm.layer.pipe(
							Layer.provideMerge(
								Layer.mergeAll(Reconciler.layer, ExecutionControl.layer, Inbox.layer, SetupEdits.layer),
							),
							Layer.provideMerge(Layer.merge(Dispatcher.layer, ManagedPreparationRunner.layer)),
							Layer.provideMerge(Layer.mergeAll(ApprovalGate.layer, RunObservation.layer, PublicationRecheck.layer)),
							Layer.provideMerge(GitHubReleases.layer),
							Layer.provideMerge(ReleaseSets.layer),
							Layer.provideMerge(RefPublication.layer),
							Layer.provideMerge(Layer.merge(RunCallbacks.layer, TagSigning.layer)),
							Layer.provideMerge(Layer.merge(PreparationWriter.layer, ReleaseCommits.layer)),
							Layer.provideMerge(PublicationLedger.layer),
							Layer.provideMerge(ReleaseEventOutbox.layer),
							Layer.provideMerge(Background.layer(work => ctx.waitUntil(work))),
							Layer.provideMerge(TagSigner.layer(() => env.SIGNER)),
							Layer.provideMerge(ReleaseSetWorkflowLauncher.layer(() => env.RELEASE_WORKFLOW)),
							Layer.provideMerge(PublishPacing.layer(name => env.PUBLISH_BUDGET.getByName(name))),
							Layer.provideMerge(registryVerification),
							Layer.provideMerge(
								Layer.mergeAll(InboxRouter.layer, SetupRebuild.layer, pendingSetupEditStoreInDurableStorage),
							),
							Layer.provideMerge(coordinatorLayer(ctx.storage)),
							Layer.provide(Layer.merge(projectionSink, repositoryRevisions)),
							Layer.provideMerge(auditTrail),
							Layer.provideMerge(
								infrastructure ?? applicationLayerFromUnparsedBindings(env, work => ctx.waitUntil(work)),
							),
						),
					),
				),
			),
		);
	}
	static dispose(coordinator: AutomationCoordinator): Promise<void> {
		return coordinator.#runtime.dispose();
	}
	private run<A, E>(
		work: CoordinatorEffect<A, E>,
		operation: string,
		fields: Record<string, string | number>,
	): Promise<A> {
		return this.#runtime.runPromise(
			work.pipe(Effect.withSpan(operation, { attributes: fields }), Effect.annotateLogs(fields)),
		);
	}
	private serial<A>(
		work: CoordinatorEffect<A, DomainError>,
		operation: string,
		fields: Record<string, string | number>,
	): Promise<A> {
		return this.run(CoordinatorLock.use(lock => lock.serialized(work)), operation, fields);
	}
	packageTags(
		repositoryId: number,
		stream: StreamName,
		apply: boolean,
		after: string | undefined,
		actor: Actor,
	): Promise<PackageTagPage> {
		return this.run(
			RefPublication.use(publication => publication.packageTags(repositoryId, stream, apply, after, actor)),
			'coordinator.packageTags',
			{ repositoryId, stream },
		);
	}
	execution(id: ExecutionId): Promise<Execution | undefined> {
		return this.run(ExecutionControl.use(control => control.execution(id)), 'coordinator.execution', {
			executionId: id,
		});
	}
	openSubscriptionIssue(
		repository: string,
		repositoryId: number,
		id: string,
		issue: { title: string; body: string },
	): Promise<void> {
		return this.serial(
			ExecutionControl.use(control => control.openSubscriptionIssue(repository, repositoryId, id, issue)),
			'coordinator.subscription.issue',
			{ repositoryId, deliveryId: id },
		);
	}
	preparationVersions(stream: StreamName): Promise<string[]> {
		return this.run(
			ExecutionControl.use(control => control.preparationVersions(stream)),
			'coordinator.preparationVersions',
			{
				stream,
			},
		);
	}
	preparationResults(stream: StreamName, version: string): Promise<PreparationOutcome[]> {
		return this.run(
			ExecutionControl.use(control => control.preparationResults(stream, version)),
			'coordinator.preparationResults',
			{},
		);
	}
	releaseExecutions(stream: StreamName, version: string): Promise<Execution[]> {
		return this.run(
			ExecutionControl.use(control => control.releaseExecutions(stream, version)),
			'coordinator.releaseExecutions',
			{},
		);
	}
	reindex(repositoryId: number): Promise<number> {
		return this.serial(ExecutionControl.use(control => control.reindex(repositoryId)), 'coordinator.reindex', {
			repositoryId,
		});
	}
	exportJournal(): Promise<{ key: string; value: unknown }[]> {
		return this.run(ExecutionControl.use(control => control.exportJournal), 'coordinator.exportJournal', {});
	}
	releaseEvents(): Promise<AutomationEvent[]> {
		return this.run(ReleaseEventOutbox.use(outbox => outbox.events), 'coordinator.releaseEvents', {});
	}
	acknowledgeReleaseEvent(id: string): Promise<void> {
		return this.run(ReleaseEventOutbox.use(outbox => outbox.acknowledge(id)), 'coordinator.acknowledgeReleaseEvent', {
			executionId: id,
		});
	}
	releaseOperations(preparationId: ExecutionId, workflowId: string): Promise<ReleaseSetMember[]> {
		return this.run(
			ReleaseSets.use(sets => sets.operations(preparationId, workflowId)),
			'coordinator.releaseOperations',
			{
				preparationId,
				workflowId,
			},
		);
	}
	reservePublishSlot(preparationId: ExecutionId, workflowId: string, id: ExecutionId): Promise<number> {
		return this.serial(
			ReleaseSets.use(sets => sets.reserve(preparationId, workflowId, id)),
			'coordinator.reservePublishSlot',
			{ preparationId, workflowId, executionId: id },
		);
	}
	operationDelay(preparationId: ExecutionId, workflowId: string, id: ExecutionId): Promise<number> {
		return this.run(
			ReleaseSets.use(sets => sets.delay(preparationId, workflowId, id)),
			'coordinator.operationDelay',
			{ preparationId, workflowId, executionId: id },
		);
	}
	advanceReleaseOperation(
		preparationId: ExecutionId,
		workflowId: string,
		id: ExecutionId,
	): Promise<Execution['state']> {
		return this.serial(
			Effect.flatMap(
				Reconciler,
				reconciler =>
					ReleaseSets.use(sets => sets.advance(preparationId, workflowId, id, member => reconciler.reconcile(member))),
			),
			'coordinator.advanceReleaseOperation',
			{ preparationId, workflowId, executionId: id },
		);
	}
	releaseWorkflowInterrupted(preparationId: ExecutionId, workflowId: string): Promise<void> {
		return this.serial(
			ReleaseSets.use(sets => sets.interrupted(preparationId, workflowId)),
			'coordinator.releaseWorkflowInterrupted',
			{ preparationId, workflowId },
		);
	}
	completeReleaseWorkflow(preparationId: ExecutionId, workflowId: string): Promise<void> {
		return this.serial(
			ReleaseSets.use(sets => sets.complete(preparationId, workflowId)),
			'coordinator.completeReleaseWorkflow',
			{ preparationId, workflowId },
		);
	}
	startReleaseSet(preparationId: ExecutionId, target: string): Promise<Execution[]> {
		return this.serial(ReleaseSets.use(sets => sets.start(preparationId, target)), 'coordinator.startReleaseSet', {
			preparationId,
		});
	}
	enqueue(execution: Execution): Promise<Execution> {
		return this.serial(ExecutionControl.use(control => control.enqueue(execution)), 'coordinator.enqueue', {
			executionId: execution.id,
			repositoryId: execution.repositoryId,
		});
	}
	prepared(id: ExecutionId, identity: RunIdentity, edits: Edit[]): Promise<PreparationResult> {
		return this.serial(RunCallbacks.use(callbacks => callbacks.prepared(id, identity, edits)), 'coordinator.prepared', {
			executionId: id,
		});
	}
	register(id: ExecutionId, identity: RunIdentity): Promise<Execution> {
		return this.serial(RunCallbacks.use(callbacks => callbacks.register(id, identity)), 'coordinator.register', {
			executionId: id,
		});
	}
	refs(
		id: ExecutionId,
		identity: RunIdentity,
		complete = false,
		suppliedFiles: DistributionFile[] = [],
		artifact?: DistributionArtifact,
		versionTag?: RefState,
	): Promise<RefPlan> {
		return this.serial(
			refsRequest(complete, suppliedFiles, artifact, versionTag).pipe(
				Effect.flatMap(request => RefPublication.use(publication => publication.refs(id, identity, request))),
			),
			'coordinator.refs',
			{ executionId: id },
		);
	}
	publishRelease(id: ExecutionId, identity: RunIdentity): Promise<Execution> {
		return this.serial(
			GitHubReleases.use(releases => releases.publish(id, identity)),
			'coordinator.publishRelease',
			{ executionId: id },
		);
	}
	releasePublished(tag: string): Promise<void> {
		return this.serial(
			GitHubReleases.use(releases => releases.releasePublished(tag)),
			'coordinator.releasePublished',
			{},
		);
	}
	packagePublished(manager: ManagerName, name: string, version: string): Promise<void> {
		return this.serial(
			PublicationRecheck.use(recheck => recheck.packagePublished(manager, name, version)),
			'coordinator.packagePublished',
			{ manager, name, version },
		);
	}
	report(
		id: ExecutionId,
		identity: RunIdentity,
		publications: Publication[],
		artifacts: Artifact[],
	): Promise<Execution> {
		return this.serial(
			RunCallbacks.use(callbacks => callbacks.report(id, identity, publications, artifacts)),
			'coordinator.report',
			{ executionId: id },
		);
	}
	publishNext(id: ExecutionId, identity: RunIdentity): Promise<NextStep> {
		return this.serial(
			Effect.gen(function*() {
				const step = yield* (yield* PublicationLedger).next(id, identity);
				return step.kind === 'publish'
					? { ...step, package: yield* (yield* ApprovalGate).forced(id, step.package) }
					: step;
			}),
			'coordinator.publishNext',
			{ executionId: id },
		);
	}
	publishClaim(id: ExecutionId, identity: RunIdentity, purl: string, digest: string): Promise<ClaimStep> {
		return this.serial(
			Effect.gen(function*() {
				const step = yield* (yield* PublicationLedger).claim(id, identity, purl, digest);
				return step.kind === 'publish'
					? { ...step, package: yield* (yield* ApprovalGate).forced(id, step.package) }
					: step;
			}),
			'coordinator.publishClaim',
			{ executionId: id },
		);
	}
	publishReport(id: ExecutionId, identity: RunIdentity, report: PublishReport): Promise<ReportStep> {
		return this.serial(
			PublicationLedger.use(ledger => ledger.report(id, identity, report)),
			'coordinator.publishReport',
			{ executionId: id },
		);
	}
	approve(id: ExecutionId, commitSha: string, actor: Actor, mode: ApprovalMode): Promise<Execution> {
		return this.serial(
			ExecutionControl.use(control => control.approve(id, commitSha, actor, mode)),
			'coordinator.approve',
			{
				executionId: id,
			},
		);
	}
	binaryProgress(id: ExecutionId): Promise<BinaryProgress> {
		return this.run(ExecutionControl.use(control => control.binaryProgress(id)), 'coordinator.binaryProgress', {
			executionId: id,
		});
	}
	approvalReadiness(id: ExecutionId): Promise<ApprovalReadiness> {
		return this.run(ExecutionControl.use(control => control.approvalReadiness(id)), 'coordinator.approvalReadiness', {
			executionId: id,
		});
	}
	gates(repositoryId: number, stream: StreamName): Promise<StreamGates> {
		return this.run(ApprovalGate.use(gate => gate.gates(repositoryId, stream)), 'coordinator.gates', {
			repositoryId,
			stream,
		});
	}
	resolveChecks(id: ExecutionId, choice: CheckChoice, actor: Actor): Promise<Execution> {
		return this.serial(ApprovalGate.use(gate => gate.resolveChecks(id, choice, actor)), 'coordinator.resolveChecks', {
			executionId: id,
		});
	}
	reclaimable(
		repositoryId: number,
		stream: StreamName,
		version: string,
		primary: string,
		conflicts: RefState[],
		restartId?: ExecutionId,
	): Promise<RefState[]> {
		return this.run(
			RefPublication.use(publication =>
				publication.reclaimable(repositoryId, stream, version, primary, conflicts, restartId)
			),
			'coordinator.reclaimable',
			{ repositoryId, stream, version },
		);
	}

	recover(id: ExecutionId, action: RecoveryAction, actor: Actor): Promise<Execution> {
		return this.serial(ExecutionControl.use(control => control.recover(id, action, actor)), 'coordinator.recover', {
			executionId: id,
		});
	}
	cancel(id: ExecutionId, actor: Actor): Promise<Execution> {
		return this.serial(ExecutionControl.use(control => control.cancel(id, actor)), 'coordinator.cancel', {
			executionId: id,
		});
	}
	wake(): Promise<void> {
		return this.run(ExecutionControl.use(control => control.wake), 'coordinator.wake', {});
	}
	receive(delivery: string, repositoryId: number, event: InboxEvent): Promise<void> {
		return this.run(Inbox.use(inbox => inbox.accept(delivery, repositoryId, event)), 'coordinator.receive', {
			repositoryId,
			deliveryId: delivery,
		});
	}
	observeRun(repositoryId: number, runId: number): Promise<void> {
		return this.serial(
			RunObservation.use(observation => observation.observeRun(repositoryId, runId)),
			'coordinator.observeRun',
			{
				repositoryId,
			},
		);
	}
	trackRun(repositoryId: number, runId: number): Promise<void> {
		return this.serial(
			RunObservation.use(observation => observation.trackRun(repositoryId, runId)),
			'coordinator.trackRun',
			{
				repositoryId,
			},
		);
	}
	setupEdited(edit: Omit<SetupEdit, 'due'>, changed: boolean): Promise<boolean> {
		return this.run(SetupEdits.use(edits => edits.edited(edit, changed)), 'coordinator.setupEdited', {});
	}
	alarm(): Promise<void> {
		return this.run(Alarm.use(alarm => alarm.fire), 'coordinator.alarm', {});
	}
}
