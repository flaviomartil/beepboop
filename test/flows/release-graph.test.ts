import { describe, expect, test } from 'bun:test';
import { bearer } from '@root/test/support/http.ts';
import { runWorkflow, workflowJob } from '@root/test/support/repositories.ts';
import { applySetup } from '@root/test/support/setup.ts';
import { streamName } from '@root/test/support/streams.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Schema, Struct } from 'effect';
import { discover } from '@/discovery/domain/discover.ts';
import type { ReleaseGraph, StreamProposal, Target } from '@/discovery/domain/release-graph/graph.ts';
import { inferReleaseGraph } from '@/discovery/domain/release-graph/graph.ts';
import type { ObservedDestination } from '@/discovery/domain/release-graph/workflows.ts';
import { workflowModels } from '@/discovery/domain/release-graph/workflows.ts';
import { buildSnapshot } from '@/discovery/snapshot/builder.ts';
import type { Snapshot } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import { parseSetupPlan } from '@/domain/setup-plan.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import type { SnapshotSource } from '@/github/contents.ts';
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
import { adoptionChoices, releaseGraphMarkdown } from '@/setup/adoption.ts';

const snapshotSchema = mutableStruct({
	repository: mutableStruct({ id: Schema.Finite, name: Schema.String, defaultBranch: Schema.String }),
	sha: Schema.String,
	files: mutableRecord(Schema.String, Schema.String),
	paths: mutableArray(Schema.String),
	tags: Schema.optional(mutableArray(Schema.String)),
});

const snapshots = new Map<string, Snapshot>();
async function snapshotOf(name: string): Promise<Snapshot> {
	const known = snapshots.get(name);
	if (known) return known;
	const parsed = decodeSync(
		snapshotSchema,
		await Bun.file(new URL(`../fixtures/repositories/${name}.json`, import.meta.url)).json(),
	);
	const snapshot: Snapshot = {
		repository: parsed.repository,
		sha: parsed.sha,
		files: parsed.files,
		paths: parsed.paths,
		...(parsed.tags ? { tags: parsed.tags } : {}),
	};
	snapshots.set(name, snapshot);
	return snapshot;
}
const plans = new Map<string, ReturnType<typeof plan>>();
async function load(name: string) {
	const known = plans.get(name);
	if (known) return known;
	const planned = plan(await snapshotOf(name));
	plans.set(name, planned);
	return planned;
}
function plan(snapshot: Snapshot) {
	const inventory = discover(snapshot);
	const graph = inferReleaseGraph(snapshot, inventory);
	return {
		snapshot,
		graph,
		choices: adoptionChoices(graph, inventory),
		markdown: releaseGraphMarkdown(graph, snapshot).join('\n'),
	};
}

function inMemory(files: Record<string, string>, id: number, name: string): Snapshot {
	return { repository: { id, name, defaultBranch: 'main' }, sha: 'a'.repeat(40), files, paths: Object.keys(files) };
}
function source(files: Record<string, string>, id: number, name: string): SnapshotSource {
	return {
		repository: { id, name, defaultBranch: 'main' },
		sha: 'a'.repeat(40),
		entries: Object.keys(files).map(path => ({ path, type: 'blob', mode: '100644' })),
		read: path => Effect.succeed(files[path] ?? null),
		tags: () => Effect.succeed([]),
	};
}
function snapshotFrom(files: Record<string, string>, id: number, name: string): Promise<Snapshot> {
	return Effect.runPromise(buildSnapshot(source(files, id, name)));
}
function selection(files: Record<string, string>, id: number, destination: ObservedDestination) {
	return target(stream(plan(inMemory(files, id, 'octo/mono')).graph, 'main'), destination).packages;
}
function releaseManifest(name: string): string {
	return JSON.stringify({ name, version: '1.0.0', scripts: { release: 'npm publish' } });
}
function stream(graph: ReleaseGraph, id: string): StreamProposal {
	const found = graph.streams.find(candidate => candidate.id === id);
	if (!found) throw new Error(`no stream ${id} in ${graph.streams.map(candidate => candidate.id).join(', ')}`);
	return found;
}
function targets(proposal: StreamProposal, destination: ObservedDestination): Target[] {
	return proposal.targets.filter(target => target.destination === destination);
}
function target(proposal: StreamProposal, destination: ObservedDestination): Target {
	const [found] = targets(proposal, destination);
	if (!found) throw new Error(`no ${destination} target in ${proposal.id}`);
	return found;
}
function destinations(proposal: StreamProposal): ObservedDestination[] {
	return [...new Set(proposal.targets.map(candidate => candidate.destination))].sort();
}
function rules(proposal: StreamProposal): string[] {
	return proposal.evidence.map(item => item.rule);
}
function omitted(graph: ReleaseGraph, subject: string): string | undefined {
	return omissions(graph, subject)[0];
}
function omissions(graph: ReleaseGraph, subject: string): string[] {
	return graph.omissions.filter(omission => omission.subject === subject).map(omission => omission.reason);
}
function roleOf(proposal: StreamProposal, file: string): string | undefined {
	return proposal.workflows.find(entry => entry.file === file)?.role;
}

