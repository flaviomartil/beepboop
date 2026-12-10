import { beforeEach, expect, spyOn, test } from 'bun:test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { PromptEngine, ResolvedPromptConfig } from '@kjanat/dreamcli';
import { gitOutput } from '@root/test/support/actions.ts';
import { runCli, savedClient } from '@root/test/support/cli.ts';
import { defined } from '@root/test/support/defined.ts';
import { eachDirectory } from '@root/test/support/directories.ts';
import { ownerId, ownerLogin } from '@root/test/support/github.ts';
import { plugin, publishWorkflow, widget } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Schema, Struct } from 'effect';
import { parse } from 'yaml';
import type { Client } from '@/cli/client/api.ts';
import { app } from '@/cli/main.ts';
import { routes } from '@/contract/routes.ts';
import { jobObstacles } from '@/discovery/domain/workflow-analysis/workflow-evidence.ts';
import { binaryTargets, defaultBinaryTargets, supportedTargets } from '@/domain/binary-platforms.ts';
import { initialSetupBranch, updateBranch } from '@/domain/setup-branches.ts';
import { setupChoicesReadableCodec } from '@/domain/setup-choices-and-requests.ts';
import { parseSetupPlan, parseSetupPlanInput } from '@/domain/setup-plan.ts';
import {
	publishWhenQuestion,
	startFromQuestion,
	startFromSentences,
	versionLandsQuestion,
	versionPrMergeQuestion,
	versionPrMergeSentences,
	versionPrMerges,
} from '@/domain/setup-terms.ts';
import type { Contract, Decoded, Encoded, ValidationContext } from '@/kernel/schema/structs.ts';
import {
	decodeSync,
	encodeSync,
	looseStruct,
	mapped,
	mutableArray,
	mutableRecord,
	mutableStruct,
	preserveUnknown,
	refined,
	safeDecode,
	schemaIssues,
	strictStruct,
	withValidation,
} from '@/kernel/schema/structs.ts';
import { choicesFields, streamFields, workflowFields } from '@/setup/editing/fields.ts';

let world: World;
let directory: string;
let client: Client;
eachWorld(created => {
	world = created;
});
eachDirectory('beepboop-adopt-', created => {
	directory = created;
});
beforeEach(async () => {
	({ client } = await savedClient(world, directory));
});
const run = (args: string[], answers?: unknown[]) => runCli(['repositories', ...args], answers);

const proposalPrompt = 'Open or refresh the setup PR with this proposal? Answer no to choose the setup yourself.';

function defaults(
	overrides: Record<string, string> = {},
	confirmations: Record<string, boolean> = {},
	selections: Record<string, string[]> = {},
) {
	const prompts: ResolvedPromptConfig[] = [];
	const prompter: PromptEngine = {
		async promptOne(config) {
			prompts.push(config);
			if (config.kind === 'select') {
				return { answered: true, value: overrides[config.message] ?? config.choices[0].value };
			}
			if (config.kind === 'confirm') {
				return {
					answered: true,
					value: confirmations[config.message] ?? (config.message === proposalPrompt ? false : config.default ?? true),
				};
			}
			if (config.kind === 'input') return { answered: true, value: overrides[config.message] ?? '' };
			if (config.kind === 'multiselect') return { answered: true, value: selections[config.message] ?? [] };
			throw new Error(`Unexpected prompt: ${config.message}`);
		},
	};
	return { prompts, prompter };
}

async function review(repository: string, choices: string, output: string): Promise<void> {
	expect((await run(['adopt', repository, '--choices', choices, '--output', output, '--json'])).exitCode).toBe(0);
}

async function applyReview(repository: string, output: string) {
	const applied = await run(['adopt', repository, '--plan', output, '--apply', '--json']);
	expect(applied.exitCode).toBe(0);
	return applied;
}

async function propose(repository: string, choices: unknown) {
	const file = join(directory, 'choices.json'), output = join(directory, 'review.json');
	await Bun.write(file, JSON.stringify(choices));
	await review(repository, file, output);
	await applyReview(repository, output);
	return file;
}

test('interactive adoption offers action refs for a repository with no publishable packages', async () => {
	const repository = world.github.create('octo/composite', {
		'action.yaml': 'name: Tool\nruns:\n  using: composite\n  steps: []\n',
	});
	const session = defaults(
		{ 'main: adopt action release refs?': 'source' },
		{ 'Open or refresh the setup PR with these exact changes?': false },
	);
	const result = await app.execute(['adopt', repository.name], {
		prompter: session.prompter,
		isTTY: true,
		color: false,
		env: {},
	});
	expect([result.exitCode, result.stderr.join('')]).toEqual([0, '']);
	expect(session.prompts.some(prompt => prompt.message === 'main: adopt action release refs?')).toBe(true);
	expect(result.stdout.join('')).toContain('action-aliases.yml');
	expect(repository.pulls).toHaveLength(0);
});

for (const mode of ['off', 'distribution'] as const) {
	test(`interactive adoption reads the ${mode} action release answer`, async () => {
		const repository = world.github.create(`octo/action-${mode}`, {
			'action.yml': 'name: Tool\nruns:\n  using: node24\n  main: dist/index.js\n',
			'dist/index.js': 'console.log(1);\n',
		});
		const distributionFiles =
			'Distribution files, comma-separated. Include every runtime asset, chunk and license; entry points are only a starting list.';
		const session = defaults(
			{ 'main: adopt action release refs?': mode, [distributionFiles]: 'dist/index.js' },
			{ 'Open or refresh the setup PR with these exact changes?': false },
		);
		const result = await app.execute(['adopt', repository.name], {
			prompter: session.prompter,
			isTTY: true,
			color: false,
			env: {},
		});
		const offered = session.prompts.find(prompt => prompt.message === 'main: adopt action release refs?');
		expect(offered?.kind === 'select' && offered.choices.map(choice => choice.value)).toEqual([
			'off',
			'source',
			'distribution',
		]);
		expect(session.prompts.some(prompt => prompt.message === distributionFiles)).toBe(mode === 'distribution');
		expect(result.stdout.join('')).not.toContain('action-aliases.yml');
		expect(repository.pulls).toHaveLength(0);
	});
}

test('interactive adoption gives a release stream added after the proposal its own default prefix', async () => {
	const repository = world.github.create('octo/composite', {
		'action.yaml': 'name: Tool\nruns:\n  using: composite\n  steps: []\n',
	});
	const session = defaults(
		{
			'main: adopt action release refs?': 'source',
			'beta: adopt action release refs?': 'source',
			'main: release workflow filename': 'release.yml',
			'beta: release workflow filename': 'beta.yml',
			'Release stream name': 'beta',
		},
		{
			[proposalPrompt]: false,
			'Customize filenames, versionScope, publishWhen, release streams, advanced fields or Actions revision?': true,
			'Open or refresh the setup PR with these exact changes?': true,
		},
	);
	let added = false;
	const result = await app.execute(['adopt', repository.name], {
		prompter: {
			async promptOne(config) {
				if (config.message !== 'Add another release stream?') return session.prompter.promptOne(config);
				const value = !added;
				added = true;
				return { answered: true, value };
			},
		},
		isTTY: true,
		color: false,
		env: {},
	});
	expect([result.exitCode, result.stderr.join('')]).toEqual([0, '']);
	const streams =
		JSON.parse(defined(world.github.file(repository, '.github/beepboop.json', initialSetupBranch))).streams;
	expect(streams.main.release.workflow.refs.prefix).toBe('v');
	expect(streams.beta.release.workflow.refs.prefix).toBe('beta-v');
});

