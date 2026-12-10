import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, migrationsDirectory, TestD1 } from '@root/test/support/d1.ts';
import { Effect } from 'effect';
import { EphemeralDocumentStore } from '@/auth/adapters/d1/ephemeral-documents.ts';
import { AuditStore } from '@/persistence/d1/audit.ts';

const now = Date.now();
const later = now + 600_000;
const event = JSON.stringify({ id: 'release:1' });
const flow = JSON.stringify({ state: 'state', verifier: 'verifier', cli: null, return: '/' });
const approval = JSON.stringify({ subject: 'admin' });

const deployedWrites: { sql: string; values: (string | number)[] }[] = [
	{
		sql: 'INSERT INTO ephemeral_documents(id,kind,document,expires_at) VALUES(?,?,?,?)',
		values: ['flow-1', 'login-flow', flow, later],
	},
	{
		sql:
			'INSERT INTO authenticators(id,subject,document) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM authenticators WHERE subject=?)',
		values: ['key-1', 'admin', '{}', 'admin'],
	},
	{ sql: 'INSERT INTO authenticators(id,subject,document) VALUES(?,?,?)', values: ['key-2', 'admin', '{}'] },
	{ sql: 'INSERT INTO cli_sessions(id,subject,created_at) VALUES(?,?,?)', values: ['cli-1', 'admin', now] },
	{
		sql: 'INSERT OR IGNORE INTO ephemeral_documents(id,kind,document,expires_at) VALUES(?,?,?,?)',
		values: ['cli-approval:1', 'cli-approval', approval, later],
	},
	{
		sql:
			'INSERT INTO notification_destinations (id, name, kind, credential, subscribe_new, enabled, created_at) VALUES (?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name, kind=excluded.kind, credential=excluded.credential, subscribe_new=excluded.subscribe_new, enabled=excluded.enabled',
		values: ['destination-1', 'Releases', 'http', 'release-hook', 1, 1, now],
	},
	{
		sql:
			'INSERT OR IGNORE INTO notification_subscriptions (destination_id, registry, name) SELECT id, ?, ? FROM notification_destinations WHERE id=?',
		values: ['npm', 'widget', 'destination-1'],
	},
	{
		sql:
			'INSERT OR IGNORE INTO notification_subscriptions (destination_id, registry, name) SELECT id, ?, ? FROM notification_destinations WHERE enabled=1 AND subscribe_new=1',
		values: ['npm', 'gadget'],
	},
	{
		sql:
			"INSERT OR IGNORE INTO notification_deliveries (id, event_id, destination_id, document, state, attempts, updated_at) SELECT ? || ':' || d.id, ?, d.id, ?, 'pending', 0, ? FROM notification_destinations d JOIN notification_subscriptions s ON s.destination_id = d.id WHERE d.enabled=1 AND s.registry=? AND s.name=?",
		values: ['package:npm:widget@1.0.0', 'package:npm:widget@1.0.0', '{}', now, 'npm', 'widget'],
	},
	{
		sql: 'INSERT OR IGNORE INTO watched_packages (registry, name, manual, added_at) VALUES (?, ?, ?, ?)',
		values: ['npm', 'widget', 1, now],
	},
	{ sql: 'INSERT OR IGNORE INTO schedules(id,last_tick) VALUES(?,?)', values: ['schedule-1', now] },
	{
		sql:
			'INSERT INTO setup_documents(repository_id,document) VALUES(?,?) ON CONFLICT(repository_id) DO UPDATE SET document=excluded.document',
		values: [42, '{}'],
	},
	{
		sql:
			'INSERT INTO repositories(id,name,document,updated_at,added_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,document=excluded.document,updated_at=excluded.updated_at',
		values: [42, 'octo/widget', '{}', now, now],
	},
	{
		sql:
			'INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state,document=excluded.document,updated_at=excluded.updated_at WHERE excluded.updated_at>=executions.updated_at',
		values: ['execution-1', 42, 'ready', '{}', now],
	},
	{
		sql: 'INSERT OR IGNORE INTO release_events(id,document,created_at) VALUES(?,?,?)',
		values: ['release:1', event, now],
	},
	{
		sql:
			"INSERT OR IGNORE INTO subscription_deliveries(id,event_id,repository_id,document,state,updated_at) SELECT ?,?,?,?,'pending',? WHERE EXISTS (SELECT 1 FROM release_events WHERE id=? AND document=?)",
		values: ['delivery-1', 'release:1', 42, '{}', now, 'release:1', event],
	},
	{
		sql: 'INSERT INTO audit(id,actor,action,target,created_at) VALUES(?,?,?,?,?)',
		values: ['audit-1', 'admin', 'release.prepare', 'execution-1', now],
	},
	{
		sql: 'INSERT INTO credentials(alias,version,key_id,ciphertext,iv,active,created_at) VALUES(?,?,?,?,?,1,?)',
		values: ['release-hook', 1, 'v1', 'sealed', 'iv', now],
	},
	{
		sql:
			'INSERT INTO grants(id,alias,repository_id,document) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET alias=excluded.alias,repository_id=excluded.repository_id,document=excluded.document',
		values: ['grant-1', 'release-hook', 42, '{}'],
	},
	{
		sql:
			'INSERT INTO secret_deliveries(grant_id,version,state,updated_at) VALUES(?,?,?,?) ON CONFLICT(grant_id,version) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at',
		values: ['grant-1', 1, 'delivered', now],
	},
	{
		sql: 'INSERT OR IGNORE INTO winget_submissions(id,package,version,document,updated_at) VALUES(?,?,?,?,?)',
		values: ['submission-1', 'Octo.Widget', '1.0.0', '{}', now],
	},
	{ sql: 'INSERT OR IGNORE INTO winget_watches(repository_id,since) VALUES(?,?)', values: [42, now] },
];

