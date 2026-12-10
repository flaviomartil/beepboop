import { expect, test } from 'bun:test';
import { executionIdOf, operationOf } from '@root/test/support/execution-ids.ts';
import { jsonFile, publishWorkflow } from '@root/test/support/repositories.ts';
import { Effect, Schema, Struct } from 'effect';
import { discover } from '@/discovery/domain/discover.ts';
import { resolveConfiguration } from '@/domain/configuration/presets.ts';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import type { Package, Snapshot } from '@/domain/inventory.ts';
import { publicationOrder } from '@/domain/publication-order.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import { defaultStreamName, streamNameSchema } from '@/domain/stream-name.ts';
import { fileSource } from '@/domain/version-tags.ts';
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
import { executionTriggerKey, parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import { planIdentity } from '@/release/domain/identity-keys.ts';
import { planReleaseSet } from '@/release/domain/planning/plan.ts';
import { compileReleaseSet } from '@/release/domain/release-set.ts';

function npm(
	name: string,
	dependencies: string[],
	publication: Package['publication'] = { kind: 'registry' },
): Package {
	return {
		manager: 'npm',
		name,
		version: '1.0.0',
		manifest: `${name}/package.json`,
		versionSource: fileSource(`${name}/package.json`, 'version'),
		publication,
		dependencies,
	};
}

function snapshot(version: string): Snapshot {
	const files = {
		'package.json': jsonFile({ name: 'widget', version }),
		'.github/workflows/publish.yml': publishWorkflow,
	};
	return {
		repository: { id: 1, name: 'octo/widget', defaultBranch: 'main' },
		sha: version === '1.0.0' ? 'a'.repeat(40) : 'b'.repeat(40),
		files,
		paths: Object.keys(files),
	};
}

const group = { id: 'widget', packages: ['pkg:npm/widget'], version: '1.1.0' };

function plan(operations: unknown[]) {
	const source = snapshot('1.0.0');
	return planReleaseSet(source, discover(source, ['npm', 'workflow']), { groups: [group], operations });
}

function refusal<A, E extends Error>(effect: Effect.Effect<A, E>): Promise<string> {
	return Effect.runPromise(Effect.flip(effect)).then(error => error.message);
}

test('publication order puts dependencies first, skips unpublishable packages and names a cycle', () => {
	expect(publicationOrder([
		npm('app', ['lib', 'outside']),
		npm('lib', ['internal']),
		npm('internal', [], { kind: 'excluded', reason: 'private' }),
	])).toEqual({ kind: 'ordered', order: ['pkg:npm/lib', 'pkg:npm/app'] });
	expect(publicationOrder([npm('a', ['b']), npm('b', ['a'])])).toEqual({
		kind: 'cycle',
		message: 'Publication dependency cycle at pkg:npm/a',
	});
});

test('npm preserves optional ordering through independent hard cycles and private packages', () => {
	const source = snapshot('1.0.0');
	const files = {
		'a/package.json': jsonFile({ name: 'a', dependencies: { c: '*' }, optionalDependencies: { b: '*' } }),
		'b/package.json': jsonFile({ name: 'b', dependencies: { private: '*' } }),
		'c/package.json': jsonFile({ name: 'c', dependencies: { d: '*' } }),
		'd/package.json': jsonFile({ name: 'd', dependencies: { c: '*' } }),
		'private/package.json': jsonFile({ name: 'private', private: true, dependencies: { a: '*' } }),
	};
	const { packages } = discover({ ...source, files, paths: Object.keys(files) }, ['npm']);
	expect(packages.find(pkg => pkg.name === 'a')?.dependencies).toEqual(['c', 'b']);
});

test('a release set plan orders operations by needs and inputs and refuses broken graphs', async () => {
	const planned = await Effect.runPromise(plan([
		{ id: 'publish', group: 'widget', inputs: [{ operation: 'build', output: 'bin' }] },
		{ id: 'build', group: 'widget', outputs: [{ id: 'bin', kind: 'binary' }] },
	]));
	expect(planned.operations.map(operation => [operation.id, operation.needs])).toEqual([
		['build', []],
		['publish', ['build']],
	]);
	expect(planned.publicationOrder).toEqual(['pkg:npm/widget']);

	expect(
		await refusal(plan([
			{ id: 'a', group: 'widget', needs: ['b'] },
			{ id: 'b', group: 'widget', needs: ['a'] },
		])),
	).toBe('Operation dependency cycle: a');
	expect(await refusal(plan([{ id: 'a', group: 'widget', needs: ['missing'] }]))).toBe(
		'Unknown operation dependency: missing',
	);
	expect(
		await refusal(plan([
			{ id: 'a', group: 'widget', inputs: [{ operation: 'b', output: 'bin' }] },
			{ id: 'b', group: 'widget' },
		])),
	).toBe('Unknown output: b/bin');
});

test('a renamed release-set operation uses historical names and dependency order in the plan hash', async () => {
	const files = { 'package.json': '{"name":"widget","version":"1.0.0"}\n' };
	const source = { ...snapshot('1.0.0'), files, paths: Object.keys(files) };
	const configuration = decodeSync(configurationSchema, {
		managers: ['npm'],
		streams: {
			main: {
				versionScope: 'per-package',
				release: { workflow: { file: 'publish.yml' } },
				workflows: { quality: { file: 'quality.yml' }, mirror: { file: 'mirror.yml' } },
			},
		},
	});
	const planned = await Effect.runPromise(planReleaseSet(source, discover(source, ['npm']), {
		groups: [{ ...group, id: 'release' }],
		operations: [
			{ id: 'release', group: 'release', outputs: [{ id: 'release', kind: 'archive' }] },
			{ id: 'quality', group: 'release' },
			{ id: 'mirror', group: 'release', needs: ['quality'], inputs: [{ operation: 'release', output: 'release' }] },
		],
	}));
	const expectedCurrentOperations = structuredClone(planned.operations);
	expect(expectedCurrentOperations.map(operation => operation.id)).toEqual(['quality', 'release', 'mirror']);

	// Captured from master with promote as the publishing operation and release as the group and output names.
	expect(await Effect.runPromise(planIdentity(planned, { configuration, presetShas: {} }))).toBe(
		'8c60effed287dadc21ef19516e6c85e6acfb1ff399f2f9615342af2945cc15ec',
	);
	expect(planned.operations).toEqual(expectedCurrentOperations);
});

test('release-set hashes restore collision-renamed workflows only in their original stream', async () => {
	const observer = { mode: 'observe' as const };
	const { configuration } = await Effect.runPromise(resolveConfiguration({
		streams: {
			main: {
				workflows: {
					release: { ...observer, file: 'old-release.yml' },
					'observe-release': { ...observer, file: 'observe-release.yml' },
					'observe-release-2': { ...observer, file: 'observe-release-2.yml' },
					publish: {
						file: 'publish.yml',
						needs: ['release', 'observe-release', 'observe-release-2'],
						needsJobs: { release: ['plan'], 'observe-release': ['observe'] },
						publications: ['refs:release', 'refs:observe-release'],
						inputs: { operation: 'release' },
					},
				},
				needs: { 'refs:release': ['refs:observe-release'], 'refs:promote': ['refs:release'] },
			},
			other: { workflows: { 'observe-release': { ...observer, file: 'other.yml' } } },
		},
		subscriptions: [
			{ id: 'legacy', event: 'release', source: 'octo/widget', stream: 'main', operation: 'release' },
			{ id: 'literal', event: 'release', source: 'octo/widget', stream: 'other', operation: 'observe-release' },
		],
	}, () => Effect.undefined));
	expect(configuration.streams[defaultStreamName]?.workflows['observe-release-3']?.file).toBe('old-release.yml');
	expect(configuration.streams[streamNameSchema.make('other')]?.workflows['observe-release']?.file).toBe('other.yml');
	const files = { 'package.json': '{"name":"widget","version":"1.0.0"}\n' };
	const source = { ...snapshot('1.0.0'), files, paths: Object.keys(files) };
	const planned = await Effect.runPromise(planReleaseSet(source, discover(source, ['npm']), {
		groups: [group],
		operations: [
			{ id: 'observe-release-3', group: 'widget', outputs: [{ id: 'bin', kind: 'archive' }] },
			{ id: 'observe-release', group: 'widget', inputs: [{ operation: 'observe-release-3', output: 'bin' }] },
			{ id: 'observe-release-2', group: 'widget' },
		],
	}));

	// Captured on master with the original release workflow name in configuration and plan operations.
	expect(await Effect.runPromise(planIdentity(planned, { configuration, presetShas: {} }))).toBe(
		'e404fc4ed1fd59c2a3b94ee5f87dfda4e478debd3fe904424823bed485eb4dac',
	);
});

async function compile(
	buildNeeds: string[],
	publishingOperation: 'publish' | typeof releaseOperation = 'publish',
): Promise<Effect.Effect<Execution[], Error>> {
	const configuration = decodeSync(configurationSchema, {
		managers: ['npm', 'workflow'],
		streams: {
			main: {
				versioning: 'independent',
				packages: ['pkg:npm/widget'],
				required: ['pkg:npm/widget'],
				...(publishingOperation === releaseOperation
					? {
						release: { workflow: { file: 'publish.yml' } },
						workflows: { build: { file: 'publish.yml', needs: buildNeeds } },
					}
					: {
						workflows: {
							build: { file: 'publish.yml', needs: buildNeeds },
							publish: { file: 'publish.yml' },
						},
					}),
			},
		},
	});
	const prepared = await Effect.runPromise(plan([
		{ id: 'build', group: 'widget', outputs: [{ id: 'bin', kind: 'binary' }] },
		{ id: publishingOperation, group: 'widget', inputs: [{ operation: 'build', output: 'bin' }] },
	]));
	const preparation: Execution = {
		id: executionIdOf('preparation'),
		repositoryId: 1,
		repository: 'octo/widget',
		stream: defaultStreamName,
		operation: 'prepare',
		trigger: parseExecutionTrigger('release-set'),
		configuration,
		configurationSha: 'c'.repeat(40),
		presetShas: {},
		sourceSha: prepared.sourceSha,
		state: 'succeeded',
		dependencies: [],
		attempts: 0,
		publications: [],
		artifacts: [],
		createdAt: 0,
		updatedAt: 0,
		preparation: {
			_tag: 'Managed',
			plan: prepared,
			branch: 'beepboop/release',
			title: 'Release',
			body: '',
			result: { kind: 'pull-request', url: 'https://github.com/octo/widget/pull/1', head: 'b'.repeat(40) },
		},
	};
	return compileReleaseSet(preparation, snapshot('1.1.0'));
}

test('a compiled release set keeps producer order and refuses a cycle across plan and configuration', async () => {
	const operations = await Effect.runPromise(await compile([]));
	expect(operations.map(operation => [operation.operation, operation.workflow?.needs])).toEqual([
		[operationOf('build'), []],
		[operationOf('publish'), ['build']],
	]);
	expect(operations[1]?.dependencies).toEqual(operations.slice(0, 1).map(operation => operation.id));

	expect(await refusal(await compile(['publish']))).toBe('Combined operation dependency cycle');
});

test('a compiled release set gives a release stage without publications the required publications', async () => {
	const operations = await Effect.runPromise(await compile([], releaseOperation));
	expect(operations.map(operation => [operation.operation, operation.workflow?.publications])).toEqual([
		[operationOf('build'), undefined],
		[releaseOperation, ['pkg:npm/widget']],
	]);
	const custom = await Effect.runPromise(await compile([]));
	expect(custom.map(operation => operation.workflow?.publications)).toEqual([undefined, undefined]);
});