test('interactive distribution adoption preserves reviewed assets and new commands in an integrated job', async () => {
	const files = ['dist/main.mjs', 'dist/chunk.mjs', 'dist/LICENSES.txt'];
	const repository = world.github.create('octo/action', {
		'action.yml': 'runs: {using: node24, main: dist/main.mjs}',
		'package.json': JSON.stringify({ private: true, packageManager: 'bun@1.4.4', scripts: { build: 'tsdown' } }),
		'.github/workflows/publish.yml': publishWorkflow.replaceAll('pkg:npm/widget', 'unused'),
		'.github/beepboop.json': JSON.stringify({
			managers: ['workflow', 'github-release'],
			streams: {
				main: {
					packages: [],
					versioning: 'none',
					versionSource: { kind: 'tags', prefix: 'v' },
					release: {
						workflow: {
							file: 'publish.yml',
							setup: { job: 'publish', commands: '', tagPrefix: 'v' },
							refs: { phase: 'version', signed: true, immutable: true, distribution: { files, ancestry: 'ours' } },
						},
					},
					workflows: {
						aliases: {
							file: 'action-aliases.yml',
							ref: 'main',
							needs: ['release'],
							publications: [],
							refs: { phase: 'aliases', aliases: ['major', 'minor'] },
						},
					},
				},
			},
		}),
	});
	const session = defaults(
		{},
		{ [proposalPrompt]: false, 'Open or refresh the setup PR with these exact changes?': true },
	);
	const result = await app.execute(['adopt', repository.name], {
		prompter: {
			async promptOne(config) {
				if (config.kind === 'input' && config.message.startsWith('Distribution files,')) {
					session.prompts.push(config);
					return { answered: true, value: '' };
				}
				return session.prompter.promptOne(config);
			},
		},
		isTTY: true,
		color: false,
		env: {},
	});
	expect([result.exitCode, result.stderr.join('')]).toEqual([0, '']);
	const prompt = session.prompts.find(prompt => prompt.message.startsWith('Distribution files,'));
	expect(prompt?.kind).toBe('input');
	const config = JSON.parse(defined(world.github.file(repository, '.github/beepboop.json', updateBranch)));
	expect(config.streams.main.release.workflow.refs.distribution.files).toEqual(files);
	expect(config.streams.main.release.workflow.setup.commands).toContain('bun run build');
});

test('adopt enrolls a repository, reviews generated files and only opens a PR after confirmation', async () => {
	const repository = widget(world.github, { configured: false });
	const original = world.github.head(repository);
	const declined = await run(
		['adopt', repository.name],
		[false, 'new', '', 'managed', 'none', 'via-version-pr', 'approved-in-beepboop', false, false],
	);
	expect(declined.exitCode).toBe(0);
	expect(declined.stdout.join('')).toContain('release-widget.yml');
	expect(repository.pulls).toHaveLength(0);
	expect((await Effect.runPromise(client.call(routes.repositoriesList, {}))).map(row => row.name)).toContain(
		repository.name,
	);
	const accepted = await run(
		['adopt', `https://github.com/${repository.name}`],
		[false, 'new', '', 'managed', 'none', 'via-version-pr', 'approved-in-beepboop', false, true],
	);
	expect(accepted.exitCode).toBe(0);
	expect(repository.pulls).toHaveLength(1);
	expect(world.github.head(repository)).toBe(original);
	expect(world.github.file(repository, '.github/workflows/release-widget.yml', initialSetupBranch)).toContain(
		'uses: kjanat/beepboop/actions/publish@v1',
	);
	expect(accepted.stdout.join('')).toContain('/pull/1');
	expect(world.github.resolve(repository, initialSetupBranch).message).toContain(
		`Co-authored-by: ${ownerLogin} <${ownerId}+${ownerLogin}@users.noreply.github.com>`,
	);
	world.github.merge(repository, 1);
	const reopened = await run(['setup', repository.name], ['release-widget.yml', 'managed', false]);
	expect(reopened.exitCode).toBe(0);
	expect(reopened.stdout.join('')).toContain('Release setup already matches.');
});

test('Cargo adoption generates one workflow and advanced renaming keeps the shared binding', async () => {
	const repository = world.github.create('octo/crates', {
		'Cargo.toml': '[package]\nname = "my-crate"\nversion = "1.0.0"\nedition = "2024"\n',
		'Cargo.lock': '# Lockfile\n',
	});
	const result = await run(
		['adopt', repository.name],
		[
			false,
			'new',
			'',
			'same',
			'',
			'none',
			'via-version-pr',
			'approved-in-beepboop',
			true,
			false,
			'one-for-stream',
			'none',
			'via-version-pr',
			'manual',
			'version-commit-pushed',
			'',
			'',
			'',
			'',
			'',
			'',
			'',
			'',
			'my-release.yml',
			'',
			true,
		],
	);
	expect(result.exitCode).toBe(0);
	expect(result.stdout.join('')).toContain('Cargo.lock must be updated');
	const source = world.github.file(repository, '.github/workflows/my-release.yml', initialSetupBranch) ?? '';
	expect(source).toContain('uses: kjanat/beepboop/actions/publish@v1');
	expect(source).toContain(`credentials: '{"CARGO_REGISTRY_TOKEN":"crates-io"}'`);
	expect(source).toContain("inputs.beepboop_operation == 'prepare'");
	expect(source).toContain("inputs.beepboop_operation == 'release'");
	expect(world.github.file(repository, '.github/workflows/release-my-crate.yml', initialSetupBranch))
		.toBeUndefined();
	const binding = mutableStruct({ workflow: mutableStruct({ file: Schema.String }) });
	const config = decodeSync(
		mutableStruct({ streams: mutableStruct({ main: mutableStruct({ prepare: binding, release: binding }) }) }),
		JSON.parse(world.github.file(repository, '.github/beepboop.json', initialSetupBranch) ?? '{}'),
	);
	expect(config.streams.main.prepare.workflow.file).toBe('my-release.yml');
	expect(config.streams.main.release.workflow.file).toBe('my-release.yml');
	const refreshed = await run(['adopt', repository.name], [false, 'new', '', 'same', '', false, true]);
	expect(refreshed.exitCode).toBe(0);
	expect(repository.pulls).toHaveLength(1);
	expect(world.github.file(repository, '.github/workflows/my-release.yml', initialSetupBranch)).toBe(source);
});

test('existing steps are explicitly mapped per package and new commands cover only unmapped packages', async () => {
	const repository = world.github.create('octo/packages', {
		'packages/a/package.json': '{"name":"package-a","version":"1.0.0"}',
		'packages/b/package.json': '{"name":"package-b","version":"1.0.0"}',
		'.github/workflows/ship.yml': `name: Ship
on: workflow_dispatch
jobs:
  checks:
    runs-on: ubuntu-latest
    steps:
      - run: npm test
  ship:
    runs-on: ubuntu-latest
    steps:
      - id: publish_a
        name: Publish A
        run: ./scripts/publish-a.sh
`,
	});
	const result = await run(
		['adopt', repository.name],
		[
			true,
			'ship.yml',
			'ship',
			'publish_a',
			'',
			'',
			'managed',
			'none',
			'via-version-pr',
			'approved-in-beepboop',
			false,
			true,
		],
	);
	expect(result.exitCode).toBe(0);
	const workflow = decodeSync(
		mutableStruct({
			jobs: mutableStruct({
				ship: mutableStruct({
					steps: mutableArray(
						mutableStruct({
							id: Schema.optional(Schema.String),
							run: Schema.optional(Schema.String),
							uses: Schema.optional(Schema.String),
							with: Schema.optional(
								mutableStruct({ publications: Schema.optional(Schema.String) }).pipe(preserveUnknown),
							),
						}).pipe(preserveUnknown),
					),
				}),
			}),
		}),
		parse(world.github.file(repository, '.github/workflows/ship.yml', initialSetupBranch) ?? ''),
	);
	const steps = workflow.jobs.ship.steps;
	expect(steps.find(step => step.id === 'beepboop_publish')?.uses).toBe('kjanat/beepboop/actions/publish@v1');
	const publications = decodeSync(
		mutableArray(mutableStruct({ name: Schema.String, outcome: Schema.String })),
		JSON.parse(steps.find(step => step.with?.publications)?.with?.publications ?? '[]'),
	);
	expect(publications.map(pkg => [pkg.name, pkg.outcome])).toEqual([
		[
			'package-a',
			"${{ case(steps.publish_a.outcome == 'success', 'succeeded', steps.publish_a.outcome == 'failure', 'failed', job.status == 'cancelled', 'cancelled', 'failed') }}",
		],
	]);
});

