import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Effect } from 'effect';
import type { ActionFailure, Environment, Invalid } from '@/actions/protocol.ts';
import { attempt, fail, required } from '@/actions/protocol.ts';
import { decode } from '@/domain/parsing/schema-result.ts';
import { repositoryNamePattern } from '@/domain/repository-name.ts';
import type { GitHubPull } from '@/github/resources.ts';
import {
	createdSchema,
	gitCommitMessageSchema,
	gitRefSchema,
	pullSchema,
	repositoryNodeSchema,
} from '@/github/resources.ts';
import type { GitHubMethod } from '@/github/transport.ts';
import { githubRequest } from '@/github/transport.ts';
import type { OutputFailure } from '@/host/github-output.ts';
import { writeOutput } from '@/host/github-output.ts';
import { runMain } from '@/host/main.ts';
import { runWarning } from '@/host/workflow-commands.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { shaPattern } from '@/kernel/schema/ids.ts';
import type { Contract, Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray } from '@/kernel/schema/structs.ts';

export type PullRequestChange = 'created' | 'updated' | 'none';
export type PullRequestResult =
	| { readonly kind: 'no-local-changes' }
	| {
		readonly kind: 'pull-request';
		readonly change: PullRequestChange;
		readonly number: number;
		readonly url: string;
		readonly headSha: string;
	};

type Entry =
	| { path: string; mode: string; type: 'blob' | 'commit'; sha: string }
	| { path: string; mode: '100644'; type: 'blob'; sha: null };

const pullRequestBudget = 300_000;
const budgetExceeded = `The pull request action exceeded its ${
	pullRequestBudget / 60_000
}-minute budget; inspect the branch and rerun`;

function run(
	root: string,
	args: string[],
	index?: string,
	deadline = Date.now() + pullRequestBudget,
): Effect.Effect<Buffer, ActionFailure> {
	return Effect.gen(function*() {
		const remaining = deadline - Date.now();
		if (remaining <= 0) {
			return yield* fail(budgetExceeded);
		}
		const result = yield* Effect.fromResult(
			attempt(() =>
				spawnSync('git', args, {
					cwd: root,
					maxBuffer: 16 * 1024 * 1024,
					timeout: Math.min(30_000, remaining),
					...(index ? { env: { ...process.env, GIT_INDEX_FILE: index } } : {}),
				})
			),
		);
		if (result.status !== 0) {
			return yield* fail(`git ${args[0]} failed: ${result.error?.message ?? result.stderr?.toString().trim() ?? ''}`);
		}
		return result.stdout;
	});
}

export interface PullRequestGitHub {
	read<S extends Contract>(
		schema: S,
		method: GitHubMethod,
		path: string,
		body?: unknown,
	): Effect.Effect<Decoded<S>, Invalid>;
	find<S extends Contract>(schema: S, path: string): Effect.Effect<Decoded<S> | undefined, Invalid>;
	send(method: GitHubMethod, path: string, body: unknown): Effect.Effect<unknown, Invalid>;
}

export function pullRequestGitHub(
	token: string,
	transport: Fetcher,
	deadline = Date.now() + pullRequestBudget,
): PullRequestGitHub {
	const request = (method: GitHubMethod, path: string, body?: unknown): Effect.Effect<unknown, Invalid> =>
		Effect.suspend((): Effect.Effect<unknown, Invalid> =>
			deadline - Date.now() <= 0 ? fail(budgetExceeded) : githubRequest(transport, path, token, method, body)
		);
	function decoded<S extends Contract>(schema: S, value: unknown): Effect.Effect<Decoded<S>, Invalid> {
		return Effect.fromResult(decode(schema, value));
	}
	return {
		read: <S extends Contract>(schema: S, method: GitHubMethod, path: string, body?: unknown) =>
			request(method, path, body).pipe(
				Effect.flatMap((value): Effect.Effect<Decoded<S>, Invalid> =>
					value === null ? fail(`GitHub HTTP 404 on ${method} ${path.split('?')[0]}`) : decoded(schema, value)
				),
			),
		find: <S extends Contract>(schema: S, path: string) =>
			request('GET', path).pipe(
				Effect.flatMap((value): Effect.Effect<Decoded<S> | undefined, Invalid> =>
					value === null ? Effect.undefined : decoded(schema, value)
				),
			),
		send: request,
	};
}

