import { expect, test } from 'bun:test';
import type { Repository } from '@root/test/support/github.ts';
import { bearer } from '@root/test/support/http.ts';
import {
	applyChoices,
	editPull,
	previewSetup,
	saveSetupDocument,
	storedSetupDocument,
	withDefaultPreset,
} from '@root/test/support/setup.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Schema, Struct } from 'effect';
import { parse } from 'yaml';
import { binaries, defaultBinaryTargets } from '@/domain/binary-platforms.ts';
import { earlierInitialSetupBranch, initialSetupBranch, updateBranch } from '@/domain/setup-branches.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import type { VersionPrMerge } from '@/domain/setup-terms.ts';
import { alwaysStarted, startFromEffect, startFromQuestion, versionPrMergeSentences } from '@/domain/setup-terms.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { workflowSetup } from '@/domain/workflow-setup.ts';
import type { Contract, Decoded, Encoded, ValidationContext } from '@/kernel/schema/structs.ts';
import {
	decodeSync,
	looseStruct,
	mapped,
	mutableArray,
	mutableRecord,
	mutableStruct,
	refined,
	safeDecode,
	schemaIssues,
	strictStruct,
	withValidation,
} from '@/kernel/schema/structs.ts';
import { optionId } from '@/setup/options.ts';

let world: World;
eachWorld(created => {
	world = created;
});

function toolRepository(): Repository {
	return world.github.create('octo/tool', {
		'Cargo.toml': '[package]\nname = "tool"\nversion = "1.0.0"\nedition = "2024"\n',
		'src/main.rs': 'fn main() {}\n',
	});
}
function toolChoices(targets: Encoded<typeof binaries>['targets'] = ['linux-amd64', 'darwin-arm64']): SetupChoices {
	return {
		streams: [{
			name: defaultStreamName,
			packages: [],
			mustPublish: [],
			versionScope: 'one-for-stream',
			versionSource: { kind: 'tags', prefix: 'v' },
			release: {
				file: 'release.yml',
				job: 'publish',
				existingTriggers: 'keep-and-report',
				commands: '',
				publicationSteps: {},
				binaries: decodeSync(binaries, {
					builds: [{ toolchain: 'cargo', name: 'tool', manifest: 'Cargo.toml' }],
					targets,
				}),
			},
		}],
		actionsRevision: 'v1',
	};
}
const stored = mutableStruct({
	actionsRevision: Schema.optional(Schema.String),
	streams: mutableStruct({
		main: mutableStruct({ release: mutableStruct({ workflow: looseStruct({ setup: workflowSetup }) }) }),
	}),
});
function configuration(repository: Repository, ref?: string) {
	return decodeSync(stored, JSON.parse(world.github.file(repository, '.github/beepboop.json', ref) ?? '{}'));
}

test('the setup PR writes each workflow setup input into its binding in beepboop.json', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, toolChoices());
	const proposed = configuration(repository, initialSetupBranch);
	expect(proposed.actionsRevision).toBe('v1');
	expect(proposed.streams.main.release.workflow.setup).toEqual(decodeSync(workflowSetup, {
		job: 'publish',
		binaries: {
			builds: [{ toolchain: 'cargo', name: 'tool', manifest: 'Cargo.toml' }],
			targets: toolChoices().streams[0]?.release?.binaries?.targets,
		},
	}));
});

test('a setup PR on the earlier automation/onboarding branch keeps receiving the setup', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, toolChoices());
	const [pull] = repository.pulls;
	const head = repository.refs.get(`heads/${initialSetupBranch}`);
	if (!pull || !head) throw new Error('setup PR expected');
	repository.refs.set(`heads/${earlierInitialSetupBranch}`, head);
	repository.refs.delete(`heads/${initialSetupBranch}`);
	pull.head.ref = earlierInitialSetupBranch;
	await applyChoices(api, repository.name, toolChoices(['linux-amd64']));
	expect(repository.pulls.map(entry => entry.head.ref)).toEqual([earlierInitialSetupBranch]);
	expect(repository.refs.has(`heads/${initialSetupBranch}`)).toBe(false);
	const workflow = world.github.file(repository, '.github/workflows/release.yml', earlierInitialSetupBranch) ?? '';
	expect(workflow).toContain('x86_64-unknown-linux');
	expect(workflow).not.toContain('aarch64-apple-darwin');
});

test('setup reads its choices back from the default branch and proposes no change', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, toolChoices());
	world.github.merge(repository, 1);
	const plan = await previewSetup(api, repository.name);
	expect(plan.blockers).toEqual([]);
	expect(plan.edits).toEqual([]);
	expect(plan.choices.actionsRevision).toBe('v1');
	expect(plan.choices.streams[0]?.release?.binaries).toEqual(toolChoices().streams[0]?.release?.binaries);
});

test('an edit of the setup input on the default branch regenerates the workflow', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, toolChoices());
	world.github.merge(repository, 1);
	const source = world.github.file(repository, '.github/beepboop.json') ?? '';
	world.github.push(
		repository,
		{ '.github/beepboop.json': source.replace('"darwin-arm64"', '"windows-amd64"') },
		'Build for Windows instead of macOS',
	);
	const plan = await previewSetup(api, repository.name);
	expect(plan.blockers).toEqual([]);
	expect(plan.edits.map(edit => edit.path)).toEqual(['.github/workflows/release.yml']);
	expect(plan.edits[0]?.after).toContain('x86_64-pc-windows-msvc');
	expect(plan.edits[0]?.after).not.toContain('aarch64-apple-darwin');
});

