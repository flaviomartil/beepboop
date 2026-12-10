import { expect, test } from 'bun:test';
import { Effect, Result } from 'effect';
import { withoutDefaults } from '@/domain/configuration/minimal.ts';
import { resolveConfiguration } from '@/domain/configuration/presets.ts';
import type { PublicRepositoryJsonFile } from '@/domain/preset.ts';
import { parsePresetReference } from '@/domain/preset.ts';
import { storedPresetRevisions } from '@/domain/preset-revision.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { decodeSync, encodeSync, safeDecode } from '@/kernel/schema/structs.ts';

const unreachable = (file: PublicRepositoryJsonFile) =>
	Effect.fail(precondition(`Loaded ${file.repository}/${file.path} from GitHub`));

test('a built-in preset resolves inside Beepboop and records a SHA-1 content digest', async () => {
	const resolved = await Effect.runPromise(resolveConfiguration({
		extends: ['beepboop:npm', 'beepboop:rust-workspace'],
		streams: { main: { packages: ['pkg:npm/widget'] } },
	}, unreachable));
	expect(resolved.configuration.managers).toEqual(['cargo', 'github-release', 'workflow']);
	expect(resolved.configuration.streams[defaultStreamName]?.distTags).toEqual({ stable: 'latest', prerelease: 'next' });
	expect(Object.keys(resolved.presetShas)).toEqual(['beepboop:npm', 'beepboop:rust-workspace']);
	for (const revision of Object.values(resolved.presetShas)) {
		expect(revision).toEqual({
			kind: 'content-digest',
			algorithm: 'SHA-1',
			digest: expect.stringMatching(/^[0-9a-f]{40}$/),
		});
	}
});

test('a written configuration leaves out the values beepboop:default carries unless the file states them', () => {
	const written = (extended: string[]) => ({
		extends: extended,
		streams: {
			main: {
				versionScope: 'one-for-stream',
				prepare: { strategy: 'workflow' },
				concurrency: 'queue',
				distTags: { stable: 'latest', prerelease: 'beta' },
				startFrom: [],
				packages: ['pkg:npm/widget'],
			},
			cli: { versionScope: 'one-for-stream' },
		},
	});
	expect(withoutDefaults(written(['beepboop:default']), { streams: { main: { concurrency: 'queue' } } })).toEqual({
		extends: ['beepboop:default'],
		streams: {
			main: {
				prepare: { strategy: 'workflow' },
				concurrency: 'queue',
				distTags: { prerelease: 'beta' },
				startFrom: [],
				packages: ['pkg:npm/widget'],
			},
			cli: { versionScope: 'one-for-stream' },
		},
	});
	expect(withoutDefaults(written(['beepboop:default']), { streams: { main: { versioning: 'workspace' } } }))
		.toMatchObject({ streams: { main: { versionScope: 'one-for-stream' } } });
	const overridden = written(['beepboop:default', 'github>octo/presets:release']);
	expect(withoutDefaults(overridden, {})).toEqual(overridden);
	const plain = written([]);
	expect(withoutDefaults(plain, {})).toEqual(plain);
});

test('a preset reference names a GitHub preset or a built-in preset', async () => {
	expect(parsePresetReference('beepboop:default')).toEqual({ kind: 'builtin', preset: 'default' });
	expect(parsePresetReference('github>octo/presets:release#v1')).toEqual({
		kind: 'github',
		repository: 'octo/presets',
		preset: 'release',
		ref: 'v1',
	});
	expect(parsePresetReference('beepboop:nightly')).toBeUndefined();
	const unknown = await Effect.runPromise(
		Effect.result(resolveConfiguration({ extends: ['beepboop:nightly'] }, unreachable)),
	);
	expect(Result.isFailure(unknown) && unknown.failure.message).toBe('Invalid preset reference');
});

test('a GitHub preset asks the loader for its JSON file and a missing file names the preset missing', async () => {
	const requested: PublicRepositoryJsonFile[] = [];
	const missing = await Effect.runPromise(Effect.result(resolveConfiguration(
		{ extends: ['github>octo/presets:release#v1'] },
		file => Effect.sync(() => {
			requested.push(file);
			return undefined;
		}),
	)));
	expect(requested).toEqual([{ repository: 'octo/presets', path: 'release.json', ref: 'v1' }]);
	expect(Result.isFailure(missing) && missing.failure.message).toBe('Preset missing');
});

test('a GitHub preset records the commit its loader resolved', async () => {
	const commit = 'a'.repeat(40);
	const resolved = await Effect.runPromise(resolveConfiguration(
		{ extends: ['github>octo/presets:release#v1'] },
		() => Effect.succeed({ value: { streams: {} }, sha: commit }),
	));
	expect(resolved.presetShas).toEqual({ 'github>octo/presets:release#v1': { kind: 'commit', sha: commit } });
});

test('stored preset revisions read the old bare strings as a content digest for built-in presets and a commit otherwise', () => {
	const digest = 'b'.repeat(40);
	const commit = 'c'.repeat(40);
	expect(decodeSync(storedPresetRevisions, {
		'beepboop:npm': digest,
		'github>octo/presets:release#v1': commit,
		'github>octo/presets:other': { kind: 'commit', sha: commit },
	})).toEqual({
		'beepboop:npm': { kind: 'content-digest', algorithm: 'SHA-1', digest },
		'github>octo/presets:release#v1': { kind: 'commit', sha: commit },
		'github>octo/presets:other': { kind: 'commit', sha: commit },
	});
	expect(encodeSync(storedPresetRevisions, { 'beepboop:npm': { kind: 'content-digest', algorithm: 'SHA-1', digest } }))
		.toEqual({ 'beepboop:npm': { kind: 'content-digest', algorithm: 'SHA-1', digest } });
	expect(safeDecode(storedPresetRevisions, { 'github>octo/presets:release': 'not-a-sha' }).success).toBe(false);
});