test('the deployed Worker keeps writing after every migration, and this version reads its rows', async () => {
	const db = new TestD1();
	for (const write of deployedWrites) {
		const result = await db.prepare(write.sql).bind(...write.values).run();
		expect({ sql: write.sql, changes: result.meta.changes }).toEqual({ sql: write.sql, changes: 1 });
	}

	const sessions = new EphemeralDocumentStore(db);
	expect(await Effect.runPromise(sessions.take('login-flow', 'flow-1'))).toEqual({
		state: 'state',
		verifier: 'verifier',
		cliChallenge: null,
		return: '/',
	});
	expect(await Effect.runPromise(sessions.take('cli-approval', 'cli-approval:1'))).toEqual(JSON.parse(approval));
	expect(await Effect.runPromise(new AuditStore(db).recent())).toEqual([
		{
			id: 'audit-1',
			actor: { kind: 'admin', subject: 'admin' },
			action: 'execution.prepare',
			target: 'execution-1',
			createdAt: now,
		},
	]);
});

test('ephemeral documents keep their kind, drop kindless rows and lose the CLI approval id prefix', async () => {
	const migration = '0027_ephemeral_document_kinds.sql';
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	const challenge = 'a'.repeat(64);
	for (
		const [id, kind, document] of [
			['kindless', null, approval],
			[`cli-approval:${challenge}`, 'cli-approval', approval],
			['flow-2', 'login-flow', JSON.stringify({ state: 's', verifier: 'v', cli: challenge, return: '/' })],
		] as const
	) {
		db.sqlite.run('INSERT INTO sessions(id,kind,document,expires_at) VALUES(?,?,?,?)', [id, kind, document, later]);
	}
	for (const action of ['credential.access', 'credential.revoke']) {
		db.sqlite.run('INSERT INTO audit(id,actor,action,target,created_at) VALUES(?,?,?,?,?)', [
			action,
			'admin',
			action,
			'x',
			now,
		]);
	}
	db.sqlite.run(readFileSync(join(migrationsDirectory, migration), 'utf8'));
	expect(db.sqlite.query('SELECT kind, id FROM sessions ORDER BY id').all()).toEqual([
		{ kind: 'cli-approval', id: challenge },
		{ kind: 'login-flow', id: 'flow-2' },
	]);
	for (const later of migrationFiles().filter(file => file > migration)) {
		db.sqlite.run(readFileSync(join(migrationsDirectory, later), 'utf8'));
	}
	const sessions = new EphemeralDocumentStore(db);
	expect(await Effect.runPromise(sessions.take('cli-approval', challenge))).toEqual({ subject: 'admin' });
	expect(await Effect.runPromise(sessions.take('login-flow', 'flow-2'))).toEqual({
		state: 's',
		verifier: 'v',
		cliChallenge: challenge,
		return: '/',
	});
	expect(db.sqlite.query('SELECT action FROM audit ORDER BY action').all()).toEqual([
		{ action: 'credential.reveal' },
		{ action: 'grant.revoke' },
	]);
});

