import { beforeEach, expect, spyOn, test } from 'bun:test';
import { join } from 'node:path';
import type { PromptEngine } from '@kjanat/dreamcli';
import { generateCompletion } from '@kjanat/dreamcli/completion';
import { gitOutput } from '@root/test/support/actions.ts';
import { savedClient } from '@root/test/support/cli.ts';
import { eachDirectory } from '@root/test/support/directories.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Schema, Struct } from 'effect';
import { Client } from '@/cli/client/api';
import { describedSetupFlags, setupFlagRecord } from '@/cli/commands/adopt/flag-builders';
import { choicesFlagKinds, setupFlagPaths, streamFlagKinds, workflowFlagKinds } from '@/cli/commands/adopt/flags';
import { app } from '@/cli/main';
import { binaryTargets } from '@/domain/binary-platforms.ts';
import { configurableStarts } from '@/domain/release-start.ts';
import {
	existingTriggerChoices,
	publishWhens,
	versionLandings,
	versionPrMerges,
	versionScopes,
} from '@/domain/setup-terms.ts';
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
import { setupChoicesSchema } from '@/setup/contract.ts';
import { choicesFields, streamFields, workflowFields } from '@/setup/editing/fields.ts';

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
const promote = ['--promote-file', 'release-tool.yml'];

const silent: PromptEngine = {
	promptOne(config) {
		throw new Error(`Unexpected prompt: ${config.message}`);
	},
};

const previewed = looseStruct({
	choices: setupChoicesSchema,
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
		read: c => [main(c).packages, main(c).required],
		value: [[id], [id]],
	},
	{ flags: ['must-publish'], args: ['--must-publish', id], read: c => main(c).required, value: [id] },
	{
		flags: ['version-scope'],
		args: ['--version-scope', 'per-package'],
		read: c => main(c).versioning,
		value: 'independent',
	},
	{
		flags: ['start-from'],
		args: ['--start-from', 'action'],
		read: c => main(c).start,
		value: ['action'],
	},
	{
		flags: ['version-lands'],
		args: ['--version-lands', 'via-direct-commit'],
		read: c => main(c).bump,
		value: 'commit',
	},
	{
		flags: ['publish-when'],
		args: ['--publish-when', 'version-pr-merged'],
		read: c => main(c).approval,
		value: 'merge',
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
	{ flags: ['needs'], args: ['--needs', '{}'], read: c => main(c).needs, value: {} },
	{ flags: ['operations'], args: ['--operations', '[]'], read: c => main(c).operations, value: [] },
	{
		flags: ['prepare-file', 'prepare-job', 'prepare-existing-triggers', 'prepare-commands', 'prepare-tag-prefix'],
		args: [
			'--prepare-file',
			'prepare-tool.yml',
			'--prepare-job',
			'prep',
			'--prepare-existing-triggers',
			'replace-with-dispatch',
			'--prepare-commands',
			'cargo check',
			'--prepare-tag-prefix',
			'tool-v',
		],
		read: c => {
			const prepare = main(c).prepare;
			return [prepare?.file, prepare?.job, prepare?.triggers, prepare?.commands, prepare?.tagPrefix];
		},
		value: ['prepare-tool.yml', 'prep', 'dispatchOnly', 'cargo check', 'tool-v'],
	},
	{
		flags: ['prepare-publication-steps', 'prepare-credentials', 'prepare-binaries'],
		args: [
			'--prepare-file',
			'prepare-tool.yml',
			'--prepare-publication-steps',
			'{}',
			'--prepare-credentials',
			'{"CARGO_REGISTRY_TOKEN":"crates-io"}',
			'--prepare-binaries',
			JSON.stringify({ builds: [build], targets: ['linux-amd64'] }),
		],
		read: c => {
			const prepare = main(c).prepare;
			return [prepare?.publicationSteps, prepare?.credentials, prepare?.binaries];
		},
		value: [{}, { CARGO_REGISTRY_TOKEN: 'crates-io' }, { builds: [build], targets: ['linux-amd64'] }],
	},
	{
		flags: ['promote-file', 'promote-job', 'promote-existing-triggers', 'promote-commands', 'promote-tag-prefix'],
		args: [
			'--promote-file',
			'publish-tool.yml',
			'--promote-job',
			'ship',
			'--promote-existing-triggers',
			'replace-with-dispatch',
			'--promote-commands',
			'cargo publish',
			'--promote-tag-prefix',
			'tool-v',
		],
		read: c => {
			const promote = main(c).promote;
			return [promote?.file, promote?.job, promote?.triggers, promote?.commands, promote?.tagPrefix];
		},
		value: ['publish-tool.yml', 'ship', 'dispatchOnly', 'cargo publish', 'tool-v'],
	},
	{
		flags: ['promote-publication-steps', 'promote-credentials'],
		args: ['--promote-publication-steps', '{}', '--promote-credentials', '{"CARGO_REGISTRY_TOKEN":"crates-io"}'],
		read: c => [main(c).promote?.publicationSteps, main(c).promote?.credentials],
		value: [{}, { CARGO_REGISTRY_TOKEN: 'crates-io' }],
	},
	{
		flags: ['binary', 'target'],
		args: ['--binary', 'tool', '--target', 'linux-amd64', '--target', 'windows-amd64'],
		read: c => main(c).promote?.binaries,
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
		const plan = await preview([...(entry.args.includes('--promote-file') ? [] : promote), ...entry.args]);
		expect([entry.flags, entry.read(plan.choices)]).toEqual([entry.flags, entry.value]);
		expect(entry.read(proposal.choices)).not.toEqual(entry.value);
	}
	const covered = new Set([...cases, ...legacyCases].flatMap(entry => entry.flags));
	expect(setupFlagPaths.flatMap(entry => entry.names).filter(name => !covered.has(name))).toEqual([]);
});

