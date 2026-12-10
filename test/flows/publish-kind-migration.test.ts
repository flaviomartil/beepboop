import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, TestD1 } from '@root/test/support/d1.ts';
import { MemoryStorage } from '@root/test/support/do-storage.ts';
import { migrateStoredPublishKinds, publishKindMigrationMarkerKey } from '@/persistence/durable/publish-kind.ts';
import { decodeStoredLedger } from '@/publication/ledger.ts';

const migration = '0024_publish_kind.sql';
const ledger = (fields: Record<string, unknown>) => ({
	executionId: 'e',
	sourceSha: 's',
	records: [{
		purl: 'pkg:cargo/widget@1.0.0',
		id: 'pkg:cargo/widget',
		manager: 'cargo',
		name: 'widget',
		version: '1.0.0',
		manifest: 'Cargo.toml',
		required: true,
		dependencies: [],
		status: { state: 'planned' },
		attempts: [],
		...fields,
	}],
});

test('a stored ledger record with a reservation loads with its publish kind', () => {
	expect(decodeStoredLedger(ledger({ reservation: 'new' })).records[0]?.publishKind).toBe('new');
	expect(decodeStoredLedger(ledger({ reservation: 'new', publishKind: 'update' })).records[0]?.publishKind)
		.toBe('update');
	expect(decodeStoredLedger(ledger({})).records[0]).not.toHaveProperty('publishKind');
});

test('the coordinator rewrites stored reservations to publish kinds once', async () => {
	const storage = new MemoryStorage();
	await storage.put({
		'execution:a': { id: 'a', reservation: 'update' },
		'execution:b': { id: 'b', publishKind: 'new' },
		'ledger:a': ledger({ reservation: 'new' }),
	});
	await migrateStoredPublishKinds(storage, { execution: 'execution:', ledger: 'ledger:' });
	expect(await storage.get('execution:a')).toEqual({ id: 'a', publishKind: 'update' });
	expect(await storage.get('execution:b')).toEqual({ id: 'b', publishKind: 'new' });
	expect(await storage.get('ledger:a')).toEqual(ledger({ publishKind: 'new' }));
	expect(await storage.get(publishKindMigrationMarkerKey)).toBe(true);
	await storage.put('execution:c', { id: 'c', reservation: 'new' });
	await migrateStoredPublishKinds(storage, { execution: 'execution:', ledger: 'ledger:' });
	expect(await storage.get('execution:c')).toEqual({ id: 'c', reservation: 'new' });
});

test('the D1 migration renames reservation to publishKind in stored executions and deliveries', async () => {
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	await db.batch([
		db.prepare("INSERT INTO release_events(id,document,created_at) VALUES('release:1','{}',1)"),
		db.prepare('INSERT INTO repositories(id,name,document,updated_at) VALUES(1,?,?,1)').bind('octo/widget', '{}'),
		db.prepare("INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES('a',1,'ready',?,1)")
			.bind(JSON.stringify({ id: 'a', reservation: 'update' })),
		db.prepare("INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES('b',1,'ready',?,1)")
			.bind(JSON.stringify({ id: 'b' })),
		db.prepare(
			"INSERT INTO subscription_deliveries(id,event_id,repository_id,document,state,updated_at) VALUES('d','release:1',1,?,'pending',1)",
		).bind(JSON.stringify({ id: 'd', execution: { id: 'x', reservation: 'new' } })),
	]);
	db.sqlite.run(readFileSync(join(import.meta.dir, '../../packages/persistence/migrations', migration), 'utf8'));
	const documents = (table: string) =>
		db.sqlite.query<{ document: string }, []>(`SELECT document FROM ${table} ORDER BY id`).all().map(row =>
			JSON.parse(row.document)
		);
	expect(documents('executions')).toEqual([{ id: 'a', publishKind: 'update' }, { id: 'b' }]);
	expect(documents('subscription_deliveries')).toEqual([{ id: 'd', execution: { id: 'x', publishKind: 'new' } }]);
});

test('an empty coordinator writes no publish-kind marker', async () => {
	const storage = new MemoryStorage();
	await migrateStoredPublishKinds(storage, { execution: 'execution:', ledger: 'ledger:' });
	expect(await storage.get(publishKindMigrationMarkerKey)).toBeUndefined();
});