test('a release workflow from the previous generator gets auditable builds and a described SBOM', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, toolChoices());
	world.github.merge(repository, 1);
	const current = world.github.file(repository, '.github/workflows/release.yml') ?? '';
	const workflow = mutableStruct({
		jobs: mutableRecord(
			Schema.String,
			looseStruct({
				steps: mutableArray(
					looseStruct({ uses: Schema.optional(Schema.String), env: Schema.optional(Schema.Unknown) }),
				),
			}),
		),
	});
	const generated = decodeSync(workflow, parse(current));
	const install = generated.jobs['build-tool']?.steps.find(step => step.uses?.startsWith('taiki-e/install-action@'));
	expect(install).toBeDefined();
	const previous = current
		.replace(/ {6}- uses: taiki-e\/install-action@.*\n {8}with:\n(?: {10}.*\n)+/, '')
		.replace('cargo auditable build', 'cargo build')
		.replace(/ {8}env:\n {10}SYFT_SOURCE_NAME:.*\n(?: {10}SYFT_.*\n)+/, '');
	expect(previous).not.toContain('install-action');
	expect(previous).not.toContain('SYFT_');
	world.github.push(repository, { '.github/workflows/release.yml': previous }, 'Release with the previous generator');
	const plan = await previewSetup(api, repository.name);
	expect(plan.blockers).toEqual([]);
	expect(plan.edits.map(edit => edit.path)).toEqual(['.github/workflows/release.yml']);
	expect(plan.edits[0]?.after).toBe(current);
	await applyChoices(api, repository.name, plan.choices);
	const updated = world.github.file(repository, '.github/workflows/release.yml', updateBranch) ?? '';
	expect(updated).toBe(current);
	const parsed = decodeSync(workflow, parse(updated));
	expect(parsed.jobs['build-tool']?.steps).toContainEqual(install);
	expect(parsed.jobs.publish?.steps.find(step => step.uses?.startsWith('anchore/sbom-action@'))?.env).toMatchObject({
		SYFT_FILE_METADATA_SELECTION: 'all',
		SYFT_SELECT_CATALOGERS: '-pe-package',
	});
});

test('a repository whose stored choices are not in beepboop.json gets one setup update PR that moves them', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, toolChoices());
	world.github.merge(repository, 1);
	const current = decodeSync(
		looseStruct({
			actionsRevision: Schema.optional(Schema.String),
			streams: mutableStruct({
				main: looseStruct({
					release: looseStruct({ workflow: looseStruct({ setup: Schema.optional(Schema.Unknown) }) }),
				}),
			}),
		}),
		JSON.parse(world.github.file(repository, '.github/beepboop.json') ?? '{}'),
	);
	delete current.actionsRevision;
	delete current.streams.main.release.workflow.setup;
	world.github.push(
		repository,
		{ '.github/beepboop.json': `${JSON.stringify(current, null, '\t')}\n` },
		'Configuration from before repository-held setup',
	);
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await world.wait(16_000);
	const update = repository.pulls.filter(pull => pull.state === 'open');
	expect(update.map(pull => [pull.head.ref, pull.title])).toEqual([
		[updateBranch, 'chore: update release setup'],
	]);
	const migrated = configuration(repository, updateBranch);
	expect(migrated.actionsRevision).toBe('v1');
	expect(migrated.streams.main.release.workflow.setup.binaries).toEqual(toolChoices().streams[0]?.release?.binaries);
	expect(world.github.file(repository, '.github/workflows/release.yml', updateBranch)).toBe(
		world.github.file(repository, '.github/workflows/release.yml'),
	);

	const [pull] = update;
	if (!pull) throw new Error('Missing update PR');
	pull.state = 'closed';
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await world.wait(16_000);
	expect(repository.pulls.filter(entry => entry.state === 'open')).toEqual([]);
});

function engineRepository(): Repository {
	return world.github.create('octo/engine', {
		'Cargo.toml':
			'[workspace]\nmembers = ["crates/*"]\n\n[workspace.dependencies]\nengine = { path = "crates/engine", version = "1.0.0" }\nuzers = "0.12"\nrustix = { version = "1", features = ["fs", "process"] }\n',
		'crates/engine/Cargo.toml':
			'[package]\nname = "engine"\nversion = "1.0.0"\nedition = "2024"\n\n[dependencies]\nuzers.workspace = true\nrustix.workspace = true\n',
		'crates/engine/src/lib.rs': '',
		'crates/cli/Cargo.toml':
			'[package]\nname = "engine-cli"\nversion = "1.0.0"\nedition = "2024"\n\n[[bin]]\nname = "engine"\npath = "src/main.rs"\n\n[dependencies]\nengine.workspace = true\n',
		'crates/cli/src/main.rs': 'fn main() {}\n',
	});
}
const engineChoices: SetupChoices = {
	streams: [{
		name: defaultStreamName,
		packages: ['pkg:cargo/engine', 'pkg:cargo/engine-cli'],
		mustPublish: ['pkg:cargo/engine', 'pkg:cargo/engine-cli'],
		versionScope: 'one-for-stream',
		release: {
			file: 'release.yml',
			job: 'publish',
			existingTriggers: 'keep-and-report',
			commands: 'beepboop publish',
			publicationSteps: {},
		},
	}],
};
const unixTargets = defaultBinaryTargets.filter(target => !target.startsWith('windows-'));

