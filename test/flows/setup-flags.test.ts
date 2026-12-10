import { beforeEach, expect, spyOn, test } from 'bun:test';
import { join } from 'node:path';
import type { PromptEngine } from '@kjanat/dreamcli';
import { gitOutput } from '@root/test/support/actions.ts';
import { savedClient } from '@root/test/support/cli.ts';
import { eachDirectory } from '@root/test/support/directories.ts';
import { streamName } from '@root/test/support/streams.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Schema, Struct } from 'effect';
import { Client } from '@/cli/client/api.ts';
import { describedSetupFlags, setupFlagRecord, setupFlagsWithoutEffect } from '@/cli/commands/adopt/flag-builders.ts';
import { choicesFlagKinds, setupFlagPaths, streamFlagKinds, workflowFlagKinds } from '@/cli/commands/adopt/flags.ts';
import { app } from '@/cli/main.ts';
import { initialSetupBranch } from '@/domain/setup-branches.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { setupChoicesReadableCodec, setupChoicesSchema } from '@/domain/setup-choices-and-requests.ts';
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
import { choicesFields, preparationWorkflowFields, streamFields, workflowFields } from '@/setup/editing/fields.ts';

let world: World;
let directory: string;
eachWorld(created => {
	world = created;
});
eachDirectory('beepboop-setup-flags-', created => {
	directory = created;
});
beforeEach(async () => {
	await savedClient(world, directory);
});

function tool() {
	return world.github.create('octo/tool', {
		'Cargo.toml':
			'[package]\nname = "tool"\nversion = "1.0.0"\nedition = "2024"\ndescription = "A tool"\nlicense = "MIT"\nrepository = "https://github.com/octo/tool"\n\n[dependencies]\nnix = "0.30"\n',
		'README.md': '# tool\n',
		'LICENSE': 'MIT\n',
		'src/main.rs': 'fn main() {}\n',
		'js/package.json': JSON.stringify({
			name: 'tool-js',
			version: '1.0.0',
			description: 'JavaScript bindings',
			license: 'MIT',
			repository: 'https://github.com/octo/tool',
		}),
		'js/README.md': '# tool-js\n',
		'js/LICENSE': 'MIT\n',
	});
}
const release = ['--release-file', 'release-tool.yml'];

const silent: PromptEngine = {
	promptOne(config) {
		throw new Error(`Unexpected prompt: ${config.message}`);
	},
};

const previewed = looseStruct({
	choices: setupChoicesReadableCodec,
	blockers: mutableArray(Schema.String),
	notes: mutableArray(Schema.String),
});

async function preview(args: string[]) {
	const result = await app.execute(['adopt', 'octo/tool', '--json', ...args], { isTTY: false, env: {} });
	expect([result.exitCode, result.stderr.join('')]).toEqual([0, '']);
	return decodeSync(previewed, JSON.parse(result.stdout.join('')));
}

function main(choices: Decoded<typeof setupChoicesSchema>) {
	const stream = choices.streams.find(entry => entry.name === 'main');
	if (!stream) throw new Error('no main stream');
	return stream;
}

