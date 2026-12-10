import { expect, test } from 'bun:test';
import { defined } from '@root/test/support/defined.ts';
import type { Repository } from '@root/test/support/github.ts';
import { ownerId } from '@root/test/support/github.ts';
import { loggedErrors } from '@root/test/support/process.ts';
import { widget } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld, origin } from '@root/test/support/world.ts';
import { Effect, Exit, Layer, Result, Schema } from 'effect';
import { requestBody } from '@/actions/protocol.ts';
import { requestCookies } from '@/auth/cookies.ts';
import { applicationLayerFromUnparsedBindings } from '@/automation/service.ts';

let world: World;
eachWorld(created => {
	world = created;
});

async function workflowToken(body: Record<string, unknown>): Promise<{ status: number; bot: unknown }> {
	const repository = widget(world.github);
	const { sha } = world.github.push(repository, { 'README.md': 'widget\n' }, 'Touch the readme');
	const bearer = await world.runToken({ repository, runId: 7, sha, file: 'release.yml' });
	const response = await world.handle(
		new Request(`${origin}/api/workflow/token`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${bearer}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ permissions: { contents: 'read' }, ...body }),
		}),
	);
	const decoded = Schema.decodeUnknownSync(Schema.Struct({ bot: Schema.optional(Schema.Unknown) }))(
		await response.json(),
	);
	return { status: response.status, bot: decoded.bot };
}

test('a token request names the bot identity by includeBotIdentity or by the deprecated identity field', async () => {
	expect(await workflowToken({})).toEqual({ status: 200, bot: undefined });
	for (const [body, warned] of [[{ includeBotIdentity: true }, false], [{ identity: true }, true]] as const) {
		const logs = loggedErrors();
		const issued = await workflowToken(body);
		expect(issued.status).toBe(200);
		expect(issued.bot).toMatchObject({ login: expect.stringMatching(/\[bot\]$/) });
		const deprecation = expect.objectContaining({
			event: 'route.deprecated',
			path: '/api/workflow/token',
			field: 'identity',
			replacement: 'includeBotIdentity',
		});
		if (warned) expect(logs.events()).toContainEqual(deprecation);
		else expect(logs.events()).not.toContainEqual(deprecation);
	}
});

test('an issued workflow token is audited under the run attempt actor', async () => {
	expect((await workflowToken({})).status).toBe(200);
	const row = await world.db.prepare("SELECT actor_json FROM audit WHERE action='token.issued'").first();
	const stored = Schema.decodeUnknownSync(Schema.Struct({ actor_json: Schema.fromJsonString(Schema.Unknown) }))(row);
	expect(stored.actor_json).toEqual({ kind: 'run', runId: 7, repositoryId: expect.any(Number), runAttempt: 1 });
});

test('explicitly naming the calling repository preserves same-repository permissions', async () => {
	expect((await workflowToken({ repository: 'octo/widget', permissions: { contents: 'write' } })).status).toBe(200);
	expect(world.github.tokenPermissions.at(-1)).toEqual({ contents: 'write' });
});

const tokenReadersPath = '.github/beepboop-token-readers.json';
const defaultBranchRef = 'refs/heads/main';
const dependencyUpdateActorId = 42;

function tokenRepositories(readers: string | null = '["octo/build"]') {
	const caller = world.github.create('octo/build', { 'README.md': 'Build repository' });
	const target = world.github.create('octo/dependency', {
		'README.md': 'Private dependency',
		...(readers === null ? {} : { [tokenReadersPath]: readers }),
	});
	target.private = true;
	return { caller, target };
}