test('the migration PR proposes each Cargo binary with the targets its dependencies build for', async () => {
	const repository = engineRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, engineChoices);
	world.github.merge(repository, 1);
	const source = JSON.parse(world.github.file(repository, '.github/beepboop.json') ?? '{}');
	const legacy = JSON.stringify(source, (key, value) => key === 'setup' ? undefined : value, '\t');
	world.github.push(repository, { '.github/beepboop.json': `${legacy}\n` }, 'Configuration from before setup input');
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await world.wait(16_000);
	const [pull] = repository.pulls.filter(entry => entry.state === 'open');
	if (!pull) throw new Error('Missing migration PR');
	expect(pull.body).toContain(
		'  - Release binaries\n    - [x] <!-- beepboop:choice:binary:main:engine --> `engine` (Cargo, `crates/cli/Cargo.toml`)\n  - Binary targets\n',
	);
	for (const target of unixTargets) {
		expect(pull.body).toContain(
			`- [x] <!-- beepboop:choice:${optionId({ kind: 'target', stream: defaultStreamName, target })} -->`,
		);
	}
	expect(pull.body).toContain('- [ ] <!-- beepboop:choice:target:main:windows%2Damd64 --> windows-amd64');
	expect(pull.body).toContain(
		'engine leaves out Windows: engine-cli depends on uzers and rustix (fs, process), which build only for Unix.',
	);
	expect(pull.body).toContain('- [ ] <!-- beepboop:release-after-merge --> Release after merge');
	expect(configuration(repository, updateBranch).streams.main.release.workflow.setup.binaries).toEqual({
		builds: [{
			toolchain: 'cargo',
			name: 'engine',
			manifest: 'crates/cli/Cargo.toml',
			asset: '{name}-{rust.target}{ext}',
		}],
		targets: unixTargets,
	});
	const workflow = world.github.file(repository, '.github/workflows/release.yml', updateBranch) ?? '';
	expect(workflow).toContain('build-engine:');
	expect(workflow).not.toContain('windows');

	await editPull(
		world,
		repository,
		pull,
		pull.body.replace(
			'- [x] <!-- beepboop:choice:binary:main:engine -->',
			'- [ ] <!-- beepboop:choice:binary:main:engine -->',
		),
	);
	await world.wait(16_000);
	expect(pull.body).toContain('- [ ] <!-- beepboop:choice:binary:main:engine -->');
	expect(configuration(repository, updateBranch).streams.main.release.workflow.setup.binaries)
		.toBeUndefined();
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await world.wait(16_000);
	expect(pull.body).toContain('- [ ] <!-- beepboop:choice:binary:main:engine -->');
});

const sharedJobs = mutableStruct({
	jobs: mutableRecord(
		Schema.String,
		looseStruct({
			if: Schema.optional(Schema.String),
			needs: Schema.optional(mutableArray(Schema.String)),
			steps: mutableArray(looseStruct({ id: Schema.optional(Schema.String), uses: Schema.optional(Schema.String) })),
		}),
	),
});
function sharedChoices(withBinaries: boolean): SetupChoices {
	const [stream] = engineChoices.streams;
	if (!stream?.release) throw new Error('Missing engine stream');
	return {
		streams: [{
			...stream,
			prepare: {
				file: 'release.yml',
				job: 'prepare',
				existingTriggers: 'keep-and-report',
				commands: 'cargo test',
				publicationSteps: {},
			},
			release: {
				...stream.release,
				tagPrefix: 'v',
				...(withBinaries
					? {
						binaries: decodeSync(binaries, {
							builds: [{ toolchain: 'cargo', name: 'engine', manifest: 'crates/cli/Cargo.toml' }],
							targets: unixTargets,
						}),
					}
					: {}),
			},
		}],
	};
}

test('a shared release workflow gates its binary jobs, uploads before the tag and drops them when unticked', async () => {
	const repository = engineRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, sharedChoices(true));
	world.github.merge(repository, 1);
	const source = world.github.file(repository, '.github/workflows/release.yml') ?? '';
	const { jobs } = decodeSync(sharedJobs, parse(source));
	const publish = "${{ inputs.beepboop_operation == 'release' }}";
	expect([jobs.begin?.if, jobs['build-engine']?.if, jobs.publish?.if]).toEqual([publish, publish, publish]);
	expect(jobs.prepare?.if).toBe("${{ inputs.beepboop_operation == 'prepare' }}");
	const order = (jobs.publish?.steps ?? []).map(step => step.id ?? step.uses ?? '');
	const index = (name: string) => order.findIndex(entry => entry.includes(name));
	expect(index('beepboop_publish')).toBeLessThan(index('beepboop_binaries'));
	expect(index('beepboop_binaries')).toBeLessThan(index('beepboop_token'));
	expect(index('beepboop_token')).toBeLessThan(index('publish-release'));
	expect(source).toContain("fromJSON(steps.beepboop_token.outputs.git-identity || '{}')");
	expect(source).not.toContain('outputs.gitId');
	expect((await previewSetup(api, repository.name)).edits).toEqual([]);

	const unticked = await previewSetup(api, repository.name, sharedChoices(false));
	expect(unticked.blockers).toEqual([]);
	const regenerated = unticked.edits.find(edit => edit.path === '.github/workflows/release.yml')?.after ?? '';
	const remaining = decodeSync(sharedJobs, parse(regenerated)).jobs;
	expect(Object.keys(remaining).sort()).toEqual(['prepare', 'publish']);
	expect(remaining.publish?.needs).toBeUndefined();
	expect(remaining.publish?.steps.some(step => step.id === 'beepboop_binaries')).toBe(false);
});

