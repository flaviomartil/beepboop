import { expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { begin, runIdentity } from '@root/test/support/actions.ts';
import { eachDirectory } from '@root/test/support/directories.ts';
import { executionIdOf } from '@root/test/support/execution-ids.ts';
import type { Repository, Run } from '@root/test/support/github.ts';
import type { Reply } from '@root/test/support/http.ts';
import { bearer } from '@root/test/support/http.ts';
import type { Publishing } from '@root/test/support/ledger.ts';
import {
	cargoMetadata,
	crateBytes,
	crateChecksum,
	crateFields,
	crateListing,
	packCrate,
	publishWith,
	withIdentity,
	workflowCall,
} from '@root/test/support/ledger.ts';
import { silenced } from '@root/test/support/process.ts';
import { crateResponse, npmIntegrity, pypiResponse } from '@root/test/support/registries.ts';
import { releaseExecutions } from '@root/test/support/releases.ts';
import {
	crateMetadata,
	dispatchedPublishWorkflow,
	licenseText,
	npmManifest,
	npmMetadata,
	passChecks,
	pythonMetadata,
} from '@root/test/support/repositories.ts';
import type { FakeWorkflowRunIdentity, World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Schema, Struct } from 'effect';
import { main } from '@/actions/publish.ts';
import type { ExecutionId } from '@/domain/execution-id.ts';
import { publishWaitMinutes } from '@/domain/publication-ledger-protocol.ts';
import { isRecord } from '@/kernel/collections/records.ts';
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
import { ledgerSchema } from '@/publication/ledger.ts';
import { pythonArchiveLicensed, pythonMissing } from '@/publication/runner/metadata.ts';
import type { Command, Runner } from '@/publication/runner/publish.ts';
import { command, publicRepository, publishPackages, requireAll } from '@/publication/runner/publish.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import { publishMinutes } from '@/setup/workflows/integrate.ts';

let world: World;
let target = '';
eachWorld(created => {
	world = created;
});
eachDirectory('beepboop-target-', created => {
	target = created;
});

const ledgerWorkflow = (stream: string) =>
	dispatchedPublishWorkflow(
		`Publish ${stream}`,
		stream,
		'beepboop',
		`      - uses: kjanat/beepboop/actions/publish@actions
        with:
          execution-id: \${{ steps.beepboop.outputs.execution-id }}
          credentials: '{"CARGO_REGISTRY_TOKEN":"crates-io"}'
`,
	);

const core = 'pkg:cargo/lint-core', cli = 'pkg:cargo/lint';
const manifests: Record<string, string> = {
	'crates/core/Cargo.toml': 'lint-core',
	'crates/cli/Cargo.toml': 'lint',
};

function manifestsAt(version: string): Record<string, string> {
	return {
		'crates/core/Cargo.toml': `[package]\nname = "lint-core"\nversion = "${version}"\n${crateMetadata}`,
		'crates/cli/Cargo.toml':
			`[package]\nname = "lint"\nversion = "${version}"\n${crateMetadata}\n[dependencies]\nlint-core = { path = "../core", version = "${version}" }\n`,
	};
}

interface Layout {
	managers: string[];
	secrets: Record<string, string>;
	files(version: string): Record<string, string>;
}
const cargoLayout: Layout = {
	managers: ['cargo', 'workflow'],
	secrets: { 'crates-io': 'crates-secret' },
	files: version => ({
		'Cargo.toml': '[workspace]\nmembers = ["crates/core", "crates/cli"]\n',
		'Cargo.lock': '# Lockfile\n',
		'README.md': '# lint\n',
		LICENSE: licenseText,
		...manifestsAt(version),
	}),
};
const bindingsLayout: Layout = {
	managers: ['npm', 'pypi', 'workflow'],
	secrets: { 'npm-token': 'npm-secret', 'pypi-token': 'pypi-secret' },
	files: version => ({
		'bindings/js/package.json': npmManifest('@octo/lint', version),
		'bindings/js/README.md': '# lint\n',
		'bindings/js/LICENSE': licenseText,
		'bindings/python/LICENSE': licenseText,
		'bindings/python/pyproject.toml': `[project]\nname = "lint-py"\nversion = "${version}"\n${pythonMetadata}`,
	}),
};

function stream(name: string, packages: string[], layout: Layout, tagged: boolean, approval = 'push') {
	return {
		packages,
		required: packages,
		credentials: Object.keys(layout.secrets),
		prepare: { strategy: 'managed' },
		release: {
			approval,
			workflow: {
				file: `publish-${name}.yml`,
				publications: tagged ? [...packages, 'github-release:octo/lint'] : packages,
				...(tagged ? { refs: { phase: 'version', prefix: 'v', aliases: [], signed: false } } : {}),
			},
		},
	};
}

function repositoryWith(
	layout: Layout,
	streams: Record<string, string[]>,
	tagged: boolean,
	approval = 'push',
): Repository {
	const files: Record<string, string> = {
		...layout.files('1.0.0'),
		'.github/beepboop.json': JSON.stringify({
			managers: tagged ? [...layout.managers, 'github-release'] : layout.managers,
			streams: Object.fromEntries(
				Object.entries(streams).map(([name, packages]) => [name, stream(name, packages, layout, tagged, approval)]),
			),
		}),
	};
	for (const name of Object.keys(streams)) files[`.github/workflows/publish-${name}.yml`] = ledgerWorkflow(name);
	const repository = world.github.create('octo/lint', files);
	passChecks(repository, world.github.head(repository));
	return repository;
}

const registry = new Map<string, string>();
let registryDown = 0, registryLag = 0;
function serveCrates() {
	registry.clear();
	registryDown = 0;
	registryLag = 0;
	registry.set('lint-core@1.0.0', 'c'.repeat(64));
	registry.set('lint@1.0.0', 'c'.repeat(64));
	world.network.serve('crates.io', request =>
		crateResponse(request, (name, version) => {
			if (registryDown > 0) {
				registryDown--;
				return new Response(null, { status: 503 });
			}
			const checksum = registry.get(`${name}@${version}`);
			if (checksum && registryLag > 0) {
				registryLag--;
				return new Response(null, { status: 404 });
			}
			return checksum;
		}));
}

function checksum(name: string, version: string) {
	return createHash('sha256').update(crateBytes(name, version)).digest('hex');
}

interface Cargo {
	commands: { command: string; token?: string }[];
	outcomes: Record<string, string[]>;
	broken?: string[];
	stripped?: Record<string, string[]>;
}
function cargo(state: Cargo) {
	return (argv: string[], options: { cwd: string; env?: Record<string, string> }) =>
		Effect.sync((): Command => {
			const manifest = argv[argv.indexOf('--manifest-path') + 1] ?? '';
			const name = manifests[manifest] ?? 'unknown';
			const listing = argv[1] === 'package' && argv[2] === '--list';
			state.commands.push({
				command: `${listing ? 'package --list' : argv[1]} ${name}`,
				...(options.env?.CARGO_REGISTRY_TOKEN ? { token: options.env.CARGO_REGISTRY_TOKEN } : {}),
			});
			if (argv[1] === 'metadata') return cargoMetadata(target);
			if (listing) return crateListing(state.stripped?.[name]);
			if (argv[1] === 'package') {
				if (state.broken?.includes(name)) {
					return {
						code: 101,
						stdout: `error: failed to verify package ${name}`,
						output: `error: failed to verify package ${name}`,
					};
				}
				packCrate(target, name, '1.1.0');
				return { code: 0, stdout: `Packaged ${name}`, output: `Packaged ${name}` };
			}
			const outcome = state.outcomes[name]?.shift() ?? 'ok';
			const sum = crateChecksum(target, name, '1.1.0');
			if (outcome === 'ok') {
				registry.set(`${name}@1.1.0`, sum);
				return { code: 0, stdout: `Uploaded ${name}`, output: `Uploaded ${name}` };
			}
			if (outcome === 'late') {
				registry.set(`${name}@1.1.0`, sum);
				return {
					code: 101,
					stdout: `error: timed out waiting for ${name}`,
					output: `error: timed out waiting for ${name}`,
				};
			}
			if (outcome === 'unlisted') return { code: 0, stdout: `Uploaded ${name}`, output: `Uploaded ${name}` };
			if (outcome === 'tomorrow') {
				return {
					code: 101,
					stdout: '',
					output: 'error: (status 429 Too Many Requests): Please try again after Tue, 10 Nov 2026 10:00:00 GMT',
				};
			}
			if (outcome === '429') {
				return {
					code: 101,
					stdout: '',
					output:
						'error: the remote server responded with an error (status 429 Too Many Requests): Please try again after Mon, 09 Nov 2026 10:00:00 GMT',
				};
			}
			return { code: 101, stdout: `error: could not compile ${name}`, output: `error: could not compile ${name}` };
		});
}

function fakeCargo(bin: string, trace: string, metadata: string): void {
	writeFileSync(
		join(bin, 'cargo'),
		`#!/usr/bin/env bash
${trace}case "$1 $2" in
  metadata*)${metadata}printf '{"target_directory":"%s","packages":[%s]}\\n' "$TARGET" '${
		JSON.stringify({ name: 'lint-core', ...crateFields })
	}' ;;
  "package --list") printf 'Cargo.toml\\nLICENSE\\nREADME.md\\nsrc/lib.rs\\n' ;;
  package*) mkdir -p "$TARGET/package"; printf 'lint-core 1.1.0\\n' > "$TARGET/package/lint-core-1.1.0.crate"; echo packaged ;;
  publish*) echo "error: crates.io rejected lint-core" >&2; exit 101 ;;
esac
`,
	);
	chmodSync(join(bin, 'cargo'), 0o755);
}

function publishing(
	identity: FakeWorkflowRunIdentity,
	executionId: string,
	options: Cargo | Omit<Publishing, 'scratch'>,
) {
	return publishWith(
		world,
		identity,
		executionId,
		'run' in options
			? { ...options, scratch: target }
			: { run: cargo(options), scratch: target, credentials: { CARGO_REGISTRY_TOKEN: 'crates-io' } },
	);
}

async function grant(
	api: (path: string, body?: unknown) => Promise<Reply>,
	repository: Repository,
	streams: string[],
	secrets: Record<string, string>,
) {
	for (const [alias, value] of Object.entries(secrets)) {
		await world.elevate();
		expect((await api('/api/credentials/replace', { alias, value, proof: 'proof', expectedVersion: null })).status)
			.toBe(200);
		for (const name of streams) {
			await world.elevate();
			expect(
				(await api('/api/credentials/grant', {
					proof: 'proof',
					selection: { alias, repositoryId: repository.id, stream: name, operation: 'release', delivery: 'runtime' },
				})).status,
			).toBe(200);
		}
	}
}

async function released(streams: Record<string, string[]>, layout = cargoLayout, version = '1.1.0', tagged = false) {
	serveCrates();
	const repository = repositoryWith(layout, streams, tagged);
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await grant(api, repository, Object.keys(streams), layout.secrets);
	const merged = world.github.push(repository, layout.files(version), `Release ${version}`);
	passChecks(repository, merged.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(60_000);
	const begun = new Map<string, { execution: Execution; identity: FakeWorkflowRunIdentity }>();
	for (const releaseExecution of await releaseExecutions(api)) {
		const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === releaseExecution.id);
		if (!run) {
			throw new Error(
				`No run for ${releaseExecution.stream}: ${releaseExecution.state} ${releaseExecution.reason ?? ''}`,
			);
		}
		run.status = 'in_progress';
		const identity = runIdentity(repository, run, `publish-${releaseExecution.stream}.yml`);
		await begin(world, identity, releaseExecution.id, releaseExecution.stream, 'release');
		begun.set(releaseExecution.stream, { execution: releaseExecution, identity });
	}
	return { repository, api, begun };
}

async function forcedRelease() {
	serveCrates();
	const repository = repositoryWith(cargoLayout, { main: [core] }, false, 'required');
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await grant(api, repository, ['main'], cargoLayout.secrets);
	const merged = world.github.push(repository, cargoLayout.files('1.1.0'), 'Release 1.1.0');
	passChecks(repository, merged.sha);
	expect((await world.push(repository)).status).toBe(202);
	await world.wait(60_000);
	const [waiting] = await releaseExecutions(api);
	if (waiting?.state !== 'awaiting-approval') throw new Error(`Release is ${waiting?.state}`);
	await world.coordinator(repository).enqueue({
		...waiting,
		approvedBy: 'start',
		started: { via: 'cli', actor: { kind: 'admin', subject: 'owner' }, force: true },
	});
	await world.wait(60_000);
	const run = repository.runs.find(entry => entry.inputs.beepboop_execution_id === waiting.id);
	if (!run) throw new Error('The forced release dispatched no run');
	run.status = 'in_progress';
	const identity = runIdentity(repository, run, 'publish-main.yml');
	await begin(world, identity, waiting.id, 'main', 'release');
	return { execution: waiting, identity };
}

function started(begun: Map<string, { execution: Execution; identity: FakeWorkflowRunIdentity }>, name: string) {
	const entry = begun.get(name);
	if (!entry) throw new Error(`No ${name} run`);
	return entry;
}

async function ledgerOf(repository: Repository, executionId: string) {
	const journal = await world.coordinator(repository).exportJournal();
	const value = journal.find(entry => entry.key === `ledger:${executionId}`)?.value;
	return decodeSync(ledgerSchema, value);
}
async function executionOf(repository: Repository, executionId: ExecutionId) {
	const execution = await world.coordinator(repository).execution(executionId);
	if (!execution) throw new Error('Missing execution');
	return execution;
}
function states(entries: { purl: string; state: string; error?: string }[]) {
	return entries.map(entry => [entry.purl, entry.state, ...(entry.error ? [entry.error] : [])]);
}

test('the ledger publishes crates in dependency order and hands the token only to the publish command', async () => {
	const { repository, begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: {} };
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'published'],
		['pkg:cargo/lint@1.1.0', 'published'],
	]);
	expect(state.commands).toEqual([
		{ command: 'metadata lint-core' },
		{ command: 'package --list lint-core' },
		{ command: 'package lint-core' },
		{ command: 'publish lint-core', token: 'crates-secret' },
		{ command: 'metadata lint' },
		{ command: 'package --list lint' },
		{ command: 'package lint' },
		{ command: 'publish lint', token: 'crates-secret' },
	]);
	const recorded = await executionOf(repository, execution.id);
	expect(recorded.publications.map(p => [p.id, p.version, p.outcome, p.digest])).toEqual([
		[core, '1.1.0', 'succeeded', checksum('lint-core', '1.1.0')],
		[cli, '1.1.0', 'succeeded', checksum('lint', '1.1.0')],
	]);
	const ledger = await ledgerOf(repository, execution.id);
	expect(ledger.records.map(record => [record.purl, record.dependencies, record.publishKind])).toEqual([
		['pkg:cargo/lint-core@1.1.0', [], 'update'],
		['pkg:cargo/lint@1.1.0', [core], 'update'],
	]);
	expect(ledger.records.map(record => record.attempts.map(attempt => attempt.event))).toEqual([
		['claimed', 'published'],
		['claimed', 'published'],
	]);

	const run = repository.runs.find(entry => entry.id === identity.runId);
	if (!run) throw new Error('Missing run');
	run.status = 'completed';
	run.conclusion = 'success';
	await world.workflowRun(repository, run, 'success', 'workflow_dispatch');
	await world.wait(2_000);
	expect((await executionOf(repository, execution.id)).state).toBe('succeeded');
}, 60_000);