for (const mixed of ['pypi', 'npm'] as const) {
	test(`a cargo and ${mixed} selection adopts with generated commands and no commands prompt`, async () => {
		const repository = world.github.create('octo/mixed', {
			'Cargo.toml': '[package]\nname = "mixed-cli"\nversion = "1.0.0"\nedition = "2024"\n',
			...(mixed === 'pypi'
				? { 'bench/pyproject.toml': '[project]\nname = "mixed-bench"\nversion = "1.0.0"\n' }
				: { 'js/package.json': '{"name":"mixed-js","version":"1.0.0"}' }),
		});
		const result = await run(
			['adopt', repository.name],
			[true, 'new', 'managed', 'none', 'via-version-pr', 'approved-in-beepboop', false, true],
		);
		expect(result.stdout.join('')).not.toContain('Bash commands');
		expect(result.exitCode).toBe(0);
		const workflow = decodeSync(
			mutableStruct({
				jobs: mutableStruct({
					release: mutableStruct({
						steps: mutableArray(
							looseStruct({ id: Schema.optional(Schema.String), uses: Schema.optional(Schema.String) }),
						),
					}),
				}),
			}),
			parse(world.github.file(repository, '.github/workflows/release-mixed.yml', initialSetupBranch) ?? ''),
		);
		const steps = workflow.jobs.release.steps;
		expect(steps.find(step => step.id === 'beepboop_publish')).toEqual({
			id: 'beepboop_publish',
			name: 'Publish selected packages',
			uses: 'kjanat/beepboop/actions/publish@v1',
			with: {
				'execution-id': '${{ steps.beepboop.outputs.execution-id }}',
				credentials: '{"CARGO_REGISTRY_TOKEN":"crates-io"}',
			},
		});
		expect(steps.map(step => step.uses).filter(uses => uses?.includes('actions/report'))).toEqual([]);
	});
}

test('adoption stops when no commands are entered for packages without generated commands', async () => {
	const repository = world.github.create('octo/generated', {
		'Cargo.toml': '[workspace]\nmembers = []\n[workspace.package]\nversion = "1.0.0"\n',
		'npm/targets.json': JSON.stringify({
			scope: '@octo',
			facade: '@octo/widget',
			targets: [{ pkg: 'widget-linux-x64' }],
		}),
	});
	const result = await run(['adopt', repository.name], [true, 'new', '']);
	expect(result.exitCode).not.toBe(0);
	expect(result.stderr.join('')).toContain('No build and publish commands for');
	expect(repository.pulls).toEqual([]);
});

test('generated npm targets require explicit commands instead of an npm publish suggestion', async () => {
	const repository = world.github.create('octo/generated', {
		'Cargo.toml': '[workspace]\nmembers = []\n[workspace.package]\nversion = "1.0.0"\n',
		'npm/targets.json': JSON.stringify({
			scope: '@octo',
			facade: '@octo/widget',
			targets: [{ pkg: 'widget-linux-x64' }],
		}),
	});
	const result = await run(
		['adopt', repository.name],
		[
			true,
			'new',
			'./scripts/generate-and-publish.sh',
			'',
			'managed',
			'none',
			'via-version-pr',
			'approved-in-beepboop',
			false,
			true,
		],
	);
	expect(result.exitCode).toBe(0);
	const workflow = world.github.file(repository, '.github/workflows/release-generated.yml', initialSetupBranch)
		?? '';
	expect(workflow).toContain('./scripts/generate-and-publish.sh');
	expect(workflow).not.toContain('npm publish');
});

test('scripted adoption previews choices and applies only the saved review, refusing stale and foreign plans', async () => {
	const repository = widget(world.github, { configured: false });
	const choices = join(directory, 'choices.json'), output = join(directory, 'plan.json');
	await Bun.write(
		choices,
		JSON.stringify({
			streams: [{
				name: 'main',
				packages: ['pkg:npm/widget'],
				required: ['pkg:npm/widget'],
				versioning: 'workspace',
				release: { file: 'release.yml', commands: 'npm publish' },
			}],
		}),
	);
	await review(repository.name, choices, output);
	const plan = await Effect.runPromise(parseSetupPlan(await Bun.file(output).json()));
	expect(plan.blockers).toEqual([]);
	expect(repository.pulls).toHaveLength(0);
	const invalid = await run(['adopt', repository.name, '--apply', '--choices', choices]);
	expect(invalid.exitCode).not.toBe(0);
	expect(invalid.stderr.join('')).toContain('--apply needs --plan');
	const foreign = await run(['adopt', 'octo/other', '--plan', output, '--apply']);
	expect(foreign.exitCode).not.toBe(0);
	expect(foreign.stderr.join('')).toContain('another repository');
	world.github.push(repository, { 'README.md': '# Changed\n' }, 'Change source after review');
	const stale = await run(['adopt', repository.name, '--plan', output, '--apply']);
	expect(stale.exitCode).not.toBe(0);
	expect(repository.pulls).toHaveLength(0);
	expect(stale.stderr.join('')).toContain(
		`The default branch moved to ${world.github.head(repository)}. Preview again.`,
	);
	await review(repository.name, choices, output);
	const applied = await applyReview(repository.name, output);
	expect(repository.pulls).toHaveLength(1);
	expect(JSON.parse(applied.stdout.join(''))).toHaveProperty('url');
});

function bindingsRepository() {
	return world.github.create('octo/lint', {
		'Cargo.toml': '[workspace]\nmembers = ["crates/core", "crates/cli"]\n[workspace.package]\nversion = "1.0.0"\n',
		'Cargo.lock': '# Lockfile\n',
		'crates/core/Cargo.toml': '[package]\nname = "lint-core"\nversion.workspace = true\n',
		'crates/cli/Cargo.toml': '[package]\nname = "lint"\nversion.workspace = true\n',
		'bindings/js/package.json': '{"name":"@octo/lint","version":"1.0.0"}\n',
		'bindings/python/pyproject.toml': '[project]\nname = "lint"\nversion = "1.0.0"\n',
		'mise.toml': '[tools]\nrust = "stable"\n',
		'.github/workflows/release.yml': `name: Release
on:
  push:
    tags: ['lint-v*']
jobs:
  npm:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: npm publish
        working-directory: bindings/js
`,
	});
}
const bindingsChoices = {
	streams: [{
		name: 'main',
		packages: ['pkg:cargo/lint-core', 'pkg:cargo/lint'],
		required: ['pkg:cargo/lint-core', 'pkg:cargo/lint'],
		versioning: 'workspace',
		observe: [{
			name: 'observe-release',
			file: 'release.yml',
			ref: 'refs/tags/lint-v*',
			publications: ['pkg:npm/%40octo/lint'],
		}],
		prepare: {
			file: 'prepare-release.yml',
			job: 'prepare',
			triggers: 'review',
			commands: 'cargo update --workspace\ncargo test --workspace --locked',
			publicationSteps: {},
		},
		release: {
			file: 'release-crates.yml',
			job: 'publish',
			triggers: 'review',
			commands: "cargo publish --locked --package 'lint-core'\ncargo publish --locked --package 'lint'",
			publicationSteps: {},
			credentials: { CARGO_REGISTRY_TOKEN: 'crates-io' },
			tagPrefix: 'lint-v',
		},
		versionFiles: [
			{ path: 'bindings/js/package.json', format: 'json', key: ['version'] },
			{ path: 'bindings/python/pyproject.toml', format: 'toml', key: ['project', 'version'] },
		],
	}],
};

test('a saved plan with version files, credentials, a tag prefix and observed workflows applies unchanged', async () => {
	const repository = bindingsRepository();
	const choices = join(directory, 'choices.json'), output = join(directory, 'plan.json');
	await Bun.write(choices, JSON.stringify(bindingsChoices));
	await review(repository.name, choices, output);
	const plan = await Effect.runPromise(parseSetupPlan(await Bun.file(output).json()));
	expect(plan.blockers).toEqual([]);
	expect(plan.choices.streams[0]?.versionFiles).toHaveLength(2);
	const applied = await applyReview(repository.name, output);
	expect(applied.stderr.join('')).toBe('');
	expect(repository.pulls).toHaveLength(1);
});

