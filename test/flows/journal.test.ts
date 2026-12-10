import { expect, spyOn, test } from 'bun:test';
import { runAction } from '@root/test/support/actions.ts';
import { call, cliTransport, discoveredWidget } from '@root/test/support/client.ts';
import { executionIdOf } from '@root/test/support/execution-ids.ts';
import { botId } from '@root/test/support/github.ts';
import { bearer, text } from '@root/test/support/http.ts';
import { packedRelease } from '@root/test/support/packed-release.ts';
import { loggedErrors } from '@root/test/support/process.ts';
import { approveRelease, prepareRelease } from '@root/test/support/releases.ts';
import { passChecks } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Schema, Struct } from 'effect';
import { Store } from '@/automation/store.ts';
import { routes } from '@/contract/routes.ts';
import type { Contract, Decoded, Encoded, ValidationContext } from '@/kernel/schema/structs.ts';
import {
	decodeSync,
	looseStruct,
	mapped,
	mutableArray,
	mutableStruct,
	refined,
	safeDecode,
	schemaIssues,
	strictStruct,
	withValidation,
} from '@/kernel/schema/structs.ts';

let world: World;
eachWorld(created => {
	world = created;
});

function errors() {
	const logged = loggedErrors();
	return {
		events: () =>
			logged.events().filter(line =>
				safeDecode(mutableStruct({ event: Schema.String }), line).data?.event !== 'request.failed'
			),
	};
}

const changeRows = mutableArray(mutableStruct({ entity: Schema.String, id: Schema.String, revision: Schema.Finite }));

test('a D1 outage keeps the outbox, and the next alarm projects it', async () => {
	const token = await world.cliSession();
	const repository = await discoveredWidget(world, token);
	const send = cliTransport(world, token);
	const plan = await call(routes.releasesPlan, { repositoryId: repository.id, stream: 'main', version: '1.1.0' }, send);

	let projectionUnavailable = true;
	const batch = world.db.batch.bind(world.db);
	spyOn(world.db, 'batch').mockImplementation(statements => {
		const projects = statements.some(statement =>
			'sql' in statement && typeof statement.sql === 'string'
			&& /^INSERT INTO (executions|release_sets|releases)\b/.test(statement.sql)
		);
		return projectionUnavailable && projects
			? Promise.reject(new Error('D1_ERROR: Network connection lost.'))
			: batch(statements);
	});
	const logged = errors();
	const prepared = await call(
		routes.releasesPrepare,
		{ repositoryId: repository.id, stream: 'main', version: '1.1.0', sourceSha: plan.sourceSha, planId: plan.planId },
		send,
	);
	expect(prepared.state).toBe('ready');
	expect(await call(routes.executionsList, {}, send)).toEqual([]);
	const journal = world.coordinators.instance(String(repository.id)).storage;
	const outbox = [...journal.snapshot().keys()].filter(key => key.startsWith('outbox:'));
	expect(outbox.length).toBe(1);
	expect(journal.alarm).toBe(Date.now() + 10_000);
	expect(logged.events()).toEqual([
		expect.objectContaining({ event: 'projection.failed', error: 'D1_ERROR: Network connection lost.' }),
	]);

	projectionUnavailable = false;
	await world.wait(10_000);
	expect((await call(routes.executionsList, {}, send)).map(execution => execution.id)).toEqual([prepared.id]);
	expect([...journal.snapshot().keys()].filter(key => key.startsWith('outbox:'))).toEqual([]);
	const changes = decodeSync(
		changeRows,
		(await world.db.prepare('SELECT entity, id, revision FROM changes ORDER BY seq').all()).results,
	);
	expect(changes).toEqual([{ entity: 'execution', id: prepared.id, revision: 1 }]);
});

test('the change feed stays empty until something changes, and reindex rebuilds a lost projection', async () => {
	const token = await world.cliSession();
	const repository = await discoveredWidget(world, token);
	const send = cliTransport(world, token);
	expect(await call(routes.changes, { since: 0 }, send)).toEqual({ cursor: 0, changes: [] });

	const { prepared } = await prepareRelease(bearer(world, token), {
		repositoryId: repository.id,
		stream: 'main',
		version: '1.1.0',
	});
	const preparedId = executionIdOf(text(prepared.body, 'id'));
	const first = await call(routes.changes, { since: 0, repositoryId: repository.id }, send);
	expect(first.changes.map(entry => [entry.entity, entry.id])).toEqual([['execution', preparedId]]);
	world.db.reset();
	expect(await call(routes.changes, { since: first.cursor }, send)).toEqual({ cursor: first.cursor, changes: [] });
	expect(world.db.queries.filter(query => query.sql.includes('FROM changes')).length).toBe(1);
	expect(await call(routes.changes, { since: 0, repositoryId: repository.id + 1 }, send)).toEqual({
		cursor: 0,
		changes: [],
	});

	await world.db.prepare('DELETE FROM executions').run();
	expect(await call(routes.executionsList, {}, send)).toEqual([]);
	await world.elevate();
	expect(await call(routes.adminReindex, { proof: 'proof' }, send)).toEqual({ queued: 1 });
	expect((await call(routes.executionsList, {}, send)).map(entry => entry.id)).toEqual([preparedId]);
	const rebuilt = await call(routes.changes, { since: first.cursor }, send);
	expect(rebuilt.changes.map(entry => [entry.entity, entry.id, entry.revision])).toEqual([
		['execution', preparedId, 2],
	]);
});