test('binaries added to an existing shared ledger workflow upload after the crates and before the tag', async () => {
	const repository = engineRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, sharedChoices(false));
	world.github.merge(repository, 1);
	const plan = await previewSetup(api, repository.name, sharedChoices(true));
	expect(plan.blockers).toEqual([]);
	const after = plan.edits.find(edit => edit.path === '.github/workflows/release.yml')?.after ?? '';
	const { jobs } = decodeSync(sharedJobs, parse(after));
	const publish = "${{ inputs.beepboop_operation == 'release' }}";
	expect([jobs.begin?.if, jobs['build-engine']?.if]).toEqual([publish, publish]);
	expect(jobs.publish?.needs).toEqual(['build-engine']);
	const order = (jobs.publish?.steps ?? []).map(step => step.id ?? step.uses ?? '');
	const index = (name: string) => order.findIndex(entry => entry.includes(name));
	expect(index('download-artifact')).toBeGreaterThan(index('beepboop_publish'));
	expect(index('beepboop_binaries')).toBeLessThan(index('beepboop_token'));
	expect(index('beepboop_token')).toBeLessThan(index('publish-release'));
});

const releaseMode = mutableStruct({
	streams: mutableStruct({
		main: looseStruct({
			prepare: Schema.optional(looseStruct({ versionLands: Schema.optional(Schema.String) })),
			release: looseStruct({ publishWhen: Schema.optional(Schema.String) }),
			startFrom: Schema.optional(mutableArray(looseStruct({ via: Schema.String }))),
		}),
	}),
});
function modeOf(repository: Repository, ref?: string) {
	const { main } =
		decodeSync(releaseMode, withDefaultPreset(world.github.file(repository, '.github/beepboop.json', ref) ?? '{}'))
			.streams;
	for (const legacy of ['start', 'versioning', 'required']) expect(main).not.toHaveProperty(legacy);
	expect(main.release).not.toHaveProperty('approval');
	expect(main.prepare ?? {}).not.toHaveProperty('bump');
	return { publishWhen: main.release.publishWhen, versionLands: main.prepare?.versionLands, startFrom: main.startFrom };
}
function crateChoices(mode: Partial<SetupChoices['streams'][number]> = {}): SetupChoices {
	return {
		streams: [{
			name: defaultStreamName,
			packages: ['pkg:cargo/tool'],
			mustPublish: ['pkg:cargo/tool'],
			versionScope: 'one-for-stream',
			release: {
				file: 'release.yml',
				job: 'publish',
				existingTriggers: 'keep-and-report',
				commands: "cargo publish --package 'tool' --locked",
				publicationSteps: {},
			},
			...mode,
		}],
	};
}
const tick = (body: string, id: string) =>
	body.replace(`- [ ] <!-- beepboop:choice:${id} -->`, `- [x] <!-- beepboop:choice:${id} -->`);
const choiceId = (...parts: string[]) => parts.map(part => encodeURIComponent(part).replaceAll('-', '%2D')).join(':');

test('a fresh setup ticks no approval, start or bump and writes none of them', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	const plan = await applyChoices(api, repository.name, crateChoices());
	expect(plan.blockers).toEqual([]);
	expect(plan.choices.streams[0]).not.toHaveProperty('publishWhen');
	expect(plan.choices.streams[0]).not.toHaveProperty('startFrom');
	expect(plan.choices.streams[0]).not.toHaveProperty('versionLands');
	expect(modeOf(repository, initialSetupBranch)).toEqual({
		publishWhen: undefined,
		versionLands: undefined,
		startFrom: undefined,
	});
	expect(world.github.file(repository, '.github/workflows/start-release.yml', initialSetupBranch)).toBeUndefined();
	const body = repository.pulls[0]?.body ?? '';
	expect(body).toContain(`  - \`startFrom\`: ${startFromQuestion}. ${startFromEffect} ${alwaysStarted}\n`);
	for (
		const id of [
			choiceId('startFrom', 'main', 'action'),
			choiceId('versionLands', 'main', 'via-direct-commit'),
			choiceId('versionLands', 'main', 'via-version-pr'),
		]
	) {
		expect(body).toContain(`- [ ] <!-- beepboop:choice:${id} -->`);
	}
	for (const value of ['approved-in-beepboop', 'version-pr-merged', 'version-commit-pushed']) {
		expect(body).toContain(`- [ ] <!-- beepboop:choice:${choiceId('publishWhen', 'main', value)} -->`);
	}
	expect(body).toContain(
		'- main: tick `publishWhen`. Until you do, it is `approved-in-beepboop`: You publish it: the Publish button in Beepboop or `beepboop executions publish`. Approving or merging the version PR on GitHub does not publish.',
	);
	expect(body).toContain(
		'- main: tick `versionLands`. Until you do, it is `via-version-pr`: Beepboop opens a version PR, and merging it puts the new version on the default branch.',
	);
	expect(body).not.toContain('Set up registry access');
	expect(body).not.toContain('keeps this proposal current');
	expect(body).not.toContain('The earlier setup proposal differs');
});

