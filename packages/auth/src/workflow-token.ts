import { Effect, Option, Result, Schema } from 'effect';
import type { RunIdentity } from '@/auth/actions-oidc.ts';
import type { Actor, AuditAction } from '@/domain/audit.ts';
import { runAttemptActor } from '@/domain/audit.ts';
import { actionsPublicationSourcePaths } from '@/domain/beepboop-repository-layout.ts';
import type { DispatchedExecution } from '@/domain/dispatched-execution.ts';
import type { ExecutionId } from '@/domain/execution-id.ts';
import { runningStates } from '@/domain/execution-state-groups.ts';
import { shortRefName } from '@/domain/git-ref-names.ts';
import { array, record, stringsSchema } from '@/domain/parsing/schema-result.ts';
import { githubActionsYaml } from '@/domain/parsing/yaml.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { forbidden, invalid } from '@/domain/problems/domain-error.ts';
import { repositoryNameParts, validRepository } from '@/domain/repository-name.ts';
import { workflowPath, workflowRef } from '@/domain/workflow-path.ts';
import type { TokenPurpose } from '@/domain/workflow-token-purposes.ts';
import { publishActionsPurpose } from '@/domain/workflow-token-purposes.ts';
import type { Permissions } from '@/github/app.ts';
import type { BotIdentity } from '@/github/bot-identity.ts';
import type { RevisionFiles } from '@/github/contents.ts';
import type { WorkflowEventName } from '@/github/events.ts';
import type { GitHubWorkflowRun } from '@/github/resources.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';

export const issuablePermissions = ['contents', 'pull_requests', 'issues', 'checks', 'statuses', 'metadata'] as const;
export type IssuablePermission = (typeof issuablePermissions)[number];
function isIssuablePermission(name: string): name is IssuablePermission {
	return issuablePermissions.some(permission => permission === name);
}

export interface TokenIssuer {
	readonly botIdentity: Effect.Effect<BotIdentity, DomainError>;
	defaultRevision(name: string, id: number): Effect.Effect<{ ref: string; sha: string }, DomainError>;
	revisionFiles(name: string, id: number, sha: string): Effect.Effect<RevisionFiles, DomainError>;
	freshInstallationToken(name: string, id: number, permissions: Permissions): Effect.Effect<string, DomainError>;
	workflowRun(name: string, id: number, runId: number): Effect.Effect<{ title: string; path: string }, DomainError>;
}

type InstallationTokenIssuer = Pick<TokenIssuer, 'botIdentity' | 'freshInstallationToken'>;

export interface CrossRepositoryTokenIssuer extends InstallationTokenIssuer {
	defaultRevision: TokenIssuer['defaultRevision'];
	defaultBranchFile(
		name: string,
		path: string,
	): Effect.Effect<{ repositoryId: number; source: string } | undefined, DomainError>;
	readWorkflowRun(name: string, id: number, runId: number): Effect.Effect<GitHubWorkflowRun, DomainError>;
}

const publishWorkflowFile = 'publish-actions.yml';
const publishWorkflow = workflowPath(publishWorkflowFile);
const publishEvents: ReadonlySet<WorkflowEventName> = new Set(['workflow_dispatch', 'push']);

function objects(value: unknown): Record<string, unknown>[] {
	const items = Result.getOrElse(array(value), () => [value]);
	return items.flatMap(item => Result.match(record(item), { onFailure: () => [], onSuccess: found => [found] }));
}

function within(path: string, file: string): boolean {
	return path === '' || file === path || file.startsWith(`${path}/`);
}

function localUses(source: string): Option.Option<string[]> {
	const parsed = githubActionsYaml(source);
	if (Result.isFailure(parsed)) return Option.none();
	const document = parsed.success;
	const holders = [
		...objects(Object.values(Result.getOrElse(record(document.jobs), () => ({})))),
		...objects(document.runs),
	];
	return Option.some(
		holders.flatMap(holder => [holder, ...objects(holder.steps)]).flatMap(entry => {
			const uses = entry.uses;
			return typeof uses === 'string' && /^[$.]\//.test(uses) ? [uses.slice(2).replace(/\/$/, '')] : [];
		}),
	);
}

