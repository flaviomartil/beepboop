import { expect, test } from 'bun:test';
import {
	handWrittenReleaseWorkflowBeginningPromote,
	handWrittenReleaseWorkflowBeginningRelease,
} from '@root/test/support/begin-operation-workflows.ts';
import {
	deprecatedBeginOperationChanges,
	editOnlyMigratesBeginOperationFromPromoteToRelease,
	editsMigratingBeginOperationFromPromoteToRelease,
	migrateBeginOperationFromPromoteToReleaseInSource,
	setupEditsWithBeginOperationMigratedFromPromoteToRelease,
	workflowsBeginningPromoteWithoutWorkflowAccessDiagnostics,
} from '@/setup/workflows/begin-operation-promote-to-release-migration.ts';

const noStreamConfiguresPromote: ReadonlySet<string> = new Set();

function migrated(source: string, streams: ReadonlySet<string> = noStreamConfiguresPromote): string | undefined {
	const migration = migrateBeginOperationFromPromoteToReleaseInSource('workflow', source, streams);
	return migration.kind === 'begin-operation-renamed-from-promote-to-release' ? migration.migratedSource : undefined;
}
function beginStep(uses: string, inputs: string): string {
	return `on: workflow_dispatch\njobs:\n  release:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ${uses}\n        with: ${inputs}\n`;
}

test('the begin operation promote becomes release and every other byte of the workflow stays', () => {
	expect(migrated(handWrittenReleaseWorkflowBeginningPromote)).toBe(handWrittenReleaseWorkflowBeginningRelease);
});

test.each([
	['a flow mapping', '{ execution-id: "${{ inputs.beepboop_execution_id }}", operation: promote }'],
	['a double-quoted operation', '{ operation: "promote" }'],
	['a single-quoted operation', "{ operation: 'promote' }"],
])('the begin operation in %s becomes release in the same spelling', (_case, inputs) => {
	const source = beginStep('kjanat/beepboop/actions/begin@v1', inputs);
	expect(migrated(source)).toBe(source.replace('promote', 'release'));
});

test.each([
	'kjanat/beepboop/actions/begin@v1',
	'kjanat/beepboop/actions/begin@de0a42f21f0feeeba862a319de154ed993d62544 # v1.15.1',
	'kjanat/beepboop/actions/begin@main',
])('a begin step that uses %s is migrated', uses => {
	const source = beginStep(uses, '{ operation: promote }');
	expect(migrated(source)).toBe(source.replace('operation: promote', 'operation: release'));
});

test('every begin step of every job is migrated', () => {
	const source = `${
		beginStep('kjanat/beepboop/actions/begin@v1', '{ operation: promote }')
	}  mirror:\n    runs-on: ubuntu-latest\n    steps:\n      - run: echo mirror\n      - uses: kjanat/beepboop/actions/begin@v1\n        with:\n          operation: promote\n`;
	expect(migrated(source)).toBe(source.replaceAll('operation: promote', 'operation: release'));
});

test('a begin step with repeated inserts requires a manual change while ordinary steps migrate', () => {
	const path = '.github/workflows/release.yml';
	const repeated = [
		beginStep('kjanat/beepboop/actions/begin@v1', '{ operation: promote }').trimEnd(),
		'        env:',
		'          ${{ insert }}: ${{ fromJSON(vars.first_env) }}',
		'          ${{ insert }}: ${{ fromJSON(vars.second_env) }}',
		'',
	].join('\n');
	const ordinary = '      - uses: kjanat/beepboop/actions/begin@v1\n        with: { operation: promote }\n';
	const mixed = repeated + ordinary;
	const expected = repeated + ordinary.replace('operation: promote', 'operation: release');
	const message =
		'actions/begin steps with repeated ${{ insert }} keys need a manual operation change from promote to release.';
	expect(migrated(repeated)).toBeUndefined();
	expect(migrated(mixed)).toBe(expected);
	const edit = { path, before: mixed, after: expected };
	expect(deprecatedBeginOperationChanges({ [path]: mixed }, noStreamConfiguresPromote)).toEqual({
		workflows: [edit],
		manualChanges: [{
			code: 'deprecated-begin-operation',
			severity: 'warning',
			subject: { kind: 'file', path },
			message: `${path}: ${message}`,
		}],
	});
	expect(
		setupEditsWithBeginOperationMigratedFromPromoteToRelease([], { [path]: mixed }, noStreamConfiguresPromote, {
			kind: 'granted',
		}).notes,
	).toContain(`release.yml: ${message}`);
});

