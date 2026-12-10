import { expect, test } from 'bun:test';
import { decodeRepositoryV1, encodeRepository } from '@/discovery/adapters/d1/codec-v1.ts';
import type { DownstreamManifest } from '@/domain/destinations.ts';

const tap: DownstreamManifest = {
	destination: 'homebrew',
	kind: 'formula',
	repository: 'octo/homebrew-tap',
	directory: 'Formula',
	name: 'widget',
	manifest: '.goreleaser.yaml',
};
const aur: DownstreamManifest = { destination: 'aur', name: 'widget-bin', manifest: 'PKGBUILD' };
const storedPackage = {
	manager: 'npm',
	name: 'widget',
	manifest: 'package.json',
	versionSource: 'tags:v',
	dependencies: [],
};
function storedRepository(names: 'channels' | 'downstreamManifests') {
	return {
		id: 1,
		name: 'octo/widget',
		defaultBranch: 'main',
		sha: 'a'.repeat(40),
		presetShas: {},
		inventory: {
			[names]: [aur],
			packages: [{ ...storedPackage, [names]: [tap] }],
			workflows: [],
			managers: ['npm'],
			diagnostics: [],
			publicationOrder: [],
		},
		diagnostics: [],
		updatedAt: 0,
	};
}

test('stored inventories with channels load their downstream manifests and store them under the current name', () => {
	const legacy = decodeRepositoryV1(storedRepository('channels'));
	const current = decodeRepositoryV1(storedRepository('downstreamManifests'));
	expect([legacy.inventory.downstreamManifests, legacy.inventory.packages[0]?.downstreamManifests]).toEqual([
		[aur],
		[tap],
	]);
	expect(legacy).toEqual(current);
	const stored = encodeRepository(legacy);
	expect([stored.inventory.downstreamManifests, stored.inventory.packages[0]?.downstreamManifests]).toEqual([
		[aur],
		[tap],
	]);
	expect(['channels' in stored.inventory, 'channels' in (stored.inventory.packages[0] ?? {})]).toEqual([false, false]);
});