test('a crate crates.io already has with the same checksum is reused without publishing', async () => {
	const { repository, begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	registry.set('lint-core@1.1.0', checksum('lint-core', '1.1.0'));
	const state: Cargo = { commands: [], outcomes: {} };
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'reused'],
		['pkg:cargo/lint@1.1.0', 'published'],
	]);
	expect(state.commands.map(entry => entry.command)).not.toContain('publish lint-core');
	expect((await executionOf(repository, execution.id)).publications.map(p => p.outcome)).toEqual([
		'succeeded',
		'succeeded',
	]);
}, 60_000);

test('a different crate on crates.io fails permanently and its dependent never publishes', async () => {
	const { repository, begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	registry.set('lint-core@1.1.0', 'f'.repeat(64));
	const state: Cargo = { commands: [], outcomes: {} };
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'failed-permanent', 'crates.io has a different lint-core 1.1.0'],
		['pkg:cargo/lint@1.1.0', 'failed-retryable', 'pkg:cargo/lint-core did not publish'],
	]);
	expect(state.commands.map(entry => entry.command).filter(command => command.startsWith('publish'))).toEqual([]);
	expect((await executionOf(repository, execution.id)).publications.map(p => [p.id, p.outcome])).toEqual([
		[core, 'failed'],
		[cli, 'failed'],
	]);
}, 60_000);

test('a rate limited crate waits for Retry-After, defers the crates.io budget and then publishes', async () => {
	const { repository, begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	world.advance(Date.parse('2026-11-09T09:58:00.000Z') - Date.now());
	const state: Cargo = { commands: [], outcomes: { 'lint-core': ['429', 'ok'] } };
	const { result, logs } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'published'],
		['pkg:cargo/lint@1.1.0', 'published'],
	]);
	expect(logs).toContain('lint-core 1.1.0: rate-limited');
	expect(logs).toContain('crates.io rate limits lint-core 1.1.0 until 2026-11-09T10:00:00.000Z; waiting 120s');
	expect(state.commands.map(entry => entry.command).filter(command => command.startsWith('publish'))).toEqual([
		'publish lint-core',
		'publish lint-core',
		'publish lint',
	]);
	const ledger = await ledgerOf(repository, execution.id);
	expect(ledger.records[0]?.attempts.map(attempt => [attempt.event, attempt.detail])).toEqual([
		['claimed', undefined],
		['rate-limited', '2026-11-09T10:00:00.000Z'],
		['claimed', undefined],
		['published', undefined],
	]);
	const budget = await world.budgets.instance('crates-io').storage.get('arrival:update');
	expect(budget).toBeGreaterThanOrEqual(Date.parse('2026-11-09T10:00:00.000Z'));
}, 60_000);

test('a failed publish that crates.io lists anyway counts as published', async () => {
	const { begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: { 'lint-core': ['late'] } };
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'published'],
		['pkg:cargo/lint@1.1.0', 'published'],
	]);
}, 60_000);

test('a failed publish stays retryable and the next run attempt publishes it', async () => {
	const { repository, begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: { 'lint-core': ['fail'] } };
	const first = await publishing(identity, execution.id, state);
	if (first.result._tag === 'Failure') throw new Error(first.result.failure.message);
	expect(states(first.result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'failed-retryable', 'error: could not compile lint-core'],
		['pkg:cargo/lint@1.1.0', 'failed-retryable', 'pkg:cargo/lint-core did not publish'],
	]);

	const run = repository.runs.find(entry => entry.id === identity.runId);
	if (!run) throw new Error('Missing run');
	run.attempt = 2;
	const retried = { ...identity, attempt: 2 };
	await begin(world, retried, execution.id, 'main', 'release');
	const second = await publishing(retried, execution.id, state);
	if (second.result._tag === 'Failure') throw new Error(second.result.failure.message);
	expect(states(second.result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'published'],
		['pkg:cargo/lint@1.1.0', 'published'],
	]);
	expect((await executionOf(repository, execution.id)).publications.map(p => [p.id, p.outcome])).toEqual([
		[core, 'succeeded'],
		[cli, 'succeeded'],
	]);
}, 60_000);

const publishFailed = [
	{ name: 'Build', status: 'completed' as const, conclusion: 'success' },
	{ name: 'Publish', status: 'completed' as const, conclusion: 'failure' },
];
async function failRun(
	repository: Repository,
	identity: FakeWorkflowRunIdentity,
	executionId: ExecutionId,
	jobs: Run['jobs'] = publishFailed,
) {
	const run = repository.runs.find(entry => entry.id === identity.runId);
	if (!run) throw new Error('Missing run');
	run.status = 'completed';
	run.conclusion = 'failure';
	run.jobs = jobs;
	await world.workflowRun(repository, run, 'failure', 'workflow_dispatch');
	await world.wait(2_000);
	const after = await executionOf(repository, executionId);
	return [run.attempt, after.state, after.reason];
}

test('Beepboop re-runs the failed jobs while the ledger retries a package, for three attempts', async () => {
	const { repository, begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: { 'lint-core': ['fail', 'fail', 'fail', 'fail'] } };
	const seen: unknown[] = [];
	for (let attempt = 1; attempt <= 4; attempt++) {
		const current = { ...identity, attempt };
		if (attempt > 1) await begin(world, current, execution.id, 'main', 'release');
		await publishing(current, execution.id, state);
		seen.push(await failRun(repository, current, execution.id));
	}
	expect(seen.map(entry => Array.isArray(entry) ? entry.slice(0, 2) : entry)).toEqual([
		[2, 'running'],
		[3, 'running'],
		[4, 'running'],
		[4, 'failed'],
	]);
	expect(state.commands.filter(entry => entry.command === 'publish lint-core')).toHaveLength(4);
}, 60_000);

test('a run with a failed job outside the publish job is never retried automatically', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	await publishing(identity, execution.id, { commands: [], outcomes: { 'lint-core': ['fail'] } });
	const jobs = [...publishFailed, { name: 'Docker', status: 'completed' as const, conclusion: 'failure' }];
	expect((await failRun(repository, identity, execution.id, jobs)).slice(0, 2)).toEqual([1, 'failed']);
}, 60_000);

const strandedJobs = [
	{ name: 'Build', status: 'completed' as const, conclusion: 'success', runner_id: 7, steps: [{}] },
	{ name: 'Test (macos-latest)', status: 'completed' as const, conclusion: 'cancelled', runner_id: 0, steps: [] },
	{ name: 'Publish', status: 'completed' as const, conclusion: 'skipped', runner_id: null, steps: [] },
];

test('a job that never got a runner is retried automatically although the publish job never ran', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	expect((await failRun(repository, identity, execution.id, strandedJobs)).slice(0, 2)).toEqual([2, 'running']);
}, 60_000);

test('a job that failed on a runner is never retried automatically while the publish job never ran', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const jobs = strandedJobs.map(job =>
		job.name === 'Test (macos-latest)' ? { ...job, conclusion: 'failure', runner_id: 9, steps: [{}] } : job
	);
	expect((await failRun(repository, identity, execution.id, jobs)).slice(0, 2)).toEqual([1, 'failed']);
}, 60_000);

test('a cancelled run is never retried automatically even when its jobs never got a runner', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const run = repository.runs.find(entry => entry.id === identity.runId);
	if (!run) throw new Error('Missing run');
	run.status = 'completed';
	run.conclusion = 'cancelled';
	run.jobs = strandedJobs;
	await world.workflowRun(repository, run, 'cancelled', 'workflow_dispatch');
	await world.wait(2_000);
	expect([run.attempt, (await executionOf(repository, execution.id)).state]).toEqual([1, 'cancelled']);
}, 60_000);

// Retryable publication records must never turn provider intervention into a retry.
for (
	const [conclusion, state, kind] of [
		['cancelled', 'failed', 'cancelled'],
		['action_required', 'blocked', 'action-required'],
		['startup_failure', 'failed', 'startup-failure'],
		['neutral', 'failed', 'neutral'],
		['skipped', 'failed', 'skipped'],
		['stale', 'failed', 'stale'],
		['future_conclusion', 'uncertain', 'unknown'],
		[null, 'uncertain', 'unknown'],
	] as const
) {
	test(`a ${conclusion} run keeps its provider outcome despite a retryable publication`, async () => {
		const { repository, begun } = await released({ main: [core] });
		const { execution, identity } = started(begun, 'main');
		await publishing(identity, execution.id, { commands: [], outcomes: { 'lint-core': ['fail'] } });
		const run = repository.runs.find(entry => entry.id === identity.runId);
		if (!run) throw new Error('Missing run');
		run.status = 'completed';
		run.conclusion = conclusion;
		run.jobs = publishFailed;
		await world.workflowRun(repository, run, conclusion, 'workflow_dispatch');
		await world.wait(2_000);
		const after = await executionOf(repository, execution.id);
		expect([run.attempt, after.state, after.github]).toEqual([1, state, {
			kind,
			status: 'completed',
			conclusion,
			completed: true,
		}]);
		expect(after.reason).toBeTruthy();
	}, 60_000);
}

for (const conclusion of ['cancelled', 'action_required', 'startup_failure', 'future_conclusion', null]) {
	test(`a second ${conclusion} job prevents an automatic publication retry`, async () => {
		const { repository, begun } = await released({ main: [core] });
		const { execution, identity } = started(begun, 'main');
		await publishing(identity, execution.id, { commands: [], outcomes: { 'lint-core': ['fail'] } });
		const jobs = [...publishFailed, { name: 'Other', status: 'completed' as const, conclusion }];
		expect((await failRun(repository, identity, execution.id, jobs)).slice(0, 2)).toEqual([1, 'failed']);
	}, 60_000);
}

test('retry classification includes jobs after the first page of the current attempt', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	await publishing(identity, execution.id, { commands: [], outcomes: { 'lint-core': ['fail'] } });
	const jobs = [
		...publishFailed,
		...Array.from({ length: 99 }, (_, index) => ({
			name: `Build ${index}`,
			status: 'completed' as const,
			conclusion: 'success',
		})),
		{ name: 'Other', status: 'completed' as const, conclusion: 'cancelled' },
	];
	expect((await failRun(repository, identity, execution.id, jobs)).slice(0, 2)).toEqual([1, 'failed']);
}, 60_000);

for (const conclusion of ['cancelled', 'action_required', 'failure']) {
	test(`registry rate limits do not redispatch a ${conclusion} run with incompatible jobs`, async () => {
		const { repository, begun } = await released({ main: [core] });
		const { execution, identity } = started(begun, 'main');
		await publishing(identity, execution.id, { commands: [], outcomes: { 'lint-core': ['tomorrow'] } });
		const run = repository.runs.find(entry => entry.id === identity.runId);
		if (!run) throw new Error('Missing run');
		run.status = 'completed';
		run.conclusion = conclusion;
		run.jobs = [...publishFailed, { name: 'Other', status: 'completed', conclusion: 'cancelled' }];
		await world.workflowRun(repository, run, conclusion, 'workflow_dispatch');
		await world.wait(61_000);
		const after = await executionOf(repository, execution.id);
		expect([repository.runs.length, run.attempt, after.state]).toEqual([
			1,
			1,
			conclusion === 'action_required' ? 'blocked' : conclusion === 'cancelled' ? 'cancelled' : 'failed',
		]);
	}, 60_000);
}

test('a run waiting on GitHub resumes without retaining its intervention reason', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const run = repository.runs.find(entry => entry.id === identity.runId);
	if (!run) throw new Error('Missing run');
	run.status = 'completed';
	run.conclusion = 'action_required';
	await world.workflowRun(repository, run, run.conclusion, 'workflow_dispatch');
	await world.wait(2_000);
	expect((await executionOf(repository, execution.id)).state).toBe('blocked');
	for (const status of ['requested', 'pending', 'waiting', 'in_progress']) {
		run.status = status;
		run.conclusion = null;
		if (status === 'in_progress') {
			await begin(world, identity, execution.id, 'main', 'release');
			expect((await executionOf(repository, execution.id)).reason).toBeUndefined();
		}
		await world.wait(61_000);
		const after = await executionOf(repository, execution.id);
		expect(after.github).toEqual({
			kind: status === 'in_progress' ? 'running' : 'waiting',
			status,
			conclusion: null,
			completed: false,
		});
		if (status === 'in_progress') expect(after.reason).toBeUndefined();
		else expect(after.reason).toContain(status);
	}
}, 60_000);

