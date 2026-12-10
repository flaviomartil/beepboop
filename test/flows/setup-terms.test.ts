import { expect, test } from 'bun:test';
import { Effect, Result, Schema, Struct } from 'effect';
import { legacyConfiguration, readableConfiguration } from '@/domain/configuration/names.ts';
import { configurationPath } from '@/domain/configuration/path.ts';
import { parseRepositoryConfiguration, resolveConfiguration } from '@/domain/configuration/presets.ts';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import type { Snapshot } from '@/domain/inventory.ts';
import { decode } from '@/domain/parsing/schema-result.ts';
import {
	earlierInitialSetupBranch,
	initialSetupBranch,
	isInitialSetupBranch,
	isSetupBranch,
	updateBranch,
} from '@/domain/setup-branches.ts';
import { emptySetupStream, unusedAddedSetupStreamName } from '@/domain/setup-choices-and-requests.ts';
import {
	alwaysStarted,
	existingTriggersQuestion,
	existingTriggersSentences,
	mustPublishSentence,
	publishWhenQuestion,
	publishWhenSentences,
	startFromEffect,
	startFromQuestion,
	startFromSentences,
	versionLandsQuestion,
	versionLandsSentences,
	versionPrMergeQuestion,
	versionPrMergeSentences,
	versionScopeQuestion,
	versionScopeSentences,
} from '@/domain/setup-terms.ts';
import { defaultStreamName, streamNameSchema } from '@/domain/stream-name.ts';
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
import { setupBranch } from '@/setup/changes.ts';
import { encodeSetupDocumentForStorage, setupDocumentSchema } from '@/setup/document.ts';
import {
	existingWorkflowFile,
	generatedWorkflowFile,
	preparationJobInReleaseWorkflow,
	versionPrWithoutPreparationJob,
	workflowSourceChoiceValue,
	workflowSourceOfChoiceValue,
} from '@/setup/editing/workflow-source.ts';

const root = new URL('../../', import.meta.url);

async function sources(): Promise<Map<string, string>> {
	const found = new Map<string, string>();
	for (const pattern of ['src/**/*.{ts,astro}', 'packages/*/src/**/*.{ts,astro}']) {
		for (const path of new Bun.Glob(pattern).scanSync(root.pathname)) {
			if (path === 'packages/domain/src/setup-terms.ts') continue;
			found.set(path, await Bun.file(new URL(path, root)).text());
		}
	}
	return found;
}

const sentences = [
	...Object.values(publishWhenSentences),
	...Object.values(versionLandsSentences),
	...Object.values(startFromSentences),
	...Object.values(versionScopeSentences),
	...Object.values(existingTriggersSentences),
	...Object.values(versionPrMergeSentences),
	mustPublishSentence,
	startFromEffect,
	alwaysStarted,
	publishWhenQuestion,
	versionLandsQuestion,
	startFromQuestion,
	versionScopeQuestion,
	existingTriggersQuestion,
	versionPrMergeQuestion,
];
const earlierWording = [
	'After you approve it in Beepboop',
	'When its version PR merges',
	'approves the whole release',
	'A start approves',
	'Waiting for your approval',
	'One version for the stream',
	'Independent package versions',
	'Version each package separately',
	'Give the selected packages the same version',
	'Keep the current triggers',
	'Keep current triggers',
	'Existing triggers stay',
	'Beepboop only (replace',
	'Who starts this workflow',
	'when a version raised without a start',
	'how a version bump reaches',
	'continues the release without another approval',
];

test('each setup term sentence is written once, in packages/domain/src/setup-terms.ts', async () => {
	const found = await sources();
	const repeats = [...found].flatMap(([path, text]) =>
		[...sentences, ...earlierWording].filter(sentence => text.includes(sentence)).map(sentence =>
			`${path}: ${sentence}`
		)
	);
	expect(repeats).toEqual([]);
});