function missingMetadata(pull: GitHubPull, key: 'labels' | 'assignees', value: string | undefined): string[] {
	const requested = new Set((value ?? '').split('\n').map(item => item.trim()).filter(Boolean));
	if (!requested.size) return [];
	const present = key === 'labels'
		? (pull.labels ?? []).map(label => label.name)
		: (pull.assignees ?? []).map(assignee => assignee.login);
	const normalized = new Set(present.map(item => item.toLowerCase()));
	return [...requested].filter(item => !normalized.has(item.toLowerCase()));
}

function staged(
	root: string,
	paths: string[],
	deadline: number,
): Effect.Effect<{ entries: Entry[]; tree: string }, ActionFailure> {
	return Effect.acquireUseRelease(
		Effect.fromResult(attempt(() => mkdtempSync(join(tmpdir(), 'beepboop-index-')))),
		directory => Effect.gen(function*() {
			const index = join(directory, 'index');
			const git = (args: string[]) => run(root, args, index, deadline);
			const selected = paths.length ? paths : ['.'];
			yield* git(['read-tree', 'HEAD']);
			yield* git(['add', '--all', '--', ...selected]);
			const raw = (yield* git(
				['diff', '--cached', '--raw', '--abbrev=40', '--no-renames', '-z', 'HEAD', '--', ...selected],
			)).toString().split('\0');
			const entries: Entry[] = [];
			for (let at = 0; at + 1 < raw.length; at += 2) {
				const [, mode, , sha, status] = raw[at]?.split(' ') ?? [];
				const path = raw[at + 1];
				if (!mode || !sha || !status || !path) return yield* fail('Cannot read the selected changes');
				if (status === 'D') entries.push({ path, mode: '100644', type: 'blob', sha: null });
				else entries.push({ path, mode, type: mode === '160000' ? 'commit' : 'blob', sha });
			}
			if (entries.length > 500) return yield* fail('Pull request changes exceed the 500-file limit');
			let total = 0;
			for (const entry of entries) {
				if (entry.type !== 'blob' || entry.sha === null) continue;
				const size = Number(
					yield* run(root, ['cat-file', '-s', entry.sha], undefined, deadline).pipe(
						Effect.map(value => value.toString().trim()),
					),
				);
				if (!Number.isFinite(size) || size > 10 * 1024 * 1024) {
					return yield* fail(`File ${entry.path} exceeds the 10 MiB limit`);
				}
				total += size;
				if (total > 50 * 1024 * 1024) return yield* fail('Pull request changes exceed the 50 MiB total limit');
			}
			return { entries, tree: (yield* git(['write-tree'])).toString().trim() };
		}),
		directory => Effect.sync(() => rmSync(directory, { recursive: true, force: true })),
	);
}

