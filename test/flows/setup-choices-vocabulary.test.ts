import { expect, expectTypeOf, test } from 'bun:test';
import { configuredOperation } from '@/domain/release-operation.ts';
import type {
	ReadableSetupChoices,
	SetupChoices,
	setupApplyRequest,
	setupPreviewRequest,
} from '@/domain/setup-choices-and-requests.ts';
import {
	deprecatedSetupChoiceWarnings,
	setupChoicesInputCodec,
	setupChoicesReadableCodec,
} from '@/domain/setup-choices-and-requests.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import type { Encoded } from '@/kernel/schema/structs.ts';
import { decodeSync, encodeSync, safeDecode, schemaIssues } from '@/kernel/schema/structs.ts';
import { decodeSetupEditV1, encodeSetupEditForStorage } from '@/setup/edit.ts';
import type { SetupPreparationWorkflow } from '@/setup/types.ts';

const workflow = { file: 'release.yml', job: 'release', commands: 'npm publish', publicationSteps: {} };
const operation = {
	...workflow,
	file: 'docs.yml',
	name: decodeSync(configuredOperation, 'docs'),
	needs: ['release'],
	publications: [],
};
const internal: SetupChoices = {
	streams: [{
		name: defaultStreamName,
		packages: ['pkg:npm/widget'],
		mustPublish: ['pkg:npm/widget'],
		versionScope: 'per-package',
		publishWhen: 'version-pr-merged',
		versionLands: 'via-direct-commit',
		startFrom: ['action'],
		publicationNeeds: { 'pkg:npm/widget': ['pkg:npm/core'] },
		prepare: { ...workflow, file: 'prepare.yml', job: 'prepare', existingTriggers: 'replace-with-dispatch' },
		release: { ...workflow, existingTriggers: 'keep-and-block-conflicts' },
		operations: [{ ...operation, existingTriggers: 'keep-and-report' }],
	}],
};
const readable: ReadableSetupChoices = {
	streams: [{
		name: 'main',
		packages: ['pkg:npm/widget'],
		versionScope: 'per-package',
		mustPublish: ['pkg:npm/widget'],
		publishWhen: 'version-pr-merged',
		startFrom: ['action'],
		versionLands: 'via-direct-commit',
		publicationNeeds: { 'pkg:npm/widget': ['pkg:npm/core'] },
		prepare: { ...workflow, file: 'prepare.yml', job: 'prepare', existingTriggers: 'replace-with-dispatch' },
		release: { ...workflow, existingTriggers: 'keep-and-block-conflicts' },
		operations: [{ ...operation, existingTriggers: 'keep-and-report' }],
	}],
};
const legacy = {
	streams: [{
		name: 'main',
		packages: ['pkg:npm/widget'],
		required: ['pkg:npm/widget'],
		versioning: 'independent',
		approval: 'merge',
		bump: 'commit',
		start: ['action'],
		needs: { 'pkg:npm/widget': ['pkg:npm/core'] },
		prepare: { ...workflow, file: 'prepare.yml', job: 'prepare', triggers: 'dispatchOnly' },
		release: { ...workflow, triggers: 'preserve' },
		operations: [{ ...operation, triggers: 'review' }],
	}],
};

test('setup choices decode from the readable names and encode back to them', () => {
	expect(decodeSync(setupChoicesReadableCodec, readable)).toEqual(internal);
	expect(encodeSync(setupChoicesReadableCodec, internal)).toEqual(readable);
	expect(decodeSync(setupChoicesInputCodec, readable)).toEqual({ choices: internal, deprecatedKeys: [] });
	expect(encodeSync(setupChoicesInputCodec, { choices: internal, deprecatedKeys: [] })).toEqual(readable);
});

test('the internal and the encoded setup choices declare only the readable names', () => {
	expectTypeOf<SetupChoices>().toExtend<ReadableSetupChoices>();
	expectTypeOf<SetupChoices>().toExtend<NonNullable<Encoded<typeof setupPreviewRequest>['choices']>>();
	expectTypeOf<SetupChoices>().toExtend<NonNullable<Encoded<typeof setupApplyRequest>['choices']>>();
	const parsed = safeDecode(setupChoicesReadableCodec, legacy);
	expect(parsed.success).toBe(false);
	expect(parsed.error ? schemaIssues(parsed.error).map(issue => [issue.path.join('.'), issue.message]) : []).toEqual([
		['streams.0.versionScope', 'Missing key'],
		['streams.0.mustPublish', 'Missing key'],
		['streams.0.prepare', 'Unrecognized key: "triggers"'],
		['streams.0.release', 'Unrecognized key: "triggers"'],
		['streams.0.operations.0', 'Unrecognized key: "triggers"'],
	]);
});

