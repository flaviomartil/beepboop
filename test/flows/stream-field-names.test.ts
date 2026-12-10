import { expect, test } from 'bun:test';
import { Effect } from 'effect';
import { deprecatedKeyDiagnostics, resolveConfiguration } from '@/domain/configuration/presets.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { decodeSync, encodeSync } from '@/kernel/schema/structs.ts';
import { storedConfiguration } from '@/persistence/codecs/configuration.ts';

const unreachable = () => Effect.die('No preset loads in this test');

const storedStream = {
	packages: ['pkg:npm/widget', 'pkg:npm/core'],
	versioning: 'independent',
	concurrency: 'queue',
	prepare: { strategy: 'managed', version: 'manual', bump: 'commit', versionPrMerge: 'squash' },
	release: { approval: 'merge' },
	workflows: {},
	required: ['pkg:npm/widget'],
	needs: { 'pkg:npm/widget': ['pkg:npm/core'] },
	credentials: [],
	channels: { stable: 'stable', prerelease: 'beta' },
	start: [{ via: 'action', workflow: 'start-release.yml' }],
};
const readableStream = {
	packages: ['pkg:npm/widget', 'pkg:npm/core'],
	versionScope: 'per-package',
	concurrency: 'queue',
	prepare: { strategy: 'managed', versionLands: 'via-direct-commit', versionPrMerge: 'squash' },
	release: { publishWhen: 'version-pr-merged' },
	workflows: {},
	mustPublish: ['pkg:npm/widget'],
	publicationNeeds: { 'pkg:npm/widget': ['pkg:npm/core'] },
	credentials: [],
	distTags: { stable: 'stable', prerelease: 'beta' },
	startFrom: [{ via: 'action', workflow: 'start-release.yml' }],
};
const stored = (stream: unknown) => ({ extends: [], managers: ['npm'], streams: { main: stream }, subscriptions: [] });

test('a stored stream with the earlier field names decodes under the current names and stores them', () => {
	const decoded = decodeSync(storedConfiguration, stored(storedStream));
	const stream: unknown = decoded.streams[defaultStreamName];
	const encoded: unknown = encodeSync(storedConfiguration, decoded);
	expect(stream).toEqual(readableStream);
	expect(encoded).toEqual(stored(readableStream));
	expect(decodeSync(storedConfiguration, stored(readableStream))).toEqual(decoded);
});

test('a stored stream without the defaulted fields takes their defaults', () => {
	const { versioning: _versioning, release: _release, required: _required, channels: _channels, ...rest } =
		storedStream;
	const decoded = decodeSync(storedConfiguration, stored({ ...rest, release: {} }));
	expect(decoded.streams[defaultStreamName]).toMatchObject({
		versionScope: 'one-for-stream',
		release: { publishWhen: 'approved-in-beepboop' },
		mustPublish: [],
		distTags: { stable: 'latest', prerelease: 'next' },
	});
});

test('a configuration file with needs, channels or prepare.version loads under the current names and warns', async () => {
	const resolved = await Effect.runPromise(resolveConfiguration({
		streams: {
			main: {
				packages: ['pkg:npm/widget', 'pkg:npm/core'],
				prepare: { version: 'manual' },
				needs: { 'pkg:npm/widget': ['pkg:npm/core'] },
				channels: { prerelease: 'beta' },
			},
		},
	}, unreachable));
	expect(resolved.configuration.streams[defaultStreamName]).toMatchObject({
		publicationNeeds: { 'pkg:npm/widget': ['pkg:npm/core'] },
		distTags: { stable: 'latest', prerelease: 'beta' },
		prepare: {},
	});
	expect(deprecatedKeyDiagnostics(resolved.deprecatedKeys).map(entry => entry.message)).toEqual([
		'.github/beepboop.json: streams.main.needs is deprecated. Use streams.main.publicationNeeds.',
		'.github/beepboop.json: streams.main.channels is deprecated. Use streams.main.distTags.',
		'.github/beepboop.json: streams.main.prepare.version is deprecated and has no effect. Remove it.',
	]);
});