test('each choice ticked in the setup PR body is written as ticked, and push stays push after the merge', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, crateChoices());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const [pull] = repository.pulls;
	if (!pull) throw new Error('Missing setup PR');
	await editPull(
		world,
		repository,
		pull,
		[
			choiceId('publishWhen', 'main', 'version-commit-pushed'),
			choiceId('startFrom', 'main', 'action'),
			choiceId('versionLands', 'main', 'via-direct-commit'),
		].reduce(tick, pull.body),
	);
	await world.wait(16_000);
	expect(modeOf(repository, initialSetupBranch)).toEqual({
		publishWhen: 'version-commit-pushed',
		versionLands: 'via-direct-commit',
		startFrom: [{ via: 'action', workflow: 'start-release.yml' }],
	});
	expect(pull.body).toContain(
		`- [x] <!-- beepboop:choice:${choiceId('publishWhen', 'main', 'version-commit-pushed')} -->`,
	);
	expect(pull.body).toContain(
		`- [ ] <!-- beepboop:choice:${choiceId('publishWhen', 'main', 'approved-in-beepboop')} -->`,
	);
	expect(pull.body).not.toContain('Until you do');
	const dispatch = decodeSync(
		mutableStruct({
			on: mutableStruct({
				workflow_dispatch: mutableStruct({
					inputs: mutableRecord(Schema.String, mutableRecord(Schema.String, Schema.Unknown)),
				}),
			}),
			jobs: mutableStruct({
				start: mutableStruct({
					permissions: mutableRecord(Schema.String, Schema.String),
					steps: mutableArray(
						mutableStruct({ uses: Schema.String, with: mutableRecord(Schema.String, Schema.String) }),
					),
				}),
			}),
		}),
		parse(world.github.file(repository, '.github/workflows/start-release.yml', initialSetupBranch) ?? ''),
	);
	expect(dispatch.on.workflow_dispatch.inputs).toEqual({
		stream: { description: 'Release stream', type: 'choice', options: ['main'], default: 'main' },
		bump: { description: 'Version bump', type: 'choice', options: ['patch', 'minor', 'major'], default: 'patch' },
		version: { description: 'Semantic version; replaces the bump when set', type: 'string' },
	});
	expect(dispatch.jobs.start.permissions).toEqual({ 'id-token': 'write' });
	expect(dispatch.jobs.start.steps).toEqual([{
		uses: 'kjanat/beepboop/actions/start@v1',
		with: { stream: '${{ inputs.stream }}', version: '${{ inputs.version || inputs.bump }}' },
	}]);
	world.github.merge(repository, pull.number);
	const plan = await previewSetup(api, repository.name);
	expect(plan.edits).toEqual([]);
	expect(plan.choices.streams[0]).toMatchObject({
		publishWhen: 'version-commit-pushed',
		versionLands: 'via-direct-commit',
		startFrom: ['action'],
	});
});

test('the setup PR ticks versionPrMerge manual by default and writes the method ticked in its body', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, crateChoices());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const [pull] = repository.pulls;
	if (!pull) throw new Error('Missing setup PR');
	const box = (value: VersionPrMerge, ticked: boolean) =>
		`- [${ticked ? 'x' : ' '}] <!-- beepboop:choice:versionPrMerge:main:${value} --> \`${value}\`: ${
			versionPrMergeSentences[value]
		}`;
	const prepared = (ref: string) =>
		decodeSync(
			mutableStruct({ streams: mutableStruct({ main: looseStruct({ prepare: Schema.optional(looseStruct({})) }) }) }),
			JSON.parse(world.github.file(repository, '.github/beepboop.json', ref) ?? '{}'),
		).streams.main.prepare;
	expect(pull.body).toContain('  - `versionPrMerge`: Who merges the version PR. Tick one.');
	expect(pull.body).toContain(box('manual', true));
	for (const value of ['squash', 'merge', 'rebase'] as const) expect(pull.body).toContain(box(value, false));
	expect(prepared(initialSetupBranch) ?? {}).not.toHaveProperty('versionPrMerge');
	await editPull(world, repository, pull, tick(pull.body, 'versionPrMerge:main:squash'));
	await world.wait(16_000);
	expect(prepared(initialSetupBranch)).toEqual({ versionPrMerge: 'squash' });
	expect(pull.body).toContain(box('squash', true));
	expect(pull.body).toContain(box('manual', false));
	world.github.merge(repository, pull.number);
	const plan = await previewSetup(api, repository.name);
	expect(plan.edits).toEqual([]);
	expect(plan.choices.streams[0]).toMatchObject({ versionPrMerge: 'squash' });
});

test('an open setup PR body with the earlier choice markers still reads its ticks', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, crateChoices());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const [pull] = repository.pulls;
	if (!pull) throw new Error('Missing setup PR');
	const earlierMarkers: [string, string][] = [
		[choiceId('publishWhen', 'main', 'approved-in-beepboop'), 'approval:main:required'],
		[choiceId('publishWhen', 'main', 'version-pr-merged'), 'approval:main:merge'],
		[choiceId('publishWhen', 'main', 'version-commit-pushed'), 'approval:main:push'],
		[choiceId('startFrom', 'main', 'action'), 'start:main:action'],
		[choiceId('versionLands', 'main', 'via-version-pr'), 'bump:main:pr'],
		[choiceId('versionLands', 'main', 'via-direct-commit'), 'bump:main:commit'],
	];
	const earlier = earlierMarkers.reduce((body, [current, legacy]) => body.replace(current, legacy), pull.body);
	expect(earlier).not.toContain('choice:publishWhen:');
	await editPull(
		world,
		repository,
		pull,
		['approval:main:push', 'start:main:action', 'bump:main:commit'].reduce(tick, earlier),
	);
	await world.wait(16_000);
	expect(modeOf(repository, initialSetupBranch)).toEqual({
		publishWhen: 'version-commit-pushed',
		versionLands: 'via-direct-commit',
		startFrom: [{ via: 'action', workflow: 'start-release.yml' }],
	});
	expect(pull.body).toContain(
		`- [x] <!-- beepboop:choice:${choiceId('publishWhen', 'main', 'version-commit-pushed')} -->`,
	);
	expect(pull.body).not.toContain('choice:approval:');
});

test('unticking the start workflow writes an empty startFrom, and setup reads it back without asking again', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(
		api,
		repository.name,
		crateChoices({ publishWhen: 'approved-in-beepboop', versionLands: 'via-version-pr', startFrom: [] }),
	);
	expect(modeOf(repository, initialSetupBranch)).toEqual({
		publishWhen: 'approved-in-beepboop',
		versionLands: 'via-version-pr',
		startFrom: [],
	});
	world.github.merge(repository, 1);
	const plan = await previewSetup(api, repository.name);
	expect(plan.edits).toEqual([]);
	expect(plan.notes.filter(note => note.includes('Until you do'))).toEqual([]);
	expect(plan.choices.streams[0]).toMatchObject({
		publishWhen: 'approved-in-beepboop',
		versionLands: 'via-version-pr',
		startFrom: [],
	});
});