const id = 'pkg:cargo/tool';
const build = { toolchain: 'cargo', name: 'tool', manifest: 'Cargo.toml', asset: '{name}-{rust.target}{ext}' };
const cases: {
	flags: string[];
	args: string[];
	read: (choices: Decoded<typeof setupChoicesSchema>) => unknown;
	value: unknown;
}[] = [
	{
		flags: ['action-release'],
		args: ['--action-release', '{"kind":"source"}'],
		read: c => main(c).actionRelease,
		value: { kind: 'source' },
	},
	{
		flags: ['stream'],
		args: ['--stream', 'extra', '--package', 'tool'],
		read: c => c.streams.map(s => s.name),
		value: ['main', 'extra'],
	},
	{
		flags: ['package'],
		args: ['--package', 'tool'],
		read: c => [main(c).packages, main(c).mustPublish],
		value: [[id], [id]],
	},
	{ flags: ['must-publish'], args: ['--must-publish', id], read: c => main(c).mustPublish, value: [id] },
	{
		flags: ['version-scope'],
		args: ['--version-scope', 'per-package'],
		read: c => main(c).versionScope,
		value: 'per-package',
	},
	{
		flags: ['start-from'],
		args: ['--start-from', 'action'],
		read: c => main(c).startFrom,
		value: ['action'],
	},
	{
		flags: ['version-lands'],
		args: ['--version-lands', 'via-direct-commit'],
		read: c => main(c).versionLands,
		value: 'via-direct-commit',
	},
	{
		flags: ['publish-when'],
		args: ['--publish-when', 'version-pr-merged'],
		read: c => main(c).publishWhen,
		value: 'version-pr-merged',
	},
	{
		flags: ['version-pr-merge'],
		args: ['--version-pr-merge', 'squash'],
		read: c => main(c).versionPrMerge,
		value: 'squash',
	},
	{
		flags: ['version-source'],
		args: ['--version-source', '{"kind":"tags","prefix":"tool-v"}'],
		read: c => main(c).versionSource,
		value: { kind: 'tags', prefix: 'tool-v' },
	},
	{ flags: ['version-files'], args: ['--version-files', '[]'], read: c => main(c).versionFiles, value: [] },
	{
		flags: ['companion-module'],
		args: ['--companion-module', id],
		read: c => main(c).companionModules,
		value: [id],
	},
	{ flags: ['observe'], args: ['--observe', '[]'], read: c => main(c).observe, value: [] },
	{
		flags: ['publication-needs'],
		args: ['--publication-needs', '{}'],
		read: c => main(c).publicationNeeds,
		value: {},
	},
	{ flags: ['operations'], args: ['--operations', '[]'], read: c => main(c).operations, value: [] },
	{
		flags: ['prepare-file', 'prepare-job', 'prepare-existing-triggers', 'prepare-commands'],
		args: [
			'--prepare-file',
			'prepare-tool.yml',
			'--prepare-job',
			'prep',
			'--prepare-existing-triggers',
			'replace-with-dispatch',
			'--prepare-commands',
			'cargo check',
		],
		read: c => {
			const prepare = main(c).prepare;
			return [prepare?.file, prepare?.job, prepare?.existingTriggers, prepare?.commands];
		},
		value: ['prepare-tool.yml', 'prep', 'replace-with-dispatch', 'cargo check'],
	},
	{
		flags: ['prepare-publication-steps', 'prepare-credentials'],
		args: [
			'--prepare-file',
			'prepare-tool.yml',
			'--prepare-publication-steps',
			'{}',
			'--prepare-credentials',
			'{"CARGO_REGISTRY_TOKEN":"crates-io"}',
		],
		read: c => {
			const prepare = main(c).prepare;
			return [prepare?.publicationSteps, prepare?.credentials];
		},
		value: [{}, { CARGO_REGISTRY_TOKEN: 'crates-io' }],
	},
	{
		flags: ['release-file', 'release-job', 'release-existing-triggers', 'release-commands', 'release-tag-prefix'],
		args: [
			'--release-file',
			'publish-tool.yml',
			'--release-job',
			'ship',
			'--release-existing-triggers',
			'replace-with-dispatch',
			'--release-commands',
			'cargo publish',
			'--release-tag-prefix',
			'tool-v',
		],
		read: c => {
			const releaseWorkflow = main(c).release;
			return [
				releaseWorkflow?.file,
				releaseWorkflow?.job,
				releaseWorkflow?.existingTriggers,
				releaseWorkflow?.commands,
				releaseWorkflow?.tagPrefix,
			];
		},
		value: ['publish-tool.yml', 'ship', 'replace-with-dispatch', 'cargo publish', 'tool-v'],
	},
	{
		flags: ['release-publication-steps', 'release-credentials'],
		args: ['--release-publication-steps', '{}', '--release-credentials', '{"CARGO_REGISTRY_TOKEN":"crates-io"}'],
		read: c => [main(c).release?.publicationSteps, main(c).release?.credentials],
		value: [{}, { CARGO_REGISTRY_TOKEN: 'crates-io' }],
	},
	{
		flags: ['binary', 'target'],
		args: ['--binary', 'tool', '--target', 'linux-amd64', '--target', 'windows-amd64'],
		read: c => main(c).release?.binaries,
		value: { builds: [build], targets: ['linux-amd64', 'windows-amd64'] },
	},
	{
		flags: ['actions-revision'],
		args: ['--actions-revision', 'v1.2.3'],
		read: c => c.actionsRevision,
		value: 'v1.2.3',
	},
];

