import { Context, Effect, Layer } from 'effect';
import { Automation } from '@/automation/service.ts';
import { unchangedSince } from '@/automation/unchanged-paths.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { compareCommits, readCommitAtRef } from '@/github/commit-resources.ts';
import { gitRefNamespaces, readGitRef } from '@/github/git-ref-resources.ts';
import { structurallyEqual } from '@/kernel/collections/structural-equality.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import { releasePaths } from '@/release/domain/version.ts';
import { Executions } from '@/release/services/coordinator/executions.ts';

export interface RefHead {
	readonly ref: string;
	readonly sha: string;
	readonly tag: boolean;
}

function moved(execution: Execution, head: RefHead): string {
	const release = execution.operation === prepareOperation || execution.operation === releaseOperation
		|| execution.releaseSet;
	return `${head.ref} is at ${head.sha.slice(0, 12)} but this execution builds ${execution.sourceSha.slice(0, 12)}; ${
		release ? 'prepare the release again' : 'trigger the operation again'
	}`;
}

export class ReleaseCommits extends Context.Service<ReleaseCommits, {
	readonly contains: (execution: Execution, sha: string, token: string) => Effect.Effect<boolean, DomainError>;
	readonly head: (
		execution: Execution,
		token: string,
		observedRef?: string,
	) => Effect.Effect<RefHead | undefined, DomainError>;
	readonly moved: (
		execution: Execution,
		token: string,
		observedRef?: string,
	) => Effect.Effect<string | undefined, DomainError>;
}>()('beepboop/automation/ReleaseCommits') {
	static readonly layer = Layer.effect(
		ReleaseCommits,
		Effect.gen(function*() {
			const { gateway, store } = yield* Automation;
			const executions = yield* Executions;
			const versionKept = Effect.fnUntraced(function*(execution: Execution, sha: string) {
				const stream = execution.configuration.streams[execution.stream];
				const record = yield* store.repositories.get(execution.repositoryId);
				if (!stream || !record) return false;
				if (!structurallyEqual(record.configuration?.streams[execution.stream], stream)) return false;
				const paths = releasePaths(record.inventory.packages, stream);
				const kept = (commit: string) =>
					unchangedSince(gateway, execution.repository, execution.repositoryId, commit, sha, paths);
				const newer = (yield* executions.all).filter(other =>
					other.id !== execution.id && other.operation === releaseOperation && other.stream === execution.stream
					&& other.version === execution.version && other.createdAt > execution.createdAt
					&& other.state !== 'cancelled' && other.state !== 'failed'
				);
				for (const other of newer) if (yield* kept(other.sourceSha)) return false;
				return yield* kept(execution.sourceSha);
			});
			const contains = Effect.fnUntraced(function*(execution: Execution, sha: string, token: string) {
				if (execution.trigger.kind === 'backfill') return sha === execution.configurationSha;
				if (sha === execution.sourceSha) return true;
				if (execution.trigger.kind !== 'observed' && !execution.currentWorkflow) {
					const all = yield* executions.all;
					let releaseExecution = execution.operation === releaseOperation
						? execution
						: all.find(other => other.operation === releaseOperation && other.dependencies.includes(execution.id));
					const pending = [...execution.dependencies];
					const visited = new Set<string>();
					while (!releaseExecution && pending.length) {
						const id = pending.pop();
						if (id === undefined || visited.has(id)) continue;
						visited.add(id);
						const dependency = all.find(other => other.id === id);
						if (
							dependency?.state !== 'succeeded' || dependency.sourceSha !== execution.sourceSha
							|| dependency.configurationSha !== execution.configurationSha
							|| dependency.stream !== execution.stream || dependency.version !== execution.version
						) continue;
						if (dependency.operation === releaseOperation) releaseExecution = dependency;
						else pending.push(...dependency.dependencies);
					}
					return releaseExecution !== undefined && (yield* versionKept(releaseExecution, sha));
				}
				const comparison = yield* compareCommits(gateway, execution.repository, execution.sourceSha, sha, token);
				return comparison.status === 'ahead';
			});
			const head = Effect.fnUntraced(function*(execution: Execution, token: string, observedRef?: string) {
				const configured = execution.workflow?.ref;
				if (configured === undefined) return undefined;
				const prefix = /^refs\/(heads|tags)\//.exec(configured)?.[1];
				const namespace = gitRefNamespaces.find(candidate => candidate === prefix) ?? execution.refNamespace;
				const pattern = configured.replace(/^refs\/(heads|tags)\//, '');
				const patterned = /[*?[]/.test(pattern);
				const ref = patterned ? observedRef : pattern;
				if (!ref) return undefined;
				if (patterned || namespace !== undefined) {
					for (const candidate of namespace === undefined ? gitRefNamespaces : [namespace]) {
						const found = yield* readGitRef(gateway, execution.repository, candidate, ref, token);
						if (found === undefined) continue;
						const target = yield* gateway.peelTag(execution.repository, found.object, token);
						return { ref, sha: target.sha, tag: candidate === 'tags' } satisfies RefHead;
					}
					return yield* precondition(`Workflow ref ${ref} no longer exists`);
				}
				const commit = yield* readCommitAtRef(gateway, execution.repository, ref, token);
				if (commit === undefined) return yield* precondition(`Workflow ref ${ref} no longer exists`);
				return { ref, sha: commit.sha, tag: false } satisfies RefHead;
			});
			return ReleaseCommits.of({
				contains,
				head,
				moved: Effect.fnUntraced(function*(execution: Execution, token: string, observedRef?: string) {
					const current = yield* head(execution, token, observedRef);
					if (!current) return undefined;
					if (execution.trigger.kind === 'backfill') {
						if (current.sha !== execution.configurationSha) {
							return 'Backfill workflow changed; start the backfill again';
						}
						const tag = execution.upstreamRelease?.tag;
						if (!tag) return 'Backfill has no release tag';
						const ref = yield* readGitRef(gateway, execution.repository, 'tags', tag, token);
						if (!ref) return `Release tag ${tag} no longer exists`;
						const target = yield* gateway.peelTag(execution.repository, ref.object, token);
						if (target.type !== 'commit' || target.sha !== execution.sourceSha) {
							return `Release tag ${tag} no longer points to the backfill commit`;
						}
						return undefined;
					}
					if (current.tag) {
						if (current.sha === execution.sourceSha) return undefined;
						return `Tag ${current.ref} moved to ${current.sha.slice(0, 12)}; this release builds ${
							execution.sourceSha.slice(0, 12)
						}`;
					}
					if (yield* contains(execution, current.sha, token)) return undefined;
					if (execution.trigger.kind !== 'observed') return moved(execution, current);
					return `${current.ref} at ${current.sha.slice(0, 12)} no longer contains ${execution.sourceSha.slice(0, 12)}`;
				}),
			});
		}),
	);
}
