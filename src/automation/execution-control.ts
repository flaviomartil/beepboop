import { Clock, Context, Effect, Layer } from 'effect';
import { ApprovalGate } from '@/automation/approval-gate.ts';
import { Dispatcher } from '@/automation/dispatcher.ts';
import { GitHubReleases } from '@/automation/github-releases.ts';
import { restatePreparation } from '@/automation/preparation-pull-requests.ts';
import { RefPublication } from '@/automation/ref-publication.ts';
import { ReleaseSets } from '@/automation/release-sets.ts';
import { runJobs } from '@/automation/run-jobs.ts';
import { Automation } from '@/automation/service.ts';
import { wakeUp } from '@/automation/wake-up.ts';
import type { BinaryProgress } from '@/contract/views.ts';
import type { ApprovalReadiness } from '@/domain/approval-readiness.ts';
import type { Actor } from '@/domain/audit.ts';
import { binaryLegs } from '@/domain/binary-platforms.ts';
import { startApprover } from '@/domain/execution-approvers.ts';
import { retiredStates, statesAfterApproval, statesWaitingForDispatch } from '@/domain/execution-state-groups.ts';
import { matches, sha } from '@/domain/parsing/schema-result.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { logRecovered } from '@/domain/problems/failure-log.ts';
import type { RecoveryAction } from '@/domain/recovery-actions.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { approvalShaPattern } from '@/domain/release-start.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { readReleaseById } from '@/github/release-resources.ts';
import type { GitHubWorkflowRun } from '@/github/resources.ts';
import { classifyJob, jobProgressState } from '@/github/run-state.ts';
import { cancelWorkflowRun, readWorkflowRunById } from '@/github/workflow-run-resources.ts';
import { expiresAfter } from '@/kernel/schema/timestamp.ts';
import type { Committed } from '@/persistence/durable/journal.ts';
import { Journal } from '@/persistence/durable/journal.ts';
import { DurableStorage } from '@/persistence/durable/storage.ts';
import { identifyExecution } from '@/release/adapters/codecs/execution-v1.ts';
import type { ApprovalMode } from '@/release/domain/execution/approval-mode.ts';
import {
	deriveExecution,
	inState,
	neverDispatched,
	recoverable,
	reopened,
} from '@/release/domain/execution/execution.ts';
import {
	cancelledBy,
	readyForFreshRun,
	reopenedForApproval,
	restartedRelease,
	withoutApprovalRequest,
} from '@/release/domain/execution/transitions.ts';
import type { Execution, PreparationOutcome, ReleaseStarted } from '@/release/domain/execution/types.ts';
import { preparationBody } from '@/release/domain/managed.ts';
import { downstreamOperations } from '@/release/domain/planning/downstream-operations.ts';
import { AlarmPlanner } from '@/release/services/coordinator/alarm-planner.ts';
import { Background } from '@/release/services/coordinator/background.ts';
import { Executions, RepositoryRevisions } from '@/release/services/coordinator/executions.ts';
import { SubscriptionIssues } from '@/release/services/coordinator/subscription-issues.ts';

function startedPreparation(prior: Execution, started: ReleaseStarted): Execution {
	const upgraded: Execution = { ...prior, started };
	return upgraded.preparation?._tag === 'Managed'
		? {
			...upgraded,
			preparation: {
				...upgraded.preparation,
				body: upgraded.preparation.body.replace(preparationBody(prior), preparationBody(upgraded)),
			},
		}
		: upgraded;
}

