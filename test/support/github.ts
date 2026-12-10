import { object } from '@/discovery/domain/managers/manifest-editing.ts';

export const ownerId = 6353477;
export const ownerLogin = 'octo';
export const appId = '1000';
export const appSlug = 'beepboop-test';
export const botId = 41898282;
export const botLogin = `${appSlug}[bot]`;
export const installationId = 77;

export interface Commit {
	sha: string;
	tree: string;
	parents: string[];
	message: string;
	verified: boolean;
	authorId: number | null;
}
export interface Pull {
	number: number;
	head: { ref: string; sha: string };
	base: string;
	state: 'open' | 'closed';
	merged: boolean;
	mergeSha?: string;
	title: string;
	body: string;
	labels: string[];
	assignees: string[];
	reviewers: string[];
	author?: string;
	edits?: { editor: string; body: string }[];
	autoMerge?: string;
	comments?: string[];
}
export interface Run {
	id: number;
	createdAt?: string;
	path: string;
	event: string;
	headSha: string;
	headBranch: string | null;
	headRepositoryId?: number | null;
	status: string;
	conclusion: string | null;
	attempt: number;
	title: string;
	inputs: Record<string, string>;
	jobs?: {
		name: string;
		status: string;
		conclusion: string | null;
		runner_id?: number | null;
		steps?: unknown[];
	}[];
}
export interface CheckRun {
	name: string;
	status: 'queued' | 'in_progress' | 'waiting' | 'completed';
	conclusion: string | null;
	runId?: number;
}
export interface Release {
	id: number;
	tag: string;
	target: string;
	draft: boolean;
	prerelease: boolean;
	authorId: number;
	body: string;
	assets?: string[];
}
export interface TreeEntry {
	mode: string;
	type: 'blob' | 'commit';
	sha: string;
}
export interface Repository {
	id: number;
	name: string;
	owner?: { id: number; login: string };
	defaultBranch: string;
	private: boolean;
	trees: Map<string, Map<string, TreeEntry>>;
	blobs: Map<string, Buffer>;
	commits: Map<string, Commit>;
	refs: Map<string, string>;
	pulls: Pull[];
	runs: Run[];
	checks: Map<string, CheckRun[]>;
	labels: Set<string>;
	releases: Release[];
	signatures: boolean;
	protectedBranches: Set<string>;
	allowAutoMerge: boolean;
	mergeMethods: Record<'squash' | 'merge' | 'rebase', boolean>;
	tagObjects: Map<string, { name: string; commit: string; verified: boolean; targetType?: string; raw?: string }>;
}

export function filesAt(repository: Repository, sha: string): Record<string, string> {
	const commit = repository.commits.get(sha);
	const tree = commit ? repository.trees.get(commit.tree) : undefined;
	if (!tree) throw new Error('Missing tree');
	return Object.fromEntries(
		[...tree].flatMap(([path, entry]) =>
			entry.type === 'blob' ? [[path, repository.blobs.get(entry.sha)?.toString() ?? '']] : []
		),
	);
}

function gitObject(type: string, bytes: Buffer): string {
	return new Bun.CryptoHasher('sha1').update(Buffer.from(`${type} ${bytes.length}\0`)).update(bytes).digest('hex');
}

function hash(value: unknown): string {
	return new Bun.CryptoHasher('sha1').update(JSON.stringify(value)).digest('hex');
}

class HttpError extends Error {
	constructor(
		readonly status: number,
		message: string,
	) {
		super(message);
	}
}

function json(value: unknown, status = 200): Response {
	return Response.json(value, { status });
}

function stringField(value: Record<string, unknown>, name: string): string {
	const field = value[name];
	if (typeof field !== 'string') throw new HttpError(422, `${name} must be a string`);
	return field;
}

type Route = (match: RegExpExecArray, url: URL, body: Record<string, unknown>, token: string) => Response;

interface Grant {
	readonly permissions: Record<string, unknown>;
	readonly repositories: 'all' | ReadonlySet<number>;
	readonly expiresAt: number;
}

export class FakeGitHub {
	readonly repositories = new Map<string, Repository>();
	verifiesTags = true;
	readonly unhandled: string[] = [];
	readonly dispatches: { repository: string; file: string; ref: string; inputs: Record<string, string> }[] = [];
	readonly tokenPermissions: unknown[] = [];
	private readonly grants = new Map<string, Grant>();
	private nextId = 1000;
	private readonly routes: [string, RegExp, Route][] = [];
	private suspendedAt: string | null = null;
	private readonly uninstalled = new Set<string>();