test('a maintenance rebuild keeps the approval, starts and bump the default branch configures', async () => {
	const repository = toolRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(
		api,
		repository.name,
		crateChoices({ publishWhen: 'version-commit-pushed', versionLands: 'via-version-pr', startFrom: ['action'] }),
	);
	world.github.merge(repository, 1);
	const source = JSON.parse(world.github.file(repository, '.github/beepboop.json') ?? '{}');
	const legacy = JSON.stringify(source, (key, value) => key === 'setup' ? undefined : value, '\t')
		.replace('"publishWhen": "version-commit-pushed"', '"approval": "required"');
	world.github.push(repository, { '.github/beepboop.json': `${legacy}\n` }, 'Require approval');
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await world.wait(16_000);
	const kept = {
		publishWhen: 'approved-in-beepboop',
		versionLands: 'via-version-pr',
		startFrom: [{ via: 'action', workflow: 'start-release.yml' }],
	};
	expect(modeOf(repository, updateBranch)).toEqual(kept);
	world.github.push(repository, { 'README.md': '# tool\n' }, 'Document the tool');
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await world.wait(16_000);
	expect(modeOf(repository, updateBranch)).toEqual(kept);
	expect(repository.pulls.find(pull => pull.state === 'open')?.body).toContain(
		`- [x] <!-- beepboop:choice:${choiceId('publishWhen', 'main', 'approved-in-beepboop')} -->`,
	);
});

test('a rebuild keeps the needs and the GitHub release publication of an observed workflow', async () => {
	const repository = world.github.create('octo/tool', {
		'Cargo.toml': '[package]\nname = "tool"\nversion = "1.0.0"\nedition = "2024"\n',
		'src/main.rs': 'fn main() {}\n',
		'.github/workflows/github-release.yml':
			'name: GitHub release\non: { push: { tags: [\'v*\'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - run: gh release create "$GITHUB_REF_NAME"\n',
	});
	const api = bearer(world, await world.cliSession());
	const observed = {
		name: 'observe-release',
		file: 'github-release.yml',
		ref: 'refs/tags/v*',
		publications: ['pkg:github/octo/tool'],
		needs: ['release'],
	};
	const choices = crateChoices({ observe: [observed] });
	const plan = await applyChoices(api, repository.name, choices);
	const workflows = mutableStruct({
		streams: mutableStruct({ main: mutableStruct({ workflows: mutableRecord(Schema.String, looseStruct({})) }) }),
	});
	const binding = (ref?: string) =>
		decodeSync(workflows, JSON.parse(world.github.file(repository, '.github/beepboop.json', ref) ?? '{}')).streams.main
			.workflows['observe-release'];
	expect(binding(initialSetupBranch)).toMatchObject({
		publications: ['pkg:github/octo/tool'],
		needs: ['release'],
	});
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const [pull] = repository.pulls;
	if (!pull) throw new Error('Missing setup PR');
	await editPull(world, repository, pull, tick(pull.body, choiceId('publishWhen', 'main', 'approved-in-beepboop')));
	await world.wait(16_000);
	expect(modeOf(repository, initialSetupBranch).publishWhen).toBe('approved-in-beepboop');
	expect(binding(initialSetupBranch)).toMatchObject({
		publications: ['pkg:github/octo/tool'],
		needs: ['release'],
	});
	world.github.merge(repository, pull.number);
	const reread = await previewSetup(api, repository.name);
	expect(reread.edits).toEqual([]);
	expect(reread.choices.streams[0]?.observe).toEqual([observed]);
	expect(plan.choices.streams[0]?.observe).toEqual([observed]);
});

test('a setup update whose saved choices lost observed needs and publications gets them back', async () => {
	const repository = world.github.create('octo/tool', {
		'Cargo.toml': '[package]\nname = "tool"\nversion = "1.0.0"\nedition = "2024"\n',
		'src/main.rs': 'fn main() {}\n',
		'.github/workflows/github-release.yml':
			'name: GitHub release\non: { push: { tags: [\'v*\'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - run: gh release create "$GITHUB_REF_NAME"\n',
	});
	const api = bearer(world, await world.cliSession());
	await applyChoices(
		api,
		repository.name,
		crateChoices({
			observe: [{
				name: 'observe-release',
				file: 'github-release.yml',
				ref: 'refs/tags/v*',
				publications: ['pkg:github/octo/tool'],
				needs: ['release'],
			}],
		}),
	);
	world.github.merge(repository, 1);
	const source = JSON.parse(world.github.file(repository, '.github/beepboop.json') ?? '{}');
	const legacy = JSON.stringify(source, (key, value) => key === 'setup' ? undefined : value, '\t');
	world.github.push(repository, { '.github/beepboop.json': `${legacy}\n` }, 'Drop setup inputs');
	const discover = async () =>
		expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await discover();
	await world.wait(16_000);
	const pull = repository.pulls.find(entry => entry.state === 'open');
	if (!pull) throw new Error('Missing setup update PR');
	const document = looseStruct({
		choices: looseStruct({
			streams: mutableArray(looseStruct({ observe: Schema.optional(mutableArray(looseStruct({}))) })),
		}),
	});
	const lose = async () => {
		const { observationsKept: _kept, ...saved } = decodeSync(document, await storedSetupDocument(world, repository.id));
		saved.inferred = false;
		for (const stream of saved.choices.streams) {
			stream.observe = stream.observe?.map(({ needs: _needs, ...entry }) => ({ ...entry, publications: [] }));
		}
		await saveSetupDocument(world, repository.id, saved);
	};
	const workflows = mutableStruct({
		streams: mutableStruct({ main: mutableStruct({ workflows: mutableRecord(Schema.String, looseStruct({})) }) }),
	});
	const binding = () =>
		decodeSync(workflows, JSON.parse(world.github.file(repository, '.github/beepboop.json', pull.head.ref) ?? '{}'))
			.streams
			.main.workflows['observe-release'];
	const kept = () => {
		expect(binding()).toMatchObject({ publications: ['pkg:github/octo/tool'], needs: ['release'] });
		expect(pull.body).not.toContain('pkg:github/octo/tool');
		expect(pull.body).not.toContain('workflows.observe-release.needs');
	};
	await lose();
	world.github.push(repository, { 'README.md': '# tool\n' }, 'Document the tool');
	await discover();
	await world.wait(16_000);
	kept();
	await lose();
	await editPull(world, repository, pull, tick(pull.body, choiceId('publishWhen', 'main', 'approved-in-beepboop')));
	await world.wait(16_000);
	expect(modeOf(repository, pull.head.ref).publishWhen).toBe('approved-in-beepboop');
	kept();
});