test('a Beepboop-dispatched run gets a token while D1 holds no rows', async () => {
	const token = await world.cliSession();
	const repository = await discoveredWidget(world, token);
	const api = bearer(world, token);
	await prepareRelease(api, { repositoryId: repository.id, stream: 'main', version: '1.1.0' });
	await world.wait(20_000);
	const [pull] = repository.pulls;
	if (!pull) throw new Error('No version PR');
	const merged = world.github.merge(repository, pull.number);
	passChecks(repository, merged.sha);
	await world.push(repository);
	await world.wait(1_000);
	const { releaseExecution } = await approveRelease(api, merged.sha);
	await world.wait(16_000);
	const run = repository.runs.at(-1);
	if (!run) throw new Error('No dispatched run');

	for (const table of ['executions', 'repositories', 'release_events', 'changes']) {
		await world.db.prepare(`DELETE FROM ${table}`).run();
	}
	world.db.reset();
	const issued = await runAction(
		world,
		'token',
		{ repository, runId: run.id, sha: run.headSha, file: 'publish.yml', actorId: botId },
		{ EXECUTION_ID: releaseExecution.id, PERMISSIONS: '{"contents":"write"}' },
	);
	expect(issued.outputs.token).toStartWith('ghs_');
	expect(world.db.queries.filter(query => !query.writes)).toEqual([]);
});

test('an outage retries in the inbox for eight attempts, and other failures dead-letter at once', async () => {
	const token = await world.cliSession();
	const repository = await discoveredWidget(world, token);
	const send = cliTransport(world, token);
	const storage = world.coordinators.instance(String(repository.id)).storage;
	const inbox = () => [...storage.snapshot()].filter(([key]) => key.startsWith('inbox'));
	const github = (request: Request) => world.github.handle(request);
	const outage = () => {
		throw new TypeError('Connection reset by peer');
	};

	const docs = world.github.push(repository, { 'README.md': '# widget\n\nDocs.\n' }, 'Document the widget');
	world.network.serve('api.github.com', outage);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(1_000);
	expect(inbox().map(([, entry]) => entry)).toEqual([expect.objectContaining({ attempts: 1 })]);
	world.network.serve('api.github.com', github);
	await world.wait(60_000);
	expect(inbox()).toEqual([]);
	expect((await call(routes.repositoriesList, {}, send)).map(entry => entry.sha)).toEqual([docs.sha]);

	world.network.serve('api.github.com', outage);
	await world.push(repository, '00000000-0000-4000-8000-00000000dead');
	await world.wait(60_000 * 2 ** 8);
	expect(inbox().map(([key, entry]) => [key, decodeSync(looseStruct({ attempts: Schema.Finite }), entry).attempts]))
		.toEqual([
			['inbox-dead:00000000-0000-4000-8000-00000000dead', 8],
		]);

	world.network.serve('api.github.com', github);
	world.github.suspend();
	await world.push(repository, '00000000-0000-4000-8000-0000000000ff');
	await world.wait(1_000);
	const logged = errors();
	world.db.failWrites = new Error('D1_ERROR: Network connection lost.');
	await world.push(repository, '00000000-0000-4000-8000-0000000000fe');
	await world.wait(1_000);
	world.db.failWrites = undefined;
	expect(logged.events()).toEqual([expect.objectContaining({
		event: 'inbox.audit-failed',
		target: expect.stringContaining('00000000-0000-4000-8000-0000000000fe: push after 1 attempts'),
		error: 'D1_ERROR: Network connection lost.',
	})]);
	expect(inbox().map(([key, entry]) => [key, decodeSync(looseStruct({ attempts: Schema.Finite }), entry).attempts]))
		.toEqual([
			['inbox-dead:00000000-0000-4000-8000-0000000000fe', 1],
			['inbox-dead:00000000-0000-4000-8000-0000000000ff', 1],
			['inbox-dead:00000000-0000-4000-8000-00000000dead', 8],
		]);
	const dead = await world.db.prepare('SELECT target FROM audit WHERE action=? ORDER BY created_at').bind('inbox.dead')
		.all();
	expect(decodeSync(mutableArray(mutableStruct({ target: Schema.String })), dead.results).map(row => row.target))
		.toEqual([
			'00000000-0000-4000-8000-00000000dead: push after 8 attempts: GitHub unreachable on GET /repos/octo/widget/installation: Connection reset by peer',
			'00000000-0000-4000-8000-0000000000ff: push after 1 attempts: GitHub HTTP 403 on POST /app/installations/77/access_tokens: This installation has been suspended',
		]);
});

