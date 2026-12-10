import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, TestD1 } from '@root/test/support/d1.ts';
import { MemoryStorage } from '@root/test/support/do-storage.ts';
import { storedWithDistTags } from '@/persistence/codecs/dist-tag.ts';
import { distTagMigrationMarkerKey, migrateStoredDistTags } from '@/persistence/durable/dist-tag.ts';
import { decodeStoredLedger } from '@/publication/ledger.ts';

const migration = '0026_dist_tag.sql';
const before = {
	id: 'pkg:npm/widget',
	manager: 'npm',
	name: 'widget',
	version: '1.0.0',
	outcome: 'succeeded',
	channel: 'next',
};
const after = {
	id: 'pkg:npm/widget',
	manager: 'npm',
	name: 'widget',
	version: '1.0.0',
	outcome: 'succeeded',
	distTag: 'next',
};
const stored = (publication: object) => ({
	id: 'e',
	configuration: { streams: { main: { channels: { stable: 'latest', prerelease: 'next' } } } },
	inventory: { channels: [{ destination: 'aur', name: 'widget-bin', manifest: 'PKGBUILD' }] },
	publications: [publication],
	release: { publications: [publication] },
	packageTags: [{ prefix: 'v', probes: [{ reference: 'pkg:npm/widget', publication }] }],
});

test('stored publications rename channel to distTag and leave release channels alone', () => {
	expect(storedWithDistTags(stored(before))).toEqual(stored(after));
	expect(storedWithDistTags({ ...before, distTag: 'beta' })).toEqual({ ...after, distTag: 'beta' });
});

test('a stored ledger record with a channel loads with its distTag', () => {
	const record = {
		purl: 'pkg:npm/widget@1.0.0',
		id: 'pkg:npm/widget',
		manager: 'npm',
		name: 'widget',
		version: '1.0.0',
		manifest: 'package.json',
		required: true,
		dependencies: [],
		channel: 'next',
		status: { state: 'planned' },
		attempts: [],
	};
	const [loaded] = decodeStoredLedger({ executionId: 'e', sourceSha: 's', records: [record] }).records;
	expect([loaded?.distTag, loaded && 'channel' in loaded]).toEqual(['next', false]);
});

test('the coordinator rewrites stored publication channels once', async () => {
	const storage = new MemoryStorage();
	await storage.put({ 'execution:e': stored(before), 'release:r': { release: { publications: [before] } } });
	await migrateStoredDistTags(storage, ['execution:', 'release:']);
	expect(await storage.get('execution:e')).toEqual(stored(after));
	expect(await storage.get('release:r')).toEqual({ release: { publications: [after] } });
	expect(await storage.get(distTagMigrationMarkerKey)).toBe(true);
});

test('the D1 migration renames channel to distTag in executions, release events and deliveries', async () => {
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	await db.batch([
		db.prepare("INSERT INTO release_events(id,document,created_at) VALUES('r',?,1)").bind(
			JSON.stringify({ id: 'r', release: { publications: [before] } }),
		),
		db.prepare('INSERT INTO repositories(id,name,document,updated_at) VALUES(1,?,?,1)').bind('octo/widget', '{}'),
		db.prepare("INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES('e',1,'succeeded',?,1)")
			.bind(JSON.stringify(stored(before))),
		db.prepare(
			"INSERT INTO subscription_deliveries(id,event_id,repository_id,document,state,updated_at) VALUES('d','r',1,?,'pending',1)",
		).bind(JSON.stringify({ id: 'd', execution: stored(before) })),
	]);
	db.sqlite.run(readFileSync(join(import.meta.dir, '../../packages/persistence/migrations', migration), 'utf8'));
	const document = (table: string) =>
		JSON.parse(String(db.sqlite.query<{ document: string }, []>(`SELECT document FROM ${table}`).get()?.document));
	expect(document('executions')).toEqual(stored(after));
	expect(document('release_events')).toEqual({ id: 'r', release: { publications: [after] } });
	expect(document('subscription_deliveries')).toEqual({ id: 'd', execution: stored(after) });
});

test('an empty coordinator writes no dist-tag marker', async () => {
	const storage = new MemoryStorage();
	await migrateStoredDistTags(storage, ['execution:', 'release:']);
	expect(await storage.get(distTagMigrationMarkerKey)).toBeUndefined();
});