test('setup PRs and their refreshes are assigned to the owner with a review request', async () => {
	const repository = bindingsRepository();
	const choices = join(directory, 'choices.json'), output = join(directory, 'plan.json');
	await Bun.write(choices, JSON.stringify(bindingsChoices));
	const apply = async () => {
		await review(repository.name, choices, output);
		await applyReview(repository.name, output);
	};
	await apply();
	const [pull] = repository.pulls;
	expect({ assignees: pull?.assignees, reviewers: pull?.reviewers }).toEqual({
		assignees: ['octo'],
		reviewers: ['octo'],
	});
	if (pull) {
		pull.assignees = [];
		pull.reviewers = [];
	}
	await apply();
	expect(repository.pulls).toHaveLength(1);
	expect({ assignees: pull?.assignees, reviewers: pull?.reviewers }).toEqual({
		assignees: ['octo'],
		reviewers: ['octo'],
	});
});

const lintSummary = [
	'Release stream lint:',
	'- When a release publishes, release-lint.yml (new) pushes the tag lint-v<version>.',
	'- Tags matching lint-v* start release.yml. It publishes @octo/lint to npm, and Beepboop records each run. Its triggers stay as they are.',
	'- After release.yml succeeds, publish-crates.yml (new) publishes lint and lint-core to crates.io.',
	'- prepare-release.yml (new) runs `cargo update --workspace` and `cargo test --workspace --locked` in the version PR.',
	'- Publication order:',
	'  1. @octo/lint to npm',
	'  2. In parallel: lint and lint-core to crates.io',
];

function lintProposal(repository: { name: string }, sha: string) {
	return [
		`Proposed setup for ${repository.name} at ${sha.slice(0, 12)}:`,
		...lintSummary,
		'package     registry   manifest                  release ',
		'----------  ---------  ------------------------  --------',
		'@octo/lint  npm        bindings/js/package.json  required',
		'lint        crates.io  crates/cli/Cargo.toml     required',
		'lint-core   crates.io  crates/core/Cargo.toml    required',
		'The setup PR writes .github/beepboop.json, .github/workflows/prepare-release.yml, .github/workflows/release-lint.yml and .github/workflows/publish-crates.yml.',
		'lint: tick `publishWhen`. Until you do, it is `approved-in-beepboop`: You publish it: the Publish button in Beepboop or `beepboop executions publish`. Approving or merging the version PR on GitHub does not publish.',
		'lint: tick `versionLands`. Until you do, it is `via-version-pr`: Beepboop opens a version PR, and merging it puts the new version on the default branch.',
		'lint (crates/cli/Cargo.toml) lacks README, description, license, repository. Beepboop holds its release until the package has them.',
		'lint-core (crates/core/Cargo.toml) lacks README, description, license, repository. Beepboop holds its release until the package has them.',
		'@octo/lint (bindings/js/package.json) lacks README, description, license, a license file, repository. Beepboop holds its release until the package has them.',
		'publish-crates.yml: when the repository owner merges this PR, Beepboop grants it the stored crates-io secret for the crates operation.',
	];
}

test('a saved preview prints the proposal and how to apply it', async () => {
	const repository = bindingsRepository();
	const output = join(directory, 'plan.json');
	const result = await app.execute(['repositories', 'adopt', repository.name, '--output', output], {
		isTTY: false,
		env: {},
	});
	expect(result.stderr.join('')).toBe('');
	expect(result.exitCode).toBe(0);
	expect(result.stdout.join('').split('\n')).toEqual([
		...lintProposal(repository, world.github.head(repository)),
		`Open the setup PR with: beepboop adopt octo/lint --plan ${output} --apply`,
		'',
	]);
	expect(repository.pulls).toHaveLength(0);
	await applyReview(repository.name, output);
	expect(repository.pulls).toHaveLength(1);
});