test('a retry after the branch moved finishes a published release whose run left a crate behind', async () => {
	const { repository, api, begun } = await released({ main: [core, cli] }, cargoLayout, '1.1.0', true);
	const { execution, identity } = started(begun, 'main');
	const run = repository.runs.find(entry => entry.id === identity.runId);
	if (!run || !execution.draftRelease) throw new Error('Expected a dispatched run with a draft release');
	const draft = execution.draftRelease.id, tag = 'a'.repeat(40);
	await withIdentity(world, identity, async () => {
		await Effect.runPromise(workflowCall(world, '/api/workflow/refs-plan', { executionId: execution.id }));
		world.github.recordTag(repository, 'v1.1.0', tag, execution.sourceSha, false);
		await Effect.runPromise(workflowCall(world, '/api/workflow/refs-complete', { executionId: execution.id }));
		await Effect.runPromise(workflowCall(world, '/api/workflow/release', { executionId: execution.id }));
	});
	const published = () => repository.releases.map(release => [release.id, release.tag, release.draft]);
	expect(published()).toEqual([[draft, 'v1.1.0', false]]);
	const state: Cargo = { commands: [], outcomes: { lint: ['fail'] } };
	const first = await publishing(identity, execution.id, state);
	if (first.result._tag === 'Failure') throw new Error(first.result.failure.message);
	expect(states(first.result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'published'],
		['pkg:cargo/lint@1.1.0', 'failed-retryable', 'error: could not compile lint'],
	]);
	const jobs = [...publishFailed, { name: 'Binaries', status: 'completed' as const, conclusion: 'failure' }];
	expect((await failRun(repository, identity, execution.id, jobs)).slice(0, 2)).toEqual([1, 'failed']);

	world.github.push(repository, { 'README.md': '# lint\n\nMoved on.\n' }, 'Move the branch');
	expect((await api('/api/executions/recover', { id: execution.id, recovery: 'retry' })).status).toBe(200);
	await world.wait(2_000);
	const reopened = await executionOf(repository, execution.id);
	expect([reopened.state, reopened.runId, reopened.runAttempt, run.attempt]).toEqual(['running', run.id, 2, 2]);
	expect(reopened.publications.map(p => [p.id, p.outcome])).toEqual([
		['refs:release', 'succeeded'],
		['pkg:github/octo/lint', 'succeeded'],
		[core, 'succeeded'],
		[cli, 'pending'],
	]);

	const report = { executionId: execution.id, purl: 'pkg:cargo/lint@1.1.0', outcome: 'published' };
	const stale = await withIdentity(
		world,
		identity,
		() => Effect.runPromise(Effect.result(workflowCall(world, '/api/workflow/publish/report', report))),
	);
	expect(stale._tag === 'Failure' && stale.failure.message).toContain('Publication identity mismatch');

	run.status = 'in_progress';
	const retried = { ...identity, attempt: 2 };
	await begin(world, retried, execution.id, 'main', 'release');
	const second = await publishing(retried, execution.id, state);
	if (second.result._tag === 'Failure') throw new Error(second.result.failure.message);
	expect(states(second.result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'published'],
		['pkg:cargo/lint@1.1.0', 'published'],
	]);
	expect(state.commands.map(entry => entry.command).filter(command => command.startsWith('publish'))).toEqual([
		'publish lint-core',
		'publish lint',
		'publish lint',
	]);
	expect((await ledgerOf(repository, execution.id)).records.map(record => record.attempts.map(a => a.event)))
		.toEqual([
			['claimed', 'published'],
			['claimed', 'failed', 'claimed', 'published'],
		]);

	run.status = 'completed';
	run.conclusion = 'success';
	await world.workflowRun(repository, run, 'success', 'workflow_dispatch');
	await world.wait(2_000);
	const finished = await executionOf(repository, execution.id);
	expect([finished.state, finished.publications.map(p => [p.id, p.outcome])]).toEqual([
		'succeeded',
		[
			['refs:release', 'succeeded'],
			['pkg:github/octo/lint', 'succeeded'],
			[core, 'succeeded'],
			[cli, 'succeeded'],
		],
	]);
	expect(published()).toEqual([[draft, 'v1.1.0', false]]);
	expect(repository.refs.get('tags/v1.1.0')).toBe(tag);
}, 60_000);

test('a package the registry holds with a different digest is never retried automatically', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	registry.set('lint-core@1.1.0', 'd'.repeat(64));
	await publishing(identity, execution.id, { commands: [], outcomes: {} });
	expect((await failRun(repository, identity, execution.id)).slice(0, 2)).toEqual([1, 'failed']);
}, 60_000);