const legacyCases: typeof cases = [
	{ flags: ['required'], args: ['--required', id], read: c => main(c).required, value: [id] },
	{ flags: ['versioning'], args: ['--versioning', 'independent'], read: c => main(c).versioning, value: 'independent' },
	{ flags: ['start'], args: ['--start', 'action'], read: c => main(c).start, value: ['action'] },
	{ flags: ['bump'], args: ['--bump', 'commit'], read: c => main(c).bump, value: 'commit' },
	{ flags: ['approval'], args: ['--approval', 'merge'], read: c => main(c).approval, value: 'merge' },
	{
		flags: ['prepare-triggers'],
		args: ['--prepare-file', 'prepare-tool.yml', '--prepare-job', 'prep', '--prepare-triggers', 'dispatchOnly'],
		read: c => main(c).prepare?.triggers,
		value: 'dispatchOnly',
	},
	{
		flags: ['promote-triggers'],
		args: ['--promote-triggers', 'dispatchOnly'],
		read: c => main(c).promote?.triggers,
		value: 'dispatchOnly',
	},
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
		'promote-triggers': 'promote-existing-triggers',
	};
	for (const entry of legacyCases) {
		const result = await app.execute(['adopt', 'octo/tool', '--json', ...promote, ...entry.args], {
			isTTY: false,
			env: {},
		});
		const [flag = ''] = entry.flags;
		expect([flag, result.exitCode, result.stderr.join('')]).toEqual([
			flag,
			0,
			expect.stringContaining(`Use --${renamed[flag]}`),
		]);
		expect(entry.read(decodeSync(previewed, JSON.parse(result.stdout.join(''))).choices)).toEqual(entry.value);
	}
});