const legacy = {
	streams: {
		main: {
			versioning: 'independent',
			packages: ['npm:widget'],
			required: ['npm:widget'],
			start: [{ via: 'cli' }],
			prepare: { bump: 'commit', versionPrMerge: 'squash' },
			release: { approval: 'merge', workflow: { file: 'release.yml', setup: { triggers: 'dispatchOnly' } } },
		},
	},
};
const current = {
	streams: {
		main: {
			versionScope: 'per-package',
			packages: ['npm:widget'],
			mustPublish: ['npm:widget'],
			startFrom: [{ via: 'cli' }],
			prepare: { versionLands: 'via-direct-commit', versionPrMerge: 'squash' },
			release: {
				publishWhen: 'version-pr-merged',
				workflow: { file: 'release.yml', setup: { existingTriggers: 'replace-with-dispatch' } },
			},
		},
	},
};

test('the earlier setting names read the same as the current ones, and setup writes only the current names', () => {
	const parsed = (value: unknown) => Result.getOrThrow(parseRepositoryConfiguration(value));
	expect(parsed(current)).toEqual(parsed(legacy));
	expect(decodeSync(configurationSchema, current)).toEqual(decodeSync(configurationSchema, legacy));
	expect(decodeSync(configurationSchema, current)).toEqual(parsed(current));
	expect(readableConfiguration(legacy)).toEqual(current);
	expect(readableConfiguration(current)).toEqual(current);
	expect(legacyConfiguration(current)).toEqual(legacy);
	const both = { streams: { main: { ...current.streams.main, versioning: 'workspace' } } };
	expect(parsed(both).streams[defaultStreamName]?.versionScope).toBe('per-package');
	expect(readableConfiguration(both)).toEqual(current);
	expect(parsed(current).streams[defaultStreamName]?.prepare.versionPrMerge).toBe('squash');
	const unknown = { streams: { main: { ...current.streams.main, prepare: { versionPrMerge: 'fast' } } } };
	expect(Result.isFailure(parseRepositoryConfiguration(unknown))).toBe(true);
	expect(safeDecode(configurationSchema, unknown).success).toBe(false);
});

test('a repository setting overrides a preset whichever names each of them uses', async () => {
	const preset = {
		streams: { main: { versionScope: 'one-for-stream', release: { publishWhen: 'version-pr-merged' } } },
	};
	const repository = {
		extends: ['github>octo/presets:release'],
		streams: { main: { versioning: 'independent', release: { approval: 'push' } } },
	};
	const resolved = await Effect.runPromise(
		resolveConfiguration(repository, () => Effect.succeed({ value: preset, sha: 'a'.repeat(40) })),
	);
	expect([
		resolved.configuration.streams[defaultStreamName]?.versionScope,
		resolved.configuration.streams[defaultStreamName]?.release.publishWhen,
	])
		.toEqual(['per-package', 'version-commit-pushed']);
});

test.each([
	['automation/setup', true],
	['automation/onboarding', true],
	['automation/setup-update', true],
	['automation/onboarding-2', false],
])('%s is a setup branch: %p', (ref, expected) => {
	expect(isSetupBranch(ref)).toBe(expected);
});

test('a new setup proposes on automation/setup and keeps an open proposal on the earlier branch', () => {
	const snapshot = (files: Record<string, string>): Snapshot => ({
		repository: { id: 1, name: 'octo/widget', defaultBranch: 'main' },
		sha: 'a'.repeat(40),
		files,
		paths: Object.keys(files),
	});
	expect(setupBranch(snapshot({}))).toBe(initialSetupBranch);
	expect(setupBranch(snapshot({}), earlierInitialSetupBranch)).toBe(earlierInitialSetupBranch);
	expect(setupBranch(snapshot({}), updateBranch)).toBe(initialSetupBranch);
	expect(setupBranch(snapshot({ [configurationPath]: '{}' }), earlierInitialSetupBranch)).toBe(updateBranch);
	expect([initialSetupBranch, earlierInitialSetupBranch, updateBranch].map(isInitialSetupBranch)).toEqual([
		true,
		true,
		false,
	]);
});

test('a saved setup document keeps unknown fields and refuses a mistyped known one', () => {
	expect(Result.getOrThrow(decode(setupDocumentSchema, { url: 'https://github.com/o/r/pull/1', extra: 1 }))).toEqual({
		url: 'https://github.com/o/r/pull/1',
		extra: 1,
	});
	expect(Result.isFailure(decode(setupDocumentSchema, { url: 1 }))).toBe(true);
});

