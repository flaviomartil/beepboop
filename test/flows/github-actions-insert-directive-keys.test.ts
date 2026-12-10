import { expect, test } from 'bun:test';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { commitAll, materialize } from '@root/test/support/actions.ts';
import { Effect, Exit, Result } from 'effect';
import { discover } from '@/discovery/domain/discover.ts';
import { workflowDiscoverer } from '@/discovery/domain/managers/workflow.ts';
import { actionBindings, workflowDocuments } from '@/discovery/domain/release-graph/calls.ts';
import { workflowModels } from '@/discovery/domain/release-graph/workflows.ts';
import { checkJobs } from '@/discovery/domain/workflow-analysis/deployment-jobs.ts';
import { workflowJobs } from '@/discovery/domain/workflow-analysis/job-gate.ts';
import { workflowEvidence } from '@/discovery/domain/workflow-analysis/workflow-evidence.ts';
import { usedActions } from '@/discovery/domain/workflow-analysis/workflow-references.ts';
import { buildSnapshot } from '@/discovery/snapshot/builder.ts';
import type { Snapshot } from '@/domain/inventory.ts';
import { githubActionsYaml, yaml } from '@/domain/parsing/yaml.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { describeEdits } from '@/setup/changes.ts';
import type { SetupWorkflow } from '@/setup/types.ts';
import { annotatePins } from '@/setup/workflows/actions.ts';
import { integrateReleaseWorkflow, integrateWorkflow, workflowActions } from '@/setup/workflows/integrate.ts';
import { releaseLevel } from '@/tooling/actions/release.ts';

const repeatedInsertDirectiveKeys = [
	'          ${{ insert }}: ${{ fromJSON(vars.first_environment) }}',
	'          "${{insert}}": ${{ fromJSON(vars.second_environment) }}',
];
const insertDirectiveKeyPattern = /\$\{\{ ?insert ?\}\}/g;

function workflowWithRepeatedInsertDirectiveKeys(runner = 'ubuntu-latest'): string {
	return [
		'name: Release',
		'on:',
		'  push:',
		"    tags: ['tool-v*']",
		'jobs:',
		'  publish:',
		`    runs-on: ${runner}`,
		'    environment: registry',
		'    steps:',
		'      - uses: kjanat/beepboop/actions/begin@v1',
		'      - run: npm publish',
		'        env:',
		...repeatedInsertDirectiveKeys,
		'',
	].join('\n');
}

const triageActionWithoutInsertDirectiveKeys = [
	'name: Triage',
	'inputs:',
	'  service:',
	'    required: false',
	'runs:',
	'  using: composite',
	'  steps:',
	'    - uses: kjanat/actions@triage',
	'      with:',
	'        token: ${{ github.token }}',
	'',
].join('\n');
const triageActionWithRepeatedInsertDirectiveKeys = triageActionWithoutInsertDirectiveKeys.replace(
	'      with:\n',
	'      with:\n        ${{ insert }}: ${{ inputs }}\n        ${{ insert }}: ${{ steps.credential.outputs }}\n',
);
const triageActionWithDuplicatedInput = triageActionWithRepeatedInsertDirectiveKeys.replace(
	'inputs:\n',
	'inputs:\n  service:\n    required: true\n',
);

function snapshotOf(files: Record<string, string>): Snapshot {
	return {
		repository: { id: 1, name: 'octo/widget', defaultBranch: 'main' },
		sha: 'a'.repeat(40),
		files,
		paths: Object.keys(files),
	};
}

test('GitHub Actions YAML accepts repeated insert directive keys in every spelling GitHub accepts', () => {
	const source = [
		'env:',
		'  ${{ insert }}: ${{ fromJSON(vars.plain) }}',
		'  "${{ insert }}": ${{ fromJSON(vars.double_quoted) }}',
		"  '${{ insert }}': ${{ fromJSON(vars.single_quoted) }}",
		'  ${{insert}}: ${{ fromJSON(vars.without_spaces) }}',
		'  ${{   insert   }}: ${{ fromJSON(vars.extra_spaces) }}',
		'  NAME: value',
		'',
	].join('\n');
	expect(Result.isSuccess(githubActionsYaml(source))).toBe(true);
	expect(Result.isFailure(yaml(source))).toBe(true);
});

