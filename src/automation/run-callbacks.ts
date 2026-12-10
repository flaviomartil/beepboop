import { Clock, Context, Effect, Layer } from 'effect';
import type { RunIdentity } from '@/auth/actions-oidc.ts';
import { PreparationWriter } from '@/automation/preparation-writer.ts';
import { ReleaseCommits } from '@/automation/release-commits.ts';
import { Automation } from '@/automation/service.ts';
import { repositorySnapshot } from '@/discovery/snapshot/repository-snapshot.ts';
import { statesThatCanRegisterAWorkflowRun } from '@/domain/execution-state-groups.ts';
import type { Edit } from '@/domain/inventory.ts';
import { parseIdentity } from '@/domain/package-identity.ts';
import type { PreparationResult } from '@/domain/preparation-result.ts';
import { toDomainError } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { matchesRef } from '@/domain/ref-pattern.ts';
import { prepareOperation } from '@/domain/release-operation.ts';
import { workflowPath } from '@/domain/workflow-path.ts';
import { classifyRun } from '@/github/run-state.ts';
import { readWorkflowRunById } from '@/github/workflow-run-resources.ts';
import { structurallyEqual } from '@/kernel/collections/structural-equality.ts';
import { sha256DigestPattern } from '@/kernel/schema/ids.ts';
import { expiresAfter } from '@/kernel/schema/timestamp.ts';
import type { Publication } from '@/publication/domain/publication.ts';
import {
	dependenciesReady,
	expectedRunTitle,
	inState,
	mergePublications,
	preparationFinished,
	settleRun,
	validatePublicationIdentity,
} from '@/release/domain/execution/execution.ts';
import { mergeArtifacts, resolveInputs } from '@/release/domain/execution/outputs.ts';
import type { Artifact, Execution } from '@/release/domain/execution/types.ts';
import { preparationBody } from '@/release/domain/managed.ts';
import { preparationRequest } from '@/release/domain/preparation-request.ts';
import { Executions } from '@/release/services/coordinator/executions.ts';
import { RunBinder } from '@/release/services/coordinator/run-binder.ts';

