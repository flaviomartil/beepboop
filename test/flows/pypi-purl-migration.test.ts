import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, TestD1 } from '@root/test/support/d1.ts';
import { MemoryStorage } from '@root/test/support/do-storage.ts';
import { widgetConfiguration } from '@root/test/support/repositories.ts';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import { matchesPackage, packageId, releaseIdentity, selectorKey } from '@/domain/package-identity.ts';
import { purl } from '@/domain/purl/index.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';
import { storedHasLegacyPypiPurls, storedWithPypiPurls } from '@/persistence/codecs/pypi-purl.ts';
import { migrateStoredPypiPurls, pypiPurlMigrationMarkerKey } from '@/persistence/durable/pypi-purl.ts';
import { decodeExecutionV1 } from '@/release/adapters/codecs/execution-v1.ts';

const migration = '0028_pypi_purl.sql';
const discovered = {
	manager: 'pypi',
	name: 'lint-py',
	version: '1.0.0',
	identity: { type: 'pypi', name: 'lint-py', version: '1.0.0' },
} as const;
const qualifiedLegacy = 'pkg:generic/pypi/Lint_Py?file_name=Lint_Py.whl';
const qualifiedCurrent = 'pkg:pypi/lint-py?file_name=Lint_Py.whl';
const versionedLegacy = 'pkg:generic/pypi/Lint_Py@1.0.0RC1?file_name=Lint_Py-1.0.0RC1.whl#Wheel_Data/METADATA';
const versionedCurrent = 'pkg:pypi/lint-py@1.0.0rc1?file_name=Lint_Py-1.0.0RC1.whl#Wheel_Data/METADATA';
const subpathLegacy = 'pkg:generic/pypi/Lint_Py#Wheel_Data/METADATA';
const subpathCurrent = 'pkg:pypi/lint-py#Wheel_Data/METADATA';

const legacy = {
	id: 'pkg:generic/pypi/Lint_Py',
	release: 'pkg:generic/pypi/lint_py@1.0.0RC1',
	other: 'pkg:generic/other/lint_py',
	references: ['pkg:generic/pypi/lint_py', 'pkg:npm/widget', qualifiedLegacy, versionedLegacy, subpathLegacy],
	needs: { 'pkg:generic/pypi/lint_py': ['pkg:npm/widget'], [qualifiedLegacy]: [versionedLegacy] },
	publicationSteps: { 'pkg:generic/pypi/Lint_Py': { job: 'publish', required: true, attempts: 1, steps: [2] } },
	identity: { type: 'generic', namespace: 'pypi', name: 'Lint_Py', version: '1.0.0' },
	unrelated: { type: 'generic', namespace: 'other', name: 'Lint_Py' },
};
const current = {
	id: 'pkg:pypi/lint-py',
	release: 'pkg:pypi/lint-py@1.0.0rc1',
	other: 'pkg:generic/other/lint_py',
	references: ['pkg:pypi/lint-py', 'pkg:npm/widget', qualifiedCurrent, versionedCurrent, subpathCurrent],
	needs: { 'pkg:pypi/lint-py': ['pkg:npm/widget'], [qualifiedCurrent]: [versionedCurrent] },
	publicationSteps: { 'pkg:pypi/lint-py': { job: 'publish', required: true, attempts: 1, steps: [2] } },
	identity: { type: 'pypi', name: 'lint-py', version: '1.0.0' },
	unrelated: { type: 'generic', namespace: 'other', name: 'Lint_Py' },
};

test('a PyPI package without a stored identity is named by the pypi PURL type', () => {
	expect(packageId({ manager: 'pypi', name: 'Lint_Py' })).toBe('pkg:pypi/lint-py');
	expect(packageId({ manager: 'pypi', name: 'lint-py' })).toBe(packageId(discovered));
	expect(selectorKey('pypi:lint-py')).toBe('pkg:pypi/lint-py');
	expect(matchesPackage('pkg:generic/pypi/lint-py', discovered)).toBe(true);
	expect(matchesPackage('pkg:generic/pypi/lint-py@1.0.0', discovered)).toBe(true);
	expect(purl(releaseIdentity('pkg:generic/pypi/Lint_Py@1.0.0'))).toBe('pkg:pypi/lint-py@1.0.0');
	expect(purl(releaseIdentity('pkg:generic/other/lint_py'))).toBe('pkg:generic/other/lint_py');
});