test('every setup flag sets its field in the previewed plan', async () => {
	tool();
	const proposal = await preview([]);
	for (const entry of cases) {
		const plan = await preview([...(entry.args.includes('--release-file') ? [] : release), ...entry.args]);
		expect([entry.flags, entry.read(plan.choices)]).toEqual([entry.flags, entry.value]);
		expect(entry.read(proposal.choices)).not.toEqual(entry.value);
	}
	const covered = new Set([...cases, ...legacyCases].flatMap(entry => entry.flags));
	expect(setupFlagPaths.flatMap(entry => entry.names).filter(name => !covered.has(name))).toEqual([]);
});

const legacyCases: typeof cases = [
	...cases.filter(entry => entry.flags.some(flag => flag.startsWith('release-'))).map(entry => ({
		...entry,
		flags: entry.flags.map(flag => flag.replace(/^release-/, 'promote-')),
		args: entry.args.map(arg => arg.replace(/^--release-/, '--promote-')),
	})),
	{ flags: ['required'], args: ['--required', id], read: c => main(c).mustPublish, value: [id] },
	{
		flags: ['versioning'],
		args: ['--versioning', 'independent'],
		read: c => main(c).versionScope,
		value: 'per-package',
	},
	{ flags: ['start'], args: ['--start', 'action'], read: c => main(c).startFrom, value: ['action'] },
	{ flags: ['bump'], args: ['--bump', 'commit'], read: c => main(c).versionLands, value: 'via-direct-commit' },
	{ flags: ['approval'], args: ['--approval', 'merge'], read: c => main(c).publishWhen, value: 'version-pr-merged' },
	{
		flags: ['prepare-triggers'],
		args: ['--prepare-file', 'prepare-tool.yml', '--prepare-job', 'prep', '--prepare-triggers', 'dispatchOnly'],
		read: c => main(c).prepare?.existingTriggers,
		value: 'replace-with-dispatch',
	},
	{
		flags: ['release-triggers'],
		args: ['--release-triggers', 'dispatchOnly'],
		read: c => main(c).release?.existingTriggers,
		value: 'replace-with-dispatch',
	},
	{
		flags: ['promote-triggers'],
		args: ['--promote-triggers', 'dispatchOnly'],
		read: c => main(c).release?.existingTriggers,
		value: 'replace-with-dispatch',
	},
	{ flags: ['needs'], args: ['--needs', '{}'], read: c => main(c).publicationNeeds, value: {} },
];

test('each earlier flag name still sets its field and warns about its current name', async () => {
	tool();
	const renamed: Record<string, string> = {
		required: 'must-publish',
		versioning: 'version-scope',
		start: 'start-from',
		bump: 'version-lands',
		approval: 'publish-when',
		'prepare-triggers': 'prepare-existing-triggers',
		'release-triggers': 'release-existing-triggers',
		'promote-triggers': 'release-existing-triggers',
		needs: 'publication-needs',
	};
	for (const entry of legacyCases) {
		const workflow = entry.args.includes('--promote-file') ? [] : release;
		const result = await app.execute(['adopt', 'octo/tool', '--json', ...workflow, ...entry.args], {
			isTTY: false,
			env: {},
		});
		expect([entry.flags, result.exitCode]).toEqual([entry.flags, 0]);
		for (const flag of entry.flags) {
			const replacement = renamed[flag] ?? flag.replace(/^promote-/, 'release-');
			expect(result.stderr.join('')).toContain(`Use --${replacement}`);
		}
		expect(entry.read(decodeSync(previewed, JSON.parse(result.stdout.join(''))).choices)).toEqual(entry.value);
	}
});

test('the release workflow flag wins when both its current and earlier names are used', async () => {
	tool();
	const result = await app.execute(
		['adopt', 'octo/tool', '--json', ...release, '--promote-file', 'old-release.yml'],
		{ isTTY: false, env: {} },
	);
	expect(result.exitCode).toBe(0);
	expect(result.stderr.join('')).toContain('Use --release-file');
	expect(main(decodeSync(previewed, JSON.parse(result.stdout.join(''))).choices).release?.file).toBe(
		'release-tool.yml',
	);
});