async function crossRepositoryToken(caller: Repository, target: Repository, options: {
	event?: string;
	ref?: string;
	actorId?: number;
	headRepositoryId?: number | null;
	runEvent?: string;
	runAttempt?: number;
	body?: Record<string, unknown>;
} = {}) {
	const { event = 'push', ref = defaultBranchRef, actorId = ownerId, headRepositoryId, runEvent, runAttempt, body } =
		options;
	const sha = world.github.head(caller);
	const runId = 700 + caller.runs.length;
	caller.runs.push({
		id: runId,
		path: '.github/workflows/build.yml',
		event: runEvent ?? event,
		headSha: sha,
		headBranch: ref.startsWith('refs/heads/') ? ref.slice('refs/heads/'.length) : 'dependency-update',
		...(headRepositoryId === undefined ? {} : { headRepositoryId }),
		status: 'in_progress',
		conclusion: null,
		attempt: runAttempt ?? 1,
		title: 'Build',
		inputs: {},
	});
	const token = await world.runToken({ repository: caller, runId, sha, file: 'build.yml', ref, event, actorId });
	const response = await world.handle(
		new Request(`${origin}/api/workflow/token`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({ repository: target.name, ...body }),
		}),
	);
	const decoded = Schema.decodeUnknownSync(Schema.Struct({ token: Schema.optional(Schema.String) }))(
		await response.json(),
	);
	return { status: response.status, token: decoded.token };
}

function issuedTokenAuditTargets(): string[] {
	return world.db.sqlite.query<{ target: string }, []>("SELECT target FROM audit WHERE action='token.issued'")
		.all().map(row => row.target);
}

test.each(
	[
		['a merge push', 'push', defaultBranchRef, dependencyUpdateActorId],
		['a same-repository dependency PR', 'pull_request', 'refs/pull/42/merge', dependencyUpdateActorId],
		['an owner manual run', 'workflow_dispatch', defaultBranchRef, ownerId],
	] as const,
)('a cross-repository token scopes %s to the opted-in target', async (_, event, ref, actorId) => {
	const { caller, target } = tokenRepositories();
	const issued = await crossRepositoryToken(caller, target, { event, ref, actorId });
	expect(issued.status).toBe(200);
	expect(world.github.tokenPermissions.at(-1)).toEqual({ contents: 'read' });
	const token = defined(issued.token);
	const read = (repository: Repository) => world.github.handle(new Request(
		`https://api.github.com/repos/${repository.name}/contents/README.md`,
		{ headers: { Authorization: `Bearer ${token}` } },
	));
	expect((await read(target)).status).toBe(200);
	expect((await read(caller)).status).toBe(404);
	const audit = issuedTokenAuditTargets();
	expect(audit).toHaveLength(1);
	expect(audit[0]).toContain(caller.name);
	expect(audit[0]).toContain(target.name);
});

test('a cross-repository token accepts only contents read and refuses an action purpose', async () => {
	const { caller, target } = tokenRepositories();
	const read = { contents: 'read' };
	for (const body of [
		{ permissions: { contents: 'write' } },
		{ permissions: { contents: 'read', pull_requests: 'read' } },
		{ permissions: {} },
		{ permissions: read, purpose: 'publish-actions' },
	]) {
		expect(await crossRepositoryToken(caller, target, { body })).toEqual({ status: 403, token: undefined });
	}
	expect(issuedTokenAuditTargets()).toEqual([]);
	expect((await crossRepositoryToken(caller, target, { body: { permissions: read } })).status).toBe(200);
});

test('cross-repository tokens require the target to opt in on its installed default branch', async () => {
	const { caller, target } = tokenRepositories(null);
	const validReaders = JSON.stringify([caller.name]);
	target.refs.set('heads/opt-in', world.github.head(target));
	world.github.push(target, { [tokenReadersPath]: validReaders }, 'Allow a reader on a branch', 'opt-in');
	expect(await crossRepositoryToken(caller, target)).toEqual({ status: 403, token: undefined });
	for (const readers of ['["octo/unrelated"]', '{"readers":["octo/build"]}', '["octo/build", 42]']) {
		world.github.push(target, { [tokenReadersPath]: readers }, 'Set the reader list');
		expect(await crossRepositoryToken(caller, target)).toEqual({ status: 403, token: undefined });
	}
	const policy = world.github.push(
		target,
		{ [tokenReadersPath]: validReaders },
		'Allow the reader on the default branch',
	);
	const entry = defined(target.trees.get(policy.tree)?.get(tokenReadersPath));
	entry.mode = '120000';
	expect(await crossRepositoryToken(caller, target)).toEqual({ status: 403, token: undefined });
	entry.mode = '100644';
	world.github.uninstall(target);
	expect(await crossRepositoryToken(caller, target)).toEqual({ status: 403, token: undefined });
	expect(issuedTokenAuditTargets()).toEqual([]);
});