test('crates.io errors never count as proof that a crate is missing', async () => {
	const { begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	registryDown = 3;
	const state: Cargo = { commands: [], outcomes: {} };
	const { result, logs } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([['pkg:cargo/lint-core@1.1.0', 'published']]);
	expect(logs.filter(line => line.startsWith('crates.io could not confirm whether it has lint-core 1.1.0')))
		.toHaveLength(
			3,
		);
	expect(state.commands.map(entry => entry.command).filter(command => command.startsWith('publish'))).toEqual([
		'publish lint-core',
	]);
}, 60_000);

test('a stream waits in the ledger for the stream of the same commit that publishes its dependency', async () => {
	const { repository, begun } = await released({ main: [core], cli: [cli] });
	expect(world.github.dispatches.map(dispatch => dispatch.file).sort()).toEqual([
		'publish-cli.yml',
		'publish-main.yml',
	]);
	const main = started(begun, 'main'), dependent = started(begun, 'cli');
	const waiting = await withIdentity(world, dependent.identity, () =>
		Effect.runPromise(
			workflowCall(world, '/api/workflow/publish/next', { executionId: dependent.execution.id }),
		));
	expect(waiting).toEqual({
		kind: 'wait',
		until: Date.now() + 30_000,
		reason: 'lint 1.1.0 waits for pkg:cargo/lint-core',
	});

	const state: Cargo = { commands: [], outcomes: {} };
	const first = await publishing(main.identity, main.execution.id, state);
	if (first.result._tag === 'Failure') throw new Error(first.result.failure.message);
	expect(states(first.result.success)).toEqual([['pkg:cargo/lint-core@1.1.0', 'published']]);
	const second = await publishing(dependent.identity, dependent.execution.id, state);
	if (second.result._tag === 'Failure') throw new Error(second.result.failure.message);
	expect(states(second.result.success)).toEqual([['pkg:cargo/lint@1.1.0', 'published']]);
	expect((await executionOf(repository, dependent.execution.id)).publications.map(p => [p.id, p.outcome])).toEqual([
		[cli, 'succeeded'],
	]);
}, 60_000);

const pypi = new Map<string, string>();
function servePypi() {
	pypi.clear();
	pypi.set('lint-py@1.0.0', 'd'.repeat(64));
	world.network.serve('pypi.org', request =>
		pypiResponse(request, name => ({
			latest: '1.0.0',
			files: version => {
				const sha = pypi.get(`${name}@${version}`);
				return sha
					? [
						{ packagetype: 'bdist_wheel', yanked: false, digests: { sha256: 'b'.repeat(64) } },
						{ packagetype: 'sdist', yanked: false, digests: { sha256: sha } },
					]
					: undefined;
			},
		})));
}
const npm = '@octo/lint', python = 'lint-py';
function sdist(version: string) {
	return `lint-py ${version} sdist\n`;
}
function pkgInfo(version: string, readme: boolean) {
	return `Metadata-Version: 2.4\nName: lint-py\nVersion: ${version}\nSummary: A test project\nProject-URL: Repository, https://github.com/octo/example\nLicense-Expression: MIT\nDescription-Content-Type: text/plain\n${
		readme ? '\nA test project\n' : ''
	}`;
}
interface Bindings {
	commands: { command: string; cwd: string; env: Record<string, string> }[];
	empty?: boolean;
	limited?: number;
	stripped?: string[];
	entries?: Record<string, unknown>;
	added?: string[];
}
function bindings(state: Bindings, version: string): Runner<unknown>['run'] {
	return (argv, options) =>
		Effect.sync((): Command => {
			const flags = argv.filter(arg => !arg.startsWith(target));
			state.commands.push({ command: flags.join(' '), cwd: options.cwd, env: options.env ?? {} });
			const after = (flag: string) => argv[argv.indexOf(flag) + 1] ?? '';
			if (argv[0] === 'uv' && argv[1] === 'build') {
				if (state.empty) return { code: 0, stdout: 'Built nothing', output: 'Built nothing' };
				writeFileSync(join(after('--out-dir'), `lint_py-${version}.tar.gz`), sdist(version));
				writeFileSync(join(after('--out-dir'), `lint_py-${version}-py3-none-any.whl`), 'wheel\n');
				return { code: 0, stdout: 'Successfully built', output: 'Successfully built' };
			}
			if (argv[0] === 'uv' && (state.limited ?? 0) > 0) {
				state.limited = (state.limited ?? 0) - 1;
				return {
					code: 2,
					stdout: 'error: Upload failed with status code 429 Too Many Requests\nRetry-After: 45',
					output: 'error: Upload failed with status code 429 Too Many Requests\nRetry-After: 45',
				};
			}
			if (argv[0] === 'uv') {
				pypi.set(`${python}@${version}`, createHash('sha256').update(sdist(version)).digest('hex'));
				return { code: 0, stdout: 'Uploading lint_py', output: 'Uploading lint_py' };
			}
			if (argv[0] === 'tar' && argv[3] === 'package/package.json') {
				const manifest = JSON.stringify({ name: npm, version, ...npmMetadata, ...state.entries });
				return { code: 0, stdout: manifest, output: manifest };
			}
			if (argv[0] === 'tar' && argv[1] === '-tzf') {
				const listing = ['PKG-INFO', 'pyproject.toml', 'LICENSE'].filter(file => !state.stripped?.includes(file))
					.map(file => `lint_py-${version}/${file}\n`).join('');
				return { code: 0, stdout: listing, output: listing };
			}
			if (argv[0] === 'unzip') {
				const info = `lint_py-${version}.dist-info`;
				const listing = [
					'lint_py/__init__.py',
					`${info}/METADATA`,
					...(state.stripped?.includes('LICENSE') ? [] : [`${info}/licenses/LICENSE`]),
				].map(file => `${file}\n`).join('');
				return { code: 0, stdout: listing, output: listing };
			}
			if (argv[0] === 'tar') {
				const info = pkgInfo(version, !state.stripped?.includes('README.md'));
				return { code: 0, stdout: info, output: info };
			}
			if (argv[1] === 'pack') {
				writeFileSync(join(after('--pack-destination'), `octo-lint-${version}.tgz`), 'tarball\n');
				const files = ['package.json', 'LICENSE', 'README.md', 'index.js', ...state.added ?? []].filter(path =>
					!state.stripped?.includes(path)
				)
					.map(path => ({ path }));
				const stdout = `> @octo/lint@${version} prepack\n> tsc\n\n${
					JSON.stringify(
						[{ filename: `octo-lint-${version}.tgz`, integrity: npmIntegrity(npm, version), files }],
						null,
						2,
					)
				}\n`;
				return { code: 0, stdout, output: `npm notice Tarball Contents\n${stdout}` };
			}
			world.npm.publish(npm, version, argv[argv.indexOf('--tag') + 1]);
			return { code: 0, stdout: `+ ${npm}@${version}`, output: `+ ${npm}@${version}` };
		});
}
const npmId = 'pkg:npm/%40octo/lint', pypiId = 'pkg:pypi/lint-py';
const bindingCredentials = { NODE_AUTH_TOKEN: 'npm-token', UV_PUBLISH_TOKEN: 'pypi-token' };

test('npm publishes an SDK before the CLI it optionally installs when the CLI needs the SDK', async () => {
	const sdk = '@octo/sdk', cli = '@octo/cli';
	const layout: Layout = {
		managers: ['npm', 'workflow'],
		secrets: {},
		files: version => ({
			'packages/sdk/README.md': '# SDK\n',
			'packages/sdk/LICENSE': licenseText,
			'packages/sdk/package.json': npmManifest(sdk, version, {
				dependencies: { [cli]: 'workspace:*' },
				optionalDependencies: { [cli]: 'workspace:*' },
			}),
			'apps/cli/README.md': '# CLI\n',
			'apps/cli/LICENSE': licenseText,
			'apps/cli/package.json': npmManifest(cli, version, { peerDependencies: { [sdk]: 'workspace:*' } }),
		}),
	};
	world.npm.publish(sdk, '1.0.0');
	world.npm.publish(cli, '1.0.0');
	const { begun } = await released({ main: ['pkg:npm/%40octo/cli', 'pkg:npm/%40octo/sdk'] }, layout);
	const { execution, identity } = started(begun, 'main');
	const executionId = execution.id;
	await withIdentity(world, identity, async () => {
		const next = () => Effect.runPromise(workflowCall(world, '/api/workflow/publish/next', { executionId }));
		const purl = 'pkg:npm/%40octo/sdk@1.1.0';
		expect(await next()).toMatchObject({ kind: 'publish', package: { purl } });
		const claimed = await Effect.runPromise(workflowCall(world, '/api/workflow/publish/claim', {
			executionId,
			purl,
			digest: npmIntegrity(sdk, '1.1.0'),
		}));
		expect(claimed).toMatchObject({ kind: 'publish' });
		const early = await Effect.runPromise(workflowCall(world, '/api/workflow/publish/claim', {
			executionId,
			purl: 'pkg:npm/%40octo/cli@1.1.0',
			digest: npmIntegrity(cli, '1.1.0'),
		}));
		expect(early).toMatchObject({ kind: 'wait' });
		world.npm.publish(sdk, '1.1.0');
		await Effect.runPromise(workflowCall(world, '/api/workflow/publish/report', {
			executionId,
			purl,
			outcome: 'published',
		}));
		expect(await next()).toMatchObject({ kind: 'publish', package: { purl: 'pkg:npm/%40octo/cli@1.1.0' } });
	});
}, 60_000);

test.each(['one ledger', 'two ledgers'])('the publisher reports a hard dependency cycle in %s', async (scope) => {
	const a = '@octo/a', b = '@octo/b';
	const layout: Layout = {
		managers: ['npm', 'workflow'],
		secrets: {},
		files: version => ({
			'a/README.md': '# A\n',
			'a/LICENSE': licenseText,
			'a/package.json': npmManifest(a, version, { dependencies: { [b]: 'workspace:*' } }),
			'b/README.md': '# B\n',
			'b/LICENSE': licenseText,
			'b/package.json': npmManifest(b, version, { dependencies: { [a]: 'workspace:*' } }),
		}),
	};
	world.npm.publish(a, '1.0.0');
	world.npm.publish(b, '1.0.0');
	const aId = 'pkg:npm/%40octo/a', bId = 'pkg:npm/%40octo/b';
	const streams: Record<string, string[]> = scope === 'one ledger'
		? { main: [aId, bId] }
		: { main: [aId], other: [bId] };
	const { begun } = await released(streams, layout);
	const next = (stream: string) => {
		const { execution, identity } = started(begun, stream);
		return withIdentity(world, identity, () => Effect.runPromise(Effect.result(
			workflowCall(world, '/api/workflow/publish/next', { executionId: execution.id }),
		)));
	};
	if (scope === 'two ledgers') {
		expect(await next('main')).toMatchObject({ _tag: 'Success', success: { kind: 'wait' } });
	}
	const result = await next(scope === 'one ledger' ? 'main' : 'other');
	expect(result._tag === 'Failure' && result.failure.message).toContain('Publication dependency cycle at');
}, 60_000);

test('npm and PyPI packages publish through npm and uv and verify their integrity and sha256', async () => {
	servePypi();
	world.npm.publish(npm, '1.0.0');
	const { repository, begun } = await released({ main: [npmId, pypiId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	const state: Bindings = { commands: [] };
	const { result } = await publishing(identity, execution.id, {
		run: bindings(state, '1.1.0'),
		credentials: bindingCredentials,
		provenance: true,
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:npm/%40octo/lint@1.1.0', 'published'],
		['pkg:pypi/lint-py@1.1.0', 'published'],
	]);
	const npmAuth = { 'npm_config_//registry.npmjs.org/:_authToken': 'npm-secret' };
	const secrets = { NODE_AUTH_TOKEN: 'npm-secret', UV_PUBLISH_TOKEN: 'pypi-secret', ...npmAuth };
	expect(state.commands).toEqual([
		{ command: 'npm pack --json --pack-destination', cwd: 'bindings/js', env: {} },
		{ command: 'tar -xzOf package/package.json', cwd: '.', env: {} },
		{ command: 'npm publish --access public --tag latest --provenance', cwd: 'bindings/js', env: secrets },
		{ command: 'uv build --project bindings/python --out-dir', cwd: '.', env: {} },
		{ command: 'tar -xzOf lint_py-1.1.0/PKG-INFO', cwd: '.', env: {} },
		{ command: 'unzip -Z1', cwd: '.', env: {} },
		{ command: 'tar -tzf', cwd: '.', env: {} },
		{ command: 'uv publish --check-url https://pypi.org/simple/', cwd: '.', env: secrets },
	]);
	expect((await executionOf(repository, execution.id)).publications.map(p => [p.id, p.outcome, p.digest])).toEqual([
		[npmId, 'succeeded', npmIntegrity(npm, '1.1.0')],
		[pypiId, 'succeeded', createHash('sha256').update(sdist('1.1.0')).digest('hex')],
	]);
	expect(Effect.runSync(Effect.result(requireAll(result.success)))._tag).toBe('Success');
}, 60_000);

test('npm and PyPI versions the registries already have are reused or refused by digest', async () => {
	servePypi();
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [npmId, pypiId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	world.npm.publish(npm, '1.1.0');
	pypi.set('lint-py@1.1.0', 'e'.repeat(64));
	const state: Bindings = { commands: [] };
	const { result } = await publishing(identity, execution.id, {
		run: bindings(state, '1.1.0'),
		credentials: bindingCredentials,
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:npm/%40octo/lint@1.1.0', 'reused'],
		['pkg:pypi/lint-py@1.1.0', 'failed-permanent', 'PyPI has a different lint-py 1.1.0'],
	]);
	expect(state.commands.map(entry => entry.command)).toEqual([
		'npm pack --json --pack-destination',
		'tar -xzOf package/package.json',
		'uv build --project bindings/python --out-dir',
		'tar -xzOf lint_py-1.1.0/PKG-INFO',
		'unzip -Z1',
		'tar -tzf',
	]);
	const required = Effect.runSync(Effect.result(requireAll(result.success)));
	expect(required._tag === 'Failure' && required.failure.message).toBe(
		'1 required publication did not publish: pkg:pypi/lint-py@1.1.0',
	);
}, 60_000);

test('an npm prerelease publishes under the stream prerelease channel without provenance', async () => {
	servePypi();
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [npmId] }, bindingsLayout, '1.1.0-rc.1');
	const { execution, identity } = started(begun, 'main');
	const state: Bindings = { commands: [] };
	const { result } = await publishing(identity, execution.id, {
		run: bindings(state, '1.1.0-rc.1'),
		credentials: { NPM_TOKEN: 'npm-token' },
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([['pkg:npm/%40octo/lint@1.1.0-rc.1', 'published']]);
	expect(state.commands.find(entry => entry.command.startsWith('npm publish'))).toEqual({
		command: 'npm publish --access public --tag next',
		cwd: 'bindings/js',
		env: { NPM_TOKEN: 'npm-secret', 'npm_config_//registry.npmjs.org/:_authToken': 'npm-secret' },
	});
	expect(world.npm.packages.get(npm)?.tags).toEqual({ latest: '1.0.0', next: '1.1.0-rc.1' });
}, 60_000);

test('the runner reads a dist tag sent as the deprecated channel and warns', async () => {
	servePypi();
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [npmId] }, bindingsLayout, '1.1.0-rc.1');
	const { execution, identity } = started(begun, 'main');
	const state: Bindings = { commands: [] };
	const sent: unknown[] = [];
	const asChannel = (value: unknown): unknown => {
		if (!isRecord(value) || !isRecord(value.package)) return value;
		const { distTag, ...pkg } = value.package;
		return { ...value, package: distTag === undefined ? pkg : { ...pkg, channel: distTag } };
	};
	const { result, logs } = await publishing(identity, execution.id, {
		run: bindings(state, '1.1.0-rc.1'),
		credentials: { NPM_TOKEN: 'npm-token' },
		answer: (_path, value) => {
			sent.push(value);
			return asChannel(value);
		},
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(state.commands.find(entry => entry.command.startsWith('npm publish'))?.command).toBe(
		'npm publish --access public --tag next',
	);
	expect(logs).toContain(
		'::warning::Beepboop sent the dist tag of pkg:npm/%40octo/lint@1.1.0-rc.1 as the deprecated channel field. Update the Beepboop server.',
	);
	const packages = sent.flatMap(value => isRecord(value) && isRecord(value.package) ? [value.package] : []);
	expect(packages.length).toBeGreaterThan(0);
	expect(packages.map(pkg => [pkg.distTag, 'channel' in pkg])).toEqual(packages.map(() => ['next', false]));
}, 60_000);

const tool = 'pkg:npm/%40octo/tool', toolLinux = 'pkg:npm/%40octo/tool-linux-x64';
const generatedLayout: Layout = {
	managers: ['npm', 'workflow'],
	secrets: { 'npm-token': 'npm-secret' },
	files: version => ({
		'Cargo.toml': `[package]\nname = "tool"\nversion = "${version}"\n`,
		'distribution/npm/targets.json': JSON.stringify({
			scope: '@octo',
			facades: [{ name: '@octo/tool', pkg: 'tool' }],
			targets: [{ pkg: 'linux-x64' }],
		}),
	}),
};

interface Tarballs {
	commands: string[];
	manifests: Map<string, { name: string; version: string }>;
}
function tarballs(state: Tarballs) {
	return (argv: string[]) =>
		Effect.sync((): Command => {
			const file = argv[2] ?? '';
			const manifest = state.manifests.get(file);
			state.commands.push(`${argv.slice(0, 2).join(' ')} ${manifest?.name ?? file}`);
			if (!manifest) return { code: 2, stdout: '', output: `tar: ${file}: Cannot open` };
			if (argv[0] === 'tar' && argv[1] === '-tzf') {
				const listing = 'package/package.json\npackage/README.md\npackage/LICENSE\npackage/bin/tool\n';
				return { code: 0, stdout: listing, output: listing };
			}
			if (argv[0] === 'tar') {
				const packaged = JSON.stringify({ ...manifest, ...npmMetadata });
				return { code: 0, stdout: packaged, output: packaged };
			}
			const digest = `sha512-${createHash('sha512').update(readFileSync(file)).digest('base64')}`;
			world.npm.publish(manifest.name, manifest.version, argv[argv.indexOf('--tag') + 1], digest);
			return { code: 0, stdout: `+ ${manifest.name}@${manifest.version}`, output: '' };
		});
}
function packTarballs(names: string[], version: string): Tarballs {
	const directory = join(target, 'tarballs');
	mkdirSync(directory, { recursive: true });
	const manifests = new Map<string, { name: string; version: string }>();
	for (const name of names) {
		const file = join(directory, `${name.replace('@', '').replace('/', '-')}-${version}.tgz`);
		writeFileSync(file, `${name} ${version} tarball\n`);
		manifests.set(file, { name, version });
	}
	return { commands: [], manifests };
}
function tarballDigest(name: string, version: string) {
	const file = join(target, 'tarballs', `${name.replace('@', '').replace('/', '-')}-${version}.tgz`);
	return `sha512-${createHash('sha512').update(readFileSync(file)).digest('base64')}`;
}

test('generated npm packages publish their prebuilt tarballs, the platform before its facade', async () => {
	world.npm.publish('@octo/tool', '1.0.0');
	world.npm.publish('@octo/tool-linux-x64', '1.0.0');
	const { repository, begun } = await released({ main: [toolLinux, tool] }, generatedLayout);
	const { execution, identity } = started(begun, 'main');
	const state = packTarballs(['@octo/tool-linux-x64', '@octo/tool'], '1.1.0');
	const { result } = await publishing(identity, execution.id, {
		run: tarballs(state),
		credentials: { NODE_AUTH_TOKEN: 'npm-token' },
		tarballs: join(target, 'tarballs'),
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:npm/%40octo/tool-linux-x64@1.1.0', 'published'],
		['pkg:npm/%40octo/tool@1.1.0', 'published'],
	]);
	expect(state.commands.filter(command => command.startsWith('npm publish'))).toEqual([
		'npm publish @octo/tool-linux-x64',
		'npm publish @octo/tool',
	]);
	expect((await executionOf(repository, execution.id)).publications.map(p => [p.id, p.outcome, p.digest])).toEqual([
		[toolLinux, 'succeeded', tarballDigest('@octo/tool-linux-x64', '1.1.0')],
		[tool, 'succeeded', tarballDigest('@octo/tool', '1.1.0')],
	]);
}, 60_000);

test('a generated npm package without its tarball fails before its claim and its facade never publishes', async () => {
	world.npm.publish('@octo/tool', '1.0.0');
	world.npm.publish('@octo/tool-linux-x64', '1.0.0');
	const { begun } = await released({ main: [toolLinux, tool] }, generatedLayout);
	const { execution, identity } = started(begun, 'main');
	const state = packTarballs(['@octo/tool'], '1.1.0');
	const { result } = await publishing(identity, execution.id, {
		run: tarballs(state),
		tarballs: join(target, 'tarballs'),
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		[
			'pkg:npm/%40octo/tool-linux-x64@1.1.0',
			'failed-retryable',
			`${join(target, 'tarballs')} holds no tarball for @octo/tool-linux-x64 1.1.0`,
		],
		['pkg:npm/%40octo/tool@1.1.0', 'failed-retryable', `${toolLinux} did not publish`],
	]);
	expect(state.commands.filter(command => command.startsWith('npm'))).toEqual([]);
}, 60_000);

test('a generated npm package publishes only from a tarball, and duplicate tarballs stop the run', async () => {
	world.npm.publish('@octo/tool', '1.0.0');
	world.npm.publish('@octo/tool-linux-x64', '1.0.0');
	const { begun } = await released({ main: [toolLinux, tool] }, generatedLayout);
	const { execution, identity } = started(begun, 'main');
	const state = packTarballs(['@octo/tool-linux-x64'], '1.1.0');
	const unset = await publishing(identity, execution.id, { run: tarballs(state) });
	if (unset.result._tag === 'Failure') throw new Error(unset.result.failure.message);
	expect(states(unset.result.success)).toEqual([
		[
			'pkg:npm/%40octo/tool-linux-x64@1.1.0',
			'failed-retryable',
			'@octo/tool-linux-x64 is generated; pass its tarball through the npm-tarballs input',
		],
		['pkg:npm/%40octo/tool@1.1.0', 'failed-retryable', `${toolLinux} did not publish`],
	]);
	expect(state.commands).toEqual([]);

	const copy = join(target, 'tarballs', 'copy.tgz');
	writeFileSync(copy, 'copy\n');
	state.manifests.set(copy, { name: '@octo/tool-linux-x64', version: '1.1.0' });
	const doubled = await publishing(identity, execution.id, {
		run: tarballs(state),
		tarballs: join(target, 'tarballs'),
	});
	expect(doubled.result._tag === 'Failure' && doubled.result.failure.message).toBe(
		`${join(target, 'tarballs')} holds two tarballs for @octo/tool-linux-x64@1.1.0`,
	);
	expect(state.commands.filter(command => command.startsWith('npm'))).toEqual([]);
}, 60_000);

test('npm provenance follows the visibility of the repository in the workflow event', () => {
	expect(publicRepository('false')).toBe(true);
	for (const value of ['true', 'null', '', 'false\n', undefined]) {
		expect(publicRepository(value)).toBe(false);
	}
});

test('a crate that fails to package is reported failed and its dependent does not publish', async () => {
	const { begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: {}, broken: ['lint-core'] };
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		[
			'pkg:cargo/lint-core@1.1.0',
			'failed-retryable',
			'cargo package exited 101\nerror: failed to verify package lint-core',
		],
		['pkg:cargo/lint@1.1.0', 'failed-retryable', 'pkg:cargo/lint-core did not publish'],
	]);
}, 60_000);

test('a crate packaged without a README fails before its claim and its dependent does not publish', async () => {
	const { repository, begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: {}, stripped: { 'lint-core': ['README.md'] } };
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'failed-retryable', 'The lint-core 1.1.0 package lacks README'],
		['pkg:cargo/lint@1.1.0', 'failed-retryable', 'pkg:cargo/lint-core did not publish'],
	]);
	expect(state.commands.map(entry => entry.command)).toEqual([
		'metadata lint-core',
		'package --list lint-core',
		'package lint-core',
	]);
	expect((await ledgerOf(repository, execution.id)).records[0]?.attempts.map(attempt => attempt.event)).toEqual([
		'failed',
	]);
}, 60_000);

