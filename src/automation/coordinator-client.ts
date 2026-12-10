import { Context, Effect, Layer, Schema } from 'effect';
import type { RunIdentity } from '@/auth/actions-oidc.ts';
import type { BinaryProgress, PackageTagPage, StreamGates } from '@/contract/views.ts';
import { binaryProgress, packageTagPage, streamGates } from '@/contract/views.ts';
import type { ApprovalReadiness } from '@/domain/approval-readiness.ts';
import { approvalReadinessSchema } from '@/domain/approval-readiness.ts';
import type { Actor } from '@/domain/audit.ts';
import type { ManagerName } from '@/domain/catalog.ts';
import type { ExecutionId } from '@/domain/execution-id.ts';
import type { ExecutionState } from '@/domain/execution-states.ts';
import { executionStates } from '@/domain/execution-states.ts';
import type { Edit } from '@/domain/inventory.ts';
import type { PreparationResult } from '@/domain/preparation-result.ts';
import { fromPromise, fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { ClaimStep, NextStep, PublishReport, ReportStep } from '@/domain/publication-ledger-protocol.ts';
import { claimStep, nextStep, reportStep } from '@/domain/publication-ledger-protocol.ts';
import type { RecoveryAction } from '@/domain/recovery-actions.ts';
import type { RefPlan, RefState } from '@/domain/refs.ts';
import type { CheckChoice } from '@/domain/release-gates.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import type { InboxEvent } from '@/github/webhooks.ts';
import { decodeSync, mutableArray } from '@/kernel/schema/structs.ts';
import type { Publication } from '@/publication/domain/publication.ts';
import {
	automationEventSchema,
	executionSchema,
	preparationOutcomeSchema,
	preparationResultSchema,
	refPlanSchema,
	refStatesSchema,
} from '@/release/adapters/codecs/execution-v1.ts';
import type { DistributionArtifact, DistributionFile } from '@/release/domain/distribution-files.ts';
import type { ApprovalMode } from '@/release/domain/execution/approval-mode.ts';
import type { Artifact, AutomationEvent, Execution, PreparationOutcome } from '@/release/domain/execution/types.ts';
import type { ReleaseSetMember } from '@/release/domain/release-set.ts';
import { releaseSetMembersSchema } from '@/release/domain/release-set.ts';
import type { SetupEdit } from '@/setup/types.ts';

export interface CoordinatorRpc {
	execution(id: ExecutionId): Promise<unknown>;
	enqueue(execution: Execution): Promise<unknown>;
	register(id: ExecutionId, identity: RunIdentity): Promise<unknown>;
	prepared(id: ExecutionId, identity: RunIdentity, edits: Edit[]): Promise<unknown>;
	report(id: ExecutionId, identity: RunIdentity, publications: Publication[], artifacts: Artifact[]): Promise<unknown>;
	refs(
		id: ExecutionId,
		identity: RunIdentity,
		complete?: boolean,
		suppliedFiles?: DistributionFile[],
		artifact?: DistributionArtifact,
		versionTag?: RefState,
	): Promise<unknown>;
	publishRelease(id: ExecutionId, identity: RunIdentity): Promise<unknown>;
	releasePublished(tag: string): Promise<unknown>;
	packagePublished(manager: ManagerName, name: string, version: string): Promise<unknown>;
	publishNext(id: ExecutionId, identity: RunIdentity): Promise<unknown>;
	publishClaim(id: ExecutionId, identity: RunIdentity, purl: string, digest: string): Promise<unknown>;
	publishReport(id: ExecutionId, identity: RunIdentity, report: PublishReport): Promise<unknown>;
	approve(id: ExecutionId, commitSha: string, actor: Actor, mode: ApprovalMode): Promise<unknown>;
	binaryProgress(id: ExecutionId): Promise<unknown>;
	approvalReadiness(id: ExecutionId): Promise<unknown>;
	gates(repositoryId: number, stream: StreamName): Promise<unknown>;
	resolveChecks(id: ExecutionId, choice: CheckChoice, actor: Actor): Promise<unknown>;
	recover(id: ExecutionId, action: RecoveryAction, actor: Actor): Promise<unknown>;
	cancel(id: ExecutionId, actor: Actor): Promise<unknown>;
	wake(): Promise<unknown>;
	receive(delivery: string, repositoryId: number, event: InboxEvent): Promise<unknown>;
	observeRun(repositoryId: number, runId: number): Promise<unknown>;
	trackRun(repositoryId: number, runId: number): Promise<unknown>;
	setupEdited(edit: Omit<SetupEdit, 'due'>, changed: boolean): Promise<unknown>;
	openSubscriptionIssue(
		repository: string,
		repositoryId: number,
		id: string,
		issue: { title: string; body: string },
	): Promise<unknown>;
	preparationVersions(stream: StreamName): Promise<unknown>;
	preparationResults(stream: StreamName, version: string): Promise<unknown>;
	releaseExecutions(stream: StreamName, version: string): Promise<unknown>;
	reclaimable(
		repositoryId: number,
		stream: StreamName,
		version: string,
		primary: string,
		conflicts: RefState[],
		restartId?: ExecutionId,
	): Promise<unknown>;
	packageTags(
		repositoryId: number,
		stream: StreamName,
		apply: boolean,
		after: string | undefined,
		actor: Actor,
	): Promise<unknown>;
	reindex(repositoryId: number): Promise<unknown>;
	releaseEvents(): Promise<unknown>;
	acknowledgeReleaseEvent(id: string): Promise<unknown>;
	startReleaseSet(preparationId: ExecutionId, target: string): Promise<unknown>;
	releaseOperations(preparationId: ExecutionId, workflowId: string): Promise<unknown>;
	reservePublishSlot(preparationId: ExecutionId, workflowId: string, id: ExecutionId): Promise<unknown>;
	operationDelay(preparationId: ExecutionId, workflowId: string, id: ExecutionId): Promise<unknown>;
	advanceReleaseOperation(preparationId: ExecutionId, workflowId: string, id: ExecutionId): Promise<unknown>;
	releaseWorkflowInterrupted(preparationId: ExecutionId, workflowId: string): Promise<unknown>;
	completeReleaseWorkflow(preparationId: ExecutionId, workflowId: string): Promise<unknown>;
}

const strings = mutableArray(Schema.String);
const executionState = Schema.Literals(executionStates);
const executions = mutableArray(executionSchema);

export class CoordinatorClient extends Context.Service<CoordinatorClient, {
	readonly execution: (repositoryId: number, id: ExecutionId) => Effect.Effect<Execution | undefined, DomainError>;
	readonly enqueue: (repositoryId: number, execution: Execution) => Effect.Effect<Execution, DomainError>;
	readonly register: (
		repositoryId: number,
		id: ExecutionId,
		identity: RunIdentity,
	) => Effect.Effect<Execution, DomainError>;
	readonly prepared: (
		repositoryId: number,
		id: ExecutionId,
		identity: RunIdentity,
		edits: Edit[],
	) => Effect.Effect<PreparationResult, DomainError>;
	readonly report: (
		repositoryId: number,
		id: ExecutionId,
		identity: RunIdentity,
		publications: Publication[],
		artifacts: Artifact[],
	) => Effect.Effect<Execution, DomainError>;
	readonly refs: (
		repositoryId: number,
		id: ExecutionId,
		identity: RunIdentity,
		complete: boolean,
		suppliedFiles?: DistributionFile[],
		artifact?: DistributionArtifact,
		versionTag?: RefState,
	) => Effect.Effect<RefPlan, DomainError>;
	readonly publishRelease: (
		repositoryId: number,
		id: ExecutionId,
		identity: RunIdentity,
	) => Effect.Effect<Execution, DomainError>;
	readonly releasePublished: (repositoryId: number, tag: string) => Effect.Effect<void, DomainError>;
	readonly packagePublished: (
		repositoryId: number,
		manager: ManagerName,
		name: string,
		version: string,
	) => Effect.Effect<void, DomainError>;
	readonly publishNext: (
		repositoryId: number,
		id: ExecutionId,
		identity: RunIdentity,
	) => Effect.Effect<NextStep, DomainError>;
	readonly publishClaim: (
		repositoryId: number,
		id: ExecutionId,
		identity: RunIdentity,
		purl: string,
		digest: string,
	) => Effect.Effect<ClaimStep, DomainError>;
	readonly publishReport: (
		repositoryId: number,
		id: ExecutionId,
		identity: RunIdentity,
		report: PublishReport,
	) => Effect.Effect<ReportStep, DomainError>;
	readonly approve: (
		repositoryId: number,
		id: ExecutionId,
		commitSha: string,
		actor: Actor,
		mode: ApprovalMode,
	) => Effect.Effect<Execution, DomainError>;
	readonly binaryProgress: (repositoryId: number, id: ExecutionId) => Effect.Effect<BinaryProgress, DomainError>;
	readonly approvalReadiness: (
		repositoryId: number,
		id: ExecutionId,
	) => Effect.Effect<ApprovalReadiness, DomainError>;
	readonly gates: (repositoryId: number, stream: StreamName) => Effect.Effect<StreamGates, DomainError>;
	readonly resolveChecks: (
		repositoryId: number,
		id: ExecutionId,
		choice: CheckChoice,
		actor: Actor,
	) => Effect.Effect<Execution, DomainError>;
	readonly recover: (
		repositoryId: number,
		id: ExecutionId,
		action: RecoveryAction,
		actor: Actor,
	) => Effect.Effect<Execution, DomainError>;
	readonly cancel: (repositoryId: number, id: ExecutionId, actor: Actor) => Effect.Effect<Execution, DomainError>;
	readonly wake: (repositoryId: number) => Effect.Effect<void, DomainError>;
	readonly receive: (repositoryId: number, delivery: string, event: InboxEvent) => Effect.Effect<void, DomainError>;
	readonly observeRun: (repositoryId: number, runId: number) => Effect.Effect<void, DomainError>;
	readonly trackRun: (repositoryId: number, runId: number) => Effect.Effect<void, DomainError>;
	readonly setupEdited: (
		repositoryId: number,
		edit: Omit<SetupEdit, 'due'>,
		changed: boolean,
	) => Effect.Effect<boolean, DomainError>;
	readonly openSubscriptionIssue: (
		repositoryId: number,
		repository: string,
		id: string,
		issue: { title: string; body: string },
	) => Effect.Effect<void, DomainError>;
	readonly preparationVersions: (repositoryId: number, stream: StreamName) => Effect.Effect<string[], DomainError>;
	readonly preparationResults: (
		repositoryId: number,
		stream: StreamName,
		version: string,
	) => Effect.Effect<PreparationOutcome[], DomainError>;
	readonly releaseExecutions: (
		repositoryId: number,
		stream: StreamName,
		version: string,
	) => Effect.Effect<Execution[], DomainError>;
	readonly reclaimable: (
		repositoryId: number,
		stream: StreamName,
		version: string,
		primary: string,
		conflicts: RefState[],
		restartId?: ExecutionId,
	) => Effect.Effect<RefState[], DomainError>;
	readonly packageTags: (
		repositoryId: number,
		stream: StreamName,
		apply: boolean,
		after: string | undefined,
		actor: Actor,
	) => Effect.Effect<PackageTagPage, DomainError>;
	readonly reindex: (repositoryId: number) => Effect.Effect<number, DomainError>;
	readonly releaseEvents: (repositoryId: number) => Effect.Effect<AutomationEvent[], DomainError>;
	readonly acknowledgeReleaseEvent: (repositoryId: number, id: string) => Effect.Effect<void, DomainError>;
	readonly startReleaseSet: (
		repositoryId: number,
		preparationId: ExecutionId,
		target: string,
	) => Effect.Effect<Execution[], DomainError>;
	readonly releaseOperations: (
		repositoryId: number,
		preparationId: ExecutionId,
		workflowId: string,
	) => Effect.Effect<ReleaseSetMember[], DomainError>;
	readonly reservePublishSlot: (
		repositoryId: number,
		preparationId: ExecutionId,
		workflowId: string,
		id: ExecutionId,
	) => Effect.Effect<number, DomainError>;
	readonly operationDelay: (
		repositoryId: number,
		preparationId: ExecutionId,
		workflowId: string,
		id: ExecutionId,
	) => Effect.Effect<number, DomainError>;
	readonly advanceReleaseOperation: (
		repositoryId: number,
		preparationId: ExecutionId,
		workflowId: string,
		id: ExecutionId,
	) => Effect.Effect<ExecutionState, DomainError>;
	readonly releaseWorkflowInterrupted: (
		repositoryId: number,
		preparationId: ExecutionId,
		workflowId: string,
	) => Effect.Effect<void, DomainError>;
	readonly completeReleaseWorkflow: (
		repositoryId: number,
		preparationId: ExecutionId,
		workflowId: string,
	) => Effect.Effect<void, DomainError>;
}>()('beepboop/automation/CoordinatorClient') {
	static layer(coordinator: (repositoryId: number) => CoordinatorRpc): Layer.Layer<CoordinatorClient> {
		const call = <S extends Schema.ConstraintDecoder<unknown>>(
			schema: S,
			repositoryId: number,
			rpc: (stub: CoordinatorRpc) => Promise<unknown>,
		): Effect.Effect<S['Type'], DomainError> =>
			fromPromise(() => rpc(coordinator(repositoryId))).pipe(
				Effect.filterOrElse(Schema.is(schema), value => fromSync(() => decodeSync(schema, value))),
			);
		const send = (
			repositoryId: number,
			rpc: (stub: CoordinatorRpc) => Promise<unknown>,
		): Effect.Effect<void, DomainError> => call(Schema.Undefined, repositoryId, rpc);
		return Layer.succeed(CoordinatorClient, {
			execution: (repositoryId, id) =>
				call(Schema.UndefinedOr(executionSchema), repositoryId, rpc => rpc.execution(id)),
			enqueue: (repositoryId, execution) => call(executionSchema, repositoryId, rpc => rpc.enqueue(execution)),
			register: (repositoryId, id, identity) => call(executionSchema, repositoryId, rpc => rpc.register(id, identity)),
			prepared: (repositoryId, id, identity, edits) =>
				call(preparationResultSchema, repositoryId, rpc => rpc.prepared(id, identity, edits)),
			report: (repositoryId, id, identity, publications, artifacts) =>
				call(executionSchema, repositoryId, rpc => rpc.report(id, identity, publications, artifacts)),
			refs: (repositoryId, id, identity, complete, suppliedFiles, artifact, versionTag) =>
				call(refPlanSchema, repositoryId, rpc => rpc.refs(id, identity, complete, suppliedFiles, artifact, versionTag)),
			publishRelease: (repositoryId, id, identity) =>
				call(executionSchema, repositoryId, rpc => rpc.publishRelease(id, identity)),
			releasePublished: (repositoryId, tag) => send(repositoryId, rpc => rpc.releasePublished(tag)),
			packagePublished: (repositoryId, manager, name, version) =>
				send(repositoryId, rpc => rpc.packagePublished(manager, name, version)),
			publishNext: (repositoryId, id, identity) => call(nextStep, repositoryId, rpc => rpc.publishNext(id, identity)),
			publishClaim: (repositoryId, id, identity, purl, digest) =>
				call(claimStep, repositoryId, rpc => rpc.publishClaim(id, identity, purl, digest)),
			publishReport: (repositoryId, id, identity, report) =>
				call(reportStep, repositoryId, rpc => rpc.publishReport(id, identity, report)),
			approve: (repositoryId, id, commitSha, actor, mode) =>
				call(executionSchema, repositoryId, rpc => rpc.approve(id, commitSha, actor, mode)),
			binaryProgress: (repositoryId, id) => call(binaryProgress, repositoryId, rpc => rpc.binaryProgress(id)),
			approvalReadiness: (repositoryId, id) =>
				call(approvalReadinessSchema, repositoryId, rpc => rpc.approvalReadiness(id)),
			gates: (repositoryId, stream) => call(streamGates, repositoryId, rpc => rpc.gates(repositoryId, stream)),
			resolveChecks: (repositoryId, id, choice, actor) =>
				call(executionSchema, repositoryId, rpc => rpc.resolveChecks(id, choice, actor)),
			recover: (repositoryId, id, action, actor) =>
				call(executionSchema, repositoryId, rpc => rpc.recover(id, action, actor)),
			cancel: (repositoryId, id, actor) => call(executionSchema, repositoryId, rpc => rpc.cancel(id, actor)),
			wake: repositoryId => send(repositoryId, rpc => rpc.wake()),
			receive: (repositoryId, delivery, event) => send(repositoryId, rpc => rpc.receive(delivery, repositoryId, event)),
			observeRun: (repositoryId, runId) => send(repositoryId, rpc => rpc.observeRun(repositoryId, runId)),
			trackRun: (repositoryId, runId) => send(repositoryId, rpc => rpc.trackRun(repositoryId, runId)),
			setupEdited: (repositoryId, edit, changed) =>
				call(Schema.Boolean, repositoryId, rpc => rpc.setupEdited(edit, changed)),
			openSubscriptionIssue: (repositoryId, repository, id, issue) =>
				send(repositoryId, rpc => rpc.openSubscriptionIssue(repository, repositoryId, id, issue)),
			preparationVersions: (repositoryId, stream) =>
				call(strings, repositoryId, rpc => rpc.preparationVersions(stream)),
			preparationResults: (repositoryId, stream, version) =>
				call(mutableArray(preparationOutcomeSchema), repositoryId, rpc => rpc.preparationResults(stream, version)),
			releaseExecutions: (repositoryId, stream, version) =>
				call(executions, repositoryId, rpc => rpc.releaseExecutions(stream, version)),
			reclaimable: (repositoryId, stream, version, primary, conflicts, restartId) =>
				call(
					refStatesSchema,
					repositoryId,
					rpc => rpc.reclaimable(repositoryId, stream, version, primary, conflicts, restartId),
				),
			packageTags: (repositoryId, stream, apply, after, actor) =>
				call(
					packageTagPage,
					repositoryId,
					rpc => rpc.packageTags(repositoryId, stream, apply, after, actor),
				),
			reindex: repositoryId => call(Schema.Finite, repositoryId, rpc => rpc.reindex(repositoryId)),
			releaseEvents: repositoryId =>
				call(mutableArray(automationEventSchema), repositoryId, rpc => rpc.releaseEvents()),
			acknowledgeReleaseEvent: (repositoryId, id) => send(repositoryId, rpc => rpc.acknowledgeReleaseEvent(id)),
			startReleaseSet: (repositoryId, preparationId, target) =>
				call(executions, repositoryId, rpc => rpc.startReleaseSet(preparationId, target)),
			releaseOperations: (repositoryId, preparationId, workflowId) =>
				call(releaseSetMembersSchema, repositoryId, rpc => rpc.releaseOperations(preparationId, workflowId)),
			reservePublishSlot: (repositoryId, preparationId, workflowId, id) =>
				call(Schema.Finite, repositoryId, rpc => rpc.reservePublishSlot(preparationId, workflowId, id)),
			operationDelay: (repositoryId, preparationId, workflowId, id) =>
				call(Schema.Finite, repositoryId, rpc => rpc.operationDelay(preparationId, workflowId, id)),
			advanceReleaseOperation: (repositoryId, preparationId, workflowId, id) =>
				call(executionState, repositoryId, rpc => rpc.advanceReleaseOperation(preparationId, workflowId, id)),
			releaseWorkflowInterrupted: (repositoryId, preparationId, workflowId) =>
				send(repositoryId, rpc => rpc.releaseWorkflowInterrupted(preparationId, workflowId)),
			completeReleaseWorkflow: (repositoryId, preparationId, workflowId) =>
				send(repositoryId, rpc => rpc.completeReleaseWorkflow(preparationId, workflowId)),
		});
	}
}