export class RunCallbacks extends Context.Service<RunCallbacks, {
	readonly register: (id: string, identity: RunIdentity) => Effect.Effect<Execution, DomainError>;
	readonly prepared: (
		id: string,
		identity: RunIdentity,
		edits: Edit[],
	) => Effect.Effect<PreparationResult, DomainError>;
	readonly report: (
		id: string,
		identity: RunIdentity,
		publications: Publication[],
		artifacts: Artifact[],
	) => Effect.Effect<Execution, DomainError>;
}>()('beepboop/automation/RunCallbacks') {
	static readonly layer = Layer.effect(
		RunCallbacks,
		Effect.gen(function*() {
			const { gateway } = yield* Automation;
			const executions = yield* Executions;
			const writer = yield* PreparationWriter;
			const commits = yield* ReleaseCommits;
			const { bind: bindRun } = yield* RunBinder;
			return RunCallbacks.of({
				register: Effect.fnUntraced(function*(id: string, identity: RunIdentity) {
					const { execution, workflow } = yield* bindRun(id, identity, { _tag: 'NewRun' });
					const dependencies = yield* Effect.forEach(execution.dependencies, id => executions.get(id), {
						concurrency: 'unbounded',
					});
					if (!dependenciesReady(execution, dependencies)) {
						return yield* precondition('Execution dependencies have not succeeded');
					}
					if (
						execution.attempts === 0
						&& !(execution.trigger.kind === 'observed' && execution.trigger.runId === identity.runId)
					) {
						return yield* precondition('Execution has not been dispatched');
					}
					if (
						execution.repositoryId !== identity.repositoryId
						|| execution.repository !== identity.repository
						|| !statesThatCanRegisterAWorkflowRun.includes(execution.state)
					) {
						return yield* precondition('Execution cannot register this run');
					}
					const expected = `${identity.repository}/${workflowPath(workflow.file)}@`;
					if (!identity.workflowRef.startsWith(expected)) return yield* precondition('Workflow binding mismatch');
					if (execution.runId && execution.runId !== identity.runId) {
						return yield* precondition('Execution is already bound to a run');
					}
					if (execution.supersededRuns?.includes(identity.runId)) {
						return yield* precondition('A newer run of this execution replaced this run');
					}
					if (execution.runAttempt && identity.runAttempt < execution.runAttempt) {
						return yield* precondition('Stale run attempt');
					}
					const token = yield* gateway.token(execution.repository, execution.repositoryId);
					const run = yield* readWorkflowRunById(gateway, execution.repository, identity.runId, token);
					if (
						run.repository.id !== execution.repositoryId
						|| run.head_sha !== identity.sha
						|| run.path !== workflowPath(workflow.file)
						|| run.run_attempt !== identity.runAttempt
					) {
						return yield* precondition('Run identity mismatch');
					}
					if (!(yield* commits.contains(execution, run.head_sha, token))) {
						return yield* precondition(
							`The run is at ${run.head_sha.slice(0, 12)} but this execution releases ${
								execution.sourceSha.slice(0, 12)
							}`,
						);
					}
					if (!matchesRef(workflow.ref, identity.ref)) return yield* precondition('Workflow ref mismatch');
					if (execution.attempts > 0 && !execution.runId && run.display_title !== expectedRunTitle(execution)) {
						return yield* precondition('Dispatch correlation mismatch');
					}
					const resolvedInputs = yield* resolveInputs(execution, dependencies);
					const next: Execution = inState({
						...settleRun(execution, classifyRun(run)),
						resolvedInputs,

						runId: identity.runId,
						runAttempt: identity.runAttempt,
						workflowSha: identity.workflowSha,
						helperShas: [
							...new Set([...(execution.helperShas ?? []), identity.reusableWorkflowSha ?? identity.workflowSha]),
						],
					}, 'running');
					yield* executions.put(next);
					return next;
				}),
				prepared: Effect.fnUntraced(function*(id: string, identity: RunIdentity, edits: Edit[]) {
					const { execution } = yield* bindRun(id, identity, {
						_tag: 'SameRun',
						mismatch: 'Preparation run identity mismatch',
					});
					const preparation = execution.preparation;
					if (execution.operation !== prepareOperation || preparation?._tag !== 'Delegated') {
						return yield* precondition('Preparation run identity mismatch');
					}
					const ordered = [...edits].sort((a, b) => a.path.localeCompare(b.path));
					if (preparation.edits && !structurallyEqual(preparation.edits, ordered)) {
						return yield* precondition('Submitted preparation changed; create a new preparation');
					}
					if (preparation.result) return preparation.result;
					const edited = { ...preparation, edits: ordered };
					const submitting: Execution = { ...execution, preparation: edited };
					yield* executions.put(submitting);
					const source = yield* repositorySnapshot(
						gateway,
						execution.repository,
						execution.repositoryId,
						execution.sourceSha,
						ordered.map(edit => edit.path),
					);
					const submitted = yield* writer.submit(preparationRequest(submitting, edited, source, {
						branch: `release/${execution.stream}/${execution.id}`,
						title: `chore(release): prepare ${execution.version ?? 'release set'}`,
						body: `Source: ${execution.sourceSha}\nPreparation execution: ${execution.id}\n\n${
							preparationBody(submitting)
						}`,
						edits: ordered,
					}));
					yield* executions.put(preparationFinished(submitted.execution, submitted.result));
					return submitted.result;
				}),
				report: Effect.fnUntraced(function*(
					id: string,
					identity: RunIdentity,
					publications: Publication[],
					artifacts: Artifact[],
				) {
					const { execution, workflow } = yield* bindRun(id, identity, {
						_tag: 'SameRun',
						mismatch: 'Report identity mismatch',
					});
					const now = yield* Clock.currentTimeMillis;
					for (const artifact of artifacts) {
						if (artifact.runId !== identity.runId) return yield* precondition('Artifact producer mismatch');
						if (!sha256DigestPattern.test(artifact.digest) || !expiresAfter(artifact.expiresAt, now)) {
							return yield* precondition('Artifact has no usable digest or has expired');
						}
					}
					const accepted: Publication[] = [];
					let release = execution.release;
					for (const reported of publications) {
						const identity = yield* Effect.fromResult(parseIdentity(reported, execution.repository)).pipe(
							Effect.mapError(toDomainError),
						);
						const publication = { ...reported, identity };
						if (publication.id.startsWith('refs:')) {
							return yield* precondition('Ref results are recorded by the ref completion endpoint');
						}
						yield* validatePublicationIdentity(execution, publication);
						if (publication.manager === 'github-release' && publication.name !== execution.repository) {
							return yield* precondition('Release repository mismatch');
						}
						if (publication.manager === 'github-release' && publication.outcome === 'succeeded') {
							if (release?.tag && release.tag !== publication.version) {
								return yield* precondition('Release identity changed');
							}
							release = {
								id: `github:${execution.repositoryId}:tag:${publication.version}`,
								repository: { id: execution.repositoryId, name: execution.repository },
								stream: execution.stream,
								commit: execution.sourceSha,
								version: execution.version ?? publication.version.replace(/^v/, ''),
								artifacts: [],
								publications: [],
								...release,
								tag: publication.version,
							};
						}
						accepted.push(publication);
					}
					const merged = yield* mergeArtifacts(execution.artifacts, artifacts, workflow.outputs);
					const next = {
						...execution,
						release,
						publications: yield* mergePublications(execution.publications, accepted),
						artifacts: merged,
					};
					yield* executions.put(next);
					return next;
				}),
			});
		}),
	);
}
