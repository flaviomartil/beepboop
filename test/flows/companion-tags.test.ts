import { expect, test } from 'bun:test';
import { widgetConfiguration } from '@root/test/support/repositories.ts';
import { streamName } from '@root/test/support/streams.ts';
import { Effect, Result, Schema, Struct } from 'effect';
import { companionProposals } from '@/discovery/domain/analysis/companions.ts';
import { validateAgainst } from '@/discovery/validation/validate.ts';
import { binaries } from '@/domain/binary-platforms.ts';
import { parseRepositoryConfiguration } from '@/domain/configuration/presets.ts';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import type { Inventory, Package, RepositoryRecord, Snapshot } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import { registry } from '@/domain/package-publication.ts';
import type { RefPolicy } from '@/domain/refs.ts';
import { requireReady } from '@/domain/repository.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { fileSource, tagSource } from '@/domain/version-tags.ts';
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
import { storedConfiguration } from '@/persistence/codecs/configuration.ts';
import { createExecution } from '@/release/domain/execution/execution.ts';
import { executionTriggerKey, parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import { planRefs, refsLanded, streamModuleTagPrefixes } from '@/release/domain/refs.ts';

const commit = 'a'.repeat(40);
const policy: RefPolicy = { phase: 'version', prefix: 'rshellcheck-v', aliases: [], signed: false };
const goModule: Package = {
	manager: 'go',
	name: 'github.com/octo/shellcheck/go',
	manifest: 'go/go.mod',
	versionSource: tagSource('go/v'),
	publication: registry,
	dependencies: [],
};
const crate: Package = {
	manager: 'cargo',
	name: 'rshellcheck',
	version: '1.0.0',
	manifest: 'Cargo.toml',
	versionSource: fileSource('Cargo.toml', 'package.version'),
	publication: registry,
	dependencies: [],
};
const module = packageId(goModule), cargo = packageId(crate);

test('a stream pushes the tag of each companion module beside its own tag', async () => {
	const packages = [goModule, crate];
	const stream = { packages: [cargo], companionModules: [module] };
	expect(streamModuleTagPrefixes(packages, stream)).toEqual(['go/v']);
	const changes = await Effect.runPromise(
		planRefs(policy, '1.1.0', commit, [], streamModuleTagPrefixes(packages, stream)),
	);
	expect(changes.map(change => [change.name, change.commit, change.annotated])).toEqual([
		['rshellcheck-v1.1.0', commit, true],
		['go/v1.1.0', commit, true],
	]);
});

test('the refs of a release have landed when each planned tag is annotated on the release commit', async () => {
	const tag = (name: string, target = commit, oid = 'b'.repeat(40)) => ({ name, oid, commit: target });
	const landed = (refs: ReturnType<typeof tag>[]) =>
		Effect.runPromise(refsLanded(policy, '1.1.0', commit, refs, ['go/v']));
	expect(await landed([tag('rshellcheck-v1.1.0'), tag('go/v1.1.0')])).toBe(true);
	expect(await landed([tag('rshellcheck-v1.1.0')])).toBe(false);
	expect(await landed([tag('rshellcheck-v1.1.0'), tag('go/v1.1.0', commit, commit)])).toBe(false);
	expect(await landed([tag('rshellcheck-v1.1.0'), tag('go/v1.1.0', 'c'.repeat(40))])).toBe(false);
});

test('a stream without companion modules pushes only its own tag', async () => {
	const packages = [goModule, crate];
	expect(streamModuleTagPrefixes(packages, { packages: [cargo] })).toEqual([]);
	expect(streamModuleTagPrefixes(packages, undefined)).toEqual([]);
	const changes = await Effect.runPromise(planRefs(policy, '1.1.0', commit, [], streamModuleTagPrefixes(packages, {})));
	expect(changes.map(change => change.name)).toEqual(['rshellcheck-v1.1.0']);
});

test('a module named in packages and companionModules is tagged once', () => {
	expect(streamModuleTagPrefixes([goModule], { packages: [module], companionModules: [module] })).toEqual(['go/v']);
});

test('companionModules reads the same through the schema, the parser and the stored codec', () => {
	const document = decodeSync(
		looseStruct({ streams: looseStruct({ main: looseStruct({}) }) }),
		JSON.parse(widgetConfiguration()),
	);
	document.streams.main.companionModules = [module];
	const parsed = decodeSync(configurationSchema, document);
	expect(parsed.streams[defaultStreamName]?.companionModules).toEqual([module]);
	const configuration = parseRepositoryConfiguration(document);
	if (Result.isFailure(configuration)) throw configuration.failure;
	expect(configuration.success.streams[defaultStreamName]?.companionModules).toEqual([module]);
	const encoded = JSON.stringify(parsed);
	expect(JSON.stringify(decodeSync(storedConfiguration, JSON.parse(encoded)))).toBe(encoded);
	document.streams.main.companionModules = 'pkg:golang/github.com/octo/shellcheck/go';
	expect(safeDecode(configurationSchema, document).success).toBe(false);
	expect(Result.isFailure(parseRepositoryConfiguration(document))).toBe(true);
});

test('validation warns when a companion module is already in packages', () => {
	const document = decodeSync(
		looseStruct({ streams: looseStruct({ main: looseStruct({}) }) }),
		JSON.parse(widgetConfiguration()),
	);
	document.streams.main.packages = [module];
	document.streams.main.companionModules = [module];
	const inventory: Inventory = {
		packages: [goModule],
		workflows: [],
		managers: ['go'],
		diagnostics: [],
		publicationOrder: [],
	};
	const found = validateAgainst(decodeSync(configurationSchema, document), inventory, {
		paths: ['.github/workflows/publish.yml', '.github/workflows/ci.yml'],
	}).filter(entry => entry.code === 'companion-module');
	expect(found.map(entry => [entry.severity, entry.message])).toEqual([[
		'warning',
		`Stream main lists ${module} in packages and companionModules; packages already pushes its tag`,
	]]);
});

const inventory: Inventory = {
	packages: [crate, goModule],
	workflows: [],
	managers: ['cargo', 'go'],
	diagnostics: [],
	publicationOrder: [],
};
const snapshot = (overrides: Partial<Snapshot> = {}): Snapshot => ({
	repository: { id: 1, name: 'octo/shellcheck', defaultBranch: 'main' },
	sha: commit,
	files: {},
	paths: [],
	...overrides,
});
const choices = (overrides: Partial<SetupChoices['streams'][number]> = {}): SetupChoices => ({
	streams: [
		{
			name: defaultStreamName,
			packages: [cargo],
			mustPublish: [cargo],
			versionScope: 'one-for-stream',
			release: {
				file: 'release-rshellcheck.yml',
				existingTriggers: 'keep-and-report',
				commands: '',
				publicationSteps: {},
				tagPrefix: 'rshellcheck-v',
			},
			...overrides,
		},
		{
			name: streamName('go'),
			packages: [module],
			mustPublish: [module],
			versionScope: 'one-for-stream',
			versionSource: { kind: 'tags', prefix: 'go/v' },
		},
	],
});

test('a module whose tags track another stream gets a proposal naming both options', () => {
	const [note, ...rest] = companionProposals(
		choices(),
		snapshot({ tags: ['go/v1.0.0', 'rshellcheck-v1.0.0', 'rshellcheck-v1.1.0'] }),
		inventory,
	);
	expect(rest).toEqual([]);
	expect(note).toContain('main: github.com/octo/shellcheck/go tags `go/v<version>` in its own stream `go`');
	expect(note).toContain('every `go/v<version>` tag has a matching `rshellcheck-v<version>` tag');
	expect(note).toContain(`set \`companionModules\` of \`main\` to \`${module}\``);
	expect(note).toContain('--stream main --companion-module github.com/octo/shellcheck/go');
	expect(note).toContain(`move ${module} into \`packages\` of \`main\``);
	expect(note).toContain('Both stay proposals until you choose.');
});

test('a module whose tags diverge from the other stream gets no proposal', () => {
	expect(companionProposals(choices(), snapshot({ tags: ['go/v1.0.0', 'go/v1.0.1', 'rshellcheck-v1.0.0'] }), inventory))
		.toEqual([]);
	expect(companionProposals(choices(), snapshot({ tags: ['rshellcheck-v1.0.0'] }), inventory)).toEqual([]);
	expect(companionProposals(choices(), snapshot(), inventory)).toEqual([]);
});

test('a script that builds both tags gets a proposal', () => {
	const files = { '.github/release/release.py': 'tag = f"rshellcheck-v{version}"\ncompanion = f"go/v{version}"\n' };
	const [note] = companionProposals(choices(), snapshot({ files }), inventory);
	expect(note).toContain('`.github/release/release.py` refers to `go/v<version>` and `rshellcheck-v<version>`');
});

test('a file that mentions only one of the tags, or Go sources, gets no proposal', () => {
	const only = { 'release.sh': 'git tag "go/v${version}"\n' };
	const code = { 'go/go.mod': 'module x/go/v2\n', 'go/main.go': 'import "x/go/v2"\n"rshellcheck-v1"\n' };
	expect(companionProposals(choices(), snapshot({ files: only }), inventory)).toEqual([]);
	expect(companionProposals(choices(), snapshot({ files: code }), inventory)).toEqual([]);
});

test('a module the other stream already pushes, by companionModules or packages, gets no proposal', () => {
	const tags = ['go/v1.0.0', 'rshellcheck-v1.0.0'];
	expect(companionProposals(choices({ companionModules: [module] }), snapshot({ tags }), inventory)).toEqual([]);
	const joined = choices().streams.map(stream =>
		stream.name === 'main' ? { ...stream, packages: [cargo, module] } : stream
	);
	expect(
		companionProposals({ streams: joined.filter(stream => stream.name === 'main') }, snapshot({ tags }), inventory),
	)
		.toEqual([]);
});

const observedTags = [{
	name: 'observe-release',
	file: 'release.yml',
	ref: 'refs/tags/rshellcheck-v*',
	publications: [],
}];

test('a stream that only observes tags gets a note without the companionModules option', () => {
	const [main, go] = choices({ versionSource: { kind: 'tags', prefix: 'rshellcheck-v' } }).streams;
	if (!main || !go) throw new Error('Expected both streams');
	const { release: _release, ...observing } = main;
	const notes = companionProposals(
		{ streams: [observing, go] },
		snapshot({ tags: ['go/v1.0.0', 'rshellcheck-v1.0.0'] }),
		inventory,
	);
	expect(notes).toEqual([
		'main: github.com/octo/shellcheck/go tags `go/v<version>` in its own stream `go`, '
		+ 'and every `go/v<version>` tag has a matching `rshellcheck-v<version>` tag. '
		+ '`main` only observes tags. `companionModules` needs a stream Beepboop releases.',
	]);
});

test('the proposal names the prefix the release pushes, whatever prefix the stream observes', () => {
	const releaseWorkflow = {
		file: 'release-rshellcheck.yml',
		existingTriggers: 'keep-and-report' as const,
		commands: '',
		publicationSteps: {},
	};
	const tags = ['go/v1.0.0', 'rshellcheck-v1.0.0'];
	const pushed = (overrides: Parameters<typeof choices>[0]) =>
		companionProposals(choices({ observe: observedTags, ...overrides }), snapshot({ tags }), inventory);
	const [note, ...rest] = pushed({ release: { ...releaseWorkflow, tagPrefix: 'v' } });
	expect(rest).toEqual([]);
	expect(note).toContain('every `go/v<version>` tag has a matching `rshellcheck-v<version>` tag');
	expect(note).toContain('A `main` release pushes `v<version>`.');
	expect(note).toContain(`set \`companionModules\` of \`main\` to \`${module}\``);
	const built = decodeSync(binaries, { builds: [{ toolchain: 'cargo', name: 'rshellcheck', manifest: 'Cargo.toml' }] });
	expect(pushed({ release: { ...releaseWorkflow, binaries: built } })[0]).toContain(
		'A `main` release pushes `v<version>`.',
	);
	expect(
		pushed({
			release: { ...releaseWorkflow, binaries: built },
			versionSource: { kind: 'tags', prefix: 'rshellcheck-v' },
		})[0],
	).toContain('A `main` release pushes `rshellcheck-v<version>`.');
	expect(pushed({ release: releaseWorkflow })[0]).toContain(
		'A `main` release pushes no version tag. `companionModules` needs a release workflow with a tag prefix.',
	);
	expect(pushed({ release: { ...releaseWorkflow, tagPrefix: 'go/v' } })).toEqual([]);
});

function releaseExecution(packages: Package[], phase: 'version' | 'aliases' = 'version') {
	const document = decodeSync(
		looseStruct({
			streams: looseStruct({
				main: looseStruct({ release: looseStruct({ workflow: looseStruct({}) }) }),
			}),
		}),
		JSON.parse(widgetConfiguration()),
	);
	document.streams.main.companionModules = [module];
	document.streams.main.release.workflow.refs = { phase, prefix: 'v' };
	const record: RepositoryRecord = {
		access: { kind: 'active' },
		id: 1,
		name: 'octo/widget',
		defaultBranch: 'main',
		sha: commit,
		configuration: decodeSync(configurationSchema, document),
		presetShas: {},
		inventory: {
			...inventory,
			packages,
			workflows: [{
				file: 'publish.yml',
				name: 'Publish',
				events: ['workflow_dispatch'],
				jobs: [],
				localActions: [],
				dispatchInputs: ['beepboop_execution_id'],
				publication: true,
			}],
		},
		diagnostics: [],
		updatedAt: 0,
	};
	return requireReady(record).pipe(
		Effect.flatMap(repository =>
			createExecution(repository, {
				stream: defaultStreamName,
				operation: 'release',
				trigger: parseExecutionTrigger(`release:1.1.0:${commit}`),
				sourceSha: commit,
				version: '1.1.0',
			})
		),
	);
}

test('a release records the companion modules and tag prefixes discovery knew when it was created', async () => {
	const execution = await Effect.runPromise(releaseExecution([crate, goModule]));
	expect(execution.moduleTags).toEqual([{ id: module, prefix: 'go/v' }]);
});

test('a release is refused when discovery lacks a configured companion module', async () => {
	const refused = await Effect.runPromise(Effect.flip(releaseExecution([crate])));
	expect(refused.problem).toMatchObject({
		code: 'precondition',
		diagnostics: [{
			message:
				`Companion module ${module} of stream main is missing from discovery; refresh discovery or remove it from companionModules`,
		}],
	});
});

test('an operation that only moves aliases records no companion modules', async () => {
	const execution = await Effect.runPromise(releaseExecution([crate], 'aliases'));
	expect(execution.moduleTags).toBeUndefined();
});
