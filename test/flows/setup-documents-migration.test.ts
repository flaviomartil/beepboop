import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, migrationsDirectory, TestD1 } from '@root/test/support/d1.ts';
import { Effect } from 'effect';
import { SetupDocumentStore } from '@/persistence/d1/setup-documents.ts';

const migration = '0034_setup_documents.sql';

test('the D1 migration keeps each stored setup document under the setup_documents table', async () => {
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	const document = JSON.stringify({ url: 'https://github.com/octo/widget/pull/1', head: 'a'.repeat(40) });
	await db.prepare('INSERT INTO onboarding(repository_id,document) VALUES(?,?)').bind(42, document).run();
	db.sqlite.run(readFileSync(join(migrationsDirectory, migration), 'utf8'));
	const store = new SetupDocumentStore(db);
	expect(await Effect.runPromise(store.document(42))).toBe(document);
	await Effect.runPromise(store.save(7, { url: 'https://github.com/octo/tool/pull/2' }));
	expect(await Effect.runPromise(store.document(7))).toBe(
		JSON.stringify({ url: 'https://github.com/octo/tool/pull/2' }),
	);
	expect(db.sqlite.query("SELECT name FROM sqlite_master WHERE type='table' AND name='onboarding'").all()).toEqual([]);
});

test('deleting a setup document removes only that repository document', async () => {
	const store = new SetupDocumentStore(new TestD1(migrationFiles()));
	await Effect.runPromise(store.save(1, { url: 'https://github.com/octo/widget/pull/1' }));
	await Effect.runPromise(store.save(2, { url: 'https://github.com/octo/tool/pull/2' }));
	await Effect.runPromise(store.delete(1));
	await Effect.runPromise(store.delete(3));
	expect(await Effect.runPromise(store.document(1))).toBeUndefined();
	expect(await Effect.runPromise(store.document(2))).toBe(
		JSON.stringify({ url: 'https://github.com/octo/tool/pull/2' }),
	);
});
