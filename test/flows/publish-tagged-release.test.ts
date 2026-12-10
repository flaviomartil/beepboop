import { afterEach, beforeEach, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(
	new URL('../../packages/actions/actions/publish-tagged-release/publish.sh', import.meta.url),
);
let directory: string;

beforeEach(() => {
	directory = mkdtempSync(join(tmpdir(), 'beepboop-tagged-release-'));
	writeFileSync(
		join(directory, 'gh'),
		[
			'#!/usr/bin/env bash',
			'printf "%s\\n" "$GH_REPO" "$GH_TOKEN" "$@"',
			'for arg in "$@"; do',
			'  if [[ $arg == --notes-file ]]; then cat; break; fi',
			'done',
			'',
		].join('\n'),
		{ mode: 0o700 },
	);
});

afterEach(() => rmSync(directory, { recursive: true, force: true }));

function publish(env: Record<string, string> = {}) {
	return Bun.spawnSync(['bash', script], {
		cwd: directory,
		env: {
			PATH: `${directory}:${process.env.PATH}`,
			GH_REPO: 'test/demo',
			GH_TOKEN: 'test-app-token',
			GITHUB_REF_TYPE: 'tag',
			GITHUB_REF_NAME: 'v1.2.3',
			...env,
		},
	});
}

test('publishes only the exact changelog section and passes each downloaded asset as one argument', () => {
	const notes = [
		'',
		'### Changed',
		'Change for this release.',
		'```markdown',
		'## [example]',
		'```',
		'Notes after the fenced example.',
	];
	writeFileSync(
		join(directory, 'CHANGELOG.md'),
		[
			'# Changelog',
			'',
			'## [v1x2x3]',
			'Do not match a similar tag.',
			'',
			'## [v1.2.3] — 2026-11-23',
			...notes,
			'',
			'## [v1.2.2]',
			'Earlier change.',
		].join('\r\n'),
	);
	mkdirSync(join(directory, 'build'));
	writeFileSync(join(directory, 'build/first binary.tgz'), '');
	writeFileSync(join(directory, 'build/sha256sum.txt'), '');
	const result = publish({ RELEASE_CHANGELOG: 'CHANGELOG.md', RELEASE_ASSET_DIRECTORY: 'build' });
	expect(result.exitCode).toBe(0);
	expect(result.stdout.toString().trimEnd().split('\n')).toEqual([
		'test/demo',
		'test-app-token',
		'release',
		'create',
		'--verify-tag',
		'--title',
		'v1.2.3',
		'--notes-file',
		'-',
		'--',
		'v1.2.3',
		'build/first binary.tgz',
		'build/sha256sum.txt',
		...notes,
	]);
});

test('can publish a prerelease with its own title and notes', () => {
	writeFileSync(join(directory, 'release notes.md'), 'WASI Preview 1 guest.\n');
	const result = publish({
		GITHUB_REF_NAME: 'v1.2.3-pre.1',
		RELEASE_TITLE: 'Demo preview',
		RELEASE_PRERELEASE: 'true',
		RELEASE_NOTES_FILE: 'release notes.md',
	});
	expect(result.exitCode).toBe(0);
	expect(result.stdout.toString()).toEndWith(
		'--title\nDemo preview\n--prerelease\n--latest=false\n--notes-file\n-\n--\nv1.2.3-pre.1\nWASI Preview 1 guest.\n',
	);
});

test('can generate GitHub notes without publishing assets', () => {
	const result = publish();
	expect(result.exitCode).toBe(0);
	expect(result.stdout.toString()).toEndWith('--generate-notes\n--\nv1.2.3\n');
});

function createNotesAndAssets() {
	writeFileSync(join(directory, 'release-notes.txt'), 'Release notes for review.\n');
	mkdirSync(join(directory, 'dist'));
	writeFileSync(join(directory, 'dist/tool.tar.gz'), 'archive bytes');
	writeFileSync(join(directory, 'dist/sha256sums.txt'), 'checksums');
}

const notesAndAssetArgs = [
	'--notes-file',
	'-',
	'--',
	'v1.2.3',
	'dist/sha256sums.txt',
	'dist/tool.tar.gz',
];

test('draft mode creates an unpublished draft with an existing notes file and assets', () => {
	createNotesAndAssets();
	const result = publish({
		RELEASE_DRAFT: 'true',
		RELEASE_NOTES_FILE: 'release-notes.txt',
		RELEASE_ASSET_DIRECTORY: 'dist',
	});
	expect(result.exitCode).toBe(0);
	expect(result.stderr.toString()).toBe('');
	expect(result.stdout.toString().trimEnd().split('\n')).toEqual([
		'test/demo',
		'test-app-token',
		'release',
		'create',
		'--verify-tag',
		'--title',
		'v1.2.3',
		'--draft',
		...notesAndAssetArgs,
		'Release notes for review.',
	]);
});

test('default mode publishes with an existing notes file and assets', () => {
	createNotesAndAssets();
	const result = publish({
		RELEASE_DRAFT: 'false',
		RELEASE_NOTES_FILE: 'release-notes.txt',
		RELEASE_ASSET_DIRECTORY: 'dist',
	});
	expect(result.exitCode).toBe(0);
	expect(result.stderr.toString()).toBe('');
	const output = result.stdout.toString().trimEnd().split('\n');
	expect(output).toEqual([
		'test/demo',
		'test-app-token',
		'release',
		'create',
		'--verify-tag',
		'--title',
		'v1.2.3',
		...notesAndAssetArgs,
		'Release notes for review.',
	]);
	expect(output).not.toContain('--draft');
});

test('a retry against an existing release does not publish, overwrite or replace it', () => {
	createNotesAndAssets();
	// Overwrite the shared mock with one that tracks calls and rejects an existing release.
	const calls = join(directory, 'gh-calls');
	const marker = join(directory, 'release-exists');
	writeFileSync(
		join(directory, 'gh'),
		[
			'#!/usr/bin/env bash',
			'set -euo pipefail',
			'printf "%s\\n" "$*" >> "$GH_CALLS"',
			'if [[ -e ${GH_RELEASE_MARKER} ]]; then',
			'  printf "a release with the same tag name already exists\\n" >&2',
			'  exit 1',
			'fi',
			'touch "${GH_RELEASE_MARKER}"',
			'',
		].join('\n'),
		{ mode: 0o700 },
	);
	const env = {
		RELEASE_DRAFT: 'true',
		RELEASE_NOTES_FILE: 'release-notes.txt',
		RELEASE_ASSET_DIRECTORY: 'dist',
		GH_CALLS: calls,
		GH_RELEASE_MARKER: marker,
	};
	const first = publish(env);
	expect(first.exitCode).toBe(0);
	const retry = publish(env);
	expect(retry.exitCode).not.toBe(0);
	expect(retry.stderr.toString()).toContain('already exists');
	const invocations = readFileSync(calls, 'utf8').trimEnd().split('\n');
	expect(invocations).toHaveLength(2);
	for (const forbidden of ['--clobber', '--force', '--overwrite', '--edit', '--delete', '--publish', '--draft=false']) {
		expect(invocations[1]).not.toContain(forbidden);
	}
	expect(invocations[1]).toContain('--draft');
});

test('rejects invalid release inputs before calling GitHub CLI', () => {
	writeFileSync(join(directory, 'CHANGELOG.md'), '## [v1.2.2]\nEarlier release.');
	for (
		const [env, message] of [
			[{ RELEASE_CHANGELOG: 'CHANGELOG.md' }, 'Changelog has no notes'],
			[{ GITHUB_REF_TYPE: 'branch' }, 'requires a tag ref'],
			[{ RELEASE_ASSET_DIRECTORY: 'build' }, 'Expected a release asset directory'],
			[{ GH_TOKEN: '' }, 'Missing Beepboop App token'],
			[{ RELEASE_DRAFT: 'yes' }, 'draft must be true or false'],
			[{ RELEASE_PRERELEASE: 'true', RELEASE_LATEST: 'true' }, 'A prerelease cannot be marked Latest'],
		] as const
	) {
		const result = publish(env);
		expect(result.exitCode).not.toBe(0);
		expect(result.stdout.toString()).toBe('');
		expect(result.stderr.toString()).toContain(message);
	}
});