test('every setup schema field has a declared adopt flag', () => {
	expect(Object.keys(choicesFlagKinds).sort()).toEqual([...choicesFields].sort());
	expect(Object.keys(streamFlagKinds).sort()).toEqual([...streamFields].sort());
	expect(Object.keys(workflowFlagKinds).sort()).toEqual([...workflowFields].sort());
	const paths = setupFlagPaths.map(entry => entry.path);
	for (const field of choicesFields) expect(paths).toContain(field);
	for (const field of streamFields.filter(field => field !== 'prepare' && field !== 'promote')) {
		expect(paths).toContain(field);
	}
	for (const role of ['prepare', 'promote']) {
		for (const field of workflowFields) expect(paths).toContain(`${role}.${field}`);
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
	const json = await app.execute(['adopt', 'octo/tool', '--needs', '{'], { isTTY: false, env: {} });
	expect(json.exitCode).not.toBe(0);
	expect(json.stderr.join('')).toContain('--needs is not valid JSON');
	const unknown = await app.execute(['adopt', 'octo/tool', '--package', 'nope'], { isTTY: false, env: {} });
	expect(unknown.exitCode).not.toBe(0);
	expect(unknown.stderr.join('')).toContain('--package nope is not a discovered package');
	const binary = await app.execute(['adopt', 'octo/tool', ...promote, '--binary', 'other'], { isTTY: false, env: {} });
	expect(binary.exitCode).not.toBe(0);
	expect(binary.stderr.join('')).toContain('--binary other is not a binary of main');
	const workflowless = await app.execute(['adopt', 'octo/tool', '--promote-job', 'ship'], { isTTY: false, env: {} });
	expect(workflowless.exitCode).not.toBe(0);
	expect(workflowless.stderr.join('')).toContain('--promote-file: Missing key');
	const prefix = await app.execute(['adopt', 'octo/tool', ...promote, '--promote-tag-prefix', 'bad prefix'], {
		isTTY: false,
		env: {},
	});
	expect(prefix.exitCode).not.toBe(0);
	expect(prefix.stderr.join('')).toContain('--promote-tag-prefix');
});

test('flags given with --choices override only their fields', async () => {
	tool();
	const proposal = await preview([]);
	const stream = { ...main(proposal.choices), approval: 'required', bump: 'pr', start: [] };
	const file = join(directory, 'choices.json');
	await Bun.write(file, JSON.stringify({ ...proposal.choices, streams: [stream] }));
	const plan = await preview(['--choices', file, '--version-lands', 'via-direct-commit', '--start-from', 'action']);
	expect(main(plan.choices)).toEqual(main(decodeSync(setupChoicesSchema, {
		streams: [{ ...stream, bump: 'commit', start: ['action'] }],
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
			...promote,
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
					promote: looseStruct({ publishWhen: Schema.String }),
				}),
			}),
		}),
		JSON.parse(world.github.file(repository, '.github/beepboop.json', 'automation/onboarding') ?? '{}'),
	);
	expect(configuration.streams.main.startFrom).toEqual([{ via: 'action', workflow: 'start-release.yml' }]);
	expect(configuration.streams.main.prepare.versionLands).toBe('via-direct-commit');
	expect(configuration.streams.main.promote.publishWhen).toBe('version-pr-merged');
	world.github.merge(repository, 1);
	const again = await app.execute(
		[
			'adopt',
			'octo/tool',
			...promote,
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
		...promote,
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
	expect(main(decodeSync(previewed, await Bun.file(output).json()).choices).bump).toBe('commit');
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
	const result = await app.execute(['adopt', 'octo/tool', ...promote, '--version-lands', 'via-direct-commit'], {
		prompter: silent,
		isTTY: true,
		color: false,
		env: {},
	});
	expect([result.exitCode, result.stderr.join('')]).toEqual([0, '']);
	expect(result.stdout.join('')).toContain(
		'main: tick `publishWhen`. Until you do, it is `approved-in-beepboop`: You publish it: the Publish button in Beepboop or `beepboop runs publish`. Approving or merging the version PR on GitHub does not publish.',
	);
	const configuration = JSON.parse(
		world.github.file(repository, '.github/beepboop.json', 'automation/onboarding') ?? '{}',
	);
	const stream = decodeSync(
		mutableStruct({ streams: mutableStruct({ main: looseStruct({ promote: looseStruct({}) }) }) }),
		configuration,
	).streams.main;
	expect(stream.promote).not.toHaveProperty('approval');
	expect(stream).not.toHaveProperty('start');
});