const definitionPaths = Effect.fnUntraced(function*(
	files: RevisionFiles,
): Effect.fn.Return<Option.Option<ReadonlySet<string>>, DomainError> {
	const covered = new Set<string>(actionsPublicationSourcePaths);
	if (actionsPublicationSourcePaths.some(path => !files.entries.has(path))) return Option.none();
	const pending = [publishWorkflow];
	const isFile = (path: string) => /^1[02]0\d{3} /.test(files.entries.get(path) ?? '');
	for (let path = pending.pop(); path !== undefined; path = pending.pop()) {
		if (covered.has(path)) continue;
		covered.add(path);
		if (![...files.entries.keys()].some(file => within(path, file))) return Option.none();
		const manifests = isFile(path)
			? [path]
			: [`${path ? `${path}/` : ''}action.yml`, `${path ? `${path}/` : ''}action.yaml`].filter(isFile);
		for (const manifest of manifests) {
			const source = yield* files.read(manifest);
			const uses = source === null ? Option.none<string[]>() : localUses(source);
			if (Option.isNone(uses)) return Option.none();
			pending.push(...uses.value);
		}
	}
	return Option.some(covered);
});

function definition(files: RevisionFiles, paths: ReadonlySet<string>): string {
	return JSON.stringify(
		[...paths].sort().map(path =>
			files.entries.get(path)
				?? [...files.entries].filter(([file]) => within(path, file)).sort(([a], [b]) => a.localeCompare(b))
		),
	);
}

const sameDefinition = Effect.fnUntraced(function*(
	identity: RunIdentity,
	head: string,
	issuer: TokenIssuer,
): Effect.fn.Return<boolean, DomainError> {
	const current = yield* issuer.revisionFiles(identity.repository, identity.repositoryId, head);
	const run = yield* issuer.revisionFiles(identity.repository, identity.repositoryId, identity.sha);
	const paths = yield* definitionPaths(current);
	return Option.isSome(paths) && definition(current, paths.value) === definition(run, paths.value);
});

export interface TokenAudit {
	audit(actor: Actor, action: AuditAction, target: string): Effect.Effect<void, DomainError>;
	execution(id: ExecutionId): Effect.Effect<DispatchedExecution | undefined, DomainError>;
}

function dispatchedByBeepboop(
	identity: RunIdentity,
	executionId: ExecutionId | undefined,
	issuer: TokenIssuer,
	log: TokenAudit,
): Effect.Effect<boolean, DomainError> {
	return Effect.gen(function*() {
		if (executionId === undefined || identity.event !== 'workflow_dispatch') return false;
		if (identity.actorId !== (yield* issuer.botIdentity).id) return false;
		const execution = yield* log.execution(executionId);
		const workflow = execution?.workflow;
		if (
			!execution || !workflow || execution.repositoryId !== identity.repositoryId
			|| !runningStates.includes(execution.state)
			|| (execution.runId !== undefined && execution.runId !== identity.runId)
			|| identity.workflowRef !== workflowRef(identity.repository, workflow.file, identity.ref)
			|| shortRefName(identity.ref) !== shortRefName(workflow.ref)
		) {
			return false;
		}
		const run = yield* issuer.workflowRun(identity.repository, identity.repositoryId, identity.runId);
		return (execution.runId === identity.runId || run.title === execution.runTitle)
			&& run.path === workflowPath(workflow.file);
	});
}

export function tokenPermissions(requested: Permissions | undefined): Effect.Effect<Permissions, DomainError> {
	return Effect.gen(function*() {
		const entries = Object.entries(requested ?? {});
		if (!entries.length) return yield* invalid('Token permissions required', ['permissions']);
		const refused = entries.find(([name]) => !isIssuablePermission(name));
		if (refused) return yield* invalid('Invalid token permission', ['permissions', refused[0]]);
		return Object.fromEntries(entries);
	});
}

export interface TokenRequest {
	readonly permissions?: Permissions | undefined;
	readonly purpose?: TokenPurpose | undefined;
	readonly includeBotIdentity: boolean;
	readonly executionId?: ExecutionId | undefined;
}

export function issueWorkflowToken(
	identity: RunIdentity,
	body: TokenRequest,
	ownerId: number,
	issuer: TokenIssuer,
	log: TokenAudit,
): Effect.Effect<{ token: string; bot?: BotIdentity }, DomainError> {
	return Effect.gen(function*() {
		if (identity.actorId !== ownerId && body.purpose !== publishActionsPurpose) {
			if (!(yield* dispatchedByBeepboop(identity, body.executionId, issuer, log))) {
				return yield* forbidden('Workflow run was not started by the owner or a Beepboop operation');
			}
		}
		let permissions: Permissions;
		if (body.purpose === publishActionsPurpose) {
			if (
				!publishEvents.has(identity.event) || identity.reusableWorkflowSha !== null
				|| identity.workflowSha !== identity.sha
				|| identity.workflowRef !== workflowRef(identity.repository, publishWorkflowFile, identity.ref)
			) {
				return yield* forbidden('Actions publication requires its own workflow on the default branch');
			}
			if (
				identity.actorId !== ownerId
				&& (identity.event !== 'push' || identity.actorId !== (yield* issuer.botIdentity).id)
			) {
				return yield* forbidden('Actions publication requires the owner or a Beepboop push');
			}
			const requested = body.permissions ?? {};
			if (Object.keys(requested).length !== 2 || requested.contents !== 'write' || requested.workflows !== 'write') {
				return yield* forbidden('Actions publication requires only contents:write and workflows:write');
			}
			const source = yield* issuer.defaultRevision(identity.repository, identity.repositoryId);
			if (
				source.ref !== identity.ref
				|| (source.sha !== identity.sha && !(yield* sameDefinition(identity, source.sha, issuer)))
			) {
				return yield* forbidden('Actions publication requires the workflow of the current default branch revision');
			}
			permissions = { contents: 'write', workflows: 'write' };
		} else {
			permissions = yield* tokenPermissions(body.permissions);
		}
		return yield* mintWorkflowToken(
			identity,
			{ name: identity.repository, id: identity.repositoryId },
			permissions,
			body.includeBotIdentity,
			issuer,
			log,
		);
	});
}