test('a maintenance rebuild keeps observed needs and publications that explicit choices removed', async () => {
	const repository = world.github.create('octo/tool', {
		'Cargo.toml': '[package]\nname = "tool"\nversion = "1.0.0"\nedition = "2024"\n',
		'src/main.rs': 'fn main() {}\n',
		'.github/workflows/github-release.yml':
			'name: GitHub release\non: { push: { tags: [\'v*\'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - run: gh release create "$GITHUB_REF_NAME"\n',
	});
	const api = bearer(world, await world.cliSession());
	const observed = (entry: Partial<NonNullable<SetupChoices['streams'][number]['observe']>[number]>) =>
		crateChoices({
			observe: [{
				name: 'observe-release',
				file: 'github-release.yml',
				ref: 'refs/tags/v*',
				publications: [],
				...entry,
			}],
		});
	await applyChoices(api, repository.name, observed({ publications: ['pkg:github/octo/tool'], needs: ['release'] }));
	world.github.merge(repository, 1);
	const source = JSON.parse(world.github.file(repository, '.github/beepboop.json') ?? '{}');
	const legacy = JSON.stringify(source, (key, value) => key === 'setup' ? undefined : value, '\t');
	world.github.push(repository, { '.github/beepboop.json': `${legacy}\n` }, 'Drop setup inputs');
	const discover = async () =>
		expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await discover();
	await world.wait(16_000);
	const pull = repository.pulls.find(entry => entry.state === 'open');
	if (!pull) throw new Error('Missing setup update PR');
	await applyChoices(api, repository.name, observed({}));
	const workflows = mutableStruct({
		streams: mutableStruct({ main: mutableStruct({ workflows: mutableRecord(Schema.String, looseStruct({})) }) }),
	});
	const binding = () =>
		decodeSync(workflows, JSON.parse(world.github.file(repository, '.github/beepboop.json', pull.head.ref) ?? '{}'))
			.streams
			.main.workflows['observe-release'];
	expect(binding()).toMatchObject({ publications: [] });
	expect(binding()).not.toHaveProperty('needs');
	world.github.push(repository, { 'README.md': '# tool\n' }, 'Document the tool');
	await discover();
	await world.wait(16_000);
	expect(binding()).toMatchObject({ publications: [] });
	expect(binding()).not.toHaveProperty('needs');
});

test('unticking a package drops it from the observed workflow that publishes it', async () => {
	const repository = world.github.create('octo/tool', {
		'Cargo.toml': '[workspace]\nmembers = ["tool", "extra"]\n',
		'tool/Cargo.toml': '[package]\nname = "tool"\nversion = "1.0.0"\nedition = "2024"\n',
		'tool/src/main.rs': 'fn main() {}\n',
		'extra/Cargo.toml': '[package]\nname = "extra"\nversion = "1.0.0"\nedition = "2024"\n',
		'extra/src/lib.rs': '\n',
		'.github/workflows/github-release.yml':
			"name: GitHub release\non: { push: { tags: ['v*'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - run: cargo publish --package extra\n",
	});
	const api = bearer(world, await world.cliSession());
	await applyChoices(
		api,
		repository.name,
		crateChoices({
			packages: ['pkg:cargo/tool', 'pkg:cargo/extra'],
			observe: [{
				name: 'observe-release',
				file: 'github-release.yml',
				ref: 'refs/tags/v*',
				publications: ['pkg:github/octo/tool', 'pkg:cargo/extra'],
			}],
		}),
	);
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const [pull] = repository.pulls;
	if (!pull) throw new Error('Missing setup PR');
	const extra = '- [x] <!-- beepboop:choice:package:main:pkg%3Acargo%2Fextra -->';
	expect(pull.body).toContain(extra);
	await editPull(world, repository, pull, pull.body.replace(extra, extra.replace('[x]', '[ ]')));
	await world.wait(16_000);
	const stored = decodeSync(
		mutableStruct({
			streams: mutableStruct({
				main: mutableStruct({
					packages: mutableArray(Schema.String),
					workflows: mutableRecord(Schema.String, looseStruct({})),
				}),
			}),
		}),
		JSON.parse(world.github.file(repository, '.github/beepboop.json', initialSetupBranch) ?? '{}'),
	);
	expect(stored.streams.main.packages).toEqual(['pkg:cargo/tool']);
	expect(stored.streams.main.workflows['observe-release']).toMatchObject({ publications: ['pkg:github/octo/tool'] });
});