export function pullRequest(environment: Environment): Effect.Effect<PullRequestResult, Invalid> {
	return Effect.gen(function*() {
		const deadline = Date.now() + pullRequestBudget;
		const need = (name: string) => Effect.fromResult(required(environment, name));
		const root = yield* need('GITHUB_WORKSPACE');
		const git = (...args: string[]) =>
			run(root, args, undefined, deadline).pipe(Effect.map(value => value.toString().trim()));
		const repository = yield* need('GITHUB_REPOSITORY');
		if (!repositoryNamePattern.test(repository)) return yield* fail('Invalid GITHUB_REPOSITORY');
		const branch = yield* need('PR_BRANCH');
		const title = yield* need('PR_TITLE');
		const body = environment.PR_BODY ?? '';
		const requestedMessage = environment.PR_COMMIT_MESSAGE || title;
		const checkedOut = yield* git('rev-parse', '--abbrev-ref', 'HEAD');
		const base = environment.PR_BASE
			|| (checkedOut !== 'HEAD'
				? checkedOut
				: environment.GITHUB_REF?.startsWith('refs/heads/')
				? environment.GITHUB_REF_NAME
				: undefined);
		if (!base) return yield* fail('The checkout is on no branch. Set the base input.');
		if (base === branch) return yield* fail(`The pull request branch ${branch} is its own base`);
		yield* git('check-ref-format', '--branch', branch);
		const parent = yield* git('rev-parse', 'HEAD');
		if (!shaPattern.test(parent)) return yield* fail('Cannot read the checked-out commit');
		if (environment.GITHUB_REF?.startsWith('refs/pull/') && parent === environment.GITHUB_SHA) {
			return yield* fail(
				'The checkout is the merge commit of a pull request, so the new pull request would hold that whole pull request. Check out its branch with the head_ref of the github context as the checkout ref.',
			);
		}
		const paths = (environment.PR_ADD_PATHS ?? '').split('\n').map(path => path.trim()).filter(Boolean);
		const { entries, tree: desiredTree } = yield* staged(root, paths, deadline);
		if (!entries.length) {
			console.log('The checkout has no changes. Beepboop opens no pull request.');
			return { kind: 'no-local-changes' };
		}

		const github = pullRequestGitHub(yield* need('PR_TOKEN'), fetch, deadline);
		const repo = `/repos/${repository}`;
		const ref = `heads/${branch.split('/').map(encodeURIComponent).join('/')}`;
		const marker = `Beepboop-Pull-Request: ${repository} ${branch} ${base}`;
		const message = `${requestedMessage.trimEnd()}\n\n${marker}`;
		const owner = repository.split('/')[0] ?? '';
		const pullPath = `${repo}/pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}`;
		const inspectPulls = () => Effect.gen(function*() {
			const pulls = yield* github.read(mutableArray(pullSchema), 'GET', pullPath);
			if (pulls.some(pull => pull.base.ref !== base)) {
				return yield* fail(`Branch ${branch} already has a pull request against another base`);
			}
			return pulls[0];
		});
		const repositoryNodeId = (yield* github.read(repositoryNodeSchema, 'GET', repo)).node_id;
		yield* github.read(
			gitRefSchema,
			'GET',
			`${repo}/git/ref/heads/${base.split('/').map(encodeURIComponent).join('/')}`,
		);
		yield* inspectPulls();
		const current = (yield* github.find(gitRefSchema, `${repo}/git/ref/${ref}`))?.object.sha;
		let head: string | undefined;
		const matches = (commit: Decoded<typeof gitCommitMessageSchema>) =>
			commit.tree.sha === desiredTree && commit.parents.length === 1 && commit.parents[0]?.sha === parent
			&& commit.message === message;
		if (current) {
			const commit = yield* github.read(gitCommitMessageSchema, 'GET', `${repo}/git/commits/${current}`);
			const previousMessage = commit.message;
			if (!previousMessage.split('\n').includes(marker) && environment.PR_ALLOW_EXISTING_BRANCH !== 'true') {
				return yield* fail(
					`Branch ${branch} is not owned by this action; set allow-existing-branch to true only to adopt it exclusively`,
				);
			}
			if (matches(commit)) head = current;
		}
		let pushed = false;
		if (head === undefined) {
			const tree: Entry[] = [];
			for (const entry of entries) {
				if (entry.sha === null || entry.type === 'commit') {
					tree.push(entry);
					continue;
				}
				const content = (yield* run(root, ['cat-file', 'blob', entry.sha], undefined, deadline)).toString('base64');
				const blob = yield* github.read(createdSchema, 'POST', `${repo}/git/blobs`, { content, encoding: 'base64' });
				tree.push({ ...entry, sha: blob.sha });
			}
			const baseTree = (yield* github.read(gitCommitMessageSchema, 'GET', `${repo}/git/commits/${parent}`)).tree.sha;
			const next = (yield* github.read(createdSchema, 'POST', `${repo}/git/trees`, { base_tree: baseTree, tree })).sha;
			if (next !== desiredTree) return yield* fail('GitHub tree differs from the selected local changes');
			const createdHead = (yield* github.read(createdSchema, 'POST', `${repo}/git/commits`, {
				message,
				tree: next,
				parents: [parent],
			})).sha;
			head = createdHead;
			const changed = yield* Effect.result(github.send('POST', '/graphql', {
				query: 'mutation($input:UpdateRefsInput!){updateRefs(input:$input){clientMutationId}}',
				variables: {
					input: {
						repositoryId: repositoryNodeId,
						refUpdates: [{
							name: `refs/heads/${branch}`,
							beforeOid: current ?? '0'.repeat(40),
							afterOid: createdHead,
							force: true,
						}],
					},
				},
			}));
			const observedRef = yield* github.find(gitRefSchema, `${repo}/git/ref/${ref}`);
			if (!observedRef) {
				return yield* fail(
					`Branch ${branch} was not created: ${
						changed._tag === 'Failure' ? changed.failure.message : JSON.stringify(changed.success)
					}`,
				);
			}
			const observed = observedRef.object.sha;
			if (observed !== head) {
				const commit = yield* github.read(gitCommitMessageSchema, 'GET', `${repo}/git/commits/${observed}`);
				if (!matches(commit)) {
					const detail = changed._tag === 'Failure' ? changed.failure.message : JSON.stringify(changed.success);
					return yield* fail(`Branch ${branch} changed concurrently or its update was rejected: ${detail}`);
				}
				head = observed;
			}
			pushed = observed !== current;
		}
		let found = yield* inspectPulls();
		let created = false;
		if (found === undefined) {
			const result = yield* Effect.result(
				github.read(pullSchema, 'POST', `${repo}/pulls`, { title, head: branch, base, body }),
			);
			if (result._tag === 'Success') {
				found = result.success;
				created = true;
			} else {
				found = yield* inspectPulls();
				if (found === undefined) return yield* result.failure;
			}
		}
		const { number } = found;
		const stale = found.title !== title || (found.body ?? '') !== body;
		if (stale) yield* github.send('PATCH', `${repo}/pulls/${number}`, { title, body });
		const labels = missingMetadata(found, 'labels', environment.PR_LABELS);
		const assignees = missingMetadata(found, 'assignees', environment.PR_ASSIGNEES);
		if (labels.length) yield* github.send('POST', `${repo}/issues/${number}/labels`, { labels });
		if (assignees.length) yield* github.send('POST', `${repo}/issues/${number}/assignees`, { assignees });
		const readPull = github.read(pullSchema, 'GET', `${repo}/pulls/${number}`);
		const readHead = github.read(gitRefSchema, 'GET', `${repo}/git/ref/${ref}`).pipe(
			Effect.map(value => value.object.sha),
		);
		let final = yield* readPull;
		// GitHub can serve the previous PR head after the branch ref has updated.
		if (pushed) {
			for (const delay of [250, 750]) {
				if (
					final.head.sha === head || final.state !== 'open' || final.base.ref !== base
					|| (yield* readHead) !== head
				) break;
				yield* Effect.sleep(delay);
				final = yield* readPull;
			}
		}
		if (
			final.state !== 'open' || final.title !== title || (final.body ?? '') !== body || final.head.sha !== head
			|| final.base.ref !== base
			|| (yield* readHead) !== head
		) return yield* fail('Pull request changed concurrently before outputs; inspect it and rerun');
		const missingLabels = missingMetadata(final, 'labels', environment.PR_LABELS);
		if (missingLabels.length) {
			return yield* fail(`Pull request #${number} is missing labels: ${missingLabels.join(', ')}`);
		}
		const missingAssignees = missingMetadata(final, 'assignees', environment.PR_ASSIGNEES);
		if (missingAssignees.length) {
			return yield* fail(`Pull request #${number} is missing assignees: ${missingAssignees.join(', ')}`);
		}
		return {
			kind: 'pull-request',
			change: created ? 'created' : pushed || stale || labels.length || assignees.length ? 'updated' : 'none',
			number,
			url: final.html_url,
			headSha: head,
		};
	});
}

export function writeResult(result: PullRequestResult): Effect.Effect<void, OutputFailure> {
	return Effect.gen(function*() {
		const change = result.kind === 'pull-request' ? result.change : 'none';
		yield* writeOutput('pull-request-change', change);
		yield* writeOutput('pull-request-operation', change);
		yield* runWarning(
			'The pull-request-operation output of actions/pull-request is deprecated; read pull-request-change',
		);
		yield* writeOutput('pull-request-number', result.kind === 'pull-request' ? String(result.number) : '');
		yield* writeOutput('pull-request-url', result.kind === 'pull-request' ? result.url : '');
		yield* writeOutput('pull-request-head-sha', result.kind === 'pull-request' ? result.headSha : '');
		if (result.kind === 'pull-request') console.log(`Pull request ${result.change}: ${result.url}`);
	});
}

if (import.meta.main) {
	await runMain(pullRequest(process.env).pipe(Effect.flatMap(writeResult)));
}
