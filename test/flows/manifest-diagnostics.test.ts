import { expect, test } from 'bun:test';
import { discover } from '@/discovery/domain/discover.ts';
import type { Snapshot } from '@/domain/inventory.ts';

const snapshot = (files: Record<string, string>): Snapshot => ({
	repository: { id: 1, name: 'octo/widget', defaultBranch: 'main' },
	sha: 'a'.repeat(40),
	files,
	paths: Object.keys(files),
	tags: [],
});

test.each([
	{ path: 'package.json', source: '{', message: 'package.json: invalid JSON' },
	{ path: 'go.mod', source: 'go 1.22\n', message: 'go.mod: no module directive' },
	{ path: 'Cargo.toml', source: '[package\n', message: 'Cargo.toml: invalid TOML' },
	{
		path: 'Cargo.toml',
		source: '[package]\nname = "widget"\nversion = 1\n',
		message: 'Cargo.toml: package version is not a string',
	},
	{ path: '.goreleaser.yaml', source: 'builds: [\n', message: '.goreleaser.yaml: invalid YAML' },
	{ path: '.github/workflows/release.yml', source: 'on: [\n', message: '.github/workflows/release.yml: Invalid YAML' },
	{
		path: '.pre-commit-config.yaml',
		source: 'repos: {}\n',
		message: '.pre-commit-config.yaml: Expected pre-commit repos sequence',
	},
])('an unreadable $path names the file and what is wrong with it', ({ path, source, message }) => {
	expect(discover(snapshot({ [path]: source })).diagnostics).toContainEqual({
		code: 'invalid-manifest',
		severity: 'blocking',
		subject: { kind: 'file', path },
		message,
	});
});
