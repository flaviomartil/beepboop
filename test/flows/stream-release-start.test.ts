import { expect, test } from 'bun:test';
import { configuredOperationNamed } from '@root/test/support/actions.ts';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { startsReleases } from '@/domain/repository-release-view.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';
import { workflowChoices } from '@/server/views/workflows.ts';

test('only a stream that releases or prepares starts a release', () => {
	expect(startsReleases({ kind: 'releases', summary: '' })).toBe(true);
	expect(startsReleases({ kind: 'prepares', summary: '', lands: 'via-version-pr', through: 'manifests' })).toBe(true);
	expect(startsReleases({ kind: 'observes', summary: '' })).toBe(false);
	expect(startsReleases({ kind: 'unpublishable', summary: '' })).toBe(false);
	expect(startsReleases(undefined)).toBe(false);
});

test('workflow choices list every operation of each stream with its binding', () => {
	const configuration = decodeSync(configurationSchema, {
		managers: ['workflow'],
		streams: {
			main: {
				prepare: { workflow: { file: 'prepare.yml' } },
				release: { workflow: { file: 'release.yml', ref: 'stable' } },
				workflows: { build: { file: 'build.yml', mode: 'observe' } },
			},
		},
	});
	const repository: RepositoryRecord = {
		access: { kind: 'active' },
		id: 1,
		name: 'octo/widget',
		defaultBranch: 'main',
		sha: 'a'.repeat(40),
		configuration,
		presetShas: {},
		inventory: { packages: [], workflows: [], managers: ['workflow'], diagnostics: [], publicationOrder: [] },
		diagnostics: [],
		updatedAt: 0,
	};
	expect(workflowChoices(repository).map(({ operation, file, ref, mode }) => ({ operation, file, ref, mode })))
		.toEqual([
			{ operation: configuredOperationNamed('build'), file: 'build.yml', ref: 'main', mode: 'observe' },
			{ operation: prepareOperation, file: 'prepare.yml', ref: 'main', mode: 'dispatch' },
			{ operation: releaseOperation, file: 'release.yml', ref: 'stable', mode: 'dispatch' },
		]);
	expect(workflowChoices({ ...repository, configuration: undefined })).toEqual([]);
});