test('a stored PyPI publication keeps its pypi id when it loads without an identity', () => {
	const publication = { manager: 'pypi', name: 'lint-py', version: '1.0.0', required: true, outcome: 'pending' };
	const loaded = (stored: object) =>
		decodeExecutionV1({
			id: 'e',
			repositoryId: 1,
			repository: 'octo/lint',
			stream: 'main',
			version: '1.0.0',
			configurationSha: 'configuration',
			sourceSha: 's'.repeat(40),
			trigger: { kind: 'release', version: '1.0.0', sourceSha: 's'.repeat(40) },
			configuration: decodeSync(configurationSchema, JSON.parse(widgetConfiguration())),
			publications: [stored],
			artifacts: [],
			operation: 'release',
			presetShas: {},
			dependencies: [],
			attempts: 1,
			createdAt: 1,
			updatedAt: 1,
			state: 'ready',
		}).publications.map(entry => [entry.id, entry.identity?.type]);
	expect(loaded({ ...publication, id: 'pkg:pypi/lint-py' })).toEqual([['pkg:pypi/lint-py', 'pypi']]);
	expect(loaded({ ...publication, id: 'pkg:generic/pypi/lint-py', identity: legacy.identity })).toEqual([
		['pkg:pypi/lint-py', 'pypi'],
	]);
});

test('stored values, keys and identities move from generic PyPI PURLs to the pypi type', () => {
	expect(storedWithPypiPurls(legacy)).toEqual(current);
	expect(storedHasLegacyPypiPurls(legacy)).toBe(true);
	expect(storedHasLegacyPypiPurls(current)).toBe(false);
	expect(storedHasLegacyPypiPurls({ needs: { 'pkg:generic/pypi/x': [] } })).toBe(true);
	expect(storedHasLegacyPypiPurls({ identity: legacy.identity })).toBe(true);
});

test('the coordinator rewrites stored generic PyPI PURLs once', async () => {
	const storage = new MemoryStorage();
	await storage.put({ 'execution:e': legacy, 'ledger:e': { records: [legacy] }, 'release:r': current });
	await migrateStoredPypiPurls(storage, ['execution:', 'ledger:', 'release:']);
	expect(await storage.get('execution:e')).toEqual(current);
	expect(await storage.get('ledger:e')).toEqual({ records: [current] });
	expect(await storage.get('release:r')).toEqual(current);
	expect(await storage.get(pypiPurlMigrationMarkerKey)).toBe(true);
	await storage.put('execution:e', legacy);
	await migrateStoredPypiPurls(storage, ['execution:']);
	expect(await storage.get('execution:e')).toEqual(legacy);
});

test('the D1 migration rewrites generic PyPI PURLs in every stored document', async () => {
	const db = new TestD1(migrationFiles().filter(file => file < migration));
	const document = JSON.stringify(legacy);
	await db.batch([
		db.prepare('INSERT INTO repositories(id,name,document,updated_at) VALUES(1,?,?,1)').bind('octo/lint', document),
		db.prepare('INSERT INTO onboarding(repository_id,document) VALUES(1,?)').bind(document),
		db.prepare("INSERT INTO preparations(id,document) VALUES('p',?)").bind(document),
		db.prepare(
			"INSERT INTO executions(id,repository_id,state,document,updated_at,view) VALUES('e',1,'succeeded',?,1,?)",
		).bind(document, document),
		db.prepare("INSERT INTO release_sets(id,repository_id,revision,document,updated_at) VALUES('s',1,1,?,1)").bind(
			document,
		),
		db.prepare("INSERT INTO releases(id,repository_id,revision,document,updated_at) VALUES('r',1,1,?,1)").bind(
			document,
		),
		db.prepare("INSERT INTO release_events(id,document,created_at) VALUES('v',?,1)").bind(document),
		db.prepare(
			"INSERT INTO subscription_deliveries(id,event_id,repository_id,document,state,updated_at) VALUES('d','v',1,?,'pending',1)",
		).bind(document),
	]);
	db.sqlite.run(readFileSync(join(import.meta.dir, '../../packages/persistence/migrations', migration), 'utf8'));
	const stored = (table: string, column = 'document') =>
		JSON.parse(String(db.sqlite.query<{ value: string }, []>(`SELECT ${column} AS value FROM ${table}`).get()?.value));
	for (
		const table of [
			'repositories',
			'onboarding',
			'preparations',
			'executions',
			'release_sets',
			'releases',
			'release_events',
			'subscription_deliveries',
		]
	) {
		expect([table, stored(table)]).toEqual([table, storedWithPypiPurls(legacy)]);
	}
	expect(stored('executions', 'view')).toEqual(current);
});

test('an empty coordinator writes no PyPI PURL marker', async () => {
	const storage = new MemoryStorage();
	await migrateStoredPypiPurls(storage, ['execution:', 'ledger:']);
	expect(await storage.get(pypiPurlMigrationMarkerKey)).toBeUndefined();
});