test('the preparation tag prefix and binaries flags warn and leave the preparation workflow without them', async () => {
	tool();
	const args = [
		'--prepare-file',
		'prepare-tool.yml',
		'--prepare-tag-prefix',
		'tool-v',
		'--prepare-binaries',
		JSON.stringify({ builds: [build], targets: ['linux-amd64'] }),
	];
	const result = await app.execute(['adopt', 'octo/tool', '--json', ...release, ...args], { isTTY: false, env: {} });
	expect(result.exitCode).toBe(0);
	expect(result.stderr.join('')).toContain('Use --release-tag-prefix');
	expect(result.stderr.join('')).toContain('Use --binary and --target');
	const prepare = main(decodeSync(previewed, JSON.parse(result.stdout.join(''))).choices).prepare;
	expect(prepare?.file).toBe('prepare-tool.yml');
	expect(Object.keys(prepare ?? {})).not.toContain('tagPrefix');
	expect(Object.keys(prepare ?? {})).not.toContain('binaries');
});

test('every setup schema field has a declared adopt flag', () => {
	expect(Object.keys(choicesFlagKinds).sort()).toEqual([...choicesFields].sort());
	expect(Object.keys(streamFlagKinds).sort()).toEqual([...streamFields].sort());
	expect(Object.keys(workflowFlagKinds).sort()).toEqual([...workflowFields].sort());
	const paths = setupFlagPaths.map(entry => entry.path);
	for (const field of choicesFields) expect(paths).toContain(field);
	for (const field of streamFields.filter(field => field !== 'prepare' && field !== 'release')) {
		expect(paths).toContain(field);
	}
	for (const role of ['prepare', 'release']) {
		const fields = role === 'release' ? workflowFields : preparationWorkflowFields;
		for (const field of fields) expect(paths).toContain(`${role}.${field}`);
	}
	for (const name of ['adopt', 'repositories']) {
		const command = app.schema.commands.find(entry => entry.name === name);
		const adopt = name === 'adopt' ? command : command?.commands.find(entry => entry.name === 'adopt');
		const declared = Object.keys(adopt?.flags ?? {});
		expect(setupFlagPaths.flatMap(entry => entry.names).filter(flag => !declared.includes(flag))).toEqual([]);
	}
});

test('setup flags reject values outside their enums and invalid JSON', async () => {
	tool();
	const bump = await app.execute(['adopt', 'octo/tool', '--version-lands', 'sideways'], { isTTY: false, env: {} });
	expect(bump.exitCode).not.toBe(0);
	expect(bump.stderr.join('')).toContain('sideways');
	const target = await app.execute(['adopt', 'octo/tool', '--binary', 'tool', '--target', 'plan9-amd64'], {
		isTTY: false,
		env: {},
	});
	expect(target.exitCode).not.toBe(0);
	expect(target.stderr.join('')).toContain('plan9-amd64');
	const json = await app.execute(['adopt', 'octo/tool', '--publication-needs', '{'], { isTTY: false, env: {} });
	expect(json.exitCode).not.toBe(0);
	expect(json.stderr.join('')).toContain('--publication-needs is not valid JSON');
	const unknown = await app.execute(['adopt', 'octo/tool', '--package', 'nope'], { isTTY: false, env: {} });
	expect(unknown.exitCode).not.toBe(0);
	expect(unknown.stderr.join('')).toContain('--package nope is not a discovered package');
	const binary = await app.execute(['adopt', 'octo/tool', ...release, '--binary', 'other'], { isTTY: false, env: {} });
	expect(binary.exitCode).not.toBe(0);
	expect(binary.stderr.join('')).toContain('--binary other is not a binary of main');
	const workflowless = await app.execute(['adopt', 'octo/tool', '--release-job', 'ship'], { isTTY: false, env: {} });
	expect(workflowless.exitCode).not.toBe(0);
	expect(workflowless.stderr.join('')).toContain('--release-file: Missing key');
	const prefix = await app.execute(['adopt', 'octo/tool', ...release, '--release-tag-prefix', 'bad prefix'], {
		isTTY: false,
		env: {},
	});
	expect(prefix.exitCode).not.toBe(0);
	expect(prefix.stderr.join('')).toContain('--release-tag-prefix');
});

