import { Effect, Schema } from 'effect';
import type { PullRequestBranchPolicy, PullRequestDraft } from '@/automation/preparation-pull-requests.ts';
import { enableAutoMerge, pullRequest, refreshPullRequest } from '@/automation/preparation-pull-requests.ts';
import { previousRender } from '@/automation/previous-pull-request-render.ts';
import { configurationPath } from '@/domain/configuration/path.ts';
import type { Edit, Snapshot } from '@/domain/inventory.ts';
import { decode, textSchema } from '@/domain/parsing/schema-result.ts';
import { fromJson } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { isSetupBranch, setupBranches } from '@/domain/setup-branches.ts';
import type { AutoMergeMethod } from '@/domain/setup-terms.ts';
import { autoMergeMethods } from '@/domain/setup-terms.ts';
import type { RepositoryGateway } from '@/github/repository-gateway.ts';
import { comparisonSchema, gitRefSchema, pullSchema, repositorySchema } from '@/github/resources.ts';
import { structurallyEqual } from '@/kernel/collections/structural-equality.ts';
import { ioConcurrency } from '@/kernel/http/retry.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import { placeBlock, setupBlock, withStatus } from '@/setup/blocks.ts';
import { editOnlyMigratesBeginOperationFromPromoteToRelease } from '@/setup/workflows/begin-operation-promote-to-release-migration.ts';

export interface SetupProposalRewrite {
	readonly previouslyGeneratedSetupEdits: Edit[];
	readonly existingPull?: number | undefined;
	readonly takeOver?: boolean;
}

function setupProposalBranchPolicy(
	gateway: RepositoryGateway,
	snapshot: Snapshot,
	branch: string,
	rewrite: SetupProposalRewrite | undefined,
): PullRequestBranchPolicy {
	const { name, id } = snapshot.repository;
	return {
		editsAlreadyOnBranch: rewrite?.previouslyGeneratedSetupEdits ?? [],
		checkExistingBranchBeforeCommit: (branchHead, token) =>
			Effect.gen(function*() {
				if (!rewrite || rewrite.takeOver === true) return;
				const changed = (yield* gateway.read(
					comparisonSchema,
					`/repos/${name}/compare/${snapshot.sha}...${branchHead}`,
					token,
				)).files;
				if (
					changed.length >= 300
					|| changed.some(file => !rewrite.previouslyGeneratedSetupEdits.some(edit => edit.path === file.filename))
				) {
					return yield* precondition('Setup branch contains unrelated changes; review it before refreshing');
				}
				for (const edit of rewrite.previouslyGeneratedSetupEdits) {
					if ((yield* gateway.file(name, edit.path, branchHead, token)) !== edit.after) {
						return yield* precondition(`Setup branch was edited: ${edit.path}`);
					}
				}
			}),
		commitParent: 'snapshot',
		forcePush: true,
		checkBeforeBranchUpdate: (branchHead, token) =>
			Effect.gen(function*() {
				if (rewrite?.existingPull === undefined) return;
				const pull = yield* gateway.read(pullSchema, `/repos/${name}/pulls/${rewrite.existingPull}`, token);
				if (
					pull.state !== 'open' || pull.head.sha !== branchHead || pull.head.ref !== branch
					|| pull.head.repo.id !== id
				) return yield* precondition('Setup pull request changed during refresh');
			}),
		pullRequestBody: (body, existing, token) =>
			Effect.gen(function*() {
				if (!existing) return `${setupBlock(body)}\n`;
				const previousBody = typeof existing.body === 'string' ? existing.body : '';
				return placeBlock(
					previousBody,
					setupBlock(body),
					yield* previousRender(gateway, name, existing.number, previousBody, token),
				);
			}),
		reusesOnlyOpenPullRequests: true,
	};
}

export function setupProposalPullRequest<R = never>(
	gateway: RepositoryGateway,
	draft: Omit<PullRequestDraft<R>, 'branchPolicy'> & SetupProposalRewrite,
): Effect.Effect<{ url: string; head: string }, DomainError, R> {
	const { previouslyGeneratedSetupEdits, existingPull, takeOver, ...pull } = draft;
	return pullRequest(gateway, {
		...pull,
		branchPolicy: setupProposalBranchPolicy(gateway, draft.snapshot, draft.branch, {
			previouslyGeneratedSetupEdits,
			existingPull,
			...(takeOver === undefined ? {} : { takeOver }),
		}),
	});
}

/** Refresh the setup documentation without creating an empty commit or overwriting branch edits. */
export function refreshSetupProposalPullRequest(
	gateway: RepositoryGateway,
	snapshot: Snapshot,
	branch: string,
	title: string,
	body: string,
	expectedHead: string,
): Effect.Effect<{ url: string; head: string }, DomainError> {
	return refreshPullRequest(
		gateway,
		snapshot,
		branch,
		title,
		body,
		expectedHead,
		setupProposalBranchPolicy(gateway, snapshot, branch, undefined),
	);
}

