import { expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Validator } from '@cfworker/json-schema';
import { configuredOperationNamed } from '@root/test/support/actions.ts';
import { discoveredWidget } from '@root/test/support/client.ts';
import { executionIdOf } from '@root/test/support/execution-ids.ts';
import type { Reply } from '@root/test/support/http.ts';
import { bearer, field } from '@root/test/support/http.ts';
import { jsonFile, passChecks, widget, widgetConfiguration } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { adminSubject, eachWorld, origin } from '@root/test/support/world.ts';
import { experimental_AstroContainer } from 'astro/container';
import { Effect, Result, Schema, Struct } from 'effect';
import { decodeRepositoryV1 } from '@/discovery/adapters/d1/codec-v1.ts';
import { validateAgainst } from '@/discovery/validation/validate.ts';
import type { ManagerName } from '@/domain/catalog.ts';
import { deprecatedKeys } from '@/domain/configuration/names.ts';
import {
	deprecatedKeyDiagnostics,
	parseRepositoryConfiguration,
	resolveConfiguration,
} from '@/domain/configuration/presets.ts';
import { configurationSchema, issueMessage, operations } from '@/domain/configuration/schema.ts';
import {
	identityOf,
	identityPackageName,
	parseIdentity,
	parseIdentityUpgradingLegacyTypes,
	releaseIdentity,
} from '@/domain/package-identity.ts';
import { registry } from '@/domain/package-publication.ts';
import { record } from '@/domain/parsing/schema-result.ts';
import { packageIdentity, parsePackageIdentity, purlDefinitions } from '@/domain/purl/index.ts';
import { refPolicyValue } from '@/domain/refs.ts';
import { prepareOperation } from '@/domain/release-operation.ts';
import type { ReleaseStart } from '@/domain/release-start.ts';
import { storedReleaseStarts } from '@/domain/release-start.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { fileSource, tagSource } from '@/domain/version-tags.ts';
import { workflowSetup } from '@/domain/workflow-setup.ts';
import type { Contract, Decoded, Encoded, ValidationContext } from '@/kernel/schema/structs.ts';
import {
	decodeSync,
	encodeSync,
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
import { storedConfiguration } from '@/persistence/codecs/configuration.ts';
import { executionTriggerKey, parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import type { ReleasePlan } from '@/release/domain/execution/types.ts';
import { executionId, planIdentity, releaseEventId } from '@/release/domain/identity-keys.ts';
import { loaders } from '@/server/loaders.ts';
import { assertCurrent, renderedConfigurationSchema, schemaPath } from '@/tooling/schema/render.ts';

type Component = Parameters<experimental_AstroContainer['renderToString']>[0];
const componentModule = mutableStruct({
	default: Schema.declare<Component>((value): value is Component => typeof value === 'function'),
});

let world: World;
eachWorld(created => {
	world = created;
});

const storedDocument = mutableStruct({
	diagnostics: mutableArray(Schema.String),
	findings: mutableArray(mutableStruct({ code: Schema.String, severity: Schema.String, message: Schema.String })),
	inventory: mutableStruct({
		diagnostics: mutableArray(Schema.String),
		findings: mutableArray(mutableStruct({ code: Schema.String, severity: Schema.String, message: Schema.String })),
	}),
});
const documentRow = mutableStruct({ document: Schema.String });
async function storedRow(id: number): Promise<string> {
	return decodeSync(
		documentRow,
		await world.db.prepare('SELECT document FROM repositories WHERE id=?').bind(id).first(),
	)
		.document;
}
async function stored(id: number): Promise<Decoded<typeof storedDocument>> {
	return decodeSync(storedDocument, JSON.parse(await storedRow(id)));
}
function diagnostics(reply: Reply): unknown {
	return field(reply.body, 'diagnostics');
}

test('a registry outage is a warning that neither blocks releases nor reaches the deployed row shape', async () => {
	const repository = widget(world.github);
	world.network.serve('registry.npmjs.org', () => new Response('unavailable', { status: 503 }));
	const api = bearer(world, await world.cliSession());

	const discovered = await api('/api/repositories/discover', { repository: 'octo/widget' });
	expect(discovered.status).toBe(200);
	expect(diagnostics(discovered)).toEqual([]);

	const document = await stored(repository.id);
	expect(document.diagnostics).toEqual([]);
	const lookup = document.inventory.findings.filter(entry => entry.code === 'lookup-failed');
	expect(lookup.length).toBe(1);
	expect(lookup[0]?.severity).toBe('warning');
	expect(document.inventory.diagnostics).toEqual(document.inventory.findings.map(entry => entry.message));

	const plan = await api('/api/releases/plan', { repositoryId: repository.id, stream: 'main', version: '1.1.0' });
	expect(plan.status).toBe(200);
});

test('rows written before typed diagnostics still read as blocking', async () => {
	const repository = widget(world.github);
	const api = bearer(world, await world.cliSession());
	await api('/api/repositories/discover', { repository: 'octo/widget' });
	const legacy = decodeSync(looseStruct({ inventory: looseStruct({}) }), JSON.parse(await storedRow(repository.id)));
	delete legacy.findings;
	delete legacy.inventory.findings;
	legacy.diagnostics = ['Configuration invalid'];
	await world.db.prepare('UPDATE repositories SET document=? WHERE id=?').bind(JSON.stringify(legacy), repository.id)
		.run();

	const listed = await api('/api/repositories');
	expect(listed.status).toBe(200);
	expect(Array.isArray(listed.body) ? listed.body.map(entry => field(entry, 'diagnostics')) : undefined).toEqual([[
		'Configuration invalid',
	]]);
	const plan = await api('/api/releases/plan', { repositoryId: repository.id, stream: 'main', version: '1.1.0' });
	expect(plan.status).toBe(422);
});

function jsonBlocks(markdown: string): unknown[] {
	return [...markdown.matchAll(/```json\n([\s\S]*?)```/g)].flatMap(([, body]) => {
		const value: unknown = JSON.parse(body ?? 'null');
		return typeof value === 'object' && value !== null && !Array.isArray(value) ? [value] : [];
	});
}

const widgetSchema = looseStruct({
	streams: looseStruct({
		main: looseStruct({
			release: looseStruct({ publishWhen: Schema.String, workflow: looseStruct({ file: Schema.String }) }),
		}),
	}),
});
type WidgetDocument = Decoded<typeof widgetSchema>;
function widgetDocument(): WidgetDocument {
	return decodeSync(widgetSchema, JSON.parse(widgetConfiguration()));
}

const root = new URL('../../', import.meta.url);
async function shippedConfigurations(): Promise<unknown[]> {
	const read = (path: string): Promise<unknown> => Bun.file(new URL(path, root)).json();
	const presets = await Promise.all(
		['default', 'github-action', 'maintenance', 'npm', 'rust-workspace'].map(name => read(`presets/${name}.json`)),
	);
	return [await read('.github/beepboop.json'), ...presets, JSON.parse(widgetConfiguration('version-pr-merged')), {}];
}
async function documentedFragments(): Promise<unknown[]> {
	return jsonBlocks(await Bun.file(new URL('docs/automation.md', root)).text());
}

test('parsing a parsed configuration returns it unchanged, and stored copies decode to the same value', async () => {
	for (const value of await shippedConfigurations()) {
		const parsed = decodeSync(configurationSchema, value);
		const configuration = parseRepositoryConfiguration(value);
		if (Result.isFailure(configuration)) throw configuration.failure;
		const encoded = JSON.stringify(parsed);
		expect(JSON.stringify(decodeSync(configurationSchema, parsed))).toBe(encoded);
		expect(JSON.stringify(decodeSync(storedConfiguration, JSON.parse(encoded)))).toBe(encoded);
	}
});

const storedRepository = {
	'id': 42,
	'name': 'octo/widget',
	'defaultBranch': 'main',
	'sha': '0123456789abcdef0123456789abcdef01234567',
	'configuration': {
		'winget': {
			'config': 'winget.json',
			'tagPrefix': 'v',
			'automatic': false,
		},
		'extends': [],
		'managers': [
			'npm',
			'workflow',
		],
		'streams': {
			'main': {
				'versionFiles': [
					{
						'path': 'VERSION',
						'format': 'text',
						'prefix': 'v=',
						'suffix': '\n',
						'template': '{version}',
					},
				],
				'packages': [
					'pkg:npm/widget',
				],
				'versioning': 'workspace',
				'concurrency': 'queue',
				'prepare': {
					'strategy': 'managed',
					'version': 'manual',
				},
				'release': {
					'approval': 'merge',
					'workflow': {
						'outputs': [
							{
								'id': 'bin',
								'kind': 'binary',
							},
						],
						'refs': {
							'phase': 'version',
							'prefix': 'v',
							'aliases': [],
							'signed': true,
						},
						'publications': [
							'pkg:npm/widget',
						],
						'file': 'publish.yml',
						'ref': 'main',
						'inputs': {
							'channel': 'stable',
						},
						'required': true,
					},
				},
				'workflows': {
					'mirror': {
						'artifactInputs': [
							{
								'operation': 'release',
								'output': 'bin',
							},
						],
						'platform': {
							'os': 'linux',
							'arch': 'x64',
						},
						'needs': [
							'release',
						],
						'schedule': '0 6 * * 1',
						'file': 'mirror.yml',
						'inputs': {},
						'required': false,
					},
				},
				'required': [
					'pkg:npm/widget',
				],
				'credentials': [
					'npm-token',
				],
				'channels': {
					'stable': 'latest',
					'prerelease': 'next',
				},
			},
		},
		'subscriptions': [
			{
				'id': 'upstream',
				'sourceStream': 'main',
				'source': 'octo/core',
				'event': 'release',
				'stream': 'main',
				'operation': 'mirror',
			},
		],
	},
	'presetShas': {},
	'inventory': {
		'packages': [],
		'workflows': [],
		'managers': [
			'npm',
		],
		'diagnostics': [],
		'publicationOrder': [],
	},
	'diagnostics': [],
	'updatedAt': 0,
};

test('shared-version plans hash package version sources as their original text', async () => {
	const plan: ReleasePlan = {
		_tag: 'Release',
		version: '1.1.0',
		sourceSha: storedRepository.sha,
		edits: [],
		packages: [
			{
				manager: 'npm',
				name: 'widget',
				manifest: 'package.json',
				versionSource: fileSource('package.json', 'version'),
				publication: registry,
				dependencies: [],
			},
			{
				manager: 'go',
				name: 'cli',
				manifest: 'cmd/cli/go.mod',
				versionSource: tagSource('cmd/cli/'),
				publication: registry,
				dependencies: [],
			},
		],
		diagnostics: [],
		requiresPreparation: true,
	};
	expect(await Effect.runPromise(planIdentity(plan))).toBe(
		'1ea2bd9ad6c9bbfb1e420a41a9574742dc16f6d753c08c2fe95f0802b8949334',
	);
});

test('plan identities hash job dependencies under their historical operation names', async () => {
	const observer = { file: 'ci.yml', mode: 'observe' };
	const { configuration } = await Effect.runPromise(resolveConfiguration({
		streams: {
			main: {
				workflows: {
					release: observer,
					lint: { ...observer, file: 'lint.yml' },
					publish: {
						file: 'publish.yml',
						needs: ['release', 'lint'],
						needsJobs: { release: ['plan'], lint: ['check'] },
						inputs: { operation: 'release' },
					},
				},
			},
		},
	}, () => Effect.undefined));
	expect(configuration.streams[defaultStreamName]?.workflows.publish?.needsJobs).toEqual({
		'observe-release': ['plan'],
		lint: ['check'],
	});
	const plan: ReleasePlan = {
		_tag: 'Release',
		version: '1.1.0',
		sourceSha: storedRepository.sha,
		edits: [],
		packages: [],
		diagnostics: [],
		requiresPreparation: true,
	};

	// Produced by the historical encoder on master for the configuration above.
	expect(await Effect.runPromise(planIdentity(plan, { configuration, presetShas: {} }))).toBe(
		'1368d803661378ba926f8511edbe555aacd045da57fd42d07e50bcc91d83dc9a',
	);
});

test('plan identities hash publication dependencies under their historical reference names', async () => {
	const { configuration } = await Effect.runPromise(resolveConfiguration({
		streams: {
			main: {
				workflows: { release: { file: 'ci.yml', mode: 'observe' } },
				needs: {
					'refs:promote': ['pkg:npm/widget'],
					'pkg:npm/widget': ['refs:release', 'pkg:npm/core'],
				},
			},
		},
	}, () => Effect.undefined));
	expect(configuration.streams[defaultStreamName]?.publicationNeeds).toEqual({
		'refs:release': ['pkg:npm/widget'],
		'pkg:npm/widget': ['refs:observe-release', 'pkg:npm/core'],
	});
	const plan: ReleasePlan = {
		_tag: 'Release',
		version: '1.1.0',
		sourceSha: storedRepository.sha,
		edits: [],
		packages: [],
		diagnostics: [],
		requiresPreparation: true,
	};

	// Produced by the historical encoder on master for the configuration above.
	expect(await Effect.runPromise(planIdentity(plan, { configuration, presetShas: {} }))).toBe(
		'9997fa5be6c6ab742c346b29c2754488feb27418fbfbf959402d6e6ff8a26a75',
	);
});

test('stored repositories keep their plan identity and decode under the configuration shape', async () => {
	const repository = decodeRepositoryV1(structuredClone(storedRepository));
	const plan = {
		_tag: 'Release' as const,
		version: '1.1.0',
		sourceSha: storedRepository.sha,
		edits: [],
		packages: [],
		diagnostics: [],
		requiresPreparation: true,
	};
	const planId = await Effect.runPromise(planIdentity(plan, repository));
	expect(planId).toBe('4e4698a1d2eeabb327fb101c304d1bae874a2636ac09a4e43ce0071925e9fa25');
	expect(await Effect.runPromise(executionId(repository.id, defaultStreamName, 'release', { kind: 'plan', planId })))
		.toBe<string>(
			'f9274d828597fbfa4356186d1739f66ed39439b301b9e632e6705f83bd7de9c1',
		);
	expect(releaseEventId({
		repositoryId: repository.id,
		stream: defaultStreamName,
		configurationSha: repository.sha,
		sourceSha: '89abcdef0123456789abcdef0123456789abcdef',
		version: '1.1.0',
		releaseSet: { preparationId: executionIdOf('p1'), group: 'g1', mustPublish: [] },
	})).toBe(
		'release:42:main:0123456789abcdef0123456789abcdef01234567:89abcdef0123456789abcdef0123456789abcdef:1.1.0:p1:g1',
	);

	const renamed = structuredClone(storedRepository);
	const main = renamed.configuration.streams.main;
	const legacyMain = {
		...main,
		versioning: 'independent',
		prepare: { ...main.prepare, bump: 'commit', versionPrMerge: 'squash' },
		release: { ...main.release, approval: 'push' },
		needs: { 'pkg:npm/widget': ['pkg:npm/core'] },
		channels: { stable: 'stable', prerelease: 'beta' },
	};
	const legacyStreams = { ...renamed, configuration: { ...renamed.configuration, streams: { main: legacyMain } } };
	expect(await Effect.runPromise(planIdentity(plan, decodeRepositoryV1(legacyStreams)))).toBe(
		'4c60229d6f7df5e1f3511c3f22c0febde17a26b5dab80e89d617ef645f1e1b17',
	);
	const actionStart = { via: 'action', workflow: 'start-release.yml' } as const;
	const startedStreams = (start: Record<string, unknown>) => ({
		...renamed,
		configuration: { ...renamed.configuration, streams: { main: { ...legacyMain, ...start } } },
	});
	for (const started of [startedStreams({ start: [actionStart] }), startedStreams({ startFrom: [actionStart] })]) {
		const decoded = decodeRepositoryV1(started);
		expect(decoded.configuration?.streams[defaultStreamName]?.startFrom).toEqual([actionStart]);
		expect(await Effect.runPromise(planIdentity(plan, decoded))).toBe(
			'7b248084915426834a555e547156b1b7ffd7b3692ae6252876c220a2a5a47b6d',
		);
	}
	const withSetup = (setup: Record<string, unknown>) => {
		const stored = structuredClone(storedRepository);
		const release = stored.configuration.streams.main.release;
		return {
			...stored,
			configuration: {
				...stored.configuration,
				streams: {
					main: {
						...stored.configuration.streams.main,
						release: { ...release, workflow: { ...release.workflow, setup } },
					},
				},
			},
		};
	};
	const setupFields = { commands: 'npm publish', publicationSteps: {} };
	for (
		const setup of [
			{ ...setupFields, triggers: 'dispatchOnly' },
			{ ...setupFields, existingTriggers: 'replace-with-dispatch' },
		]
	) {
		const decoded = decodeRepositoryV1(withSetup(setup));
		expect(decoded.configuration?.streams[defaultStreamName]?.release.workflow?.setup?.existingTriggers).toBe(
			'replace-with-dispatch',
		);
		expect(await Effect.runPromise(planIdentity(plan, decoded))).toBe(
			'28bb53c32f44146c48d6450858bcf7db5431c43a4ec8c9c9577cda66f18d3251',
		);
	}

	const { configuration } = storedRepository;
	const legacy = {
		...storedRepository,
		configuration: {
			...configuration,
			subscriptions: configuration.subscriptions.map(subscription => ({ ...subscription, workflow: 'ci.yml' })),
			streams: {
				main: {
					...configuration.streams.main,
					workflows: {
						...configuration.streams.main.workflows,
						prepare: { file: 'mirror.yml', inputs: {}, required: true },
					},
				},
			},
		},
	};
	expect(decodeRepositoryV1(legacy).configuration?.subscriptions[0]).toMatchObject({ workflow: 'ci.yml' });
	expect(safeDecode(configurationSchema, legacy.configuration).success).toBe(false);
});

test('refresh blocks a prepare operation configured under workflows', async () => {
	const repository = widget(world.github);
	const configuration = widgetDocument();
	configuration.streams.main.workflows = { prepare: { file: 'publish.yml' } };
	world.github.push(repository, { '.github/beepboop.json': JSON.stringify(configuration) }, 'Shadow prepare');
	passChecks(repository, world.github.head(repository));
	const api = bearer(world, await world.cliSession());

	const discovered = await api('/api/repositories/discover', { repository: 'octo/widget' });
	expect(discovered.status).toBe(200);
	expect(diagnostics(discovered)).toEqual([
		'streams.main.workflows.prepare: prepare is configured under prepare.workflow',
	]);
	const plan = await api('/api/releases/plan', { repositoryId: repository.id, stream: 'main', version: '1.1.0' });
	expect(plan.status).toBe(422);
});

test('editors validate with the published schema and refuse what refresh refuses', async () => {
	const published = new Validator(Result.getOrThrow(record(await Bun.file(schemaPath).json())), '2020-12', false);
	for (const value of await shippedConfigurations()) expect(published.validate(value).errors).toEqual([]);
	for (const value of await documentedFragments()) {
		if (safeDecode(configurationSchema, value).success) expect(published.validate(value).errors).toEqual([]);
	}
	for (
		const value of [
			{ streams: { main: { workflows: { publish: { file: 'nested/publish.yml' } } } } },
			{ extends: ['owner/presets'] },
			{ streams: { main: { release: { approval: 'sometimes' } } } },
			{ subscriptions: [{ id: 'hook', source: 'octo/tool', event: 'workflow_run', stream: 'main', operation: 'x' }] },
		]
	) {
		expect(published.validate(value).valid).toBe(false);
		expect(safeDecode(configurationSchema, value).success).toBe(false);
	}
});

test('workflow setup rejects unknown keys before normalization in runtime and published schemas', async () => {
	const published = new Validator(Result.getOrThrow(record(await Bun.file(schemaPath).json())), '2020-12', false);
	for (const setup of [{ comands: 'npm publish' }, { file: 'other.yml' }, { existingTrigers: 'preserve' }]) {
		const document = { streams: { main: { release: { workflow: { file: 'publish.yml', setup } } } } };
		expect(safeDecode(workflowSetup, setup).success).toBe(false);
		expect(safeDecode(configurationSchema, document).success).toBe(false);
		expect(Result.isFailure(parseRepositoryConfiguration(document))).toBe(true);
		expect(published.validate(document).valid).toBe(false);
	}
	expect(decodeSync(workflowSetup, { commands: 'npm publish', triggers: 'dispatchOnly' })).toEqual({
		commands: 'npm publish',
		publicationSteps: {},
		existingTriggers: 'replace-with-dispatch',
	});
	expect(decodeSync(workflowSetup, {})).toEqual({
		commands: '',
		publicationSteps: {},
		existingTriggers: 'keep-and-report',
	});
	expect(decodeSync(workflowSetup, { existingTriggers: 'replace-with-dispatch', triggers: 'preserve' })).toEqual({
		commands: '',
		publicationSteps: {},
		existingTriggers: 'replace-with-dispatch',
	});
	expect(encodeSync(workflowSetup, decodeSync(workflowSetup, { triggers: 'preserve' }))).toEqual({
		commands: '',
		publicationSteps: {},
		existingTriggers: 'keep-and-block-conflicts',
	});
});

test('schema:check refuses a hand-edited schema file', async () => {
	const directory = await mkdtemp(join(tmpdir(), 'beepboop-schema-'));
	const current = join(directory, 'current.json');
	const edited = join(directory, 'edited.json');
	try {
		const rendered = await Effect.runPromise(renderedConfigurationSchema);
		await Bun.write(current, rendered);
		await Effect.runPromise(assertCurrent(current));
		const published = decodeSync(
			looseStruct({
				properties: looseStruct({
					managers: looseStruct({ items: looseStruct({ enum: mutableArray(Schema.String) }) }),
				}),
			}),
			JSON.parse(rendered),
		);
		published.properties.managers.items.enum.push('homebrew');
		await Bun.write(edited, jsonFile(published, '\t'));
		await expect(Effect.runPromise(assertCurrent(edited))).rejects.toThrow('The configuration schema is stale');
	} finally {
		await rm(directory, { recursive: true, force: true });
	}
}, 30_000);

type Stream = WidgetDocument['streams']['main'];
interface Finding {
	name: string;
	codes: string[];
	edit: (stream: Stream) => void;
}
const lateFailures: Finding[] = [
	{
		name: 'a stream package that discovery never finds',
		codes: ['unknown-reference'],
		edit: stream => {
			stream.packages = ['pkg:npm/widget', 'pkg:npm/gadget'];
		},
	},
	{
		name: 'a companion module that discovery never finds',
		codes: ['unknown-reference'],
		edit: stream => {
			stream.companionModules = ['pkg:golang/github.com/octo/widget/go'];
		},
	},
	{
		name: 'a release whose workflow file is missing',
		codes: ['binding-missing'],
		edit: stream => {
			stream.release.workflow.file = 'release.yml';
		},
	},
	{
		name: 'a release dependency whose workflow cannot be dispatched',
		codes: ['binding-not-dispatchable'],
		edit: stream => {
			stream.release.workflow.needs = ['lint'];
			stream.workflows = { lint: { file: 'ci.yml' } };
		},
	},
	{
		name: 'a release with a wildcard ref',
		codes: ['wildcard-ref'],
		edit: stream => {
			stream.release.workflow.ref = 'release/*';
		},
	},
	{
		name: 'a per-package workflow without a package input',
		codes: ['each-package-input'],
		edit: stream => {
			stream.workflows = { mirror: { file: 'publish.yml', each: 'package', needs: ['release'] } };
		},
	},
	{
		name: 'a version file missing from the tree',
		codes: ['version-file-missing'],
		edit: stream => {
			stream.versionFiles = [{ path: 'VERSION', format: 'text', prefix: 'version=', suffix: '\n' }];
		},
	},
];
const workingConfigurations: Finding[] = [
	{
		name: 'a workflow preparation strategy without a workflow',
		codes: ['binding-missing'],
		edit: stream => {
			stream.prepare = { strategy: 'workflow' };
		},
	},
	{
		name: 'a versioned package reference',
		codes: ['versioned-reference'],
		edit: stream => {
			stream.packages = ['pkg:npm/widget@1.0.0'];
		},
	},
	{
		name: 'a companion module that is not a Go module versioned by tags',
		codes: ['companion-module'],
		edit: stream => {
			stream.companionModules = ['pkg:npm/widget'];
		},
	},
	{
		name: 'a custom operation whose workflow file is missing',
		codes: ['binding-missing'],
		edit: stream => {
			stream.workflows = { lint: { file: 'lint.yml' } };
		},
	},
	{
		name: 'a custom operation served by observation through begin',
		codes: ['binding-not-dispatchable', 'wildcard-ref'],
		edit: stream => {
			stream.workflows = { lint: { file: 'ci.yml', ref: 'release/*' } };
		},
	},
	{
		name: 'a required publication no release group can cover',
		codes: ['required-uncovered'],
		edit: stream => {
			stream.versionScope = 'per-package';
			stream.mustPublish = ['pkg:npm/widget', 'pkg:npm/gadget'];
		},
	},
	{
		name: 'a required publication only the release run reports',
		codes: ['required-uncovered'],
		edit: stream => {
			stream.mustPublish = ['pkg:npm/widget', 'pkg:github/octo/widget'];
		},
	},
	{
		name: 'required publications a release stage without listed publications covers',
		codes: [],
		edit: stream => {
			stream.release.workflow = { file: stream.release.workflow.file };
			stream.mustPublish = ['pkg:npm/widget', 'pkg:github/octo/widget'];
		},
	},
];

const finding = mutableStruct({ code: Schema.String, severity: Schema.String, message: Schema.String });
async function refreshed(edit: (configuration: WidgetDocument) => void, message: string) {
	const repository = widget(world.github);
	const configuration = widgetDocument();
	edit(configuration);
	world.github.push(repository, { '.github/beepboop.json': JSON.stringify(configuration) }, message);
	passChecks(repository, world.github.head(repository));
	const api = bearer(world, await world.cliSession());
	const discovered = await api('/api/repositories/discover', { repository: 'octo/widget' });
	expect(discovered.status).toBe(200);
	const findings = (await stored(repository.id)).findings.map(entry => decodeSync(finding, entry));
	const plan = await api('/api/releases/plan', { repositoryId: repository.id, stream: 'main', version: '1.1.0' });
	return { discovered, findings, plan };
}
for (const failure of lateFailures) {
	test(`refresh blocks ${failure.name}`, async () => {
		const { discovered, findings, plan } = await refreshed(
			configuration => failure.edit(configuration.streams.main),
			failure.name,
		);
		const blocking = findings.filter(entry => entry.severity === 'blocking');
		expect(blocking.map(entry => entry.code)).toEqual(failure.codes);
		expect(diagnostics(discovered)).toEqual(blocking.map(entry => entry.message));
		expect(plan.status).toBe(422);
		expect(field(field(plan.body, 'problem'), 'diagnostics')).toEqual(
			blocking.map(entry => expect.objectContaining({ code: entry.code, message: entry.message })),
		);
	});
}
for (const working of workingConfigurations) {
	test(`refresh warns about ${working.name} and keeps planning`, async () => {
		const { discovered, findings, plan } = await refreshed(
			configuration => working.edit(configuration.streams.main),
			working.name,
		);
		expect(findings.filter(entry => entry.severity === 'blocking')).toEqual([]);
		expect(findings.map(entry => entry.code)).toEqual(working.codes);
		expect(diagnostics(discovered)).toEqual([]);
		expect(plan.status).toBe(200);
	});
}

test('refresh finds bindings by path when the workflow manager is excluded', async () => {
	const { findings, plan } = await refreshed(configuration => {
		configuration.managers = ['npm'];
	}, 'Skip workflow discovery');
	expect(findings).toEqual([]);
	expect(plan.status).toBe(200);
});

test('setup preview blocks a proposal that refresh would refuse', async () => {
	const repository = widget(world.github);
	const configuration = widgetDocument();
	configuration.streams.main.versionFiles = [{ path: 'VERSION', format: 'text', prefix: 'version=', suffix: '\n' }];
	world.github.push(repository, { '.github/beepboop.json': JSON.stringify(configuration) }, 'Missing version file');
	const api = bearer(world, await world.cliSession());

	const preview = await api('/api/repositories/setup/preview', { repository: 'octo/widget' });
	expect(preview.status).toBe(200);
	expect(field(preview.body, 'blockers')).toEqual(
		expect.arrayContaining(['Stream main edits VERSION, which does not exist']),
	);
});

test('setup preview names each schema problem in an invalid configuration', async () => {
	const repository = widget(world.github);
	const configuration = widgetDocument();
	configuration.streams.main.release.publishWhen = 'sometimes';
	world.github.push(repository, { '.github/beepboop.json': JSON.stringify(configuration) }, 'Bad approval');
	const api = bearer(world, await world.cliSession());

	const preview = await api('/api/repositories/setup/preview', { repository: 'octo/widget' });
	expect(preview.status).toBe(422);
	expect(field(field(preview.body, 'problem'), 'diagnostics')).toEqual([
		expect.objectContaining({
			code: 'invalid-configuration',
			subject: { kind: 'file', path: '.github/beepboop.json' },
		}),
	]);
	expect(field(preview.body, 'error')).toContain('streams.main.release.publishWhen');
});

const retiredKeys = looseStruct({
	configuration: looseStruct({
		streams: looseStruct({
			main: looseStruct({ release: looseStruct({ workflow: looseStruct({}) }) }),
		}),
	}),
});
function withRetiredKeys(document: unknown): Decoded<typeof retiredKeys> {
	const parsed = decodeSync(retiredKeys, document);
	parsed.configuration.retired = true;
	parsed.configuration.streams.main.retired = true;
	parsed.configuration.streams.main.release.workflow.retired = true;
	parsed.findings = [{ code: 'retired-check', severity: 'warning', message: 'A check this version removed' }];
	return parsed;
}

test('stored rows and journal entries with keys this version does not know still read and release', async () => {
	const token = await world.cliSession();
	const repository = await discoveredWidget(world, token);
	const api = bearer(world, token);
	await world.db.prepare('UPDATE repositories SET document=? WHERE id=?')
		.bind(JSON.stringify(withRetiredKeys(JSON.parse(await storedRow(repository.id)))), repository.id).run();
	await world.db.prepare('INSERT INTO grants(id,alias,repository_id,document) VALUES(?,?,?,?)').bind(
		'grant-1',
		'npm-token',
		repository.id,
		JSON.stringify({
			id: 'grant-1',
			alias: 'npm-token',
			repositoryId: repository.id,
			repository: repository.name,
			operation: 'release',
			workflow: 'publish.yml',
			ref: 'refs/heads/main',
			delivery: 'runtime',
			retired: true,
		}),
	).run();

	const listed = await api('/api/repositories');
	expect(listed.status).toBe(200);
	expect(Array.isArray(listed.body) ? listed.body.map(entry => typeof field(entry, 'configuration')) : []).toEqual([
		'object',
	]);
	const credentials = await api('/api/credentials');
	expect(credentials.status).toBe(200);
	expect(field(credentials.body, 'grants')).toEqual([expect.objectContaining({ id: 'grant-1' })]);

	const request = { repositoryId: repository.id, stream: 'main', version: '1.1.0' };
	const plan = await api('/api/releases/plan', request);
	expect(plan.status).toBe(200);
	const prepared = await api('/api/releases/prepare', {
		...request,
		sourceSha: field(plan.body, 'sourceSha'),
		planId: field(plan.body, 'planId'),
	});
	expect(prepared.status).toBe(200);
	const storage = world.coordinators.instance(String(repository.id)).storage;
	const key = `execution:${String(field(prepared.body, 'id'))}`;
	await storage.put(key, withRetiredKeys(await storage.get(key)));
	await world.wait(20_000);
	expect(repository.pulls.length).toBe(1);
});

test('a package identity names the package the way its registry does', () => {
	const packages: { manager: ManagerName; name: string }[] = [
		{ manager: 'vscode', name: 'acme.tool' },
		{ manager: 'jsr', name: '@kjanat/micro509' },
		{ manager: 'npm', name: '@kjanat/svg-toolkit' },
		{ manager: 'npm', name: 'widget' },
		{ manager: 'cargo', name: 'svg-data' },
		{ manager: 'go', name: 'github.com/octo/widget/go' },
	];
	expect(packages.map(pkg => identityPackageName(identityOf({ ...pkg, version: '1.0.0' })))).toEqual(
		packages.map(pkg => pkg.name),
	);
});

test('stored identities crash and outside package input stays a Result', () => {
	const broken = { type: 'npm', name: '' };
	expect(identityOf({ manager: 'npm', name: 'widget', version: '1.0.0' }).name).toBe('widget');
	expect(releaseIdentity('pkg:npm/widget@1.0.0').version).toBe('1.0.0');
	expect(packageIdentity('pkg:npm/widget@1.0.0').name).toBe('widget');
	expect(purlDefinitions.get('npm')?.type).toBe('npm');
	expect(() => identityOf({ manager: 'npm', name: 'widget', identity: broken })).toThrow();
	expect(() => releaseIdentity(broken)).toThrow();
	expect(() => packageIdentity(broken)).toThrow();
	expect(Result.isFailure(parseIdentity({ manager: 'jsr', name: 'widget', version: '1.0.0' }))).toBe(true);
	expect(Result.isFailure(parseIdentityUpgradingLegacyTypes('pkg:npm/'))).toBe(true);
	expect(Result.isFailure(parsePackageIdentity(broken))).toBe(true);

	const raw: unknown = JSON.parse(widgetConfiguration());
	const edited = decodeSync(
		looseStruct({
			streams: looseStruct({ main: looseStruct({ packages: mutableArray(Schema.String) }) }),
		}),
		raw,
	);
	edited.streams.main.packages = ['pkg:npm/'];
	expect(safeDecode(configurationSchema, edited).success).toBe(false);
	expect(Result.isFailure(parseRepositoryConfiguration(edited))).toBe(true);

	const configuration = decodeSync(configurationSchema, JSON.parse(widgetConfiguration()));
	const main = configuration.streams[defaultStreamName];
	if (main === undefined) throw new Error('Missing main stream');
	main.packages = ['pkg:npm/', 'pkg:npm/widget@1.2.3'];
	const diagnostics = validateAgainst(
		configuration,
		{ packages: [], workflows: [], managers: [], diagnostics: [], publicationOrder: [] },
		{ paths: ['.github/workflows/publish.yml', '.github/workflows/ci.yml'] },
	);
	expect(
		diagnostics.some(entry => entry.code === 'versioned-reference' && entry.message.includes('pkg:npm/widget@1.2.3')),
	)
		.toBe(true);
});

test('the parser and schema agree on tag prefixes with directories', () => {
	const document = (prefix: string) => ({
		streams: {
			main: {
				versionSource: { kind: 'tags', prefix },
				release: { workflow: { file: 'publish.yml', refs: { phase: 'version', prefix } } },
			},
		},
	});
	for (
		const [prefix, valid] of [
			['tools/v', true],
			['a/b/v', true],
			['../v', false],
			['/v', false],
			['a//v', false],
		] as const
	) {
		expect(Result.isSuccess(parseRepositoryConfiguration(document(prefix)))).toBe(valid);
		expect(safeDecode(configurationSchema, document(prefix)).success).toBe(valid);
	}
});

test('distribution refs require signed immutable version publication in every configuration decoder', async () => {
	const published = new Validator(Result.getOrThrow(record(await Bun.file(schemaPath).json())), '2020-12', false);
	for (
		const [phase, signed, immutable, valid] of [
			['version', true, true, true],
			['version', true, false, false],
			['version', true, undefined, false],
			['version', false, true, false],
			['aliases', true, true, false],
		] as const
	) {
		const policy = {
			phase,
			signed,
			...(immutable === undefined ? {} : { immutable }),
			distribution: { files: ['dist/main.mjs'], ancestry: 'ours' },
		};
		const document = { streams: { main: { release: { workflow: { file: 'publish.yml', refs: policy } } } } };
		expect(Result.isSuccess(parseRepositoryConfiguration(document))).toBe(valid);
		expect(safeDecode(configurationSchema, document).success).toBe(valid);
		expect(safeDecode(refPolicyValue, { ...policy, prefix: 'v', aliases: [] }).success).toBe(valid);
		expect(published.validate(document).valid).toBe(valid);
	}
	const repeated = {
		phase: 'version',
		signed: true,
		immutable: true,
		distribution: { files: ['dist/main.mjs', 'dist/main.mjs'], ancestry: 'ours' },
	};
	const document = { streams: { main: { release: { workflow: { file: 'publish.yml', refs: repeated } } } } };
	const decoded = safeDecode(configurationSchema, document);
	expect(decoded.success ? [] : schemaIssues(decoded.error).map(issueMessage)).toContain(
		'streams.main.release.workflow.refs.distribution.files: Use distinct, non-overlapping repository-relative distribution file paths outside Git and workflows',
	);
});

test('a subscription that names an Object.prototype member as its stream is refused', () => {
	const document = {
		streams: { main: { workflows: { build: { file: 'build.yml' } } } },
		subscriptions: [{ id: 's', source: 'octo/tool', event: 'release', stream: 'constructor', operation: 'name' }],
	};
	const decoded = safeDecode(configurationSchema, document);
	expect(decoded.success ? [] : schemaIssues(decoded.error).map(issueMessage)).toEqual([
		'subscriptions.0.operation: Subscription references an unknown operation',
	]);
});

test('a subscription names an operation that the stream configures, prepare and release included', () => {
	const subscribed = (operation: string, release?: { workflow: { file: string } }) =>
		safeDecode(configurationSchema, {
			streams: { main: { workflows: { build: { file: 'build.yml' } }, ...(release ? { release } : {}) } },
			subscriptions: [{ id: 's', source: 'octo/tool', event: 'release', stream: 'main', operation }],
		});
	const issues = (decoded: ReturnType<typeof subscribed>) =>
		decoded.success ? [] : schemaIssues(decoded.error).map(issueMessage);
	expect(issues(subscribed('build'))).toEqual([]);
	expect(issues(subscribed('release', { workflow: { file: 'release.yml' } }))).toEqual([]);
	expect(issues(subscribed('release'))).toEqual([
		'subscriptions.0.operation: Subscription references an unknown operation',
	]);
	expect(issues(subscribed('Not An Operation'))).toEqual([
		'subscriptions.0.operation: Expected "prepare" | "release"',
		'subscriptions.0.operation: Expected a valid value',
	]);
	const decoded = subscribed('build');
	if (!decoded.success) throw decoded.error;
	expect(decoded.data.subscriptions[0]).toMatchObject({ operation: configuredOperationNamed('build') });
});

test('operations are keyed by operation name and skip keys that name no configured operation', () => {
	const decoded = decodeSync(configurationSchema, {
		streams: { main: { workflows: { build: { file: 'build.yml' } }, prepare: { workflow: { file: 'prepare.yml' } } } },
	});
	const stream = decoded.streams[defaultStreamName];
	if (!stream) throw new Error('main is missing');
	const build = stream.workflows.build;
	if (!build) throw new Error('build is missing');
	const keyed = operations({ ...stream, workflows: { ...stream.workflows, 'Bad Key': build, release: build } });
	expect([...keyed.keys()]).toEqual([configuredOperationNamed('build'), prepareOperation]);
});

test('the parser and schema agree on job gates', () => {
	const document = (needsJobs: unknown, mode = 'observe') => ({
		streams: {
			main: {
				release: { workflow: { file: 'publish.yml' } },
				needs: { 'pkg:cargo/cli': ['pkg:cargo/core'] },
				workflows: {
					'observe-release': { file: 'release.yml', mode, ref: 'refs/tags/v*', needs: ['release'] },
					crates: { file: 'crates.yml', needs: ['observe-release'], needsJobs },
				},
			},
		},
	});
	for (
		const [value, valid] of [
			[document({ 'observe-release': ['plan', 'build_all', 'Assemble-1'] }), true],
			[document({ release: ['plan'] }), false],
			[document({ 'observe-release': ['plan'] }, 'dispatch'), false],
			[document({ 'observe-release': [] }), false],
			[document({ 'observe-release': ['1plan'] }), false],
		] as const
	) {
		expect(Result.isSuccess(parseRepositoryConfiguration(value))).toBe(valid);
		expect(safeDecode(configurationSchema, value).success).toBe(valid);
	}
	const parsed = decodeSync(configurationSchema, document({ 'observe-release': ['plan'] }));
	const encoded = decodeSync(storedConfiguration, parsed).streams[defaultStreamName];
	expect(encoded?.workflows.crates?.needsJobs).toEqual({ 'observe-release': ['plan'] });
	expect(encoded?.publicationNeeds).toEqual({ 'pkg:cargo/cli': ['pkg:cargo/core'] });
	const legacy = parseRepositoryConfiguration(document({ 'observe-release': ['plan'] }));
	if (Result.isFailure(legacy)) throw new Error('The parser rejected a valid job gate');
});

test('the configuration schema checks operation dependencies, schedules and WinGet settings', () => {
	const document = (workflows: Record<string, unknown>, winget?: unknown) => ({
		streams: { main: { release: { workflow: { file: 'publish.yml' } }, workflows } },
		...(winget === undefined ? {} : { winget }),
	});
	for (
		const [value, valid] of [
			[document({ build: { file: 'build.yml', needs: ['release'] } }), true],
			[document({ build: { file: 'build.yml', needs: ['missing'] } }), false],
			[document({ a: { file: 'a.yml', needs: ['b'] }, b: { file: 'b.yml', needs: ['a'] } }), false],
			[document({ nightly: { file: 'nightly.yml', schedule: '0 6 * * 1' } }), true],
			[document({ nightly: { file: 'nightly.yml', schedule: '0 6 * *' } }), false],
			[document({ nightly: { file: 'nightly.yml', schedule: '0 25 * * *' } }), false],
			[document({}, { config: 'winget/widget.json' }), true],
			[document({}, { config: 'winget/widget.json', tagPrefix: 'release-' }), true],
			[document({}, { config: '/winget/widget.json' }), false],
			[document({}, { config: 'winget/../widget.json' }), false],
			[document({}, { config: 'winget/widget.yaml' }), false],
			[document({}, { config: 'winget/widget.json', tagPrefix: 'a/v' }), false],
		] as const
	) {
		expect(Result.isSuccess(parseRepositoryConfiguration(value))).toBe(valid);
	}

	const fourFields = safeDecode(configurationSchema, document({ nightly: { file: 'n.yml', schedule: '0 6 * *' } }));
	expect(fourFields.success ? [] : schemaIssues(fourFields.error).map(issueMessage)).toEqual([
		'streams.main.workflows.nightly.schedule: Schedules use five-field UTC cron',
	]);
	const winget = { config: 'winget/widget.json', tagPrefix: 'v', automatic: false };
	expect(decodeSync(configurationSchema, document({}, { config: 'winget/widget.json' })).winget).toEqual(winget);

	const broken = document({ a: { file: 'a.yml', needs: ['b', 'missing'] }, b: { file: 'b.yml', needs: ['a'] } });
	const schema = safeDecode(configurationSchema, broken);
	expect(schema.success ? [] : schemaIssues(schema.error).map(issueMessage)).toEqual([
		'streams.main.workflows.a: Operation dependency cycle',
		'streams.main.workflows.a.needs: Unknown dependency missing',
	]);
	const backfillDependency = safeDecode(
		configurationSchema,
		document({
			build: { file: 'build.yml', needs: ['recovery'] },
			recovery: { file: 'recovery.yml', mode: 'dispatch', backfill: true },
		}),
	);
	expect(backfillDependency.success ? [] : schemaIssues(backfillDependency.error).map(issueMessage)).toEqual([
		'streams.main.workflows.build.needs: Operation build cannot depend on backfill recovery',
	]);
	const unknown = safeDecode(configurationSchema, document({ build: { file: 'build.yml', needs: ['missing'] } }));
	expect(unknown.success ? [] : schemaIssues(unknown.error).map(issueMessage)).toEqual([
		'streams.main.workflows.build.needs: Unknown dependency missing',
	]);
	const unnamed = safeDecode(
		configurationSchema,
		document({ build: { file: 'build.yml', needs: ['Not An Operation'] } }),
	);
	expect(unnamed.success ? [] : schemaIssues(unnamed.error).map(issueMessage)).toEqual([
		'streams.main.workflows.build.needs: Unknown dependency Not An Operation',
	]);
});

test('invalid record keys and explicit null stay invalid in the runtime and published schema', async () => {
	const validator = new Validator(await Bun.file(new URL('../../schemas/v1.json', import.meta.url)).json());
	for (
		const value of [
			{ streams: { 'bad key': {} } },
			{ streams: { main: { workflows: { 'bad key': { file: 'ci.yml' } } } } },
			{ extends: null },
			{ streams: { main: { packages: null } } },
			{ streams: { main: { unexpected: true } } },
		]
	) {
		expect(safeDecode(configurationSchema, value).success).toBe(false);
		expect(validator.validate(value).valid).toBe(false);
	}
});

test('a deprecated key loads under its new name and warns in the refresh, the setup preview and the dashboard', async () => {
	const repository = widget(world.github);
	const document = decodeSync(
		looseStruct({ streams: looseStruct({ main: looseStruct({ release: Schema.Unknown }) }) }),
		JSON.parse(widgetConfiguration('version-pr-merged')),
	);
	const { release, ...main } = document.streams.main;
	const legacy = { ...document, streams: { main: { ...main, promote: release } } };
	world.github.push(repository, { '.github/beepboop.json': JSON.stringify(legacy) }, 'Keep the promote key');
	passChecks(repository, world.github.head(repository));
	const api = bearer(world, await world.cliSession());
	const warning = '.github/beepboop.json: streams.main.promote is deprecated. Use streams.main.release.';

	const discovered = await api('/api/repositories/discover', { repository: 'octo/widget' });
	expect(discovered.status).toBe(200);
	expect(field(discovered.body, 'findings')).toEqual([
		{
			code: 'deprecated-key',
			severity: 'warning',
			subject: { kind: 'file', path: '.github/beepboop.json' },
			message: warning,
		},
	]);
	expect(diagnostics(discovered)).toEqual([]);
	const configuration = field(field(field(discovered.body, 'configuration'), 'streams'), 'main');
	expect(field(field(configuration, 'release'), 'publishWhen')).toBe('version-pr-merged');
	const plan = await api('/api/releases/plan', { repositoryId: repository.id, stream: 'main', version: '1.1.0' });
	expect(plan.status).toBe(200);

	const preview = await api('/api/repositories/setup/preview', { repository: 'octo/widget' });
	expect(preview.status).toBe(200);
	expect(field(preview.body, 'notes')).toEqual(expect.arrayContaining([warning]));

	const data = await world.run(loaders.repositories({ env: world.env, actor: adminSubject, query: {} }));
	const loaded: unknown = await import(join(import.meta.dir, '../../src/components/Repositories.astro'));
	const html = await (await experimental_AstroContainer.create()).renderToString(
		decodeSync(componentModule, loaded).default,
		{ props: { data }, request: new Request(`${origin}/repositories`) },
	);
	expect(html).toContain(`<p class="notice">${warning}</p>`);
});

test('deprecated keys name the file or preset that uses them', async () => {
	const preset = {
		streams: {
			main: {
				versioning: 'workspace',
				prepare: { bump: 'pr' },
				workflows: { mirror: { file: 'mirror.yml', setup: { triggers: 'review' } } },
			},
		},
	};
	const file = {
		extends: ['github>octo/presets:release#' + 'a'.repeat(40)],
		streams: {
			main: {
				promote: { approval: 'merge', workflow: { file: 'release.yml', setup: { triggers: 'preserve' } } },
				workflows: { release: { file: 'release.yml', mode: 'observe' } },
			},
		},
	};
	const resolved = await Effect.runPromise(
		resolveConfiguration(file, () => Effect.succeed({ value: preset, sha: 'b'.repeat(40) })),
	);
	expect(resolved.configuration.streams[defaultStreamName]?.release.publishWhen).toBe('version-pr-merged');
	expect(deprecatedKeyDiagnostics(resolved.deprecatedKeys).map(entry => entry.message)).toEqual([
		'.github/beepboop.json: streams.main.promote is deprecated. Use streams.main.release.',
		'.github/beepboop.json: streams.main.workflows.release is deprecated. Use streams.main.workflows.observe-release.',
		'.github/beepboop.json: streams.main.promote.approval is deprecated. Use streams.main.release.publishWhen.',
		'.github/beepboop.json: streams.main.promote.workflow.setup.triggers is deprecated. Use streams.main.release.workflow.setup.existingTriggers.',
		'Preset github>octo/presets:release#' + 'a'.repeat(40)
		+ ': streams.main.versioning is deprecated. Use streams.main.versionScope.',
		'Preset github>octo/presets:release#' + 'a'.repeat(40)
		+ ': streams.main.prepare.bump is deprecated. Use streams.main.prepare.versionLands.',
		'Preset github>octo/presets:release#' + 'a'.repeat(40)
		+ ': streams.main.workflows.mirror.setup.triggers is deprecated. Use streams.main.workflows.mirror.setup.existingTriggers.',
	]);
	expect(deprecatedKeys({ streams: { main: { release: { publishWhen: 'version-pr-merged' } } } })).toEqual([]);
});

test('a stream keeps only its action start, and stored dashboard and CLI starts decode away', () => {
	const action: ReleaseStart = { via: 'action', workflow: 'start-release.yml' };
	const decoded = decodeSync(configurationSchema, { streams: { main: { startFrom: [{ via: 'dashboard' }, action] } } });
	expect(decoded.streams[defaultStreamName]?.startFrom).toEqual([action]);
	expect(decodeSync(storedReleaseStarts, [{ via: 'cli' }, action, { via: 'dashboard' }])).toEqual([action]);
});
