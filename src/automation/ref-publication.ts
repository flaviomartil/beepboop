import { Context, Effect, Layer, Option } from 'effect';
import type { RunIdentity } from '@/auth/actions-oidc.ts';
import { requireImmutableReleases } from '@/automation/immutable-release.ts';
import { Automation } from '@/automation/service.ts';
import { TagSigning } from '@/automation/tag-signing.ts';
import type { PackageTagPage } from '@/contract/views.ts';
import type { Actor } from '@/domain/audit.ts';
import { canVerifyPublication } from '@/domain/catalog.ts';
import { retiredStates, statesAfterDispatch } from '@/domain/execution-state-groups.ts';
import { packageId, publicationIdentity, publishablePackages } from '@/domain/package-identity.ts';
import type { PackageTagView } from '@/domain/package-tag-page.ts';
import { decodeError } from '@/domain/problems/decoding.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { logFailure, logRecovered } from '@/domain/problems/failure-log.ts';
import type { RefPlan, RefState } from '@/domain/refs.ts';
import { tagObjectId } from '@/domain/refs.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { semVer, tagFor } from '@/domain/version.ts';
import { compareCommits } from '@/github/commit-resources.ts';
import { readExistingGitRef } from '@/github/git-ref-resources.ts';
import { readReleaseByTag } from '@/github/release-resources.ts';
import { TagSigner } from '@/github/signing.ts';
import { listWorkflowRunsForCommit, readWorkflowRunById } from '@/github/workflow-run-resources.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';
import type { Publication } from '@/publication/domain/publication.ts';
import { verifiedPublication } from '@/publication/registries/verification.ts';
import { verifyPublication, verifySecondaryPublications } from '@/publication/registries/verify.ts';
import { readDistributionArtifact } from '@/release/distribution/artifact.ts';
import { createDistribution, readDistributionFile, readDistributionMode } from '@/release/distribution/validation.ts';
import { mergePublications, withPublications } from '@/release/domain/execution/execution.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import type { PackageTagRow, TaggedVersion } from '@/release/domain/package-tags.ts';
import {
	checkPackageTagPage,
	checkPackageTagPages,
	frozenPackageTagRows,
	packageTagGroups,
	packageTagRows,
	taggedReleases,
} from '@/release/domain/package-tags.ts';
import { referenceProbe } from '@/release/domain/reference-probe.ts';
import {
	conflictMessage,
	planRefs,
	releaseCommit,
	streamModuleTagPrefixes,
	tagConflict,
	tagPrefixes,
	versionTagged,
} from '@/release/domain/refs.ts';
import type { RefsRequest } from '@/release/domain/refs-request.ts';
import { Background } from '@/release/services/coordinator/background.ts';
import type { ExecutionCommitted } from '@/release/services/coordinator/executions.ts';
import { Executions } from '@/release/services/coordinator/executions.ts';
import { RunBinder } from '@/release/services/coordinator/run-binder.ts';

type ReclaimingRelease = Pick<Execution, 'repository' | 'repositoryId' | 'stream' | 'version' | 'moduleTags'> & {
	id?: string;
};

