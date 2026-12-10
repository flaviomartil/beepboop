import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { migrationFiles, migrationsDirectory, TestD1 } from '@root/test/support/d1.ts';
import { durableObjectState, MemoryStorage } from '@root/test/support/do-storage.ts';
import { executionIdOf } from '@root/test/support/execution-ids.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect } from 'effect';
import { canonicalConfiguration } from '@/domain/configuration/canonical.ts';
import { resolveConfiguration } from '@/domain/configuration/presets.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { sha256Hex } from '@/kernel/crypto/sha256.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';
import {
	encodeConfigurationV1,
	storedConfiguration as storedConfigurationCodec,
} from '@/persistence/codecs/configuration.ts';
import { storedDocumentWithReleaseStageName } from '@/persistence/codecs/release-stage-name.ts';
import {
	migrateStoredExecutionsToReleaseStageName,
	releaseStageNameMigrationMarkerKey,
	releaseStageNameNeedsJobsRepairMarkerKey,
	repairStoredExecutionNeedsJobsKeysAfterReleaseStageRename,
} from '@/persistence/durable/release-stage-name.ts';
import { decodeExecutionV1 } from '@/release/adapters/codecs/execution-v1.ts';
import { Keys } from '@/release/adapters/do/keys.ts';
import { executionTriggerKey, parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import { executionId } from '@/release/domain/identity-keys.ts';
import { AutomationCoordinator } from '@/server/durable/automation-coordinator.ts';

let world: World;
eachWorld(created => {
	world = created;
});

const releaseStageMigration = '0022_release_stage_name.sql';
const migrationsBeforeReleaseStageMigration = migrationFiles().filter(file => file < releaseStageMigration);

function storedStreamBeforeRename() {
	return {
		required: ['pkg:npm/widget', 'refs:promote'],
		versioning: 'workspace',
		concurrency: 'queue',
		prepare: { version: 'manual' },
		promote: {
			approval: 'required',
			workflow: { file: 'publish.yml', inputs: { beepboop_operation: 'promote' }, required: true },
		},
		workflows: {
			release: { file: 'release.yml', mode: 'observe', inputs: {}, required: true, needs: ['promote'] },
			mirror: {
				file: 'mirror.yml',
				inputs: {},
				required: true,
				needs: ['release', 'promote'],
				publications: ['refs:release'],
				artifactInputs: [{ operation: 'promote', output: 'bin' }],
			},
		},
		credentials: [],
		channels: { stable: 'latest', prerelease: 'next' },
	};
}

function storedStreamAfterRename() {
	return {
		required: ['pkg:npm/widget', 'refs:release'],
		versioning: 'workspace',
		concurrency: 'queue',
		prepare: { version: 'manual' },
		release: {
			approval: 'required',
			workflow: { file: 'publish.yml', inputs: { beepboop_operation: 'promote' }, required: true },
		},
		workflows: {
			'observe-release': { file: 'release.yml', mode: 'observe', inputs: {}, required: true, needs: ['release'] },
			mirror: {
				file: 'mirror.yml',
				inputs: {},
				required: true,
				needs: ['observe-release', 'release'],
				publications: ['refs:observe-release'],
				artifactInputs: [{ operation: 'release', output: 'bin' }],
			},
		},
		credentials: [],
		channels: { stable: 'latest', prerelease: 'next' },
		legacyReleaseWorkflow: 'observe-release',
	};
}

function storedConfiguration(stream: Record<string, unknown>, operation: string) {
	return {
		extends: [],
		managers: ['npm'],
		subscriptions: [{ id: 'follow', event: 'release', source: 'octo/upstream', stream: 'main', operation }],
		streams: { main: stream },
	};
}

function storedExecution(stage: 'before' | 'after') {
	const before = stage === 'before';
	const operation = before ? 'promote' : 'release';
	return {
		id: 'stage-execution',
		repositoryId: 1,
		repository: 'octo/widget',
		stream: 'main',
		version: '1.0.0',
		configurationSha: 'configuration',
		sourceSha: 'source',
		trigger: parseExecutionTrigger('release:1'),
		configuration: storedConfiguration(before ? storedStreamBeforeRename() : storedStreamAfterRename(), operation),
		operation,
		presetShas: {},
		dependencies: [],
		attempts: 1,
		workflow: {
			file: 'publish.yml',
			ref: 'main',
			inputs: { beepboop_operation: 'promote' },
			publications: ['pkg:npm/widget'],
			required: true,
		},
		publications: [{
			id: before ? 'refs:promote' : 'refs:release',
			manager: 'workflow',
			name: 'octo/widget',
			version: '1.0.0',
			outcome: 'succeeded',
			required: true,
		}],
		artifacts: [],
		createdAt: 1,
		updatedAt: 1,
		state: 'succeeded',
	};
}

function storedSetup(stage: 'before' | 'after') {
	const before = stage === 'before';
	return {
		choices: {
			streams: [{
				name: 'main',
				packages: ['pkg:npm/widget'],
				versioning: 'workspace',
				required: ['pkg:npm/widget'],
				[before ? 'promote' : 'release']: { file: 'publish.yml' },
				observe: [{ name: before ? 'release' : 'observe-release', file: 'release.yml', publications: [] }],
				operations: [{
					name: 'mirror',
					file: 'mirror.yml',
					needs: before ? ['release', 'promote'] : ['observe-release', 'release'],
				}],
			}],
		},
		options: [{ kind: 'workflow', stream: 'main', operation: before ? 'promote' : 'release', file: 'publish.yml' }],
	};
}

function storedRepository(stage: 'before' | 'after') {
	const before = stage === 'before';
	return {
		id: 1,
		name: 'octo/widget',
		configuration: storedConfiguration(
			before ? storedStreamBeforeRename() : storedStreamAfterRename(),
			before ? 'promote' : 'release',
		),
	};
}

test('the D1 migration renames the release stage in stored documents and audit actions', async () => {
	const db = new TestD1(migrationsBeforeReleaseStageMigration);
	await db.batch([
		db.prepare("INSERT INTO release_events(id,document,created_at) VALUES('release:1','{}',1)"),
		db.prepare('INSERT INTO repositories(id,name,document,updated_at) VALUES(1,?,?,1)').bind(
			'octo/widget',
			JSON.stringify(storedRepository('before')),
		),
		db.prepare("INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES('stage-execution',1,?,?,1)")
			.bind('succeeded', JSON.stringify(storedExecution('before'))),
		db.prepare('INSERT INTO onboarding(repository_id,document) VALUES(1,?)').bind(
			JSON.stringify(storedSetup('before')),
		),
		db.prepare(
			"INSERT INTO subscription_deliveries(id,event_id,repository_id,document,state,updated_at) VALUES('delivery',?,1,?,'pending',1)",
		).bind('release:1', JSON.stringify({ id: 'delivery', execution: storedExecution('before') })),
		db.prepare(
			"INSERT INTO audit(id,actor,action,target,created_at) VALUES('approve','admin','promotion.approve','x',1)",
		),
		db.prepare(
			"INSERT INTO audit(id,actor,action,target,created_at) VALUES('skip','admin','promotion.checks.skip','x',1)",
		),
		db.prepare("INSERT INTO audit(id,actor,action,target,created_at) VALUES('push','admin','release.push','x',1)"),
	]);
	db.sqlite.run(
		readFileSync(join(import.meta.dir, '../../packages/persistence/migrations', releaseStageMigration), 'utf8'),
	);

	const document = (table: string) =>
		JSON.parse(String(db.sqlite.query<{ document: string }, []>(`SELECT document FROM ${table}`).get()?.document));
	expect(document('repositories')).toEqual(storedRepository('after'));
	expect(document('executions')).toEqual(storedExecution('after'));
	expect(document('onboarding')).toEqual(storedSetup('after'));
	expect(document('subscription_deliveries')).toEqual({ id: 'delivery', execution: storedExecution('after') });
	expect(db.sqlite.query('SELECT action FROM audit ORDER BY id').all()).toEqual([
		{ action: 'release.publish' },
		{ action: 'release.push' },
		{ action: 'release.checks.skip' },
	]);
	expect(decodeExecutionV1(document('executions')).operation).toBe('release');
});

test('the durable object rewrite and the D1 migration rename stored documents the same way', () => {
	for (const stage of [storedRepository, storedExecution, storedSetup]) {
		expect(storedDocumentWithReleaseStageName(stage('before'))).toEqual(stage('after'));
	}
});

test.each(['Managed', 'Delegated'] as const)(
	'operation references in a legacy %s preparation plan migrate before it is read',
	async kind => {
		const plan = {
			lockfiles: [],
			sourceSha: 'source',
			groups: [{ id: 'release', version: '1.0.0', packages: ['pkg:npm/widget'] }],
			operations: [
				{
					id: 'promote',
					group: 'release',
					version: '1.0.0',
					needs: [],
					inputs: [],
					outputs: [{ id: 'promote', kind: 'archive' }],
				},
				{
					id: 'release',
					group: 'release',
					version: '1.0.0',
					needs: ['promote'],
					inputs: [{ operation: 'promote', output: 'promote' }],
					outputs: [{ id: 'release', kind: 'archive' }],
				},
				{
					id: 'mirror',
					group: 'release',
					version: '1.0.0',
					needs: ['release', 'promote'],
					inputs: [{ operation: 'release', output: 'release' }],
					outputs: [],
				},
			],
			publicationOrder: ['pkg:npm/widget'],
			edits: [{ path: 'package.json', before: '{"operation":"promote"}', after: '{"operation":"release"}' }],
			diagnostics: ['promote', 'release'],
			requiresPreparation: true,
		};
		const [publish, observe, mirror] = plan.operations;
		const expectedPlan = {
			...plan,
			operations: [
				{ ...publish, id: 'release' },
				{
					...observe,
					id: 'observe-release',
					needs: ['release'],
					inputs: [{ operation: 'release', output: 'promote' }],
				},
				{
					...mirror,
					needs: ['observe-release', 'release'],
					inputs: [{ operation: 'observe-release', output: 'release' }],
				},
			],
		};
		const storePlan = (plan: unknown) =>
			kind === 'Managed'
				? { managed: { kind: 'prepare', plan, branch: 'release/main/promote', title: 'promote', body: 'release' } }
				: { plan };
		const before = storedExecution('before');
		const after = storedExecution('after');
		const dispatchInputs = { operation: 'promote', name: 'release', publication: 'refs:release' };
		const makeExecution = (execution: typeof before, plan: unknown) => ({
			...execution,
			...storePlan(plan),
			operation: 'prepare',
			workflow: { ...execution.workflow, inputs: dispatchInputs },
		});
		const execution = makeExecution(before, plan);
		const expected = makeExecution(after, expectedPlan);

		const storage = new MemoryStorage();
		const key = Keys.execution.prefix + execution.id;
		await storage.put(key, execution);
		await migrateStoredExecutionsToReleaseStageName(storage, Keys.execution.prefix);
		const durable = await storage.get(key);
		expect(durable).toEqual(expected);

		const db = new TestD1(migrationsBeforeReleaseStageMigration);
		await db.prepare('INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,1,?,?,1)')
			.bind(execution.id, execution.state, JSON.stringify(execution)).run();
		db.sqlite.run(readFileSync(join(migrationsDirectory, releaseStageMigration), 'utf8'));
		const row = db.sqlite.query<{ document: string }, []>('SELECT document FROM executions').get();
		const migrated: unknown = JSON.parse(String(row?.document));
		expect(migrated).toEqual(expected);
		for (const document of [durable, migrated]) {
			expect(decodeExecutionV1(document).preparation).toMatchObject({
				_tag: kind,
				plan: { _tag: 'ReleaseSet' },
			});
		}
	},
);

test('a legacy release workflow uses the first free name and keeps existing workflows and dispatch inputs', async () => {
	const inputs = {
		operation: 'promote',
		observation: 'release',
		publication: 'refs:release',
		needs: 'refs:promote',
	};
	const before = storedExecution('before');
	const main = storedStreamBeforeRename();
	const workflows = {
		...main.workflows,
		'observe-release': { file: 'user-release.yml', mode: 'observe', inputs },
		'observe-release-2': { file: 'user-release-2.yml', mode: 'observe', inputs },
		mirror: {
			...main.workflows.mirror,
			inputs,
			needs: ['release', 'promote', 'observe-release'],
			needsJobs: { release: ['plan'], 'observe-release': ['lint'] },
			publications: ['refs:release', 'refs:observe-release'],
			artifactInputs: [{ operation: 'release', output: 'bin' }],
		},
	};
	const configuration = storedConfiguration({
		...main,
		workflows,
		needs: {
			'pkg:npm/widget': ['refs:release'],
			'refs:release': ['refs:promote', 'refs:observe-release'],
			'refs:observe-release': [],
		},
	}, 'release');
	const execution = {
		...before,
		configuration,
		operation: 'release',
		workflow: { ...before.workflow, ...workflows.release, inputs },
		reason: 'refs:release',
	};
	const after = storedStreamAfterRename();
	const expectedWorkflows = {
		'observe-release-3': after.workflows['observe-release'],
		mirror: {
			...workflows.mirror,
			needs: ['observe-release-3', 'release', 'observe-release'],
			needsJobs: { 'observe-release-3': ['plan'], 'observe-release': ['lint'] },
			publications: ['refs:observe-release-3', 'refs:observe-release'],
			artifactInputs: [{ operation: 'observe-release-3', output: 'bin' }],
		},
		'observe-release': workflows['observe-release'],
		'observe-release-2': workflows['observe-release-2'],
	};
	const expectedPublicationNeeds = {
		'pkg:npm/widget': ['refs:observe-release-3'],
		'refs:observe-release-3': ['refs:release', 'refs:observe-release'],
		'refs:observe-release': [],
	};
	const expected = {
		...execution,
		configuration: storedConfiguration({
			...after,
			workflows: expectedWorkflows,
			needs: expectedPublicationNeeds,
			legacyReleaseWorkflow: 'observe-release-3',
		}, 'observe-release-3'),
		operation: 'observe-release-3',
		workflow: { ...execution.workflow, needs: ['release'] },
		publications: storedExecution('after').publications,
	};
	const durable = storedDocumentWithReleaseStageName(execution);
	expect(durable).toEqual(expected);

	const db = new TestD1(migrationsBeforeReleaseStageMigration);
	await db.prepare('INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,1,?,?,1)')
		.bind(execution.id, execution.state, JSON.stringify(execution)).run();
	db.sqlite.run(readFileSync(join(migrationsDirectory, releaseStageMigration), 'utf8'));
	const row = db.sqlite.query<{ document: string }, []>('SELECT document FROM executions').get();
	const migrated: unknown = JSON.parse(String(row?.document));
	expect(migrated).toEqual(expected);

	for (const document of [durable, migrated]) {
		const { configuration } = decodeExecutionV1(document);
		const roundTrip = decodeSync(storedConfigurationCodec, encodeConfigurationV1(configuration));
		const stream = roundTrip.streams[defaultStreamName];
		expect(stream?.legacyReleaseWorkflow).toBe('observe-release-3');
		expect(Object.keys(stream?.workflows ?? {})).toEqual(Object.keys(expectedWorkflows));
		expect(Object.keys(stream?.workflows.mirror?.needsJobs ?? {})).toEqual(['observe-release-3', 'observe-release']);
		expect(Object.keys(stream?.publicationNeeds ?? {})).toEqual(Object.keys(expectedPublicationNeeds));
	}

	const normalized = canonicalConfiguration(configuration, []);
	expect(normalized).toMatchObject({
		subscriptions: expected.configuration.subscriptions,
		streams: {
			main: {
				workflows: expectedWorkflows,
				publicationNeeds: expectedPublicationNeeds,
			},
		},
	});
});

test('a configured observe-release workflow with no legacy release binding acquires no stored provenance', async () => {
	const old = storedStreamBeforeRename();
	const stream = { ...old, workflows: { 'observe-release': old.workflows.release } };
	const execution = { ...storedExecution('before'), configuration: storedConfiguration(stream, 'promote') };
	const migrated = storedDocumentWithReleaseStageName(execution);
	expect(decodeExecutionV1(migrated).configuration.streams[defaultStreamName]?.legacyReleaseWorkflow).toBeUndefined();

	const db = new TestD1(migrationsBeforeReleaseStageMigration);
	await db.prepare('INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,1,?,?,1)')
		.bind(execution.id, execution.state, JSON.stringify(execution)).run();
	db.sqlite.run(readFileSync(join(migrationsDirectory, releaseStageMigration), 'utf8'));
	const row = db.sqlite.query<{ document: string }, []>('SELECT document FROM executions').get();
	expect(JSON.parse(String(row?.document))).toEqual(migrated);
});

test('the coordinator rewrites stored executions once before it reads them', async () => {
	const storage = new MemoryStorage();
	await migrateStoredExecutionsToReleaseStageName(storage, Keys.execution.prefix);
	expect(await storage.get(releaseStageNameMigrationMarkerKey)).toBeUndefined();
	await storage.put(Keys.execution.prefix + 'stage-execution', storedExecution('before'));
	await storage.put(Keys.execution.prefix + 'current', storedExecution('after'));
	await migrateStoredExecutionsToReleaseStageName(storage, Keys.execution.prefix);
	expect(await storage.get(Keys.execution.prefix + 'stage-execution')).toEqual(storedExecution('after'));
	expect(await storage.get(Keys.execution.prefix + 'current')).toEqual(storedExecution('after'));
	await storage.put(Keys.execution.prefix + 'later', storedExecution('before'));
	await migrateStoredExecutionsToReleaseStageName(storage, Keys.execution.prefix);
	expect(await storage.get(Keys.execution.prefix + 'later')).toEqual(storedExecution('before'));

	const coordinated = world.storage('AutomationCoordinator:release-stage');
	await coordinated.put(Keys.execution.prefix + 'stage-execution', storedExecution('before'));
	const coordinator = new AutomationCoordinator(
		durableObjectState('release-stage', coordinated),
		world.env,
		world.application,
	);
	try {
		while (await coordinated.get(releaseStageNameMigrationMarkerKey) !== true) await Bun.sleep(0);
		expect((await coordinator.execution(executionIdOf('stage-execution')))?.operation).toBe('release');
	} finally {
		await AutomationCoordinator.dispose(coordinator);
	}
});

test('stored strings named like Object.prototype members migrate unchanged and the coordinator starts', async () => {
	const prototypeNames = ['constructor', 'toString', '__proto__'];
	const withPrototypeNames = (stage: 'before' | 'after') => {
		const execution = storedExecution(stage);
		return {
			...execution,
			reason: 'constructor',
			workflow: {
				...execution.workflow,
				inputs: { ...execution.workflow.inputs, label: 'toString' },
				needs: prototypeNames,
				needsJobs: Object.fromEntries(prototypeNames.map(name => [name, [name]])),
			},
		};
	};
	expect(storedDocumentWithReleaseStageName(withPrototypeNames('before'))).toEqual(withPrototypeNames('after'));

	const coordinated = world.storage('AutomationCoordinator:prototype-names');
	await coordinated.put(Keys.execution.prefix + 'stage-execution', withPrototypeNames('before'));
	const coordinator = new AutomationCoordinator(
		durableObjectState('prototype-names', coordinated),
		world.env,
		world.application,
	);
	try {
		while (await coordinated.get(releaseStageNameMigrationMarkerKey) !== true) await Bun.sleep(0);
		expect(await coordinated.get(Keys.execution.prefix + 'stage-execution')).toEqual(withPrototypeNames('after'));
		expect((await coordinator.execution(executionIdOf('stage-execution')))?.reason).toBe('constructor');
	} finally {
		await AutomationCoordinator.dispose(coordinator);
	}
});

test('execution and plan identities of the release stage keep the hashes of stored executions', async () => {
	const hashed = (operation: string): Promise<string> =>
		Effect.runPromise(executionId(1, defaultStreamName, operation, parseExecutionTrigger('release:1')));
	const stored = (operation: string) => sha256Hex(JSON.stringify([1, 'main', operation, 'release:1']));
	expect(await hashed('release')).toBe(await stored('promote'));
	expect(await hashed('observe-release')).toBe(await stored('release'));
	expect(await hashed('release#pkg:npm/widget')).toBe(await stored('promote#pkg:npm/widget'));
	expect(await hashed('promote')).not.toBe(await hashed('release'));
	expect(await hashed('mirror')).toBe(await stored('mirror'));
});

test('a configuration file or pinned preset with the previous release stage name still resolves', async () => {
	const file = {
		extends: ['github>octo/presets:release#' + 'a'.repeat(40)],
		streams: {
			main: {
				packages: ['pkg:npm/widget'],
				workflows: {
					release: { file: 'release.yml', mode: 'observe', needs: ['promote'] },
					mirror: { file: 'mirror.yml', needs: ['release'] },
				},
			},
		},
	};
	const preset = {
		streams: { main: { promote: { publishWhen: 'version-pr-merged', workflow: { file: 'publish.yml' } } } },
	};
	const { configuration } = await Effect.runPromise(
		resolveConfiguration(file, () => Effect.succeed({ value: preset, sha: 'b'.repeat(40) })),
	);
	const stream = configuration.streams[defaultStreamName];
	expect([stream?.release.publishWhen, stream?.release.workflow?.file]).toEqual(['version-pr-merged', 'publish.yml']);
	expect(Object.keys(stream?.workflows ?? {})).toEqual(['observe-release', 'mirror']);
	expect([stream?.workflows['observe-release']?.needs, stream?.workflows.mirror?.needs]).toEqual([
		['release'],
		['observe-release'],
	]);

	const userWorkflowNamedPromote = {
		streams: {
			main: { workflows: { promote: { file: 'promote.yml' }, mirror: { file: 'mirror.yml', needs: ['promote'] } } },
		},
	};
	expect(canonicalConfiguration(userWorkflowNamedPromote, [])).toEqual(userWorkflowNamedPromote);
	expect(canonicalConfiguration({ streams: { main: { promote: { publishWhen: 'version-pr-merged' } } } }, []))
		.toEqual({ streams: { main: { release: { publishWhen: 'version-pr-merged' } } } });
});

test('the legacy observed workflow cannot overwrite a binding from another preset layer', async () => {
	const reference = 'github>octo/presets:release#' + 'a'.repeat(40);
	const file = {
		extends: [reference],
		streams: {
			main: {
				packages: ['pkg:npm/widget'],
				workflows: {
					'observe-release': { file: 'local-observer.yml', mode: 'observe' },
					mirror: { file: 'mirror.yml', needs: ['release', 'observe-release'] },
				},
			},
		},
	};
	const preset = {
		streams: {
			main: {
				promote: { workflow: { file: 'publish.yml' } },
				workflows: {
					release: { file: 'legacy-observer.yml', mode: 'observe', needs: ['promote'] },
					'observe-release-2': { file: 'preset-observer.yml', mode: 'observe' },
				},
			},
		},
	};
	const resolved = await Effect.runPromise(
		resolveConfiguration(file, () => Effect.succeed({ value: preset, sha: 'b'.repeat(40) })),
	);
	expect(resolved.configuration.streams[defaultStreamName]?.workflows).toMatchObject({
		'observe-release': { file: 'local-observer.yml' },
		'observe-release-2': { file: 'preset-observer.yml' },
		'observe-release-3': { file: 'legacy-observer.yml', needs: ['release'] },
		mirror: { needs: ['observe-release-3', 'observe-release'] },
	});
	expect(resolved.deprecatedKeys).toContainEqual({
		kind: 'renamed',
		key: 'streams.main.workflows.release',
		replacement: 'streams.main.workflows.observe-release-3',
		origin: { kind: 'preset', reference },
	});
	const raw = {
		...file,
		streams: {
			main: {
				...preset.streams.main,
				workflows: { ...preset.streams.main.workflows, mirror: { file: 'mirror.yml', needs: ['release', 'promote'] } },
			},
		},
	};
	expect(canonicalConfiguration(raw, [])).toMatchObject({
		streams: {
			main: {
				promote: { workflow: { file: 'publish.yml' } },
				workflows: {
					release: { file: 'legacy-observer.yml' },
					'observe-release-2': { file: 'preset-observer.yml' },
					mirror: { needs: ['release', 'promote'] },
				},
			},
		},
	});
});

const jobGatedMigration = '0036_release_stage_name_needs_jobs.sql';

function jobGatedDependent(needs: string[], needsJobs: Record<string, string[]>) {
	return { file: 'crates.yml', inputs: {}, required: true, needs, needsJobs };
}

const jobGatedDependentBeforeRename = jobGatedDependent(['release'], { release: ['plan'] });
const jobGatedDependentLeftBehindBy0022 = jobGatedDependent(['observe-release'], { release: ['plan'] });
const jobGatedDependentAfterRename = jobGatedDependent(['observe-release'], { 'observe-release': ['plan'] });

function storedStreamWithJobGatedDependent(stage: 'before' | 'after', crates: Record<string, unknown>) {
	const stream = stage === 'before' ? storedStreamBeforeRename() : storedStreamAfterRename();
	return { ...stream, workflows: { ...stream.workflows, crates } };
}

function storedExecutionWithJobGatedDependent(stage: 'before' | 'after', crates: Record<string, unknown>) {
	return {
		...storedExecution(stage),
		metadata: { needs: ['observe-release'], needsJobs: { release: ['unrelated'] } },
		configuration: storedConfiguration(
			storedStreamWithJobGatedDependent(stage, crates),
			stage === 'before' ? 'promote' : 'release',
		),
	};
}

function storedRepositoryWithJobGatedDependent(stage: 'before' | 'after', crates: Record<string, unknown>) {
	return {
		...storedRepository(stage),
		configuration: storedExecutionWithJobGatedDependent(stage, crates).configuration,
	};
}

function storedSetupWithJobGatedDependent(needs: string[], needsJobs: Record<string, string[]>) {
	const setup = storedSetup('after');
	return {
		...setup,
		choices: {
			streams: setup.choices.streams.map(stream => ({
				...stream,
				operations: [...stream.operations, { name: 'crates', file: 'crates.yml', needs, needsJobs }],
			})),
		},
	};
}

test('a configuration whose observed release workflow gates a dependent on its jobs resolves after the rename', async () => {
	const file = {
		streams: {
			main: {
				packages: ['pkg:npm/widget'],
				workflows: {
					release: { file: 'release.yml', mode: 'observe', needs: ['promote'] },
					crates: { file: 'crates.yml', needs: ['release'], needsJobs: { release: ['plan'] } },
				},
			},
		},
	};
	const preset = { streams: { main: { promote: { workflow: { file: 'publish.yml' } } } } };
	const { configuration } = await Effect.runPromise(
		resolveConfiguration(
			{ ...file, extends: ['github>octo/presets:release#' + 'a'.repeat(40)] },
			() => Effect.succeed({ value: preset, sha: 'b'.repeat(40) }),
		),
	);
	const crates = configuration.streams[defaultStreamName]?.workflows.crates;
	expect([crates?.needs, crates?.needsJobs]).toEqual([['observe-release'], { 'observe-release': ['plan'] }]);
});

test('the durable object rewrite renames the needsJobs keys of a dependent with its needs', async () => {
	expect(
		storedDocumentWithReleaseStageName(storedExecutionWithJobGatedDependent('before', jobGatedDependentBeforeRename)),
	)
		.toEqual(storedExecutionWithJobGatedDependent('after', jobGatedDependentAfterRename));
	const storage = new MemoryStorage();
	await storage.put(
		Keys.execution.prefix + 'stage-execution',
		storedExecutionWithJobGatedDependent('before', jobGatedDependentBeforeRename),
	);
	await migrateStoredExecutionsToReleaseStageName(storage, Keys.execution.prefix);
	expect(await storage.get(Keys.execution.prefix + 'stage-execution')).toEqual(
		storedExecutionWithJobGatedDependent('after', jobGatedDependentAfterRename),
	);
});

test('the coordinator repairs needsJobs keys that an earlier release stage rewrite left behind', async () => {
	const releaseStageGated = jobGatedDependent(['release'], { release: ['plan'] });
	const storage = new MemoryStorage();
	await repairStoredExecutionNeedsJobsKeysAfterReleaseStageRename(storage, Keys.execution.prefix);
	expect(await storage.get(releaseStageNameNeedsJobsRepairMarkerKey)).toBeUndefined();
	await storage.put(releaseStageNameMigrationMarkerKey, true);
	await storage.put(
		Keys.execution.prefix + 'left-behind',
		storedExecutionWithJobGatedDependent('after', jobGatedDependentLeftBehindBy0022),
	);
	await storage.put(
		Keys.execution.prefix + 'gated-on-release',
		storedExecutionWithJobGatedDependent('after', releaseStageGated),
	);
	await repairStoredExecutionNeedsJobsKeysAfterReleaseStageRename(storage, Keys.execution.prefix);
	expect(await storage.get(Keys.execution.prefix + 'left-behind')).toEqual(
		storedExecutionWithJobGatedDependent('after', jobGatedDependentAfterRename),
	);
	expect(await storage.get(Keys.execution.prefix + 'gated-on-release')).toEqual(
		storedExecutionWithJobGatedDependent('after', releaseStageGated),
	);
	expect(await storage.get(releaseStageNameNeedsJobsRepairMarkerKey)).toBe(true);
	await storage.put(
		Keys.execution.prefix + 'later',
		storedExecutionWithJobGatedDependent('after', jobGatedDependentLeftBehindBy0022),
	);
	await repairStoredExecutionNeedsJobsKeysAfterReleaseStageRename(storage, Keys.execution.prefix);
	expect(await storage.get(Keys.execution.prefix + 'later')).toEqual(
		storedExecutionWithJobGatedDependent('after', jobGatedDependentLeftBehindBy0022),
	);

	const coordinated = world.storage('AutomationCoordinator:needs-jobs');
	await coordinated.put(releaseStageNameMigrationMarkerKey, true);
	await coordinated.put(
		Keys.execution.prefix + 'stage-execution',
		storedExecutionWithJobGatedDependent('after', jobGatedDependentLeftBehindBy0022),
	);
	const coordinator = new AutomationCoordinator(
		durableObjectState('needs-jobs', coordinated),
		world.env,
		world.application,
	);
	try {
		while (await coordinated.get(releaseStageNameNeedsJobsRepairMarkerKey) !== true) await Bun.sleep(0);
		expect(await coordinated.get(Keys.execution.prefix + 'stage-execution')).toEqual(
			storedExecutionWithJobGatedDependent('after', jobGatedDependentAfterRename),
		);
	} finally {
		await AutomationCoordinator.dispose(coordinator);
	}
});

test('migration 0022 renames needsJobs keys and migration 0036 repairs older rows', async () => {
	const before = new TestD1(migrationsBeforeReleaseStageMigration);
	await before.batch([
		before.prepare('INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,1,?,?,1)').bind(
			'stage-execution',
			'succeeded',
			JSON.stringify(storedExecutionWithJobGatedDependent('before', jobGatedDependentBeforeRename)),
		),
	]);
	before.sqlite.run(readFileSync(join(migrationsDirectory, releaseStageMigration), 'utf8'));
	expect(
		JSON.parse(
			String(before.sqlite.query<{ document: string }, []>('SELECT document FROM executions').get()?.document),
		),
	).toEqual(storedExecutionWithJobGatedDependent('after', jobGatedDependentAfterRename));

	const db = new TestD1(migrationFiles().filter(file => file < jobGatedMigration));
	const releaseStageGated = jobGatedDependent(['release'], { release: ['plan'] });
	const previousStageGated = jobGatedDependent(['release'], { promote: ['plan'] });
	const bothLeftBehind = jobGatedDependent(['release', 'observe-release'], { promote: ['plan'], release: ['build'] });
	const bothRenamed = jobGatedDependent(['release', 'observe-release'], {
		release: ['plan'],
		'observe-release': ['build'],
	});
	const executionCases: [string, Record<string, unknown>, Record<string, unknown>][] = [
		['both-left-behind', bothLeftBehind, bothRenamed],
		['gated-on-promote', previousStageGated, jobGatedDependent(['release'], { release: ['plan'] })],
		['gated-on-release', releaseStageGated, releaseStageGated],
		['left-behind', jobGatedDependentLeftBehindBy0022, jobGatedDependentAfterRename],
	];
	await db.batch([
		db.prepare("INSERT INTO release_events(id,document,created_at) VALUES('release:1','{}',1)"),
		db.prepare('INSERT INTO repositories(id,name,document,updated_at) VALUES(1,?,?,1)').bind(
			'octo/widget',
			JSON.stringify(storedRepositoryWithJobGatedDependent('after', jobGatedDependentLeftBehindBy0022)),
		),
		...executionCases.map(([id, crates]) =>
			db.prepare('INSERT INTO executions(id,repository_id,state,document,updated_at) VALUES(?,1,?,?,1)').bind(
				id,
				'succeeded',
				JSON.stringify(storedExecutionWithJobGatedDependent('after', crates)),
			)
		),
		db.prepare('INSERT INTO setup_documents(repository_id,document) VALUES(1,?)').bind(
			JSON.stringify(storedSetupWithJobGatedDependent(['observe-release'], { release: ['plan'] })),
		),
		db.prepare(
			"INSERT INTO subscription_deliveries(id,event_id,repository_id,document,state,updated_at) VALUES('delivery',?,1,?,'pending',1)",
		).bind(
			'release:1',
			JSON.stringify({
				id: 'delivery',
				execution: storedExecutionWithJobGatedDependent('after', jobGatedDependentLeftBehindBy0022),
			}),
		),
	]);
	db.sqlite.run(readFileSync(join(migrationsDirectory, jobGatedMigration), 'utf8'));

	const document = (sql: string) => JSON.parse(String(db.sqlite.query<{ document: string }, []>(sql).get()?.document));
	expect(document('SELECT document FROM repositories')).toEqual(
		storedRepositoryWithJobGatedDependent('after', jobGatedDependentAfterRename),
	);
	expect(
		db.sqlite.query<{ id: string; document: string }, []>('SELECT id, document FROM executions ORDER BY id').all()
			.map(row => [row.id, JSON.parse(row.document)]),
	).toEqual(executionCases.map(([id, , crates]) => [id, storedExecutionWithJobGatedDependent('after', crates)]));
	expect(document('SELECT document FROM setup_documents')).toEqual(
		storedSetupWithJobGatedDependent(['observe-release'], { 'observe-release': ['plan'] }),
	);
	expect(document('SELECT document FROM subscription_deliveries')).toEqual({
		id: 'delivery',
		execution: storedExecutionWithJobGatedDependent('after', jobGatedDependentAfterRename),
	});
	expect(
		decodeExecutionV1(document("SELECT document FROM executions WHERE id = 'left-behind'")).configuration
			.streams[defaultStreamName]?.workflows.crates?.needsJobs,
	).toEqual({ 'observe-release': ['plan'] });
});