	constructor() {
		const repo = '/repos/([^/]+/[^/]+)';
		this.route('GET', /^\/app$/, () => json({ slug: appSlug, id: Number(appId) }));
		this.route(
			'GET',
			/^\/app\/installations$/,
			() => json([{ id: installationId, account: { id: ownerId, login: ownerLogin }, suspended_at: this.suspendedAt }]),
		);
		this.route(
			'POST',
			/^\/app\/installations\/(\d+)\/access_tokens$/,
			(_, __, body) => {
				if (this.suspendedAt) throw new HttpError(403, 'This installation has been suspended');
				const ids = Array.isArray(body.repository_ids) ? body.repository_ids : [];
				const names = Array.isArray(body.repositories) ? body.repositories : [];
				const named = [...this.repositories.values()].filter(repository =>
					ids.includes(repository.id) || names.includes(repository.name.split('/')[1])
				);
				if (named.some(repository => this.uninstalled.has(repository.name))) {
					throw new HttpError(422, 'There is at least one repository that does not exist or is not accessible');
				}
				this.tokenPermissions.push(body.permissions);
				const token = `ghs_${this.id()}`;
				const expiresAt = Date.now() + 3600_000;
				this.grants.set(token, {
					permissions: object(body.permissions),
					repositories: ids.length || names.length ? new Set(named.map(repository => repository.id)) : 'all',
					expiresAt,
				});
				return json({ token, expires_at: new Date(expiresAt).toISOString() }, 201);
			},
		);
		this.route('GET', /^\/users\/([^/]+)$/, match => {
			if (decodeURIComponent(match[1] ?? '') !== botLogin) throw new HttpError(404, 'Not Found');
			return json({ login: botLogin, id: botId, type: 'Bot' });
		});
		this.route('GET', new RegExp(`^${repo}/installation$`), match => {
			const repository = this.repository(match[1]);
			if (this.uninstalled.has(repository.name)) throw new HttpError(404, 'Not Found');
			return json({
				id: installationId,
				account: repository.owner ?? { id: ownerId, login: ownerLogin },
				suspended_at: this.suspendedAt,
			});
		});
		this.route('GET', new RegExp(`^${repo}$`), match => {
			const repository = this.repository(match[1]);
			return json({
				id: repository.id,
				node_id: `R_${repository.id}`,
				full_name: repository.name,
				owner: repository.owner ?? { id: ownerId, login: ownerLogin },
				default_branch: repository.defaultBranch,
				private: repository.private,
				allow_auto_merge: repository.allowAutoMerge,
				allow_squash_merge: repository.mergeMethods.squash,
				allow_merge_commit: repository.mergeMethods.merge,
				allow_rebase_merge: repository.mergeMethods.rebase,
			});
		});
		this.route('GET', new RegExp(`^${repo}/commits/([^/]+)$`), match => {
			const repository = this.repository(match[1]);
			const commit = this.resolve(repository, decodeURIComponent(match[2] ?? ''));
			return json({
				sha: commit.sha,
				commit: { message: commit.message, verification: { verified: commit.verified } },
				author: commit.authorId === null ? null : { id: commit.authorId },
			});
		});
		this.route('GET', new RegExp(`^${repo}/git/trees/([0-9a-f]{40})$`), (match, url) => {
			const repository = this.repository(match[1]);
			const ref = match[2] ?? '';
			const sha = repository.trees.has(ref) ? ref : this.resolve(repository, ref).tree;
			const files = repository.trees.get(sha) ?? new Map<string, TreeEntry>();
			const entries: { path: string; mode: string; type: string; sha: string; size?: number }[] = [];
			const directories = new Set<string>();
			for (const [path, entry] of files) {
				const slash = path.indexOf('/');
				if (slash < 0 || url.searchParams.has('recursive')) {
					entries.push({
						path,
						...entry,
						...(entry.type === 'blob' ? { size: Buffer.byteLength(repository.blobs.get(entry.sha) ?? '') } : {}),
					});
				}
				const parents = path.split('/').slice(0, -1);
				const depth = url.searchParams.has('recursive') ? parents.length : Math.min(parents.length, 1);
				for (let index = 1; index <= depth; index++) directories.add(parents.slice(0, index).join('/'));
			}
			for (const path of directories) {
				const prefix = `${path}/`;
				const subtree = new Map(
					[...files].filter(([file]) => file.startsWith(prefix)).map((
						[file, entry],
					) => [file.slice(prefix.length), entry]),
				);
				entries.push({ path, mode: '040000', type: 'tree', sha: this.typedTree(repository, subtree) });
			}
			return json({
				sha,
				truncated: false,
				tree: entries.sort((a, b) => a.path.localeCompare(b.path)),
			});
		});
		this.route('GET', new RegExp(`^${repo}/contents/(.+)$`), (match, url) => {
			const repository = this.repository(match[1]);
			const commit = this.resolve(repository, url.searchParams.get('ref') ?? repository.defaultBranch);
			const entry = repository.trees.get(commit.tree)?.get(decodeURIComponent(match[2] ?? ''));
			const content = entry?.type === 'blob' ? repository.blobs.get(entry.sha) : undefined;
			if (content === undefined) throw new HttpError(404, 'Not Found');
			return json({
				sha: entry?.sha,
				type: 'file',
				encoding: 'base64',
				content: Buffer.from(content).toString('base64'),
				size: content.length,
			});
		});
		this.route('GET', new RegExp(`^${repo}/git/matching-refs/tags(?:/(.*))?$`), match => {
			const repository = this.repository(match[1]);
			const prefix = `tags/${decodeURIComponent(match[2] ?? '')}`;
			return json(
				[...repository.refs.keys()].filter(ref => ref.startsWith(prefix)).map(ref => ({ ref: `refs/${ref}` })),
			);
		});
		this.route('GET', new RegExp(`^${repo}/git/ref/(heads|tags)/(.+)$`), match => {
			const repository = this.repository(match[1]);
			const name = `${match[2]}/${decodeURIComponent(match[3] ?? '')}`;
			const sha = repository.refs.get(name);
			if (!sha) throw new HttpError(404, 'Not Found');
			const tag = repository.tagObjects.get(sha);
			return json({ ref: `refs/${name}`, object: { sha, type: tag ? 'tag' : 'commit' } });
		});
		this.route('GET', new RegExp(`^${repo}/git/tags/([0-9a-f]{40})$`), match => {
			const repository = this.repository(match[1]);
			const tag = repository.tagObjects.get(match[2] ?? '');
			if (!tag) throw new HttpError(404, 'Not Found');
			return json({
				tag: tag.name,
				object: { sha: tag.commit, type: 'commit' },
				verification: { verified: tag.verified },
			});
		});
		this.route('GET', new RegExp(`^${repo}/git/commits/([0-9a-f]{40})$`), match => {
			const repository = this.repository(match[1]);
			const commit = this.resolve(repository, match[2] ?? '');
			return json({
				sha: commit.sha,
				tree: { sha: commit.tree },
				parents: commit.parents.map(sha => ({ sha })),
				message: commit.message,
				verification: { verified: commit.verified },
			});
		});
		this.route('POST', new RegExp(`^${repo}/git/trees$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const base = repository.trees.get(stringField(body, 'base_tree'));
			if (!base) throw new HttpError(422, 'Unknown base tree');
			const files = new Map(base);
			const updates = (Array.isArray(body.tree) ? body.tree : []).map(object);
			for (const entry of updates.filter(entry => entry.sha === null)) {
				const path = stringField(entry, 'path');
				for (const key of files.keys()) if (key === path || key.startsWith(`${path}/`)) files.delete(key);
			}
			for (const entry of updates.filter(entry => entry.sha !== null)) {
				const path = stringField(entry, 'path');
				const mode = typeof entry.mode === 'string' ? entry.mode : '100644';
				const type = entry.type === 'commit' ? 'commit' : 'blob';
				let sha: string;
				if (typeof entry.sha === 'string') {
					sha = entry.sha;
					if (type === 'blob' && !repository.blobs.has(sha)) throw new HttpError(422, 'Unknown blob');
				} else {
					const bytes = Buffer.from(stringField(entry, 'content'));
					sha = gitObject('blob', bytes);
					repository.blobs.set(sha, bytes);
				}
				if ([...files.keys()].some(key => key !== path && (key.startsWith(`${path}/`) || path.startsWith(`${key}/`)))) {
					throw new HttpError(422, 'File and directory conflict');
				}
				files.set(path, { mode, type, sha });
			}
			return json({ sha: this.typedTree(repository, files) }, 201);
		});
		this.route('POST', new RegExp(`^${repo}/git/blobs$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			if (body.encoding !== 'base64') throw new HttpError(422, 'Expected base64 content');
			const content = Buffer.from(stringField(body, 'content'), 'base64');
			const sha = gitObject('blob', content);
			repository.blobs.set(sha, content);
			return json({ sha }, 201);
		});
		this.route('POST', new RegExp(`^${repo}/git/commits$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const parents = Array.isArray(body.parents) ? body.parents.map(String) : [];
			const commit = this.commitObject(repository, {
				tree: stringField(body, 'tree'),
				parents,
				message: stringField(body, 'message'),
				verified: true,
				authorId: botId,
			});
			return json({ sha: commit.sha }, 201);
		});
		this.route('POST', new RegExp(`^${repo}/git/tags$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const commit = this.resolve(repository, stringField(body, 'object'));
			const tagger = object(body.tagger);
			const seconds = Math.floor(Date.parse(stringField(tagger, 'date')) / 1000);
			const name = stringField(body, 'tag'), message = stringField(body, 'message');
			const raw = `object ${commit.sha}\ntype ${stringField(body, 'type')}\ntag ${name}\ntagger ${
				stringField(tagger, 'name')
			} <${stringField(tagger, 'email')}> ${seconds} +0000\n\n${message}`;
			const oid = gitObject('tag', Buffer.from(raw));
			const verified = this.verifiesTags && message.includes('-----BEGIN PGP SIGNATURE-----');
			repository.tagObjects.set(oid, { name, commit: commit.sha, verified, raw });
			return json({ sha: oid, verification: { verified, reason: verified ? 'valid' : 'unsigned' } }, 201);
		});
		this.route('POST', new RegExp(`^${repo}/git/refs$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const ref = stringField(body, 'ref').replace(/^refs\//, '');
			if (repository.refs.has(ref)) throw new HttpError(422, 'Reference already exists');
			const target = stringField(body, 'sha');
			repository.refs.set(ref, repository.tagObjects.has(target) ? target : this.resolve(repository, target).sha);
			return json({ ref: `refs/${ref}` }, 201);
		});
		this.route('PATCH', new RegExp(`^${repo}/git/refs/heads/(.+)$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const branch = decodeURIComponent(match[2] ?? '');
			if (repository.protectedBranches.has(branch)) {
				throw new HttpError(422, `Protected branch update failed for refs/heads/${branch}.`);
			}
			const current = repository.refs.get(`heads/${branch}`);
			const target = stringField(body, 'sha');
			if (current && body?.force !== true && !this.ancestry(repository, target, current)) {
				throw new HttpError(422, 'Update is not a fast forward');
			}
			repository.refs.set(`heads/${branch}`, target);
			for (const pull of repository.pulls) {
				if (pull.head.ref === branch) pull.head.sha = target;
			}
			return json({});
		});
		this.route('GET', new RegExp(`^${repo}/rules/branches/(.+)$`), match => {
			const repository = this.repository(match[1]);
			return json(repository.signatures ? [{ type: 'required_signatures' }] : []);
		});
		this.route('GET', new RegExp(`^${repo}/pulls$`), (match, url) => {
			const repository = this.repository(match[1]);
			const state = url.searchParams.get('state') ?? 'open';
			const head = url.searchParams.get('head')?.split(':')[1];
			return json(
				repository.pulls.filter(pull =>
					(state === 'all' || pull.state === state) && (head === undefined || pull.head.ref === head)
				).map(pull => this.pullJson(repository, pull)),
			);
		});
		this.route('POST', new RegExp(`^${repo}/pulls$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const ref = stringField(body, 'head');
			if (repository.pulls.some(pull => pull.head.ref === ref && pull.state === 'open' && pull.base === body.base)) {
				throw new HttpError(422, 'A pull request already exists');
			}
			const sha = repository.refs.get(`heads/${ref}`);
			if (!sha) throw new HttpError(422, 'Head branch missing');
			const pull: Pull = {
				number: repository.pulls.length + 1,
				head: { ref, sha },
				base: stringField(body, 'base'),
				state: 'open',
				merged: false,
				title: stringField(body, 'title'),
				body: stringField(body, 'body'),
				labels: [],
				assignees: [],
				reviewers: [],
			};
			repository.pulls.push(pull);
			return json(this.pullJson(repository, pull), 201);
		});
		this.route('GET', new RegExp(`^${repo}/pulls/(\\d+)$`), match => {
			const repository = this.repository(match[1]);
			return json(this.pullJson(repository, this.pull(repository, Number(match[2]))));
		});
		this.route('PATCH', new RegExp(`^${repo}/pulls/(\\d+)$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const pull = this.pull(repository, Number(match[2]));
			if (typeof body.title === 'string') pull.title = body.title;
			if (typeof body.body === 'string' && body.body !== pull.body) {
				pull.body = body.body;
				pull.edits = [{ editor: appSlug, body: body.body }, ...(pull.edits ?? [])];
			}
			return json(this.pullJson(repository, pull));
		});
		this.route('POST', /^\/graphql$/, (_match, _url, body) => {
			const variables = object(body.variables);
			if (stringField(body, 'query').includes('updateRefs')) {
				const input = object(variables.input);
				const repository = [...this.repositories.values()].find(entry => `R_${entry.id}` === input.repositoryId);
				if (!repository) return json({ data: null, errors: [{ message: 'Repository not found' }] });
				const updates = (Array.isArray(input.refUpdates) ? input.refUpdates : []).map(object);
				for (const update of updates) {
					const ref = stringField(update, 'name').replace(/^refs\//, '');
					if ((repository.refs.get(ref) ?? '0'.repeat(40)) !== update.beforeOid) {
						return json({ data: null, errors: [{ message: 'Reference changed concurrently' }] });
					}
					if (repository.protectedBranches.has(ref.replace(/^heads\//, ''))) {
						return json({ data: null, errors: [{ message: 'Protected branch update denied' }] });
					}
				}
				for (const update of updates) {
					const ref = stringField(update, 'name').replace(/^refs\//, '');
					const sha = stringField(update, 'afterOid');
					repository.refs.set(ref, sha);
					for (const pull of repository.pulls) {
						if (pull.state === 'open' && `heads/${pull.head.ref}` === ref) pull.head.sha = sha;
					}
				}
				return json({ data: { updateRefs: { clientMutationId: null } } });
			}
			if (stringField(body, 'query').includes('disablePullRequestAutoMerge')) {
				const [, repositoryId, number] = /^PR_(\d+)_(\d+)$/.exec(stringField(variables, 'id')) ?? [];
				const repository = [...this.repositories.values()].find(entry => entry.id === Number(repositoryId));
				if (!repository) {
					return json({ data: null, errors: [{ type: 'NOT_FOUND', message: 'Could not resolve to a node' }] });
				}
				delete this.pull(repository, Number(number)).autoMerge;
				return json({ data: { disablePullRequestAutoMerge: { pullRequest: { autoMergeRequest: null } } } });
			}
			if (stringField(body, 'query').includes('enablePullRequestAutoMerge')) {
				const [, repositoryId, number] = /^PR_(\d+)_(\d+)$/.exec(stringField(variables, 'id')) ?? [];
				const repository = [...this.repositories.values()].find(entry => entry.id === Number(repositoryId));
				if (!repository) {
					return json({ data: null, errors: [{ type: 'NOT_FOUND', message: 'Could not resolve to a node' }] });
				}
				const pull = this.pull(repository, Number(number));
				if (!repository.allowAutoMerge) {
					return json({
						data: { enablePullRequestAutoMerge: null },
						errors: [{ type: 'UNPROCESSABLE', message: 'Pull request Auto merge is not allowed for this repository' }],
					});
				}
				const method = stringField(variables, 'method');
				const allowed = Object.entries(repository.mergeMethods).some(([name, on]) =>
					on && name.toUpperCase() === method
				);
				if (!allowed) {
					return json({
						data: { enablePullRequestAutoMerge: null },
						errors: [{ type: 'UNPROCESSABLE', message: `Merge method ${method} is not allowed for this repository` }],
					});
				}
				pull.autoMerge = method;
				return json({
					data: {
						enablePullRequestAutoMerge: { pullRequest: { autoMergeRequest: { mergeMethod: pull.autoMerge } } },
					},
				});
			}
			const repository = this.repository(`${stringField(variables, 'owner')}/${stringField(variables, 'name')}`);
			if (stringField(body, 'query').includes('refs(refPrefix:"refs/tags/"')) {
				const tags = [...repository.refs].filter(([ref]) => ref.startsWith('tags/'));
				const start = typeof variables.after === 'string' ? Number(variables.after) : 0;
				const end = start + 100;
				const depth = [...stringField(body, 'query').matchAll(/\.\.\.\s+on\s+Tag\s*\{\s*target\s*\{/g)].length;
				const selectedTarget = (oid: string, remaining: number): Record<string, unknown> => {
					const tag = repository.tagObjects.get(oid);
					if (!tag) return { __typename: 'Commit', oid };
					return {
						__typename: 'Tag',
						oid,
						...(remaining > 0
							? {
								target: tag.targetType === 'Tag'
									? selectedTarget(tag.commit, remaining - 1)
									: { __typename: tag.targetType ?? 'Commit', oid: tag.commit },
							}
							: {}),
					};
				};
				const nodes = tags.slice(start, end).map(([ref, oid]) => ({
					name: ref.slice(5),
					target: selectedTarget(oid, depth),
				}));
				const hasNextPage = end < tags.length;
				return json({
					data: {
						repository: { refs: { pageInfo: { hasNextPage, endCursor: nodes.length ? String(end) : null }, nodes } },
					},
				});
			}
			const pull = this.pull(repository, Number(variables.number));
			const nodes = (pull.edits ?? []).map(edit => ({ editor: { login: edit.editor }, diff: edit.body }));
			return json({ data: { repository: { pullRequest: { userContentEdits: { nodes } } } } });
		});
		this.route('GET', new RegExp(`^${repo}/issues/(\\d+)/events$`), match => {
			const repository = this.repository(match[1]);
			const pull = this.pull(repository, Number(match[2]));
			return json(pull.merged ? [{ event: 'merged', commit_id: pull.mergeSha }] : []);
		});
		this.route('GET', new RegExp(`^${repo}/labels$`), match => {
			const repository = this.repository(match[1]);
			return json([...repository.labels].map(name => ({ name })));
		});
		this.route('POST', new RegExp(`^${repo}/labels$`), (match, _url, body) => {
			this.repository(match[1]).labels.add(stringField(body, 'name'));
			return json({ name: stringField(body, 'name') }, 201);
		});
		this.route('POST', new RegExp(`^${repo}/issues/(\\d+)/labels$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const pull = this.pull(repository, Number(match[2]));
			pull.labels = [...new Set([...pull.labels, ...(Array.isArray(body.labels) ? body.labels.map(String) : [])])];
			return json(pull.labels.map(name => ({ name })));
		});
		this.route('POST', new RegExp(`^${repo}/issues/(\\d+)/comments$`), (match, _url, body) => {
			const pull = this.pull(this.repository(match[1]), Number(match[2]));
			pull.comments = [...(pull.comments ?? []), stringField(body, 'body')];
			return json({ id: pull.comments.length, body: stringField(body, 'body') }, 201);
		});
		this.route('POST', new RegExp(`^${repo}/issues/(\\d+)/assignees$`), (match, _url, body) => {
			const pull = this.pull(this.repository(match[1]), Number(match[2]));
			const added = Array.isArray(body.assignees) ? body.assignees.map(String) : [];
			pull.assignees = [...new Set([...pull.assignees, ...added])];
			return json({ number: pull.number, assignees: pull.assignees.map(login => ({ login })) }, 201);
		});
		this.route('POST', new RegExp(`^${repo}/pulls/(\\d+)/requested_reviewers$`), (match, _url, body) => {
			const pull = this.pull(this.repository(match[1]), Number(match[2]));
			const added = Array.isArray(body.reviewers) ? body.reviewers.map(String) : [];
			pull.reviewers = [...new Set([...pull.reviewers, ...added])];
			return json(this.pullJson(this.repository(match[1]), pull), 201);
		});
		this.route('GET', new RegExp(`^${repo}/compare/([^.]+)\\.\\.\\.(.+)$`), (match, url) => {
			const repository = this.repository(match[1]);
			const base = this.resolve(repository, decodeURIComponent(match[2] ?? ''));
			const head = this.resolve(repository, decodeURIComponent(match[3] ?? ''));
			const ahead = this.ancestry(repository, head.sha, base.sha);
			const common = this.mergeBase(repository, base.sha, head.sha) ?? base;
			const before = this.files(repository, common), after = this.files(repository, head);
			const changed = [...new Set([...before.keys(), ...after.keys()])].filter(path =>
				before.get(path) !== after.get(path)
			);
			const since = this.ancestry(repository, head.sha, common.sha) ?? [];
			const size = Number(url.searchParams.get('per_page') ?? 250), page = Number(url.searchParams.get('page') ?? 1);
			return json({
				status: base.sha === head.sha ? 'identical' : ahead ? 'ahead' : 'diverged',
				ahead_by: since.length,
				merge_base_commit: { sha: common.sha },
				commits: since.slice((page - 1) * size, page * size).map(sha => {
					const commit = this.resolve(repository, sha);
					return {
						sha,
						author: commit.authorId === null ? null : { id: commit.authorId },
						parents: commit.parents.map(sha => ({ sha })),
						commit: { tree: { sha: commit.tree }, verification: { verified: commit.verified } },
					};
				}),
				files: changed.map(filename => ({ filename })),
			});
		});
		this.route('GET', new RegExp(`^${repo}/commits/([0-9a-f]{40})/check-runs$`), (match, _url, _body, token) => {
			this.requireRead(token, 'checks');
			const repository = this.repository(match[1]);
			const runs = repository.checks.get(match[2] ?? '') ?? [];
			return json({
				total_count: runs.length,
				check_runs: runs.map(run => ({
					name: run.name,
					status: run.status,
					conclusion: run.conclusion,
					details_url: `https://github.com/${repository.name}/actions/runs/${run.runId ?? 0}/job/1`,
				})),
			});
		});
		this.route(
			'GET',
			new RegExp(`^${repo}/commits/([0-9a-f]{40})/status$`),
			(_match, _url, _body, token) => {
				this.requireRead(token, 'statuses');
				return json({ state: 'pending', total_count: 0, statuses: [] });
			},
		);
		this.route('GET', new RegExp(`^${repo}/actions/runs$`), (match, url) => {
			const repository = this.repository(match[1]);
			const head = url.searchParams.get('head_sha');
			return json({
				workflow_runs: repository.runs.filter(run => head === null || run.headSha === head).map(run =>
					this.runJson(repository, run)
				),
			});
		});
		this.route('POST', new RegExp(`^${repo}/actions/workflows/([^/]+)/dispatches$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const file = decodeURIComponent(match[2] ?? '');
			if (
				!this.files(repository, this.resolve(repository, repository.defaultBranch)).has(`.github/workflows/${file}`)
			) {
				throw new HttpError(404, 'Workflow not found');
			}
			const ref = stringField(body, 'ref').replace(/^refs\/(heads|tags)\//, '');
			const inputs = Object.fromEntries(
				Object.entries(object(body.inputs)).map(([key, value]) => [key, String(value)]),
			);
			this.dispatches.push({ repository: repository.name, file, ref, inputs });
			repository.runs.push({
				id: this.id(),
				path: `.github/workflows/${file}`,
				event: 'workflow_dispatch',
				headSha: this.resolve(repository, ref).sha,
				headBranch: ref,
				status: 'queued',
				conclusion: null,
				attempt: 1,
				title: inputs.beepboop_title ?? `Release operation ${inputs.beepboop_execution_id ?? ''}`,
				inputs,
			});
			return new Response(null, { status: 204 });
		});
		this.route('GET', new RegExp(`^${repo}/actions/workflows/([^/]+)/runs$`), (match, url) => {
			const repository = this.repository(match[1]);
			const path = `.github/workflows/${decodeURIComponent(match[2] ?? '')}`;
			const event = url.searchParams.get('event');
			return json({
				workflow_runs: repository.runs.filter(run => run.path === path && (event === null || run.event === event))
					.map(run => this.runJson(repository, run)),
			});
		});
		this.route('GET', new RegExp(`^${repo}/actions/runs/(\\d+)$`), match => {
			const repository = this.repository(match[1]);
			return json(this.runJson(repository, this.run(repository, Number(match[2]))));
		});
		this.route('GET', new RegExp(`^${repo}/actions/runs/(\\d+)/attempts/(\\d+)/jobs$`), (match, url) => {
			const run = this.run(this.repository(match[1]), Number(match[2]));
			if (run.attempt !== Number(match[3])) throw new HttpError(404, 'Not Found');
			const jobs = run.jobs ?? [];
			const size = Number(url.searchParams.get('per_page') ?? 30), page = Number(url.searchParams.get('page') ?? 1);
			return json({ total_count: jobs.length, jobs: jobs.slice((page - 1) * size, page * size) });
		});
		this.route('POST', new RegExp(`^${repo}/actions/runs/(\\d+)/cancel$`), match => {
			const run = this.run(this.repository(match[1]), Number(match[2]));
			run.status = 'completed';
			run.conclusion = 'cancelled';
			return json({}, 202);
		});
		this.route('POST', new RegExp(`^${repo}/actions/runs/(\\d+)/rerun-failed-jobs$`), match => {
			const run = this.run(this.repository(match[1]), Number(match[2]));
			run.attempt++;
			run.status = 'queued';
			run.conclusion = null;
			return json({}, 201);
		});
		this.route('GET', new RegExp(`^${repo}/releases$`), match => {
			const repository = this.repository(match[1]);
			return json(repository.releases.map(release => this.releaseJson(repository, release)));
		});
		this.route('GET', new RegExp(`^${repo}/releases/tags/(.+)$`), match => {
			const repository = this.repository(match[1]);
			const release = repository.releases.find(entry =>
				entry.tag === decodeURIComponent(match[2] ?? '') && !entry.draft
			);
			if (!release) throw new HttpError(404, 'Not Found');
			return json(this.releaseJson(repository, release));
		});
		this.route('POST', new RegExp(`^${repo}/releases$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const release: Release = {
				id: this.id(),
				tag: stringField(body, 'tag_name'),
				target: stringField(body, 'target_commitish'),
				draft: body.draft === true,
				prerelease: body.prerelease === true,
				authorId: botId,
				body: typeof body.body === 'string' ? body.body : '',
			};
			repository.releases.push(release);
			return json(this.releaseJson(repository, release), 201);
		});
		this.route('POST', new RegExp(`^${repo}/releases/generate-notes$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const tag = stringField(body, 'tag_name');
			const merged = repository.pulls.filter(pull => pull.merged);
			const link = (pull: Pull) => `https://github.com/${repository.name}/pull/${pull.number}`;
			const firsts = merged.filter((pull, index) =>
				merged.findIndex(other => (other.author ?? botLogin) === (pull.author ?? botLogin)) === index
			);
			return json({
				name: tag,
				body: [
					"## What's Changed",
					...merged.map(pull => `* ${pull.title} by @${pull.author ?? botLogin} in ${link(pull)}`),
					'',
					'## New Contributors',
					...firsts.map(pull => `* @${pull.author ?? botLogin} made their first contribution in ${link(pull)}`),
					'',
					`**Full Changelog**: https://github.com/${repository.name}/commits/${tag}`,
				].join('\r\n'),
			});
		});
		this.route('GET', new RegExp(`^${repo}/releases/(\\d+)$`), (match, _url, _body, token) => {
			const repository = this.repository(match[1]);
			const release = this.release(repository, Number(match[2]));
			if (release.draft && this.grants.get(token)?.permissions.contents !== 'write') {
				throw new HttpError(403, 'Resource not accessible by integration');
			}
			return json(this.releaseJson(repository, release));
		});
		this.route('PATCH', new RegExp(`^${repo}/releases/(\\d+)$`), (match, _url, body) => {
			const repository = this.repository(match[1]);
			const release = this.release(repository, Number(match[2]));
			if (typeof body.draft === 'boolean') release.draft = body.draft;
			if (typeof body.body === 'string') release.body = body.body;
			return json(this.releaseJson(repository, release));
		});
		this.route('DELETE', new RegExp(`^${repo}/releases/(\\d+)$`), match => {
			const repository = this.repository(match[1]);
			const release = this.release(repository, Number(match[2]));
			repository.releases = repository.releases.filter(entry => entry !== release);
			return new Response(null, { status: 204 });
		});
	}

	private route(method: string, pattern: RegExp, handler: Route): void {
		this.routes.push([method, pattern, handler]);
	}
	private id(): number {
		return this.nextId++;
	}

	private requireRead(token: string, permission: string) {
		const grant = this.grants.get(token);
		if (grant && grant.permissions[permission] !== 'read' && grant.permissions[permission] !== 'write') {
			throw new HttpError(403, 'Resource not accessible by integration');
		}
	}

	async handle(request: Request): Promise<Response> {
		const url = new URL(request.url);
		const text = request.method === 'GET' ? '' : await request.text();
		const body = text ? object(JSON.parse(text)) : {};
		const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
		const grant = this.grants.get(token);
		if (grant && Date.now() >= grant.expiresAt) return json({ message: 'Bad credentials' }, 401);
		const scope = /^\/repos\/([^/]+\/[^/]+)/.exec(url.pathname)?.[1];
		const target = scope === undefined ? undefined : this.repositories.get(decodeURIComponent(scope));
		if (grant && target && grant.repositories !== 'all' && !grant.repositories.has(target.id)) {
			return json({ message: 'Not Found' }, 404);
		}
		for (const [method, pattern, handler] of this.routes) {
			if (method !== request.method) continue;
			const match = pattern.exec(url.pathname);
			if (!match) continue;
			try {
				return handler(match, url, body, token);
			} catch (error) {
				if (error instanceof HttpError) return json({ message: error.message }, error.status);
				throw error;
			}
		}
		this.unhandled.push(`${request.method} ${url.pathname}${url.search}`);
		return json({ message: 'Not handled by the fake GitHub' }, 501);
	}

	raw(request: Request): Response {
		const [owner, name, reference, ...path] = new URL(request.url).pathname.slice(1).split('/').map(decodeURIComponent);
		const repository = this.repositories.get(`${owner}/${name}`);
		const commit = repository && !repository.private ? repository.commits.get(reference ?? '') : undefined;
		const entry = commit && repository?.trees.get(commit.tree)?.get(path.join('/'));
		const content = entry?.type === 'blob' ? repository?.blobs.get(entry.sha) : undefined;
		if (request.method !== 'GET' || content === undefined) return new Response('404: Not Found', { status: 404 });
		return new Response(new Uint8Array(content), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
	}
	async lsRefs(request: Request): Promise<Response> {
		const [, owner, name] = /^\/([^/]+)\/([^/]+)\.git\/git-upload-pack$/.exec(new URL(request.url).pathname) ?? [];
		const repository = this.repositories.get(`${owner}/${name}`);
		if (
			request.method !== 'POST' || request.headers.get('git-protocol') !== 'version=2' || !repository
			|| repository.private
		) {
			return new Response('Repository not found.', { status: 401 });
		}
		const prefixes = [...(await request.text()).matchAll(/ref-prefix (\S+)\n/g)].flatMap(match => match[1] ?? []);
		const head = repository.refs.get(`heads/${repository.defaultBranch}`);
		const advertised = [
			...(head ? [`${head} HEAD symref-target:refs/heads/${repository.defaultBranch}`] : []),
			...[...repository.refs].map(([ref, oid]) => {
				const tag = repository.tagObjects.get(oid);
				return `${oid} refs/${ref}${tag ? ` peeled:${tag.commit}` : ''}`;
			}),
		].filter(line => prefixes.some(prefix => (line.split(' ')[1] ?? '').startsWith(prefix)));
		const packet = (line: string) => `${(line.length + 5).toString(16).padStart(4, '0')}${line}\n`;
		return new Response(`${advertised.map(packet).join('')}0000`, {
			headers: { 'content-type': 'application/x-git-upload-pack-result' },
		});
	}
	suspend(): void {
		this.suspendedAt = new Date().toISOString();
	}
	unsuspend(): void {
		this.suspendedAt = null;
	}
	uninstall(repository: Repository): void {
		this.uninstalled.add(repository.name);
	}
	install(repository: Repository): void {
		this.uninstalled.delete(repository.name);
	}
	repository(name: string | undefined): Repository {
		const repository = this.repositories.get(decodeURIComponent(name ?? ''));
		if (!repository) throw new HttpError(404, 'Not Found');
		return repository;
	}
	create(name: string, files: Record<string, string>, defaultBranch = 'main'): Repository {
		const repository: Repository = {
			id: this.id(),
			name,
			defaultBranch,
			private: false,
			trees: new Map(),
			blobs: new Map(),
			commits: new Map(),
			refs: new Map(),
			pulls: [],
			runs: [],
			checks: new Map(),
			labels: new Set(['release']),
			releases: [],
			signatures: false,
			protectedBranches: new Set(),
			allowAutoMerge: false,
			mergeMethods: { squash: true, merge: true, rebase: true },
			tagObjects: new Map(),
		};
		this.repositories.set(name, repository);
		const tree = this.tree(repository, new Map(Object.entries(files)));
		const commit = this.commitObject(repository, {
			tree,
			parents: [],
			message: 'Initial commit',
			verified: true,
			authorId: ownerId,
		});
		repository.refs.set(`heads/${defaultBranch}`, commit.sha);
		return repository;
	}
	push(
		repository: Repository,
		files: Record<string, string | null>,
		message: string,
		branch = repository.defaultBranch,
	): Commit {
		const parent = this.resolve(repository, branch);
		const next = new Map(this.files(repository, parent));
		for (const [path, content] of Object.entries(files)) {
			if (content === null) next.delete(path);
			else next.set(path, content);
		}
		const commit = this.commitObject(repository, {
			tree: this.tree(repository, next),
			parents: [parent.sha],
			message,
			verified: true,
			authorId: ownerId,
		});
		repository.refs.set(`heads/${branch}`, commit.sha);
		for (const pull of repository.pulls) {
			if (pull.state === 'open' && pull.head.ref === branch) pull.head.sha = commit.sha;
		}
		return commit;
	}
	merge(repository: Repository, number: number, method: 'merge' | 'squash' = 'merge'): Commit {
		const pull = this.pull(repository, number);
		const head = this.resolve(repository, pull.head.sha);
		const base = this.resolve(repository, repository.defaultBranch);
		const commit = this.commitObject(repository, {
			tree: head.tree,
			parents: method === 'squash' ? [base.sha] : [base.sha, head.sha],
			message: method === 'squash' ? `${pull.title} (#${number})` : `Merge pull request #${number}`,
			verified: true,
			authorId: ownerId,
		});
		repository.refs.set(`heads/${repository.defaultBranch}`, commit.sha);
		pull.state = 'closed';
		pull.merged = true;
		pull.mergeSha = commit.sha;
		return commit;
	}
	head(repository: Repository): string {
		return this.resolve(repository, repository.defaultBranch).sha;
	}
	relabel(repository: Repository, from: string, to: string): void {
		const commit = repository.commits.get(from);
		if (!commit || repository.commits.has(to)) throw new Error('Cannot relabel commit');
		repository.commits.delete(from);
		commit.sha = to;
		repository.commits.set(to, commit);
		for (const [ref, sha] of repository.refs) if (sha === from) repository.refs.set(ref, to);
		const checks = repository.checks.get(from);
		if (checks) {
			repository.checks.delete(from);
			repository.checks.set(to, checks);
		}
		for (const pull of repository.pulls) {
			if (pull.head.sha === from) pull.head.sha = to;
			if (pull.mergeSha === from) pull.mergeSha = to;
		}
		for (const run of repository.runs) if (run.headSha === from) run.headSha = to;
	}
	recordTag(repository: Repository, name: string, oid: string, commit: string, verified: boolean): void {
		repository.refs.set(`tags/${name}`, oid);
		repository.tagObjects.set(oid, { name, commit, verified });
	}
	file(repository: Repository, path: string, ref = repository.defaultBranch): string | undefined {
		return this.files(repository, this.resolve(repository, ref)).get(path);
	}
	pull(repository: Repository, number: number): Pull {
		const pull = repository.pulls.find(entry => entry.number === number);
		if (!pull) throw new HttpError(404, 'Not Found');
		return pull;
	}
	release(repository: Repository, id: number): Release {
		const release = repository.releases.find(entry => entry.id === id);
		if (!release) throw new HttpError(404, 'Not Found');
		return release;
	}
	run(repository: Repository, id: number): Run {
		const run = repository.runs.find(entry => entry.id === id);
		if (!run) throw new HttpError(404, 'Not Found');
		return run;
	}
	resolve(repository: Repository, reference: string): Commit {
		const sha = /^[0-9a-f]{40}$/.test(reference)
			? reference
			: repository.refs.get(reference.replace(/^refs\//, ''))
				?? repository.refs.get(`heads/${reference}`)
				?? repository.refs.get(`tags/${reference}`);
		const commit = sha === undefined ? undefined : repository.commits.get(sha);
		if (!commit) throw new HttpError(404, 'No commit found');
		return commit;
	}
	private files(repository: Repository, commit: Commit): Map<string, string> {
		return new Map(Object.entries(filesAt(repository, commit.sha)));
	}
	private tree(repository: Repository, files: Map<string, string>): string {
		const entries = new Map<string, TreeEntry>();
		for (const [path, content] of files) {
			const bytes = Buffer.from(content), sha = gitObject('blob', bytes);
			repository.blobs.set(sha, bytes);
			entries.set(path, { mode: '100644', type: 'blob', sha });
		}
		return this.typedTree(repository, entries);
	}
	private typedTree(repository: Repository, files: Map<string, TreeEntry>): string {
		const encode = (prefix: string): string => {
			const entries: { name: string; mode: string; sha: string }[] = [];
			const directories = new Set<string>();
			for (const [path, entry] of files) {
				if (!path.startsWith(prefix)) continue;
				const rest = path.slice(prefix.length), slash = rest.indexOf('/');
				if (slash >= 0) directories.add(rest.slice(0, slash));
				else entries.push({ name: rest, mode: entry.mode, sha: entry.sha });
			}
			for (const directory of directories) {
				entries.push({ name: directory, mode: '40000', sha: encode(`${prefix}${directory}/`) });
			}
			entries.sort((a, b) =>
				Buffer.compare(
					Buffer.from(a.name + (a.mode === '40000' ? '/' : '')),
					Buffer.from(b.name + (b.mode === '40000' ? '/' : '')),
				)
			);
			const sha = gitObject(
				'tree',
				Buffer.concat(
					entries.flatMap(entry => [Buffer.from(`${entry.mode} ${entry.name}\0`), Buffer.from(entry.sha, 'hex')]),
				),
			);
			repository.trees.set(
				sha,
				new Map(
					[...files].filter(([path]) => path.startsWith(prefix)).map((
						[path, entry],
					) => [path.slice(prefix.length), entry]),
				),
			);
			return sha;
		};
		const sha = encode('');
		repository.trees.set(sha, files);
		return sha;
	}
	private commitObject(repository: Repository, commit: Omit<Commit, 'sha'>): Commit {
		const created = { ...commit, sha: hash([commit, repository.commits.size, Date.now()]) };
		repository.commits.set(created.sha, created);
		return created;
	}
	private mergeBase(repository: Repository, left: string, right: string): Commit | undefined {
		const ancestors = new Set<string>();
		const pending = [left];
		for (let sha = pending.shift(); sha !== undefined; sha = pending.shift()) {
			if (ancestors.has(sha)) continue;
			ancestors.add(sha);
			pending.push(...repository.commits.get(sha)?.parents ?? []);
		}
		const queue = [right];
		const visited = new Set<string>();
		for (let sha = queue.shift(); sha !== undefined; sha = queue.shift()) {
			if (ancestors.has(sha)) return repository.commits.get(sha);
			if (visited.has(sha)) continue;
			visited.add(sha);
			queue.push(...repository.commits.get(sha)?.parents ?? []);
		}
		return undefined;
	}
	private ancestry(repository: Repository, head: string, base: string): string[] | undefined {
		const path: string[] = [];
		let current = repository.commits.get(head);
		while (current && current.sha !== base) {
			path.unshift(current.sha);
			const parent = current.parents.find(sha => sha === base) ?? current.parents.at(-1);
			current = parent === undefined ? undefined : repository.commits.get(parent);
		}
		return current ? path : undefined;
	}
	private pullJson(repository: Repository, pull: Pull) {
		return {
			number: pull.number,
			node_id: `PR_${repository.id}_${pull.number}`,
			html_url: `https://github.com/${repository.name}/pull/${pull.number}`,
			state: pull.state,
			merged: pull.merged,
			merged_at: pull.merged ? '2026-01-01T00:00:00Z' : null,
			title: pull.title,
			body: pull.body,
			user: { id: botId },
			labels: pull.labels.map(name => ({ name })),
			assignees: pull.assignees.map(login => ({ login })),
			requested_reviewers: pull.reviewers.map(login => ({ login })),
			head: { ref: pull.head.ref, sha: pull.head.sha, repo: { id: repository.id } },
			base: { ref: pull.base, repo: { id: repository.id, default_branch: repository.defaultBranch } },
			auto_merge: pull.autoMerge
				? { merge_method: pull.autoMerge.toLowerCase(), enabled_by: { login: botLogin } }
				: null,
		};
	}
	private runJson(repository: Repository, run: Run) {
		return {
			id: run.id,
			created_at: run.createdAt,
			path: run.path,
			event: run.event,
			head_sha: run.headSha,
			head_branch: run.headBranch,
			status: run.status,
			conclusion: run.conclusion,
			run_attempt: run.attempt,
			display_title: run.title,
			repository: { id: repository.id },
			head_repository: run.headRepositoryId === null ? null : { id: run.headRepositoryId ?? repository.id },
		};
	}
	private releaseJson(repository: Repository, release: Release) {
		return {
			id: release.id,
			tag_name: release.tag,
			target_commitish: release.target,
			draft: release.draft,
			prerelease: release.prerelease,
			author: { id: release.authorId },
			html_url: `https://github.com/${repository.name}/releases/tag/${release.tag}`,
			body: release.body,
			assets: (release.assets ?? []).map((name, index) => ({
				id: index + 1,
				name,
				state: 'uploaded',
				content_type: 'application/octet-stream',
			})),
		};
	}
}