test('an installed target owned by another account cannot grant cross-repository access', async () => {
	const { caller } = tokenRepositories();
	const target = world.github.create('someone/dependency', { [tokenReadersPath]: JSON.stringify([caller.name]) });
	target.owner = { id: 73942376, login: 'someone' };
	expect(await crossRepositoryToken(caller, target)).toEqual({ status: 403, token: undefined });
	expect(issuedTokenAuditTargets()).toEqual([]);
});

test('forked PRs, ineligible refs and mismatched GitHub run metadata receive no cross-repository token', async () => {
	const { caller, target } = tokenRepositories();
	const fork = world.github.create('someone/build', {});
	const pr = { event: 'pull_request', ref: 'refs/pull/42/merge', actorId: dependencyUpdateActorId };
	for (const options of [
		{ ...pr, headRepositoryId: fork.id },
		{ ...pr, headRepositoryId: null },
		{ ...pr, event: 'pull_request_target' },
		{ ...pr, runEvent: 'push' },
		{ ...pr, runAttempt: 2 },
		{ event: 'push', ref: 'refs/heads/feature' },
		{ event: 'push', ref: 'refs/tags/v1.0.0' },
		{ event: 'workflow_dispatch', ref: 'refs/heads/feature' },
		{ event: 'workflow_dispatch', actorId: dependencyUpdateActorId },
	]) {
		expect(await crossRepositoryToken(caller, target, options)).toEqual({ status: 403, token: undefined });
	}
	expect(issuedTokenAuditTargets()).toEqual([]);
});

test('the token action always asks for the bot identity and parses its purpose', () => {
	expect(Result.getOrThrow(requestBody('token', { TOKEN_PURPOSE: 'publish-actions' }, 0))).toMatchObject({
		purpose: 'publish-actions',
		includeBotIdentity: true,
	});
	const refused = requestBody('token', { TOKEN_PURPOSE: 'publish-everything' }, 0);
	expect(Result.isFailure(refused) && refused.failure.message).toBe('Unknown token purpose publish-everything');
});

test('request cookies keep the first value of each name and skip pairs without a value', () => {
	const cookies = requestCookies(
		new Request(origin, { headers: { Cookie: 'first=1; second = 2 ; first=3; flag' } }),
	);
	expect([...cookies]).toEqual([['first', '1'], ['second', '2']]);
});

test('the application layer refuses an OWNER_ID that is not a positive integer', async () => {
	const exit = await Effect.runPromiseExit(
		Layer.build(applicationLayerFromUnparsedBindings({ ...world.env, OWNER_ID: 'octo' })).pipe(Effect.scoped),
	);
	expect(Exit.isFailure(exit) && String(exit.cause)).toContain('OWNER_ID must be a positive integer');
});

test('a login keeps only a well-formed CLI challenge', async () => {
	const challenge = 'c'.repeat(64);
	for (const [query, stored] of [[challenge, challenge], ['not-a-challenge', null]] as const) {
		world.db.sqlite.run("DELETE FROM ephemeral_documents WHERE kind='login-flow'");
		const login = await world.handle(new Request(`${origin}/auth/login?cli=${query}`));
		expect(login.status).toBe(302);
		const row = world.db.sqlite.query<{ document: string }, []>(
			"SELECT document FROM ephemeral_documents WHERE kind='login-flow'",
		).get();
		expect(
			Schema.decodeUnknownSync(Schema.fromJsonString(Schema.Struct({ cli: Schema.NullOr(Schema.String) })))(
				row?.document,
			),
		).toEqual({ cli: stored });
	}
});