function generatedComparison(gateway: RepositoryGateway, name: string, head: string, token: string) {
	return Effect.gen(function*() {
		const base = (yield* gateway.read(repositorySchema, `/repos/${name}`, token)).default_branch;
		const comparison = yield* gateway.read(
			comparisonSchema,
			`/repos/${name}/compare/${encodeURIComponent(base)}...${head}`,
			token,
		);
		const commits = comparison.commits;
		if (!commits.length || commits.length !== comparison.ahead_by || commits.at(-1)?.sha !== head) {
			return undefined;
		}
		const bot = yield* gateway.botIdentity;
		const generated = commits.every(commit => commit.author?.id === bot.id && commit.commit.verification.verified);
		return generated ? comparison : undefined;
	});
}
export function generatedFiles(
	gateway: RepositoryGateway,
	name: string,
	id: number,
	head: string,
): Effect.Effect<Edit[] | undefined, DomainError> {
	return Effect.gen(function*() {
		const token = yield* gateway.token(name, id, { contents: 'read' });
		const comparison = yield* generatedComparison(gateway, name, head, token);
		if (!comparison) return undefined;
		const files = comparison.files;
		if (files.length >= 300) return undefined;
		const mergeBase = comparison.merge_base_commit.sha;
		const paths = yield* Effect.fromResult(decode(mutableArray(textSchema), files.map(file => file.filename)));
		return yield* Effect.forEach(paths, path => {
			return Effect.all({
				path: Effect.succeed(path),
				before: gateway.file(name, path, mergeBase, token).pipe(Effect.map(content => content ?? '')),
				after: gateway.file(name, path, head, token).pipe(Effect.map(content => content ?? '')),
			});
		}, { concurrency: ioConcurrency });
	});
}
export function setupHead(
	gateway: RepositoryGateway,
	name: string,
	id: number,
	branch: string,
): Effect.Effect<string | null, DomainError> {
	return Effect.gen(function*() {
		const token = yield* gateway.token(name, id);
		const ref = yield* gateway.read(
			Schema.NullOr(gitRefSchema),
			`/repos/${name}/git/ref/heads/${branch}`,
			token,
		);
		return ref ? ref.object.sha : null;
	});
}
/** Inspect the existing setup proposal; automatic maintenance never opens a replacement PR. */
export function openSetupPull(gateway: RepositoryGateway, name: string, id: number): Effect.Effect<
	{ number: number; head: string; branch: string; url: string; body: string } | undefined,
	DomainError
