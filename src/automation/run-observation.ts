import { Context, DateTime, Effect, Layer } from 'effect';
import { ReleaseSets } from '@/automation/release-sets.ts';
import { runJobs } from '@/automation/run-jobs.ts';
import { Automation } from '@/automation/service.ts';
import { wakeUp } from '@/automation/wake-up.ts';
import { discover } from '@/discovery/domain/discover.ts';
import type { WorkflowJobs } from '@/discovery/domain/workflow-analysis/job-gate.ts';
import { gateState, resolvable, workflowJobs } from '@/discovery/domain/workflow-analysis/job-gate.ts';
import { repositorySnapshot } from '@/discovery/snapshot/repository-snapshot.ts';
import { canVerifyPublication } from '@/domain/catalog.ts';
import type { ExecutionId } from '@/domain/execution-id.ts';
import {
	matchesPackage,
	packageId,
	publicationIdentity,
	publishablePackages,
	selectorKey,
} from '@/domain/package-identity.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { matchesRef } from '@/domain/ref-pattern.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import type { ReadyRepository } from '@/domain/repository.ts';
import { readiness } from '@/domain/repository.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { streamEntries } from '@/domain/stream-name.ts';
import { tagPrefix } from '@/domain/version-tags.ts';
import { workflowPath } from '@/domain/workflow-path.ts';
import { readGitRef } from '@/github/git-ref-resources.ts';
import { readReleaseByTag } from '@/github/release-resources.ts';
import type { GitHubWorkflowRun } from '@/github/resources.ts';
import type { RunJob } from '@/github/run-state.ts';
import { readWorkflowRunById } from '@/github/workflow-run-resources.ts';
import type { Publication } from '@/publication/domain/publication.ts';
import { verifiedPublication } from '@/publication/registries/verification.ts';
import { verifyPublication } from '@/publication/registries/verify.ts';
import type { Observation } from '@/release/adapters/do/keys.ts';
import { createExecution, deriveExecution, inState, withPublications } from '@/release/domain/execution/execution.ts';
import type { ExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import { resolveObservedExecution } from '@/release/domain/identity-keys.ts';
import { refShape, taggedVersion } from '@/release/domain/observation/classify.ts';
import { observedVersion, placeholderVersion } from '@/release/domain/planning/managers.ts';
import { AlarmPlanner } from '@/release/services/coordinator/alarm-planner.ts';
import { Executions } from '@/release/services/coordinator/executions.ts';
import { ObserveQueue, TrackQueue } from '@/release/services/coordinator/retry-queue.ts';

const observedEvents = ['push', 'release', 'workflow_dispatch', 'schedule', 'workflow_run', 'repository_dispatch'];

export class RunObservation extends Context.Service<RunObservation, {
	readonly observeRun: (repositoryId: number, runId: number) => Effect.Effect<void, DomainError>;
	readonly trackRun: (repositoryId: number, runId: number) => Effect.Effect<void, DomainError>;
	readonly observe: (event: Observation) => Effect.Effect<void, DomainError>;
	readonly track: (event: Observation) => Effect.Effect<boolean, DomainError>;
}>()('beepboop/automation/RunObservation') {
	static readonly layer = Layer.effect(
		RunObservation,
		Effect.gen(function*() {
			const automation = yield* Automation;
			const { gateway, store } = automation;
			const observeQueue = yield* ObserveQueue;
			const trackQueue = yield* TrackQueue;
			const executions = yield* Executions;
			const sets = yield* ReleaseSets;
			const planner = yield* AlarmPlanner;

			const observedRun = Effect.fnUntraced(function*(event: Observation) {
				const stored = yield* store.repositories.get(event.repositoryId);
				const state = stored && readiness(stored);
				if (state?.kind !== 'ready') return undefined;
				const repository = state.repository;
				const token = yield* gateway.token(repository.name, repository.id);
				const run = yield* readWorkflowRunById(gateway, repository.name, event.runId, token);
				if (run.repository.id !== repository.id || !observedEvents.includes(String(run.event))) return undefined;
				return { repository, run, token };
			});
			const openGates = Effect.fnUntraced(function*(
				repository: ReadyRepository,
				run: GitHubWorkflowRun,
				token: string,
				parents: Effect.Effect<Execution[], DomainError>,
			) {
				let waiting = false;
				let workflow: WorkflowJobs | null | undefined;
				let jobs: RunJob[] | undefined;
				const ready: { stream: StreamName; operation: string; needed: string; id: ExecutionId }[] = [];
				for (const [streamName, stream] of streamEntries(repository.configuration.streams)) {
					for (const [operation, binding] of Object.entries(stream.workflows)) {
						for (const [needed, required] of Object.entries(binding.needsJobs ?? {})) {
							const neededBinding = stream.workflows[needed];
							if (!neededBinding || run.path !== workflowPath(neededBinding.file)) continue;
							const { id, existing } = yield* resolveObservedExecution(
								executions.stored,
								repository.id,
								streamName,
								operation,
								{ kind: 'observed', runId: run.id },
							);
							if (existing) continue;
							if (workflow === undefined) {
								const source = yield* gateway.file(repository.name, run.path, run.head_sha, token);
								workflow = (source === null ? undefined : workflowJobs(source)) ?? null;
							}
							if (!workflow || !resolvable(workflow, required)) continue;
							jobs ??= yield* runJobs(gateway, repository.name, run, token);
							const gate = gateState(workflow, required, jobs);
							if (gate === 'waiting') waiting = true;
							if (gate === 'ready') ready.push({ stream: streamName, operation, needed, id });
						}
					}
				}
				if (!ready.length) return waiting;
				const observed = yield* parents;
				for (const gate of ready) {
					const parent = observed.find(execution =>
						execution.stream === gate.stream && execution.operation === gate.needed && execution.state === 'running'
					);
					if (!parent) continue;
					const next = yield* deriveExecution(parent, repository, {
						stream: gate.stream,
						operation: gate.operation,
						trigger: parent.trigger,
						sourceSha: parent.sourceSha,
						...(parent.version ? { version: parent.version } : {}),
						observedIdentity: { id: gate.id, read: executions.stored },
					});
					yield* executions.put({ ...next, dependencies: next.dependencies.filter(id => id !== parent.id) });
				}
				return waiting;
			});
			const observeRunOf = Effect.fnUntraced(function*(
				repository: ReadyRepository,
				run: GitHubWorkflowRun,
				token: string,
				record: boolean,
			) {
				const observedExecutions: Execution[] = [];
				const settle = Effect.fnUntraced(function*(execution: Execution) {
					if (record) yield* executions.put(execution);
					observedExecutions.push(execution);
				});
				if (typeof run.head_branch !== 'string') return observedExecutions;
				const branch = run.head_branch;
				const patterns = Object.values(repository.configuration.streams).flatMap(stream =>
					Object.values(stream.workflows).flatMap(binding =>
						run.path === workflowPath(binding.file) ? [binding.ref ?? repository.defaultBranch] : []
					)
				);
				const tagTarget = Effect.fnUntraced(function*(name: string) {
					const tag = yield* readGitRef(gateway, repository.name, 'tags', name, token);
					if (!tag) return undefined;
					return yield* gateway.peelTag(repository.name, tag.object, token);
				});
				const { tagLike, branchLike } = refShape(patterns, branch);
				const tagged = run.event === 'release'
					|| (tagLike && (!branchLike || (yield* tagTarget(branch))?.sha === run.head_sha));
				const ref = tagged ? `refs/tags/${branch}` : `refs/heads/${branch}`;
				for (const [streamName, stream] of streamEntries(repository.configuration.streams)) {
					for (const [operation, binding] of Object.entries(stream.workflows)) {
						const pattern = binding.ref ?? repository.defaultBranch;
						if (
							binding.mode !== 'observe'
							|| run.path !== workflowPath(binding.file)
							|| !matchesRef(pattern, ref)
						) {
							continue;
						}
						const version = tagged ? taggedVersion(stream, pattern, branch) : undefined;
						const manifestVersions = !tagged
							&& (run.event === 'workflow_dispatch' || (binding.publications?.length ?? 0) > 0);
						const trigger: ExecutionTrigger = { kind: 'observed', runId: run.id };
						const { id, existing } = yield* resolveObservedExecution(
							executions.stored,
							repository.id,
							streamName,
							operation,
							trigger,
						);
						if (existing && (existing.state === 'succeeded' || (existing.runAttempt ?? 0) >= run.run_attempt)) {
							continue;
						}
						const snapshot = yield* repositorySnapshot(gateway, repository.name, repository.id, run.head_sha);
						const created = yield* createExecution(repository, {
							stream: streamName,
							operation,
							trigger,
							sourceSha: snapshot.sha,
							version,
							observed: true,
							observedIdentity: { id, read: executions.stored },
						});
						const dependencies = (yield* executions.all).filter(other =>
							other.stream === streamName && other.operation === releaseOperation && other.state === 'succeeded'
							&& version !== undefined && other.version === version && other.sourceSha === snapshot.sha
						).map(other => other.id);
						const execution = inState({
							...created,
							runId: run.id,
							...(run.created_at ? { runCreatedAt: DateTime.toEpochMillis(run.created_at) } : {}),
							runAttempt: run.run_attempt,
							refNamespace: tagged ? 'tags' : 'heads',
							dependencies,
						}, 'running');
						if (version) {
							const target = yield* tagTarget(branch);
							if (!target) {
								yield* settle(inState({ ...execution, reason: `Release tag ${branch} was not found` }, 'failed'));
								continue;
							}
							if (target.type !== 'commit' || target.sha !== snapshot.sha) {
								yield* settle(inState({
									...execution,

									reason: `Release tag ${branch} does not point at the source commit`,
								}, 'failed'));
								continue;
							}
						}
						const inventory = discover(snapshot, repository.configuration.managers);
						if (
							inventory.diagnostics.some(d =>
								d.severity === 'blocking'
								&& (d.code === 'invalid-manifest' || d.code === 'cycle' || d.code === 'duplicate-identity')
							)
						) {
							return yield* precondition('Producer inventory is incomplete');
						}
						const observed = publishablePackages(inventory.packages, stream.packages).filter(
							(p) =>
								(Boolean(version) || (manifestVersions && tagPrefix(p.versionSource) === undefined))
								&& (binding.publications === undefined
									|| binding.publications.some(reference => matchesPackage(reference, p))),
						);
						const mismatched = version !== undefined && stream.versionScope === 'one-for-stream'
							? observed.filter(p =>
								tagPrefix(p.versionSource) === undefined && p.version !== undefined && !placeholderVersion(p.version)
								&& p.version !== version
							)
							: [];
						if (mismatched.length) {
							yield* settle(inState({
								...execution,

								reason: `Tag ${branch} names version ${version}, but ${
									mismatched.map(p => `${p.name} carries ${p.version}`).join(', ')
								}`,
							}, 'failed'));
							continue;
						}
						if (!record) {
							yield* settle(execution);
							continue;
						}
						const publications: Publication[] = [];
						for (const pkg of observed) {
							if (!canVerifyPublication(pkg.manager)) continue;
							const released = version === undefined ? pkg.version : observedVersion(pkg, branch, version);
							if (released === undefined) continue;
							const publication: Publication = {
								id: packageId(pkg),
								identity: publicationIdentity(pkg, released),
								manager: pkg.manager,
								name: pkg.name,
								version: released,
								outcome: 'pending',
								required: !pkg.optional,
							};
							const context = gateway.verification(repository.name, repository.id);
							publications.push(
								verifiedPublication(
									publication,
									yield* verifyPublication(publication, automation.dependencies.transport, context),
								),
							);
						}
						const releaseId = `github-release:${repository.name}`;
						if (tagged && binding.publications?.some(id => selectorKey(id) === selectorKey(releaseId))) {
							const release = yield* readReleaseByTag(gateway, repository.name, branch, token);
							publications.push({
								id: releaseId,
								manager: 'github-release',
								name: repository.name,
								version: branch,
								outcome: release && release.draft === false && release.assets.length ? 'succeeded' : 'failed',
								required: true,
								...(typeof release?.html_url === 'string' ? { url: release.html_url } : {}),
							});
						}
						yield* settle(withPublications(execution, [...execution.publications, ...publications]));
					}
				}
				return observedExecutions;
			});

			return RunObservation.of({
				observeRun: Effect.fnUntraced(function*(repositoryId: number, runId: number) {
					yield* observeQueue.add(String(runId), { repositoryId, runId });
					yield* wakeUp(sets, planner);
				}),
				trackRun: Effect.fnUntraced(function*(repositoryId: number, runId: number) {
					if (!(yield* trackQueue.has(String(runId)))) yield* trackQueue.add(String(runId), { repositoryId, runId });
					yield* wakeUp(sets, planner);
				}),
				observe: Effect.fnUntraced(function*(event: Observation) {
					const observed = yield* observedRun(event);
					if (!observed) return;
					const parents = yield* observeRunOf(observed.repository, observed.run, observed.token, true);
					yield* openGates(observed.repository, observed.run, observed.token, Effect.succeed(parents));
				}),
				track: Effect.fnUntraced(function*(event: Observation) {
					const observed = yield* observedRun(event);
					if (!observed || observed.run.status === 'completed') return true;
					const { repository, run, token } = observed;
					return !(yield* openGates(repository, run, token, observeRunOf(repository, run, token, false)));
				}),
			});
		}),
	);
}
