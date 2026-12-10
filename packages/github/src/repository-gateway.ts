import { Effect, Exit } from 'effect';
import type { LoadedPreset } from '@/domain/configuration/presets.ts';
import type { GitHubActionsSettings } from '@/domain/github-actions-settings.ts';
import type { PublicRepositoryJsonFile } from '@/domain/preset.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { RefState } from '@/domain/refs.ts';
import type { InstallationState } from '@/domain/repository.ts';
import { githubActionsSettings } from '@/github/actions-settings.ts';
import type { GitHubApp, GitHubAppKey, Permissions } from '@/github/app.ts';
import { makeGitHubApp, missingInstallationPermissions } from '@/github/app.ts';
import { downloadWorkflowArtifact } from '@/github/artifacts.ts';
import type { BotIdentity } from '@/github/bot-identity.ts';
import type { RevisionFiles, SnapshotSource } from '@/github/contents.ts';
import { readFile, readPublicJsonFile, revisionFiles, snapshotSource } from '@/github/contents.ts';
import { readGitRef } from '@/github/git-ref-resources.ts';
import { ensureIssue, mergeCommit } from '@/github/issues.ts';
import { copyReleaseAsset } from '@/github/releases.ts';
import { contains, defaultRevision, repositoryId } from '@/github/repositories.ts';
import type { GitHubWorkflowRun, GitObject } from '@/github/resources.ts';
import { repositorySchema } from '@/github/resources.ts';
import type { TagRequest } from '@/github/tags.ts';
import { createTag, peelTag, tagRefs } from '@/github/tags.ts';
import type { GitHubMethod } from '@/github/transport.ts';
import { GitHubRejection, GitHubTransport, githubRequest, readGitHubResource } from '@/github/transport.ts';
import { readWorkflowRunById } from '@/github/workflow-run-resources.ts';
import { workflowRun } from '@/github/workflow-runs.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { platformFetch } from '@/kernel/http/fetcher.ts';
import type { Contract, Decoded } from '@/kernel/schema/structs.ts';

