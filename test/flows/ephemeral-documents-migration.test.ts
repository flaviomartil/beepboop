import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, migrationsDirectory, TestD1 } from '@root/test/support/d1.ts';
import { Effect } from 'effect';
import { EphemeralDocumentStore } from '@/auth/adapters/d1/ephemeral-documents.ts';

const migration = '0035_ephemeral_documents.sql';

test('the D1 migration keeps each stored ephemeral document under the ephemeral_documents table', async () => {
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	const later = Date.now() + 600_000;
	db.sqlite.run('INSERT INTO sessions(id,kind,document,expires_at) VALUES(?,?,?,?)', [
		'a'.repeat(64),
		'cli-approval',
		JSON.stringify({ subject: 'admin' }),
		later,
	]);
	db.sqlite.run(readFileSync(join(migrationsDirectory, migration), 'utf8'));
	const store = new EphemeralDocumentStore(db);
	expect(await Effect.runPromise(store.take('cli-approval', 'a'.repeat(64)))).toEqual({ subject: 'admin' });
	expect(db.sqlite.query("SELECT name FROM sqlite_master WHERE name IN ('sessions','sessions_expiry')").all())
		.toEqual([]);
	expect(db.sqlite.query("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='ephemeral_documents'").all())
		.toContainEqual({ name: 'ephemeral_documents_expiry' });
});