const shells = ['bash', 'zsh', 'fish'] as const;
function offered(
	shell: (typeof shells)[number],
	flag: string,
	script = generateCompletion(app.schema, shell),
): string[] {
	if (shell === 'zsh') {
		return new RegExp(String.raw`'--${flag}\[[^\]]*\]:value:\(([^)]*)\)'`).exec(script)?.[1]?.split(' ') ?? [];
	}
	if (shell === 'bash') {
		const words = new RegExp(String.raw`--${flag}\)\n\t+COMPREPLY=\(\$\(compgen -W '([^']*)'`).exec(script)?.[1]
			?? new RegExp(String.raw`--${flag}\)\n\t+local candidate\n\t+for candidate in ([^\n;]+); do`).exec(script)?.[1];
		return words?.split(' ') ?? [];
	}
	return [
		...new Set(
			[...script.matchAll(new RegExp(String.raw`path_is adopt" -l ${flag} .* -a (\S+)$`, 'gm'))].map(match =>
				match[1] ?? ''
			),
		),
	];
}

test('reads Bash enum candidates from the DreamCLI 5.7 loop', () => {
	const script = [
		'\t--version-scope)',
		'\t\tlocal candidate',
		'\t\tfor candidate in one-for-stream per-package none; do',
		'\t\t\t_beepboop_completions_reply "$value_prefix$candidate"',
		'\t\tdone',
		'\t\t;;',
	].join('\n');

	expect(offered('bash', 'version-scope', script)).toEqual(['one-for-stream', 'per-package', 'none']);
});

test('completion scripts list every setup flag and the values of each single-value enum flag', () => {
	for (const shell of shells) {
		const script = generateCompletion(app.schema, shell);
		for (const flag of setupFlagPaths.flatMap(entry => entry.names.slice(0, 1))) expect(script).toContain(`-${flag}`);
		for (
			const [flag, values] of [
				['version-scope', versionScopes],
				['version-lands', versionLandings],
				['publish-when', publishWhens],
				['version-pr-merge', versionPrMerges],
				['prepare-existing-triggers', existingTriggerChoices],
				['promote-existing-triggers', existingTriggerChoices],
			] as const
		) {
			expect([shell, flag, offered(shell, flag)]).toEqual([shell, flag, [...values]]);
		}
	}
});

function runsListFlags(script: string, shell: (typeof shells)[number]): string[] {
	if (shell === 'bash') {
		const section = /\n\t\t"runs list"\)\n([\s\S]*?)\n\t\t\t;;/.exec(script)?.[1] ?? '';
		return /compgen -W '(--[^']*)'/.exec(section)?.[1]?.split(' ').map(flag => flag.slice(2)) ?? [];
	}
	if (shell === 'zsh') {
		const section = /\n_beepboop_runs_list\(\) \{\n([\s\S]*?)\n\}/.exec(script)?.[1] ?? '';
		return [...section.matchAll(/^\s*'--([\w-]+)[[:]/gm)].map(match => match[1] ?? '');
	}
	return [...script.matchAll(/^complete -c beepboop -n "__beepboop_completions_path_is 'runs list'" -l (\S+) /gm)].map(
		match => match[1] ?? '',
	);
}

const runsListOptions = ['repository', 'all', 'stream', 'operation', 'state', 'releaseVersion', 'limit', 'full'];

test('completion scripts list the runs list flags in the runs list section', () => {
	for (const shell of shells) {
		const flags = runsListFlags(generateCompletion(app.schema, shell), shell);
		for (const flag of runsListOptions) expect([shell, flag, flags.includes(flag)]).toEqual([shell, flag, true]);
	}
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
		[...new Set(setupFlagPaths.flatMap(entry => entry.names))].sort(),
	);
});