test.each([
	['a repeated plain key', 'NAME'],
	['a repeated insert directive in upper case', '${{ INSERT }}'],
	['a repeated insert directive with text before the expression', '" ${{ insert }}"'],
	['a repeated insert directive with a parameter', '${{ insert parameter }}'],
	['a repeated expression key that is not an insert directive', '${{ matrix.key }}'],
])('GitHub Actions YAML refuses %s', (_, key) => {
	expect(Result.isFailure(githubActionsYaml(`env:\n  ${key}: first\n  ${key}: second\n`))).toBe(true);
});

test('releaseLevel reads action manifests with repeated insert directive keys and refuses duplicated inputs', async () => {
	const { dir, sha: before } = materialize({ 'actions/triage/action.yml': triageActionWithoutInsertDirectiveKeys });
	try {
		writeFileSync(join(dir, 'actions/triage/action.yml'), triageActionWithRepeatedInsertDirectiveKeys);
		const withInsertDirectiveKeys = commitAll(dir, 'Pass inputs through insert directives');
		expect(await Effect.runPromise(releaseLevel(dir, before, withInsertDirectiveKeys))).toBe('patch');

		writeFileSync(join(dir, 'actions/triage/action.yml'), triageActionWithDuplicatedInput);
		const withDuplicatedInput = commitAll(dir, 'Duplicate an input');
		const refused = await Effect.runPromiseExit(releaseLevel(dir, withInsertDirectiveKeys, withDuplicatedInput));
		expect(Exit.isFailure(refused) && String(refused.cause)).toContain('Map keys must be unique');
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
});

test('workflow analysis reads workflows with repeated insert directive keys', () => {
	const workflow = workflowWithRepeatedInsertDirectiveKeys();
	const path = '.github/workflows/release.yml';
	expect(workflowJobs(workflow)).not.toBeUndefined();
	expect(checkJobs(workflow)).toEqual([{ label: 'publish', matrix: false, deploys: true, calls: false }]);
	expect(Result.isSuccess(workflowEvidence('release.yml', workflow))).toBe(true);
	expect(workflowDocuments([[path, workflow]]).map(document => document.path)).toEqual([path]);
	expect(JSON.stringify(workflowDiscoverer.discover(snapshotOf({ [path]: workflow })).diagnostics)).not.toContain(
		'invalid-manifest',
	);
	expect([...workflowActions(workflow)]).toEqual(['begin']);
	expect(annotatePins(workflow).match(insertDirectiveKeyPattern)).toHaveLength(2);
});

test('action analysis reads action manifests with repeated insert directive keys', () => {
	expect(actionBindings(triageActionWithRepeatedInsertDirectiveKeys, {}).definition.using).toBe('composite');
	const snapshot = snapshotOf({ 'actions/triage/action.yml': triageActionWithRepeatedInsertDirectiveKeys });
	expect(usedActions(snapshot, [{ uses: './actions/triage' }])).toEqual(['./actions/triage', 'kjanat/actions@triage']);
	const publishAction = [
		'runs:',
		'  using: composite',
		'  steps:',
		'    - shell: bash',
		'      run: npm publish',
		'      env:',
		...repeatedInsertDirectiveKeys.map(line => line.slice(2)),
		'',
	].join('\n');
	const effects = workflowModels(snapshotOf({
		'package.json': JSON.stringify({ name: 'widget', version: '1.0.0' }),
		'actions/publish/action.yml': publishAction,
		'.github/workflows/release.yml':
			"on: { push: { tags: ['v*'] } }\njobs:\n  publish:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: ./actions/publish\n",
	})).flatMap(model => model.jobs).flatMap(job => job.effects);
	expect(effects.some(effect => effect.kind === 'publish')).toBe(true);
});

test('the snapshot asks for the tags of workflows with repeated insert directive keys', async () => {
	const files: Record<string, string> = {
		'.github/workflows/release.yml': workflowWithRepeatedInsertDirectiveKeys(),
	};
	const requestedTagPrefixes: string[] = [];
	await Effect.runPromise(buildSnapshot({
		repository: { id: 1, name: 'octo/widget', defaultBranch: 'main' },
		sha: 'a'.repeat(40),
		entries: Object.keys(files).map(path => ({ path, type: 'blob', mode: '100644' })),
		read: path => Effect.succeed(files[path] ?? null),
		tags: prefixes => {
			requestedTagPrefixes.push(...prefixes);
			return Effect.succeed([]);
		},
	}));
	expect(requestedTagPrefixes).toContain('tool-v');
});

test('setup describes changes to workflows with repeated insert directive keys', () => {
	const [described] = describeEdits([{
		path: '.github/workflows/release.yml',
		before: workflowWithRepeatedInsertDirectiveKeys(),
		after: workflowWithRepeatedInsertDirectiveKeys('ubuntu-24.04'),
	}]);
	expect(described?.changes.map(change => change.text)).not.toContain('changes the file');
	expect(described?.changes.length).toBeGreaterThan(0);
});

test('setup integrates a shared release workflow with repeated insert directive keys', () => {
	const workflow = [
		'name: Release',
		'on:',
		'  workflow_dispatch:',
		'    inputs:',
		'      beepboop_execution_id: { type: string, required: true }',
		'jobs:',
		'  prepare:',
		"    if: ${{ inputs.beepboop_operation == 'prepare' }}",
		'    runs-on: ubuntu-latest',
		'    steps:',
		'      - run: npm version patch',
		'        env:',
		...repeatedInsertDirectiveKeys,
		'  publish:',
		"    if: ${{ inputs.beepboop_operation == 'release' }}",
		'    runs-on: ubuntu-latest',
		'    steps:',
		'      - run: npm publish',
		'',
	].join('\n');
	const snapshot = snapshotOf({
		'package.json': '{"name":"widget","version":"1.0.0"}\n',
		'.github/workflows/release.yml': workflow,
	});
	const choice: SetupWorkflow = {
		file: 'release.yml',
		existingTriggers: 'keep-and-report',
		commands: '',
		publicationSteps: {},
	};
	const integrated = integrateReleaseWorkflow(
		snapshot,
		defaultStreamName,
		{ ...choice, job: 'prepare', commands: 'npm ci' },
		{ ...choice, job: 'publish', commands: 'npm publish' },
		discover(snapshot).packages,
	);
	if (Result.isFailure(integrated)) throw integrated.failure;
	expect(integrated.success.blockers).toEqual([]);
	expect(integrated.success.content).not.toBe(workflow);
	expect(integrated.success.content).toContain('beepboop_operation');
	expect(integrated.success.content.match(insertDirectiveKeyPattern)).toHaveLength(2);
});

test('setup leaves a workflow unchanged when it needs to remove a step with repeated inserts', () => {
	const path = '.github/workflows/release.yml';
	const workflow = workflowWithRepeatedInsertDirectiveKeys().replace(
		'      - run: npm publish',
		'      - id: beepboop_binaries\n        run: npm publish',
	);
	const result = integrateWorkflow(
		snapshotOf({ [path]: workflow }),
		defaultStreamName,
		releaseOperation,
		{ file: 'release.yml', existingTriggers: 'replace-with-dispatch', commands: '', publicationSteps: {} },
		[],
	);
	if (Result.isFailure(result)) throw result.failure;
	expect(result.success.content).toBe(workflow);
	expect(result.success.blockers).toContain(
		'release.yml: job publish repeats the ${{ insert }} key in a step that setup must change; change that step by hand',
	);
});