test('setup choices with the earlier names decode as deprecated aliases and warn about each name', () => {
	const decoded = decodeSync(setupChoicesInputCodec, legacy);
	expect(decoded.choices).toEqual(internal);
	expect(encodeSync(setupChoicesReadableCodec, decoded.choices)).toEqual(readable);
	expect(deprecatedSetupChoiceWarnings('--choices choices.json', decoded.deprecatedKeys)).toEqual([
		'--choices choices.json: streams[0].versioning is deprecated. Use streams[0].versionScope.',
		'--choices choices.json: streams[0].approval is deprecated. Use streams[0].publishWhen.',
		'--choices choices.json: streams[0].start is deprecated. Use streams[0].startFrom.',
		'--choices choices.json: streams[0].bump is deprecated. Use streams[0].versionLands.',
		'--choices choices.json: streams[0].required is deprecated. Use streams[0].mustPublish.',
		'--choices choices.json: streams[0].needs is deprecated. Use streams[0].publicationNeeds.',
		'--choices choices.json: streams[0].prepare.triggers is deprecated. Use streams[0].prepare.existingTriggers.',
		'--choices choices.json: streams[0].release.triggers is deprecated. Use streams[0].release.existingTriggers.',
		'--choices choices.json: streams[0].operations[0].triggers is deprecated. Use streams[0].operations[0].existingTriggers.',
	]);
});

test('a readable setup choice wins over its earlier name, and a missing scope is refused', () => {
	const [stream] = readable.streams;
	if (!stream) throw new Error('stream expected');
	const both = { streams: [{ ...stream, versioning: 'workspace', required: [], approval: 'push', needs: {} }] };
	expect(decodeSync(setupChoicesInputCodec, both).choices).toEqual(internal);
	const { versionScope: _scope, ...unscoped } = stream;
	const parsed = safeDecode(setupChoicesInputCodec, { streams: [unscoped] });
	expect(parsed.success).toBe(false);
	expect(parsed.error ? schemaIssues(parsed.error).map(issue => issue.message) : []).toContain(
		'Missing key: versionScope',
	);
});

test('setup choices keep only the start origins that setup configures', () => {
	const [stream] = readable.streams;
	if (!stream) throw new Error('stream expected');
	const decoded = decodeSync(setupChoicesReadableCodec, {
		streams: [{ ...stream, startFrom: ['dashboard', 'action', 'cli'] }],
	});
	expect(decoded.streams[0]?.startFrom).toEqual(['action']);
	expect(
		decodeSync(setupChoicesReadableCodec, { streams: [{ ...stream, startFrom: ['cli'] }] }).streams[0]?.startFrom,
	).toEqual([]);
});

test('a stored setup edit with a tagged, binary-building preparation workflow loads without those fields', () => {
	const preparation: SetupPreparationWorkflow = {
		file: 'prepare.yml',
		existingTriggers: 'keep-and-report',
		commands: '',
		publicationSteps: {},
	};
	const edit = decodeSetupEditV1({
		repositoryId: 1,
		number: 2,
		head: 'a'.repeat(40),
		body: '',
		due: 0,
		choices: {
			streams: [{
				name: defaultStreamName,
				packages: [],
				mustPublish: [],
				versioning: 'workspace',
				prepare: {
					file: 'prepare.yml',
					triggers: 'review',
					commands: '',
					publicationSteps: {},
					tagPrefix: 'v',
					binaries: { builds: [], targets: [] },
				},
			}],
		},
	});
	expect(edit.choices.streams[0]?.prepare).toEqual(preparation);
	expect(edit.choices.streams[0]?.versionScope).toBe('one-for-stream');
});

test('a pending setup edit is stored with the readable choice names and reads back unchanged', () => {
	const edit = {
		repositoryId: 1,
		number: 2,
		head: 'a'.repeat(40),
		body: '',
		due: 0,
		choices: {
			streams: [{
				name: defaultStreamName,
				packages: ['pkg:npm/widget'],
				mustPublish: ['pkg:npm/widget'],
				versionScope: 'per-package' as const,
				publishWhen: 'version-pr-merged' as const,
				startFrom: ['action' as const],
				versionLands: 'via-direct-commit' as const,
			}],
		},
	};
	const stored = JSON.stringify(encodeSetupEditForStorage(edit));
	expect(stored).not.toMatch(/"(?:versioning|approval|start|bump|triggers)":/);
	expect(stored).toContain('"versionScope":"per-package"');
	expect(decodeSetupEditV1(JSON.parse(stored))).toEqual(edit);
});
