import { Effect } from 'effect';
import { metadataProblems } from '@/discovery/domain/analysis/package-metadata.ts';
import { discover } from '@/discovery/domain/discover.ts';
import { repositorySnapshot } from '@/discovery/snapshot/repository-snapshot.ts';
import type { Actor, AuditAction } from '@/domain/audit.ts';
import { beepboopActor } from '@/domain/audit.ts';
import type { ExecutionId } from '@/domain/execution-id.ts';
import type { Package, RepositoryRecord, Snapshot } from '@/domain/inventory.ts';
import { matchesPackage, packageId, publishablePackages } from '@/domain/package-identity.ts';
import { publishable } from '@/domain/package-publication.ts';
import type { PreparationResult } from '@/domain/preparation-result.ts';
import { recover } from '@/domain/problems/classify.ts';
import { decodeError } from '@/domain/problems/decoding.ts';
import type { Diagnostic } from '@/domain/problems/diagnostics.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { logFailure } from '@/domain/problems/failure-log.ts';
import { matchesRef } from '@/domain/ref-pattern.ts';
import type { RefState } from '@/domain/refs.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import type { ReadyRepository } from '@/domain/repository.ts';
import { readiness } from '@/domain/repository.ts';
import { compareVersions } from '@/domain/semver.ts';
import { releaseTagPrefix, releaseWorkflowTagPrefix } from '@/domain/start-refusal.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { streamEntries } from '@/domain/stream-name.ts';
import { semVer } from '@/domain/version.ts';
import { latestReleaseTag, versionsInFiles } from '@/domain/version-tags.ts';
import { workflowPath } from '@/domain/workflow-path.ts';
import type { RepositoryGateway } from '@/github/repository-gateway.ts';
import { listWorkflowRunsForCommit } from '@/github/workflow-run-resources.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';
import { createExecution, reclaiming } from '@/release/domain/execution/execution.ts';
import type { Execution, PreparationOutcome, ReleaseStarted, Stream } from '@/release/domain/execution/types.ts';
import { resolveObservedExecution } from '@/release/domain/identity-keys.ts';
import { planVersionFiles } from '@/release/domain/planning/editors.ts';
import { planRelease } from '@/release/domain/planning/managers.ts';
import {
	preparedCommitHasARetiredReleaseExecution,
	registriesHaveNotAnsweredDiagnostic,
	releaseExecutionApprovedByThePush,
	releaseExecutionApprovedForThePreparedTag,
	releaseExecutionsThatMayHoldTheVersionCommit,
} from '@/release/domain/planning/push-release-start-rules.ts';
import { conflictMessage, streamModuleTagPrefixes, tagConflicts } from '@/release/domain/refs.ts';
import {
	manifestProblems,
	releasedVersion,
	releasePaths,
	unreleasedManifestVersion,
} from '@/release/domain/version.ts';

export interface SetupMergeCommit {
	readonly sha: string;
	readonly startsReleases: boolean;
}

export interface PushReleaseStartPorts {
	readonly gateway: RepositoryGateway;
	readonly preparationMerge: (
		repository: string,
		repositoryId: number,
		result: Pick<PreparationResult, 'url' | 'head'>,
		target: string,
	) => Effect.Effect<{ sha: string; extended: boolean } | undefined, DomainError>;
	readonly unchangedSince: (
		repository: string,
		repositoryId: number,
		commit: string,
		target: string,
		paths: ReadonlySet<string>,
	) => Effect.Effect<boolean, DomainError>;
	readonly preparationResults: (
		repositoryId: number,
		stream: StreamName,
		version: string,
	) => Effect.Effect<PreparationOutcome[], DomainError>;
	readonly preparationVersions: (repositoryId: number, stream: StreamName) => Effect.Effect<string[], DomainError>;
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
	) => Effect.Effect<RefState[], DomainError>;
	readonly execution: (repositoryId: number, id: ExecutionId) => Effect.Effect<Execution | undefined, DomainError>;
	readonly observeRun: (repositoryId: number, runId: number) => Effect.Effect<void, DomainError>;
	readonly enqueue: (repository: ReadyRepository, execution: Execution) => Effect.Effect<Execution, DomainError>;
	readonly audit: (actor: Actor, action: AuditAction, target: string) => Effect.Effect<void, DomainError>;
	readonly replaceDiscovery: (saved: string, record: RepositoryRecord) => Effect.Effect<void, DomainError>;
	readonly setupMerge: (repository: ReadyRepository) => Effect.Effect<SetupMergeCommit | undefined, DomainError>;
}