test('a flag that only another command offers is not found in the runs list section', () => {
	const scripts = {
		bash:
			`\n\t\t"adopt")\n\t\t\tCOMPREPLY=($(compgen -W '--stream' -- "$cur"))\n\t\t\t;;\n\t\t"runs list")\n\t\t\tCOMPREPLY=($(compgen -W '--server' -- "$cur"))\n\t\t\t;;\n`,
		zsh:
			`\n_beepboop_adopt() {\n\t_arguments \\\n\t\t'--stream[Release stream]:value:'\n}\n\n_beepboop_runs_list() {\n\t_arguments \\\n\t\t'--server[Server]:value:'\n}\n`,
		fish:
			`complete -c beepboop -n "__beepboop_completions_path_is 'adopt'" -l stream -d 'Release stream' -r -f\ncomplete -c beepboop -n "__beepboop_completions_path_is 'runs list'" -l server -d 'Server' -r -f\n`,
	} as const;
	for (const shell of shells) {
		expect([shell, runsListFlags(scripts[shell], shell)]).toEqual([shell, ['server']]);
	}
});

test('completion scripts list the values of repeatable enum flags', () => {
	for (const shell of shells) {
		for (const [flag, values] of [['start-from', configurableStarts], ['target', binaryTargets]] as const) {
			expect([shell, flag, offered(shell, flag)]).toEqual([shell, flag, [...values]]);
		}
	}
});

async function refused(args: string[], message: string) {
	const result = await app.execute(['adopt', ...args], { isTTY: false, env: {} });
	expect([result.exitCode === 0, result.stderr.join('')]).toEqual([false, expect.stringContaining(message)]);
}

test('setup flags name what they cannot resolve', async () => {
	tool();
	const proposal = await preview(promote);
	const file = join(directory, 'two.json');
	await Bun.write(
		file,
		JSON.stringify({ streams: [main(proposal.choices), { ...main(proposal.choices), name: 'second' }] }),
	);
	await refused(
		['octo/tool', '--choices', file, '--version-lands', 'via-direct-commit'],
		'Name the release group these flags change',
	);
	const broken = join(directory, 'broken.json');
	await Bun.write(broken, JSON.stringify({ streams: 'all' }));
	await refused(
		['octo/tool', '--choices', broken, '--version-lands', 'via-direct-commit'],
		`--choices ${broken}: streams:`,
	);
	await refused(['octo/tool', ...promote, '--target', 'linux-amd64'], '--target needs --binary');
	await refused(['octo/tool', '--actions-revision', 'latest'], '--actions-revision:');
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
	await refused(['octo/generated', '--promote-file', 'release.yml'], 'Give them with --promote-commands');
	const commanded = await app.execute(
		['adopt', 'octo/generated', '--json', '--promote-file', 'release.yml', '--promote-commands', './publish.sh'],
		{ isTTY: false, env: {} },
	);
	expect(commanded.exitCode).toBe(0);
	expect(decodeSync(previewed, JSON.parse(commanded.stdout.join(''))).choices.streams[0]?.promote).toMatchObject({
		file: 'release.yml',
		job: 'publish',
		commands: './publish.sh',
	});
	world.github.create('octo/packages', {
		'packages/a/package.json': '{"name":"package-a","version":"1.0.0"}',
		'.github/workflows/ship.yml':
			'name: Ship\non: workflow_dispatch\njobs:\n  checks:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm test\n  ship:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
	});
	await refused(['octo/packages', '--promote-file', 'ship.yml'], '--promote-job names the job in ship.yml');
	const shipped = await app.execute(
		['adopt', 'octo/packages', '--json', '--promote-file', 'ship.yml', '--promote-job', 'ship'],
		{ isTTY: false, env: {} },
	);
	expect(shipped.exitCode).toBe(0);
	expect(decodeSync(previewed, JSON.parse(shipped.stdout.join(''))).choices.streams[0]?.promote).toMatchObject({
		file: 'ship.yml',
		job: 'ship',
		commands: 'beepboop publish',
	});
});