describe('release streams', () => {
	test('kp2bw and pykeepass-stubs keep their own tag families', async () => {
		const { graph, choices } = await load('kp2bw');
		expect(graph.streams.map(proposal => proposal.id).sort()).toEqual([defaultStreamName, streamName('stubs')]);
		const main = stream(graph, 'main'), stubs = stream(graph, 'stubs');
		expect(main.trigger).toMatchObject({ kind: 'tags', prefix: 'v' });
		expect(stubs.trigger).toMatchObject({ kind: 'tags', prefix: 'stubs-v' });
		expect(target(stubs, 'pypi').names).toEqual(['pykeepass-stubs']);
		expect(target(main, 'pypi').names).toEqual(['kp2bw']);
		expect(target(main, 'github-release').order).toBeLessThan(target(main, 'pypi').order);
		expect(target(main, 'pypi').order).toBeLessThan(target(main, 'oci').order);
		expect(target(main, 'oci').names).toEqual(['ghcr.io/kjanat/kp2bw']);
		expect(main.aliases).toContain('publish.yml#finalize');
		expect(choices.map(choice => [choice.name, choice.packages, choice.versionSource])).toEqual([
			[streamName('stubs'), ['pkg:pypi/pykeepass-stubs'], undefined],
			[defaultStreamName, ['pkg:pypi/kp2bw'], undefined],
		]);
	});

	test('svg shares one evidenced version and orders its generated npm packages', async () => {
		const { graph } = await load('svg');
		expect(graph.streams).toHaveLength(1);
		const main = stream(graph, 'main');
		expect(main.versionGroup.lockstep).toBe('declared');
		expect(main.versionGroup.carriers).toHaveLength(28);
		expect(main.versionGroup.carriers).toContainEqual({
			path: 'grammars/tree-sitter-svg/tree-sitter.json',
			status: 'declared',
		});
		expect(main.versionGroup.carriers.every(carrier => carrier.status === 'declared')).toBe(true);
		const kinds = main.versionGroup.carriers.map(carrier => carrier.path.split('/').pop());
		for (const kind of ['Cargo.toml', 'extension.toml', 'build.zig.zon', 'CMakeLists.txt', 'Makefile', 'pom.xml']) {
			expect(kinds).toContain(kind);
		}
		const npm = targets(main, 'npm');
		const platforms = npm.find(candidate => candidate.variants.length === 60);
		expect(platforms?.names).toEqual(['60 generated platform packages']);
		const facades = npm.find(candidate => candidate.names.includes('@svg-toolkit/svg-lint'));
		const bundle = npm.find(candidate => candidate.names.includes('@kjanat/svg-toolkit'));
		expect(platforms && facades && bundle).toBeTruthy();
		expect(platforms?.order).toBeLessThan(facades?.order ?? 0);
		expect(facades?.order).toBeLessThan(bundle?.order ?? 0);
		const crates = targets(main, 'crates-io');
		expect(crates.map(candidate => candidate.order)).toEqual([...crates.map(candidate => candidate.order)].sort());
		expect(crates[0]?.names).toContain('svg-data');
		expect(crates.at(-1)?.names).toEqual(['svg-language-server']);
		expect(targets(main, 'pypi')).toEqual([]);
		expect(omitted(graph, 'tree-sitter-svg')).toContain('no release workflow publishes it to PyPI');
		expect(graph.incomplete.map(product => product.kind)).toEqual(['zed-extension']);
	});

	test('envctl ships a native GitHub release and memhogs-tui needs no assets or upload command', async () => {
		const envctl = await load('envctl');
		expect(destinations(stream(envctl.graph, 'main'))).toEqual(['github-release']);
		expect(omitted(envctl.graph, 'envctl')).toBe('private (`package.json`)');
		expect(envctl.choices[0]?.packages).toEqual([]);
		const memhogs = await load('memhogs-tui');
		const main = stream(memhogs.graph, 'main');
		expect(destinations(main)).toEqual(['github-release', 'go-proxy']);
		expect(target(main, 'github-release').variants).toEqual([]);
		expect(target(main, 'go-proxy').names).toEqual(['memhogs.kjanat.dev']);
	});

	test('micro509 and dreamcli keep npm and JSR together without private tooling', async () => {
		const micro509 = await load('micro509');
		const main = stream(micro509.graph, 'main');
		expect(target(main, 'npm').order).toBe(target(main, 'jsr').order);
		expect(target(main, 'npm').order).toBeLessThan(target(main, 'github-release').order);
		expect(target(main, 'github-release').order).toBeLessThan(target(main, 'docs').order);
		expect(main.versionGroup.carriers).toContainEqual({ path: 'jsr.json', status: 'derived' });
		expect(omitted(micro509.graph, '@micro509/tsdown-plugin-argon2')).toStartWith('private');
		expect(omitted(micro509.graph, 'pkg-pr-new.yml')).toContain('pull-request preview');
		expect(stream(micro509.graph, 'openssl').cadences).toEqual(['nightly']);
		const dreamcli = await load('dreamcli');
		const release = stream(dreamcli.graph, 'dreamcli');
		expect(release.trigger).toEqual({ kind: 'dispatch', workflow: 'publish.yml' });
		expect(destinations(release)).toEqual(['docs', 'jsr', 'npm']);
		expect(target(release, 'npm').order).toBe(target(release, 'jsr').order);
		expect(target(release, 'npm').order).toBeLessThan(target(release, 'docs').order);
		expect(omitted(dreamcli.graph, '@kjanat/dreamcli-docs')).toStartWith('private');
	});

	test('shellcheck-rs keeps native and WASM distributions, recovery and delayed aliases', async () => {
		const { graph } = await load('shellcheck-rs');
		const main = stream(graph, 'rshellcheck');
		expect(main.trigger).toMatchObject({ kind: 'tags', prefix: 'rshellcheck-v' });
		expect(target(main, 'pypi').names.sort()).toEqual(['rshellcheck', 'rshellcheck-wasm']);
		expect(target(main, 'npm').names.sort()).toEqual(['@kjanat/rshellcheck', '@kjanat/rshellcheck-wasm']);
		expect(rules(main)).toContain('destination recovery');
		expect(main.aliases).toEqual(['release.yml#upstream-aliases']);
		expect(target(main, 'github-release').order).toBeLessThan(target(main, 'npm').order);
		expect(omissions(graph, 'shellcheck-rs-workspace').sort()).toEqual([
			'private (`package.json`)',
			'private (`pyproject.toml`)',
		]);
	});

	test('actionlint separates its SDK and keeps candidate, recovery and alias evidence', async () => {
		const { graph } = await load('actionlint');
		expect(graph.streams.map(proposal => proposal.id).sort()).toEqual([
			streamName('actionlint'),
			streamName('changelog'),
			streamName('sdk'),
		]);
		const main = stream(graph, 'actionlint');
		expect(rules(main)).toContain('prepared candidate');
		expect(roleOf(main, 'npm-release.yml')).toBe('recovery');
		expect(roleOf(main, 'pypi-release.yml')).toBe('recovery');
		expect(roleOf(main, 'major-tag.yml')).toBe('maintenance');
		expect(main.aliases).toContain('major-tag.yml#move');
		expect(target(main, 'pypi').names).toEqual(['actionlint-kjanat']);
		expect(target(main, 'winget').downstream).toBe(true);
		expect(target(main, 'winget').mustPublish).toBe(false);
		expect(main.versionGroup.carriers).toEqual([
			{ path: 'distribution/npm/targets.json', status: 'derived' },
		]);
		expect(target(stream(graph, 'sdk'), 'crates-io').names).toEqual(['actionlint-extension-api']);
		const moved = await load('actionlint-go-identity-model');
		expect(moved.graph.streams.map(proposal => proposal.id).sort()).toEqual([
			streamName('actionlint'),
			streamName('changelog'),
			streamName('sdk'),
		]);
		const sdk = stream(moved.graph, 'sdk');
		expect(sdk.versionGroup.source).toEqual({ kind: 'file', path: 'plugins/sdk/rust/Cargo.toml' });
		expect(target(sdk, 'crates-io').names).toEqual(['actionlint-extension-api']);
	});

	test('udm-iptv analyzes the go line and historical master separately', async () => {
		const go = await load('udm-iptv-go');
		const main = stream(go.graph, 'main');
		expect(main.facets).toContain('debian-package');
		expect(target(main, 'github-release').variants).toContain('Debian packages');
		expect(main.workflows.map(entry => entry.file).sort()).toEqual(['build.yml', 'ci.yml', 'release.yml']);
		expect(target(main, 'github-release').jobs).toEqual(['release.yml#publish']);
		expect(roleOf(main, 'build.yml')).toBe('called');
		expect(go.choices[0]?.observe?.map(binding => binding.file)).toEqual(['release.yml']);
		const master = await load('udm-iptv-master');
		expect(stream(master.graph, 'main').workflows.map(entry => entry.file)).toEqual(['release.yml']);
		expect(stream(master.graph, 'unifi-os').cadences).toEqual(['nightly']);
	});

	test('kprint keeps CLI and library versions apart and treats dprint names as aliases', async () => {
		const { graph, choices } = await load('kprint');
		const main = stream(graph, 'main'), crates = stream(graph, 'crates');
		expect(crates.versionGroup.lockstep).toBe('conflicting');
		expect(choices.find(choice => choice.name === 'crates')?.versionScope).toBe('per-package');
		expect(target(main, 'github-release').binaries).toEqual(['kprint']);
		const compatibility = main.evidence.find(item => item.rule === 'compatibility name');
		expect(compatibility?.detail).toContain('`kprint` also ships as `dprint`');
		expect(graph.streams.map(proposal => proposal.id).sort()).toEqual([streamName('crates'), defaultStreamName]);
		expect(main.cadences).toEqual(expect.arrayContaining(['nightly', 'prerelease']));
		expect(target(main, 'oci').mustPublish).toBe(true);
		expect(target(main, 'oci-artifact').mustPublish).toBe(false);
		expect(target(main, 'npm').names).toEqual(['@kprint/kprint']);
		expect(destinations(main)).toEqual(expect.arrayContaining(['aur', 'homebrew', 'scoop']));
		expect(roleOf(main, 'release.yml')).toBe('initiator');
		const order = targets(crates, 'crates-io').map(candidate => candidate.order);
		expect(order).toEqual([...order].sort());
	});

	test('mosaic ships only the selected binary and reports the helper revision', async () => {
		const { graph } = await load('mosaic');
		const main = stream(graph, 'main');
		expect(target(main, 'github-release').binaries).toEqual(['mos-lsp']);
		expect(omitted(graph, 'mos')).toContain('GitHub releases ship only `mos-lsp`');
		expect(rules(main)).toContain('helper revision');
		expect(targets(main, 'crates-io').at(-1)?.names).toEqual(['mos']);
		expect((await load('mosaic')).markdown).toContain('`kjanat/mosaic releases` with binaries `mos-lsp`');
		const runner = await load('runner');
		expect(target(stream(runner.graph, 'main'), 'github-release').binaries).toEqual(['runner', 'run']);
		expect(omitted(runner.graph, 'runner-run')).toBeUndefined();
	});

	test('dprint plugins receive plans matching their release systems', async () => {
		const shfmt = stream((await load('dprint-plugin-shfmt')).graph, 'main');
		expect(shfmt.facets).toEqual(expect.arrayContaining(['wasm-plugin', 'no-native-go-binary']));
		expect(target(shfmt, 'github-release').variants).toEqual(expect.arrayContaining(['plugin.wasm', 'schema.json']));
		expect(shfmt.evidence.find(item => item.rule === 'embedded dependency version')?.detail).toContain(
			'`mvdan.cc/sh/v3`',
		);
		const svgo = await load('dprint-plugin-svgo');
		expect(stream(svgo.graph, 'main').facets).toContain('process-plugin');
		expect(stream(svgo.graph, 'main').facets).not.toContain('wasm-plugin');
		expect(svgo.graph.generators).toEqual([{
			source: '.github/workflows/ci.generate.ts',
			workflows: ['check-updates.yml', 'ci.yml', 'pages.yml', 'release.yml'],
		}]);
		expect(svgo.graph.notes.join('\n')).toContain('`release.yml` already requests a Beepboop token');
		const shuck = stream((await load('dprint-plugin-shuck')).graph, 'main');
		expect(roleOf(shuck, 'auto-release.yml')).toBe('initiator');
		expect(rules(shuck)).toEqual(expect.arrayContaining(['release initiation', 'dependency-driven initiation']));
		const tombi = stream((await load('dprint-plugin-tombi')).graph, 'main');
		expect(rules(tombi)).toEqual(expect.arrayContaining(['dependency-driven initiation', 'prepared release commit']));
		const pwsh = await load('dprint-plugin-pwsh');
		expect(pwsh.graph.streams).toEqual([]);
		expect(pwsh.graph.mirror?.producer).toBe('kjanat/powershell-formatter');
		const producer = stream((await load('powershell-formatter')).graph, 'main');
		expect(target(producer, 'github-release').repository).toBe('kjanat/dprint-plugin-pwsh');
		expect(rules(producer)).toContain('destination recovery');
		const sorter = stream((await load('dprint-plugin-sortpackagejson')).graph, 'main');
		expect(target(sorter, 'npm').names).toEqual(['@kjanat/dprint-plugin-sortpackagejson']);
		expect(target(sorter, 'github-release').order).toBeLessThan(target(sorter, 'npm').order);
		const zig = stream((await load('dprint-plugin-zig')).graph, 'main');
		expect(destinations(zig)).toEqual(['github-release', 'jsr', 'npm']);
		const schemaSort = stream((await load('dprint-plugin-json-schema-sort')).graph, 'main');
		expect(schemaSort.trigger).toMatchObject({ kind: 'tags', prefix: '' });
		expect(target(schemaSort, 'github-release').variants).toEqual(
			expect.arrayContaining(['plugin.wasm', 'schema.json']),
		);
		const plugin = await load('dprint-plugin-svg');
		expect(target(stream(plugin.graph, 'main'), 'github-release').variants).toEqual(['plugin.wasm', 'schema.json']);
		expect(plugin.graph.omissions.some(omission => omission.reason.includes('builds a binary'))).toBe(false);
		const texFmt = await load('dprint-plugin-tex-fmt');
		expect(destinations(stream(texFmt.graph, 'main'))).toEqual(['github-release']);
		expect(omitted(texFmt.graph, 'dprint-plugin-tex-fmt')).toStartWith('publishing disabled');
	});

	test('actup exposes incomplete editor products without blocking the working release', async () => {
		const { graph, choices, markdown } = await load('actup');
		const main = stream(graph, 'main');
		expect(destinations(main)).toEqual(['crates-io', 'github-release', 'npm', 'oci']);
		expect(target(main, 'npm').names).toEqual(['actup-wasm']);
		const vscode = graph.incomplete.find(product => product.kind === 'vscode-extension');
		expect(vscode?.destinations).toEqual(['vscode-marketplace', 'open-vsx']);
		expect(vscode?.gaps.join('\n')).toContain('`actup-lsp`');
		expect(graph.incomplete.map(product => product.kind)).toContain('zed-extension');
		expect(choices[0]?.mustPublish.some(id => id.includes('vscode'))).toBe(false);
		expect(choices[0]?.packages.some(id => id.includes('vscode'))).toBe(false);
		expect(markdown).toContain('### Not ready to publish');
		expect(markdown).toContain('Existing releases do not require it.');
	});

	test('a branch publisher forms a snapshot stream and cargo engine versions are recorded', () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
			'.github/workflows/snapshot.yml': [
				'name: Snapshot',
				'on:',
				'  push:',
				'    branches: [main]',
				'jobs:',
				'  publish:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: echo "engine=$(cargo pkgid tree-sitter)" >> "$GITHUB_OUTPUT"',
				'      - run: npm publish --tag snapshot',
				'',
			].join('\n'),
		};
		const { graph, markdown } = plan(inMemory(files, 1, 'octo/widget'));
		const widget = stream(graph, 'widget');
		expect(widget.trigger).toEqual({ kind: 'branch', workflow: 'snapshot.yml' });
		expect(widget.cadences).toEqual(['snapshot']);
		expect(rules(widget)).toEqual(expect.arrayContaining(['branch push', 'embedded dependency version']));
		expect(widget.evidence.find(item => item.rule === 'embedded dependency version')?.detail).toContain(
			'`tree-sitter`',
		);
		expect(target(widget, 'npm').names).toEqual(['widget']);
		expect(markdown).toContain('pushes that run `snapshot.yml`');
	});

	test('discovery follows wrapper scripts and reads a single tag filter', async () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: 'tools/v*' } }", './scripts/release.sh'),
			'scripts/release.sh': '#!/bin/sh\n./scripts/publish.sh\n',
			'scripts/publish.sh': '#!/bin/sh\nnpm publish\n',
			'scripts/unused.sh': '#!/bin/sh\necho unused\n',
		};
		const queried: string[] = [];
		const snapshot = await Effect.runPromise(buildSnapshot({
			...source(files, 1, 'octo/widget'),
			entries: Object.keys(files).map(path => ({ path, type: 'blob', mode: '100755' })),
			tags: prefixes => {
				queried.push(...prefixes);
				return Effect.succeed(['tools/v1.0.0']);
			},
		}));
		expect(snapshot.files['scripts/publish.sh']).toBe(files['scripts/publish.sh']);
		expect(snapshot.files['scripts/unused.sh']).toBeUndefined();
		expect(queried).toContain('tools/v');
		const widget = stream(plan(snapshot).graph, 'tools');
		expect(widget.trigger).toMatchObject({ kind: 'tags', prefix: 'tools/v' });
		expect(target(widget, 'npm').names).toEqual(['widget']);
	});

	test('script runs, snapshot builds, tests and long names do not distort streams', () => {
		const long = 'x'.repeat(70);
		const files: Record<string, string> = {
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'.github/workflows/release.yml': [
				'on: { push: { tags: ["v*"] } }',
				'jobs:',
				'  test:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: cd packages/a && npm test',
				'  publish:',
				'    needs: test',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: cd packages/b && npm publish',
				'',
			].join('\n'),
			'.github/workflows/ci.yml': [
				'on: { push: { branches: [main] } }',
				'jobs:',
				'  snapshot:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - uses: goreleaser/goreleaser-action@v7',
				'        with: { args: release --snapshot --clean }',
				'      - run: npm run publish:docs',
				'',
			].join('\n'),
			[`.github/workflows/${long}-a.yml`]: runWorkflow('{ workflow_dispatch: {} }', 'gh release create v1'),
			[`.github/workflows/${long}-b.yml`]: runWorkflow('{ workflow_dispatch: {} }', 'gh release create v1'),
		};
		const { graph } = plan(inMemory(files, 1, 'octo/mono'));
		expect(target(stream(graph, 'main'), 'npm').names).toEqual(['b']);
		expect(graph.streams.flatMap(proposal => proposal.workflows.map(entry => entry.file))).not.toContain('ci.yml');
		const ids = graph.streams.map(proposal => proposal.id).filter(id => id.startsWith('xxx'));
		expect(ids).toHaveLength(2);
		expect(new Set(ids).size).toBe(2);
		expect(ids.every(id => id.length <= 63)).toBe(true);
	});

	test('a local action contributes only the scripts its steps run', () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
			'.github/actions/build/action.yml': [
				'runs:',
				'  using: composite',
				'  steps:',
				'    - shell: bash',
				'      run: bash "${GITHUB_ACTION_PATH}/build.sh"',
				'',
			].join('\n'),
			'.github/actions/build/build.sh': '#!/bin/sh\nnpm run build\n',
			'.github/actions/build/release.sh': '#!/bin/sh\nnpm publish\n',
			'.github/actions/publish/action.yml': [
				'runs:',
				'  using: composite',
				'  steps:',
				'    - shell: bash',
				'      run: bash "${GITHUB_ACTION_PATH}/run.sh"',
				'',
			].join('\n'),
			'.github/actions/publish/run.sh': '#!/bin/sh\nnpm publish\n',
			'.github/workflows/ci.yml':
				'on: { push: { branches: [main] } }\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ./.github/actions/build\n',
			'.github/workflows/release.yml':
				'on: { push: { tags: ["v*"] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ./.github/actions/publish\n',
		};
		const { graph } = plan(inMemory(files, 1, 'octo/widget'));
		expect(graph.streams.map(proposal => proposal.workflows.map(entry => entry.file))).toEqual([['release.yml']]);
		expect(target(stream(graph, 'main'), 'npm').names).toEqual(['widget']);
	});

	test('working directories, version filters and mixed triggers keep their releases', async () => {
		const files: Record<string, string> = {
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/a/scripts/publish.sh': '#!/bin/sh\nnpm publish\n',
			'.github/workflows/release.yml': [
				'on:',
				'  push: { tags: ["v1.*"], branches: [release] }',
				'  workflow_dispatch:',
				'jobs:',
				'  publish:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - working-directory: packages/a',
				'        run: bash scripts/publish.sh',
				'',
			].join('\n'),
		};
		const snapshot = await Effect.runPromise(buildSnapshot({
			...source(files, 1, 'octo/mono'),
			tags: () => Effect.succeed(['v1.2.0']),
		}));
		expect(snapshot.files['packages/a/scripts/publish.sh']).toBe(files['packages/a/scripts/publish.sh']);
		const { graph, choices } = plan(snapshot);
		const main = stream(graph, 'main');
		expect(main.trigger).toMatchObject({ kind: 'tags', prefix: 'v' });
		expect(target(main, 'npm').names).toEqual(['a']);
		expect(choices[0]?.observe?.map(binding => binding.ref)).toEqual(['refs/tags/v*', 'refs/heads/release']);
	});

	test('runner namespaces, nested scripts, negated filters and foreign tag prefixes', () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'root', private: true, scripts: { release: 'echo nothing' } }),
			Makefile: 'release:\n\tcd packages/b && npm publish\n',
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/a/scripts/release.sh': '#!/bin/sh\nbash scripts/publish.sh\n',
			'packages/a/scripts/publish.sh': '#!/bin/sh\nnpm publish\n',
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'.goreleaser.yaml': 'project_name: tools\nbuilds: [{ binary: tools }]\n',
			'.github/workflows/release.yml': [
				'on: { push: { tags: ["v*", "!v*-rc*"] } }',
				'jobs:',
				'  a:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - working-directory: packages/a',
				'        run: bash scripts/release.sh',
				'  b:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: make release',
				'',
			].join('\n'),
			'.github/workflows/tools.yml': runWorkflow("{ push: { tags: ['tools/v*'] } }", 'goreleaser release --clean'),
		};
		const { graph, choices } = plan(inMemory(files, 1, 'octo/mono'));
		expect(target(stream(graph, 'main'), 'npm').names.sort()).toEqual(['a', 'b']);
		const main = choices.find(choice => choice.name === 'main');
		expect(main?.observe?.map(binding => binding.ref)).toEqual(['refs/tags/v*']);
		const tools = choices.find(choice => choice.name === 'tools');
		expect(tools?.observe).toEqual([{ name: 'tools', file: 'tools.yml', ref: 'refs/tags/tools/v*', publications: [] }]);
	});

	test('package tasks, forwarded arguments, outside actions and standalone reusable publishers', async () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({
				name: 'root',
				private: true,
				scripts: { build: 'echo build', release: 'npm publish' },
			}),
			'packages/a/package.json': releaseManifest('a'),
			'actions/publish/action.yml':
				'runs:\n  using: composite\n  steps:\n    - shell: bash\n      run: cd packages/a && npm publish\n',
			'.github/workflows/build.yml': runWorkflow('{ push: { branches: [main] } }', 'npm run build -- release'),
			'.github/workflows/local.yml': [
				'on: { push: { tags: ["local-v*"] } }',
				'jobs:',
				'  publish:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - working-directory: packages/a',
				'        run: npm run release',
				'',
			].join('\n'),
			'.github/workflows/action.yml': [
				'on: { push: { tags: ["action-v*"] } }',
				'jobs:',
				'  publish:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - uses: ./actions/publish',
				'',
			].join('\n'),
		};
		const snapshot = await snapshotFrom(files, 1, 'octo/mono');
		expect(snapshot.files['actions/publish/action.yml']).toBe(files['actions/publish/action.yml']);
		const { graph, choices } = plan(snapshot);
		const members = graph.streams.flatMap(proposal => proposal.workflows.map(entry => entry.file));
		expect(members).not.toContain('build.yml');
		expect(target(stream(graph, 'local'), 'npm').names).toEqual(['a']);
		expect(target(stream(graph, 'action'), 'npm').names).toEqual(['a']);
		expect(choices.length).toBe(2);
		const standalone: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'.github/workflows/reusable.yml': [
				'on:',
				'  workflow_dispatch: { inputs: { version: { type: string, required: true } } }',
				'  workflow_call: { inputs: { version: { type: string, required: true } } }',
				'jobs:',
				'  publish:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: npm publish',
				'',
			].join('\n'),
		};
		const single = plan(inMemory(standalone, 1, 'octo/single'));
		expect(single.graph.streams.map(proposal => proposal.workflows.map(entry => [entry.file, entry.role]))).toEqual([
			[['reusable.yml', 'entry']],
		]);
		expect(single.choices[0]?.observe?.map(binding => binding.file)).toEqual(['reusable.yml']);
	});

	test('shell directories, bun publish, odd PyPI names and many referenced scripts', async () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'root', private: true, scripts: { release: 'echo nothing' } }),
			'packages/a/package.json': releaseManifest('a'),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'pyproject.toml': '[project]\nname = "foo("\nversion = "1.0.0"\n',
			'tools/pyproject.toml': '[project]\nname = "rich"\nversion = "1.0.0"\n',
			'.github/workflows/a.yml': runWorkflow("{ push: { tags: ['a-v*'] } }", 'cd packages/a && npm run release'),
			'.github/workflows/b.yml': runWorkflow("{ push: { tags: ['b-v*'] } }", 'cd packages/b && bun publish'),
			'.github/workflows/py.yml': runWorkflow("{ push: { tags: ['py-v*'] } }", 'uv publish --project enrich'),
		};
		const { graph } = plan(inMemory(files, 1, 'octo/mono'));
		expect(target(stream(graph, 'a'), 'npm').names).toEqual(['a']);
		expect(target(stream(graph, 'b'), 'npm').names).toEqual(['b']);
		expect(target(stream(graph, 'py'), 'pypi').names).not.toContain('rich');
		const scripts = Array.from({ length: 450 }, (_, index) => `scripts/s${index}.sh`);
		const many: Record<string, string> = {
			'.github/workflows/many.yml': runWorkflow(
				'{ workflow_dispatch: {} }',
				scripts.map(path => `bash ${path}`).join(' && '),
			),
			...Object.fromEntries(scripts.map(path => [path, 'echo\n'])),
		};
		const snapshot = await Effect.runPromise(buildSnapshot({ ...source(many, 2, 'octo/many'), sha: 'b'.repeat(40) }));
		expect(Object.keys(snapshot.files)).toHaveLength(400);
	});

	test('cd-relative scripts, executor arguments and manual callers of a shared publisher', async () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
			'jsr.json': JSON.stringify({ name: '@octo/tool', version: '1.0.0', exports: './mod.ts' }),
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/a/scripts/publish.sh': '#!/bin/sh\nnpm publish\n',
			'.github/workflows/a.yml': runWorkflow(
				"{ push: { tags: ['a-v*'] } }",
				'cd packages/a && bash scripts/publish.sh',
			),
			'.github/workflows/jsr.yml': runWorkflow("{ push: { tags: ['jsr-v*'] } }", 'npm exec -- jsr publish'),
			'.github/workflows/publish.yml': runWorkflow('{ workflow_call: {} }', 'cd packages/a && npm publish'),
			'.github/workflows/tag.yml':
				'on: { push: { tags: ["shared-v*"] } }\njobs:\n  publish:\n    uses: ./.github/workflows/publish.yml\n',
			'.github/workflows/manual.yml':
				'on: { workflow_dispatch: {} }\njobs:\n  publish:\n    uses: ./.github/workflows/publish.yml\n',
		};
		const snapshot = await snapshotFrom(files, 1, 'octo/mono');
		expect(snapshot.files['packages/a/scripts/publish.sh']).toBe(files['packages/a/scripts/publish.sh']);
		const { graph } = plan(snapshot);
		expect(target(stream(graph, 'a'), 'npm').names).toEqual(['a']);
		expect(destinations(stream(graph, 'jsr'))).toEqual(['jsr']);
		expect(graph.omissions.map(omission => omission.subject)).not.toContain('manual.yml');
		expect(graph.streams.flatMap(proposal => proposal.workflows.map(entry => entry.file))).toContain('manual.yml');
	});

	test('each workflow binding requires only the packages that workflow publishes', () => {
		const files: Record<string, string> = {
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '2.0.0' }),
			'.github/workflows/a.yml': runWorkflow("{ push: { tags: ['v1.*'] } }", 'cd packages/a && npm publish'),
			'.github/workflows/b.yml': runWorkflow("{ push: { tags: ['v2.*'] } }", 'cd packages/b && npm publish'),
		};
		const { graph, choices } = plan(inMemory(files, 1, 'octo/mono'));
		expect(graph.streams.map(proposal => proposal.id)).toEqual([defaultStreamName]);
		expect(choices[0]?.observe?.map(binding => [binding.file, binding.publications])).toEqual([
			['a.yml', ['pkg:npm/a']],
			['b.yml', ['pkg:npm/b']],
		]);
		const called: Record<string, string> = {
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '2.0.0' }),
			'.github/workflows/publish-a.yml': runWorkflow('{ workflow_call: {} }', 'cd packages/a && npm publish'),
			'.github/workflows/publish-b.yml': runWorkflow('{ workflow_call: {} }', 'cd packages/b && npm publish'),
			'.github/workflows/a.yml':
				'on: { push: { tags: ["v1.*"] } }\njobs:\n  publish:\n    uses: ./.github/workflows/publish-a.yml\n',
			'.github/workflows/b.yml':
				'on: { push: { tags: ["v2.*"] } }\njobs:\n  publish:\n    uses: ./.github/workflows/publish-b.yml\n',
		};
		const wrapped = plan(inMemory(called, 1, 'octo/mono'));
		expect(wrapped.choices[0]?.observe?.map(binding => [binding.file, binding.publications])).toEqual([
			['a.yml', ['pkg:npm/a']],
			['b.yml', ['pkg:npm/b']],
		]);
	});

	test('crate selections stay per workflow and composite steps keep their directory', () => {
		const crates: Record<string, string> = {
			'Cargo.toml': '[workspace]\nmembers = ["a", "b"]\n',
			'a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
			'b/Cargo.toml': '[package]\nname = "b"\nversion = "2.0.0"\n',
			'.github/workflows/a.yml': runWorkflow("{ push: { tags: ['v1.*'] } }", 'cargo publish -p a'),
			'.github/workflows/b.yml': runWorkflow("{ push: { tags: ['v2.*'] } }", 'cargo publish -p b'),
		};
		const { choices } = plan(inMemory(crates, 1, 'octo/crates'));
		expect(choices[0]?.observe?.map(binding => [binding.file, binding.publications])).toEqual([
			['a.yml', ['pkg:cargo/a']],
			['b.yml', ['pkg:cargo/b']],
		]);
		const composite: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'root', private: true, scripts: { release: 'echo nothing' } }),
			'packages/a/package.json': releaseManifest('a'),
			'.github/actions/release/action.yml': [
				'runs:',
				'  using: composite',
				'  steps:',
				'    - shell: bash',
				'      working-directory: packages/a',
				'      run: npm run release',
				'',
			].join('\n'),
			'.github/workflows/release.yml':
				'on: { push: { tags: ["v*"] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ./.github/actions/release\n',
		};
		const { graph } = plan(inMemory(composite, 2, 'octo/mono'));
		expect(target(stream(graph, 'main'), 'npm').names).toEqual(['a']);
	});

	test('an unqualified publish at the root selects the root package', () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'npm publish'),
		};
		const { graph, choices } = plan(inMemory(files, 1, 'octo/tool'));
		expect(target(stream(graph, 'main'), 'npm').packages).toEqual(['pkg:npm/root-tool']);
		expect(choices[0]?.observe?.map(binding => binding.publications)).toEqual([['pkg:npm/root-tool']]);
	});

	test('manifest paths select crates and disabled steps publish nothing', () => {
		const files: Record<string, string> = {
			'Cargo.toml': '[workspace]\nmembers = ["crates/a", "crates/b"]\n',
			'crates/a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
			'crates/b/Cargo.toml': '[package]\nname = "b"\nversion = "2.0.0"\n',
			'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
			'.github/workflows/release.yml': runWorkflow(
				"{ push: { tags: ['v*'] } }",
				'cargo publish --manifest-path crates/a/Cargo.toml',
			),
			'.github/workflows/validate.yml': [
				"on: { push: { tags: ['check-v*'] } }",
				'jobs:',
				'  validate:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - if: false',
				'        run: npm publish',
				'  skipped:',
				'    if: ${{ false }}',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: npm publish',
				'',
			].join('\n'),
		};
		const { graph } = plan(inMemory(files, 1, 'octo/crates'));
		expect(graph.streams.map(proposal => proposal.workflows.map(entry => entry.file))).toEqual([['release.yml']]);
		expect(target(stream(graph, 'main'), 'crates-io').packages).toEqual(['pkg:cargo/a']);
	});

	test('JSONC task manifests and pinned JSR publishers', () => {
		const jsonc: Record<string, string> = {
			'deno.jsonc':
				'{\n  // tool\n  "name": "@octo/tool",\n  "version": "1.0.0",\n  "exports": "./mod.ts",\n  "tasks": { "release": "deno publish", /* ship */ },\n}\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'deno task release'),
		};
		const tasks = plan(inMemory(jsonc, 1, 'octo/tool'));
		expect(target(stream(tasks.graph, 'main'), 'jsr').names).toEqual(['@octo/tool']);
		for (const run of ['npx jsr@0.13.3 publish', 'npx -y jsr@latest publish']) {
			const files: Record<string, string> = {
				'jsr.json': JSON.stringify({ name: '@octo/pinned', version: '1.0.0', exports: './mod.ts' }),
				'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", run),
			};
			const { graph } = plan(inMemory(files, 2, 'octo/pinned'));
			expect(destinations(stream(graph, 'main'))).toEqual(['jsr']);
		}
	});

	test('publication commands, publish directories, nested recipes and sourced scripts', async () => {
		const job = (...runs: string[]) => runWorkflow("{ push: { tags: ['v*'] } }", ...runs);
		const crates: Record<string, string> = {
			'Cargo.toml': '[workspace]\nmembers = ["a", "b"]\n',
			'a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
			'b/Cargo.toml': '[package]\nname = "b"\nversion = "2.0.0"\n',
			'.github/workflows/release.yml': job('cargo build -p b', 'cargo publish -p a'),
		};
		const cargo = plan(inMemory(crates, 1, 'octo/crates'));
		expect(target(stream(cargo.graph, 'main'), 'crates-io').packages).toEqual(['pkg:cargo/a']);
		const npm: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0', scripts: { build: 'tsc' } }),
			'.github/workflows/release.yml': job('cd packages/b && npm run build', 'npm publish'),
		};
		const root = plan(inMemory(npm, 2, 'octo/tool'));
		expect(target(stream(root.graph, 'main'), 'npm').packages).toEqual(['pkg:npm/root-tool']);
		const nested: Record<string, string> = {
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/a/Makefile': 'release:\n\tnpm publish\n',
			'scripts/publish.sh': '#!/bin/sh\nnpm publish\n',
			'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
			'.github/workflows/release.yml': [
				"on: { push: { tags: ['v*'] } }",
				'jobs:',
				'  release:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - working-directory: packages/a',
				'        run: make release',
				'',
			].join('\n'),
			'.github/workflows/root.yml': runWorkflow("{ push: { tags: ['root-v*'] } }", 'source scripts/publish.sh'),
		};
		const snapshot = await snapshotFrom(nested, 3, 'octo/mono');
		expect(snapshot.files['packages/a/Makefile']).toBe(nested['packages/a/Makefile']);
		const mono = plan(snapshot);
		expect(target(stream(mono.graph, 'main'), 'npm').packages).toEqual(['pkg:npm/a']);
		expect(target(stream(mono.graph, 'root'), 'npm').packages).toEqual(['pkg:npm/root-tool']);
	});

	test('workspace directories select packages and npm lifecycle hooks run', () => {
		const mono = (run: string): Record<string, string> => ({
			'package.json': JSON.stringify({ name: 'root', private: true, workspaces: ['packages/*', 'tools/*'] }),
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'tools/c/package.json': JSON.stringify({ name: 'c', version: '1.0.0' }),
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", run),
		});
		for (
			const [run, expected] of [
				['npm publish --workspace packages/a', ['pkg:npm/a']],
				['npm publish -w ./packages', ['pkg:npm/a', 'pkg:npm/b']],
			] as const
		) {
			const files = mono(run);
			const { graph } = plan(inMemory(files, 1, 'octo/mono'));
			expect(target(stream(graph, 'main'), 'npm').packages).toEqual([...expected]);
		}
		const hooked = (run: string): Record<string, string> => ({
			'package.json': JSON.stringify({
				name: 'tool',
				version: '1.0.0',
				scripts: { release: 'echo release', postrelease: 'npm publish' },
			}),
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", run),
		});
		const planned = (run: string) => {
			const files = hooked(run);
			return plan(inMemory(files, 2, 'octo/tool'));
		};
		expect(target(stream(planned('npm run release').graph, 'main'), 'npm').names).toEqual(['tool']);
		expect(planned('npm run release --ignore-scripts').graph.streams).toEqual([]);
		const prefixed: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'root', private: true, scripts: { release: 'echo nothing' } }),
			'packages/a/package.json': releaseManifest('a'),
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'npm --prefix packages/a run release'),
		};
		const { graph } = plan(inMemory(prefixed, 3, 'octo/mono'));
		expect(target(stream(graph, 'main'), 'npm').packages).toEqual(['pkg:npm/a']);
	});

	test('prefix flags, mixed root publishes, extensions and python modules', async () => {
		const steps = (...entries: string[]) => workflowJob("{ push: { tags: ['v*'] } }", entries.join(''));
		const mono = (workflowText: string): Snapshot => {
			const files: Record<string, string> = {
				'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': workflowText,
			};
			return inMemory(files, 1, 'octo/mono');
		};
		const prefixed = plan(mono(steps('      - run: npm --prefix packages/a publish\n')));
		expect(target(stream(prefixed.graph, 'main'), 'npm').packages).toEqual(['pkg:npm/a']);
		const mixed = plan(
			mono(steps('      - run: npm publish\n', '      - working-directory: packages/a\n        run: npm publish\n')),
		);
		expect(target(stream(mixed.graph, 'main'), 'npm').packages.slice().sort()).toEqual([
			'pkg:npm/a',
			'pkg:npm/root-tool',
		]);
		const extension: Record<string, string> = {
			'package.json': JSON.stringify({
				name: 'lens',
				publisher: 'octo',
				version: '1.0.0',
				engines: { vscode: '^1.90.0' },
			}),
			'.github/workflows/release.yml': steps(
				'      - uses: HaaLeo/publish-vscode-extension@v2\n        with: { registryUrl: https://marketplace.visualstudio.com }\n',
			),
		};
		const vscode: Snapshot = inMemory(extension, 2, 'octo/lens');
		const ids = discover(vscode).packages.filter(pkg => pkg.manager === 'vscode').map(packageId);
		expect(ids).toHaveLength(1);
		const lens = plan(vscode);
		expect(target(stream(lens.graph, 'main'), 'vscode-marketplace').packages).toEqual(ids);
		expect(lens.choices[0]?.observe?.map(binding => binding.publications)).toEqual([ids]);
		const python: Record<string, string> = {
			'pyproject.toml': '[project]\nname = "tool"\nversion = "1.0.0"\n',
			'tooling/release.py': 'import subprocess\nsubprocess.run("twine upload dist/*", shell=True)\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'python -m tooling.release'),
		};
		const snapshot = await snapshotFrom(python, 3, 'octo/tool');
		expect(snapshot.files['tooling/release.py']).toBe(python['tooling/release.py']);
		expect(target(stream(plan(snapshot).graph, 'main'), 'pypi').packages).toEqual(['pkg:pypi/tool']);
	});

	test('streams follow workflow_run chains, release events and tag families', () => {
		const job = (on: string, id: string, run: string, condition?: string) =>
			`${on}\n  ${id}:\n${
				condition ? `    if: ${condition}\n` : ''
			}    runs-on: ubuntu-latest\n    steps:\n      - run: ${run}\n`;
		const chained: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
			'Cargo.toml': '[package]\nname = "tool"\nversion = "1.0.0"\n',
			'.github/workflows/ci.yml': `name: CI\n${
				runWorkflow("{ push: { tags: ['v*'], branches: [main] } }", 'npm test')
			}`,
			'.github/workflows/release.yml': `name: Release\n${
				runWorkflow("{ workflow_run: { workflows: ['CI'], types: [completed] } }", 'npm publish')
			}`,
			'.github/workflows/crates.yml': `name: Crates\n${
				runWorkflow("{ workflow_run: { workflows: ['Release'], types: [completed] } }", 'cargo publish')
			}`,
		};
		const chain = plan(inMemory(chained, 1, 'octo/tool'));
		const main = stream(chain.graph, 'main');
		expect(main.trigger).toEqual({ kind: 'tags', prefix: 'v', patterns: ['v*'] });
		expect(main.cadences).toEqual(['stable']);
		expect(main.workflows.map(entry => [entry.file, entry.role]).sort()).toEqual([
			['ci.yml', 'entry'],
			['crates.yml', 'called'],
			['release.yml', 'called'],
		]);
		expect(chain.choices[0]?.observe).toEqual([
			{ name: 'ci', file: 'ci.yml', ref: 'refs/tags/v*', publications: [] },
			{ name: 'ci-2', file: 'ci.yml', ref: 'refs/heads/main', publications: [] },
			{ name: 'observe-release', file: 'release.yml', ref: 'refs/tags/v*', publications: ['pkg:npm/tool'] },
			{ name: 'observe-release-2', file: 'release.yml', ref: 'refs/heads/main', publications: [] },
			{ name: 'crates', file: 'crates.yml', ref: 'refs/tags/v*', publications: ['pkg:cargo/tool'] },
			{ name: 'crates-2', file: 'crates.yml', ref: 'refs/heads/main', publications: [] },
		]);
		const families: Record<string, string> = {
			'packages/core/package.json': JSON.stringify({ name: 'core', version: '1.0.0' }),
			'packages/cli/package.json': JSON.stringify({ name: 'cli', version: '2.0.0' }),
			'.github/workflows/release.yml': [
				job(
					"on: { push: { tags: ['core-v*', 'cli-v*'] } }\njobs:",
					'core',
					'cd packages/core && npm publish',
					"startsWith(github.ref_name, 'core-v')",
				),
				job('', 'cli', 'cd packages/cli && npm publish', "startsWith(github.ref_name, 'cli-v')").slice(1),
			].join(''),
		};
		const split = plan(inMemory(families, 2, 'octo/mono'));
		expect(split.choices[0]?.observe?.map(binding => [binding.ref, binding.publications])).toEqual([
			['refs/tags/core-v*', ['pkg:npm/core']],
			['refs/tags/cli-v*', ['pkg:npm/cli']],
		]);
		const released: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
			'.github/workflows/publish.yml': runWorkflow('{ release: { types: [published] } }', 'npm publish'),
		};
		const release = plan({
			repository: { id: 3, name: 'octo/tool', defaultBranch: 'main' },
			sha: 'a'.repeat(40),
			files: released,
			paths: Object.keys(released),
			tags: ['v1.0.0', 'v1.1.0'],
		});
		expect(stream(release.graph, 'tool').trigger).toEqual({ kind: 'release' });
		expect(stream(release.graph, 'tool').cadences).toEqual(['stable']);
		expect(stream(release.graph, 'tool').versionGroup.source).toEqual({ kind: 'tags', prefix: 'v' });
		expect(release.choices[0]?.observe).toEqual([
			{ name: 'publish', file: 'publish.yml', ref: 'refs/tags/v*', publications: ['pkg:npm/tool'] },
		]);
		const branch = plan({
			repository: { id: 4, name: 'octo/tool', defaultBranch: 'main' },
			sha: 'a'.repeat(40),
			files: {
				'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
				'.github/workflows/publish.yml': runWorkflow(
					'{ push: { branches: [main] }, workflow_dispatch: {} }',
					'npm publish',
				),
			},
			paths: ['package.json', '.github/workflows/publish.yml'],
		});
		expect(stream(branch.graph, 'tool').trigger).toEqual({ kind: 'branch', workflow: 'publish.yml' });
		expect(stream(branch.graph, 'tool').cadences).toEqual(['snapshot']);
	});

	test('selection honors matrices, mentions, exclusions, extensions and mirrors', () => {
		const matrixed = (crates: boolean): Record<string, string> =>
			crates
				? {
					'Cargo.toml': '[workspace]\nmembers = ["a", "b", "c"]\n',
					'a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
					'b/Cargo.toml': '[package]\nname = "b"\nversion = "1.0.0"\n',
					'c/Cargo.toml': '[package]\nname = "c"\nversion = "1.0.0"\n',
					'.github/workflows/release.yml':
						"on: { push: { tags: ['v*'] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        crate: [a, b]\n    steps:\n      - run: cargo publish -p ${{ matrix.crate }}\n",
				}
				: {
					'package.json': JSON.stringify({ name: 'root', private: true, workspaces: ['packages/*'] }),
					'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
					'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
					'packages/c/package.json': JSON.stringify({ name: 'c', version: '1.0.0' }),
					'.github/workflows/release.yml':
						"on: { push: { tags: ['v*'] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        package: [a, b]\n    steps:\n      - run: npm publish --workspace ${{ matrix.package }}\n",
				};
		const planned = (files: Record<string, string>, id = 1) => plan(inMemory(files, id, 'octo/mono'));
		expect(target(stream(planned(matrixed(true)).graph, 'main'), 'crates-io').packages).toEqual([
			'pkg:cargo/a',
			'pkg:cargo/b',
		]);
		expect(target(stream(planned(matrixed(false)).graph, 'main'), 'npm').packages).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		const scoped = planned({
			'packages/core/package.json': JSON.stringify({ name: '@octo/core', version: '1.0.0' }),
			'packages/cli/package.json': JSON.stringify({ name: '@octo/cli', version: '1.0.0' }),
			'.github/workflows/release.yml': [
				"on: { push: { tags: ['v*'] } }",
				'jobs:',
				'  release:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: npx @octo/cli check',
				'      - run: cd packages/core && npm publish',
				'      - run: npm view @octo/cli version',
				'',
			].join('\n'),
		});
		expect(target(stream(scoped.graph, 'main'), 'npm').packages).toEqual(['pkg:npm/%40octo/core']);
		const excluded = planned({
			'Cargo.toml': '[workspace]\nmembers = ["a", "b", "examples"]\n',
			'a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
			'b/Cargo.toml': '[package]\nname = "b"\nversion = "1.0.0"\n',
			'examples/Cargo.toml': '[package]\nname = "examples"\nversion = "1.0.0"\n',
			'.github/workflows/release.yml': runWorkflow(
				"{ push: { tags: ['v*'] } }",
				'cargo publish --workspace --exclude examples',
			),
		});
		expect(target(stream(excluded.graph, 'main'), 'crates-io').packages).toEqual(['pkg:cargo/a', 'pkg:cargo/b']);
		const checked = planned({
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'.github/workflows/release.yml': [
				"on: { push: { tags: ['v*'] } }",
				'jobs:',
				'  check:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: cd packages/a && npm pack --dry-run',
				'  publish:',
				'    needs: check',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: cd packages/b && npm publish',
				'',
			].join('\n'),
		});
		expect(target(stream(checked.graph, 'main'), 'npm').packages).toEqual(['pkg:npm/b']);
		const generated = planned({
			'Cargo.toml': '[workspace]\nmembers = ["crates/tool"]\n[workspace.package]\nversion = "1.0.0"\n',
			'crates/tool/Cargo.toml': '[package]\nname = "tool"\nversion.workspace = true\n',
			'npm/targets.json': JSON.stringify({
				scope: '@octo',
				facade: '@octo/tool',
				targets: [{ pkg: 'tool-linux-x64', target: 'x86_64-unknown-linux-gnu' }],
			}),
			'npm/publish.js': 'execSync("npm publish", { cwd: dir });\n',
			'packages/theme/package.json': JSON.stringify({ name: '@octo/theme', version: '3.0.0' }),
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'node npm/publish.js'),
			'.github/workflows/theme.yml': runWorkflow(
				"{ push: { tags: ['theme-v*'] } }",
				'cd packages/theme && npm publish',
			),
		});
		expect(target(stream(generated.graph, 'theme'), 'npm').packages).toEqual(['pkg:npm/%40octo/theme']);
		expect(target(stream(generated.graph, 'main'), 'npm').packages).toEqual(['pkg:npm/%40octo/tool-linux-x64']);
		const extensions = planned({
			'ext/a/package.json': JSON.stringify({
				name: 'a',
				publisher: 'octo',
				version: '1.0.0',
				engines: { vscode: '^1.90.0' },
			}),
			'ext/b/package.json': JSON.stringify({
				name: 'b',
				publisher: 'octo',
				version: '1.0.0',
				engines: { vscode: '^1.90.0' },
			}),
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'cd ext/a && npx vsce publish'),
		});
		expect(target(stream(extensions.graph, 'main'), 'vscode-marketplace').packages).toEqual([
			'pkg:vscode-extension/octo/a',
		]);
		expect(omitted(extensions.graph, 'octo.b')).toContain('Visual Studio Marketplace');
		const mirrored = plan({
			repository: { id: 7, name: 'octo/tool', defaultBranch: 'main' },
			sha: 'a'.repeat(40),
			files: {
				'go.mod': 'module github.com/octo/tool\n\ngo 1.22\n',
				'.goreleaser.yaml': 'project_name: tool\nbuilds: [{ binary: tool }]\n',
				'.github/workflows/release.yml': runWorkflow(
					"{ push: { tags: ['v*'] } }",
					'gh release create "$GITHUB_REF_NAME" dist/* && gh release upload "$GITHUB_REF_NAME" plugin.wasm --repo octo/plugin',
				),
			},
			paths: ['go.mod', '.goreleaser.yaml', '.github/workflows/release.yml'],
			tags: ['v1.0.0'],
		});
		const releases = targets(stream(mirrored.graph, 'main'), 'github-release');
		expect(releases.map(entry => [entry.repository, entry.packages])).toEqual([
			[undefined, ['pkg:github/octo/tool']],
			['octo/plugin', []],
		]);
		expect(target(stream(mirrored.graph, 'main'), 'go-proxy').packages).toEqual(['pkg:golang/github.com/octo/tool']);
		const prefixed = planned({
			'foo/pyproject.toml': '[project]\nname = "foo"\nversion = "1.0.0"\n',
			'foo-bar/pyproject.toml': '[project]\nname = "foo-bar"\nversion = "1.0.0"\n',
			'.github/workflows/release.yml': [
				"on: { push: { tags: ['v*'] } }",
				'jobs:',
				'  release:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: cd foo && uv publish',
				'      - run: cd foo-bar && uv publish',
				'',
			].join('\n'),
		});
		expect(target(stream(prefixed.graph, 'main'), 'pypi').packages).toEqual(['pkg:pypi/foo', 'pkg:pypi/foo-bar']);
		expect(prefixed.graph.omissions).toEqual([]);
	});

	test('discovers the standalone tag release action as a GitHub release target', () => {
		const release = plan(inMemory(
			{
				'go.mod': 'module github.com/octo/tool\n\ngo 1.27.0\n',
				'.github/workflows/release.yml': [
					'name: Publish binaries',
					"on: { push: { tags: ['v*'] } }",
					'jobs:',
					'  release:',
					'    runs-on: ubuntu-latest',
					'    steps:',
					'      - uses: kjanat/beepboop/actions/publish-tagged-release@v1',
				].join('\n'),
			},
			1,
			'octo/tool',
		));
		expect(target(stream(release.graph, 'main'), 'github-release').jobs).toEqual(['release.yml#release']);
	});

	test('rehearsals, staging registries and release tooling', async () => {
		const tool = releaseManifest('tool');
		const planned = (files: Record<string, string>, id = 1) => plan(inMemory(files, id, 'octo/tool'));
		const publishes = (files: Record<string, string>) =>
			planned(files).graph.streams.flatMap(proposal => proposal.targets.map(entry => entry.destination));
		for (
			const run of [
				"npm publish --provenance ${{ inputs.dry-run && '--dry-run' || '' }}",
				'if [ "$DRY" = "1" ]; then npm publish --dry-run; else npm publish; fi',
				'pnpm exec changeset publish',
				'npx changeset publish',
				'npx lerna publish from-git --yes',
			]
		) {
			expect(
				publishes({
					'package.json': tool,
					'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", run),
				}),
			)
				.toEqual(['npm']);
		}
		expect(publishes({
			'package.json': tool,
			'.github/workflows/release.yml': runWorkflow('{ push: { branches: [main] } }', 'npx semantic-release'),
		})).toEqual(['github-release', 'npm']);
		expect(publishes({
			'package.json': tool,
			'.github/workflows/release.yml':
				'on: { push: { branches: [main] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: googleapis/release-please-action@v4\n        id: release\n      - if: ${{ steps.release.outputs.release_created }}\n        run: npm publish\n',
		})).toEqual(['github-release', 'npm']);
		expect(publishes({
			'package.json': tool,
			'.github/workflows/release.yml':
				'on: { push: { branches: [main] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: changesets/action@v1\n        with:\n          publish: npm run release\n',
		})).toEqual(['npm']);
		const py = '[project]\nname = "tool"\nversion = "1.0.0"\n';
		expect(publishes({
			'pyproject.toml': py,
			'.github/workflows/release.yml': runWorkflow(
				'{ push: { branches: [main] } }',
				'python -m twine upload --repository testpypi dist/*',
			),
		})).toEqual([]);
		expect(publishes({
			'pyproject.toml': py,
			'.github/workflows/release.yml':
				'on: { push: { branches: [main] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: pypa/gh-action-pypi-publish@release/v1\n        with: { repository-url: https://test.pypi.org/legacy/ }\n',
		})).toEqual([]);
		expect(publishes({
			'.goreleaser.yaml': 'project_name: tool\nbuilds: [{ binary: tool }]\n',
			'go.mod': 'module github.com/octo/tool\n\ngo 1.22\n',
			'.github/workflows/ci.yml':
				'on: { pull_request: {}, push: { tags: ["v*"] } }\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: goreleaser/goreleaser-action@v6\n        with: { args: release --clean --skip-publish }\n',
		})).toEqual([]);
		const crate = '[package]\nname = "tool"\nversion = "1.0.0"\n';
		expect(
			publishes({
				'Cargo.toml': crate,
				'.github/workflows/check.yml': runWorkflow('{ pull_request: {} }', 'cargo release --no-confirm'),
			}),
		)
			.toEqual([]);
		expect(
			publishes({
				'Cargo.toml': crate,
				'.github/workflows/release.yml': runWorkflow(
					"{ push: { tags: ['v*'] } }",
					'cargo release --execute --no-confirm',
				),
			}),
		)
			.toEqual(['crates-io']);
		expect(publishes({
			'Cargo.toml': '[workspace]\nmembers = ["a"]\n',
			'a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
			'.github/workflows/release.yml': runWorkflow(
				"{ push: { tags: ['v*'] } }",
				'cargo workspaces publish --from-git --yes',
			),
		})).toEqual(['crates-io']);
		const scripted = async (files: Record<string, string>) => snapshotFrom(files, 2, 'octo/tool');
		const release = "import { $ } from 'bun';\nawait $`npm publish`;\n";
		for (
			const run of ['npx tsx scripts/release.ts', 'pnpm tsx scripts/release.ts', 'node --import tsx scripts/release.ts']
		) {
			const snapshot = await scripted({
				'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
				'scripts/release.ts': release,
				'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", run),
			});
			expect(destinations(stream(plan(snapshot).graph, 'main'))).toEqual(['npm']);
		}
		const deno = await scripted({
			'jsr.json': JSON.stringify({ name: '@octo/tool', version: '1.0.0', exports: './mod.ts' }),
			'scripts/release.ts': "await new Deno.Command('deno', { args: ['publish'] }).output();\n",
			'.github/workflows/release.yml': runWorkflow(
				"{ push: { tags: ['v*'] } }",
				'deno run -A --config deno.json scripts/release.ts',
			),
		});
		expect(destinations(stream(plan(deno).graph, 'main'))).toEqual(['jsr']);
		expect(publishes({
			'package.json': tool,
			'.github/actions/publish/action.yml':
				'runs:\n  using: composite\n  steps:\n    - shell: bash\n      run: npm publish\n',
			'.github/workflows/release.yml':
				"on: { push: { tags: ['v*'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: octo/tool/.github/actions/publish@main\n",
		})).toEqual(['npm']);
	});

	test('workspace selectors, recipe directories and task dependencies', async () => {
		const mono = (run: string, extra: Record<string, string> = {}): Record<string, string> => ({
			'package.json': JSON.stringify({
				name: 'root',
				private: true,
				workspaces: ['packages/*'],
				scripts: { release: 'echo root' },
			}),
			'packages/a/package.json': releaseManifest('a'),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0', scripts: { build: 'tsc' } }),
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", run),
			...extra,
		});
		const packages = (files: Record<string, string>, id = 1) => selection(files, id, 'npm');
		for (
			const run of [
				'npm run release -w packages/a',
				'npm run release --workspace=packages/a',
				'pnpm --filter a run release',
				'pnpm -r run release',
				'yarn workspace a run release',
				'yarn --cwd packages/a release',
				'yarn workspace a npm publish',
				'pnpm --filter ./packages/a publish',
				'pnpm publish --filter a',
				'pnpm -F a publish',
			]
		) expect(packages(mono(run))).toEqual(['pkg:npm/a']);
		expect(packages(mono('cd packages/a && npm publish && cd ../b && npm publish'))).toEqual([
			'pkg:npm/a',
			'pkg:npm/b',
		]);
		expect(packages(mono('make release', { Makefile: 'release:\n\t@cd packages/a && npm publish\n' }))).toEqual([
			'pkg:npm/a',
		]);
		const built = async (files: Record<string, string>) => snapshotFrom(files, 3, 'octo/mono');
		const nested = await built(
			mono('make -C packages/a release', { 'packages/a/Makefile': 'release:\n\tnpm publish\n' }),
		);
		expect(nested.files['packages/a/Makefile']).toBeDefined();
		expect(target(stream(plan(nested).graph, 'main'), 'npm').packages).toEqual(['pkg:npm/a']);
		const recursive = await built(mono('make release', {
			Makefile: 'release:\n\t$(MAKE) -C packages/a publish\n',
			'packages/a/Makefile': 'publish:\n\tnpm publish\n',
		}));
		expect(target(stream(plan(recursive).graph, 'main'), 'npm').packages).toEqual(['pkg:npm/a']);
		const tool = JSON.stringify({ name: 'tool', version: '1.0.0' });
		const single = (files: Record<string, string>) =>
			destinations(
				stream(
					plan(inMemory(files, 4, 'octo/tool')).graph,
					'main',
				),
			);
		expect(single({
			'package.json': tool,
			'mise.toml':
				'[tasks.release]\ndepends = ["build", "publish"]\n\n[tasks.build]\nrun = "echo build"\n\n[tasks.publish]\nrun = "npm publish"\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'mise run release'),
		})).toEqual(['npm']);
		expect(single({
			'package.json': tool,
			'mise.toml':
				'[tasks.release]\nrun = [{ task = "build" }, "echo done", { tasks = ["lint", "publish"] }]\n\n[tasks.build]\nrun = "echo build"\n\n[tasks.lint]\nrun = "echo lint"\n\n[tasks.publish]\nrun = "npm publish"\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'mise run release'),
		})).toEqual(['npm']);
		expect(single({
			'package.json': tool,
			'mise.toml':
				'[tasks.release]\nrun = "echo release"\ndepends = [["build", "--fast"], { task = "publish" }]\n\n[tasks.build]\nrun = "echo build"\n\n[tasks.publish]\nrun = "npm publish"\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'mise run release'),
		})).toEqual(['npm']);
		expect(single({
			'package.json': tool,
			justfile:
				'release version: build (publish version)\n\nbuild:\n\techo build\n\npublish version:\n\tnpm publish --tag {{version}}\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'just release 1.2.3'),
		})).toEqual(['npm']);
		const matrixed: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0', workspaces: ['packages/*'] }),
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'.github/workflows/release.yml':
				"on: { push: { tags: ['v*'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        dir: [packages/a, packages/b]\n    steps:\n      - working-directory: ${{ matrix.dir }}\n        run: npm publish\n",
		};
		expect(packages(matrixed, 5)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		expect(packages({
			...matrixed,
			'.github/workflows/release.yml':
				"on: { push: { tags: ['v*'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        dir: [packages/a, packages/b]\n        exclude:\n          - dir: packages/b\n    steps:\n      - working-directory: ${{ matrix.dir }}\n        run: npm publish\n",
		}, 6)).toEqual(['pkg:npm/a']);
		expect(packages({
			...matrixed,
			'.github/workflows/release.yml':
				"on: { push: { tags: ['v*'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        dir: [packages/a, packages/b]\n        os: [linux, windows]\n        exclude:\n          - dir: packages/b\n            os: windows\n    steps:\n      - working-directory: ${{ matrix.dir }}\n        run: npm publish\n",
		}, 7)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
	});

	test('python modules publish from the invoking directory and root package entry points', async () => {
		const modulePlan = async (files: Record<string, string>, id: number) => {
			const snapshot = await snapshotFrom(files, id, 'octo/mono');
			return { snapshot, graph: plan(snapshot).graph };
		};
		const workspace = {
			'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0', workspaces: ['packages/*'] }),
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
		};
		const nested = await modulePlan({
			...workspace,
			'tooling/release.py': 'import os\nos.system("npm publish")\n',
			'.github/workflows/release.yml':
				`on: { push: { tags: ['v*'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: packages/a\n        run: python -m tooling.release\n`,
		}, 8);
		expect(target(stream(nested.graph, 'main'), 'npm').packages).toEqual(['pkg:npm/a']);
		const entry = await modulePlan({
			'pyproject.toml': '[project]\nname = "tool"\nversion = "1.0.0"\n',
			'tooling/release/__main__.py': 'import subprocess\nsubprocess.run("twine upload dist/*", shell=True)\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'python -m tooling.release'),
		}, 9);
		expect(entry.snapshot.files['tooling/release/__main__.py']).toBeDefined();
		expect(target(stream(entry.graph, 'main'), 'pypi').packages).toEqual(['pkg:pypi/tool']);
	});

	test('actions referenced by the repository name are fetched and traversed', async () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
			'actions/publish/action.yml':
				'name: publish\nruns:\n  using: composite\n  steps:\n    - shell: bash\n      run: npm publish\n',
			'.github/workflows/release.yml':
				"on: { push: { tags: ['v*'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: octo/tool/actions/publish@main\n",
		};
		const snapshot = await snapshotFrom(files, 10, 'octo/tool');
		expect(snapshot.files['actions/publish/action.yml']).toBe(files['actions/publish/action.yml']);
		expect(target(stream(plan(snapshot).graph, 'main'), 'npm').packages).toEqual(['pkg:npm/tool']);
	});

	test('job defaults, parent paths, cargo commands, tag refs and npm workspaces select their own packages', async () => {
		const planned = (files: Record<string, string>, id: number) => plan(inMemory(files, id, 'octo/mono'));
		const selected = (files: Record<string, string>, id: number, destination: ObservedDestination) =>
			[...selection(files, id, destination)].sort();
		const workspace = {
			'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0', workspaces: ['packages/*'] }),
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
		};
		const release = (steps: string, extra = '') => workflowJob("{ push: { tags: ['v*'] } }", steps, extra);
		expect(selected(
			{
				...workspace,
				'.github/workflows/release.yml': release(
					'      - run: npm publish\n',
					'    strategy:\n      matrix:\n        pkg: [a]\n    defaults:\n      run:\n        working-directory: packages/${{ matrix.pkg }}\n',
				),
			},
			20,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				...workspace,
				'scripts/publish.sh': 'npm publish\n',
				'.github/workflows/release.yml': release(
					'      - working-directory: packages/a\n        run: bash ../../scripts/publish.sh\n',
				),
			},
			21,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				'Cargo.toml': '[workspace]\nmembers = ["crates/a", "crates/b"]\n',
				'crates/a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
				'crates/b/Cargo.toml': '[package]\nname = "b"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release(
					'      - run: cargo publish -p a\n      - run: cargo publish --manifest-path crates/b/Cargo.toml\n',
				),
			},
			22,
			'crates-io',
		)).toEqual(['pkg:cargo/a', 'pkg:cargo/b']);
		expect(selected(
			{
				...workspace,
				'.github/workflows/release.yml': release('      - run: npm publish --workspaces\n'),
			},
			23,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		expect(selected(
			{
				...workspace,
				'.github/workflows/release.yml': release('      - run: npm publish --workspaces --include-workspace-root\n'),
			},
			24,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b', 'pkg:npm/root-tool']);
		expect(selected(
			{
				...workspace,
				'examples/demo/package.json': JSON.stringify({ name: 'demo', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: npm publish --workspaces\n'),
			},
			26,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		expect(selected(
			{
				'Cargo.toml': '[workspace]\nmembers = ["crates/a", "crates/b"]\n',
				'crates/a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
				'crates/b/Cargo.toml': '[package]\nname = "b"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release(
					'      - working-directory: crates\n        run: cargo publish --manifest-path a/Cargo.toml\n',
				),
			},
			27,
			'crates-io',
		)).toEqual(['pkg:cargo/a']);
		expect(selected(
			{
				...workspace,
				'examples/demo/package.json': JSON.stringify({ name: 'demo', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: npm publish --workspaces --include-workspace-root\n'),
			},
			28,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b', 'pkg:npm/root-tool']);
		expect(selected(
			{
				...workspace,
				'scripts/publish.sh': 'npm publish\n',
				'.github/workflows/release.yml': release(
					'      - run: |\n          cd packages/a\n          bash ../../scripts/publish.sh\n          cd ../b\n          bash ../../scripts/publish.sh\n',
				),
			},
			29,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
				'scripts/release.sh': 'npm publish\n',
				'.github/workflows/release.yml': release('      - run: npm publish --dry-run && bash scripts/release.sh\n'),
			},
			30,
			'npm',
		)).toEqual(['pkg:npm/tool']);
		const scoped = selected(
			{
				'package.json': JSON.stringify({
					name: 'root-tool',
					version: '1.0.0',
					workspaces: ['packages/*'],
					scripts: { release: 'echo release' },
				}),
				'packages/a/package.json': JSON.stringify({
					name: '@scope/a',
					version: '1.0.0',
					scripts: { release: 'npm publish' },
				}),
				'.github/workflows/release.yml': release('      - run: npm run release -w @scope/a\n'),
			},
			31,
			'npm',
		);
		expect(scoped).toHaveLength(1);
		expect(scoped[0]).toContain('scope');
		expect(selected(
			{
				...workspace,
				'tooling/release.py': 'print("rehearse")\n',
				'packages/a/tooling/release.py': 'import os\nos.system("npm publish")\n',
				'.github/workflows/release.yml': release(
					'      - working-directory: packages/a\n        run: python -m tooling.release\n',
				),
			},
			32,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				...workspace,
				'.github/workflows/publish.yml':
					'on:\n  workflow_call:\n    inputs:\n      directory:\n        type: string\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: ${{ inputs.directory }}\n        run: npm publish\n',
				'.github/workflows/release.yml':
					"on: { push: { tags: ['v*'] } }\njobs:\n  a:\n    uses: ./.github/workflows/publish.yml\n    with:\n      directory: packages/a\n  b:\n    uses: ./.github/workflows/publish.yml\n    with:\n      directory: packages/b\n",
			},
			33,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		expect(selected(
			{
				...workspace,
				'actions/publish/action.yml':
					'name: publish\ninputs:\n  directory:\n    required: true\nruns:\n  using: composite\n  steps:\n    - shell: bash\n      working-directory: ${{ inputs.directory }}\n      run: npm publish\n',
				'.github/workflows/release.yml':
					"on: { push: { tags: ['v*'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ./actions/publish\n        with:\n          directory: packages/a\n",
			},
			34,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				...workspace,
				'.github/workflows/release.yml': release(
					'      - working-directory: ${{ matrix.directory }}\n        run: ${{ matrix.command }}\n',
					'    strategy:\n      matrix:\n        include:\n          - directory: packages/a\n            command: npm publish\n          - directory: packages/b\n            command: echo skip\n',
				),
			},
			38,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				...workspace,
				'actions/publish/action.yml':
					'name: publish\ninputs:\n  directory:\n    default: packages/a\nruns:\n  using: composite\n  steps:\n    - shell: bash\n      working-directory: ${{ inputs.directory }}\n      run: npm publish\n',
				'.github/workflows/release.yml': release('      - uses: ./actions/publish\n'),
			},
			39,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				...workspace,
				'.github/workflows/publish.yml':
					'on:\n  workflow_call:\n    inputs:\n      directory:\n        type: string\n        default: packages/a\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: ${{ inputs.directory }}\n        run: npm publish\n',
				'.github/workflows/release.yml':
					"on: { push: { tags: ['v*'] } }\njobs:\n  release:\n    uses: ./.github/workflows/publish.yml\n",
			},
			40,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				...workspace,
				'packages/a/package.json': JSON.stringify({
					name: 'a',
					version: '1.0.0',
					scripts: { release: 'npm publish' },
				}),
				'tooling/release.py': 'import subprocess\nsubprocess.run("""\nnpm run release\n""", shell=True)\n',
				'.github/workflows/release.yml': release(
					'      - working-directory: packages/a\n        run: python -m tooling.release\n',
				),
			},
			41,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				...workspace,
				'.github/workflows/c.yml':
					'on:\n  workflow_call:\n    inputs:\n      directory:\n        type: string\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: ${{ inputs.directory }}\n        run: npm publish\n',
				'.github/workflows/b.yml':
					'on:\n  workflow_call:\n    inputs:\n      directory:\n        type: string\njobs:\n  forward:\n    uses: ./.github/workflows/c.yml\n    with:\n      directory: ${{ inputs.directory }}\n',
				'.github/workflows/a.yml':
					"on: { push: { tags: ['v*'] } }\njobs:\n  start:\n    uses: ./.github/workflows/b.yml\n    with:\n      directory: packages/a\n",
			},
			42,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				...workspace,
				'actions/publish/action.yml':
					'name: publish\ninputs:\n  directory:\n    required: true\nruns:\n  using: composite\n  steps:\n    - shell: bash\n      working-directory: ${{ inputs.directory }}\n      run: npm publish\n',
				'.github/workflows/release.yml': release(
					'      - uses: ./actions/publish\n        with:\n          directory: ${{ matrix.directory }}\n',
					'    strategy:\n      matrix:\n        directory: [packages/a, packages/b]\n',
				),
			},
			43,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		const callee =
			'on:\n  workflow_call:\n    inputs:\n      directory:\n        type: string\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: ${{ inputs.directory }}\n        run: npm publish\n';
		const caller = (tag: string, directory: string) =>
			`on: { push: { tags: ['${tag}-v*'] } }\njobs:\n  release:\n    uses: ./.github/workflows/publish.yml\n    with:\n      directory: ${directory}\n`;
		const separate = planned({
			...workspace,
			'.github/workflows/publish.yml': callee,
			'.github/workflows/a.yml': caller('a', 'packages/a'),
			'.github/workflows/b.yml': caller('b', 'packages/b'),
		}, 35);
		expect(
			separate.graph.streams.map(proposal =>
				proposal.targets.filter(entry => entry.destination === 'npm').flatMap(entry => entry.packages)
			).sort(),
		).toEqual([['pkg:npm/a'], ['pkg:npm/b']]);
		expect(selected(
			{
				...workspace,
				'.github/workflows/publish.yml': callee,
				'.github/workflows/release.yml':
					"on: { push: { tags: ['v*'] } }\njobs:\n  release:\n    strategy:\n      matrix:\n        directory: [packages/a, packages/b]\n    uses: ./.github/workflows/publish.yml\n    with:\n      directory: ${{ matrix.directory }}\n",
			},
			44,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		expect(selected(
			{
				...workspace,
				'scripts/publish.sh': 'npm publish\n',
				'.github/workflows/release.yml': release(
					'      - run: cd packages/a && bash ../../scripts/publish.sh && cd ../b && bash ../../scripts/publish.sh\n',
				),
			},
			45,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		expect(selected(
			{
				...workspace,
				'.github/workflows/release.yml': release(
					'      - run: cd packages/${{ matrix.pkg }} && npm publish\n',
					'    strategy:\n      matrix:\n        pkg: [a, b]\n',
				),
			},
			46,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		const parentFiles: Record<string, string> = {
			...workspace,
			'packages/scripts/publish.sh': 'npm publish\n',
			'.github/workflows/release.yml': release(
				'      - working-directory: packages/a\n        run: bash ../scripts/publish.sh\n',
			),
		};
		const parentSnapshot = await snapshotFrom(parentFiles, 47, 'octo/mono');
		expect(parentSnapshot.files['packages/scripts/publish.sh']).toBe('npm publish\n');
		expect([...target(stream(plan(parentSnapshot).graph, 'main'), 'npm').packages].sort()).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				...workspace,
				'packages/a/package.json': releaseManifest('a'),
				'packages/b/package.json': releaseManifest('b'),
				'.github/workflows/release.yml': release('      - run: npm run release --workspaces\n'),
			},
			49,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		expect(selected(
			{
				...workspace,
				'packages/a/package.json': releaseManifest('a'),
				'examples/demo/package.json': releaseManifest('demo'),
				'.github/workflows/release.yml': release('      - run: npm run release --workspaces\n'),
			},
			51,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				'Cargo.toml': '[package]\nname = "root-crate"\nversion = "1.0.0"\n\n[workspace]\nmembers = ["crates/a"]\n',
				'src/lib.rs': '',
				'crates/a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release(
					'      - working-directory: crates/a\n        run: cargo publish\n      - run: cargo publish\n',
				),
			},
			50,
			'crates-io',
		)).toEqual(['pkg:cargo/a', 'pkg:cargo/root-crate']);
		const repeated: Record<string, string> = {
			...workspace,
			'packages/a/package.json': releaseManifest('a'),
			'packages/b/package.json': releaseManifest('b'),
			'.github/workflows/release.yml': release('      - run: npm run release -w a -w b\n'),
		};
		const modeled = workflowModels(inMemory(repeated, 52, 'octo/mono'));
		expect(
			modeled.flatMap(model => model.jobs.flatMap(job => job.effects)).flatMap(effect =>
				effect.kind === 'publish' ? effect.directory ?? [] : []
			).sort(),
		).toEqual(['packages/a', 'packages/b']);
		const matrixFiles: Record<string, string> = {
			...workspace,
			'packages/a/scripts/publish.sh': 'npm publish\n',
			'packages/b/scripts/publish.sh': 'npm publish\n',
			'.github/workflows/release.yml': release(
				'      - working-directory: ${{ matrix.directory }}\n        run: bash scripts/publish.sh\n',
				'    strategy:\n      matrix:\n        directory: [packages/a, packages/b]\n',
			),
		};
		const matrixSnapshot = await snapshotFrom(matrixFiles, 53, 'octo/mono');
		expect(Object.keys(matrixSnapshot.files).filter(path => path.endsWith('scripts/publish.sh')).sort()).toEqual([
			'packages/a/scripts/publish.sh',
			'packages/b/scripts/publish.sh',
		]);
		expect([...target(stream(plan(matrixSnapshot).graph, 'main'), 'npm').packages].sort()).toEqual([
			'pkg:npm/a',
			'pkg:npm/b',
		]);
		const built = (files: Record<string, string>, id: number) => snapshotFrom(files, id, 'octo/mono');
		const pnpm = await built({
			'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
			'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n",
			'packages/a/package.json': releaseManifest('a'),
			'examples/demo/package.json': releaseManifest('demo'),
			'.github/workflows/release.yml': release('      - run: pnpm -r run release\n'),
		}, 54);
		expect([...target(stream(plan(pnpm).graph, 'main'), 'npm').packages].sort()).toEqual(['pkg:npm/a']);
		const miseHelper = await built({
			'package.json': JSON.stringify({ name: 'root', version: '1.0.0' }),
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/a/scripts/publish.sh': 'npm publish\n',
			'mise.toml': '[tasks.release]\ndir = "packages/a"\nrun = "bash scripts/publish.sh"\n',
			'.github/workflows/release.yml': release('      - run: mise run release\n'),
		}, 158);
		expect(Object.keys(miseHelper.files)).toContain('packages/a/scripts/publish.sh');
		expect([...target(stream(plan(miseHelper).graph, 'main'), 'npm').packages]).toEqual(['pkg:npm/a']);
		const chained = await built({
			'package.json': JSON.stringify({ name: 'root', version: '1.0.0' }),
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/a/scripts/publish.sh': 'npm publish\n',
			'.github/workflows/release.yml': release(
				'      - run: |\n          cd packages/a\n          cd scripts\n          bash publish.sh\n',
			),
		}, 162);
		expect(Object.keys(chained.files)).toContain('packages/a/scripts/publish.sh');
		const workingDirectory = await built({
			'package.json': JSON.stringify({ name: 'root', version: '1.0.0' }),
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/a/scripts/publish.sh': 'npm publish\n',
			'.github/workflows/release.yml': release(
				'      - working-directory: packages/a\n        run: cd scripts && bash publish.sh\n',
			),
		}, 163);
		expect(Object.keys(workingDirectory.files)).toContain('packages/a/scripts/publish.sh');
		const reusableScripts = await built({
			...workspace,
			'packages/a/scripts/publish.sh': 'npm publish\n',
			'.github/workflows/publish.yml':
				'on:\n  workflow_call:\n    inputs:\n      directory:\n        type: string\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: ${{ inputs.directory }}\n        run: bash scripts/publish.sh\n',
			'.github/workflows/release.yml':
				"on: { push: { tags: ['v*'] } }\njobs:\n  release:\n    uses: ./.github/workflows/publish.yml\n    with:\n      directory: packages/a\n",
		}, 55);
		expect(reusableScripts.files['packages/a/scripts/publish.sh']).toBe('npm publish\n');
		expect(selected(
			{
				'Cargo.toml': '[workspace]\nmembers = ["crates/a", "crates/b"]\n',
				'crates/a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
				'crates/b/Cargo.toml': '[package]\nname = "b"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release('      - run: cargo publish --package=a\n'),
			},
			56,
			'crates-io',
		)).toEqual(['pkg:cargo/a']);
		expect(selected(
			{
				'package.json': JSON.stringify({
					name: 'root-tool',
					version: '1.0.0',
					scripts: { prepublishOnly: 'npm --prefix packages/a publish' },
				}),
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: npm publish\n'),
			},
			57,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/root-tool']);
		const prefixedCallee =
			'on:\n  workflow_call:\n    inputs:\n      directory:\n        type: string\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm --prefix ${{ inputs.directory }} publish\n';
		const prefixed = planned({
			...workspace,
			'.github/workflows/publish.yml': prefixedCallee,
			'.github/workflows/a.yml': caller('a', 'packages/a'),
			'.github/workflows/b.yml': caller('b', 'packages/b'),
		}, 58);
		expect(
			prefixed.graph.streams.map(proposal =>
				proposal.targets.filter(entry => entry.destination === 'npm').flatMap(entry => entry.packages)
			).sort(),
		).toEqual([['pkg:npm/a'], ['pkg:npm/b']]);
		expect(selected(
			{
				'Cargo.toml': '[workspace]\nmembers = ["crates/a", "crates/b"]\ndefault-members = ["crates/a"]\n',
				'crates/a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
				'crates/b/Cargo.toml': '[package]\nname = "b"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release('      - run: cargo publish\n'),
			},
			59,
			'crates-io',
		)).toEqual(['pkg:cargo/a']);
		const nestedScripts = await built({
			...workspace,
			'packages/a/scripts/publish.sh': 'npm publish\n',
			'.github/workflows/c.yml':
				'on:\n  workflow_call:\n    inputs:\n      directory:\n        type: string\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: ${{ inputs.directory }}\n        run: bash scripts/publish.sh\n',
			'.github/workflows/b.yml':
				'on:\n  workflow_call:\n    inputs:\n      directory:\n        type: string\njobs:\n  forward:\n    uses: ./.github/workflows/c.yml\n    with:\n      directory: ${{ inputs.directory }}\n',
			'.github/workflows/a.yml':
				"on: { push: { tags: ['v*'] } }\njobs:\n  start:\n    uses: ./.github/workflows/b.yml\n    with:\n      directory: packages/a\n",
		}, 60);
		expect(nestedScripts.files['packages/a/scripts/publish.sh']).toBe('npm publish\n');
		const compositeScripts = await built({
			...workspace,
			'packages/a/scripts/publish.sh': 'npm publish\n',
			'actions/publish/action.yml':
				'inputs:\n  directory:\n    required: true\nruns:\n  using: composite\n  steps:\n    - shell: bash\n      working-directory: ${{ inputs.directory }}\n      run: bash scripts/publish.sh\n',
			'.github/workflows/release.yml': release(
				'      - uses: ./actions/publish\n        with:\n          directory: packages/a\n',
			),
		}, 63);
		expect(compositeScripts.files['packages/a/scripts/publish.sh']).toBe('npm publish\n');
		expect(selected(
			{
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release(
					'      - working-directory: packages/a\n        run: npm --prefix ../b publish\n',
				),
			},
			64,
			'npm',
		)).toEqual(['pkg:npm/b']);
		expect(selected(
			{
				'package.json': releaseManifest('root-tool'),
				'.github/workflows/release.yml': release('      - run: pnpm release\n'),
			},
			65,
			'npm',
		)).toEqual(['pkg:npm/root-tool']);
		expect(selected(
			{
				'Cargo.toml': '[workspace]\nmembers = ["crates/a", "crates/b"]\n',
				'crates/a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
				'crates/b/Cargo.toml': '[package]\nname = "b"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release(
					'      - run: cargo publish --workspace --manifest-path crates/a/Cargo.toml\n',
				),
			},
			66,
			'crates-io',
		)).toEqual(['pkg:cargo/a', 'pkg:cargo/b']);
		const rootTool = { 'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }) };
		expect(
			planned({
				...rootTool,
				'.github/workflows/release.yml': release('      - run: echo "To release, run npm publish"\n'),
			}, 67).graph.streams,
		).toEqual([]);
		expect(selected(
			{
				...rootTool,
				'.github/workflows/release.yml': release('      - run: echo "$(npm publish)"\n'),
			},
			68,
			'npm',
		)).toEqual(['pkg:npm/root-tool']);
		expect(selected(
			{
				...rootTool,
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/a/publish.sh': 'npm publish\n',
				'packages/a/action.yml':
					'runs:\n  using: composite\n  steps:\n    - shell: bash\n      working-directory: ${{ github.action_path }}\n      run: bash publish.sh\n',
				'.github/workflows/release.yml': release('      - uses: ./packages/a\n'),
			},
			69,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				'package.json': JSON.stringify({
					name: 'root-tool',
					version: '1.0.0',
					workspaces: ['packages/*'],
					scripts: { release: 'npm publish' },
				}),
				'packages/a/package.json': releaseManifest('a'),
				'.github/workflows/release.yml': release(
					'      - run: npm run release --workspaces --include-workspace-root\n',
				),
			},
			70,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/root-tool']);
		expect(
			planned({
				'Cargo.toml': '[package]\nname = "widget"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release('      - run: cargo publish --registry private\n'),
			}, 71).graph.streams,
		).toEqual([]);
		expect(selected(
			{
				'Cargo.toml': '[package]\nname = "widget"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release('      - run: cargo publish --registry crates-io\n'),
			},
			72,
			'crates-io',
		)).toEqual(['pkg:cargo/widget']);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				Makefile: 'release:\n\tcd packages/a && npm publish\n\tcd packages/b && npm publish\n',
				'.github/workflows/release.yml': release('      - run: make release\n'),
			},
			73,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		const extensionJob = (id: string, tag: string, directory: string) =>
			`  ${id}:\n    runs-on: ubuntu-latest\n    if: startsWith(github.ref, 'refs/tags/${tag}')\n    steps:\n      - working-directory: ${directory}\n        run: npx vsce publish\n`;
		const extensionPackage = (name: string) =>
			JSON.stringify({ name, version: '1.0.0', publisher: 'acme', engines: { vscode: '^1.90.0' } });
		const perJob = planned({
			'ext/a/package.json': extensionPackage('a'),
			'ext/b/package.json': extensionPackage('b'),
			'.github/workflows/release.yml': `on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n${
				extensionJob('a', 'a-v', 'ext/a')
			}${extensionJob('b', 'b-v', 'ext/b')}`,
		}, 74);
		expect(
			perJob.graph.streams.flatMap(proposal =>
				proposal.targets.filter(entry => entry.destination === 'vscode-marketplace').map(entry => entry.sources)
			),
		).toContainEqual({
			'release.yml#a': ['pkg:vscode-extension/acme/a'],
			'release.yml#b': ['pkg:vscode-extension/acme/b'],
		});
		const configured = (registry: string, id: number) =>
			planned({
				'package.json': JSON.stringify({ name: 'widget', version: '1.0.0', publishConfig: { registry } }),
				'.github/workflows/release.yml': release('      - run: npm publish\n'),
			}, id);
		const github = configured('https://npm.pkg.github.com', 75);
		expect(target(stream(github.graph, 'main'), 'npm').packages).toEqual([]);
		expect(github.choices.flatMap(choice => choice.mustPublish)).toEqual([]);
		expect(
			target(stream(configured('https://registry.npmjs.org/', 76).graph, 'main'), 'npm').packages,
		).toEqual(['pkg:npm/widget']);
		expect(selected(
			{
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release(
					'      - working-directory: packages/a\n        run: npm publish ../b\n',
				),
			},
			77,
			'npm',
		)).toEqual(['pkg:npm/b']);
		expect(selected(
			{
				'Cargo.toml':
					'[package]\nname = "root-crate"\nversion = "1.0.0"\n\n[workspace]\nmembers = ["crates/a"]\ndefault-members = ["crates/a"]\n',
				'src/lib.rs': '',
				'crates/a/Cargo.toml': '[package]\nname = "a"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release('      - run: cargo publish\n'),
			},
			78,
			'crates-io',
		)).toEqual(['pkg:cargo/a']);
		const releasing = {
			'package.json': releaseManifest('widget'),
		};
		expect(
			planned({
				...releasing,
				'.github/workflows/release.yml': release(
					'      - run: echo "To release, run npm run release -- --tag latest"\n',
				),
			}, 79).graph.streams,
		).toEqual([]);
		expect(selected(
			{
				...releasing,
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: npm run release -- ./packages/a\n'),
			},
			80,
			'npm',
		)).toEqual(['pkg:npm/a']);
		const guarded = planned({
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'.github/workflows/release.yml':
				"on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - if: startsWith(github.ref, 'refs/tags/a-v')\n        working-directory: packages/a\n        run: npm publish\n      - if: startsWith(github.ref, 'refs/tags/b-v')\n        working-directory: packages/b\n        run: npm publish\n",
		}, 81);
		const bindings = guarded.choices.flatMap(choice => choice.observe ?? []);
		expect(bindings.find(binding => binding.ref === 'refs/tags/a-v*')?.publications).toEqual(['pkg:npm/a']);
		expect(bindings.find(binding => binding.ref === 'refs/tags/b-v*')?.publications).toEqual(['pkg:npm/b']);
		const asked: string[] = [];
		const releaseFiles: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'widget', version: '1.2.0' }),
			'.github/workflows/release.yml':
				'on: { release: { types: [published] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
		};
		const releaseSnapshot = await Effect.runPromise(buildSnapshot({
			...source(releaseFiles, 82, 'octo/widget'),
			tags: prefixes => {
				asked.push(...prefixes);
				return Effect.succeed(prefixes.includes('') ? ['widget-v1.2.0'] : []);
			},
		}));
		expect(asked).toContain('');
		expect(releaseSnapshot.tags).toEqual(['widget-v1.2.0']);
		expect(selected(
			{
				'Cargo.toml': '[workspace]\nmembers = ["crates/public-tool", "crates/internal-tool"]\n',
				'crates/public-tool/Cargo.toml': '[package]\nname = "public-tool"\nversion = "1.0.0"\n',
				'crates/internal-tool/Cargo.toml': '[package]\nname = "internal-tool"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release("      - run: cargo publish --workspace --exclude 'internal-*'\n"),
			},
			83,
			'crates-io',
		)).toEqual(['pkg:cargo/public-tool']);
		const composed = planned({
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'actions/publish/action.yml':
				"runs:\n  using: composite\n  steps:\n    - if: startsWith(github.ref, 'refs/tags/a-v')\n      shell: bash\n      working-directory: packages/a\n      run: npm publish\n    - if: startsWith(github.ref, 'refs/tags/b-v')\n      shell: bash\n      working-directory: packages/b\n      run: npm publish\n",
			'.github/workflows/release.yml':
				"on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ./actions/publish\n",
		}, 84);
		const composedBindings = composed.choices.flatMap(choice => choice.observe ?? []);
		expect(composedBindings.find(binding => binding.ref === 'refs/tags/a-v*')?.publications).toEqual(['pkg:npm/a']);
		expect(composedBindings.find(binding => binding.ref === 'refs/tags/b-v*')?.publications).toEqual(['pkg:npm/b']);
		const guardedPrefix = planned({
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'.github/workflows/release.yml':
				"on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - if: startsWith(github.ref, 'refs/tags/a-v')\n        run: npm --prefix packages/a publish\n      - if: startsWith(github.ref, 'refs/tags/b-v')\n        run: npm --prefix packages/b publish\n",
		}, 85);
		const guardedPrefixBindings = guardedPrefix.choices.flatMap(choice => choice.observe ?? []);
		expect(guardedPrefixBindings.find(binding => binding.ref === 'refs/tags/a-v*')?.publications).toEqual([
			'pkg:npm/a',
		]);
		expect(guardedPrefixBindings.find(binding => binding.ref === 'refs/tags/b-v*')?.publications).toEqual([
			'pkg:npm/b',
		]);
		const helperFiles: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
			'scripts/publish.sh': 'npm publish\n',
			'actions/publish/action.yml':
				"runs:\n  using: composite\n  steps:\n    - if: startsWith(github.ref, 'refs/tags/a-v')\n      shell: bash\n      run: bash scripts/publish.sh\n    - if: startsWith(github.ref, 'refs/tags/b-v')\n      shell: bash\n      run: bash scripts/publish.sh\n",
			'.github/workflows/release.yml':
				"on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ./actions/publish\n",
		};
		const helperJob = workflowModels(inMemory(helperFiles, 86, 'octo/widget')).flatMap(model => model.jobs).flatMap(
			job => job.effects,
		).flatMap(effect => effect.kind === 'publish' ? effect.condition ?? [] : []);
		expect(helperJob.some(condition => condition.includes('a-v'))).toBe(true);
		expect(helperJob.some(condition => condition.includes('b-v'))).toBe(true);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release(
					'      - working-directory: ${{ matrix.package.directory }}\n        run: npm publish\n',
					'    strategy:\n      matrix:\n        package:\n          - directory: packages/a\n          - directory: packages/b\n',
				),
			},
			87,
			'npm',
		)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0', private: true }),
				'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n",
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'examples/demo/package.json': JSON.stringify({ name: 'demo', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: pnpm -r publish --no-git-checks\n'),
			},
			88,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				'package.json': JSON.stringify({
					name: 'root-tool',
					version: '1.0.0',
					private: true,
					scripts: { prepublishOnly: 'npm --prefix packages/b publish' },
				}),
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: npm publish ./packages/a\n'),
			},
			89,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release(
					'      - run: |\n          (cd packages/a &&\n          npm publish\n          )\n',
				),
			},
			90,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(
			planned({
				'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: echo "Run tests && npm publish"\n'),
			}, 91).graph.streams,
		).toEqual([]);
		const callSites = planned({
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'.github/workflows/publish.yml':
				'on:\n  workflow_call:\n    inputs:\n      directory:\n        type: string\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: ${{ inputs.directory }}\n        run: npm publish\n',
			'.github/workflows/release.yml':
				"on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  a:\n    if: startsWith(github.ref, 'refs/tags/a-v')\n    uses: ./.github/workflows/publish.yml\n    with: { directory: packages/a }\n  b:\n    if: startsWith(github.ref, 'refs/tags/b-v')\n    uses: ./.github/workflows/publish.yml\n    with: { directory: packages/b }\n",
		}, 92);
		const siteBindings = callSites.choices.flatMap(choice => choice.observe ?? []);
		expect(siteBindings.find(binding => binding.ref === 'refs/tags/a-v*')?.publications).toEqual(['pkg:npm/a']);
		expect(siteBindings.find(binding => binding.ref === 'refs/tags/b-v*')?.publications).toEqual(['pkg:npm/b']);
		const expressionFiles: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
			'actions/publish/publish.sh': 'npm publish\n',
			'actions/publish/action.yml':
				'runs:\n  using: composite\n  steps:\n    - if: startsWith(github.ref, \'refs/tags/a-v\')\n      shell: bash\n      run: bash "${{ github.action_path }}/publish.sh"\n',
			'.github/workflows/release.yml':
				"on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ./actions/publish\n",
		};
		const expressionEffects = workflowModels(inMemory(expressionFiles, 93, 'octo/widget')).flatMap(model => model.jobs)
			.flatMap(job => job.effects).flatMap(effect => effect.kind === 'publish' ? [effect] : []);
		expect(expressionEffects.length).toBeGreaterThan(0);
		expect(expressionEffects.every(effect => effect.condition?.includes('a-v'))).toBe(true);
		const wide = Array.from({ length: 65 }, (_, index) => `packages/p${index}`);
		expect(
			selected(
				{
					'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0', private: true }),
					...Object.fromEntries(
						wide.map(
							directory => [
								`${directory}/package.json`,
								JSON.stringify({ name: directory.slice(9), version: '1.0.0' }),
							],
						),
					),
					'.github/workflows/release.yml': release(
						'      - working-directory: ${{ matrix.directory }}\n        run: npm publish\n',
						`    strategy:\n      matrix:\n        directory: [${wide.join(', ')}]\n`,
					),
				},
				94,
				'npm',
			).length,
		).toBe(65);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release(
					"      - run: |\n          (cd packages/a &&\n          VERSION=$(printf '1.0.0') &&\n          npm publish\n          )\n",
				),
			},
			95,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release(
					"      - if: matrix.pkg == 'a'\n        run: npm --prefix packages/${{ matrix.pkg }} publish\n",
					'    strategy:\n      matrix:\n        pkg: [a, b]\n',
				),
			},
			96,
			'npm',
		)).toEqual(['pkg:npm/a']);
		const grouped = (condition: string, id: number) =>
			selected(
				{
					'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
					'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
					'.github/workflows/release.yml': release(
						`      - if: ${condition}\n        run: npm --prefix packages/\${{ matrix.pkg }} publish\n`,
						'    strategy:\n      matrix:\n        pkg: [a, b]\n        channel: [stable, next]\n',
					),
				},
				id,
				'npm',
			);
		expect(grouped("matrix.pkg == 'a' && (matrix.channel == 'stable' || matrix.channel == 'next')", 129)).toEqual([
			'pkg:npm/a',
		]);
		expect(grouped("${{ !(matrix.pkg == 'a') && matrix.channel == 'next' }}", 130)).toEqual(['pkg:npm/b']);
		expect(
			planned({
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'.github/workflows/release.yml': release(
					"      - if: (matrix.pkg == 'a' || matrix.pkg == 'b') && matrix.channel == 'beta'\n        run: npm --prefix packages/${{ matrix.pkg }} publish\n",
					'    strategy:\n      matrix:\n        pkg: [a, b]\n        channel: [stable, next]\n',
				),
			}, 131).graph.streams,
		).toEqual([]);
		const commented = (run: string, id: number) =>
			planned({
				'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
				'.github/workflows/release.yml': release(`      - run: |\n          ${run}\n`),
			}, id).graph.streams;
		expect(commented('true # npm publish', 97)).toEqual([]);
		expect(commented('npm publish # latest', 98).length).toBe(1);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0', private: true }),
				'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n",
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: pnpm --filter a -r publish --no-git-checks\n'),
			},
			99,
			'npm',
		)).toEqual(['pkg:npm/a']);
		expect(selected(
			{
				'package.json': JSON.stringify({
					name: 'root-tool',
					version: '1.0.0',
					scripts: { publish: 'echo published', prepublish: 'npm --prefix packages/b publish' },
				}),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: npm publish\n'),
			},
			100,
			'npm',
		)).toEqual(['pkg:npm/root-tool']);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release(
					'      - run: |\n          cd packages/b && npm pack\n          cd ../a && npm publish\n',
				),
			},
			101,
			'npm',
		)).toEqual(['pkg:npm/a']);
		const widget = { 'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }) };
		expect(
			planned({
				...widget,
				'.github/workflows/release.yml': release(
					"      - run: |\n          cat <<'EOF' > release-instructions.txt\n          npm publish\n          EOF\n",
				),
			}, 103).graph.streams,
		).toEqual([]);
		expect(
			planned({
				...widget,
				'.github/workflows/release.yml': release(
					"      - run: |\n          bash <<'EOF'\n          npm publish\n          EOF\n",
				),
			}, 104).graph.streams.length,
		).toBe(1);
		const gated = (value: string, id: number) =>
			planned({
				...widget,
				'.github/workflows/publish.yml':
					'on:\n  workflow_call:\n    inputs:\n      publish:\n        type: boolean\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - if: ${{ inputs.publish }}\n        run: npm publish\n',
				'.github/workflows/release.yml':
					`on: { push: { tags: ['v*'] } }\njobs:\n  call:\n    uses: ./.github/workflows/publish.yml\n    with: { publish: ${value} }\n`,
			}, id).graph.streams.length;
		expect(gated('false', 105)).toBe(0);
		expect(gated('true', 106)).toBe(1);
		const broad = planned({
			'go.mod': 'module github.com/octo/mono\n\ngo 1.22\n',
			'.github/workflows/release.yml':
				'on: { push: { tags: [\'*\'] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - run: gh release create "$GITHUB_REF_NAME" dist/*\n',
		}, 107);
		expect(
			broad.choices.flatMap(choice => choice.observe ?? []).find(binding => binding.ref === 'refs/tags/*')
				?.publications,
		).toContain('pkg:golang/github.com/octo/mono');
		const jobGated = (value: string, id: number) =>
			planned({
				...widget,
				'.github/workflows/publish.yml':
					'on:\n  workflow_call:\n    inputs:\n      publish:\n        type: boolean\njobs:\n  publish:\n    if: ${{ inputs.publish }}\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
				'.github/workflows/release.yml':
					`on: { push: { tags: ['v*'] } }\njobs:\n  call:\n    uses: ./.github/workflows/publish.yml\n    with: { publish: ${value} }\n`,
			}, id).graph.streams.length;
		expect(jobGated('false', 108)).toBe(0);
		expect(jobGated('true', 109)).toBe(1);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml': release(
					'      - run: |\n          (cd packages/b && npm pack)\n          npm publish\n',
				),
			},
			110,
			'npm',
		)).toEqual(['pkg:npm/root-tool']);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0', private: true }),
				'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n",
				'packages/a/package.json': JSON.stringify({
					name: 'a',
					version: '1.0.0',
					scripts: { release: 'npm publish' },
				}),
				'packages/b/package.json': JSON.stringify({
					name: 'b',
					version: '1.0.0',
					scripts: { release: 'npm publish' },
				}),
				'.github/workflows/release.yml': release('      - run: pnpm --filter a -r run release\n'),
			},
			111,
			'npm',
		)).toEqual(['pkg:npm/a']);
		const bareGated = (value: string, id: number) =>
			planned({
				...widget,
				'.github/workflows/publish.yml':
					'on:\n  workflow_call:\n    inputs:\n      publish:\n        type: boolean\njobs:\n  publish:\n    if: inputs.publish\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
				'.github/workflows/release.yml':
					`on: { push: { tags: ['v*'] } }\njobs:\n  call:\n    uses: ./.github/workflows/publish.yml\n    with: { publish: ${value} }\n`,
			}, id).graph.streams.length;
		expect(bareGated('false', 112)).toBe(0);
		expect(bareGated('true', 113)).toBe(1);
		const python = planned({
			'packages/a/pyproject.toml': '[project]\nname = "pa"\nversion = "1.0.0"\n',
			'packages/b/pyproject.toml': '[project]\nname = "pb"\nversion = "1.0.0"\n',
			'.github/workflows/release.yml':
				"on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  a:\n    if: startsWith(github.ref, 'refs/tags/a-v')\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: packages/a\n        run: uv publish\n  b:\n    if: startsWith(github.ref, 'refs/tags/b-v')\n    runs-on: ubuntu-latest\n    steps:\n      - working-directory: packages/b\n        run: uv publish\n",
		}, 114);
		expect(
			python.graph.streams.flatMap(proposal =>
				proposal.targets.filter(entry => entry.destination === 'pypi').map(entry => entry.sources)
			),
		).toEqual([{ 'release.yml#a': ['pkg:pypi/pa'], 'release.yml#b': ['pkg:pypi/pb'] }]);
		expect(selected(
			{
				'Cargo.toml': '[package]\nname = "root-crate"\nversion = "1.0.0"\n\n[workspace]\nmembers = ["packages/b"]\n',
				'src/lib.rs': '',
				'packages/b/Cargo.toml': '[package]\nname = "b"\nversion = "1.0.0"\n',
				'.github/workflows/release.yml': release(
					'      - run: |\n          (cd packages/b && cargo package)\n          cargo publish\n',
				),
			},
			115,
			'crates-io',
		)).toEqual(['pkg:cargo/root-crate']);
		const nestedGate = (value: string, id: number) =>
			planned({
				...widget,
				'.github/workflows/leaf.yml':
					'on: { workflow_call: {} }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
				'.github/workflows/mid.yml':
					'on:\n  workflow_call:\n    inputs:\n      publish:\n        type: boolean\njobs:\n  forward:\n    if: inputs.publish\n    uses: ./.github/workflows/leaf.yml\n',
				'.github/workflows/release.yml':
					`on: { push: { tags: ['v*'] } }\njobs:\n  call:\n    uses: ./.github/workflows/mid.yml\n    with: { publish: ${value} }\n`,
			}, id).graph.streams.length;
		expect(nestedGate('false', 116)).toBe(0);
		expect(nestedGate('true', 117)).toBe(1);
		const sameJob = planned({
			'packages/a/pyproject.toml': '[project]\nname = "pa"\nversion = "1.0.0"\n',
			'packages/b/pyproject.toml': '[project]\nname = "pb"\nversion = "1.0.0"\n',
			'.github/workflows/release.yml':
				"on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - if: startsWith(github.ref, 'refs/tags/a-v')\n        working-directory: packages/a\n        run: uv publish\n      - if: startsWith(github.ref, 'refs/tags/b-v')\n        working-directory: packages/b\n        run: uv publish\n",
		}, 118);
		expect(
			sameJob.graph.streams.flatMap(proposal =>
				proposal.targets.filter(entry => entry.destination === 'pypi').flatMap(entry =>
					Object.values(entry.sources ?? {}).map(ids => ids.join(','))
				)
			).sort(),
		).toEqual(['pkg:pypi/pa', 'pkg:pypi/pb']);
		const filterWorkspace = {
			'package.json': JSON.stringify({ name: 'root-tool', version: '1.0.0', private: true }),
			'pnpm-workspace.yaml': "packages:\n  - 'packages/*'\n",
			'packages/a/package.json': JSON.stringify({ name: '@public/a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
		};
		expect(selected(
			{
				...filterWorkspace,
				'.github/workflows/release.yml': release("      - run: pnpm --filter '!b' -r publish --no-git-checks\n"),
			},
			119,
			'npm',
		)).toEqual(['pkg:npm/%40public/a']);
		expect(selected(
			{
				...filterWorkspace,
				'.github/workflows/release.yml': release("      - run: pnpm --filter '@public/*' -r publish --no-git-checks\n"),
			},
			120,
			'npm',
		)).toEqual(['pkg:npm/%40public/a']);
		const scripted = {
			...filterWorkspace,
			'packages/a/package.json': JSON.stringify({
				name: '@public/a',
				version: '1.0.0',
				scripts: { release: 'npm publish' },
			}),
			'packages/b/package.json': releaseManifest('b'),
		};
		expect(selected(
			{
				...scripted,
				'.github/workflows/release.yml': release("      - run: pnpm --filter '@public/*' -r run release\n"),
			},
			132,
			'npm',
		)).toEqual(['pkg:npm/%40public/a']);
		expect(selected(
			{
				...scripted,
				'.github/workflows/release.yml': release("      - run: pnpm --filter '!b' -r run release\n"),
			},
			133,
			'npm',
		)).toEqual(['pkg:npm/%40public/a']);
		const partial = {
			...filterWorkspace,
			'packages/a/package.json': JSON.stringify({
				name: '@public/a',
				version: '1.0.0',
				scripts: { release: 'npm publish' },
			}),
		};
		expect(selected(
			{
				...partial,
				'.github/workflows/release.yml': release("      - run: pnpm --filter '*' -r run release\n"),
			},
			159,
			'npm',
		)).toEqual(['pkg:npm/%40public/a']);
		const crates = (selector: string, id: number) =>
			selected(
				{
					'Cargo.toml': '[workspace]\nmembers = ["public-a", "internal-b"]\n',
					'public-a/Cargo.toml': '[package]\nname = "public-a"\nversion = "1.0.0"\n',
					'internal-b/Cargo.toml': '[package]\nname = "internal-b"\nversion = "1.0.0"\n',
					'.github/workflows/release.yml': release(`      - run: cargo publish --package '${selector}'\n`),
				},
				id,
				'crates-io',
			);
		expect(crates('public-*', 160)).toEqual(['pkg:cargo/public-a']);
		expect(crates('internal-b', 161)).toEqual(['pkg:cargo/internal-b']);
		const scriptBody = (body: string, id: number) =>
			planned({
				'package.json': JSON.stringify({ name: 'widget', version: '1.0.0', scripts: { build: body } }),
				'.github/workflows/release.yml': release('      - run: npm run build\n'),
			}, id).graph.streams.length;
		expect(scriptBody('f() { npm publish; }; echo build complete', 164)).toBe(0);
		expect(scriptBody('f() { npm publish; }; f', 165)).toBe(1);
		const rehearsal = (step: string, id: number) =>
			planned({
				...widget,
				'.github/workflows/release.yml':
					`on: { push: { tags: ['v*'] } }\nenv: { NPM_CONFIG_DRY_RUN: 'true' }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n${step}`,
			}, id).graph.streams.length;
		expect(rehearsal('', 166)).toBe(0);
		expect(rehearsal("        env: { NPM_CONFIG_DRY_RUN: 'false' }\n", 167)).toBe(1);
		const helper = (source: string, id: number) =>
			planned({
				...widget,
				'scripts/build.sh': source,
				'.github/workflows/release.yml': release('      - run: bash scripts/build.sh\n'),
			}, id).graph.streams.length;
		expect(helper('publish() {\n  npm publish\n}\necho build complete\n', 121)).toBe(0);
		expect(helper('publish() {\n  npm publish\n}\npublish\n', 122)).toBe(1);
		const gatedAction = (value: string, id: number) =>
			planned({
				...widget,
				'actions/publish/action.yml':
					"runs:\n  using: composite\n  steps:\n    - if: inputs.publish == 'true'\n      shell: bash\n      run: npm publish\n",
				'.github/workflows/release.yml': release(
					`      - uses: ./actions/publish\n        with: { publish: '${value}' }\n`,
				),
			}, id).graph.streams.length;
		expect(gatedAction('false', 123)).toBe(0);
		expect(gatedAction('true', 124)).toBe(1);
		const negatedAction = (value: string, id: number) =>
			planned({
				...widget,
				'actions/publish/action.yml':
					'runs:\n  using: composite\n  steps:\n    - if: ${{ !inputs.publish }}\n      shell: bash\n      run: npm publish\n',
				'.github/workflows/release.yml': release(
					`      - uses: ./actions/publish\n        with: { publish: '${value}' }\n`,
				),
			}, id).graph.streams.length;
		expect(negatedAction('false', 134)).toBe(0);
		expect(negatedAction('', 135)).toBe(1);
		const groupedAction = (condition: string, extra: string, id: number) =>
			planned({
				...widget,
				'actions/publish/action.yml':
					`runs:\n  using: composite\n  steps:\n    - if: \${{ ${condition} }}\n      shell: bash\n      run: npm publish\n`,
				'.github/workflows/release.yml': release(
					`      - uses: ./actions/publish\n        with: { publish: true${extra} }\n`,
				),
			}, id).graph.streams.length;
		expect(groupedAction('!(inputs.publish && inputs.extra)', ', extra: false', 136)).toBe(1);
		expect(groupedAction('!(inputs.publish && inputs.extra)', ', extra: true', 137)).toBe(0);
		const forwarded = (value: string, id: number) =>
			planned({
				...widget,
				'.github/workflows/leaf.yml':
					'on:\n  workflow_call:\n    inputs:\n      publish:\n        type: boolean\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - if: inputs.publish\n        run: npm publish\n',
				'.github/workflows/mid.yml':
					'on:\n  workflow_call:\n    inputs:\n      publish:\n        type: boolean\njobs:\n  forward:\n    uses: ./.github/workflows/leaf.yml\n    with:\n      publish: ${{ inputs.publish }}\n',
				'.github/workflows/release.yml':
					`on: { push: { tags: ['v*'] } }\njobs:\n  call:\n    uses: ./.github/workflows/mid.yml\n    with: { publish: ${value} }\n`,
			}, id).graph.streams.length;
		expect(forwarded('false', 138)).toBe(0);
		expect(forwarded('true', 139)).toBe(1);
		const fanOut = (levels: number, id: number) => {
			const files: Record<string, string> = {
				...widget,
				'.github/workflows/leaf.yml':
					'on: { workflow_call: {} }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
			};
			for (let level = 1; level < levels; level++) {
				files[`.github/workflows/level${level}.yml`] =
					`on: { workflow_call: {} }\njobs:\n  next:\n    strategy:\n      matrix:\n        n: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]\n    uses: ./.github/workflows/${
						level + 1 === levels ? 'leaf' : `level${level + 1}`
					}.yml\n`;
			}
			files['.github/workflows/release.yml'] =
				`on: { push: { tags: ['v*'] } }\njobs:\n  call:\n    strategy:\n      matrix:\n        n: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]\n    uses: ./.github/workflows/${
					levels === 1 ? 'leaf' : 'level1'
				}.yml\n`;
			return planned(files, id).graph.streams.length;
		};
		expect(fanOut(4, 140)).toBe(1);
		const accumulating = (levels: number, id: number) => {
			const sweep = 'n: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]';
			const files: Record<string, string> = {
				...widget,
				'.github/workflows/leaf.yml':
					'on: { workflow_call: {} }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
			};
			for (let level = 1; level <= levels; level++) {
				const earlier = Array.from({ length: level - 1 }, (_, index) => `n${index + 1}`);
				const forwards = [
					...earlier.map(name => `      ${name}: \${{ inputs.${name} }}`),
					`      n${level}: \${{ matrix.n }}`,
				];
				const declared = earlier.map(name => `      ${name}: { type: number }`);
				const next = level === levels ? 'leaf' : `level${level + 1}`;
				const body =
					`jobs:\n  next:\n    strategy:\n      matrix:\n        ${sweep}\n    uses: ./.github/workflows/${next}.yml\n    with:\n${
						forwards.join('\n')
					}\n`;
				files[`.github/workflows/${level === 1 ? 'release' : `level${level}`}.yml`] = level === 1
					? `on: { push: { tags: ['v*'] } }\n${body}`
					: `on:\n  workflow_call:\n    inputs:\n${declared.join('\n')}\n${body}`;
			}
			return planned(files, id).graph.omissions;
		};
		expect(accumulating(2, 141)).toEqual([]);
		expect(accumulating(5, 142).map(omission => omission.reason)).toEqual([
			'reaches more reusable workflow calls than inference follows, so some publications may be missing',
		]);
		const omitted = (supplied: string, id: number) =>
			planned({
				...widget,
				'.github/workflows/leaf.yml':
					'on:\n  workflow_call:\n    inputs:\n      publish:\n        type: boolean\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - if: inputs.publish\n        run: npm publish\n',
				'.github/workflows/release.yml':
					`on: { push: { tags: ['v*'] } }\njobs:\n  call:\n    uses: ./.github/workflows/leaf.yml\n${supplied}`,
			}, id).graph.streams.length;
		expect(omitted('', 143)).toBe(0);
		expect(omitted('    with: { publish: true }\n', 144)).toBe(1);
		const mixed = (value: string, id: number) =>
			selected(
				{
					'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
					'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
					'.github/workflows/leaf.yml':
						"on:\n  workflow_call:\n    inputs:\n      publish:\n        type: boolean\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    strategy:\n      matrix:\n        pkg: [a, b]\n    steps:\n      - if: matrix.pkg == 'a' || inputs.publish\n        run: npm --prefix packages/${{ matrix.pkg }} publish\n",
					'.github/workflows/release.yml':
						`on: { push: { tags: ['v*'] } }\njobs:\n  call:\n    uses: ./.github/workflows/leaf.yml\n    with: { publish: ${value} }\n`,
				},
				id,
				'npm',
			);
		expect(mixed('false', 145)).toEqual(['pkg:npm/a']);
		expect(mixed('true', 146)).toEqual(['pkg:npm/a', 'pkg:npm/b']);
		const building = (run: string, id: number) =>
			selected(
				{
					'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
					'packages/b/package.json': JSON.stringify({
						name: 'b',
						version: '1.0.0',
						scripts: { build: 'echo build' },
					}),
					'.github/workflows/release.yml': release(`      - run: |\n          ${run}\n`),
				},
				id,
				'npm',
			);
		expect(building('npm --prefix packages/b run build\n          npm --prefix packages/a publish', 147)).toEqual([
			'pkg:npm/a',
		]);
		const typed = (type: string, condition: string, value: string, id: number) =>
			planned({
				...widget,
				'.github/workflows/leaf.yml':
					`on:\n  workflow_call:\n    inputs:\n      flag:\n        type: ${type}\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - if: ${condition}\n        run: npm publish\n`,
				'.github/workflows/release.yml':
					`on: { push: { tags: ['v*'] } }\njobs:\n  call:\n    uses: ./.github/workflows/leaf.yml\n    with: { flag: ${value} }\n`,
			}, id).graph.streams.length;
		expect(typed('boolean', "inputs.flag == 'false'", 'false', 148)).toBe(0);
		expect(typed('boolean', "inputs.flag == 'true'", 'true', 149)).toBe(0);
		expect(typed('string', "inputs.flag == 'stable'", 'STABLE', 150)).toBe(1);
		expect(typed('string', "inputs.flag == 'stable'", 'beta', 151)).toBe(0);
		expect(typed('string', "inputs.flag == 'true'", "'true'", 152)).toBe(1);
		const miseDir = (extra: string, id: number) =>
			selected(
				{
					'package.json': JSON.stringify({ name: 'root', version: '1.0.0' }),
					'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
					'mise.toml': `[tasks.release]\n${extra}run = "npm publish"\n`,
					'.github/workflows/release.yml': release('      - run: mise run release\n'),
				},
				id,
				'npm',
			);
		expect(miseDir('dir = "packages/a"\n', 153)).toEqual(['pkg:npm/a']);
		expect(miseDir('', 154)).toEqual(['pkg:npm/root']);
		expect(building('npm pack ./packages/b\n          npm --prefix packages/a publish', 155)).toEqual([
			'pkg:npm/a',
		]);
		const inline = (script: string, id: number) =>
			planned({
				...widget,
				'.github/workflows/release.yml': release(
					`      - run: |\n${script.split('\n').map(line => `          ${line}`).join('\n')}\n`,
				),
			}, id).graph.streams.length;
		expect(inline('publish() {\n  npm publish\n}\necho build complete', 156)).toBe(0);
		expect(inline('publish() {\n  npm publish\n}\npublish', 157)).toBe(1);
		const tarball = (command: string, id: number) =>
			selected(
				{
					'package.json': JSON.stringify({
						name: 'root-tool',
						version: '1.0.0',
						scripts: { prepublishOnly: 'npm --prefix packages/b publish' },
					}),
					'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
					'.github/workflows/release.yml': release(`      - run: ${command}\n`),
				},
				id,
				'npm',
			);
		expect(tarball('npm publish ./dist/root-1.0.0.tgz', 125)).toEqual(['pkg:npm/root-tool']);
		expect(tarball('npm publish', 126)).toEqual(['pkg:npm/b', 'pkg:npm/root-tool']);
		const installed = (run: string, id: number) =>
			selected(
				{
					'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
					'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
					'.github/workflows/release.yml': release(`      - run: |\n          ${run}\n`),
				},
				id,
				'npm',
			);
		expect(installed('npm ci --ignore-scripts --prefix packages/b\n          npm --prefix packages/a publish', 127))
			.toEqual(['pkg:npm/a']);
		const negated = planned({
			'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
			'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
			'.github/workflows/release.yml':
				"on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  a:\n    if: ${{ !startsWith(github.ref, 'refs/tags/b-v') }}\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm --prefix packages/a publish\n  b:\n    if: startsWith(github.ref, 'refs/tags/b-v')\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm --prefix packages/b publish\n",
		}, 102);
		const negatedBindings = negated.choices.flatMap(choice => choice.observe ?? []);
		expect(negatedBindings.find(binding => binding.ref === 'refs/tags/a-v*')?.publications).toEqual(['pkg:npm/a']);
		expect(negatedBindings.find(binding => binding.ref === 'refs/tags/b-v*')?.publications).toEqual(['pkg:npm/b']);
		const comparedBindings = (comparison: string, id: number) =>
			planned({
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml':
					`on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  a:\n    if: \${{ startsWith(github.ref, 'refs/tags/b-v') ${comparison} }}\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm --prefix packages/a publish\n  b:\n    if: startsWith(github.ref, 'refs/tags/b-v')\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm --prefix packages/b publish\n`,
			}, id).choices.flatMap(choice => choice.observe ?? []);
		const downstreamBindings = planned({
			...widget,
			'.github/workflows/release.yml':
				"name: Release\non: { push: { tags: ['v*'] } }\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo build\n",
			'.github/workflows/publish.yml':
				'name: Publish\non:\n  workflow_run:\n    workflows: [Release]\n    types: [completed]\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
		}, 170).choices.flatMap(choice => choice.observe ?? []);
		expect(downstreamBindings.map(binding => [binding.file, binding.ref, binding.publications])).toEqual([
			['release.yml', 'refs/tags/v*', []],
			['publish.yml', 'refs/tags/v*', ['pkg:npm/widget']],
		]);
		const grouping = (expression: string, id: number) =>
			planned({
				'packages/a/package.json': JSON.stringify({ name: 'a', version: '1.0.0' }),
				'packages/b/package.json': JSON.stringify({ name: 'b', version: '1.0.0' }),
				'.github/workflows/release.yml':
					`on: { push: { tags: ['a-v*', 'b-v*'] } }\njobs:\n  a:\n    if: \${{ ${expression} }}\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm --prefix packages/a publish\n  b:\n    if: startsWith(github.ref, 'refs/tags/b-v')\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm --prefix packages/b publish\n`,
			}, id).choices.flatMap(choice => choice.observe ?? []).map(binding => [binding.ref, binding.publications]);
		expect(grouping("(startsWith(github.ref, 'refs/tags/b-v')) == false", 171)).toEqual([
			['refs/tags/a-v*', ['pkg:npm/a']],
			['refs/tags/b-v*', ['pkg:npm/b']],
		]);
		for (
			const [expression, id] of [
				["!(startsWith(github.ref, 'refs/tags/b-v')) == false", 172],
				["!(startsWith(github.ref, 'refs/tags/b-v') == false)", 173],
			] as const
		) {
			expect(grouping(expression, id)).toEqual([
				['refs/tags/a-v*', []],
				['refs/tags/b-v*', ['pkg:npm/a', 'pkg:npm/b']],
			]);
		}
		const dispatchChain = planned({
			...widget,
			'.github/workflows/release.yml':
				'name: Release\non: workflow_dispatch\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo build\n',
			'.github/workflows/publish.yml':
				'name: Publish\non:\n  workflow_run:\n    workflows: [Release]\n    types: [completed]\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
		}, 174).choices.flatMap(choice => choice.observe ?? []);
		expect(dispatchChain.map(binding => [binding.file, binding.ref, binding.publications])).toEqual([
			['release.yml', undefined, []],
			['publish.yml', undefined, ['pkg:npm/widget']],
		]);
		const reusable = planned({
			...widget,
			'.github/workflows/release.yml':
				"name: Release\non: { push: { tags: ['v*'] } }\njobs:\n  publish:\n    uses: ./.github/workflows/publish.yml\n",
			'.github/workflows/build.yml':
				"name: Build\non: { push: { tags: ['v*'] } }\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo build\n",
			'.github/workflows/publish.yml':
				'name: Publish\non:\n  workflow_call: {}\n  workflow_run:\n    workflows: [Build]\n    types: [completed]\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
		}, 175).choices.flatMap(choice => choice.observe ?? []);
		expect(reusable.map(binding => [binding.file, binding.ref, binding.publications])).toEqual([
			['build.yml', 'refs/tags/v*', []],
			['publish.yml', 'refs/tags/v*', ['pkg:npm/widget']],
			['release.yml', 'refs/tags/v*', ['pkg:npm/widget']],
		]);
		const sharedPlan = planned({
			...widget,
			'.github/workflows/first.yml':
				"name: First\non: { push: { tags: ['v*'] } }\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo first\n",
			'.github/workflows/second.yml':
				"name: Second\non: { push: { tags: ['v*'], branches: [main] } }\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n",
			'.github/workflows/publish.yml':
				'name: Publish\non:\n  workflow_run:\n    workflows: [First, Second]\n    types: [completed]\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - run: npm publish\n',
		}, 176);
		const shared = sharedPlan.choices.flatMap(choice => choice.observe ?? []);
		expect(shared.filter(binding => binding.file === 'publish.yml').map(binding => binding.ref).sort()).toEqual([
			'refs/heads/main',
			'refs/tags/v*',
		]);
		for (const [comparison, id] of [['== false', 168], ['!= true', 169]] as const) {
			const bindings = comparedBindings(comparison, id);
			expect(bindings.find(binding => binding.ref === 'refs/tags/a-v*')?.publications).toEqual(['pkg:npm/a']);
			expect(bindings.find(binding => binding.ref === 'refs/tags/b-v*')?.publications).toEqual(['pkg:npm/b']);
		}
		expect(
			planned({
				'package.json': JSON.stringify({ name: '@octo/tool', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: npm publish --registry https://npm.pkg.github.com\n'),
			}, 61).graph.streams,
		).toEqual([]);
		expect(selected(
			{
				'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
				'.github/workflows/release.yml': release('      - run: npm publish --registry https://registry.npmjs.org\n'),
			},
			62,
			'npm',
		)).toEqual(['pkg:npm/tool']);
		const goModule = planned({
			'v2/go.mod': 'module github.com/octo/mono/v2\n\ngo 1.22\n',
			'.github/workflows/release.yml': release('      - run: gh release create "$GITHUB_REF_NAME" dist/*\n'),
		}, 48);
		expect(target(stream(goModule.graph, 'main'), 'go-proxy').packages).toEqual([
			'pkg:golang/github.com/octo/mono/v2',
		]);
		const extension = {
			'package.json': JSON.stringify({
				name: 'tool',
				version: '1.0.0',
				publisher: 'acme',
				engines: { vscode: '^1.90.0' },
			}),
		};
		const registries = (run: string, id: number) =>
			planned({
				...extension,
				'.github/workflows/release.yml': release(run),
			}, id).choices[0]?.observe?.map(binding => binding.publications);
		expect(registries('      - run: npx ovsx publish\n', 36)).toEqual([[]]);
		expect(registries('      - run: npx vsce publish\n      - run: npx ovsx publish\n', 37)).toEqual([[
			'pkg:vscode-extension/acme/tool',
		]]);
		const families = {
			'packages/core/package.json': JSON.stringify({ name: 'core', version: '1.0.0' }),
			'packages/cli/package.json': JSON.stringify({ name: 'cli', version: '2.0.0' }),
			'.github/workflows/release.yml': [
				"on: { push: { tags: ['core-v*', 'cli-v*'] } }",
				'jobs:',
				'  core:',
				"    if: startsWith(github.ref, 'refs/tags/core-v')",
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: cd packages/core && npm publish',
				'  cli:',
				"    if: startsWith(github.ref, 'refs/tags/cli-v')",
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: cd packages/cli && npm publish',
				'',
			].join('\n'),
		};
		expect(planned(families, 25).choices[0]?.observe?.map(binding => [binding.ref, binding.publications])).toEqual([
			['refs/tags/core-v*', ['pkg:npm/core']],
			['refs/tags/cli-v*', ['pkg:npm/cli']],
		]);
	});

	test('runner flag lists parse in linear time and TestPyPI is matched by host', () => {
		const flags = ` ${'-import '.repeat(5000)}x`;
		const started = performance.now();
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", `node${flags} scripts/release.js`),
			'.github/workflows/deno.yml': runWorkflow("{ push: { tags: ['w*'] } }", `deno run${' -.json '.repeat(5000)}x`),
		};
		plan(inMemory(files, 1, 'octo/tool'));
		expect(performance.now() - started).toBeLessThan(2_000);
		const py = (url: string): Record<string, string> => ({
			'pyproject.toml': '[project]\nname = "tool"\nversion = "1.0.0"\n',
			'.github/workflows/release.yml':
				`on: { push: { branches: [main] } }\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: pypa/gh-action-pypi-publish@release/v1\n        with: { repository-url: "${url}" }\n`,
		});
		const kinds = (url: string) => {
			const input = py(url);
			return plan(inMemory(input, 2, 'octo/tool')).graph.streams.flatMap(proposal =>
				proposal.targets.map(entry => entry.destination)
			);
		};
		expect(kinds('https://test.pypi.org/legacy/')).toEqual([]);
		expect(kinds('https://test.pypi.org.evil.example/legacy/')).toEqual(['pypi']);
	});

	test('workspace lockstep needs matching file versions', () => {
		const files: Record<string, string> = {
			'Cargo.toml': '[workspace]\nmembers = ["a", "b"]\n[workspace.package]\nversion = "1.0.0"\n',
			'a/Cargo.toml': '[package]\nname = "a"\nversion.workspace = true\n',
			'b/Cargo.toml': '[package]\nname = "b"\nversion = "0.3.0"\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'cargo publish --workspace'),
		};
		const { choices, graph } = plan(inMemory(files, 1, 'octo/crates'));
		expect(stream(graph, 'main').versionGroup.lockstep).toBe('conflicting');
		expect(choices[0]?.versionScope).toBe('per-package');
	});

	test('a local action runs only its own manifest', async () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
			'actions/build/action.yml': 'runs:\n  using: composite\n  steps:\n    - shell: bash\n      run: echo build\n',
			'actions/build/unused/action.yml':
				'runs:\n  using: composite\n  steps:\n    - shell: bash\n      run: npm publish\n',
			'.github/workflows/ci.yml':
				'on: { push: { branches: [main] } }\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ./actions/build\n',
		};
		const { graph } = plan(inMemory(files, 1, 'octo/widget'));
		expect(graph.streams).toEqual([]);
		const snapshot = await snapshotFrom(files, 1, 'octo/widget');
		expect(Object.keys(snapshot.files)).toContain('actions/build/action.yml');
		expect(Object.keys(snapshot.files)).toContain('actions/build/unused/action.yml');
		expect(plan(snapshot).graph.streams).toEqual([]);
	});

	test('rehearsals, PyPI working directories and mise task scripts', async () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
			'Cargo.toml': '[package]\nname = "widget"\nversion = "1.0.0"\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'npm publish --dry-run=false'),
			'.github/workflows/check.yml': [
				'on: { push: { branches: [main] }, workflow_dispatch: {} }',
				'jobs:',
				'  check:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - run: cargo publish -n',
				'      - uses: JS-DevTools/npm-publish@v3',
				'        with: { dry-run: true }',
				'',
			].join('\n'),
		};
		const { graph } = plan(inMemory(files, 1, 'octo/widget'));
		expect(graph.streams.map(proposal => proposal.workflows.map(entry => entry.file))).toEqual([['release.yml']]);
		expect(destinations(stream(graph, 'main'))).toEqual(['npm']);
		const python: Record<string, string> = {
			'pyproject.toml': '[project]\nname = "other"\nversion = "1.0.0"\n',
			'packages/python/pyproject.toml': '[project]\nname = "quill"\nversion = "1.0.0"\n',
			'.github/workflows/publish.yml': [
				"on: { push: { tags: ['v*'] } }",
				'jobs:',
				'  publish:',
				'    runs-on: ubuntu-latest',
				'    steps:',
				'      - working-directory: packages/python',
				'        run: uv build && uv publish',
				'',
			].join('\n'),
		};
		const pypi = plan(inMemory(python, 2, 'octo/python'));
		expect(target(stream(pypi.graph, 'main'), 'pypi').packages).toEqual(['pkg:pypi/quill']);
		const mise: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
			'mise.toml': '[tasks.release]\nrun = "bash scripts/publish.sh"\n',
			'scripts/publish.sh': '#!/bin/sh\nnpm publish\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'mise run release'),
		};
		const snapshot = await snapshotFrom(mise, 3, 'octo/tool');
		expect(snapshot.files['scripts/publish.sh']).toBe(mise['scripts/publish.sh']);
		expect(target(stream(plan(snapshot).graph, 'main'), 'npm').names).toEqual(['tool']);
	});

	test('make prerequisites reach the publishing recipe', () => {
		const files: Record<string, string> = {
			'package.json': JSON.stringify({ name: 'tool', version: '1.0.0' }),
			Makefile: 'release: build publish\n\nbuild:\n\techo build\n\npublish:\n\tnpm publish\n',
			'.github/workflows/release.yml': runWorkflow("{ push: { tags: ['v*'] } }", 'make release'),
		};
		const { graph } = plan(inMemory(files, 1, 'octo/tool'));
		expect(target(stream(graph, 'main'), 'npm').names).toEqual(['tool']);
	});

	test('observe bindings follow each workflow trigger', async () => {
		const actionlint = await load('actionlint');
		const main = actionlint.choices.find(choice => choice.name === 'actionlint');
		expect(main?.observe?.find(binding => binding.file === 'release.yml')?.ref).toBe('refs/tags/v*');
		expect(main?.observe?.find(binding => binding.file === 'release.yml')?.publications).toEqual([
			'pkg:github/kjanat/actionlint',
			'pkg:npm/%40kjanat-actionlint/actionlint-darwin-arm64',
			'pkg:npm/%40kjanat-actionlint/actionlint-darwin-x64',
			'pkg:npm/%40kjanat-actionlint/actionlint-freebsd-ia32',
			'pkg:npm/%40kjanat-actionlint/actionlint-freebsd-x64',
			'pkg:npm/%40kjanat-actionlint/actionlint-linux-arm',
			'pkg:npm/%40kjanat-actionlint/actionlint-linux-arm64',
			'pkg:npm/%40kjanat-actionlint/actionlint-linux-ia32',
			'pkg:npm/%40kjanat-actionlint/actionlint-linux-x64',
			'pkg:npm/%40kjanat-actionlint/actionlint-win32-arm64',
			'pkg:npm/%40kjanat-actionlint/actionlint-win32-ia32',
			'pkg:npm/%40kjanat-actionlint/actionlint-win32-x64',
			'pkg:npm/%40kjanat/actionlint',
		]);
		const prepare = main?.observe?.find(binding => binding.file === 'release-prepare.yml');
		expect(prepare?.ref).toBeUndefined();
		expect(prepare?.publications).toEqual([]);
		const nightly = main?.observe?.find(binding => binding.file === 'docker-nightly.yml');
		expect(nightly?.ref).toBeUndefined();
		expect(nightly?.publications).toEqual([]);
	});

	test('an editor extension needs a publisher and name to be reported as unfinished', () => {
		const extension = (manifest: Record<string, unknown>) =>
			plan(inMemory({ 'package.json': JSON.stringify({ engines: { vscode: '^1.90.0' }, ...manifest }) }, 9, 'octo/ext'))
				.graph.incomplete.filter(product => product.kind === 'vscode-extension').map(product => product.name);
		expect(extension({ publisher: 'octo', name: 'ext' })).toEqual(['octo.ext']);
		expect(extension({ name: 'ext' })).toEqual([]);
		expect(extension({ publisher: 'octo' })).toEqual([]);
	});

	test('every fixture explains its groupings and omissions deterministically', async () => {
		const names = (await Array.fromAsync(
			new Bun.Glob('*.json').scan(new URL('../fixtures/repositories/', import.meta.url).pathname),
		))
			.map(file => file.replace(/\.json$/, '')).sort();
		expect(names).toHaveLength(26);
		for (const name of names) {
			const first = await load(name), second = plan(await snapshotOf(name));
			expect(second.markdown).toBe(first.markdown);
			expect(second.choices).toEqual(first.choices);
			expect(first.markdown).toStartWith('## Release plan');
			for (const proposal of first.graph.streams) {
				expect(proposal.evidence.length).toBeGreaterThan(0);
				expect(first.markdown).toContain(`### Stream \`${proposal.id}\``);
			}
			for (const omission of first.graph.omissions) {
				expect(first.markdown).toContain(`- \`${omission.subject}\`: ${omission.reason}.`);
			}
			for (const choice of first.choices) {
				const bindings = choice.observe ?? [];
				expect(new Set(bindings.map(binding => binding.name)).size).toBe(bindings.length);
				expect(new Set(bindings.map(binding => `${binding.file} ${binding.ref ?? ''}`)).size).toBe(bindings.length);
			}
		}
	});
});

describe('adoption PR', () => {
	let world: World;
	eachWorld(created => {
		world = created;
	});

	test('a simple plugin release keeps its workflow, gains a tagging workflow, and regenerates identically', async () => {
		const { snapshot } = await load('dprint-plugin-svg');
		const repository = world.github.create(snapshot.repository.name, snapshot.files, snapshot.repository.defaultBranch);
		const api = bearer(world, await world.cliSession());
		expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
		const preview = await api('/api/repositories/setup/preview', { repository: repository.name });
		expect(preview.status).toBe(200);
		const plan = await Effect.runPromise(parseSetupPlan(preview.body));
		expect(plan.blockers).toEqual([]);
		expect(plan.choices.streams).toEqual([{
			name: defaultStreamName,
			packages: [],
			versionScope: 'one-for-stream',
			mustPublish: [],
			versionSource: { kind: 'tags', prefix: 'v' },
			observe: [{
				name: 'observe-release',
				file: 'release.yml',
				ref: 'refs/tags/v*',
				publications: ['pkg:github/kjanat/dprint-plugin-svg'],
				needs: ['release'],
			}],
			release: {
				file: 'release-main.yml',
				job: 'release',
				existingTriggers: 'keep-and-report',
				commands: '',
				publicationSteps: {},
				tagPrefix: 'v',
			},
		}]);
		expect(plan.releasePlanMarkdownLines?.join('\n')).toContain('### Stream `main`');
		expect(plan.edits.map(edit => edit.path)).toEqual(['.github/beepboop.json', '.github/workflows/release-main.yml']);
		expect(snapshot.files['.github/workflows/release.yml']).toBeDefined();
		expect(plan.edits.some(edit => edit.path === '.github/workflows/release.yml')).toBe(false);
		const applied = await applySetup(api, repository.name, plan, plan.choices);
		expect(applied.status).toBe(200);
		expect(repository.pulls).toHaveLength(1);
		expect(repository.pulls[0]?.body).toContain('## Release plan');
		const configuration = world.github.file(repository, '.github/beepboop.json', repository.pulls[0]?.head.ref);
		expect(configuration).toContain('"mode": "observe"');
		const again = await api('/api/repositories/setup/preview', { repository: repository.name });
		const next = await Effect.runPromise(parseSetupPlan(again.body));
		expect(next.choices).toEqual(plan.choices);
		expect(next.edits).toEqual(plan.edits);
		expect(next.releasePlanMarkdownLines).toEqual(plan.releasePlanMarkdownLines);
	});
});

test('a user workflow that promotes releases counts as publishing and its promote steps move aliases', () => {
	const files: Record<string, string> = {
		'scripts/release.sh': 'case "$1" in\n\tpromote) git tag -f stable ;;\nesac\n',
		'.github/workflows/promote.yml':
			'name: Promote\non: workflow_dispatch\njobs:\n  promote:\n    runs-on: ubuntu-latest\n    steps:\n      - name: Promote the release to latest\n        run: echo done\n      - run: bash scripts/release.sh promote\n',
	};
	const snapshot = inMemory(files, 97, 'octo/widget');
	expect(discover(snapshot, ['workflow']).workflows.find(workflow => workflow.file === 'promote.yml')?.publication)
		.toBe(true);
	const aliases = workflowModels(snapshot).flatMap(model => model.jobs).flatMap(job => job.effects).flatMap(effect =>
		effect.kind === 'alias' ? [effect.text] : []
	);
	expect(aliases).toEqual([
		'Promote the release to latest',
		'promote) git tag -f stable',
		'bash scripts/release.sh promote',
	]);
});