export class PushReleaseStarts {
	constructor(private readonly ports: PushReleaseStartPorts) {}
	private auditFailure(actor: Actor, action: AuditAction, name: string) {
		return recover(error => this.ports.audit(actor, action, `${name}: ${decodeError(error)}`));
	}
	private startedPreparation(
		repository: RepositoryRecord,
		stream: StreamName,
		version: string,
		target: string,
	): Effect.Effect<{ sha: string; started: ReleaseStarted } | undefined, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const results = yield* this.ports.preparationResults(repository.id, stream, version);
			for (const { started, result } of results) {
				if (!started) continue;
				const merge = result.kind === 'commit'
					? (yield* this.ports.gateway.contains(repository.name, repository.id, result.head, target))
						? { sha: result.head, extended: false }
						: undefined
					: yield* this.ports.preparationMerge(repository.name, repository.id, result, target);
				if (merge && !merge.extended) return { sha: merge.sha, started };
			}
			return undefined;
		}).pipe(
			recover(error =>
				logFailure('started-preparation.failed', error, { repository: repository.name, stream }).pipe(
					Effect.as(undefined),
				)
			),
		);
	}
	private mergedPreparation(
		repository: RepositoryRecord,
		stream: StreamName,
		version: string,
		target: string,
	): Effect.Effect<string | undefined, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const results = yield* this.ports.preparationResults(repository.id, stream, version);
			for (const { result } of results) {
				if (result.kind === 'commit') continue;
				const merge = yield* this.ports.preparationMerge(repository.name, repository.id, result, target).pipe(
					recover(error =>
						logFailure('preparation-merge.failed', error, { repository: repository.name, pull: result.url }).pipe(
							Effect.as(undefined),
						)
					),
				);
				if (merge) return merge.sha;
			}
			return undefined;
		});
	}
	private landedCommit(
		repository: RepositoryRecord,
		stream: StreamName,
		version: string,
		target: string,
	): Effect.Effect<string | undefined, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const results = yield* this.ports.preparationResults(repository.id, stream, version);
			for (const { result } of results) {
				if (result.kind !== 'commit') continue;
				if (yield* this.ports.gateway.contains(repository.name, repository.id, result.head, target)) return result.head;
			}
			return undefined;
		}).pipe(
			recover(error =>
				logFailure('landed-commit.failed', error, { repository: repository.name, stream }).pipe(
					Effect.as(undefined),
				)
			),
		);
	}
	private releaseHeld(
		repository: ReadyRepository,
		stream: Stream,
		packages: Package[],
		commit: string,
	): Effect.Effect<Snapshot | undefined, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const paths = releasePaths(repository.inventory.packages, stream);
			if (!(yield* this.ports.unchangedSince(repository.name, repository.id, commit, repository.sha, paths))) {
				return undefined;
			}
			const snapshot = yield* repositorySnapshot(
				this.ports.gateway,
				repository.name,
				repository.id,
				commit,
				(stream.versionFiles ?? []).map(rule => rule.path),
			);
			if (commit === repository.sha) return snapshot;
			const metadata = metadataProblems(discover(snapshot, repository.configuration.managers), packages);
			return metadata.join('\n') === metadataProblems(repository.inventory, packages).join('\n')
				? snapshot
				: undefined;
		});
	}
	private versionCommit(
		repository: ReadyRepository,
		streamName: StreamName,
		stream: Stream,
		releaseExecutions: Execution[],
		packages: Package[],
	): Effect.Effect<Snapshot | undefined, DomainError> {
		return Effect.gen({ self: this }, function*() {
			for (
				const releaseExecution of releaseExecutionsThatMayHoldTheVersionCommit(releaseExecutions, streamName, stream)
			) {
				const held = yield* this.releaseHeld(repository, stream, packages, releaseExecution.sourceSha).pipe(
					recover(error =>
						logFailure('version-commit.failed', error, {
							repository: repository.name,
							stream: streamName,
							releaseExecution: releaseExecution.id,
						}).pipe(Effect.as(undefined))
					),
				);
				if (held) return held;
			}
			return undefined;
		});
	}
	startManifestReleasesAndRecordDiagnostics(
		name: string,
		stored: RepositoryRecord,
		saved: string,
	): Effect.Effect<RepositoryRecord, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const state = readiness(stored);
			if (state.kind !== 'ready') return stored;
			const tagged: Diagnostic[] = [];
			const exit = yield* Effect.exit(this.startManifestReleasesForEachStream(state.repository, tagged));
			const record = tagged.length ? { ...stored, diagnostics: [...stored.diagnostics, ...tagged] } : stored;
			const persisted: Effect.Effect<void, DomainError> = tagged.length
				? this.ports.replaceDiscovery(saved, record)
				: Effect.void;
			yield* persisted.pipe(
				Effect.andThen(exit),
				this.auditFailure(beepboopActor, 'execution.push.failed', name),
			);
			return record;
		});
	}
	private startManifestReleasesForEachStream(
		repository: ReadyRepository,
		tagged: Diagnostic[],
	): Effect.Effect<void, DomainError> {
		return Effect.gen({ self: this }, function*() {
			let tags: RefState[] | undefined;
			let setupMerge: SetupMergeCommit | null | undefined;
			for (const [name, stream] of streamEntries(repository.configuration.streams)) {
				if (!stream.release.workflow) continue;
				const prefix = releaseTagPrefix(stream, repository.inventory);
				if (prefix !== undefined) {
					yield* this.releasePreparedTags(repository, name, stream, prefix);
					continue;
				}
				const packages = publishablePackages(repository.inventory.packages, stream.packages);
				const unread = packages.filter(pkg => pkg.publicationStatus === 'failed');
				if (unread.length) {
					tagged.push(registriesHaveNotAnsweredDiagnostic(name, unread.map(packageId)));
					continue;
				}
				const version = unreleasedManifestVersion(packages);
				if (!version || manifestProblems(repository.inventory, packages).length) continue;
				const { started, merge, held, snapshot } = yield* this.releaseSource(
					repository,
					name,
					stream,
					version,
					packages,
				);
				const plan = yield* planRelease(
					snapshot,
					repository.inventory,
					version,
					stream.packages,
					undefined,
					stream.versionFiles,
				);
				if (plan.edits.length || plan.requiresPreparation) continue;
				let reclaims: RefState[] = [];
				if (stream.release.workflow.refs) {
					tags ??= yield* this.ports.gateway.tagRefs(repository.name, repository.id);
					const claim = yield* this.tagClaims(repository, name, stream, version, plan.sourceSha, tags);
					reclaims = claim.reclaims;
					const { conflict } = claim;
					if (conflict) {
						const missing = packages.filter(pkg => releasedVersion(pkg) !== version);
						const backfill = yield* this.backfill(repository, name, conflict, version, missing);
						const stranded = missing.filter(pkg => !backfill?.covered.includes(pkg)).map(packageId);
						const message = [
							...(backfill
								? [
									`${
										backfill.covered.map(packageId).join(', ')
									} ${version} publish from ${conflict.name} after ${backfill.file} run ${backfill.run}.`,
								]
								: []),
							...(stranded.length
								? [
									`${conflictMessage(conflict)}, so ${
										stranded.join(', ')
									} cannot publish ${version}. Release a new version.`,
								]
								: []),
						].join(' ');
						tagged.push({
							code: 'version-tagged',
							severity: 'warning',
							subject: { kind: 'stream', name },
							message,
						});
						continue;
					}
				}
				const created = yield* (
					createExecution(repository, {
						stream: name,
						operation: releaseOperation,
						trigger: { kind: 'release', version, sourceSha: plan.sourceSha },
						sourceSha: plan.sourceSha,
						version,
					})
				);
				if (yield* this.ports.execution(repository.id, created.id)) continue;
				setupMerge ??= (yield* this.ports.setupMerge(repository)) ?? null;
				if (setupMerge?.sha === plan.sourceSha && !setupMerge.startsReleases) continue;
				const reclaimed = reclaims.length ? reclaiming(created, reclaims) : created;
				const releaseExecution = releaseExecutionApprovedByThePush(reclaimed, {
					startedPreparation: started?.started,
					mergedVersionPr: merge !== undefined,
					preparedCommitStillHoldsTheRelease: held !== undefined,
					publishWhen: stream.release.publishWhen,
				});
				yield* this.ports.audit(beepboopActor, 'execution.push', releaseExecution.id);
				yield* this.ports.enqueue(repository, releaseExecution);
			}
		});
	}
	private releasePreparedTags(
		repository: ReadyRepository,
		name: StreamName,
		stream: Stream,
		prefix: string,
	): Effect.Effect<void, DomainError> {
		return Effect.gen({ self: this }, function*() {
			if (releaseWorkflowTagPrefix(stream) !== prefix) return;
			const versions = yield* this.ports.preparationVersions(repository.id, name);
			if (!versions.length) return;
			const tags = yield* this.ports.gateway.tagRefs(repository.name, repository.id);
			const latest = latestReleaseTag(tags.map(ref => ref.name), prefix);
			const packages = publishablePackages(repository.inventory.packages, stream.packages);
			for (const version of versions.sort(compareVersions)) {
				if (latest && compareVersions(version, latest) <= 0) continue;
				const started = yield* this.startedPreparation(repository, name, version, repository.sha);
				const merged = started ? undefined : yield* this.mergedPreparation(repository, name, version, repository.sha);
				const prepared = started?.sha ?? merged
					?? (yield* this.landedCommit(repository, name, version, repository.sha));
				if (!prepared) continue;
				const snapshot = yield* this.releaseHeld(repository, stream, packages, prepared);
				if (!snapshot) continue;
				const plan = stream.packages?.length !== 0 && versionsInFiles(repository.inventory)
					? yield* planRelease(snapshot, repository.inventory, version, stream.packages, undefined, stream.versionFiles)
					: stream.versionFiles?.length
					? yield* planVersionFiles(snapshot, version, stream.versionFiles)
					: undefined;
				if (plan?.edits.length || plan?.requiresPreparation) continue;
				const created = yield* createExecution(repository, {
					stream: name,
					operation: releaseOperation,
					trigger: { kind: 'release', version, sourceSha: snapshot.sha },
					sourceSha: snapshot.sha,
					version,
				});
				if (yield* this.ports.execution(repository.id, created.id)) continue;
				const claim = yield* this.tagClaims(repository, name, stream, version, snapshot.sha, tags);
				if (claim.conflict) continue;
				const reclaimed = reclaiming(created, claim.reclaims);
				const releaseExecution = releaseExecutionApprovedForThePreparedTag(reclaimed, {
					startedPreparation: started?.started,
					mergedVersionPr: merged !== undefined,
					publishWhen: stream.release.publishWhen,
				});
				yield* this.ports.audit(beepboopActor, 'execution.push', releaseExecution.id);
				yield* this.ports.enqueue(repository, releaseExecution);
			}
		});
	}
	releaseSource(
		repository: ReadyRepository,
		name: StreamName,
		stream: Stream,
		version: string,
		packages: Package[],
	): Effect.Effect<
		{
			snapshot: Snapshot;
			started: { sha: string; started: ReleaseStarted } | undefined;
			merge: string | undefined;
			held: Snapshot | undefined;
		},
		DomainError
	> {
		return Effect.gen({ self: this }, function*() {
			const started = yield* this.startedPreparation(repository, name, version, repository.sha);
			const merge = started ? undefined : yield* this.mergedPreparation(repository, name, version, repository.sha);
			const releaseExecutions = yield* this.ports.releaseExecutions(repository.id, name, version);
			const prepared = started?.sha ?? merge;
			const retired = preparedCommitHasARetiredReleaseExecution(releaseExecutions, prepared);
			const held = prepared === undefined || retired
				? undefined
				: yield* this.releaseHeld(repository, stream, packages, prepared);
			const snapshot = held ?? (yield* this.versionCommit(repository, name, stream, releaseExecutions, packages))
				?? (yield* repositorySnapshot(
					this.ports.gateway,
					repository.name,
					repository.id,
					repository.sha,
					(stream.versionFiles ?? []).map(rule => rule.path),
				));
			return { snapshot, started, merge, held };
		});
	}
	tagClaims(
		repository: ReadyRepository,
		name: StreamName,
		stream: Stream,
		version: string,
		sourceSha: string,
		known?: RefState[],
	): Effect.Effect<{ reclaims: RefState[]; conflict?: RefState }, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const policy = stream.release.workflow?.refs;
			const parsed = safeDecode(semVer, version);
			if (!policy || !parsed.success) return { reclaims: [] };
			const tags = known ?? (yield* this.ports.gateway.tagRefs(repository.name, repository.id));
			const conflicts = tagConflicts(
				policy,
				parsed.data,
				sourceSha,
				tags,
				streamModuleTagPrefixes(repository.inventory.packages, stream),
			);
			const [conflict] = conflicts;
			if (!conflict) return { reclaims: [] };
			const owned = yield* this.ports.reclaimable(
				repository.id,
				name,
				version,
				`${policy.prefix}${version}`,
				conflicts,
			);
			return owned.length === conflicts.length ? { reclaims: owned } : { reclaims: [], conflict };
		});
	}
	private backfill(
		repository: ReadyRepository,
		streamName: StreamName,
		tag: RefState,
		version: string,
		missing: Package[],
	): Effect.Effect<{ run: number; file: string; covered: Package[] } | undefined, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const workflows = repository.configuration.streams[streamName]?.workflows ?? {};
			let tagged: Package[] | undefined;
			for (const [operation, binding] of Object.entries(workflows)) {
				if (
					binding.mode !== 'observe'
					|| !matchesRef(binding.ref ?? repository.defaultBranch, `refs/tags/${tag.name}`)
				) continue;
				const dependents = Object.values(workflows).filter(next =>
					next.needs?.includes(operation)
					&& next.publications?.some(reference => missing.some(pkg => matchesPackage(reference, pkg)))
				);
				if (!dependents.length) continue;
				tagged ??= discover(
					yield* repositorySnapshot(this.ports.gateway, repository.name, repository.id, tag.commit),
					repository.configuration.managers,
				).packages;
				const released = tagged.filter(pkg => publishable(pkg) && pkg.version === version);
				if (
					!dependents.every(next =>
						next.publications?.every(reference => released.some(pkg => matchesPackage(reference, pkg)))
					)
				) continue;
				const covered = missing.filter(pkg =>
					dependents.some(next => next.publications?.some(reference => matchesPackage(reference, pkg)))
				);
				const token = yield* this.ports.gateway.token(repository.name, repository.id);
				const { workflow_runs: runs } = yield* listWorkflowRunsForCommit(
					this.ports.gateway,
					repository.name,
					tag.commit,
					token,
				);
				const run = runs
					.filter(run =>
						run.path === workflowPath(binding.file) && run.head_branch === tag.name
						&& run.status === 'completed'
					)
					.sort((left, right) => right.id - left.id)[0];
				if (!run) continue;
				const { existing } = yield* resolveObservedExecution(
					id => this.ports.execution(repository.id, id),
					repository.id,
					streamName,
					operation,
					{ kind: 'observed', runId: run.id },
				);
				if (!existing) {
					yield* this.ports.observeRun(repository.id, run.id);
					yield* this.ports.audit(beepboopActor, 'execution.backfill', `${repository.name}:${tag.name}:${run.id}`);
				}
				return { run: run.id, file: binding.file, covered };
			}
			return undefined;
		});
	}
}