test('flags given with --choices override only their fields', async () => {
	tool();
	const proposal = await preview([]);
	const stream: SetupChoices['streams'][number] = {
		...main(proposal.choices),
		publishWhen: 'approved-in-beepboop',
		versionLands: 'via-version-pr',
		startFrom: [],
	};
	const file = join(directory, 'choices.json');
	await Bun.write(
		file,
		JSON.stringify(encodeSync(setupChoicesReadableCodec, { ...proposal.choices, streams: [stream] })),
	);
	const plan = await preview(['--choices', file, '--version-lands', 'via-direct-commit', '--start-from', 'action']);
	expect(main(plan.choices)).toEqual(main(decodeSync(setupChoicesSchema, {
		streams: [{ ...stream, versionLands: 'via-direct-commit', startFrom: ['action'] }],
	})));
	const refused = await app.execute([
		'adopt',
		'octo/tool',
		'--plan',
		file,
		'--apply',
		'--version-lands',
		'via-version-pr',
	], {
		isTTY: false,
		env: {},
	});
	expect(refused.exitCode).not.toBe(0);
	expect(refused.stderr.join('')).toContain('without --choices or setup flags');
});

test('a fully flagged adopt in a terminal asks no question and opens the setup PR', async () => {
	const repository = tool();
	const result = await app.execute(
		[
			'adopt',
			'octo/tool',
			...release,
			'--start-from',
			'action',
			'--version-lands',
			'via-direct-commit',
			'--publish-when',
			'version-pr-merged',
			'--binary',
			'tool',
		],
		{ prompter: silent, isTTY: true, color: false, env: {} },
	);
	expect([result.exitCode, result.stderr.join('')]).toEqual([0, '']);
	expect(result.stdout.join('')).toContain('Setup PR: https://github.com/octo/tool/pull/1');
	const body = repository.pulls[0]?.body ?? '';
	expect(body).not.toContain('tick `publishWhen`');
	expect(body).not.toContain('tick `versionLands`');
	const configuration = decodeSync(
		mutableStruct({
			streams: mutableStruct({
				main: mutableStruct({
					startFrom: mutableArray(looseStruct({ via: Schema.String, workflow: Schema.String })),
					prepare: looseStruct({ versionLands: Schema.String }),
					release: looseStruct({ publishWhen: Schema.String }),
				}),
			}),
		}),
		JSON.parse(world.github.file(repository, '.github/beepboop.json', initialSetupBranch) ?? '{}'),
	);
	expect(configuration.streams.main.startFrom).toEqual([{ via: 'action', workflow: 'start-release.yml' }]);
	expect(configuration.streams.main.prepare.versionLands).toBe('via-direct-commit');
	expect(configuration.streams.main.release.publishWhen).toBe('version-pr-merged');
	world.github.merge(repository, 1);
	const again = await app.execute(
		[
			'adopt',
			'octo/tool',
			...release,
			'--start-from',
			'action',
			'--version-lands',
			'via-direct-commit',
			'--publish-when',
			'version-pr-merged',
			'--binary',
			'tool',
		],
		{ prompter: silent, isTTY: true, color: false, env: {} },
	);
	expect([again.exitCode, again.stderr.join('')]).toEqual([0, '']);
	expect(again.stdout.join('')).toContain('Release setup already matches.');
	expect(repository.pulls).toHaveLength(1);
});

test('flagged adopt saves a reviewable plan and stops on blockers', async () => {
	const repository = tool();
	const output = join(directory, 'plan.json');
	const saved = await app.execute([
		'adopt',
		'octo/tool',
		...release,
		'--version-lands',
		'via-direct-commit',
		'--output',
		output,
	], {
		prompter: silent,
		isTTY: true,
		color: false,
		env: {},
	});
	expect([saved.exitCode, saved.stderr.join('')]).toEqual([0, '']);
	expect(saved.stdout.join('')).toContain(`Open the setup PR with: beepboop adopt octo/tool --plan ${output} --apply`);
	expect(main(decodeSync(previewed, await Bun.file(output).json()).choices).versionLands).toBe('via-direct-commit');
	expect(repository.pulls).toHaveLength(0);
	const blocked = await app.execute(['adopt', 'octo/tool', '--version-lands', 'via-direct-commit'], {
		prompter: silent,
		isTTY: true,
		color: false,
		env: {},
	});
	expect(blocked.exitCode).toBe(1);
	expect(blocked.stdout.join('')).toContain('main: select a publication workflow.');
	expect(repository.pulls).toHaveLength(0);
});