test('a forced release publishes a crate packaged without a README', async () => {
	const { execution, identity } = await forcedRelease();
	const state: Cargo = { commands: [], outcomes: {}, stripped: { 'lint-core': ['README.md'] } };
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([['pkg:cargo/lint-core@1.1.0', 'published']]);
	expect(state.commands.map(entry => entry.command)).toContain('publish lint-core');
}, 60_000);

test('a stream that switched the metadata gate off publishes a crate packaged without a README', async () => {
	const { repository, api, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const skipped = await api('/api/repositories/gates/skip', {
		repositoryId: repository.id,
		stream: 'main',
		gate: { kind: 'metadata' },
		skip: true,
	});
	expect(skipped.status).toBe(200);
	const state: Cargo = { commands: [], outcomes: {}, stripped: { 'lint-core': ['README.md'] } };
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([['pkg:cargo/lint-core@1.1.0', 'published']]);
	expect(state.commands.map(entry => entry.command)).toContain('publish lint-core');
}, 60_000);

test('cargo metadata without description, license or repository fails the crate and names each field', async () => {
	const { begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: {} };
	const run = cargo(state);
	const { result } = await publishing(identity, execution.id, {
		run: (argv, options) =>
			argv[1] === 'metadata' ? Effect.succeed(cargoMetadata(target, { description: null })) : run(argv, options),
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		[
			'pkg:cargo/lint-core@1.1.0',
			'failed-retryable',
			'The lint-core 1.1.0 package lacks description, license, repository',
		],
	]);
}, 60_000);

test('npm and PyPI packages built without a README fail before their claims', async () => {
	servePypi();
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [npmId, pypiId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	const state: Bindings = { commands: [], stripped: ['README.md'] };
	const { result } = await publishing(identity, execution.id, {
		run: bindings(state, '1.1.0'),
		credentials: bindingCredentials,
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:npm/%40octo/lint@1.1.0', 'failed-retryable', 'The @octo/lint 1.1.0 package lacks README'],
		['pkg:pypi/lint-py@1.1.0', 'failed-retryable', 'The lint-py 1.1.0 package lacks README'],
	]);
	expect(
		state.commands.some(entry => entry.command.startsWith('npm publish') || entry.command.startsWith('uv publish')),
	)
		.toBe(false);
}, 60_000);

test('Python core metadata needs a long description, a license, a license file and a project URL', () => {
	expect(pythonMissing(pkgInfo('1.1.0', true), true)).toEqual([]);
	expect(pythonMissing(pkgInfo('1.1.0', true), false)).toEqual(['a license file']);
	expect(pythonMissing('Metadata-Version: 2.1\nName: lint-py\nVersion: 1.1.0\nDescription: Lint bindings\n', true))
		.toEqual(['license', 'urls']);
	expect(
		pythonMissing(
			'Metadata-Version: 2.1\r\nName: lint-py\r\nLicense: MIT\r\nHome-page: https://example.com\r\n\r\nLong text\r\n',
			true,
		),
	).toEqual([]);
	expect(
		pythonMissing('Metadata-Version: 2.4\nName: lint-py\nLicense-File: LICENSE\nProject-URL: Docs, https://x\n', true),
	).toEqual(['README']);
});

test('a Python distribution ships a license file at the sdist root, in LICENSES/ or in the wheel dist-info', () => {
	expect(pythonArchiveLicensed('lint_py-1.1.0.tar.gz', ['lint_py-1.1.0/PKG-INFO', 'lint_py-1.1.0/LICENSE.txt'])).toBe(
		true,
	);
	expect(pythonArchiveLicensed('lint_py-1.1.0.tar.gz', ['lint_py-1.1.0/LICENSES/MIT.txt'])).toBe(true);
	expect(pythonArchiveLicensed('lint_py-1.1.0.tar.gz', ['lint_py-1.1.0/src/lint_py/LICENSE'])).toBe(false);
	expect(pythonArchiveLicensed('lint_py-1.1.0-py3-none-any.whl', ['lint_py-1.1.0.dist-info/licenses/LICENSE'])).toBe(
		true,
	);
	expect(pythonArchiveLicensed('lint_py-1.1.0-py3-none-any.whl', ['lint_py-1.1.0.dist-info/COPYING'])).toBe(true);
	expect(
		pythonArchiveLicensed('lint_py-1.1.0-py3-none-any.whl', ['lint_py/LICENSE', 'lint_py-1.1.0.dist-info/METADATA']),
	)
		.toBe(false);
});

test('a crate with only the license field and no license file fails before its claim', async () => {
	const { begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: {}, stripped: { 'lint-core': ['LICENSE'] } };
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'failed-retryable', 'The lint-core 1.1.0 package lacks a license file'],
	]);
	expect(state.commands.some(entry => entry.command.startsWith('publish'))).toBe(false);
}, 60_000);