test('a saved setup document in an earlier shape decodes to typed fields and is stored with current names', () => {
	const earlier = {
		url: 'https://github.com/o/r/pull/1',
		choices: {
			streams: [{
				name: 'main',
				packages: ['pkg:npm/widget'],
				required: ['pkg:npm/widget'],
				versioning: 'workspace',
				approval: 'merge',
				start: ['action'],
				bump: 'pr',
				release: { file: 'release.yml', job: 'release', triggers: 'review' },
			}],
		},
		edits: [{ path: '.github/beepboop.json', before: '', after: '{}' }],
		options: [
			{ kind: 'package', stream: 'main', package: 'pkg:npm/widget' },
			{ kind: 'required', stream: 'main', package: 'pkg:npm/widget' },
			{ kind: 'start', stream: 'main', value: 'dashboard' },
			{ kind: 'start', stream: 'main', value: 'action' },
			{ kind: 'workflow', stream: 'main', operation: 'release', file: 'release.yml', job: 'release' },
			{ kind: 'versioning', stream: 'main', value: 'independent' },
			{ kind: 'approval', stream: 'main', value: 'push' },
			{ kind: 'bump', stream: 'main', value: 'commit' },
			{ kind: 'triggers', stream: 'main', operation: 'release', value: 'preserve' },
		],
	};
	const saved = Result.getOrThrow(decode(setupDocumentSchema, earlier));
	expect(saved.choices?.streams[0]).toMatchObject({
		mustPublish: ['pkg:npm/widget'],
		versionScope: 'one-for-stream',
		publishWhen: 'version-pr-merged',
		startFrom: ['action'],
		versionLands: 'via-version-pr',
		release: { existingTriggers: 'keep-and-report' },
	});
	expect(saved.edits).toEqual(earlier.edits);
	const stored = encodeSetupDocumentForStorage(saved);
	expect(stored.options).toEqual([
		{ kind: 'package', stream: 'main', package: 'pkg:npm/widget' },
		{ kind: 'startFrom', stream: 'main', value: 'action' },
		{ kind: 'workflow', stream: 'main', operation: 'release', file: 'release.yml', job: 'release' },
		{ kind: 'versionScope', stream: 'main', value: 'per-package' },
		{ kind: 'publishWhen', stream: 'main', value: 'version-commit-pushed' },
		{ kind: 'versionLands', stream: 'main', value: 'via-direct-commit' },
		{ kind: 'existingTriggers', stream: 'main', operation: 'release', value: 'keep-and-block-conflicts' },
	]);
	const text = JSON.stringify(stored);
	expect(text).not.toMatch(/"(?:versioning|approval|start|bump|required|triggers)":/);
	expect(text).toContain('"versionScope":"one-for-stream"');
	expect(Result.getOrThrow(decode(setupDocumentSchema, JSON.parse(text)))).toEqual(saved);
	const unknownVersioning = { options: [{ kind: 'versioning', stream: 'main', value: 'x' }] };
	expect(Result.isFailure(decode(setupDocumentSchema, unknownVersioning))).toBe(true);
	expect(Result.isFailure(decode(setupDocumentSchema, { edits: [{ path: 'a' }] }))).toBe(true);
});

test('an added setup stream starts empty under the first unused release-N name', () => {
	const name = (value: string) => decodeSync(streamNameSchema, value);
	expect(unusedAddedSetupStreamName([name('main'), name('release-2'), name('release-3')])).toBe(name('release-4'));
	expect(unusedAddedSetupStreamName([name('release-2')])).toBe(name('release-3'));
	expect(unusedAddedSetupStreamName([name('main')])).toBe(name('release-2'));
	expect(emptySetupStream(name('beta'))).toEqual({
		name: name('beta'),
		packages: [],
		mustPublish: [],
		versionScope: 'one-for-stream',
	});
});

test('each workflow source has one choice value that reads back as the same source', () => {
	const sources = [
		versionPrWithoutPreparationJob,
		preparationJobInReleaseWorkflow,
		generatedWorkflowFile,
		existingWorkflowFile('release.yml'),
	];
	expect(sources.map(workflowSourceChoiceValue)).toEqual(['managed', 'same', 'new', 'release.yml']);
	expect(sources.map(source => workflowSourceOfChoiceValue(workflowSourceChoiceValue(source)))).toEqual(sources);
});
