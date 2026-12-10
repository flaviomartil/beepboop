import { expect, test } from 'bun:test';
import { Schema } from 'effect';
import { decodeRepositoryDocument, encodeRepositoryDocument } from '@/discovery/adapters/d1/codec-v1.ts';
import { cargoDiscoverer } from '@/discovery/domain/managers/cargo.ts';
import { jsrDiscoverer } from '@/discovery/domain/managers/jsr.ts';
import { npmDiscoverer } from '@/discovery/domain/managers/npm.ts';
import { pypiDiscoverer } from '@/discovery/domain/managers/pypi.ts';
import type { Package } from '@/domain/inventory.ts';
import type { VersionSource } from '@/domain/version-tags.ts';
import {
	fileSource,
	parseVersionSource,
	tagSource,
	versionSourceReadingStoredTextSchema,
	versionSourceWrittenAsTextSchema,
} from '@/domain/version-tags.ts';
import { pkg } from '@/persistence/codecs/v1.ts';

test.each<[string, VersionSource]>([
	['tags:v', { kind: 'tags', prefix: 'v' }],
	['tags:', { kind: 'tags', prefix: '' }],
	['package.json#version', { kind: 'file', file: 'package.json', key: 'version' }],
	['Cargo.toml#workspace.package.version', { kind: 'file', file: 'Cargo.toml', key: 'workspace.package.version' }],
	['VERSION', { kind: 'file', file: 'VERSION', key: undefined }],
])('version source %s parses into its kind, and both codecs read the text and the union', (source, parsed) => {
	expect(parseVersionSource(source)).toEqual(parsed);
	for (const codec of [versionSourceReadingStoredTextSchema, versionSourceWrittenAsTextSchema]) {
		expect(Schema.decodeSync(codec)(source)).toEqual(parsed);
		expect(Schema.decodeSync(codec)(parsed)).toEqual(parsed);
	}
	expect(Schema.encodeSync(versionSourceReadingStoredTextSchema)(parsed)).toEqual(parsed);
	expect(Schema.encodeSync(versionSourceWrittenAsTextSchema)(parsed)).toBe(source);
});

test('a package stored with version source text decodes into the union', () => {
	const stored = {
		manager: 'npm',
		name: 'tool',
		manifest: 'package.json',
		versionSource: 'package.json#version',
		publication: { kind: 'registry' },
		dependencies: [],
	};
	const decoded: Package = Schema.decodeSync(pkg)(stored);
	expect(decoded.versionSource).toEqual(fileSource('package.json', 'version'));
	expect(Schema.encodeSync(pkg)(decoded)).toMatchObject({ versionSource: fileSource('package.json', 'version') });
});

const discoverers = { jsr: jsrDiscoverer, pypi: pypiDiscoverer, npm: npmDiscoverer, cargo: cargoDiscoverer };

test.each<[keyof typeof discoverers, VersionSource, boolean]>([
	['jsr', fileSource('packages/a/jsr.json', 'version'), true],
	['jsr', fileSource('deno.jsonc', 'version'), true],
	['jsr', fileSource('deno.json', 'name'), false],
	['jsr', tagSource('v'), false],
	['pypi', fileSource('pyproject.toml', 'project.version'), true],
	['pypi', fileSource('py/pyproject.toml', 'project.version'), true],
	['pypi', fileSource('pyproject.toml', 'tool.version'), false],
	['npm', fileSource('web/package.json', 'version'), true],
	['npm', tagSource('v'), false],
	['cargo', fileSource('Cargo.toml', 'workspace.package.version'), true],
	['cargo', fileSource('package.json', 'version'), false],
])('the %s discoverer owns %o: %p', (manager, source, owned) => {
	expect(discoverers[manager].ownsVersionSource?.(source)).toBe(owned);
});

test('a repository document stored with version source text decodes into the union', () => {
	const stored = {
		id: 1,
		name: 'octo/tool',
		defaultBranch: 'main',
		sha: 'a'.repeat(40),
		presetShas: {},
		inventory: {
			packages: [{
				manager: 'npm',
				name: 'tool',
				manifest: 'package.json',
				versionSource: 'package.json#version',
				publication: { kind: 'registry' },
				dependencies: [],
			}],
			workflows: [],
			managers: ['npm'],
			diagnostics: [],
			publicationOrder: [],
		},
		diagnostics: [],
		updatedAt: 0,
	};
	const decoded = decodeRepositoryDocument(JSON.stringify(stored));
	expect(decoded.inventory.packages[0]?.versionSource).toEqual(fileSource('package.json', 'version'));
	expect(decodeRepositoryDocument(encodeRepositoryDocument(decoded)).inventory.packages[0]?.versionSource).toEqual(
		fileSource('package.json', 'version'),
	);
});

test('the setup plan sends package version sources as text', () => {
	const sent = Schema.encodeSync(versionSourceWrittenAsTextSchema)(tagSource('go/v'));
	expect(sent).toBe('tags:go/v');
});