test('a poisoned execution is quarantined while the rest of the journal advances', async () => {
	const token = await world.cliSession();
	const repository = await discoveredWidget(world, token);
	const send = cliTransport(world, token);
	const { prepared } = await prepareRelease(bearer(world, token), {
		repositoryId: repository.id,
		stream: 'main',
		version: '1.1.0',
	});
	const journal = world.coordinators.instance(String(repository.id)).storage;
	await journal.put('execution:poisoned', { id: 'poisoned', repositoryId: repository.id, state: 'exploded' });

	await world.wait(20_000);
	expect(repository.pulls.length).toBe(1);
	const listed = await call(routes.executionsList, {}, send);
	expect(listed.map(execution => [execution.id, execution.state])).toEqual([[
		executionIdOf(text(prepared.body, 'id')),
		'succeeded',
	]]);
	expect(journal.snapshot().get('quarantine:poisoned')).toEqual({
		error: expect.stringContaining('at ["state"]'),
		at: Date.parse('2026-11-04T09:00:15.000Z'),
	});
	const audit = await world.db.prepare('SELECT target FROM audit WHERE action=?').bind('execution.quarantined').all();
	expect(
		decodeSync(mutableArray(mutableStruct({ target: Schema.String })), audit.results).map(row =>
			row.target.split(':')[0]
		),
	).toEqual([
		'poisoned',
	]);

	await journal.put('execution:unaudited', { id: 'unaudited', repositoryId: repository.id, state: 'exploded' });
	const logged = errors();
	world.db.failWrites = new Error('D1_ERROR: Network connection lost.');
	await world.coordinator(repository).wake();
	await world.wait(1_000);
	world.db.failWrites = undefined;
	expect(journal.snapshot().has('quarantine:unaudited')).toBe(true);
	expect(logged.events()).toEqual([expect.objectContaining({
		event: 'quarantine.audit-failed',
		target: expect.stringMatching(/^unaudited: /),
		error: 'D1_ERROR: Network connection lost.',
	})]);
});

test('packed refs complete from the journal after the execution row is gone', async () => {
	let seen = -1;
	const { releaseExecutionId } = await packedRelease(world, async () => {
		await world.db.prepare('DELETE FROM executions').run();
		seen = decodeSync(
			mutableStruct({ n: Schema.Finite }),
			(await world.db.prepare('SELECT COUNT(*) AS n FROM executions').all()).results[0],
		).n;
	});
	expect(seen).toBe(0);
	const restored = decodeSync(
		mutableStruct({ document: Schema.String }),
		await world.db.prepare('SELECT document FROM executions WHERE id=?').bind(releaseExecutionId).first(),
	);
	const publication = decodeSync(
		mutableStruct({
			publications: mutableArray(mutableStruct({ id: Schema.String, outcome: Schema.String })),
		}),
		JSON.parse(restored.document),
	);
	expect(publication.publications.some(entry => entry.id === 'refs:release' && entry.outcome === 'succeeded')).toBe(
		true,
	);
}, 30_000);

test('reindex preserves a quarantined unreadable execution without blocking healthy rows or later release batches', async () => {
	const { repository, releaseExecutionId } = await packedRelease(world);
	const coordinator = world.coordinator(repository),
		storage = world.coordinators.instance(String(repository.id)).storage;
	const source = await coordinator.execution(releaseExecutionId);
	if (!source) throw new Error('Missing completed execution');
	const corrupt = { id: '000-poisoned', repositoryId: repository.id, state: 'failed', updatedAt: 1 };
	await storage.put('execution:000-poisoned', corrupt);
	await storage.put('quarantine:000-poisoned', { error: 'Invalid execution', at: 1 });
	for (let i = 0; i < 65; i++) await storage.put(`execution:healthy-${i}`, { ...source, id: `healthy-${i}` });
	await world.db.prepare('DELETE FROM executions').run();
	await world.db.prepare('DELETE FROM releases').run();
	for (let attempt = 0; attempt < 2; attempt++) {
		await coordinator.reindex(repository.id);
		const rows = await world.db.prepare('SELECT id,document,state,state_version FROM executions').all();
		expect(rows.results).toHaveLength(68);
		expect(rows.results).toContainEqual({
			id: '000-poisoned',
			document: JSON.stringify(corrupt),
			state: 'failed',
			state_version: 1,
		});
		const releases = await world.db.prepare('SELECT id FROM releases').all();
		expect(releases.results).toHaveLength(1);
		expect([...storage.snapshot().keys()].filter(key => key.startsWith('outbox:'))).toEqual([]);
		const listed = await Effect.runPromise(new Store(world.db).readExecutions());
		expect(listed.filter(row => row.kind === 'readable')).toHaveLength(67);
		expect(listed.filter(row => row.kind === 'unreadable').map(row => row.id)).toEqual(['000-poisoned']);
		expect(await storage.get('execution:000-poisoned')).toEqual(corrupt);
	}
});
