import { expect, test } from 'bun:test';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { actionOutputs, commitAll, gitOutput, materialize, runRuntime } from '@root/test/support/actions.ts';
import { Effect, Exit, Schema } from 'effect';
import { publishRefs } from '@/actions/refs.ts';
import type { Package } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import { registry } from '@/domain/package-publication.ts';
import type { RefPolicy } from '@/domain/refs.ts';
import { semVer } from '@/domain/version.ts';
import { fileSource, tagSource } from '@/domain/version-tags.ts';
import { planRefs, streamModuleTagPrefixes, versionTagged } from '@/release/domain/refs.ts';
import { refsRequest } from '@/release/domain/refs-request.ts';

const commit = 'a'.repeat(40), other = 'b'.repeat(40), oid = 'c'.repeat(40);
const policy: RefPolicy = { phase: 'version', prefix: 'rshellcheck-v', aliases: [], signed: false };
const goModule: Package = {
	manager: 'go',
	name: 'github.com/octo/shellcheck/go',
	manifest: 'go/go.mod',
	versionSource: tagSource('go/v'),
	publication: registry,
	dependencies: [],
};
const rootModule: Package = {
	...goModule,
	name: 'github.com/octo/shellcheck',
	manifest: 'go.mod',
	versionSource: tagSource('v'),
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

test('module tag prefixes come from the Go modules a stream names', () => {
	const packages = [goModule, rootModule, crate];
	expect(streamModuleTagPrefixes(packages, { packages: [packageId(goModule)], companionModules: [packageId(crate)] }))
		.toEqual(['go/v']);
	expect(streamModuleTagPrefixes(packages, { packages: [packageId(crate)] })).toEqual([]);
	expect(streamModuleTagPrefixes(packages, undefined)).toEqual([]);
});

test('a version ref plan tags each named Go module next to the version tag', async () => {
	const changes = await Effect.runPromise(planRefs(policy, '1.1.0', commit, [], ['go/v', 'rshellcheck-v']));
	expect(changes).toEqual([
		{ name: 'rshellcheck-v1.1.0', expected: null, commit, annotated: true, signed: false },
		{ name: 'go/v1.1.0', expected: null, commit, annotated: true, signed: false },
	]);
});

test('a version ref plan keeps a module tag that already names the release commit', async () => {
	const changes = await Effect.runPromise(
		planRefs(policy, '1.1.0', commit, [{ name: 'go/v1.1.0', oid, commit }], ['go/v']),
	);
	expect(changes[1]).toEqual({ name: 'go/v1.1.0', expected: oid, commit, annotated: true, signed: false });
});

test('a version ref plan refuses a module tag on another commit', async () => {
	const exit = await Effect.runPromiseExit(
		planRefs(policy, '1.1.0', commit, [{ name: 'go/v1.1.0', oid, commit: other }], ['go/v']),
	);
	expect(Exit.isFailure(exit)).toBe(true);
	expect(JSON.stringify(exit)).toContain(`Version tag go/v1.1.0 already targets ${other.slice(0, 12)}`);
});

test('a release is version-tagged only when every version tag names its commit', () => {
	const version = Schema.decodeSync(semVer)('1.1.0');
	const tags = [{ name: 'rshellcheck-v1.1.0', oid, commit }, { name: 'go/v1.1.0', oid, commit }];
	expect(versionTagged(policy, version, commit, tags, ['go/v'])).toBe(true);
	expect(versionTagged(policy, version, commit, tags.slice(0, 1), ['go/v'])).toBe(false);
	expect(versionTagged(policy, version, other, tags)).toBe(false);
	expect(versionTagged({ ...policy, phase: 'aliases' }, version, commit, tags)).toBe(false);
});

function moving() {
	const checkout = materialize({ 'README.md': 'one\n' });
	const origin = mkdtempSync(join(tmpdir(), 'beepboop-origin-'));
	gitOutput(origin, ['init', '--bare', '-q']);
	gitOutput(checkout.dir, ['tag', '-a', '-m', 'Release 1.0.0', 'v1.0.0', checkout.sha]);
	gitOutput(checkout.dir, ['push', '-q', origin, 'refs/tags/v1.0.0']);
	const old = gitOutput(origin, ['rev-parse', 'refs/tags/v1.0.0']);
	writeFileSync(join(checkout.dir, 'README.md'), 'two\n');
	const fixed = commitAll(checkout.dir, 'Fix');
	const plan = (expected: string) => ({
		repository: 'octo/widget',
		executionId: 'e',
		version: '1.0.0',
		changes: [{ name: 'v1.0.0', expected, commit: fixed, annotated: true, signed: false, replaces: true }],
	});
	const dispose = () => {
		rmSync(checkout.dir, { recursive: true, force: true });
		rmSync(origin, { recursive: true, force: true });
	};
	return { checkout, origin, old, fixed, plan, dispose };
}

test('a replacing ref plan moves the version tag to the new release commit under a lease', async () => {
	const { checkout, origin, old, fixed, plan, dispose } = moving();
	try {
		const output = join(checkout.dir, 'github-output');
		gitOutput(checkout.dir, ['config', `url.${origin}.insteadOf`, 'https://github.com/octo/widget.git']);
		await runRuntime('refs', {
			REF_PLAN: JSON.stringify(plan(old)),
			REF_TOKEN: 'test-token',
			GITHUB_WORKSPACE: checkout.dir,
			GITHUB_OUTPUT: output,
		});
		expect(JSON.parse(actionOutputs(output)['version-tag'] ?? 'null')).toEqual({
			name: 'v1.0.0',
			oid: gitOutput(origin, ['rev-parse', 'refs/tags/v1.0.0']),
			commit: fixed,
		});
		expect(gitOutput(origin, ['rev-parse', 'refs/tags/v1.0.0^{commit}'])).toBe(fixed);
		expect(gitOutput(origin, ['cat-file', '-t', 'refs/tags/v1.0.0'])).toBe('tag');
	} finally {
		dispose();
	}
});

test('a ref plan publishes from a job without a checkout and removes its scratch repository', async () => {
	const { checkout, origin, fixed, dispose } = moving();
	const workspace = mkdtempSync(join(tmpdir(), 'beepboop-workspace-'));
	const temp = mkdtempSync(join(tmpdir(), 'beepboop-runner-temp-'));
	const runnerTemp = process.env.RUNNER_TEMP;
	process.env.RUNNER_TEMP = temp;
	try {
		gitOutput(checkout.dir, ['push', '-q', origin, `${fixed}:refs/heads/main`]);
		const change = { name: 'v1.0.1', expected: null, commit: fixed, annotated: false, signed: false };
		await Effect.runPromise(
			publishRefs(
				{ repository: 'octo/widget', executionId: 'e', version: '1.0.1', changes: [change] },
				workspace,
				origin,
			),
		);
		expect(gitOutput(origin, ['rev-parse', 'refs/tags/v1.0.1'])).toBe(fixed);
		expect([readdirSync(workspace), readdirSync(temp)]).toEqual([[], []]);
		const blocked = join(temp, 'file');
		writeFileSync(blocked, '');
		process.env.RUNNER_TEMP = blocked;
		const exit = await Effect.runPromiseExit(
			publishRefs(
				{ repository: 'octo/widget', executionId: 'e', version: '1.0.1', changes: [{ ...change, name: 'v1.0.2' }] },
				workspace,
				origin,
			),
		);
		expect(JSON.stringify(exit)).toContain('Could not create a repository for the release refs');
	} finally {
		if (runnerTemp === undefined) delete process.env.RUNNER_TEMP;
		else process.env.RUNNER_TEMP = runnerTemp;
		rmSync(workspace, { recursive: true, force: true });
		rmSync(temp, { recursive: true, force: true });
		dispose();
	}
});

test('a job without a checkout tags with the step identity and replays its published tag object', async () => {
	const { checkout, origin, old, fixed, plan, dispose } = moving();
	const workspace = mkdtempSync(join(tmpdir(), 'beepboop-workspace-'));
	const names = [
		'GIT_CONFIG_GLOBAL',
		'GIT_CONFIG_NOSYSTEM',
		'GIT_CONFIG_COUNT',
		'GIT_CONFIG_KEY_0',
		'GIT_CONFIG_VALUE_0',
		'GIT_COMMITTER_NAME',
		'GIT_COMMITTER_EMAIL',
		'GIT_COMMITTER_DATE',
	];
	const saved = names.map(name => [name, process.env[name]] as const);
	Object.assign(process.env, {
		GIT_CONFIG_GLOBAL: '/dev/null',
		GIT_CONFIG_NOSYSTEM: '1',
		GIT_CONFIG_COUNT: '1',
		GIT_CONFIG_KEY_0: 'user.useConfigOnly',
		GIT_CONFIG_VALUE_0: 'true',
		GIT_COMMITTER_NAME: 'beepboop[bot]',
		GIT_COMMITTER_EMAIL: 'bot@example.com',
		GIT_COMMITTER_DATE: '1767225600 +0000',
	});
	try {
		gitOutput(checkout.dir, ['push', '-q', origin, `${fixed}:refs/heads/main`]);
		await Effect.runPromise(publishRefs(plan(old), workspace, origin));
		const published = gitOutput(origin, ['rev-parse', 'refs/tags/v1.0.0']);
		expect(gitOutput(origin, ['cat-file', '-p', published])).toContain(
			'tagger beepboop[bot] <bot@example.com> 1767225600 +0000',
		);
		process.env.GIT_COMMITTER_DATE = '1767229200 +0000';
		await Effect.runPromise(publishRefs(plan(old), workspace, origin));
		expect([gitOutput(origin, ['rev-parse', 'refs/tags/v1.0.0']), readdirSync(workspace)]).toEqual([published, []]);
	} finally {
		for (const [name, value] of saved) {
			if (value === undefined) delete process.env[name];
			else process.env[name] = value;
		}
		rmSync(workspace, { recursive: true, force: true });
		dispose();
	}
});

test('a replacing ref plan leaves a tag alone that moved since the plan', async () => {
	const { checkout, origin, old, plan, dispose } = moving();
	try {
		const exit = await Effect.runPromiseExit(publishRefs(plan('d'.repeat(40)), checkout.dir, origin));
		expect(Exit.isFailure(exit)).toBe(true);
		expect(gitOutput(origin, ['rev-parse', 'refs/tags/v1.0.0'])).toBe(old);
	} finally {
		dispose();
	}
});

test('a version ref plan replaces a tag on another commit that the release reclaims', async () => {
	const tag = { name: 'v1.1.0', oid, commit: other };
	expect(await Effect.runPromise(planRefs({ ...policy, prefix: 'v' }, '1.1.0', commit, [tag], [], [tag]))).toEqual([
		{ name: 'v1.1.0', expected: oid, commit, annotated: true, signed: false, replaces: true },
	]);
	const moved = { ...tag, oid: 'e'.repeat(40) };
	const exit = await Effect.runPromiseExit(planRefs({ ...policy, prefix: 'v' }, '1.1.0', commit, [moved], [], [tag]));
	expect(JSON.stringify(exit)).toContain(`Version tag v1.1.0 already targets ${other.slice(0, 12)}`);
});

test('a replacing ref plan that already landed pushes again without failing its lease', async () => {
	const { checkout, origin, old, fixed, plan, dispose } = moving();
	try {
		await Effect.runPromise(publishRefs(plan(old), checkout.dir, origin));
		const moved = gitOutput(origin, ['rev-parse', 'refs/tags/v1.0.0']);
		await Effect.runPromise(publishRefs(plan(old), checkout.dir, origin));
		expect([
			gitOutput(origin, ['rev-parse', 'refs/tags/v1.0.0']),
			gitOutput(origin, ['rev-parse', 'refs/tags/v1.0.0^{commit}']),
		])
			.toEqual([moved, fixed]);
	} finally {
		dispose();
	}
});

test('a ref call becomes a plan, a plan from an artifact or a completion, and an artifact rides alone', async () => {
	const artifact = { id: 7, digest: `sha256:${'d'.repeat(64)}` };
	const file = { path: 'dist/index.js', before: '', after: 'export {};\n' };
	const decided = (...args: Parameters<typeof refsRequest>) =>
		Effect.runPromise(
			refsRequest(...args).pipe(Effect.match({ onFailure: error => error.message, onSuccess: request => request })),
		);
	expect(
		await Promise.all([
			decided(false, [file], undefined),
			decided(false, [], artifact),
			decided(true, [], undefined),
			decided(true, [], artifact),
			decided(false, [file], artifact),
		]),
	).toEqual([
		{ _tag: 'PlanRefs', files: [file] },
		{ _tag: 'PlanFromArtifact', artifact },
		{ _tag: 'CompleteRefs' },
		'Unexpected distribution artifact',
		'Unexpected distribution artifact',
	]);
});
