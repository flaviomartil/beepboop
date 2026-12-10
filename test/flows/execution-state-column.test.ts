import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, TestD1 } from '@root/test/support/d1.ts';
import { Effect } from 'effect';
import { Store } from '@/automation/store.ts';
import { executionStates } from '@/domain/execution-states.ts';

const migration = '0025_known_execution_states.sql';
const migrationSql = readFileSync(join(import.meta.dir, '../../packages/persistence/migrations', migration), 'utf8');

test('the state migration knows exactly the execution states', () => {
	expect([...migrationSql.matchAll(/'([a-z-]+)'/g)].map(match => match[1]).slice(1)).toEqual([...executionStates]);
});

test('the D1 migration maps a legacy execution state to uncertain and keeps known states', async () => {
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	await db.batch([
		db.prepare('INSERT INTO repositories(id,name,document,updated_at) VALUES(1,?,?,1)').bind('octo/widget', '{}'),
		db.prepare("INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES('a',1,'promoting','{}',1)"),
		db.prepare("INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES('b',1,'verifying','{}',1)"),
	]);
	db.sqlite.run(migrationSql);
	expect(db.sqlite.query('SELECT id, state FROM executions ORDER BY id').all()).toEqual([
		{ id: 'a', state: 'uncertain' },
		{ id: 'b', state: 'verifying' },
	]);
});

test('an unreadable unnormalized execution keeps a known state in the projection', async () => {
	const db = new TestD1();
	await db.batch([
		db.prepare('INSERT INTO repositories(id,name,document,updated_at) VALUES(1,?,?,1)').bind('octo/widget', '{}'),
		db.prepare(
			"INSERT INTO executions(id,repository_id,state,document,updated_at,revision) VALUES('a',1,'promoting','{\"id\":\"a\"}',1,1)",
		),
	]);
	expect(await Effect.runPromise(new Store(db).backfillExecutions())).toBe(1);
	expect(db.sqlite.query('SELECT state, state_version FROM executions').all()).toEqual([
		{ state: 'uncertain', state_version: 1 },
	]);
});
