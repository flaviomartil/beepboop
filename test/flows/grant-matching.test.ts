import { expect, test } from 'bun:test';
import { allowsRun, coversBinding, secretAliases } from '@/credentials/grant.ts';
import type { Grant } from '@/domain/credential-grants.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';

const runtime: Grant = {
	delivery: 'runtime',
	id: 'grant-1',
	alias: 'npm-token',
	repositoryId: 42,
	repository: 'octo/widget',
	operation: releaseOperation,
	workflow: 'release.yml',
	ref: 'refs/tags/v*',
	environment: 'release',
};
const secret: Grant = {
	delivery: 'environment',
	id: 'grant-2',
	alias: 'cargo-token',
	repositoryId: 42,
	repository: 'octo/widget',
	operation: releaseOperation,
	workflow: 'release.yml',
	ref: 'refs/tags/v*',
	environment: 'release',
	secretName: 'CARGO_TOKEN',
};
const run = {
	repository: 'octo/widget',
	ref: 'refs/tags/v1.2.0',
	workflowRef: 'octo/widget/.github/workflows/release.yml@refs/tags/v1.2.0',
	deploymentEnvironment: 'release',
};

test('a runtime grant allows only the run of its workflow, ref, environment and operation', () => {
	expect(allowsRun(runtime, releaseOperation, run)).toBe(true);
	expect(allowsRun(runtime, prepareOperation, run)).toBe(false);
	expect(allowsRun(runtime, releaseOperation, { ...run, repository: 'octo/gadget' })).toBe(false);
	expect(allowsRun(runtime, releaseOperation, {
		...run,
		ref: 'refs/heads/main',
		workflowRef: 'octo/widget/.github/workflows/release.yml@refs/heads/main',
	})).toBe(false);
	expect(allowsRun(runtime, releaseOperation, { ...run, deploymentEnvironment: 'staging' })).toBe(false);
	expect(allowsRun(runtime, releaseOperation, { ...run, deploymentEnvironment: null })).toBe(false);
	expect(allowsRun(runtime, releaseOperation, {
		...run,
		workflowRef: 'octo/widget/.github/workflows/other.yml@refs/tags/v1.2.0',
	})).toBe(false);
	expect(allowsRun(secret, releaseOperation, run)).toBe(false);
	const { environment: _environment, ...unscoped } = runtime;
	expect(allowsRun(unscoped, releaseOperation, { ...run, deploymentEnvironment: null })).toBe(true);
});

test('runtime grants cover a stream when one grant matches one of its workflow bindings', () => {
	const binding = { operation: releaseOperation, file: 'release.yml', ref: 'refs/tags/v1.0.0' };
	expect(coversBinding([runtime], [binding], 'octo/widget')).toBe(true);
	expect(coversBinding([runtime], [{ ...binding, file: 'publish.yml' }, binding], 'octo/widget')).toBe(true);
	expect(coversBinding([runtime], [{ ...binding, file: 'publish.yml' }], 'octo/widget')).toBe(false);
	expect(coversBinding([runtime], [{ ...binding, operation: prepareOperation }], 'octo/widget')).toBe(false);
	expect(coversBinding([runtime], [binding], 'octo/gadget')).toBe(false);
	expect(coversBinding([runtime], [{ ...binding, ref: 'refs/heads/main' }], 'octo/widget')).toBe(false);
	expect(coversBinding([secret], [binding], 'octo/widget')).toBe(false);
	expect(coversBinding([], [binding], 'octo/widget')).toBe(false);
});

test('secret aliases name the GitHub secret grants of a workflow whose secret it reads', () => {
	expect(secretAliases([runtime, secret], 'release.yml', ['CARGO_TOKEN'])).toEqual(['cargo-token']);
	expect(secretAliases([runtime, secret], 'release.yml', ['NPM_TOKEN'])).toEqual([]);
	expect(secretAliases([runtime, secret], 'publish.yml', ['CARGO_TOKEN'])).toEqual([]);
	const repository: Grant = {
		delivery: 'repository',
		id: 'grant-3',
		alias: 'registry-token',
		repositoryId: 42,
		repository: 'octo/widget',
		operation: releaseOperation,
		workflow: 'release.yml',
		ref: 'refs/tags/v*',
		secretName: 'REGISTRY_TOKEN',
	};
	expect(secretAliases([repository, runtime, secret], 'release.yml', ['CARGO_TOKEN', 'REGISTRY_TOKEN'])).toEqual([
		'registry-token',
		'cargo-token',
	]);
});