test('stored audit actions on executions take the execution prefix and the hook and WinGet actions their route names', () => {
	const migration = '0032_execution_audit_actions.sql';
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	const renamed = {
		'release.backfill': 'execution.backfill',
		'release.checks.rerun': 'execution.checks.rerun',
		'release.checks.skip': 'execution.checks.skip',
		'release.prepare': 'execution.prepare',
		'release.prepare-set': 'execution.prepare-set',
		'release.prepared': 'execution.prepared',
		'release.publish': 'execution.publish',
		'release.push': 'execution.push',
		'release.push.failed': 'execution.push.failed',
		'release.start': 'execution.start',
		'release.start-set': 'execution.start-set',
		'hooks.prepare': 'hooks.update',
		'winget.request': 'winget.submit',
		'execution.cancel': 'execution.cancel',
		'winget.submit': 'winget.submit',
	};
	for (const action of Object.keys(renamed)) {
		db.sqlite.run('INSERT INTO audit(id,actor,action,target,created_at) VALUES(?,?,?,?,?)', [
			action,
			'admin',
			action,
			'x',
			now,
		]);
	}
	db.sqlite.run(readFileSync(join(migrationsDirectory, migration), 'utf8'));
	expect(db.sqlite.query('SELECT id, action FROM audit ORDER BY id').all()).toEqual(
		Object.entries(renamed).sort(([left], [right]) => left < right ? -1 : 1).map(([id, action]) => ({ id, action })),
	);
});

test('stored run actors name their attempt runAttempt', () => {
	const migration = '0033_audit_actor_run_attempt.sql';
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	const rows = [
		['run-attempt', 'run:12:7:2', '{"kind":"run","runId":7,"repositoryId":12,"attempt":2}'],
		['run-short', 'run:7', '{"kind":"run","runId":7}'],
		['admin', 'octo', '{"kind":"admin","subject":"octo"}'],
		['untyped', 'octo', null],
	] as const;
	for (const [id, actor, json] of rows) {
		db.sqlite.run('INSERT INTO audit(id,actor,actor_json,action,target,created_at) VALUES(?,?,?,?,?,?)', [
			id,
			actor,
			json,
			'credential.reveal',
			'x',
			now,
		]);
	}
	db.sqlite.run(readFileSync(join(migrationsDirectory, migration), 'utf8'));
	expect(db.sqlite.query('SELECT id, actor_json FROM audit ORDER BY id').all()).toEqual([
		{ id: 'admin', actor_json: '{"kind":"admin","subject":"octo"}' },
		{ id: 'run-attempt', actor_json: '{"kind":"run","runId":7,"repositoryId":12,"runAttempt":2}' },
		{ id: 'run-short', actor_json: '{"kind":"run","runId":7}' },
		{ id: 'untyped', actor_json: null },
	]);
});