export class RepositoryGateway {
	constructor(
		credentials: GitHubAppKey,
		readonly ownerId: number,
		private transport: Fetcher = platformFetch,
		readonly defer?: (work: Promise<void>) => void,
		private api?: GitHubTransport['Service'],
		private app: GitHubApp['Service'] = Effect.runSync(makeGitHubApp(credentials, ownerId)),
	) {}
	private viaGateway<A>(work: Effect.Effect<A, DomainError, GitHubTransport>): Effect.Effect<A, DomainError> {
		return Effect.provideService(work, GitHubTransport, this);
	}
	call(
		path: string,
		token: string,
		method: GitHubMethod = 'GET',
		body?: unknown,
		readOnlyGraphql = false,
	): Effect.Effect<unknown, DomainError> {
		const sent = this.api
			? this.api.call(path, token, method, body, readOnlyGraphql)
			: githubRequest(this.transport, path, token, method, body, readOnlyGraphql);
		return sent.pipe(
			Effect.tapError(error =>
				error instanceof GitHubRejection && error.status === 401 ? this.app.rejected(token) : Effect.void
			),
		);
	}
	read<S extends Contract>(
		schema: S,
		path: string,
		token: string,
		method: GitHubMethod = 'GET',
		body?: unknown,
	): Effect.Effect<Decoded<S>, DomainError> {
		return readGitHubResource((...request) => this.call(...request), schema, path, token, method, body);
	}
	ensureIssue(name: string, id: number, issue: { title: string; body: string }): Effect.Effect<void, DomainError> {
		return this.token(name, id, { issues: 'write' }).pipe(
			Effect.flatMap(token => ensureIssue(this, name, token, issue)),
		);
	}
	peelTag(repository: string, object: GitObject, token: string): Effect.Effect<GitObject, DomainError> {
		return peelTag(this, repository, object, token);
	}
	downloadWorkflowArtifact(
		repository: string,
		id: number,
		token: string,
		maximumBytes: number,
	): Effect.Effect<Uint8Array, DomainError> {
		return downloadWorkflowArtifact(this.transport, repository, id, token, maximumBytes);
	}
	copyReleaseAsset(
		repository: string,
		asset: { id: number; name: string; contentType: string },
		releaseId: number,
		token: string,
	): Effect.Effect<void, DomainError> {
		return copyReleaseAsset(this.transport, repository, asset, releaseId, token);
	}
	token(
		name: string,
		id: number | undefined,
		permissions: Permissions = { contents: 'read', actions: 'read' },
	): Effect.Effect<string, DomainError> {
		return this.viaGateway(this.app.installationToken(name, id, permissions, 'reuse-cached-token'));
	}
	freshInstallationToken(name: string, id: number, permissions: Permissions): Effect.Effect<string, DomainError> {
		return this.viaGateway(this.app.installationToken(name, id, permissions, 'issue-fresh-token'));
	}
	readonly appPage: Effect.Effect<string, DomainError> = Effect.suspend(() => this.viaGateway(this.app.appPage));
	readonly botIdentity: Effect.Effect<BotIdentity, DomainError> = Effect.suspend(() =>
		this.viaGateway(this.app.botIdentity)
	);
	defaultRevision(name: string, id: number): Effect.Effect<{ ref: string; sha: string }, DomainError> {
		return this.token(name, id, { contents: 'read' }).pipe(Effect.flatMap(token => defaultRevision(this, name, token)));
	}
	revisionFiles(name: string, id: number, sha: string): Effect.Effect<RevisionFiles, DomainError> {
		return this.token(name, id, { contents: 'read' }).pipe(
			Effect.flatMap(token => revisionFiles(this, name, sha, token)),
		);
	}
	workflowRun(name: string, id: number, runId: number): Effect.Effect<{ title: string; path: string }, DomainError> {
		return this.token(name, id, { actions: 'read' }).pipe(
			Effect.flatMap(token => workflowRun(this, { name, id }, runId, token)),
		);
	}
	readWorkflowRun(name: string, id: number, runId: number): Effect.Effect<GitHubWorkflowRun, DomainError> {
		return this.token(name, id, { actions: 'read' }).pipe(
			Effect.flatMap(token => readWorkflowRunById(this, name, runId, token)),
		);
	}
	defaultBranchFile(
		name: string,
		path: string,
	): Effect.Effect<{ repositoryId: number; source: string } | undefined, DomainError> {
		return Effect.gen({ self: this }, function*() {
			if ((yield* this.installation(name)) !== 'active') return undefined;
			const token = yield* this.token(name, undefined, { contents: 'read' });
			const repository = yield* this.read(repositorySchema, `/repos/${name}`, token);
			const branch = yield* readGitRef(this, name, 'heads', repository.default_branch, token);
			if (branch?.object.type !== 'commit') return undefined;
			const files = yield* revisionFiles(this, name, branch.object.sha, token);
			if (!/^100(?:644|755) /.test(files.entries.get(path) ?? '')) return undefined;
			const source = yield* files.read(path);
			return source === null ? undefined : { repositoryId: repository.id, source };
		});
	}
	createTag(name: string, id: number, tag: TagRequest): Effect.Effect<void, DomainError> {
		return this.token(name, id, { contents: 'write', workflows: 'write' }).pipe(
			Effect.flatMap(token => createTag(this, name, token, tag)),
		);
	}
	tagRefs(name: string, id: number): Effect.Effect<RefState[], DomainError> {
		return this.token(name, id, { contents: 'read' }).pipe(Effect.flatMap(token => tagRefs(this, name, token)));
	}
	verification(
		name: string,
		id: number,
		permissions?: Permissions,
	): { repository: string; github(path: string): Effect.Effect<unknown, DomainError> } {
		const installation = Effect.runSync(
			Effect.cachedWithTTL(this.token(name, id, permissions), exit => Exit.isSuccess(exit) ? Infinity : 0),
		);
		return {
			repository: name,
			github: path => installation.pipe(Effect.flatMap(issued => this.call(path, issued))),
		};
	}
	actionsSettingsReaderFactory(name: string, id: number): () => GitHubActionsSettings {
		const { github } = this.verification(name, id, {
			contents: 'read',
			actions: 'read',
			secrets: 'read',
			actions_variables: 'read',
			environments: 'read',
		});
		return () => githubActionsSettings(github, name);
	}
	installation(name: string): Effect.Effect<InstallationState, DomainError> {
		return this.viaGateway(this.app.installation(name));
	}
	identify(name: string): Effect.Effect<number, DomainError> {
		return this.token(name, undefined).pipe(Effect.flatMap(token => repositoryId(this, name, token)));
	}
	file(name: string, path: string, ref: string, token: string): Effect.Effect<string | null, DomainError> {
		return readFile(this, name, path, ref, token);
	}
	snapshotSource(name: string, id: number, revision?: string): Effect.Effect<SnapshotSource, DomainError> {
		return this.token(name, id).pipe(
			Effect.flatMap(token => snapshotSource(this, this.transport, { name, id, revision }, token)),
		);
	}
	publicJsonFile(file: PublicRepositoryJsonFile): Effect.Effect<LoadedPreset | undefined, DomainError> {
		return readPublicJsonFile(this, this.transport, file);
	}
	/** Check an already-granted installation permission without changing repository contents. */
	canEditWorkflows(name: string, id: number): Effect.Effect<boolean, DomainError> {
		return this.token(name, id, { contents: 'read', workflows: 'write' }).pipe(
			Effect.as(true),
			Effect.catchIf(
				error =>
					/^GitHub HTTP (403|422) /.test(error.message)
					|| (error.problem.code === 'precondition' && error.message.startsWith(missingInstallationPermissions)),
				() => Effect.succeed(false),
			),
		);
	}
	ownerLogin(): Effect.Effect<string, DomainError> {
		return this.viaGateway(this.app.ownerLogin);
	}
	contains(
		repository: string,
		repositoryId: number,
		commit: string,
		target: string,
	): Effect.Effect<boolean, DomainError> {
		return this.token(repository, repositoryId, { contents: 'read' }).pipe(
			Effect.flatMap(token => contains(this, repository, commit, target, token)),
		);
	}
	mergeCommit(
		repository: string,
		number: number,
		token: string,
	): Effect.Effect<string | undefined, DomainError> {
		return mergeCommit(this, repository, number, token);
	}
}