export class ExecutionControl extends Context.Service<ExecutionControl, {
	readonly execution: (id: string) => Effect.Effect<Execution | undefined, DomainError>;
	readonly preparationVersions: (stream: StreamName) => Effect.Effect<string[], DomainError>;
	readonly preparationResults: (
		stream: StreamName,
		version: string,
	) => Effect.Effect<PreparationOutcome[], DomainError>;
	readonly releaseExecutions: (stream: StreamName, version: string) => Effect.Effect<Execution[], DomainError>;
	readonly reindex: (repositoryId: number) => Effect.Effect<number, DomainError>;
	readonly exportJournal: Effect.Effect<{ key: string; value: unknown }[], DomainError>;
	readonly openSubscriptionIssue: (
		repository: string,
		repositoryId: number,
		id: string,
		issue: { title: string; body: string },
	) => Effect.Effect<void, DomainError>;
	readonly enqueue: (execution: Execution) => Effect.Effect<Execution, DomainError>;
	readonly approve: (
		id: string,
		commitSha: string,
		actor: Actor,
		mode: ApprovalMode,
	) => Effect.Effect<Execution, DomainError>;
	readonly approvalReadiness: (id: string) => Effect.Effect<ApprovalReadiness, DomainError>;
	readonly binaryProgress: (id: string) => Effect.Effect<BinaryProgress, DomainError>;
	readonly recover: (id: string, action: RecoveryAction, actor: Actor) => Effect.Effect<Execution, DomainError>;
	readonly cancel: (id: string, actor: Actor) => Effect.Effect<Execution, DomainError>;
	readonly wake: Effect.Effect<void, DomainError>;
}>()('beepboop/automation/ExecutionControl') {
	static readonly layer = Layer.effect(
		ExecutionControl,
		Effect.gen(function*() {
			const { gateway, store } = yield* Automation;
			const storage = yield* DurableStorage;
			const journal = yield* Journal;
			const executions = yield* Executions;
			const subscriptionIssues = yield* SubscriptionIssues;
			const revisions = yield* RepositoryRevisions;
			const planner = yield* AlarmPlanner;
			const background = yield* Background;
			const sets = yield* ReleaseSets;
			const gate = yield* ApprovalGate;
			const refs = yield* RefPublication;
			const releases = yield* GitHubReleases;
			const dispatcher = yield* Dispatcher;
			const wake = wakeUp(sets, planner);

			const supersededExecutions = Effect.fnUntraced(
				function*(incoming: Execution, operations: ReadonlyMap<string, string>) {
					if (incoming.configuration.streams[incoming.stream]?.concurrency !== 'supersede-pending') return [];
					const now = yield* Clock.currentTimeMillis;
					return (yield* executions.all).filter(old =>
						old.stream === incoming.stream && operations.has(old.operation) && operations.get(old.operation) !== old.id
						&& statesWaitingForDispatch.includes(old.state)
					).map((old): Execution => (inState({
						...old,

						reason: 'Superseded before dispatch',
						updatedAt: now,
					}, 'cancelled')));
				},
			);
			const supersedePending = Effect.fnUntraced(function*(incoming: Execution) {
				for (const cancelled of yield* supersededExecutions(incoming, new Map([[incoming.operation, incoming.id]]))) {
					yield* executions.put(cancelled);
				}
			});
			const storeReleasePlan = Effect.fnUntraced(function*(releaseExecution: Execution, existing: boolean) {
				if (
					releaseExecution.operation !== releaseOperation || releaseExecution.releaseSet
					|| releaseExecution.trigger.kind !== 'release'
				) {
					return false;
				}
				const stream = releaseExecution.configuration.streams[releaseExecution.stream];
				if (!stream) return yield* precondition('Unknown release stream');
				const operations = yield* Effect.fromResult(downstreamOperations(stream));
				if (!operations.length) return false;
				const repository = yield* revisions.get(releaseExecution.repositoryId);
				if (!repository) return yield* precondition('Release repository unavailable');
				const source = yield* revisions.inventoryAt(releaseExecution);
				const configuration = releaseExecution.configurationSha === releaseExecution.sourceSha
					? source
					: yield* revisions.inventoryAt({ ...releaseExecution, sourceSha: releaseExecution.configurationSha });
				const revision = {
					defaultBranch: repository.defaultBranch,
					inventory: { ...source, workflows: configuration.workflows },
				};
				const entries: Committed[] = [];
				const incoming = new Map<string, string>([[releaseExecution.operation, releaseExecution.id]]);
				for (const operation of operations) {
					const member = yield* deriveExecution(releaseExecution, revision, {
						operation,
						stream: releaseExecution.stream,
						trigger: releaseExecution.trigger,
						sourceSha: releaseExecution.sourceSha,
						version: releaseExecution.version,
					});
					if (!(yield* executions.stored(member.id))) {
						incoming.set(operation, member.id);
						entries.push({
							entity: 'execution',
							id: member.id,
							repositoryId: member.repositoryId,
							value: identifyExecution(member),
						});
					}
				}
				if (!existing) {
					for (const cancelled of yield* supersededExecutions(releaseExecution, incoming)) {
						entries.push({
							entity: 'execution',
							id: cancelled.id,
							repositoryId: cancelled.repositoryId,
							value: cancelled,
						});
					}
					entries.unshift({
						entity: 'execution',
						id: releaseExecution.id,
						repositoryId: releaseExecution.repositoryId,
						value: identifyExecution(releaseExecution),
					});
				}
				const [first, ...rest] = entries;
				if (first) {
					yield* executions.commit([first, ...rest], [yield* planner.reconcileWrite(yield* Clock.currentTimeMillis)]);
				}
				return true;
			});

			const restate = Effect.fnUntraced(function*(prior: Execution, upgraded: Execution) {
				const previous = preparationBody(prior);
				const next = preparationBody(upgraded);
				const result = upgraded.preparation?.result;
				if (result?.kind === 'pull-request' && previous !== next) {
					const work = restatePreparation(
						gateway,
						upgraded.repository,
						upgraded.repositoryId,
						result.url,
						previous,
						next,
					).pipe(logRecovered('preparation.restate-failed', { executionId: upgraded.id, url: result.url }));
					yield* background.fork(work);
				}
			});
			const restartPreparation = Effect.fnUntraced(function*(prior: Execution, started: ReleaseStarted) {
				const upgraded = startedPreparation(prior, prior.started?.force ? { ...started, force: true } : started);
				yield* dispatcher.redispatch(upgraded, reopened(upgraded.publications), { kind: 'start-requested' });
				yield* supersedePending(upgraded);
				yield* restate(prior, upgraded);
				return yield* executions.get(upgraded.id);
			});
			const restartRelease = Effect.fnUntraced(function*(prior: Execution, request: Execution) {
				const restart = restartedRelease(prior, request);
				switch (restart.kind) {
					case 'unchanged':
						return prior;
					case 'redispatch':
						yield* dispatcher.redispatch(restart.execution, restart.publications, { kind: 'forced-restart' });
						return yield* executions.get(prior.id);
					case 'fresh-run':
					case 'awaiting-approval':
						yield* executions.put(restart.execution);
						yield* wake;
						return restart.execution;
				}
			});
			const dispatchCurrentWorkflow = Effect.fnUntraced(function*(execution: Execution) {
				const clock = yield* Clock.Clock;
				if (execution.operation !== releaseOperation || !retiredStates.includes(execution.state)) {
					return yield* precondition('Only a failed or cancelled release can run the current workflow');
				}
				if (neverDispatched(execution)) {
					return yield* precondition('Publish this release first; it never ran');
				}
				const record = yield* store.repositories.get(execution.repositoryId);
				const current = record
					&& (record.configuration?.streams[execution.stream]?.release.workflow?.ref ?? record.defaultBranch);
				const workflow = execution.workflow && current && current !== execution.workflow.ref
					? { ...execution.workflow, ref: current }
					: execution.workflow;
				if (!(yield* refs.versionTagged(execution))) {
					return yield* precondition(
						`The version tags of ${execution.version ?? 'this release'} do not all target ${
							execution.sourceSha.slice(0, 12)
						}; retry the operation instead`,
					);
				}
				yield* executions.put({
					...readyForFreshRun(execution, workflow),
					currentWorkflow: true,
					reason: `Dispatching the current ${execution.workflow?.file ?? 'workflow'} for ${
						execution.sourceSha.slice(0, 12)
					}`,
				});
				yield* planner.requestReconcile(clock.currentTimeMillisUnsafe());
			});

			return ExecutionControl.of({
				execution: executions.stored,
				preparationVersions: stream =>
					executions.all.pipe(
						Effect.map(all => [
							...new Set(
								all.flatMap(execution =>
									execution.stream === stream && execution.state === 'succeeded' && execution.version
										&& execution.preparation?.result
										? [execution.version]
										: []
								),
							),
						]),
					),
				preparationResults: (stream, version) =>
					executions.all.pipe(Effect.map(all =>
						all.flatMap(execution => {
							const result = execution.preparation?.result;
							return result && execution.stream === stream && execution.version === version
									&& execution.state === 'succeeded'
								? [{ result, ...(execution.started ? { started: execution.started } : {}) }]
								: [];
						})
					)),
				releaseExecutions: (stream, version) =>
					executions.all.pipe(Effect.map(all =>
						all
							.filter(execution =>
								execution.operation === releaseOperation && execution.stream === stream && execution.version === version
							)
							.sort((left, right) => right.createdAt - left.createdAt)
					)),
				reindex: repositoryId => journal.reindex(repositoryId),
				exportJournal: storage.dump,
				openSubscriptionIssue: Effect.fnUntraced(function*(
					repository: string,
					repositoryId: number,
					id: string,
					issue: { title: string; body: string },
				) {
					if (yield* subscriptionIssues.opened(id)) return;
					yield* gateway.ensureIssue(repository, repositoryId, issue);
					yield* subscriptionIssues.markOpened(id);
				}),
				enqueue: Effect.fnUntraced(function*(execution: Execution) {
					if (Boolean(execution.workflow) === (execution.preparation?._tag === 'Managed')) {
						return yield* precondition('Execution needs exactly one runner');
					}
					const prior = yield* executions.stored(execution.id);
					if (prior?.operation === prepareOperation && prior.versionPrMerge !== execution.versionPrMerge) {
						return yield* precondition(
							`${execution.version} of ${execution.stream} is already being prepared with versionPrMerge ${
								prior.versionPrMerge ?? 'from the stream'
							}`,
						);
					}
					if (
						prior?.state === 'awaiting-approval' && prior.approvedBy === undefined
						&& execution.approvedBy === startApprover
					) {
						const started = withoutApprovalRequest({
							...prior,
							approvedBy: execution.approvedBy,
							...(execution.started ? { started: execution.started } : {}),
							...(execution.initiatedBy ? { initiatedBy: execution.initiatedBy } : {}),
						});
						yield* executions.put(started);
						return started;
					}
					if (prior?.operation === releaseOperation && execution.approvedBy === startApprover) {
						return yield* restartRelease(prior, execution);
					}
					if (prior?.operation === prepareOperation && execution.started && retiredStates.includes(prior.state)) {
						return yield* restartPreparation(prior, execution.started);
					}
					if (
						prior?.operation === prepareOperation && execution.started
						&& (!prior.started || (execution.started.force && !prior.started.force))
					) {
						const upgraded = startedPreparation(prior, execution.started);
						yield* executions.put(upgraded);
						yield* restate(prior, upgraded);
						return upgraded;
					}
					if (prior) return prior;
					if (!(yield* storeReleasePlan(execution, false))) {
						yield* supersedePending(execution);
						yield* executions.put(execution);
					}
					return execution;
				}),
				approve: Effect.fnUntraced(
					function*(id: string, commitSha: string, actor: Actor, mode: ApprovalMode) {
						const execution = yield* executions.get(id);
						const reference = yield* Effect.fromResult(matches(commitSha, approvalShaPattern));
						const commit = yield* Effect.fromResult(sha(execution.sourceSha));
						if (
							mode === 'force' && commit === reference && execution.approvedAt !== undefined
							&& statesAfterApproval.includes(execution.state)
						) return execution;
						if (execution.state !== 'awaiting-approval' || !commit.startsWith(reference)) {
							return yield* precondition('This release is not waiting for you to publish that commit');
						}
						return yield* gate.approve(execution, actor, mode);
					},
				),
				approvalReadiness: Effect.fnUntraced(function*(id: string) {
					const execution = yield* executions.get(id);
					if (execution.state !== 'awaiting-approval') {
						return { problems: [], blocked: ['This release is not waiting for you to publish it'] };
					}
					const [conflict, incomplete, problems] = yield* Effect.all([
						refs.tagProblem(execution),
						gate.metadataBlocks(execution),
						Effect.result(gate.problems(execution)),
					], { concurrency: 'unbounded' });
					if (conflict) return { problems: [], blocked: [`${conflict}. Release a new version.`] };
					if (incomplete.length) return { problems: [], blocked: incomplete };
					return { problems: yield* Effect.fromResult(problems), blocked: [] };
				}),
				binaryProgress: Effect.fnUntraced(function*(id: string) {
					const execution = yield* executions.get(id);
					const release = execution.workflow?.setup?.binaries;
					if (!release || !execution.version) return { legs: [], assets: [] };
					const legs = binaryLegs(release, execution.version);
					const token = yield* gateway.token(execution.repository, execution.repositoryId, { actions: 'read' });
					const jobs = execution.runId
						? (yield* runJobs(
							gateway,
							execution.repository,
							{ id: execution.runId, run_attempt: execution.runAttempt ?? 1 },
							token,
						))
						: [];
					const draft = execution.draftRelease;
					const uploaded = new Set(
						draft
							? (yield* readReleaseById(
								gateway,
								execution.repository,
								draft.id,
								yield* gateway.token(execution.repository, execution.repositoryId, { contents: 'write' }),
							))?.assets.map(asset => asset.name) ?? []
							: [],
					);
					return {
						legs: legs.map(leg => {
							const job = jobs.find(entry => entry.name === leg.job);
							const kind = job ? classifyJob(job).kind : 'waiting';
							return {
								build: leg.build,
								target: leg.target,
								job: leg.job,
								state: jobProgressState(kind, job?.status === 'completed'),
								kind,
								...(job ? { status: job.status, conclusion: job.conclusion } : {}),
								...(job?.started_at ? { startedAt: job.started_at } : {}),
								...(job?.completed_at ? { completedAt: job.completed_at } : {}),
							};
						}),
						assets: legs.map(leg => ({
							build: leg.build,
							target: leg.target,
							name: leg.asset,
							uploaded: uploaded.has(leg.asset),
						})),
					} satisfies BinaryProgress;
				}),
				recover: Effect.fnUntraced(function*(id: string, action: RecoveryAction, actor: Actor) {
					const clock = yield* Clock.Clock;
					if (action === 'reconcile') yield* executions.releaseQuarantine(id);
					const execution = yield* executions.get(id);
					const takeover = action === 'reconcile' || execution.operation !== releaseOperation
						? undefined
						: (yield* executions.all).find(other =>
							other.id !== execution.id && other.operation === releaseOperation && other.stream === execution.stream
							&& other.version === execution.version && (other.reclaims?.length ?? 0) > 0
							&& !retiredStates.includes(other.state)
						);
					if (takeover) {
						return yield* precondition(
							`Release ${takeover.id} takes over the version tag of ${execution.version}; retry that release instead`,
						);
					}
					if (action === 'redispatch') yield* dispatchCurrentWorkflow(execution);
					else if (action === 'retry') {
						if (!retiredStates.includes(execution.state)) {
							return yield* precondition('Only failed or cancelled executions can be retried');
						}
						if (execution.operation === prepareOperation && !execution.preparation) {
							return yield* precondition('This preparation has no plan; prepare the release from Prepare a release');
						}
						if (execution.artifacts.some((a) => !expiresAfter(a.expiresAt, clock.currentTimeMillisUnsafe()))) {
							return yield* precondition('Artifacts expired; use the configured preparation/recovery producer');
						}
						if (execution.operation === releaseOperation && neverDispatched(execution)) {
							yield* executions.put(reopenedForApproval(execution));
							yield* wake;
						} else {
							yield* dispatcher.redispatch(execution, reopened(execution.publications), { kind: 'retry-requested' });
						}
					} else {
						const published = yield* releases.published(execution);
						if (published.state === 'succeeded') yield* storeReleasePlan(published, true);
						if (published !== execution) yield* executions.put(published);
						yield* wake;
					}
					yield* sets.resume(execution);
					yield* store.audit(actor, `execution.${action}`, id);
					return yield* executions.get(id);
				}),
				cancel: Effect.fnUntraced(function*(id: string, actor: Actor) {
					const execution = yield* executions.get(id);
					if (execution.state === 'succeeded' || (execution.state === 'cancelled' && !recoverable(execution))) {
						return yield* precondition('Execution has already finished');
					}
					if (execution.runId) {
						const token = yield* gateway.token(execution.repository, execution.repositoryId, {
							contents: 'read',
							actions: 'write',
						});
						const workflowRunCompletedSuccessfully = (run: GitHubWorkflowRun) =>
							run.status === 'completed' && run.conclusion === 'success';
						const executionIsVerifyingPublications = execution.state === 'verifying';
						const run = yield* readWorkflowRunById(gateway, execution.repository, execution.runId, token);
						if (workflowRunCompletedSuccessfully(run) && !executionIsVerifyingPublications) {
							return yield* precondition('Workflow run has already completed successfully; reconcile this execution');
						}
						if (run.status !== 'completed') {
							const cancelled = yield* Effect.result(cancelWorkflowRun(gateway, execution.repository, run.id, token));
							const checked = yield* Effect.result(readWorkflowRunById(gateway, execution.repository, run.id, token));
							const workflowRunSucceededDuringCancellation = checked._tag === 'Success'
								&& workflowRunCompletedSuccessfully(checked.success);
							if (workflowRunSucceededDuringCancellation && !executionIsVerifyingPublications) {
								return yield* precondition('Workflow run has already completed successfully; reconcile this execution');
							}
							if (cancelled._tag === 'Failure' && !workflowRunSucceededDuringCancellation) {
								return yield* cancelled.failure;
							}
						}
					}
					const next = cancelledBy(execution, actor);
					yield* executions.put(next);
					yield* store.audit(actor, 'execution.cancel', id);
					return next;
				}),
				wake,
			});
		}),
	);
}
