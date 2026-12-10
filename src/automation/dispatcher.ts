import { Clock, Context, Effect, Layer } from 'effect';
import { GitHubReleases } from '@/automation/github-releases.ts';
import { PublicationRecheck } from '@/automation/publication-recheck.ts';
import { RefPublication } from '@/automation/ref-publication.ts';
import { ReleaseCommits } from '@/automation/release-commits.ts';
import { ReleaseSets } from '@/automation/release-sets.ts';
import { runJobs } from '@/automation/run-jobs.ts';
import { Automation } from '@/automation/service.ts';
import { runningStates, statesAwaitingTheDispatchedWorkflowRun } from '@/domain/execution-state-groups.ts';
import { recover } from '@/domain/problems/classify.ts';
import { decodeError } from '@/domain/problems/decoding.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { logFailure } from '@/domain/problems/failure-log.ts';
import { executionIdInput, titleInput } from '@/domain/workflow-inputs.ts';
import { workflowPath } from '@/domain/workflow-path.ts';
import type { GitHubWorkflowRun } from '@/github/resources.ts';
import type { GitHubRunResult } from '@/github/run-state.ts';
import { classifyRun } from '@/github/run-state.ts';
import { GitHubRejection } from '@/github/transport.ts';
import {
	dispatchWorkflowRun,
	listWorkflowDispatchRuns,
	readWorkflowRunById,
	rerunFailedWorkflowRunJobs,
} from '@/github/workflow-run-resources.ts';
import { structurallyEqual } from '@/kernel/collections/structural-equality.ts';
import type { Publication } from '@/publication/domain/publication.ts';
import { LedgerStore } from '@/publication/ledger/service.ts';
import { released, runHolder } from '@/publication/ledger.ts';
import {
	dependenciesReady,
	dispatchingSince,
	expectedRunTitle,
	inState,
	recheckable,
	reopened,
	runTitle,
	settleRun,
} from '@/release/domain/execution/execution.ts';
import { resolveInputs } from '@/release/domain/execution/outputs.ts';
import { githubFailureReason } from '@/release/domain/execution/run-labels.ts';
import type { RedispatchCause } from '@/release/domain/execution/transitions.ts';
import { redispatched } from '@/release/domain/execution/transitions.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import { AlarmPlanner } from '@/release/services/coordinator/alarm-planner.ts';
import { Executions } from '@/release/services/coordinator/executions.ts';

const automaticRetries = 3;