test('fields given by no flag stay unanswered in the setup PR', async () => {
	const repository = tool();
	const result = await app.execute(['adopt', 'octo/tool', ...release, '--version-lands', 'via-direct-commit'], {
		prompter: silent,
		isTTY: true,
		color: false,
		env: {},
	});
	expect([result.exitCode, result.stderr.join('')]).toEqual([0, '']);
	expect(result.stdout.join('')).toContain(
		'main: tick `publishWhen`. Until you do, it is `approved-in-beepboop`: You publish it: the Publish button in Beepboop or `beepboop executions publish`. Approving or merging the version PR on GitHub does not publish.',
	);
	const configuration = JSON.parse(
		world.github.file(repository, '.github/beepboop.json', initialSetupBranch) ?? '{}',
	);
	const stream = decodeSync(
		mutableStruct({ streams: mutableStruct({ main: looseStruct({ release: looseStruct({}) }) }) }),
		configuration,
	).streams.main;
	expect(stream.release).not.toHaveProperty('approval');
	expect(stream).not.toHaveProperty('start');
});

async function completed(args: string[], env: Record<string, string> = {}) {
	const result = await app.execute(['__complete', '--', ...args], { isTTY: false, env });
	expect([result.exitCode, result.stderr.join('')]).toEqual([0, '']);
	return result.stdout.join('').split('\n').filter(Boolean);
}

test('adopt completes --package, --must-publish and --binary from the server plan of the repository', async () => {
	tool();
	expect(await completed(['adopt', 'octo/tool', '--package', ''])).toEqual(['tool', 'tool-js']);
	expect(await completed(['--quiet', 'adopt', 'octo/tool', '--package', ''])).toEqual(['tool', 'tool-js']);
	expect(await completed(['--quiet', 'repo', 'setup', 'octo/tool', '--package', ''])).toEqual(['tool', 'tool-js']);
	expect(await completed(['adopt', '--verbose', 'octo/tool', '--package', ''])).toEqual(['tool', 'tool-js']);
	expect(await completed(['adopt', 'octo/missing', '--package', ''])).toEqual([]);
	expect(await completed(['adopt', 'octo/tool', '--package', 'tool-'])).toEqual(['tool-js']);
	expect(await completed(['repo', 'setup', 'octo/tool', '--must-publish', ''])).toEqual(['tool', 'tool-js']);
	expect(await completed(['adopt', 'octo/tool', '--binary', ''])).toEqual(['tool']);
	expect(await completed(['adopt', 'octo/tool', '--server', 'https://other.example', '--package', ''])).toEqual([
		'tool',
		'tool-js',
	]);
	expect(Client.at).toHaveBeenLastCalledWith('https://other.example');
	const elsewhere = spyOn(process, 'cwd').mockReturnValue(directory);
	try {
		expect(
			await completed(['adopt', '--server', 'https://other.example', '--apply', 'octo/tool', '--package', '']),
		).toEqual(['tool', 'tool-js']);
		expect(await completed(['adopt', '--stream=main', 'octo/tool', '--binary', ''])).toEqual(['tool']);
	} finally {
		elsewhere.mockRestore();
	}
	await completed(['adopt', 'octo/tool', '--server=https://inline.example', '--package', '']);
	expect(Client.at).toHaveBeenLastCalledWith('https://inline.example');
	await completed(['adopt', 'octo/tool', '--package', ''], { BEEPBOOP_SERVER: 'https://env.example' });
	expect(Client.at).toHaveBeenLastCalledWith('https://env.example');
	await completed(['adopt', 'octo/tool', '--package', '']);
	expect(Client.at).toHaveBeenLastCalledWith('https://beepboop.kjanat.dev');
});

test('adopt without a repository completes from the checkout remote', async () => {
	tool();
	gitOutput(directory, ['init']);
	gitOutput(directory, ['remote', 'add', 'origin', 'https://github.com/octo/tool.git']);
	const cwd = spyOn(process, 'cwd').mockReturnValue(directory);
	try {
		expect(await completed(['adopt', '--package', ''])).toEqual(['tool', 'tool-js']);
		expect(await completed(['--quiet', 'adopt', '--package', ''])).toEqual(['tool', 'tool-js']);
		expect(await completed(['--quiet', 'repo', 'setup', '--package', ''])).toEqual(['tool', 'tool-js']);
	} finally {
		cwd.mockRestore();
	}
});