test.each([
	['another Beepboop action', beginStep('kjanat/beepboop/actions/token@v1', '{ operation: promote }')],
	['a local begin action', beginStep('./actions/begin', '{ operation: promote }')],
	['a begin step without a ref', beginStep('kjanat/beepboop/actions/begin', '{ operation: promote }')],
	['the release operation', beginStep('kjanat/beepboop/actions/begin@v1', '{ operation: release }')],
	[
		'an operation expression',
		beginStep('kjanat/beepboop/actions/begin@v1', '{ operation: "${{ inputs.operation }}" }'),
	],
	['an escaped promote spelling', beginStep('kjanat/beepboop/actions/begin@v1', '{ operation: "pr\\x6fmote" }')],
	[
		'inputs from an alias',
		`x: &inputs { operation: promote }\n${beginStep('kjanat/beepboop/actions/begin@v1', '*inputs')}`,
	],
	['a begin step without inputs', 'jobs:\n  release:\n    steps:\n      - uses: kjanat/beepboop/actions/begin@v1\n'],
	['a job without steps', 'jobs:\n  release:\n    uses: ./.github/workflows/publish.yml\n'],
	['a step that is not a mapping', 'jobs:\n  release:\n    steps:\n      - kjanat/beepboop/actions/begin@v1\n'],
	['a workflow without jobs', 'on: workflow_dispatch\n'],
	['invalid YAML', 'jobs: [\n'],
])('a workflow with %s is left unchanged', (_case, source) => {
	expect(migrateBeginOperationFromPromoteToReleaseInSource('workflow', source, noStreamConfiguresPromote)).toEqual({
		kind: 'no-begin-step-with-promote-operation',
	});
});

test.each([
	['its stream named literally', '{ stream: tool, operation: promote }', 'tool'],
	['the default stream main', '{ operation: promote }', 'main'],
	[
		'a stream expression while any stream configures promote',
		'{ stream: "${{ inputs.stream }}", operation: promote }',
		'tool',
	],
])('a begin step keeps the operation promote that %s configures as a workflow', (_case, inputs, stream) => {
	const source = beginStep('kjanat/beepboop/actions/begin@v1', inputs);
	expect(migrated(source, new Set([stream]))).toBeUndefined();
});

test('a begin step of a stream without a promote workflow is migrated while another stream configures one', () => {
	const source = beginStep('kjanat/beepboop/actions/begin@v1', '{ stream: main, operation: promote }');
	expect(migrated(source, new Set(['tool']))).toBe(source.replace('promote', 'release'));
});

test('an edit is a begin operation migration only when its after is the migration of its before', () => {
	const after = handWrittenReleaseWorkflowBeginningRelease;
	const path = '.github/workflows/release.yml';
	expect(
		editOnlyMigratesBeginOperationFromPromoteToRelease({
			path,
			before: handWrittenReleaseWorkflowBeginningPromote,
			after,
		}),
	).toBe(
		true,
	);
	expect(
		editOnlyMigratesBeginOperationFromPromoteToRelease({
			path,
			before: handWrittenReleaseWorkflowBeginningPromote,
			after: after.replace('cargo test', 'cargo test --locked'),
		}),
	).toBe(false);
	expect(editOnlyMigratesBeginOperationFromPromoteToRelease({ path, before: after, after })).toBe(false);
	expect(
		editOnlyMigratesBeginOperationFromPromoteToRelease({
			path: 'release.yml',
			before: handWrittenReleaseWorkflowBeginningPromote,
			after,
		}),
	).toBe(false);
	expect(
		editOnlyMigratesBeginOperationFromPromoteToRelease({
			path: '.github/actions/register/action.yml',
			before: promoteCompositeAction,
			after: releaseCompositeAction,
		}),
	).toBe(true);
});

const promoteCompositeAction =
	'name: Register\nruns:\n  using: composite\n  steps:\n    # registers the release\n    - uses: kjanat/beepboop/actions/begin@v1\n      with: { stream: main, operation: promote }\n    - run: echo registered\n      shell: bash\n';
const releaseCompositeAction = promoteCompositeAction.replace('operation: promote', 'operation: release');

test('a composite action step that begins promote becomes release and the rest of the action stays', () => {
	expect(migrateBeginOperationFromPromoteToReleaseInSource('composite-action', promoteCompositeAction, new Set()))
		.toEqual({ kind: 'begin-operation-renamed-from-promote-to-release', migratedSource: releaseCompositeAction });
});

test.each([
	['a configured promote workflow of its stream', promoteCompositeAction, new Set(['main'])],
	['no runs', 'name: Register\n', new Set<string>()],
	['runs without steps', 'name: Register\nruns:\n  using: node24\n  main: index.js\n', new Set<string>()],
	['steps outside runs', beginStep('kjanat/beepboop/actions/begin@v1', '{ operation: promote }'), new Set<string>()],
])('a composite action with %s is left unchanged', (_case, source, streams) => {
	expect(migrateBeginOperationFromPromoteToReleaseInSource('composite-action', source, streams)).toEqual({
		kind: 'no-begin-step-with-promote-operation',
	});
});

const promoteWorkflow = beginStep('kjanat/beepboop/actions/begin@v1', '{ operation: promote }');
const releaseWorkflow = promoteWorkflow.replace('promote', 'release');
const configurationEdit = { path: '.github/beepboop.json', before: '{}\n', after: '{ "streams": {} }\n' };