export class Dispatcher extends Context.Service<Dispatcher, {
	readonly dispatch: (
		execution: Execution,
		executions: Execution[],
		active: Execution[],
		busy: Set<string>,
	) => Effect.Effect<void, DomainError>;
	readonly redispatch: (
		execution: Execution,
		publications: Publication[],
		cause: RedispatchCause,
	) => Effect.Effect<void, DomainError>;
}>()('beepboop/automation/Dispatcher') {
	static readonly layer = Layer.effect(
		Dispatcher,
		Effect.gen(function*() {
			const { gateway } = yield* Automation;
			const executions = yield* Executions;
			const commits = yield* ReleaseCommits;
			const refs = yield* RefPublication;
			const releases = yield* GitHubReleases;
			const sets = yield* ReleaseSets;
			const ledgers = yield* LedgerStore;
			const planner = yield* AlarmPlanner;
			const recheck = yield* PublicationRecheck;

			const redispatch = Effect.fnUntraced(function*(
				execution: Execution,
				publications: Publication[],
				cause: RedispatchCause,
			) {
				const clock = yield* Clock.Clock;
				const token = yield* gateway.token(execution.repository, execution.repositoryId, {
					contents: 'read',
					actions: 'write',
				});
				const run = execution.runId
					? yield* readWorkflowRunById(gateway, execution.repository, execution.runId, token)
					: null;
				const moved = yield* commits.moved(
					execution,
					token,
					typeof run?.head_branch === 'string' ? run.head_branch : undefined,
				);
				if (
					moved
					&& !(run !== null && run.head_sha === execution.sourceSha && (yield* refs.versionTagged(execution)))
				) return yield* precondition(moved);
				if (run !== null && execution.trigger.kind === 'observed' && run.conclusion === 'success') {
					return yield* precondition(
						`Workflow run ${run.id} succeeded, so it has no failed jobs to re-run. Fix the reported problem and re-run the workflow on GitHub`,
					);
				}
				if (run !== null && (run.head_sha === execution.sourceSha || execution.currentWorkflow)) {
					yield* rerunFailedWorkflowRunJobs(gateway, execution.repository, run.id, token);
					yield* executions.put(
						redispatched(execution, publications, cause, {
							kind: 'rerun-failed-jobs',
							runAttempt: run.run_attempt,
						}),
					);
				} else {
					yield* executions.put(redispatched(execution, publications, cause, { kind: 'new-run' }));
				}
				yield* planner.requestReconcile(clock.currentTimeMillisUnsafe());
			});
			const retryable = Effect.fnUntraced(function*(
				execution: Execution,
				run: Pick<GitHubWorkflowRun, 'id' | 'run_attempt'>,
				result: GitHubRunResult,
			) {
				// Classify GitHub first: ledger evidence must never override cancellation,
				// action required, a startup failure, or incomplete/unknown job evidence.
				if (!result.retry) return false;
				const ledger = yield* ledgers.get(execution.id);
				if (ledger === undefined) return result.retry === 'runner-unassigned';
				const open = ledger.records.filter(record => record.required && !released(record));
				if (!open.length) return false;
				const holder = runHolder(run.id, run.run_attempt);
				return open.every(record =>
					(record.status.state === 'failed-retryable' && record.status.holder === holder)
					|| (result.retry === 'runner-unassigned' && record.status.state === 'planned')
				);
			});
			const dispatch = Effect.fnUntraced(function*(
				execution: Execution,
				all: Execution[],
				active: Execution[],
				busy: Set<string>,
			) {
				const clock = yield* Clock.Clock;
				const workflow = execution.workflow;
				if (!workflow) return yield* precondition('Execution has no runner');
				const token = yield* gateway.token(execution.repository, execution.repositoryId, {
					contents: 'read',
					actions: 'write',
				});
				if (execution.runId) {
					const runId = execution.runId;
					const run = yield* readWorkflowRunById(gateway, execution.repository, runId, token);
					if (run.repository.id !== execution.repositoryId || run.path !== workflowPath(workflow.file)) {
						return yield* precondition('Run identity changed');
					}
					const runAttempt = run.run_attempt;
					if (
						run.status === 'completed' && execution.state === 'uncertain' && !execution.github
						&& runAttempt <= (execution.runAttempt ?? 0)
						&& !execution.publications.some(recheckable)
					) {
						return;
					}
					const result = classifyRun(
						run,
						run.status === 'completed' ? yield* runJobs(gateway, execution.repository, run, token) : [],
					);
					if (result.observation.completed) {
						const probed = yield* recheck.probe(execution);
						const limited = probed.publications.flatMap(publication =>
							publication.outcome === 'rate-limited' ? [Date.parse(publication.retryAfter)] : []
						);
						if (
							limited.length && (result.retry || result.observation.kind === 'succeeded'
								|| (!result.jobs.length && ['failed', 'timed-out'].includes(result.observation.kind)))
						) {
							yield* sets.rateLimited(probed, runId, limited);
							return;
						}
						const settled = settleRun(probed, result);
						if (
							settled.state === 'failed' && runAttempt <= automaticRetries
							&& (yield* retryable(probed, run, result))
						) {
							const retried = yield* Effect.result(redispatch(
								{ ...probed, runAttempt },
								reopened(probed.publications),
								{ kind: 'automatic-retry', attempt: runAttempt, failure: githubFailureReason(result) },
							));
							if (retried._tag === 'Success') return;
						}
						const ended = {
							...settled,
							runAttempt: probed.workflow?.refs?.distribution && !probed.refPlan
								? probed.runAttempt
								: runAttempt,
						};
						yield* executions.put(
							yield* releases.published(ended).pipe(
								recover(error =>
									logFailure('execution.recheck-failed', error, { executionId: ended.id }).pipe(Effect.as(ended))
								),
							),
						);
					} else {
						const next = { ...settleRun(execution, result), runAttempt };
						if (
							next.state !== execution.state || next.reason !== execution.reason || runAttempt !== execution.runAttempt
							|| !structurallyEqual(next.github, execution.github)
						) yield* executions.put(next);
					}
					return;
				}
				if (statesAwaitingTheDispatchedWorkflowRun.includes(execution.state)) {
					const data = yield* listWorkflowDispatchRuns(gateway, execution.repository, workflow.file, token);
					const matches = data.workflow_runs.filter(
						(run) =>
							run.display_title === expectedRunTitle(execution)
							&& run.path === workflowPath(workflow.file)
							&& run.head_branch === workflow.ref?.replace(/^refs\/(heads|tags)\//, '')
							&& run.repository.id === execution.repositoryId
							&& !execution.supersededRuns?.includes(run.id),
					);
					const run = matches.length === 1 ? matches[0] : undefined;
					if (run) {
						yield* executions.put(inState({
							...execution,

							runId: run.id,
							runAttempt: run.run_attempt,
							workflowSha: undefined,
						}, 'running'));
					} else {
						yield* executions.put(inState({
							...execution,

							reason: matches.length
								? 'Multiple matching runs require review'
								: 'Dispatch outcome awaiting reconciliation',
						}, 'uncertain'));
					}
					return;
				}
				if (!dependenciesReady(execution, all) || (execution.notBefore ?? 0) > clock.currentTimeMillisUnsafe()) {
					return;
				}
				if (busy.has(execution.stream)) {
					const releaseId = execution.releaseSet?.workflowId;
					// Independent operations within one frozen release may run together.
					// Other releases and legacy executions still own the stream exclusively.
					if (
						!releaseId || active.some(other =>
							other.stream === execution.stream
							&& runningStates.includes(other.state)
							&& other.releaseSet?.workflowId !== releaseId
						)
					) return;
				}
				const reason = yield* commits.moved(execution, token);
				if (reason) {
					yield* executions.put(inState({ ...execution, reason }, 'failed'));
					return;
				}
				const resolved: Execution = { ...execution, resolvedInputs: yield* resolveInputs(execution, all) };
				const draftRelease = yield* releases.draft(resolved);
				const ready: Execution = draftRelease ? { ...resolved, draftRelease } : resolved;
				busy.add(ready.stream);
				yield* executions.put(
					dispatchingSince({ ...ready, attempts: ready.attempts + 1 }, clock.currentTimeMillisUnsafe()),
				);
				const dispatched = yield* Effect.result(dispatchWorkflowRun(gateway, ready.repository, workflow.file, token, {
					ref: workflow.ref,
					inputs: {
						...workflow.inputs,
						...(ready.package ? { package: ready.package.id } : {}),
						...(ready.titled ? { [titleInput]: runTitle(ready) } : {}),
						[executionIdInput]: ready.id,
					},
				}));
				if (dispatched._tag === 'Failure') {
					const error = dispatched.failure;
					if (!(error instanceof GitHubRejection)) return yield* error;
					yield* executions.put(inState({
						...ready,
						attempts: ready.attempts + 1,
						notBefore: error.retryAt,
						reason: `Dispatch rejected: ${decodeError(error)}`,
					}, error.retryAt === undefined ? 'failed' : 'ready'));
					return;
				}
				const runId = dispatched.success?.workflow_run_id;
				if (runId) {
					yield* executions.put(inState({ ...ready, attempts: ready.attempts + 1, runId }, 'running'));
				}
			});

			return Dispatcher.of({
				dispatch: (execution, all, active, busy) =>
					dispatch(execution, all, active, busy).pipe(
						recover(error =>
							Effect.gen(function*() {
								const reason = `Beepboop could not continue: ${decodeError(error)}`;
								const current = yield* executions.get(execution.id);
								if (current.reason !== reason) yield* executions.put({ ...current, reason });
							})
						),
					),
				redispatch,
			});
		}),
	);
}