const tokenReadersPath = '.github/beepboop-token-readers.json';
const tokenReaders = Schema.fromJsonString(stringsSchema);

function isCrossRepositoryCaller(
	identity: RunIdentity,
	ownerId: number,
	issuer: CrossRepositoryTokenIssuer,
): Effect.Effect<boolean, DomainError> {
	return Effect.gen(function*() {
		if (identity.event === 'pull_request') {
			const run = yield* issuer.readWorkflowRun(identity.repository, identity.repositoryId, identity.runId);
			// GitHub's OIDC repository claim identifies the base repository even for a fork PR.
			return run.id === identity.runId && run.repository.id === identity.repositoryId
				&& run.event === identity.event && run.run_attempt === identity.runAttempt
				&& run.head_repository?.id === identity.repositoryId;
		}
		if (identity.event !== 'push' && !(identity.event === 'workflow_dispatch' && identity.actorId === ownerId)) {
			return false;
		}
		const revision = yield* issuer.defaultRevision(identity.repository, identity.repositoryId);
		return identity.ref === revision.ref;
	});
}

export function issueCrossRepositoryToken(
	identity: RunIdentity,
	repository: string,
	body: TokenRequest,
	ownerId: number,
	issuer: CrossRepositoryTokenIssuer,
	log: Pick<TokenAudit, 'audit'>,
): Effect.Effect<{ token: string; bot?: BotIdentity }, DomainError> {
	return Effect.gen(function*() {
		const target = repositoryNameParts(repository);
		const caller = repositoryNameParts(identity.repository);
		if (!target || !caller || target.owner.toLowerCase() !== caller.owner.toLowerCase()) {
			return yield* forbidden('Cross-repository tokens require a repository from the same owner');
		}
		const permissions = body.permissions ?? { contents: 'read' };
		if (body.purpose !== undefined || permissions.contents !== 'read' || Object.keys(permissions).length !== 1) {
			return yield* forbidden('Cross-repository tokens allow only contents:read without a purpose');
		}
		if (!(yield* isCrossRepositoryCaller(identity, ownerId, issuer))) {
			return yield* forbidden('Workflow run is not eligible for cross-repository tokens');
		}
		const policy = yield* issuer.defaultBranchFile(repository, tokenReadersPath);
		const readers = safeDecode(tokenReaders, policy?.source);
		if (
			!policy || !readers.success || !readers.data.every(validRepository)
			|| !readers.data.some(name => name.toLowerCase() === identity.repository.toLowerCase())
		) {
			return yield* forbidden(
				'Calling repository is not authorized by the target repository for cross-repository tokens',
			);
		}
		return yield* mintWorkflowToken(
			identity,
			{ name: repository, id: policy.repositoryId },
			{ contents: 'read' },
			body.includeBotIdentity,
			issuer,
			log,
		);
	});
}

function mintWorkflowToken(
	identity: RunIdentity,
	target: { name: string; id: number },
	permissions: Permissions,
	includeBotIdentity: boolean,
	issuer: InstallationTokenIssuer,
	log: Pick<TokenAudit, 'audit'>,
): Effect.Effect<{ token: string; bot?: BotIdentity }, DomainError> {
	return Effect.gen(function*() {
		const bot = includeBotIdentity ? yield* issuer.botIdentity : undefined;
		const token = yield* issuer.freshInstallationToken(target.name, target.id, permissions);
		const granted = Object.entries(permissions).map(([name, level]) => `${name}:${level}`).join(',');
		const scope = target.name === identity.repository ? target.name : `${identity.repository} -> ${target.name}`;
		yield* log.audit(runAttemptActor(identity), 'token.issued', `${scope} ${granted}`);
		return { token, ...(bot ? { bot } : {}) };
	});
}