test('one adopt in a terminal shows the proposal, asks once and opens the setup PR', async () => {
	const repository = bindingsRepository();
	const session = defaults({}, { [proposalPrompt]: true });
	const result = await app.execute(['adopt', repository.name], {
		prompter: session.prompter,
		isTTY: true,
		color: false,
		env: {},
	});
	expect(result.stderr.join('')).toBe('');
	expect(result.exitCode).toBe(0);
	expect(session.prompts.map(prompt => prompt.message)).toEqual([proposalPrompt]);
	expect(result.stdout.join('').split('\n')).toEqual([
		...lintProposal(repository, world.github.head(repository)),
		'Setup PR: https://github.com/octo/lint/pull/1',
		'',
	]);
	expect(
		result.activity.map(event =>
			event.type === 'spinner:stop' ? [event.type] : [event.type, 'text' in event ? event.text : '']
		),
	)
		.toEqual([
			['spinner:start', 'Inspecting octo/lint'],
			['spinner:succeed', `Inspected octo/lint at ${world.github.head(repository).slice(0, 12)}`],
			['spinner:start', 'Building the setup plan'],
			['spinner:succeed', `Setup plan for ${world.github.head(repository).slice(0, 12)} is ready`],
			['spinner:start', 'Opening the setup PR'],
			['spinner:succeed', 'Setup PR https://github.com/octo/lint/pull/1'],
		]);
	expect(repository.pulls.map(pull => [pull.state, pull.assignees, pull.reviewers])).toEqual([
		['open', ['octo'], ['octo']],
	]);
	const body = repository.pulls[0]?.body ?? '';
	expect(body).toContain(
		'  - Publication order\n    1. `@octo/lint` on npm\n    2. In parallel: `lint` on crates.io, `lint-core` on crates.io\n',
	);
	expect(body).toContain(
		`## Release plan\n\n### Stream \`lint\`\n\n${
			lintSummary.slice(1).join('\n').replaceAll(' @octo/lint', ' `@octo/lint`')
		}\n- Start a release with \`beepboop release\` in a checkout or from the dashboard.`,
	);
	expect(body).toContain('  - Publication: `release-lint.yml` (job `release`), new in this PR\n');
	expect(body).toContain(
		'- `prepare-release.yml`, `release-lint.yml` and `publish-crates.yml`: this PR creates them, and only Beepboop dispatches them.',
	);
	expect(body).toContain(
		'### Held packages\n\n- `lint` (`crates/cli/Cargo.toml`) lacks README, description, license, repository. Beepboop holds its release until the package has them.\n',
	);
	expect(body).toContain('- `@octo/lint` (`bindings/js/package.json`) lacks README');
	expect(body).not.toMatch(/(?:^|[\s(])@octo\//m);
	const order = ['### Held packages', '### Choices', 'Release after merge', '## Release plan'].map(text =>
		body.indexOf(text)
	);
	expect(order.every((index, position) => index > (order[position - 1] ?? -1))).toBe(true);
	expect(body).not.toContain('### What changes');
	expect(body).not.toContain('<details>');
	expect(body).not.toContain('git tag');
	expect(body).not.toMatch(/`lint(?:-core)?`: .*no release workflow publishes it/);
});

test('one adopt without arguments or a terminal opens the setup PR for the checkout', async () => {
	const repository = bindingsRepository();
	const checkout = join(directory, 'checkout');
	await mkdir(checkout);
	for (const args of [['init', '-q'], ['remote', 'add', 'origin', 'git@github.com:octo/lint.git']]) {
		gitOutput(checkout, args);
	}
	const cwd = spyOn(process, 'cwd').mockReturnValue(checkout);
	const result = await app.execute(['adopt'], { isTTY: false, env: {} }).finally(() => cwd.mockRestore());
	expect(result.stderr.join('')).toBe('');
	expect(result.exitCode).toBe(0);
	expect(result.stdout.join('')).toContain('Setup PR: https://github.com/octo/lint/pull/1\n');
	expect(repository.pulls).toHaveLength(1);
	const again = await app.execute(['repo', 'adopt', repository.name], { isTTY: true, color: false, env: {} });
	expect([again.exitCode, again.stderr.join('')]).toEqual([0, '']);
	expect(again.stdout.join('')).toContain('Setup PR: https://github.com/octo/lint/pull/1\n');
	const prompts: string[] = [];
	const prompter: PromptEngine = {
		async promptOne(config) {
			prompts.push(config.message);
			return { answered: true, value: true };
		},
	};
	const piped = await app.execute(['repo', 'adopt', repository.name], { prompter, isTTY: false, env: {} });
	expect([piped.exitCode, piped.stderr.join('')]).toEqual([0, '']);
	expect(prompts).toEqual(['Open or refresh the setup PR with this proposal? Answer no to choose the setup yourself.']);
	expect(repository.pulls).toHaveLength(1);
});

test('applying after the setup PR was closed unmerged opens a new setup PR', async () => {
	const repository = bindingsRepository();
	const output = join(directory, 'plan.json');
	const apply = async () => {
		expect((await app.execute(['repositories', 'adopt', repository.name, '--output', output], { env: {} })).exitCode)
			.toBe(0);
		const applied = await applyReview(repository.name, output);
		expect(applied.stderr.join('')).toBe('');
	};
	await apply();
	const [closed] = repository.pulls;
	if (closed) closed.state = 'closed';
	await apply();
	expect(repository.pulls.map(pull => ({
		number: pull.number,
		state: pull.state,
		assignees: pull.assignees,
		reviewers: pull.reviewers,
	}))).toEqual([
		{ number: 1, state: 'closed', assignees: ['octo'], reviewers: ['octo'] },
		{ number: 2, state: 'open', assignees: ['octo'], reviewers: ['octo'] },
	]);
	await apply();
	expect(repository.pulls).toHaveLength(2);
});

test('a closed setup PR drops its choices and a bare preview proposes afresh', async () => {
	const repository = bindingsRepository();
	const choices = join(directory, 'choices.json'), output = join(directory, 'plan.json');
	const saved = { streams: [{ ...bindingsChoices.streams[0], versionFiles: [] }] };
	await Bun.write(choices, JSON.stringify(saved));
	await review(repository.name, choices, output);
	await applyReview(repository.name, output);
	const bare = async () => {
		const result = await run(['adopt', repository.name, '--json']);
		expect(result.exitCode).toBe(0);
		return (await Effect.runPromise(parseSetupPlan(JSON.parse(result.stdout.join(''))))).choices.streams[0];
	};
	expect((await bare())?.versionFiles).toEqual([]);
	const [pull] = repository.pulls;
	if (pull) pull.state = 'closed';
	const fresh = await bare();
	expect(fresh?.versionFiles).toBeUndefined();
	expect(fresh?.release?.tagPrefix).toBe('lint-v');
});

test('a saved plan with the earlier choice names applies and warns about each name', async () => {
	const repository = bindingsRepository();
	const choices = join(directory, 'choices.json'), output = join(directory, 'plan.json');
	await Bun.write(choices, JSON.stringify(bindingsChoices));
	await review(repository.name, choices, output);
	const saved = decodeSync(
		mutableStruct({ choices: mutableStruct({ streams: mutableArray(mutableRecord(Schema.String, Schema.Unknown)) }) })
			.pipe(preserveUnknown),
		await Bun.file(output).json(),
	);
	const [stream] = saved.choices.streams;
	if (!stream) throw new Error('stream expected');
	const { mustPublish, ...rest } = stream;
	saved.choices.streams = [{ ...rest, required: mustPublish }];
	await Bun.write(output, JSON.stringify(saved));
	const applied = await run(['adopt', repository.name, '--plan', output, '--apply']);
	expect([applied.exitCode, repository.pulls.length]).toEqual([0, 1]);
	expect(applied.stderr.join('')).toContain(
		`--plan ${output}: streams[0].required is deprecated. Use streams[0].mustPublish.`,
	);
});

test('a saved plan with the earlier plan field names applies and warns about each name', async () => {
	const repository = bindingsRepository();
	const choices = join(directory, 'choices.json'), output = join(directory, 'plan.json');
	await Bun.write(choices, JSON.stringify(bindingsChoices));
	await review(repository.name, choices, output);
	const saved = decodeSync(mutableStruct({}).pipe(preserveUnknown), await Bun.file(output).json());
	const offer = { manifests: ['action.yml'], files: [], missing: [], commands: '' };
	await Bun.write(output, JSON.stringify({ ...saved, actionRelease: offer, adoption: ['## Release plan'] }));
	const applied = await run(['adopt', repository.name, '--plan', output, '--apply']);
	expect([applied.exitCode, repository.pulls.length]).toEqual([0, 1]);
	expect(applied.stderr.join('')).toContain(`--plan ${output}: actionRelease is deprecated. Use actionReleaseOffer.`);
	expect(applied.stderr.join('')).toContain(`--plan ${output}: adoption is deprecated. Use releasePlanMarkdownLines.`);
	const parsed = await Effect.runPromise(
		parseSetupPlanInput({ ...saved, actionRelease: offer, adoption: ['## Release plan'] }),
	);
	expect([parsed.plan.actionReleaseOffer, parsed.plan.releasePlanMarkdownLines]).toEqual([offer, ['## Release plan']]);
	const current = await Effect.runPromise(
		parseSetupPlanInput({ ...saved, actionReleaseOffer: offer, releasePlanMarkdownLines: ['## Release plan'] }),
	);
	expect([current.plan.actionReleaseOffer, current.plan.releasePlanMarkdownLines, current.deprecatedKeys]).toEqual([
		offer,
		['## Release plan'],
		[],
	]);
});

test('a plan with choice fields this CLI does not know asks for an upgrade and sends nothing', async () => {
	const repository = bindingsRepository();
	const choices = join(directory, 'choices.json'), output = join(directory, 'plan.json');
	await Bun.write(choices, JSON.stringify(bindingsChoices));
	await review(repository.name, choices, output);
	const saved = decodeSync(
		mutableStruct({ choices: mutableStruct({ streams: mutableArray(mutableRecord(Schema.String, Schema.Unknown)) }) })
			.pipe(preserveUnknown),
		await Bun.file(output).json(),
	);
	const [stream] = saved.choices.streams;
	if (stream) stream.channels = { stable: 'latest' };
	await Bun.write(output, JSON.stringify(saved));
	const applied = await run(['adopt', repository.name, '--plan', output, '--apply']);
	expect(applied.exitCode).not.toBe(0);
	expect(applied.stderr.join('')).toContain(
		'The setup choices contain channels, which this beepboop version does not support. Upgrade beepboop and run the command again.',
	);
	expect(repository.pulls).toHaveLength(0);
});

test('apply names an outdated CLI when the choices it sends no longer match the reviewed plan', async () => {
	const repository = bindingsRepository();
	const choices = join(directory, 'choices.json'), output = join(directory, 'plan.json');
	await Bun.write(choices, JSON.stringify(bindingsChoices));
	await review(repository.name, choices, output);
	const plan = await Effect.runPromise(parseSetupPlan(await Bun.file(output).json()));
	const stripped = { streams: plan.choices.streams.map(({ versionFiles: _, ...stream }) => stream) };
	const refused = await Effect.runPromise(Effect.flip(client.call(routes.setupApply, {
		repository: repository.name,
		choices: encodeSync(setupChoicesReadableCodec, stripped),
		planId: plan.planId,
		sourceSha: plan.sourceSha,
		setupHead: plan.setupHead,
	})));
	expect(refused.message).toContain('An outdated beepboop CLI drops choice fields it does not know. Upgrade beepboop');
	expect(repository.pulls).toHaveLength(0);
});

test('JSON adoption previews without prompting and help exposes adopt and the setup alias', async () => {
	const repository = widget(world.github, { configured: false });
	const result = await run(['adopt', repository.name, '--json']);
	expect(result.exitCode).toBe(0);
	const plan = await Effect.runPromise(parseSetupPlan(JSON.parse(result.stdout.join(''))));
	expect(plan.repository).toBe(repository.name);
	expect(repository.pulls).toHaveLength(0);
	for (const command of ['adopt', 'setup']) {
		const help = await run([command, '--help']);
		expect(help.exitCode).toBe(0);
		expect(help.stdout.join('')).toContain('--choices');
		expect(help.stdout.join('')).toContain('--plan');
	}
});

for (const scripted of [true, false]) {
	test(`preview does not refresh an existing setup PR after the source changes (scripted=${scripted})`, async () => {
		const repository = widget(world.github, { configured: false });
		const file = await propose(repository.name, {
			streams: [{
				name: 'main',
				packages: ['pkg:npm/widget'],
				required: ['pkg:npm/widget'],
				versioning: 'workspace',
				release: { file: 'release.yml', job: 'publish', commands: 'npm publish' },
			}],
		});
		const before = structuredClone(repository.pulls);
		const head = world.github.resolve(repository, initialSetupBranch).sha;
		world.github.push(repository, { 'README.md': '# Updated default branch\n' }, 'Change source after opening setup');
		const result = scripted
			? await run(['adopt', repository.name, '--choices', file, '--json'])
			: await run(
				['adopt', repository.name],
				[false, 'new', '', 'managed', 'none', 'via-version-pr', 'approved-in-beepboop', false, false],
			);
		expect(result.exitCode).toBe(0);
		expect(world.github.resolve(repository, initialSetupBranch).sha).toBe(head);
		expect(repository.pulls).toEqual(before);
	});
}

test('saved Cargo commands are kept for the same packages and regenerated after changing packages', async () => {
	const repository = world.github.create('octo/crates', {
		'Cargo.toml': '[workspace]\nmembers = ["a", "b"]\n[workspace.package]\nversion = "1.0.0"\n',
		'a/Cargo.toml': '[package]\nname = "crate-a"\nversion.workspace = true\n',
		'b/Cargo.toml': '[package]\nname = "crate-b"\nversion.workspace = true\n',
	});
	await propose(repository.name, {
		streams: [{
			name: 'main',
			packages: ['pkg:cargo/crate-a'],
			required: ['pkg:cargo/crate-a'],
			versioning: 'workspace',
			release: { file: 'release.yml', job: 'publish', commands: "cargo publish --package 'crate-a' --locked" },
		}],
	});
	const unchanged = await run(
		['adopt', repository.name],
		[false, true, 'new', '', 'managed', 'none', 'via-version-pr', 'approved-in-beepboop', false, false],
	);
	expect(unchanged.exitCode).toBe(0);
	expect(unchanged.stdout.join('')).toContain("cargo publish --package 'crate-a' --locked");
	const changed = await run(
		['adopt', repository.name],
		[
			false,
			false,
			['pkg:cargo/crate-b'],
			'new',
			'',
			'managed',
			'none',
			'via-version-pr',
			'approved-in-beepboop',
			false,
			true,
		],
	);
	expect(changed.exitCode).toBe(0);
	const source = world.github.file(repository, '.github/workflows/release.yml', initialSetupBranch) ?? '';
	expect(source).toContain('uses: kjanat/beepboop/actions/publish@v1');
	expect(source).not.toContain("'crate-a'");
	const configured = decodeSync(
		mutableStruct({
			streams: mutableStruct({
				main: mutableStruct({
					release: mutableStruct({ workflow: mutableStruct({ publications: mutableArray(Schema.String) }) }),
				}),
			}),
		}),
		JSON.parse(world.github.file(repository, '.github/beepboop.json', initialSetupBranch) ?? '{}'),
	);
	expect(configured.streams.main.release.workflow.publications).toEqual([
		'pkg:cargo/crate-b',
		'github-release:octo/crates',
	]);
});

test('changing publishing-step mappings regenerates commands for the newly unmapped packages', async () => {
	const repository = world.github.create('octo/packages', {
		'packages/a/package.json': '{"name":"package-a","version":"1.0.0"}',
		'packages/b/package.json': '{"name":"package-b","version":"1.0.0"}',
		'.github/workflows/ship.yml':
			'on: workflow_dispatch\njobs:\n  ship:\n    runs-on: ubuntu-latest\n    steps:\n      - id: publish_existing\n        name: Publish existing package\n        run: ./scripts/publish.sh\n',
	});
	await propose(repository.name, {
		streams: [{
			name: 'main',
			packages: ['pkg:npm/package-a', 'pkg:npm/package-b'],
			required: ['pkg:npm/package-a', 'pkg:npm/package-b'],
			versioning: 'workspace',
			release: {
				file: 'ship.yml',
				job: 'ship',
				commands: '(cd packages/b && npm publish --access public)',
				publicationSteps: { 'pkg:npm/package-a': 'publish_existing' },
			},
		}],
	});
	const changed = await run(
		['adopt', repository.name],
		[
			false,
			true,
			'ship.yml',
			'',
			'publish_existing',
			'',
			'managed',
			'none',
			'via-version-pr',
			'approved-in-beepboop',
			false,
			true,
		],
	);
	expect(changed.exitCode).toBe(0);
	const source = world.github.file(repository, '.github/workflows/ship.yml', initialSetupBranch) ?? '';
	expect(source).toContain('uses: kjanat/beepboop/actions/publish@v1');
	expect(source).not.toContain('cd packages/b');
	expect(source).toContain('"name": "package-b"');
	expect(source).not.toContain('"name": "package-a"');
});

test('automatic triggers default to review and retain an explicit saved handover', async () => {
	const repository = world.github.create('octo/widget', {
		'package.json': '{"name":"widget","version":"1.0.0"}',
		'.github/workflows/ship.yml':
			'on: push\njobs:\n  ship:\n    runs-on: ubuntu-latest\n    steps:\n      - id: publish_existing\n        name: Publish\n        run: npm publish\n',
	});
	const observe = 'ship: use this setup? Answer no to pick the packages and workflows yourself.';
	const initial = defaults({ 'ship: publish packages': 'ship.yml' }, { [observe]: false });
	const blocked = await app.execute(['repositories', 'adopt', repository.name], {
		prompter: initial.prompter,
		isTTY: true,
		color: false,
		env: {},
	});
	expect(blocked.exitCode).toBe(1);
	const trigger = initial.prompts.find(prompt => prompt.message.includes('existingTriggers'));
	expect(trigger?.kind === 'select' && trigger.choices[0].value).toBe('keep-and-report');
	expect(repository.pulls).toHaveLength(0);
	expect(
		(await run(
			['adopt', repository.name],
			[
				false,
				false,
				'ship.yml',
				'replace-with-dispatch',
				'publish_existing',
				'managed',
				'none',
				'via-version-pr',
				'approved-in-beepboop',
				false,
				true,
			],
		))
			.exitCode,
	).toBe(0);
	const saved = defaults();
	const reviewed = await app.execute(['repositories', 'adopt', repository.name], {
		prompter: saved.prompter,
		isTTY: true,
		color: false,
		env: {},
	});
	expect(reviewed.exitCode).toBe(0);
	const handover = saved.prompts.find(prompt => prompt.message.includes('existingTriggers'));
	expect(handover?.kind === 'select' && handover.choices[0].value).toBe('replace-with-dispatch');
});

test('shared preparation does not ask for a second trigger handover', async () => {
	const repository = world.github.create('octo/crates', {
		'Cargo.toml': '[package]\nname = "my-crate"\nversion = "1.0.0"\n',
		'Cargo.lock': '# Lockfile\n',
	});
	expect(
		(await run(
			['adopt', repository.name],
			['new', '', 'same', '', 'none', 'via-version-pr', 'approved-in-beepboop', false, true],
		)).exitCode,
	)
		.toBe(0);
	world.github.merge(repository, 1);
	const source = world.github.file(repository, '.github/workflows/release-my-crate.yml') ?? '';
	world.github.push(
		repository,
		{ '.github/workflows/release-my-crate.yml': source.replace('on:\n', 'on:\n  push:\n') },
		'Add an incompatible automatic trigger',
	);
	const session = defaults();
	const result = await app.execute(['repositories', 'adopt', repository.name], {
		prompter: session.prompter,
		isTTY: true,
		color: false,
		env: {},
	});
	expect(result.exitCode).toBe(1);
	expect(session.prompts.filter(prompt => prompt.message.includes('existingTriggers'))).toHaveLength(1);
	expect(result.stdout.join('')).toContain('shared workflows need separate preparation and publication jobs');
	const headless = await app.execute(['repositories', 'adopt', repository.name], {
		isTTY: true,
		color: false,
		env: {},
	});
	expect([headless.exitCode, headless.stderr.join('')]).toEqual([1, '']);
	expect(headless.stdout.join('')).toContain('shared workflows need separate preparation and publication jobs');
	expect(repository.pulls).toHaveLength(1);
});

test('an inferred stream gets a Beepboop release workflow that starts its existing workflow', async () => {
	const repository = plugin(world.github);
	const session = defaults({}, { 'Open or refresh the setup PR with these exact changes?': true });
	const result = await app.execute(['repositories', 'adopt', repository.name], {
		prompter: session.prompter,
		isTTY: true,
		color: false,
		env: {},
	});
	expect(result.exitCode).toBe(0);
	expect(session.prompts.map(prompt => prompt.message)).toContain(
		'main: use this setup? Answer no to pick the packages and workflows yourself.',
	);
	expect(session.prompts.some(prompt => prompt.message.includes('publish packages'))).toBe(false);
	expect(result.stdout.join('')).toContain(
		'Release stream main:\n- When a release publishes, release-main.yml (new) pushes the tag v<version>.\n- Tags matching v* start release.yml. It publishes the GitHub release, and Beepboop records each run. Its triggers stay as they are.\n',
	);
	expect(repository.pulls).toHaveLength(1);
	expect(repository.pulls[0]?.body).toContain('## Release plan');
	const config = decodeSync(
		mutableStruct({
			streams: mutableStruct({
				main: mutableStruct({
					workflows: mutableRecord(
						Schema.String,
						mutableStruct({ mode: Schema.String, file: Schema.String, needs: mutableArray(Schema.String) }),
					),
					release: mutableStruct({ workflow: looseStruct({ file: Schema.String }) }),
				}),
			}),
		}),
		JSON.parse(world.github.file(repository, '.github/beepboop.json', initialSetupBranch) ?? '{}'),
	);
	expect(Object.values(config.streams.main.workflows)).toEqual([
		expect.objectContaining({ mode: 'observe', file: 'release.yml', needs: ['release'] }),
	]);
	expect(config.streams.main.release.workflow.file).toBe('release-main.yml');
	expect(world.github.file(repository, '.github/workflows/release-main.yml', initialSetupBranch)).toContain(
		'kjanat/beepboop/actions/publish-refs@v1',
	);
	expect(world.github.file(repository, '.github/workflows/release.yml', initialSetupBranch)).toBe(
		world.github.file(repository, '.github/workflows/release.yml'),
	);
});

test('interactive setup asks for each proposed binary, its targets and every advanced field', async () => {
	const repository = world.github.create('octo/tool', {
		'Cargo.toml': '[package]\nname = "tool"\nversion = "1.0.0"\nedition = "2024"\n\n[dependencies]\nnix = "0.30"\n',
		'src/main.rs': 'fn main() {}\n',
	});
	const customize =
		'Customize filenames, versionScope, publishWhen, release streams, advanced fields or Actions revision?';
	const startPrompt = `main: startFrom. ${startFromQuestion}`;
	const session = defaults(
		{
			'main: release workflow filename': 'release-tool.yml',
			'main: version tag prefix (empty uses the default)': 'tool-v',
			[`main: versionLands. ${versionLandsQuestion}`]: 'via-version-pr',
			[`main: versionPrMerge. ${versionPrMergeQuestion}`]: 'merge',
			[startPrompt]: 'action',
		},
		{
			[proposalPrompt]: false,
			[customize]: true,
			'Add another release stream?': false,
			'Open or refresh the setup PR with these exact changes?': true,
		},
	);
	const result = await app.execute(['adopt', repository.name], {
		prompter: session.prompter,
		isTTY: true,
		color: false,
		env: {},
	});
	expect(result.stderr.join('')).toBe('');
	expect(result.exitCode).toBe(0);
	const messages = session.prompts.map(prompt => prompt.message);
	expect(messages).toContain('main: build tool (Cargo, Cargo.toml) for the GitHub release?');
	for (const target of binaryTargets) {
		const prompt = session.prompts.find(prompt => prompt.message === `main: build for ${target}?`);
		if (!supportedTargets('cargo').includes(target)) {
			expect(prompt).toBeUndefined();
			continue;
		}
		expect(prompt?.kind).toBe('confirm');
		expect(prompt?.kind === 'confirm' && prompt.default).toBe(
			defaultBinaryTargets.some(value => value === target) && !target.startsWith('windows-'),
		);
	}
	expect(
		session.prompts.filter(prompt => prompt.message === startPrompt).map(prompt =>
			prompt.kind === 'select' && prompt.choices.map(choice => choice.value)
		),
	).toEqual([['', 'action', 'none'], ['action', '', 'none']]);
	expect(messages).toContain(`main: versionLands. ${versionLandsQuestion}`);
	expect(messages).toContain(`main: publishWhen. ${publishWhenQuestion}`);
	const merging = session.prompts.find(prompt => prompt.message === `main: versionPrMerge. ${versionPrMergeQuestion}`);
	expect(merging?.kind === 'select' && merging.choices.map(choice => [choice.value, choice.label])).toEqual(
		versionPrMerges.map(value => [value, `${value}: ${versionPrMergeSentences[value].replaceAll('`', '')}`]),
	);
	for (const field of ['versionSource', 'versionFiles', 'companionModules', 'publicationNeeds', 'operations']) {
		expect(messages).toContain(`main: ${field} as JSON (empty leaves it out)`);
	}
	expect(messages).toContain('main: release credentials as JSON (empty leaves it out)');
	expect(result.stdout.join('')).toContain('tool leaves out Windows: tool depends on nix, which build only for Unix.');
	const workflow = world.github.file(repository, '.github/workflows/release-tool.yml', initialSetupBranch) ?? '';
	expect(workflow).toContain('build-tool:');
	expect(workflow).toContain('aarch64-apple-darwin');
	expect(workflow).not.toContain('windows');
	const configuration = JSON.parse(
		world.github.file(repository, '.github/beepboop.json', initialSetupBranch) ?? '{}',
	);
	expect(
		decodeSync(
			mutableStruct({
				streams: mutableStruct({
					main: mutableStruct({
						release: mutableStruct({ workflow: mutableStruct({ setup: mutableStruct({ tagPrefix: Schema.String }) }) }),
					}),
				}),
			}),
			configuration,
		).streams.main.release.workflow.setup.tagPrefix,
	).toBe('tool-v');
	expect(configuration).toMatchObject({
		streams: {
			main: {
				startFrom: [{ via: 'action', workflow: 'start-release.yml' }],
				prepare: { versionPrMerge: 'merge' },
				release: {
					workflow: {
						setup: { binaries: { targets: ['linux-amd64', 'linux-arm64', 'darwin-amd64', 'darwin-arm64'] } },
					},
				},
			},
		},
	});
});

const dependentMatrixPublish =
	'name: Publish\non:\n  release:\n    types: [published]\njobs:\n  validate:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo validate\n  publish:\n    needs: [validate]\n    strategy:\n      matrix:\n        package: [a, b]\n    runs-on: ubuntu-latest\n    steps:\n      - run: bun run repo release publish\n';

function vwShaped() {
	return world.github.create('octo/vw', {
		'package.json': '{"name":"vw-pkg","version":"1.0.0"}',
		'.github/workflows/publish.yml': dependentMatrixPublish,
	});
}

function stubborn(file: string, limit = 40) {
	const asked: { message: string; choices: string[] }[] = [];
	const prompter: PromptEngine = {
		async promptOne(config) {
			if (asked.length >= limit) throw new Error('Unbounded prompting');
			if (config.kind === 'select') {
				asked.push({ message: config.message, choices: config.choices.map(choice => choice.value) });
				const offered = config.choices.map(choice => choice.value);
				return { answered: true, value: config.message === 'main: publish packages' ? file : offered[0] };
			}
			if (config.kind === 'confirm') {
				return { answered: true, value: config.message === proposalPrompt ? false : config.default ?? true };
			}
			if (config.kind === 'input') return { answered: true, value: '' };
			return { answered: true, value: [] };
		},
	};
	return { asked, prompter };
}

test('a workflow with no usable job is withdrawn after its first pick, and repeated picks end in bounded prompts', async () => {
	vwShaped();
	const session = stubborn('publish.yml');
	const result = await app.execute(['adopt', 'octo/vw'], {
		prompter: session.prompter,
		isTTY: true,
		color: false,
		env: {},
	});
	expect(result.exitCode).not.toBe(0);
	expect(result.stdout.join('')).toContain('publish.yml has no job Beepboop can add this step to');
	expect(result.stderr.join('')).toContain('Too many invalid prompt answers');
	const asks = session.asked.filter(entry => entry.message === 'main: publish packages');
	const [first, ...later] = asks.map(entry => entry.choices.includes('publish.yml'));
	expect([first, later.length > 0, later.some(Boolean)]).toEqual([true, true, false]);
	expect(session.asked.length).toBeLessThan(15);
});

test('a dependent matrix publish job is explained and steers to a generated release workflow', async () => {
	vwShaped();
	const answers = stubborn('publish.yml');
	let retried = false;
	const prompter: PromptEngine = {
		async promptOne(config) {
			if (config.kind === 'select' && config.message === 'main: publish packages' && answers.asked.length > 0) {
				retried = true;
				answers.asked.push({ message: config.message, choices: config.choices.map(choice => choice.value) });
				return { answered: true, value: 'new' };
			}
			return answers.prompter.promptOne(config);
		},
	};
	const result = await app.execute(['adopt', 'octo/vw'], { prompter, isTTY: true, color: false, env: {} });
	expect(retried).toBe(true);
	const output = result.stdout.join('');
	expect(output).toContain('publish.yml has no job Beepboop can add this step to');
	expect(output).toContain('its release triggers are shared by 2 jobs');
	expect(output).toContain('release-vw-pkg.yml, release job (generated)');
	expect(output).not.toContain('require explicit workflow integration');
});

test('a dispatch-only workflow whose only job is a dependent matrix names why it is not offered', async () => {
	world.github.create('octo/vw', {
		'package.json': '{"name":"vw-pkg","version":"1.0.0"}',
		'.github/workflows/publish.yml': dependentMatrixPublish
			.replace('on:\n  release:\n    types: [published]\n', 'on: workflow_dispatch\n')
			.replace(/  validate:[\s\S]*?  publish:\n/, '  publish:\n')
			.replace('    needs: [validate]\n', ''),
	});
	const session = stubborn('publish.yml');
	const result = await app.execute(['adopt', 'octo/vw'], {
		prompter: session.prompter,
		isTTY: true,
		color: false,
		env: {},
	});
	expect(result.stdout.join('')).toContain('publish is matrix');
});

for (const name of ['constructor', 'toString', '__proto__']) {
	test(`a patchable job named ${name} is offered`, async () => {
		world.github.create('octo/vw', {
			'package.json': '{"name":"vw-pkg","version":"1.0.0"}',
			'.github/workflows/publish.yml':
				`name: Publish\non: workflow_dispatch\njobs:\n  "${name}":\n    runs-on: ubuntu-latest\n    steps:\n      - run: bun run repo release publish\n`,
		});
		const session = stubborn('publish.yml');
		const result = await app.execute(['adopt', 'octo/vw'], {
			prompter: session.prompter,
			isTTY: true,
			color: false,
			env: {},
		});
		expect(result.stderr.join('')).toBe('');
		expect(result.stdout.join('')).toContain(`publish.yml, ${name} job`);
		expect(result.stdout.join('')).not.toContain('not offered');
	});
}

test('job obstacles are recorded as own properties, including for inherited names', () => {
	const jobs: Record<string, unknown> = { constructor: { steps: [] }, toString: { needs: ['constructor'], steps: [] } };
	Object.defineProperty(jobs, '__proto__', { value: { strategy: { matrix: {} } }, enumerable: true });
	const obstacles = jobObstacles(jobs);
	expect(Object.keys(obstacles).sort()).toEqual(['__proto__', 'toString']);
	expect(Object.hasOwn(obstacles, 'constructor')).toBe(false);
	expect(Object.getOwnPropertyDescriptor(obstacles, '__proto__')?.value).toEqual(['matrix']);
	expect(Object.getOwnPropertyDescriptor(obstacles, 'toString')?.value).toEqual(['needs constructor']);
});

test('a choices file that the setup schema rejects names the file and the field', async () => {
	const repository = widget(world.github, { configured: false });
	const file = join(directory, 'choices.json');
	await Bun.write(
		file,
		JSON.stringify({
			streams: [{
				name: 'main',
				packages: ['pkg:npm/widget'],
				required: ['pkg:npm/widget'],
				versioning: 'lockstep',
			}],
		}),
	);
	const result = await run(['adopt', repository.name, '--choices', file, '--json']);
	expect(result.exitCode).not.toBe(0);
	expect([...result.stdout, ...result.stderr].join('')).toContain(`--choices ${file}: streams.0.versioning`);
});

test('a choices file with the earlier names previews like the readable names and warns about each name', async () => {
	const repository = widget(world.github, { configured: false });
	const release = { file: 'release.yml', job: 'release', commands: 'npm publish', publicationSteps: {} };
	const readable = join(directory, 'readable.json'), legacy = join(directory, 'legacy.json');
	await Bun.write(
		readable,
		JSON.stringify({
			streams: [{
				name: 'main',
				packages: ['pkg:npm/widget'],
				mustPublish: ['pkg:npm/widget'],
				versionScope: 'one-for-stream',
				publishWhen: 'version-pr-merged',
				versionLands: 'via-version-pr',
				release: { ...release, existingTriggers: 'keep-and-report' },
			}],
		}),
	);
	await Bun.write(
		legacy,
		JSON.stringify({
			streams: [{
				name: 'main',
				packages: ['pkg:npm/widget'],
				required: ['pkg:npm/widget'],
				versioning: 'workspace',
				approval: 'merge',
				bump: 'pr',
				release: { ...release, triggers: 'review' },
			}],
		}),
	);
	const preview = async (file: string) => {
		const result = await run(['adopt', repository.name, '--choices', file, '--json']);
		expect(result.exitCode).toBe(0);
		return result;
	};
	const choicesOf = (output: readonly string[]) =>
		decodeSync(looseStruct({ choices: Schema.Unknown }), JSON.parse(output.join(''))).choices;
	const fromReadable = await preview(readable), fromLegacy = await preview(legacy);
	expect(choicesOf(fromLegacy.stdout)).toEqual(choicesOf(fromReadable.stdout));
	expect(choicesOf(fromReadable.stdout)).toMatchObject({
		streams: [{
			versionScope: 'one-for-stream',
			mustPublish: ['pkg:npm/widget'],
			publishWhen: 'version-pr-merged',
			versionLands: 'via-version-pr',
			release: { existingTriggers: 'keep-and-report' },
		}],
	});
	expect(JSON.stringify(choicesOf(fromReadable.stdout))).not.toMatch(
		/"(?:versioning|required|approval|bump|triggers)"/,
	);
	expect(fromReadable.stderr.join('')).not.toContain('deprecated');
	expect(fromLegacy.stderr.join('')).toContain(
		`--choices ${legacy}: streams[0].versioning is deprecated. Use streams[0].versionScope.`,
	);
	expect(fromLegacy.stderr.join('')).toContain(
		`--choices ${legacy}: streams[0].release.triggers is deprecated. Use streams[0].release.existingTriggers.`,
	);
});