> {
	return Effect.gen(function*() {
		const token = yield* gateway.token(name, id, { contents: 'read', pull_requests: 'read' });
		const rows: Decoded<typeof pullSchema>[] = [];
		for (const branch of setupBranches) {
			rows.push(
				...yield* gateway.read(
					mutableArray(pullSchema),
					`/repos/${name}/pulls?state=open&head=${encodeURIComponent(`${name.split('/')[0]}:${branch}`)}`,
					token,
				),
			);
		}
		if (rows.length > 1) return yield* precondition('Multiple open setup pull requests');
		const pull = rows[0];
		if (!pull) return;
		if (pull.head.repo.id !== id || !isSetupBranch(pull.head.ref)) {
			return yield* precondition('Setup pull request repository mismatch');
		}
		return {
			number: pull.number,
			head: pull.head.sha,
			branch: pull.head.ref,
			url: pull.html_url,
			body: typeof pull.body === 'string' ? pull.body : '',
		};
	});
}
function setupPullNumber(name: string, url: string): number | undefined {
	const prefix = `https://github.com/${name}/pull/`;
	const number = url.startsWith(prefix) ? url.slice(prefix.length) : '';
	return /^[1-9][0-9]*$/.test(number) ? Number(number) : undefined;
}
export function setupMerge(
	gateway: RepositoryGateway,
	name: string,
	id: number,
	url: string,
): Effect.Effect<{ sha: string; body: string } | undefined, DomainError> {
	return Effect.gen(function*() {
		const number = setupPullNumber(name, url);
		if (number === undefined) return undefined;
		const token = yield* gateway.token(name, id, { contents: 'read', pull_requests: 'read' });
		const pull = yield* gateway.read(pullSchema, `/repos/${name}/pulls/${number}`, token);
		if (pull.merged !== true || pull.head.repo.id !== id || !isSetupBranch(pull.head.ref)) {
			return undefined;
		}
		const sha = yield* gateway.mergeCommit(name, number, token);
		return sha === undefined ? undefined : { sha, body: typeof pull.body === 'string' ? pull.body : '' };
	});
}
export const setupAutoMerge = {
	workflows: 'This setup PR edits workflows, so it waits for your review. Beepboop left auto-merge off.',
	revoked:
		'Beepboop turned off auto-merge. The updated proposal changes more than the file format, so it waits for your review.',
	settings:
		'This setup PR changes settings beyond the file format, so it waits for your review. Beepboop left auto-merge off.',
	disallowed: "Auto-merge is off in this repository's settings. Merge this setup PR yourself.",
	enabled: (method: AutoMergeMethod) =>
		`Beepboop turned on ${method} auto-merge. GitHub merges this setup PR once its required checks pass.`,
};
export function proposalScope(
	edits: Edit[],
	format: unknown,
): Effect.Effect<'format' | 'workflows' | 'settings', DomainError> {
	return Effect.gen(function*() {
		const workflowEdits = edits.filter(edit => edit.path !== configurationPath);
		if (!workflowEdits.every(editOnlyMigratesBeginOperationFromPromoteToRelease)) return 'workflows';
		const configurationEdit = edits.find(edit => edit.path === configurationPath);
		if (configurationEdit === undefined && workflowEdits.length) return 'format';
		const rewritten = yield* fromJson(configurationEdit?.after ?? 'null');
		return structurallyEqual(rewritten, format) ? 'format' : 'settings';
	});
}
const disableSchema = mutableStruct({
	data: Schema.NullOr(mutableStruct({
		disablePullRequestAutoMerge: Schema.NullOr(mutableStruct({
			pullRequest: mutableStruct({ autoMergeRequest: Schema.NullOr(mutableStruct({ mergeMethod: Schema.String })) }),
		})),
	})),
	errors: Schema.optional(mutableArray(mutableStruct({ message: Schema.String }))),
});
export function revokeAutoMerge(
	gateway: RepositoryGateway,
	name: string,
	id: number,
	number: number,
): Effect.Effect<void, DomainError> {
	return Effect.gen(function*() {
		const token = yield* gateway.token(name, id, { contents: 'write', pull_requests: 'write' });
		const pull = yield* gateway.read(pullSchema, `/repos/${name}/pulls/${number}`, token);
		const bot = yield* gateway.botIdentity;
		if (pull.auto_merge?.enabled_by?.login !== bot.login) return;
		const response = yield* gateway.read(disableSchema, '/graphql', token, 'POST', {
			query:
				'mutation($id:ID!){disablePullRequestAutoMerge(input:{pullRequestId:$id}){pullRequest{autoMergeRequest{mergeMethod}}}}',
			variables: { id: pull.node_id },
		});
		if (
			!response.data?.disablePullRequestAutoMerge
			|| response.data.disablePullRequestAutoMerge.pullRequest.autoMergeRequest
		) {
			return yield* precondition(
				`Auto-merge stays on for ${name}#${number}: ${
					response.errors?.map(error => error.message).join('; ') || 'GitHub kept the auto-merge request'
				}`,
			);
		}
		yield* gateway.call(`/repos/${name}/issues/${number}/comments`, token, 'POST', { body: setupAutoMerge.revoked })
			.pipe(
				Effect.ignore,
			);
	});
}
export function autoMergeSetup(
	gateway: RepositoryGateway,
	name: string,
	id: number,
	url: string,
	edits: Edit[],
	format: unknown,
): Effect.Effect<void, DomainError> {
	return Effect.gen(function*() {
		const number = setupPullNumber(name, url);
		if (number === undefined) return yield* precondition('Invalid setup PR identity');
		const token = yield* gateway.token(name, id, { contents: 'write', pull_requests: 'write' });
		const comment = (body: string) =>
			gateway.call(`/repos/${name}/issues/${number}/comments`, token, 'POST', { body }).pipe(Effect.ignore);
		const scope = yield* proposalScope(edits, format);
		if (scope !== 'format') return yield* comment(setupAutoMerge[scope]);
		const settings = yield* gateway.read(repositorySchema, `/repos/${name}`, token);
		const allowed = {
			squash: settings.allow_squash_merge,
			merge: settings.allow_merge_commit,
			rebase: settings.allow_rebase_merge,
		};
		const method = autoMergeMethods.find(entry => allowed[entry] === true);
		if (settings.allow_auto_merge !== true || !method) return yield* comment(setupAutoMerge.disallowed);
		const result = yield* enableAutoMerge(gateway, name, id, url, method, 'setup PR');
		if (result.state === 'enabled') yield* comment(setupAutoMerge.enabled(method));
	});
}
/** Update only the bot's status section, including when a human changed the proposal branch. */
export function setupStatus(
	gateway: RepositoryGateway,
	name: string,
	id: number,
	number: number,
	status: string,
	proposal?: { title: string; body: string },
): Effect.Effect<void, DomainError> {
	return Effect.gen(function*() {
		const token = yield* gateway.token(name, id, { pull_requests: 'write' });
		const pull = yield* gateway.read(pullSchema, `/repos/${name}/pulls/${number}`, token);
		if (pull.state !== 'open' || !isSetupBranch(pull.head.ref) || pull.head.repo.id !== id) return;
		const current = typeof pull.body === 'string' ? pull.body : '';
		const body = proposal === undefined
			? withStatus(current, status)
			: placeBlock(
				current,
				setupBlock(proposal.body, status),
				yield* previousRender(gateway, name, number, current, token),
			);
		const title = proposal && proposal.title !== pull.title ? { title: proposal.title } : {};
		if (body !== current || 'title' in title) {
			yield* gateway.call(`/repos/${name}/pulls/${number}`, token, 'PATCH', { body, ...title });
		}
	});
}