test('a setup field without a described flag gets a flag of its kind', () => {
	const record = setupFlagRecord(
		[
			{ path: 'changelog', kind: 'text', names: ['changelog'] },
			{ path: 'labels', kind: 'list', names: ['label'] },
			{ path: 'hooks', kind: 'json', names: ['hooks'] },
			{ path: 'packages', kind: 'packages', names: ['package'] },
		],
		{ package: describedSetupFlags.package },
	);
	expect(Object.keys(record).sort()).toEqual(['changelog', 'hooks', 'label', 'package']);
	expect(record.package).toBe(describedSetupFlags.package);
	expect([record.changelog?.schema.kind, record.label?.schema.kind, record.hooks?.schema.kind]).toEqual([
		'string',
		'array',
		'string',
	]);
	expect(record.hooks?.schema.description).toBe('Advanced: hooks as JSON');
	expect(Object.keys(setupFlagRecord()).sort()).toEqual(
		[...new Set([...setupFlagPaths.flatMap(entry => entry.names), ...Object.keys(setupFlagsWithoutEffect)])].sort(),
	);
});

async function refused(args: string[], message: string) {
	const result = await app.execute(['adopt', ...args], { isTTY: false, env: {} });
	expect([result.exitCode === 0, result.stderr.join('')]).toEqual([false, expect.stringContaining(message)]);
}

test('setup flags name what they cannot resolve', async () => {
	tool();
	const proposal = await preview(release);
	const file = join(directory, 'two.json');
	await Bun.write(
		file,
		JSON.stringify(
			encodeSync(setupChoicesReadableCodec, {
				streams: [main(proposal.choices), { ...main(proposal.choices), name: streamName('second') }],
			}),
		),
	);
	await refused(
		['octo/tool', '--choices', file, '--version-lands', 'via-direct-commit'],
		'Name the release stream these flags change',
	);
	const broken = join(directory, 'broken.json');
	await Bun.write(broken, JSON.stringify({ streams: 'all' }));
	await refused(
		['octo/tool', '--choices', broken, '--version-lands', 'via-direct-commit'],
		`--choices ${broken}: streams:`,
	);
	await refused(['octo/tool', ...release, '--target', 'linux-amd64'], '--target needs --binary');
	await refused(['octo/tool', '--actions-revision', 'latest'], '--actions-revision:');
	await refused(['octo/tool', '--stream', 'Release_Two'], 'Release_Two is not a release stream name');
	world.github.create('octo/twin', {
		'Cargo.toml': '[package]\nname = "twin"\nversion = "1.0.0"\nedition = "2024"\n',
		'js/package.json': '{"name":"twin","version":"1.0.0"}',
	});
	await refused(['octo/twin', '--package', 'twin'], '--package twin names several packages');
	expect(await completed(['adopt', 'octo/twin', '--package', ''])).toEqual(['pkg:cargo/twin', 'pkg:npm/twin']);
});

test('a flagged new workflow needs commands Beepboop cannot generate and a job it cannot infer', async () => {
	world.github.create('octo/generated', {
		'Cargo.toml': '[workspace]\nmembers = []\n[workspace.package]\nversion = "1.0.0"\n',
		'npm/targets.json': JSON.stringify({
			scope: '@octo',
			facade: '@octo/widget',
			targets: [{ pkg: 'widget-linux-x64' }],
		}),
	});
	await refused(['octo/generated', '--release-file', 'release.yml'], 'Give them with --release-commands');
	const commanded = await app.execute(
		['adopt', 'octo/generated', '--json', '--release-file', 'release.yml', '--release-commands', './publish.sh'],
		{ isTTY: false, env: {} },
	);
	expect(commanded.exitCode).toBe(0);
	expect(decodeSync(previewed, JSON.parse(commanded.stdout.join(''))).choices.streams[0]?.release).toMatchObject({
		file: 'release.yml',
		job: 'release',
		commands: './publish.sh',
	});
	world.github.create('octo/packages', {
		'packages/a/package.json': '{"name":"package-a","version":"1.0.0"}',
		'.github/workflows/ship.yml':
			'name: Ship\non: workflow_dispatch\njobs:\n  checks:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm test\n  ship:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
	});
	await refused(['octo/packages', '--release-file', 'ship.yml'], '--release-job names the job in ship.yml');
	const shipped = await app.execute(
		['adopt', 'octo/packages', '--json', '--release-file', 'ship.yml', '--release-job', 'ship'],
		{ isTTY: false, env: {} },
	);
	expect(shipped.exitCode).toBe(0);
	expect(decodeSync(previewed, JSON.parse(shipped.stdout.join(''))).choices.streams[0]?.release).toMatchObject({
		file: 'ship.yml',
		job: 'ship',
		commands: 'beepboop publish',
	});
});