export class RefPublication extends Context.Service<RefPublication, {
	readonly refs: (id: string, identity: RunIdentity, request: RefsRequest) => Effect.Effect<RefPlan, DomainError>;
	readonly distributionProblem: (
		execution: Execution,
		plan: RefPlan,
		refs: RefState[],
	) => Effect.Effect<string | undefined, DomainError>;
	readonly releaseCompleted: (execution: Execution) => Effect.Effect<boolean, DomainError>;
	readonly modulePrefixes: (execution: Execution) => Effect.Effect<string[], DomainError>;
	readonly versionTagged: (execution: Execution) => Effect.Effect<boolean, DomainError>;
	readonly tagProblem: (execution: Execution, registries?: boolean) => Effect.Effect<string | undefined, DomainError>;
	readonly reclaimable: (
		repositoryId: number,
		stream: StreamName,
		version: string,
		primary: string,
		conflicts: RefState[],
		restartId?: string,
	) => Effect.Effect<RefState[], DomainError>;
	readonly packageTags: (
		repositoryId: number,
		stream: StreamName,
		apply: boolean,
		after: string | undefined,
		actor: Actor,
	) => Effect.Effect<PackageTagPage, DomainError>;
	readonly tagPackagesLater: (committed: ExecutionCommitted) => Effect.Effect<void, DomainError>;
}>()('beepboop/automation/RefPublication') {
	static readonly layer = Layer.effect(
		RefPublication,
		Effect.gen(function*() {
			const automation = yield* Automation;
			const executions = yield* Executions;
			const binder = yield* RunBinder;
			const signing = yield* TagSigning;
			const signers = yield* TagSigner;
			const background = yield* Background;

			const modulePrefixes = Effect.fnUntraced(function*(execution: Execution) {
				if (execution.moduleTags) return tagPrefixes(execution.moduleTags);
				const repository = yield* automation.store.repositories.get(execution.repositoryId);
				return streamModuleTagPrefixes(
					repository?.inventory.packages ?? [],
					execution.configuration.streams[execution.stream],
				);
			});

			const releaseCompleted = (execution: Execution): Effect.Effect<boolean, DomainError> => {
				if (execution.operation === releaseOperation) return Effect.succeed(true);
				const visited = new Set<string>();
				const approved = (current: Execution): Effect.Effect<boolean, DomainError> =>
					Effect.gen(function*() {
						if (visited.has(current.id)) return false;
						visited.add(current.id);
						if (current.state !== 'succeeded' || current.sourceSha !== execution.sourceSha) return false;
						if (current.operation === releaseOperation) return true;
						for (const dependency of current.dependencies) {
							if (yield* approved(yield* executions.get(dependency))) return true;
						}
						return false;
					});
				return Effect.gen(function*() {
					for (const dependency of execution.dependencies) {
						if (yield* approved(yield* executions.get(dependency))) return true;
					}
					return false;
				});
			};

			const distributionProblem = Effect.fnUntraced(function*(
				execution: Execution,
				plan: RefPlan,
				refs: RefState[],
			) {
				const evidence = plan.distribution;
				if (!evidence) return undefined;
				if (
					evidence.sourceSha !== execution.sourceSha || plan.changes.some(change => change.commit !== evidence.commit)
				) return 'Distribution refs differ from the authorized source and target';
				for (const change of plan.changes) {
					if (change.object) {
						const expected = yield* tagObjectId(change.object);
						if (!refs.some(ref => ref.name === change.name && ref.oid === expected)) {
							return 'Distribution tag object differs from the signed plan';
						}
					}
				}
				if (
					!plan.changes.every(change =>
						refs.some(ref =>
							ref.name === change.name && ref.commit === change.commit && (!change.annotated || ref.oid !== ref.commit)
						)
					)
				) return 'Distribution refs did not land';
				const gateway = automation.gateway;
				const token = yield* gateway.token(execution.repository, execution.repositoryId, { contents: 'read' });
				const branch = yield* readExistingGitRef(gateway, execution.repository, 'heads', evidence.branch, token);
				if (branch.object.type !== 'commit') return 'Distribution ancestry did not land';
				if (branch.object.sha !== evidence.ancestryCommit) {
					const compared = yield* compareCommits(
						gateway,
						execution.repository,
						evidence.ancestryCommit,
						branch.object.sha,
						token,
					);
					if (compared.status !== 'ahead' || compared.merge_base_commit.sha !== evidence.ancestryCommit) {
						return 'Distribution ancestry did not land';
					}
				}
				return undefined;
			});

			const reclaimableTags = Effect.fnUntraced(function*(
				release: ReclaimingRelease,
				conflicts: readonly RefState[],
				registries: boolean,
				primary: string,
				restartId?: string,
			) {
				const version = release.version;
				if (!version || !conflicts.length || conflicts.some(tag => tag.name !== primary)) return [];
				const releases = (yield* executions.all).filter(execution =>
					execution.operation === releaseOperation && execution.stream === release.stream
					&& execution.version === version && execution.id !== release.id
				);
				const shipped = releases.some(execution =>
					statesAfterDispatch.includes(execution.state)
					|| execution.publications.some(publication =>
						publication.outcome === 'succeeded' && !publication.id.startsWith('refs:')
					)
				);
				if (shipped) return [];
				const owned: RefState[] = [];
				for (const execution of releases) {
					if (
						!retiredStates.includes(execution.state)
						|| (restartId !== undefined && restartId !== execution.id)
						|| !execution.publications.some(publication =>
							publication.id === `refs:${releaseOperation}` && publication.outcome === 'succeeded'
						)
					) continue;
					for (const change of execution.refPlan?.changes ?? []) {
						if (!change.annotated || (change.expected !== null && !change.replaces)) continue;
						const tag = conflicts.find(ref => ref.name === change.name && ref.commit === change.commit);
						if (!tag || owned.includes(tag) || tag.oid === tag.commit) continue;
						// Resuming the same execution leaves the previously confirmed tag in place.
						const oid = change.object !== undefined
							? yield* tagObjectId(change.object)
							: restartId === execution.id
							? execution.confirmedTagOid
							: undefined;
						if (tag.oid === oid) owned.push(tag);
					}
				}
				if (owned.length !== conflicts.length) return [];
				const record = yield* automation.store.repositories.get(release.repositoryId);
				const stream = record?.configuration?.streams[release.stream];
				const prefixes = [
					...streamModuleTagPrefixes(record?.inventory.packages ?? [], stream),
					...tagPrefixes(release.moduleTags ?? []),
				];
				for (const execution of releases) prefixes.push(...yield* modulePrefixes(execution));
				if (prefixes.some(prefix => `${prefix}${version}` === primary)) return [];
				const gateway = automation.gateway;
				const token = yield* gateway.token(release.repository, release.repositoryId, {
					contents: 'read',
					actions: 'read',
				});
				for (const execution of releases) {
					if (execution.runId === undefined) continue;
					const run = yield* readWorkflowRunById(gateway, release.repository, execution.runId, token);
					if (run.status !== 'completed') return [];
				}
				for (const commit of new Set(owned.map(tag => tag.commit))) {
					for (let page = 1;; page++) {
						const { workflow_runs: runs } = yield* listWorkflowRunsForCommit(
							gateway,
							release.repository,
							commit,
							token,
							page,
						);
						if (runs.some(run => run.status !== 'completed')) return [];
						if (runs.length < 100) break;
					}
				}
				for (const tag of owned) {
					const published = yield* readReleaseByTag(gateway, release.repository, tag.name, token);
					if (
						published
						&& !(published.draft
							&& releases.some(execution => execution.id === restartId && execution.draftRelease?.id === published.id))
					) return [];
				}
				if (!registries) return owned;
				if (!record || !stream) return [];
				const transport = automation.dependencies.transport;
				const context = gateway.verification(release.repository, release.repositoryId);
				const probes = new Map<string, Publication>();
				const addProbe = (probe: Publication) => {
					const registry = probe.identity?.qualifiers?.repository_url;
					probes.set(JSON.stringify([probe.manager, probe.name, probe.version, registry]), probe);
				};
				for (const pkg of publishablePackages(record.inventory.packages, stream.packages)) {
					addProbe({
						id: packageId(pkg),
						identity: publicationIdentity(pkg, version),
						manager: pkg.manager,
						name: pkg.name,
						version,
						outcome: 'pending',
						required: true,
					});
				}
				for (const execution of releases) {
					const frozen = execution.configuration.streams[execution.stream];
					const references = [
						...(frozen?.packages ?? []),
						...(frozen?.mustPublish ?? []),
						...(execution.workflow?.publications ?? []),
					];
					for (const reference of references) {
						const probe = referenceProbe(reference, version);
						if (probe) addProbe(probe);
					}
					for (const publication of execution.publications) {
						if (publication.manager === 'workflow' || publication.id.startsWith('refs:')) continue;
						addProbe({
							id: publication.id,
							...(publication.identity ? { identity: publication.identity } : {}),
							manager: publication.manager,
							name: publication.name,
							version,
							outcome: 'pending',
							required: true,
						});
					}
				}
				const outcomes = yield* Effect.forEach(
					[...probes.values()].filter(publication => canVerifyPublication(publication.manager)),
					publication =>
						Effect.all([
							verifyPublication(publication, transport, context),
							verifySecondaryPublications(publication, transport),
						]).pipe(Effect.map(([primary, secondary]) => [primary, ...secondary])),
					{ concurrency: 8 },
				);
				return outcomes.flat().every(outcome => outcome._tag === 'Pending') ? owned : [];
			});

			const packageTagWork = Effect.fnUntraced(function*(
				repository: string,
				repositoryId: number,
				rows: (refs: RefState[]) => PackageTagRow[],
				apply: boolean,
			) {
				const gateway = automation.gateway;
				const refs = yield* gateway.tagRefs(repository, repositoryId);
				const transport = automation.dependencies.transport;
				const context = gateway.verification(repository, repositoryId);
				const create = (row: PackageTagRow) =>
					signing.createTag(repository, repositoryId, { name: row.tag, commit: row.commit });
				const check = (row: PackageTagRow): Effect.Effect<PackageTagView> =>
					Effect.gen(function*() {
						const base = { tag: row.tag, version: row.version, commit: row.commit };
						if (row.state === 'exists') return { ...base, outcome: 'exists' };
						if (row.state === 'conflict') {
							return {
								...base,
								outcome: 'conflict',
								reason: `${row.tag} already targets ${row.target.slice(0, 12)}`,
							};
						}
						let published = false;
						const unanswered: string[] = [];
						for (const { reference, publication } of row.probes) {
							const verified = verifiedPublication(
								publication,
								yield* verifyPublication(publication, transport, context),
							);
							if (verified.outcome === 'succeeded') {
								published = true;
								break;
							}
							if (verified.outcome !== 'pending') unanswered.push(`${reference} is ${verified.outcome}`);
						}
						if (!published && unanswered.length) {
							return {
								...base,
								outcome: 'failed',
								reason: `The registry did not confirm ${row.version}: ${unanswered.join(', ')}`,
							};
						}
						if (!published) return { ...base, outcome: 'unpublished' };
						if (!apply) return { ...base, outcome: 'publishable' };
						const created = yield* Effect.result(create(row));
						return created._tag === 'Success'
							? { ...base, outcome: 'created' }
							: { ...base, outcome: 'failed', reason: decodeError(created.failure) };
					});
				return { rows: rows(refs), check };
			});

			const publishRefs = Effect.fnUntraced(function*(id: string, identity: RunIdentity, request: RefsRequest) {
				const { execution, workflow } = yield* binder.bind(id, identity, {
					_tag: 'SameRunAndName',
					mismatch: 'Ref operation identity mismatch',
				});
				const policy = workflow.refs;
				const version = execution.version;
				if (!policy || !version) return yield* precondition('No configured ref operation');
				if (!(yield* releaseCompleted(execution))) {
					return yield* precondition('Ref operation requires a completed release');
				}
				const gateway = automation.gateway;
				const complete = request._tag === 'CompleteRefs';
				const files = yield* Effect.gen(function*() {
					if (request._tag === 'PlanRefs') return request.files;
					if (request._tag === 'CompleteRefs') return [];
					if (!policy.distribution) return yield* precondition('Unexpected distribution artifact');
					return yield* readDistributionArtifact(gateway, {
						artifact: request.artifact,
						identity,
						sourceSha: execution.sourceSha,
						paths: policy.distribution.files,
					});
				});
				const refs = complete && !execution.refPlan?.distribution
					? []
					: yield* gateway.tagRefs(execution.repository, execution.repositoryId);
				const pending = (execution.reclaims ?? []).filter(tag =>
					refs.some(ref => ref.name === tag.name && ref.oid === tag.oid)
				);
				if (pending.length) {
					const kept = yield* reclaimableTags(execution, pending, true, `${policy.prefix}${version}`);
					if (kept.length !== pending.length) {
						return yield* precondition(
							`${
								pending.map(tag => tag.name).join(', ')
							} can no longer move: a release of ${version} published or runs`,
						);
					}
				}
				let plan = execution.refPlan;
				if (!plan) {
					if (complete) return yield* precondition('Ref plan has not been authorized');
					const read = yield* gateway.token(execution.repository, execution.repositoryId, { contents: 'read' });
					yield* requireImmutableReleases({
						gateway,
						repository: execution.repository,
						token: read,
						required: policy.immutable,
					});
					let target = execution.sourceSha;
					let distribution: RefPlan['distribution'];
					if (policy.distribution) {
						if (policy.phase !== 'version' || !policy.signed) {
							return yield* precondition('Distribution publication requires signed version refs');
						}
						const signer = yield* signers.current;
						if (Option.isNone(signer)) {
							return yield* precondition('Distribution publication requires the signing service');
						}
						distribution = yield* createDistribution(gateway, {
							repository: execution.repository,
							repositoryId: execution.repositoryId,
							sourceSha: execution.sourceSha,
							version,
							paths: policy.distribution.files,
							files,
							signer: signer.value,
						});
						target = distribution.commit;
					} else {
						if (files.length) return yield* precondition('No distribution files are configured');
						if (policy.phase === 'aliases') {
							const targets = new Set<string>();
							const visited = new Set<string>();
							const collect = (id: string): Effect.Effect<void, DomainError> =>
								Effect.gen(function*() {
									if (visited.has(id)) return;
									visited.add(id);
									const dependency = yield* executions.get(id);
									if (
										dependency.state !== 'succeeded' || dependency.sourceSha !== execution.sourceSha
										|| dependency.configurationSha !== execution.configurationSha
									) return yield* precondition('Alias dependency identity changed');
									if (dependency.refPlan?.distribution) targets.add(dependency.refPlan.distribution.commit);
									for (const parent of dependency.dependencies) yield* collect(parent);
								});
							for (const id of execution.dependencies) yield* collect(id);
							if (targets.size > 1) {
								return yield* precondition('Alias dependencies contain different distribution targets');
							}
							target = targets.values().next().value ?? target;
						}
					}
					const changes = yield* planRefs(
						policy,
						version,
						target,
						refs,
						yield* modulePrefixes(execution),
						execution.reclaims ?? [],
					);
					plan = yield* signing.sign({
						repository: execution.repository,
						executionId: id,
						version,
						changes,
						...(distribution ? { distribution } : {}),
					});
					yield* executions.put({ ...execution, refPlan: plan });
				}
				if (!complete && plan.distribution && policy.distribution) {
					if (
						files.length !== policy.distribution.files.length
						|| new Set(files.map(file => file.path)).size !== files.length
						|| files.some(file => !policy.distribution?.files.includes(file.path))
					) return yield* precondition('Distribution files differ from the frozen plan');
					const token = yield* gateway.token(execution.repository, execution.repositoryId, { contents: 'read' });
					for (const file of files) {
						if (
							(yield* readDistributionFile(
								gateway,
								execution.repository,
								file.path,
								plan.distribution.commit,
								file.encoding,
								token,
							)) !== file.after
							|| (yield* readDistributionFile(
								gateway,
								execution.repository,
								file.path,
								execution.sourceSha,
								file.encoding,
								token,
							))
								!== file.before
							|| (yield* readDistributionMode(
								gateway,
								execution.repository,
								file.path,
								plan.distribution.commit,
								token,
							))
								!== (file.mode ?? '100644')
						) return yield* precondition('Distribution files differ from the frozen plan');
					}
				}
				if (complete) {
					const problem = yield* distributionProblem(execution, plan, refs);
					if (problem) return yield* precondition(problem);
					const tag = request.versionTag;
					if (tag) {
						const primary = plan.changes[0];
						if (
							policy.phase !== 'version' || tag.name !== `${policy.prefix}${version}`
							|| primary?.name !== tag.name || !primary.annotated || primary.object !== undefined
							|| (primary.expected !== null && !primary.replaces) || tag.commit !== primary.commit
							|| tag.oid === tag.commit
						) {
							return yield* precondition('Version tag receipt differs from the authorized ref plan');
						}
						if (execution.confirmedTagOid && execution.confirmedTagOid !== tag.oid) {
							return yield* precondition('Confirmed version tag changed');
						}
					}
					const confirmed: Execution = tag ? { ...execution, confirmedTagOid: tag.oid } : execution;
					yield* executions.put(withPublications(
						confirmed,
						yield* mergePublications(confirmed.publications, [{
							id: `refs:${confirmed.operation}`,
							manager: 'workflow',
							name: confirmed.repository,
							version,
							outcome: 'succeeded',
							required: true,
						}]),
					));
				}
				return plan;
			});

			return RefPublication.of({
				refs: publishRefs,
				distributionProblem,
				releaseCompleted,
				modulePrefixes,
				versionTagged: Effect.fnUntraced(function*(execution: Execution) {
					const policy = execution.workflow?.refs;
					const version = safeDecode(semVer, execution.version);
					if (!policy || !version.success) return false;
					const refs = yield* automation.gateway.tagRefs(execution.repository, execution.repositoryId);
					return versionTagged(policy, version.data, releaseCommit(execution), refs, yield* modulePrefixes(execution));
				}),
				tagProblem: Effect.fnUntraced(function*(execution: Execution, registries = false) {
					const policy = execution.workflow?.refs;
					const version = safeDecode(semVer, execution.version);
					if (execution.operation !== releaseOperation || !policy || !version.success) return undefined;
					const refs = yield* automation.gateway.tagRefs(execution.repository, execution.repositoryId);
					const conflict = tagConflict(
						policy,
						version.data,
						execution.sourceSha,
						refs,
						yield* modulePrefixes(execution),
						execution.reclaims ?? [],
					);
					if (conflict) return conflictMessage(conflict);
					const pending = (execution.reclaims ?? []).filter(tag =>
						refs.some(ref => ref.name === tag.name && ref.oid === tag.oid)
					);
					if (!pending.length) return undefined;
					const kept = yield* reclaimableTags(execution, pending, registries, tagFor(policy, version.data));
					const lost = pending.find(tag => !kept.some(entry => entry.name === tag.name));
					return lost && `${conflictMessage(lost)}, and that release published packages`;
				}),
				reclaimable: Effect.fnUntraced(function*(
					repositoryId: number,
					stream: StreamName,
					version: string,
					primary: string,
					conflicts: RefState[],
					restartId?: string,
				) {
					const record = yield* automation.store.repositories.get(repositoryId);
					if (!record) return [];
					const probe = { repository: record.name, repositoryId: record.id, stream, version };
					return yield* reclaimableTags(probe, conflicts, true, primary, restartId);
				}),
				packageTags: Effect.fnUntraced(function*(
					repositoryId: number,
					stream: StreamName,
					apply: boolean,
					after: string | undefined,
					actor: Actor,
				) {
					const record = yield* automation.store.repositories.get(repositoryId);
					if (!record?.configuration) return yield* precondition('Repository not configured');
					const configured = record.configuration.streams[stream];
					if (!configured) return yield* precondition(`Unknown stream ${stream}`);
					const references = configured.packageTags ?? [];
					if (!references.length) return yield* precondition(`Stream ${stream} names no packageTags`);
					const policy = configured.release.workflow?.refs;
					if (policy?.phase !== 'version') {
						return yield* precondition(`Stream ${stream} pushes no version tag, so its packages get no tags`);
					}
					const groups = packageTagGroups(references, policy.prefix, record.inventory.packages);
					const work = yield* packageTagWork(
						record.name,
						record.id,
						refs => packageTagRows(groups, taggedReleases(policy.prefix, refs), refs),
						apply,
					);
					const page = yield* checkPackageTagPage(work.rows, after, work.check);
					if (apply) {
						const created = page.results.filter(result => result.outcome === 'created').map(result => result.tag);
						yield* automation.store.audit(
							actor,
							'repository.package-tags',
							`${record.name}: ${created.length ? created.join(', ') : 'none created'}`,
						);
					}
					return page;
				}),
				tagPackagesLater: Effect.fnUntraced(function*({ execution, previous }: ExecutionCommitted) {
					if (execution.state !== 'succeeded' || previous?.state === 'succeeded') return;
					const releaseExecution = execution.operation === releaseOperation
						? execution
						: execution.version === undefined
						? undefined
						: (yield* executions.all).find(other =>
							other.operation === releaseOperation && other.state === 'succeeded' && other.stream === execution.stream
							&& other.version === execution.version
						);
					const references = releaseExecution?.configuration.streams[releaseExecution.stream]?.packageTags;
					const policy = releaseExecution?.workflow?.refs;
					const version = releaseExecution?.version;
					if (!releaseExecution || !references?.length || policy?.phase !== 'version' || !version) return;
					const release: TaggedVersion = { version, commit: releaseExecution.sourceSha };
					const frozen = releaseExecution.packageTags;
					const work = Effect.gen(function*() {
						const packages = frozen
							? []
							: (yield* automation.store.repositories.get(execution.repositoryId))?.inventory.packages ?? [];
						const work = yield* packageTagWork(
							execution.repository,
							execution.repositoryId,
							refs =>
								frozen
									? frozenPackageTagRows(frozen, release, refs)
									: packageTagRows(packageTagGroups(references, policy.prefix, packages), [release], refs),
							true,
						);
						const results = yield* checkPackageTagPages(work.rows, work.check);
						for (
							const result of results.filter(result => result.outcome === 'failed' || result.outcome === 'conflict')
						) {
							yield* logFailure(
								'package-tags.failed',
								precondition(result.reason ?? `${result.tag} was not created`),
								{ executionId: execution.id, tag: result.tag },
							);
						}
					}).pipe(logRecovered('package-tags.failed', { executionId: execution.id }));
					yield* background.fork(work);
				}),
			});
		}),
	);

	static readonly packageTagSchedule = Layer.effectDiscard(Effect.gen(function*() {
		const publication = yield* RefPublication;
		yield* (yield* Executions).onCommitted(publication.tagPackagesLater);
	}));
}