test('a crate whose license-file path is in the package passes without a LICENSE file', async () => {
	const { begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: {} };
	const run = cargo(state);
	const listing = 'Cargo.toml\nREADME.md\nlegal/TERMS.txt\nsrc/lib.rs\n';
	const { result } = await publishing(identity, execution.id, {
		run: (argv, options) =>
			argv[1] === 'metadata'
				? Effect.succeed(cargoMetadata(target, { ...crateFields, license: null, license_file: 'legal/TERMS.txt' }))
				: argv[2] === '--list'
				? Effect.succeed({ code: 0, stdout: listing, output: listing })
				: run(argv, options),
		credentials: { CARGO_REGISTRY_TOKEN: 'crates-io' },
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([['pkg:cargo/lint-core@1.1.0', 'published']]);
}, 60_000);

test(
	'an npm package whose manifest names missing files or unresolved workspace versions fails before its claim',
	async () => {
		world.npm.publish(npm, '1.0.0');
		const { begun } = await released({ main: [npmId] }, bindingsLayout);
		const { execution, identity } = started(begun, 'main');
		const state: Bindings = {
			commands: [],
			entries: {
				main: './native/',
				types: './typed/',
				typings: './typed/extra',
				bin: { lint: './dist/main.mjs' },
				exports: {
					'.': { types: './index.d.ts', import: './index.js', default: null },
					'./worker': './dist/worker.mjs',
					'./rules/*': ['./rules/*.js'],
					'./data/*': './*.json',
					'./double/*': './*.*',
					'./literal': './*.json',
					'./digits/*': './*/*2.js',
					'./alias/*': './index.js',
					'./fallback': ['./index.js', './missing-fallback.js'],
					'./invalid-first': ['../outside.js', './index.js'],
				},
				dependencies: { micro509: 'catalog:', fflate: '0.8.3' },
				optionalDependencies: { '@octo/cli': 'workspace:*' },
				peerDependencies: { '@octo/sdk': 'workspace:^' },
			},
			added: ['native/index.node', 'nested/nested2.js', 'typed/index.d.ts', 'typed/extra.d.ts'],
		};
		const { result } = await publishing(identity, execution.id, {
			run: bindings(state, '1.1.0'),
			credentials: bindingCredentials,
		});
		if (result._tag === 'Failure') throw new Error(result.failure.message);
		expect(states(result.success)).toEqual([[
			'pkg:npm/%40octo/lint@1.1.0',
			'failed-retryable',
			[
				'The @octo/lint 1.1.0 package lacks dist/main.mjs, index.d.ts, dist/worker.mjs, rules/*.js, *.*, *.json,',
				'a published version for micro509 (catalog:), a published version for @octo/cli (workspace:*),',
				'a published version for @octo/sdk (workspace:^)',
			].join(' '),
		]]);
		expect(state.commands.map(entry => entry.command)).toEqual([
			'npm pack --json --pack-destination',
			'tar -xzOf package/package.json',
		]);
	},
	60_000,
);

const exportFallbacks: [string, unknown, string | undefined, string[]?, string?][] = [
	['checks the fallback after an invalid path', ['./dist/../index.js', './missing.js'], 'missing.js'],
	['skips encoded parent segments', ['./dist/%2E%2e/index.js', './index.js'], undefined],
	['skips encoded node_modules segments', ['./%4eode_modules/index.js', './index.js'], undefined],
	['rejects an invalid-only array', ['../outside.js'], 'a valid exports target (found "../outside.js")'],
	['allows a final null to exclude the export', ['../outside.js', null], undefined],
	['allows a nested empty array to exclude the export', ['../outside.js', [[]]], undefined],
	[
		'rejects an invalid target after an exclusion',
		[null, '../outside.js'],
		'a valid exports target (found "../outside.js")',
	],
	['uses a nested valid first target', [['./index.js'], './missing.js'], undefined],
	['checks a missing valid first target', ['./missing.js', './index.js'], 'missing.js'],
	['checks the fallback when a condition may be inactive', [{ import: './index.js' }, './missing.js'], 'missing.js'],
	[
		'skips a later branch that only an earlier match could reach',
		[{ import: './index.js' }, { import: './dist/../index.js', default: './index.js' }],
		undefined,
	],
	[
		'rejects an invalid target an active condition reaches',
		[{ import: '../bad.js' }],
		'a valid exports target (found "../bad.js")',
	],
	['skips a condition after default', [{ default: './index.js', import: '../bad.js' }], undefined],
	[
		'resolves thirty-two conditions',
		Object.fromEntries(Array.from({ length: 32 }, (_, index) => [`c${index}`, './index.js'])),
		undefined,
	],
	[
		'rejects an invalid target behind thirty-two conditions',
		{ ...Object.fromEntries(Array.from({ length: 32 }, (_, index) => [`c${index}`, './index.js'])), c32: '../bad.js' },
		'a valid exports target (found "../bad.js")',
	],
	[
		'checks a target behind thirty-two unmatched conditions',
		[
			Object.fromEntries(Array.from({ length: 32 }, (_, index) => [`c${index}`, {}])),
			{
				...Object.fromEntries(Array.from({ length: 31 }, (_, index) => [`c${index}`, './index.js'])),
				c31: './missing.js',
			},
		],
		'missing.js',
	],
	[
		'resolves a long fallback array of conditions',
		[...Array.from({ length: 24 }, (_, index) => ({ [`c${index}`]: { [`d${index}`]: './index.js' } })), './index.js'],
		undefined,
	],
	['decodes an escaped target', ['./index%2ejs', './missing.js'], undefined],
	[
		'checks the decoded file of an escaped target',
		['./main%2ejs', './index.js'],
		'main.js',
		['main%2ejs'],
	],
	['decodes an escaped space', './a%20b.js', undefined, ['a b.js']],
	['drops a target query', './index.js?x', undefined],
	['drops a target fragment', './index.js#x', undefined],
	[
		'rejects an encoded slash before its fallback',
		['./lib%2fmain.js', './index.js'],
		'a resolvable exports target (found "./lib%2fmain.js")',
		['lib/main.js'],
	],
	[
		'rejects an encoded backslash',
		'./lib%5cmain.js',
		'a resolvable exports target (found "./lib%5cmain.js")',
		['lib\\main.js'],
	],
	[
		'rejects an encoded slash in a query',
		'./index.js?%2f',
		'a resolvable exports target (found "./index.js?%2f")',
	],
	[
		'skips a pattern match inside node_modules',
		{ './*': './lib/*' },
		'lib/*',
		['lib/node_modules/x.js'],
		'pkg/node_modules/x.js',
	],
	['skips a dot wildcard capture', { './*': './lib/%2e*.js' }, 'lib/.*.js', ['lib/...js'], 'pkg/.'],
	[
		'rejects a target that leaves the package after URL parsing',
		'./\t../outside/index.js',
		'a valid exports target (found "./\\t../outside/index.js")',
	],
	['skips a target that leaves the package after URL parsing', ['./\t../outside/index.js', './index.js'], undefined],
	['rejects a malformed escape', './100%.js', 'a resolvable exports target (found "./100%.js")', ['100%.js']],
	['decodes an escaped pattern target', { './*': './lib/%2e*.js' }, undefined, ['lib/.x.js']],
	['completes an escape with the wildcard', { './*': './lib/%*.cjs' }, undefined, ['lib/%61.cjs'], 'pkg/2561'],
	['completes a wildcard escape with the suffix', { './*': './lib/*1.cjs' }, undefined, ['lib/a.cjs'], 'pkg/%6'],
	['decodes UTF-8 across a wildcard', { './*': './lib/%C3*.cjs' }, undefined, ['lib/é.cjs'], 'pkg/%A9'],
	['reuses the raw wildcard in each position', { './*': './lib/%4*-*.cjs' }, undefined, ['lib/J-A.cjs'], 'pkg/A'],
	['completes an escape around a wildcard', { './*': './lib/%*1-*.cjs' }, undefined, ['lib/a-6.cjs'], 'pkg/6'],
	['uses the same escape in the path and query', { './*': './x*/%4*.cjs?q=%*' }, undefined, ['x2f/Bf.cjs'], 'pkg/2%66'],
	['requires the same raw wildcard twice', { './*': './lib/%*-*.cjs' }, 'lib/%*-*.cjs', ['lib/a-a.cjs'], 'pkg/61'],
	[
		'rejects a separator completed by a wildcard',
		{ './*': './lib/a%2*.cjs' },
		'lib/a%2*.cjs',
		['lib/a/b.cjs'],
		'pkg/fb',
	],
	[
		'rejects a numeric condition key',
		{ 0: './index.js', default: './index.js' },
		'a valid exports map (found numeric key "0")',
	],
	[
		'rejects a numeric key before an array fallback',
		[{ 1.5: './index.js' }, './index.js'],
		'a valid exports map (found numeric key "1.5")',
	],
	['allows a negative condition key', { '-1': './index.js', default: './index.js' }, undefined],
	[
		'rejects a numeric key a condition reaches',
		{ import: { 1: './index.js', default: './index.js' }, default: './index.js' },
		'a valid exports map (found numeric key "1")',
	],
	[
		'rejects mixed subpath and condition keys',
		{ '.': './index.js', import: './index.js' },
		'a valid exports map (found subpath key "." beside condition key "import")',
	],
];

for (const [scenario, exports, missing, added] of exportFallbacks) {
	test(`npm exports ${scenario}`, async () => {
		world.npm.publish(npm, '1.0.0');
		const { begun } = await released({ main: [npmId] }, bindingsLayout);
		const { execution, identity } = started(begun, 'main');
		const state: Bindings = { commands: [], entries: { exports }, added };
		const { result } = await publishing(identity, execution.id, {
			run: bindings(state, '1.1.0'),
			credentials: bindingCredentials,
		});
		if (result._tag === 'Failure') throw new Error(result.failure.message);
		expect(states(result.success)).toEqual(
			missing
				? [['pkg:npm/%40octo/lint@1.1.0', 'failed-retryable', `The @octo/lint 1.1.0 package lacks ${missing}`]]
				: [['pkg:npm/%40octo/lint@1.1.0', 'published']],
		);
		expect(state.commands.some(entry => entry.command.startsWith('npm publish'))).toBe(missing === undefined);
	}, 60_000);
}

const nodeConditions = new Set(['import', 'require', 'node', 'default']);
function nodeConditioned(value: unknown): boolean {
	if (Array.isArray(value)) return value.every(nodeConditioned);
	if (value === null || typeof value !== 'object') return true;
	return Object.entries(value).every(([key, branch]) => {
		const index = Number(key);
		const numeric = String(index) === key && index >= 0 && index < 0xffffffff;
		return (key.startsWith('.') || nodeConditions.has(key) || numeric) && nodeConditioned(branch);
	});
}
const nodeOutcomes: Partial<Record<string, NodeOutcome>> = {
	'allows a final null to exclude the export': {
		require: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
		import: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
	},
	'allows a nested empty array to exclude the export': {
		require: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
		import: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
	},
	'checks the fallback after an invalid path': { require: 'MODULE_NOT_FOUND', import: 'ERR_MODULE_NOT_FOUND' },
	'rejects an invalid-only array': { require: 'ERR_INVALID_PACKAGE_TARGET', import: 'ERR_INVALID_PACKAGE_TARGET' },
	'rejects an invalid target after an exclusion': {
		require: 'ERR_INVALID_PACKAGE_TARGET',
		import: 'ERR_INVALID_PACKAGE_TARGET',
	},
	'checks a missing valid first target': { require: 'MODULE_NOT_FOUND', import: 'ERR_MODULE_NOT_FOUND' },
	'checks the fallback when a condition may be inactive': { require: 'MODULE_NOT_FOUND', import: 'loaded' },
	'rejects an invalid target an active condition reaches': {
		require: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
		import: 'ERR_INVALID_PACKAGE_TARGET',
	},
	'checks the decoded file of an escaped target': { require: 'MODULE_NOT_FOUND', import: 'ERR_MODULE_NOT_FOUND' },
	'rejects an encoded slash before its fallback': {
		require: 'ERR_INVALID_MODULE_SPECIFIER',
		import: 'ERR_INVALID_MODULE_SPECIFIER',
	},
	'rejects an encoded backslash': { require: 'ERR_INVALID_MODULE_SPECIFIER', import: 'ERR_INVALID_MODULE_SPECIFIER' },
	'rejects an encoded slash in a query': { require: 'ERR_INVALID_MODULE_SPECIFIER', import: 'loaded' },
	'skips a pattern match inside node_modules': {
		require: 'ERR_INVALID_MODULE_SPECIFIER',
		import: 'ERR_INVALID_MODULE_SPECIFIER',
	},
	'skips a dot wildcard capture': { require: 'ERR_INVALID_MODULE_SPECIFIER', import: 'ERR_INVALID_MODULE_SPECIFIER' },
	'rejects a target that leaves the package after URL parsing': {
		require: 'ERR_INVALID_PACKAGE_TARGET',
		import: 'ERR_INVALID_PACKAGE_TARGET',
	},
	'rejects a malformed escape': { require: 'URIError', import: 'URIError' },
	'requires the same raw wildcard twice': { require: 'MODULE_NOT_FOUND', import: 'ERR_MODULE_NOT_FOUND' },
	'rejects a separator completed by a wildcard': {
		require: 'ERR_INVALID_MODULE_SPECIFIER',
		import: 'ERR_INVALID_MODULE_SPECIFIER',
	},
	'rejects a numeric condition key': { require: 'ERR_INVALID_PACKAGE_CONFIG', import: 'ERR_INVALID_PACKAGE_CONFIG' },
	'rejects a numeric key before an array fallback': {
		require: 'ERR_INVALID_PACKAGE_CONFIG',
		import: 'ERR_INVALID_PACKAGE_CONFIG',
	},
	'rejects a numeric key a condition reaches': { require: 'loaded', import: 'ERR_INVALID_PACKAGE_CONFIG' },
	'rejects mixed subpath and condition keys': {
		require: 'ERR_INVALID_PACKAGE_CONFIG',
		import: 'ERR_INVALID_PACKAGE_CONFIG',
	},
};
interface NodeOutcome {
	require: string;
	import: string;
}
const loads: NodeOutcome = { require: 'loaded', import: 'loaded' };
const nodeLoader = `
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
const { root, cases } = JSON.parse(await new Response(process.stdin).text());
const verdicts = [];
for (const [index, { exports, files, specifier }] of cases.entries()) {
	const home = join(root, String(index));
	const pkg = join(home, 'node_modules', 'pkg');
	mkdirSync(pkg, { recursive: true });
	writeFileSync(join(pkg, 'package.json'), JSON.stringify({ name: 'pkg', exports }));
	for (const file of files) {
		mkdirSync(dirname(join(pkg, file)), { recursive: true });
		writeFileSync(join(pkg, file), 'module.exports = 1;');
	}
	writeFileSync(join(home, 'entry.mjs'), 'export * from ' + JSON.stringify(specifier) + ';');
	const outcome = error => error.code ?? error.name;
	let required = 'loaded', imported = 'loaded';
	try { createRequire(join(home, 'entry.cjs'))(specifier); } catch (error) { required = outcome(error); }
	try { await import(pathToFileURL(join(home, 'entry.mjs')).href); } catch (error) { imported = outcome(error); }
	verdicts.push({ require: required, import: imported });
}
process.stdout.write(JSON.stringify(verdicts));
`;

test('node loads or excludes exactly the npm exports the publisher accepts', () => {
	const cases = exportFallbacks.filter(([, exports]) => nodeConditioned(exports));
	const root = mkdtempSync(join(tmpdir(), 'beepboop-node-exports-'));
	try {
		const loaded = Bun.spawnSync(['node', '--input-type=module', '--eval', nodeLoader], {
			env: { PATH: process.env.PATH, HOME: process.env.HOME, NO_COLOR: '1' },
			stdin: Buffer.from(JSON.stringify({
				root,
				cases: cases.map(([, exports, , added, request]) => ({
					exports,
					files: ['index.js', ...added ?? []],
					specifier: request ?? (exports !== null && typeof exports === 'object' && './*' in exports ? 'pkg/x' : 'pkg'),
				})),
			})),
			stdout: 'pipe',
			stderr: 'pipe',
			timeout: 30_000,
		});
		expect({ success: loaded.success, stderr: loaded.stderr.toString() }).toEqual({
			success: true,
			stderr: '',
		});
		const outcomes = decodeSync(
			mutableArray(mutableStruct({ require: Schema.String, import: Schema.String })),
			JSON.parse(loaded.stdout.toString()),
		);
		expect(outcomes.length).toBe(cases.length);
		expect(cases.flatMap(([scenario, , missing]) => missing !== undefined && !nodeOutcomes[scenario] ? [scenario] : []))
			.toEqual([]);
		expect(Object.fromEntries(cases.map(([scenario], index) => [scenario, outcomes[index]]))).toEqual(
			Object.fromEntries(cases.map(([scenario]) => [scenario, nodeOutcomes[scenario] ?? loads])),
		);
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

function workspacePacker(files: readonly string[], main: string) {
	const commands: string[] = [];
	let tarball = '';
	const run: Runner<unknown>['run'] = (argv, options) =>
		Effect.sync((): Command => {
			if (argv[0] === 'bun' || argv[0] === 'pnpm') {
				commands.push(`${argv.slice(0, -1).join(' ')} in ${options.cwd}`);
				tarball = join(argv.at(-1) ?? '', 'octo-lint-1.1.0.tgz');
				writeFileSync(tarball, `${argv[0]} tarball\n`);
				return { code: 0, stdout: '$ tsc\n', output: '$ tsc\n' };
			}
			commands.push(`${argv.slice(0, 3).join(' ')} in ${options.cwd}`);
			if (argv[1] === '-tzf') {
				const listing = files.map(file => `package/${file}\n`).join('');
				return { code: 0, stdout: listing, output: listing };
			}
			if (argv[0] === 'tar') {
				const manifest = JSON.stringify({ name: npm, version: '1.1.0', ...npmMetadata, main });
				return { code: 0, stdout: manifest, output: manifest };
			}
			const digest = `sha512-${createHash('sha512').update(readFileSync(tarball)).digest('base64')}`;
			world.npm.publish(npm, '1.1.0', undefined, digest);
			return { code: 0, stdout: `+ ${npm}@1.1.0`, output: '' };
		});
	return { run, commands, tarball: () => tarball };
}

test.each([
	['bun.lock', 'bun pm pack --destination'],
	['pnpm-lock.yaml', 'pnpm pack --pack-destination'],
])('a repository with %s packs its npm package with %s and publishes that tarball', async (lockfile, packer) => {
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [npmId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	const packing = workspacePacker(['package.json', 'README.md', 'LICENSE', 'index.js'], 'index.js');
	const { result } = await publishing(identity, execution.id, {
		run: packing.run,
		credentials: bindingCredentials,
		exists: path => path === lockfile,
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([['pkg:npm/%40octo/lint@1.1.0', 'published']]);
	const tarball = packing.tarball();
	expect(packing.commands).toEqual([
		`${packer} in bindings/js`,
		`tar -tzf ${tarball} in .`,
		`tar -xzOf ${tarball} in .`,
		`npm publish ${tarball} in bindings/js`,
	]);
}, 60_000);

test('bun pm pack in a real workspace publishes concrete catalog and workspace versions', async () => {
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [npmId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	const workspace = join(target, 'workspace');
	const files: Record<string, string> = {
		'package.json': JSON.stringify({
			name: 'ws',
			private: true,
			workspaces: { packages: ['bindings/*'], catalog: { 'left-pad': '1.3.0' } },
		}),
		'bindings/core/package.json': JSON.stringify({ name: '@octo/core', version: '2.3.4' }),
		'bindings/js/package.json': JSON.stringify({
			name: npm,
			version: '1.1.0',
			...npmMetadata,
			main: 'index.js',
			dependencies: { 'left-pad': 'catalog:', '@octo/core': 'workspace:*' },
		}),
		'bindings/js/index.js': 'module.exports = 1;\n',
		'bindings/js/README.md': '# lint\n',
		'bindings/js/LICENSE': licenseText,
		'bun.lock': '{}\n',
	};
	for (const [path, text] of Object.entries(files)) {
		mkdirSync(join(workspace, path, '..'), { recursive: true });
		writeFileSync(join(workspace, path), text);
	}
	let packed = '';
	const { result } = await publishing(identity, execution.id, {
		run: (argv, options) => {
			if (argv[0] !== 'npm') return command(argv, { ...options, cwd: join(workspace, options.cwd) });
			const published = argv[2] ?? '';
			packed = Bun.spawnSync(['tar', '-xzOf', published, 'package/package.json']).stdout.toString();
			world.npm.publish(
				npm,
				'1.1.0',
				undefined,
				`sha512-${createHash('sha512').update(readFileSync(published)).digest('base64')}`,
			);
			return Effect.succeed({ code: 0, stdout: `+ ${npm}@1.1.0`, output: '' });
		},
		exists: path => existsSync(join(workspace, path)),
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([['pkg:npm/%40octo/lint@1.1.0', 'published']]);
	expect(JSON.parse(packed).dependencies).toEqual({ 'left-pad': '1.3.0', '@octo/core': '2.3.4' });
}, 60_000);

test('a directory entry or an extension file inside the directory never stands in for its index file', async () => {
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [npmId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	const packing = workspacePacker(
		['package.json', 'README.md', 'LICENSE', 'lib/', 'lib/.js', 'lib/helper.js'],
		'./lib/',
	);
	const { result } = await publishing(identity, execution.id, {
		run: packing.run,
		exists: path => path === 'bun.lock',
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:npm/%40octo/lint@1.1.0', 'failed-retryable', 'The @octo/lint 1.1.0 package lacks lib/'],
	]);
}, 60_000);

test.each([0, 2])('a workspace packer that writes %d tarballs fails the package before its claim', async count => {
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [npmId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	const { result } = await publishing(identity, execution.id, {
		run: argv =>
			Effect.sync((): Command => {
				for (let index = 0; index < count; index++) {
					writeFileSync(join(argv.at(-1) ?? '', `octo-lint-${index}.tgz`), 'tarball\n');
				}
				return { code: 0, stdout: '', output: '' };
			}),
		exists: path => path === 'bun.lock',
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([[
		'pkg:npm/%40octo/lint@1.1.0',
		'failed-retryable',
		`bun pm pack --destination wrote ${count} tarballs for @octo/lint`,
	]]);
}, 60_000);

test('npm and PyPI packages built without a license file fail before their claims', async () => {
	servePypi();
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [npmId, pypiId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	const state: Bindings = { commands: [], stripped: ['LICENSE'] };
	const { result } = await publishing(identity, execution.id, {
		run: bindings(state, '1.1.0'),
		credentials: bindingCredentials,
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:npm/%40octo/lint@1.1.0', 'failed-retryable', 'The @octo/lint 1.1.0 package lacks a license file'],
		['pkg:pypi/lint-py@1.1.0', 'failed-retryable', 'The lint-py 1.1.0 package lacks a license file'],
	]);
}, 60_000);

test(
	'a successful upload is final even when the registry never lists it',
	async () => {
		const { repository, begun } = await released({ main: [core] });
		const { execution, identity } = started(begun, 'main');
		const state: Cargo = { commands: [], outcomes: { 'lint-core': ['unlisted'] } };
		const start = Date.now();
		const { result, logs } = await publishing(identity, execution.id, state);
		if (result._tag === 'Failure') throw new Error(result.failure.message);
		expect(states(result.success)).toEqual([['pkg:cargo/lint-core@1.1.0', 'published']]);
		expect(Date.now() - start).toBe(0);
		expect(logs).toContain('lint-core 1.1.0: published');
		expect(Effect.runSync(Effect.result(requireAll(result.success)))._tag).toBe('Success');
		expect((await executionOf(repository, execution.id)).publications.map(p => [p.id, p.outcome, p.digest])).toEqual([
			[core, 'succeeded', checksum('lint-core', '1.1.0')],
		]);

		const run = repository.runs.find(entry => entry.id === identity.runId);
		if (!run) throw new Error('Missing run');
		run.status = 'completed';
		run.conclusion = 'success';
		await world.workflowRun(repository, run, 'success', 'workflow_dispatch');
		await world.wait(2_000);
		expect((await executionOf(repository, execution.id)).state).toBe('succeeded');
		registry.set('lint-core@1.1.0', checksum('lint-core', '1.1.0'));
		await world.wait(61_000);
		const verified = await executionOf(repository, execution.id);
		expect([verified.state, verified.publications.map(p => p.outcome)]).toEqual(['succeeded', ['succeeded']]);
	},
	60_000,
);

test('successful uploads unblock dependents without registry listing checks', async () => {
	const { repository, begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	registryLag = 2;
	const state: Cargo = { commands: [], outcomes: {} };
	const { result, logs } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'published'],
		['pkg:cargo/lint@1.1.0', 'published'],
	]);
	expect(state.commands.map(entry => entry.command).filter(command => command.startsWith('publish'))).toEqual([
		'publish lint-core',
		'publish lint',
	]);
	expect(logs).toContain('lint-core 1.1.0: published');
	expect(logs.some(line => line.startsWith(`lint 1.1.0 waits for ${core}`))).toBe(false);
	expect((await ledgerOf(repository, execution.id)).records.map(record => record.attempts.map(a => a.event))).toEqual([
		['claimed', 'published'],
		['claimed', 'published'],
	]);
}, 60_000);

test('an accepted upload stays successful beyond the former registry deadline', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	await publishing(identity, execution.id, { commands: [], outcomes: { 'lint-core': ['unlisted'] } });
	const run = repository.runs.find(entry => entry.id === identity.runId);
	if (!run) throw new Error('Missing run');
	run.status = 'completed';
	run.conclusion = 'success';
	await world.workflowRun(repository, run, 'success', 'workflow_dispatch');
	await world.wait(2_000);
	expect((await executionOf(repository, execution.id)).state).toBe('succeeded');
	await world.wait(16 * 60_000);
	const failed = await executionOf(repository, execution.id);
	expect([failed.state, failed.publications.map(p => p.outcome), run.attempt]).toEqual(['succeeded', ['succeeded'], 1]);
	expect((await ledgerOf(repository, execution.id)).records[0]?.status).toMatchObject({
		state: 'published',
	});
}, 60_000);

test('a successful report from an earlier publish action settles immediately', async () => {
	const { begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const purl = 'pkg:cargo/lint-core@1.1.0';
	const replies = await withIdentity(world, identity, async () => {
		const claim = { executionId: execution.id, purl, digest: checksum('lint-core', '1.1.0') };
		await Effect.runPromise(workflowCall(world, '/api/workflow/publish/claim', claim));
		const report = { executionId: execution.id, purl, outcome: 'published' };
		const waiting = await Effect.runPromise(workflowCall(world, '/api/workflow/publish/report', report));
		registry.set('lint-core@1.1.0', checksum('lint-core', '1.1.0'));
		return [waiting, await Effect.runPromise(workflowCall(world, '/api/workflow/publish/report', report))];
	});
	expect(replies).toMatchObject([
		{ kind: 'settled', entry: { purl, state: 'published' } },
		{ kind: 'settled', entry: { purl, state: 'published' } },
	]);
}, 60_000);

test('an accepted upload stays settled on a later run without another upload', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: { 'lint-core': ['unlisted'] } };
	await publishing(identity, execution.id, state);
	world.advance(15 * 60_000);
	const run = repository.runs.find(entry => entry.id === identity.runId);
	if (!run) throw new Error('Missing run');
	run.attempt = 2;
	const retried = { ...identity, attempt: 2 };
	await begin(world, retried, execution.id, 'main', 'release');
	const second = await publishing(retried, execution.id, state);
	if (second.result._tag === 'Failure') throw new Error(second.result.failure.message);
	expect(states(second.result.success)).toEqual([
		['pkg:cargo/lint-core@1.1.0', 'published'],
	]);
	expect(state.commands.map(entry => entry.command).filter(command => command.startsWith('publish'))).toEqual([
		'publish lint-core',
	]);
}, 60_000);

test('a Retry-After beyond this run ends it with the publication rate limited for the next dispatch', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const state: Cargo = { commands: [], outcomes: { 'lint-core': ['tomorrow'] } };
	const { result } = await publishing(identity, execution.id, state);
	expect(result._tag === 'Failure' && result.failure.message).toBe(
		'crates.io rate limits lint-core 1.1.0 until 2026-11-10T10:00:00.000Z; the next attempt is due after this run',
	);
	expect((await executionOf(repository, execution.id)).publications.map(p => [p.id, p.outcome])).toEqual([
		[core, 'rate-limited'],
	]);
	const run = repository.runs.find(entry => entry.id === identity.runId);
	if (!run) throw new Error('Missing run');
	run.status = 'completed';
	run.conclusion = 'failure';
	await world.workflowRun(repository, run, 'failure', 'workflow_dispatch');
	await world.wait(2_000);
	const waiting = await executionOf(repository, execution.id);
	expect([waiting.state, waiting.notBefore, waiting.reason]).toEqual([
		'ready',
		Date.parse('2026-11-10T10:00:00.000Z'),
		'Registry rate limit until 2026-11-10T10:00:00.000Z',
	]);
}, 60_000);

test('a publish after a long slot wait uploads and ends inside the job timeout', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	await world.budgets.instance('crates-io').storage.put('arrival:update', Date.now() + 29 * 60_000);
	const state: Cargo = { commands: [], outcomes: {} };
	const start = Date.now();
	registryLag = 4;
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([['pkg:cargo/lint-core@1.1.0', 'published']]);
	expect(Date.now() - start).toBeLessThan(publishMinutes(1) * 60_000);
	expect((await ledgerOf(repository, execution.id)).records[0]?.status.state).toBe('published');
}, 60_000);

test('waits across packages share one budget, so a run ends before the publish job timeout', async () => {
	const { begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	const budget = world.budgets.instance('crates-io').storage;
	await budget.put('arrival:update', Date.now() + 20 * 60_000);
	const state: Cargo = {
		commands: [],
		outcomes: { 'lint-core': ['ok'], lint: ['429'] },
	};
	const start = Date.now();
	const { result } = await publishing(identity, execution.id, state);
	expect(result._tag).toBe('Failure');
	expect(Date.now() - start).toBeLessThan(publishMinutes(2) * 60_000);
	expect(Date.now() - start).toBeLessThanOrEqual(publishWaitMinutes * 60_000 + 60_000);
}, 60_000);

test('a crates.io slot hours away ends the run before publishing', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	await world.budgets.instance('crates-io').storage.put('arrival:update', Date.now() + 3 * 3_600_000);
	const state: Cargo = { commands: [], outcomes: {} };
	const { result } = await publishing(identity, execution.id, state);
	expect(result._tag === 'Failure' && result.failure.message).toBe(
		'crates.io allows lint-core 1.1.0 at 2026-11-04T11:32:00.000Z; the next attempt is due after this run',
	);
	expect(state.commands.map(entry => entry.command)).toEqual([
		'metadata lint-core',
		'package --list lint-core',
		'package lint-core',
	]);
	expect((await ledgerOf(repository, execution.id)).records[0]?.status).toEqual({ state: 'planned' });
	const run = repository.runs.find(entry => entry.id === identity.runId);
	if (!run) throw new Error('Missing run');
	run.status = 'completed';
	run.conclusion = 'failure';
	await world.workflowRun(repository, run, 'failure', 'workflow_dispatch');
	await world.wait(2_000);
	const waiting = await executionOf(repository, execution.id);
	expect([waiting.state, waiting.notBefore]).toEqual(['ready', Date.parse('2026-11-04T11:32:00.000Z')]);
}, 60_000);

test('a run resumes a crate it already claimed, and reports need a claim', async () => {
	const { begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const [unclaimed, claimed] = await withIdentity(world, identity, async () => {
		const purl = 'pkg:cargo/lint-core@1.1.0';
		const report = { executionId: execution.id, purl, outcome: 'published' };
		const first = await Effect.runPromise(Effect.result(workflowCall(world, '/api/workflow/publish/report', report)));
		const claim = { executionId: execution.id, purl, digest: checksum('lint-core', '1.1.0') };
		return [first, await Effect.runPromise(workflowCall(world, '/api/workflow/publish/claim', claim))] as const;
	});
	expect(unclaimed._tag === 'Failure' && unclaimed.failure.message).toContain('This run does not hold lint-core 1.1.0');
	expect(claimed).toMatchObject({ kind: 'publish', package: { purl: 'pkg:cargo/lint-core@1.1.0' } });

	const state: Cargo = { commands: [], outcomes: {} };
	const { result } = await publishing(identity, execution.id, state);
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([['pkg:cargo/lint-core@1.1.0', 'published']]);
	expect(state.commands.map(entry => entry.command)).toEqual([
		'metadata lint-core',
		'package --list lint-core',
		'package lint-core',
		'publish lint-core',
	]);
}, 60_000);

test('uv rate limits honour the Retry-After header', async () => {
	servePypi();
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [pypiId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	const limited: Bindings = { commands: [], limited: 1 };
	const first = await publishing(identity, execution.id, { run: bindings(limited, '1.1.0') });
	if (first.result._tag === 'Failure') throw new Error(first.result.failure.message);
	expect(states(first.result.success)).toEqual([['pkg:pypi/lint-py@1.1.0', 'published']]);
	expect(first.logs).toContain('PyPI rate limits lint-py 1.1.0 until 2026-11-04T09:01:45.000Z; waiting 45s');
	expect(limited.commands.filter(entry => entry.command.startsWith('uv publish')).map(entry => entry.env)).toEqual([
		{},
		{},
	]);
}, 60_000);

test('a uv build that writes no distribution fails the package', async () => {
	servePypi();
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [pypiId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	const { result } = await publishing(identity, execution.id, {
		run: bindings({ commands: [], empty: true }, '1.1.0'),
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([
		['pkg:pypi/lint-py@1.1.0', 'failed-retryable', 'uv build produced no distribution for lint-py'],
	]);
}, 60_000);

test('the publish runtime spawns the native tools and fails when a required publication does not publish', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const bin = join(target, 'bin');
	mkdirSync(bin);
	fakeCargo(bin, '', ' ');
	const result = await silenced(() =>
		withIdentity(world, identity, () => Effect.runPromise(Effect.result(main)), {
			PATH: `${bin}:${process.env.PATH}`,
			TARGET: target,
			RUNNER_TEMP: target,
			EXECUTION_ID: execution.id,
			SERVICE_ORIGIN: world.env.APPLICATION_ORIGIN,
		})
	);
	expect(result._tag === 'Failure' && result.failure.message).toBe(
		'1 required publication did not publish: pkg:cargo/lint-core@1.1.0',
	);
	const [record] = (await ledgerOf(repository, execution.id)).records;
	expect([record?.digest, record?.status]).toEqual([
		checksum('lint-core', '1.1.0'),
		{ state: 'failed-retryable', holder: `${identity.runId}:1`, error: 'error: crates.io rejected lint-core' },
	]);
}, 60_000);

test('the publish runtime installs the pinned toolchain and reads cargo metadata from stdout alone', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const bin = join(target, 'bin'), checkout = join(target, 'checkout'), calls = join(target, 'calls');
	mkdirSync(bin);
	mkdirSync(checkout);
	writeFileSync(join(checkout, 'rust-toolchain.toml'), '[toolchain]\nchannel = "1.99.1"\n');
	writeFileSync(
		join(bin, 'rustup'),
		`#!/usr/bin/env bash
echo "rustup $*" >> "$CALLS"
echo "info: syncing channel updates for '1.99.1-x86_64-unknown-linux-gnu'"
echo "info: downloading 8 components" >&2
`,
	);
	chmodSync(join(bin, 'rustup'), 0o755);
	fakeCargo(
		bin,
		'echo "cargo $1 $2" >> "$CALLS"\n',
		`
    echo "info: syncing channel updates for '1.99.1-x86_64-unknown-linux-gnu'" >&2
    echo "warn: the missing active toolchain '1.99.1' has been auto-installed" >&2
    `,
	);
	const cwd = process.cwd();
	process.chdir(checkout);
	const result = await silenced(() =>
		withIdentity(world, identity, () => Effect.runPromise(Effect.result(main)), {
			PATH: `${bin}:${process.env.PATH}`,
			TARGET: target,
			CALLS: calls,
			RUNNER_TEMP: target,
			EXECUTION_ID: execution.id,
			SERVICE_ORIGIN: world.env.APPLICATION_ORIGIN,
		})
	).finally(() => process.chdir(cwd));
	expect(result._tag === 'Failure' && result.failure.message).toBe(
		'1 required publication did not publish: pkg:cargo/lint-core@1.1.0',
	);
	expect(readFileSync(calls, 'utf8')).toBe(
		'rustup toolchain install\ncargo metadata --format-version\ncargo package --list\ncargo package --manifest-path\ncargo publish --manifest-path\n',
	);
	const [record] = (await ledgerOf(repository, execution.id)).records;
	expect([record?.digest, record?.status]).toEqual([
		checksum('lint-core', '1.1.0'),
		{ state: 'failed-retryable', holder: `${identity.runId}:1`, error: 'error: crates.io rejected lint-core' },
	]);
}, 60_000);

for (const state of ['uploaded', 'published'] as const) {
	test(`stored ${state} receipts repair the execution without another registry request`, async () => {
		const { repository, begun } = await released({ main: [core] });
		const { execution, identity } = started(begun, 'main');
		await publishing(identity, execution.id, { commands: [], outcomes: { 'lint-core': ['unlisted'] } });
		const ledger = await ledgerOf(repository, execution.id);
		const record = ledger.records[0];
		if (!record) throw new Error('Missing publication');
		record.status = state === 'published' ? { state: 'published', url: '' } : {
			state: 'uploaded',
			holder: `${identity.runId}:1`,
			since: Date.now() - 20 * 60_000,
			checkedAt: Date.now() - 20 * 60_000,
		};
		const storage = world.coordinators.instance(String(repository.id)).storage;
		await storage.put(`ledger:${execution.id}`, ledger);
		const current = await world.coordinator(repository).execution(execution.id);
		if (!current) throw new Error('Missing execution');
		current.publications = current.publications.map(publication => ({ ...publication, outcome: 'pending' }));
		await storage.put(`execution:${execution.id}`, current);
		const calls = world.network.mark();
		await world.wait(61_000);
		expect((await ledgerOf(repository, execution.id)).records[0]?.status.state).toBe('published');
		expect((await executionOf(repository, execution.id)).publications.map(publication => publication.outcome)).toEqual([
			'succeeded',
		]);
		expect(world.network.since(calls).filter(call => call.host === 'crates.io')).toEqual([]);
	}, 60_000);
}

function budgetCalls(from: number) {
	return world.budgets.calls.slice(from).map(call => [call.object, call.method]);
}

async function arrivals() {
	const budget = world.budgets.instance('crates-io').storage;
	return [await budget.get('arrival:new'), await budget.get('arrival:update')];
}

test('each crate claims a crates.io slot, and a 429 defers both crates.io budgets past its Retry-After', async () => {
	const { repository, begun } = await released({ main: [core, cli] });
	const { execution, identity } = started(begun, 'main');
	world.advance(Date.parse('2026-11-09T09:58:00.000Z') - Date.now());
	const until = Date.parse('2026-11-09T10:00:00.000Z');
	const from = world.budgets.calls.length;
	const { result } = await publishing(identity, execution.id, {
		commands: [],
		outcomes: { 'lint-core': ['429', 'ok'] },
	});
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(budgetCalls(from)).toEqual([
		['PublishBudget:crates-io', 'reserve'],
		['PublishBudget:crates-io', 'defer'],
		['PublishBudget:crates-io', 'reserve'],
		['PublishBudget:crates-io', 'reserve'],
	]);
	expect(await arrivals()).toEqual([until + 4 * 600_000, until + 30 * 60_000]);
	const ledger = await ledgerOf(repository, execution.id);
	expect(ledger.records.map(record => [record.publishKind, record.notBefore])).toEqual([
		['update', until],
		['update', until],
	]);
}, 60_000);

test('a PyPI rate limit never touches the crates.io budget', async () => {
	servePypi();
	world.npm.publish(npm, '1.0.0');
	const { begun } = await released({ main: [pypiId] }, bindingsLayout);
	const { execution, identity } = started(begun, 'main');
	const from = world.budgets.calls.length;
	const { result } = await publishing(identity, execution.id, { run: bindings({ commands: [], limited: 1 }, '1.1.0') });
	if (result._tag === 'Failure') throw new Error(result.failure.message);
	expect(states(result.success)).toEqual([['pkg:pypi/lint-py@1.1.0', 'published']]);
	expect(budgetCalls(from)).toEqual([]);
}, 60_000);

test('a paced crate operation in a release set reserves its crates.io slot once', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution } = started(begun, 'main');
	const storage = world.coordinators.instance(String(repository.id)).storage;
	const coordinator = world.coordinator(repository);
	const preparation = executionIdOf('preparation');
	await storage.put('release-set:preparation', { target: 'main', ids: [execution.id], workflowId: 'workflow' });
	const stored = await executionOf(repository, execution.id);
	await storage.put(`execution:${execution.id}`, { ...stored, package: { id: core, manager: 'npm' } });
	expect((await coordinator.releaseOperations(preparation, 'workflow')).map(operation => operation.paced)).toEqual([
		false,
	]);
	await expect(coordinator.reservePublishSlot(preparation, 'workflow', execution.id)).rejects.toThrow(
		'Operation is not a paced publication in this release',
	);
	await storage.put(`execution:${execution.id}`, { ...stored, package: { id: core, manager: 'cargo' } });
	expect((await coordinator.releaseOperations(preparation, 'workflow')).map(operation => operation.paced)).toEqual([
		true,
	]);
	const now = Date.now();
	await world.budgets.instance('crates-io').storage.put('arrival:update', now + 40 * 60_000);
	const from = world.budgets.calls.length;
	expect(await coordinator.reservePublishSlot(preparation, 'workflow', execution.id)).toBe(11 * 60_000);
	world.advance(60_000);
	expect(await coordinator.reservePublishSlot(preparation, 'workflow', execution.id)).toBe(10 * 60_000);
	expect(budgetCalls(from)).toEqual([['PublishBudget:crates-io', 'reserve'], ['PublishBudget:crates-io', 'reserve']]);
	expect(await arrivals()).toEqual([undefined, now + 41 * 60_000]);
	const reserved = await executionOf(repository, execution.id);
	expect([reserved.publishKind, reserved.notBefore]).toEqual(['update', now + 11 * 60_000]);
}, 60_000);

test('a Retry-After deferral from another repository holds a crate that already reserved its slot', async () => {
	const { begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const claim = {
		executionId: execution.id,
		purl: 'pkg:cargo/lint-core@1.1.0',
		digest: checksum('lint-core', '1.1.0'),
	};
	const now = Date.now(), until = now + 3 * 3_600_000;
	await world.budgets.instance('crates-io').storage.put('arrival:update', now + 40 * 60_000);
	const [reserved, deferred] = await withIdentity(world, identity, async () => {
		const first = await Effect.runPromise(workflowCall(world, '/api/workflow/publish/claim', claim));
		await world.budgets.getByName('crates-io').defer(until);
		world.advance(11 * 60_000);
		return [first, await Effect.runPromise(workflowCall(world, '/api/workflow/publish/claim', claim))] as const;
	});
	expect(reserved).toMatchObject({ kind: 'wait', until: now + 11 * 60_000 });
	expect(deferred).toMatchObject({ kind: 'wait', until });
}, 60_000);

test('a crate whose reservation was not stored locally takes back its remote slot', async () => {
	const { repository, begun } = await released({ main: [core] });
	const { execution, identity } = started(begun, 'main');
	const claim = {
		executionId: execution.id,
		purl: 'pkg:cargo/lint-core@1.1.0',
		digest: checksum('lint-core', '1.1.0'),
	};
	const now = Date.now();
	await world.budgets.instance('crates-io').storage.put('arrival:update', now + 40 * 60_000);
	await withIdentity(world, identity, async () => {
		const first = await Effect.runPromise(workflowCall(world, '/api/workflow/publish/claim', claim));
		expect(first).toMatchObject({ kind: 'wait', until: now + 11 * 60_000 });
		const ledger = await ledgerOf(repository, execution.id);
		const [record, ...rest] = ledger.records;
		if (!record) throw new Error('Missing record');
		const { publishKind: _publishKind, notBefore: _notBefore, ...unreserved } = record;
		await world.coordinators.instance(String(repository.id)).storage.put(`ledger:${execution.id}`, {
			...ledger,
			records: [unreserved, ...rest],
		});
		const again = await Effect.runPromise(workflowCall(world, '/api/workflow/publish/claim', claim));
		expect(again).toMatchObject({ kind: 'wait', until: now + 11 * 60_000 });
	});
	expect(await arrivals()).toEqual([undefined, now + 41 * 60_000]);
}, 60_000);

test('a budget reservation is kept under its id for a day and then dropped', async () => {
	const budget = world.budgets.getByName('crates-io');
	const storage = world.budgets.instance('crates-io').storage;
	const first = await budget.reserve('update', 'run:a');
	expect(await budget.reserve('update', 'run:a')).toBe(first);
	expect(await budget.reserve('new', 'run:a')).toBe(first);
	await budget.reserve('update', 'run:b');
	const now = Date.now();
	expect(await arrivals()).toEqual([now + 600_000, now + 120_000]);
	expect([...storage.snapshot().keys()].filter(key => key.startsWith('reservation:'))).toEqual([
		'reservation:new:run:a',
		'reservation:update:run:a',
		'reservation:update:run:b',
	]);
	world.advance(25 * 3_600_000);
	await budget.reserve('update', 'run:c');
	expect([...storage.snapshot().keys()].filter(key => key.startsWith('reservation:'))).toEqual([
		'reservation:update:run:c',
	]);
});

for (const [manager, deferrals] of [['cargo', 2], ['npm', 1]] as const) {
	test(
		`a ${manager} package operation whose run ends rate limited defers the crates.io budget ${deferrals} times`,
		async () => {
			const { repository, begun } = await released({ main: [core] });
			const { execution, identity } = started(begun, 'main');
			const from = world.budgets.calls.length;
			await publishing(identity, execution.id, { commands: [], outcomes: { 'lint-core': ['tomorrow'] } });
			const storage = world.coordinators.instance(String(repository.id)).storage;
			const stored = await executionOf(repository, execution.id);
			await storage.put(`execution:${execution.id}`, { ...stored, package: { id: core, manager } });
			const run = repository.runs.find(entry => entry.id === identity.runId);
			if (!run) throw new Error('Missing run');
			run.status = 'completed';
			run.conclusion = 'failure';
			await world.workflowRun(repository, run, 'failure', 'workflow_dispatch');
			await world.wait(2_000);
			expect(budgetCalls(from)).toEqual([
				['PublishBudget:crates-io', 'reserve'],
				...Array.from({ length: deferrals }, () => ['PublishBudget:crates-io', 'defer']),
			]);
			const until = Date.parse('2026-11-10T10:00:00.000Z');
			expect(await arrivals()).toEqual([until + 4 * 600_000, until + 29 * 60_000]);
			const waiting = await executionOf(repository, execution.id);
			expect([waiting.state, waiting.notBefore]).toEqual(['ready', until]);
		},
		60_000,
	);
}

test('a budget drops more than 128 expired reservations in one reserve', async () => {
	const budget = world.budgets.getByName('crates-io');
	const storage = world.budgets.instance('crates-io').storage;
	const expired = Date.now() - 2 * 86_400_000;
	for (let start = 0; start < 300; start += 100) {
		await storage.put(
			Object.fromEntries(
				Array.from({ length: 100 }, (_, index) => [`reservation:update:old:${start + index}`, expired]),
			),
		);
	}
	await budget.reserve('update', 'run:new');
	expect([...storage.snapshot().keys()].filter(key => key.startsWith('reservation:'))).toEqual([
		'reservation:update:run:new',
	]);
});

test(
	'a rate-limited crate waits for a cooldown that another repository extended past its own Retry-After',
	async () => {
		const { begun } = await released({ main: [core] });
		const { execution, identity } = started(begun, 'main');
		const purl = 'pkg:cargo/lint-core@1.1.0';
		const claim = { executionId: execution.id, purl, digest: checksum('lint-core', '1.1.0') };
		const now = Date.now(), own = now + 120_000, extended = now + 600_000;
		const outcomes = await withIdentity(world, identity, async () => {
			const first = await Effect.runPromise(workflowCall(world, '/api/workflow/publish/claim', claim));
			await Effect.runPromise(
				workflowCall(world, '/api/workflow/publish/report', {
					executionId: execution.id,
					purl,
					outcome: 'rate-limited',
					retryAfter: '120',
				}),
			);
			await world.budgets.getByName('crates-io').defer(extended);
			world.advance(120_000);
			return [first, await Effect.runPromise(workflowCall(world, '/api/workflow/publish/claim', claim))] as const;
		});
		expect(outcomes[0]).toMatchObject({ kind: 'publish' });
		expect(own).toBeLessThan(extended);
		expect(outcomes[1]).toMatchObject({ kind: 'wait', until: extended });
	},
	60_000,
);