test('workflow files directly under .github/workflows and composite actions under .github/actions are migrated', () => {
	const files = {
		'.github/workflows/release.yml': promoteWorkflow,
		'.github/workflows/mirror.yaml': promoteWorkflow,
		'.github/workflows/nested/release.yml': promoteWorkflow,
		'.github/actions/register/action.yml': promoteCompositeAction,
		'.github/actions/nested/register/action.yaml': promoteCompositeAction,
		'.github/actions/register/steps.yml': promoteCompositeAction,
		'.github/actions/jobs/action.yml': promoteWorkflow,
		'action.yml': promoteCompositeAction,
		'release.yml': promoteWorkflow,
	};
	expect(editsMigratingBeginOperationFromPromoteToRelease([], files, noStreamConfiguresPromote)).toEqual([
		{
			path: '.github/actions/nested/register/action.yaml',
			before: promoteCompositeAction,
			after: releaseCompositeAction,
		},
		{ path: '.github/actions/register/action.yml', before: promoteCompositeAction, after: releaseCompositeAction },
		{ path: '.github/workflows/mirror.yaml', before: promoteWorkflow, after: releaseWorkflow },
		{ path: '.github/workflows/release.yml', before: promoteWorkflow, after: releaseWorkflow },
	]);
});

test('setup edits gain the migrated workflows and a note for each when workflow access is granted', () => {
	const files = {
		'.github/beepboop.json': '{}\n',
		'.github/workflows/release.yml': promoteWorkflow,
		'.github/workflows/ci.yml': 'on: push\njobs: {}\n',
	};
	const migratedEdit = { path: '.github/workflows/release.yml', before: promoteWorkflow, after: releaseWorkflow };
	expect(
		setupEditsWithBeginOperationMigratedFromPromoteToRelease([configurationEdit], files, noStreamConfiguresPromote, {
			kind: 'granted',
		}),
	).toEqual({
		edits: [configurationEdit, migratedEdit],
		notes: ['release.yml: the setup PR renames the operation of actions/begin from promote to release.'],
		migratedEdits: [migratedEdit],
	});
});

test('a workflow that the setup plan already edits is migrated from the planned content', () => {
	const files = { '.github/workflows/release.yml': promoteWorkflow };
	const planned = promoteWorkflow.replace('ubuntu-latest', 'ubuntu-26.04');
	const planEdit = { path: '.github/workflows/release.yml', before: promoteWorkflow, after: planned };
	const migratedEdit = { ...planEdit, after: planned.replace('promote', 'release') };
	expect(
		setupEditsWithBeginOperationMigratedFromPromoteToRelease([planEdit], files, noStreamConfiguresPromote, {
			kind: 'granted',
		}).edits,
	).toEqual([migratedEdit]);
});

test('setup edits leave the workflows out and name them with the missing permission without workflow access', () => {
	const files = {
		'.github/workflows/release.yml': promoteWorkflow,
		'.github/workflows/mirror.yml': promoteWorkflow,
		'.github/actions/register/action.yml': promoteCompositeAction,
	};
	const compositeEdit = {
		path: '.github/actions/register/action.yml',
		before: promoteCompositeAction,
		after: releaseCompositeAction,
	};
	expect(
		setupEditsWithBeginOperationMigratedFromPromoteToRelease([configurationEdit], files, noStreamConfiguresPromote, {
			kind: 'missing',
			appPage: 'https://github.com/apps/beepboop',
		}),
	).toEqual({
		edits: [configurationEdit, compositeEdit],
		notes: [
			'.github/actions/register/action.yml: the setup PR renames the operation of actions/begin from promote to release.',
			'The actions/begin steps of mirror.yml, release.yml begin the operation promote. The setup PR renames it to release once the GitHub App installation has Workflows: write permission. Update permissions for https://github.com/apps/beepboop and approve the installation update.',
		],
		migratedEdits: [compositeEdit],
	});
});

test('setup edits stay as planned when no workflow begins promote', () => {
	const files = { '.github/workflows/release.yml': releaseWorkflow };
	expect(
		setupEditsWithBeginOperationMigratedFromPromoteToRelease([configurationEdit], files, noStreamConfiguresPromote, {
			kind: 'missing',
			appPage: 'https://github.com/apps/beepboop',
		}),
	).toEqual({ edits: [configurationEdit], notes: [], migratedEdits: [] });
});

test('each workflow that begins promote gets a warning naming it and the missing permission', () => {
	const files = {
		'.github/workflows/release.yml': promoteWorkflow,
		'.github/workflows/ci.yml': releaseWorkflow,
		'.github/actions/register/action.yml': promoteCompositeAction,
	};
	const appPage = 'https://github.com/apps/beepboop';
	expect(
		workflowsBeginningPromoteWithoutWorkflowAccessDiagnostics(
			deprecatedBeginOperationChanges(files, noStreamConfiguresPromote).workflows,
			appPage,
		),
	).toEqual([
		{
			code: 'deprecated-begin-operation',
			severity: 'warning',
			subject: { kind: 'file', path: '.github/workflows/release.yml' },
			message:
				'.github/workflows/release.yml: actions/begin begins the deprecated operation promote. Beepboop renames it to release once the GitHub App installation has Workflows: write permission. Update permissions for https://github.com/apps/beepboop and approve the installation update.',
		},
	]);
	expect(deprecatedBeginOperationChanges(files, new Set(['main']))).toEqual({ workflows: [], manualChanges: [] });
});
