import { expect, test } from 'bun:test';
import type { Stream } from '@/domain/configuration/schema.ts';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import type { Inventory } from '@/domain/inventory.ts';
import type { StartRefusal } from '@/domain/start-refusal.ts';
import { newVersionStartRefusal, startRefusalMessage, streamStartRefusal } from '@/domain/start-refusal.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';

const inventory: Inventory = {
	packages: [],
	workflows: [],
	managers: ['workflow'],
	diagnostics: [],
	publicationOrder: [],
};

function stream(main: Record<string, unknown>): Stream {
	const configuration = decodeSync(configurationSchema, {
		managers: ['workflow'],
		streams: { main: { release: { workflow: { file: 'release.yml' } }, ...main } },
	});
	const decoded = configuration.streams[defaultStreamName];
	if (!decoded) throw new Error('main stream missing');
	return decoded;
}

test('a stream with independent versions or a tag source its release workflow misses cannot start releases', () => {
	expect(streamStartRefusal(stream({ versionScope: 'per-package' }))).toEqual({ kind: 'needs-one-shared-version' });
	expect(streamStartRefusal(stream({ versionSource: { kind: 'tags', prefix: 'v' } }))).toEqual({
		kind: 'release-workflow-misses-tag-prefix',
		prefix: 'v',
	});
	expect(streamStartRefusal(stream({}))).toBeUndefined();
});

test('a new version is refused when a workflow prepares it or no package manifest carries it', () => {
	expect(
		newVersionStartRefusal(stream({ prepare: { strategy: 'workflow', workflow: { file: 'prepare.yml' } } }), inventory),
	).toEqual({
		kind: 'preparation-runs-in-workflow',
		file: 'prepare.yml',
	});
	expect(newVersionStartRefusal(stream({}), inventory)).toEqual({ kind: 'version-outside-package-manifests' });
});

test('each start refusal names the stream and the reason', () => {
	const refusals: readonly [StartRefusal, string][] = [
		[{ kind: 'needs-one-shared-version' }, 'main cannot start releases: it needs one shared version'],
		[
			{ kind: 'release-workflow-misses-tag-prefix', prefix: 'v' },
			'main needs a dispatchable release workflow that publishes a version tag with prefix "v"',
		],
		[
			{ kind: 'preparation-runs-in-workflow', file: 'prepare.yml' },
			'main prepares its version in prepare.yml, and Beepboop cannot follow that preparation to its merge',
		],
		[
			{ kind: 'only-some-packages-selected' },
			'main shares one version across its packages, and a release of only some of them does not start publication',
		],
		[
			{ kind: 'version-outside-package-manifests' },
			'main keeps its version outside package manifests, and merging a version bump there does not start publication',
		],
	];
	for (const [refusal, message] of refusals) expect(startRefusalMessage(defaultStreamName, refusal)).toBe(message);
});