for (const name of ['octo/tool', 'Octo/Tool']) {
	test(`setup proposes no binaries when an observed workflow already publishes the GitHub release of ${name}`, async () => {
		const repository = world.github.create(name, {
			'Cargo.toml': '[package]\nname = "tool"\nversion = "1.0.0"\nedition = "2024"\n',
			'src/main.rs': 'fn main() {}\n',
			'.github/workflows/github-release.yml':
				'name: GitHub release\non: { push: { tags: [\'v*\'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - run: gh release create "$GITHUB_REF_NAME"\n',
		});
		const api = bearer(world, await world.cliSession());
		await applyChoices(
			api,
			repository.name,
			crateChoices({
				observe: [{
					name: 'observe-release',
					file: 'github-release.yml',
					ref: 'refs/tags/v*',
					publications: [`pkg:github/${name}`],
				}],
			}),
		);
		world.github.merge(repository, 1);
		const source = JSON.parse(world.github.file(repository, '.github/beepboop.json') ?? '{}');
		const legacy = (publications: string[]) =>
			`${
				JSON.stringify(
					source,
					(key, value) =>
						key === 'setup'
							? undefined
							: key === 'publications' && value[0]?.startsWith('pkg:github')
							? publications
							: value,
					'\t',
				)
			}\n`;
		world.github.push(repository, { '.github/beepboop.json': legacy([`pkg:github/${name}`]) }, 'Drop setup inputs');
		const observed = await previewSetup(api, repository.name);
		expect(observed.choices.streams[0]?.release?.binaries).toBeUndefined();
		world.github.push(repository, { '.github/beepboop.json': legacy([]) }, 'Stop observing the GitHub release');
		const unobserved = await previewSetup(api, repository.name);
		expect(unobserved.choices.streams[0]?.release?.binaries?.builds.map(build => build.name)).toEqual(['tool']);
	});
}

test('an edit that ticks a target without a build recipe leaves the reason in the pull request', async () => {
	const repository = world.github.create('octo/mixed', {
		'Cargo.toml': '[package]\nname = "engine"\nversion = "1.0.0"\nedition = "2024"\n',
		'src/main.rs': 'fn main() {}\n',
		'go.mod': 'module github.com/octo/mixed\n\ngo 1.27.0\n',
		'cmd/tool/main.go': 'package main\n\nfunc main() {}\n',
	});
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	const packages = ['pkg:cargo/engine', 'pkg:golang/github.com/octo/mixed'];
	await applyChoices(api, repository.name, {
		streams: [{
			name: defaultStreamName,
			packages,
			mustPublish: packages,
			versionScope: 'one-for-stream',
			release: {
				file: 'release.yml',
				job: 'publish',
				existingTriggers: 'keep-and-report',
				commands: 'beepboop publish',
				publicationSteps: {},
				binaries: {
					builds: [{
						toolchain: 'go',
						name: 'tool',
						module: '.',
						package: './cmd/tool',
						asset: '{name}-{go.os}-{go.arch}{ext}',
					}],
					targets: ['linux-amd64'],
				},
			},
		}],
	});
	const [pull] = repository.pulls;
	if (!pull) throw new Error('Missing setup PR');
	expect(pull.body).toContain('- [ ] <!-- beepboop:choice:target:main:android%2Darm64 -->');
	const head = pull.head.sha;
	await editPull(world, repository, pull, tick(pull.body, 'target:main:android%2Darm64'));
	await world.wait(16_000);
	expect(pull.body).toContain('Beepboop kept the earlier proposal. This edit is invalid: ');
	expect(pull.body).toContain('go has no build recipe for android-arm64');
	expect(pull.head.sha).toBe(head);
});

test('a ticked target that the binary is expected to fail on stays ticked with a note beside it', async () => {
	const repository = engineRepository();
	const api = bearer(world, await world.cliSession());
	await applyChoices(api, repository.name, engineChoices);
	world.github.merge(repository, 1);
	const source = JSON.parse(world.github.file(repository, '.github/beepboop.json') ?? '{}');
	const legacy = JSON.stringify(source, (key, value) => key === 'setup' ? undefined : value, '\t');
	world.github.push(repository, { '.github/beepboop.json': `${legacy}\n` }, 'Configuration from before setup input');
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await world.wait(16_000);
	const [pull] = repository.pulls.filter(entry => entry.state === 'open');
	if (!pull) throw new Error('Missing migration PR');
	expect(pull.title).toBe('chore: build engine release binaries');
	expect(pull.body).toContain(
		'- [ ] <!-- beepboop:choice:target:main:windows%2Damd64 --> windows-amd64 (engine expected to fail)',
	);
	expect(pull.body).toContain('engine leaves out Windows: engine-cli depends on uzers and rustix (fs, process)');
	await editPull(world, repository, pull, tick(pull.body, 'target:main:windows%2Damd64'));
	await world.wait(16_000);
	expect(pull.body).toContain(
		'- [x] <!-- beepboop:choice:target:main:windows%2Damd64 --> windows-amd64 (engine expected to fail)',
	);
	expect(pull.body).toContain(
		'- main: engine is expected to fail on windows-amd64: engine-cli depends on uzers and rustix (fs, process), which build only for Unix.',
	);
	expect(pull.body).not.toContain('engine leaves out Windows');
	const targets = decodeSync(
		mutableStruct({
			streams: mutableStruct({
				main: mutableStruct({
					release: mutableStruct({
						workflow: mutableStruct({
							setup: mutableStruct({ binaries: mutableStruct({ targets: mutableArray(Schema.String) }) }),
						}),
					}),
				}),
			}),
		}),
		JSON.parse(world.github.file(repository, '.github/beepboop.json', pull.head.ref) ?? '{}'),
	);
	expect(targets.streams.main.release.workflow.setup.binaries.targets).toContain('windows-amd64');
});
