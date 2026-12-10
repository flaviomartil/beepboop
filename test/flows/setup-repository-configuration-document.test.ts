import { expect, test } from 'bun:test';
import { licenseText, npmManifest, publishWorkflow } from '@root/test/support/repositories.ts';
import { resolvedRepositoryConfiguration } from '@root/test/support/setup.ts';
import { streamName } from '@root/test/support/streams.ts';
import { Effect, Exit } from 'effect';
import { discover } from '@/discovery/domain/discover.ts';
import { configurationPath } from '@/domain/configuration/path.ts';
import type { Snapshot } from '@/domain/inventory.ts';
import { previewSetup } from '@/setup/draft.ts';
import { readRepositoryConfigurationDocumentAsWritten } from '@/setup/repository-configuration-document.ts';

const configurationWithEarlierNames = {
	$schema: 'https://beepboop.kjanat.dev/schema/v1.json',
	managers: ['npm', 'workflow'],
	streams: {
		main: {
			packages: ['pkg:npm/widget'],
			versioning: 'independent',
			required: ['pkg:npm/widget'],
			credentials: ['npm-token'],
			prepare: { strategy: 'managed', bump: 'commit' },
			release: { approval: 'merge', workflow: { file: 'publish.yml', publications: ['pkg:npm/widget'] } },
		},
	},
};

function widgetSnapshot(configuration: unknown): Snapshot {
	const files: Record<string, string> = {
		'package.json': npmManifest('widget', '1.0.0'),
		'README.md': '# widget\n',
		LICENSE: licenseText,
		'.github/workflows/publish.yml': publishWorkflow,
		[configurationPath]: `${JSON.stringify(configuration, null, '\t')}\n`,
	};
	return {
		repository: { id: 1, name: 'octo/widget', defaultBranch: 'main' },
		sha: 'a'.repeat(40),
		files,
		paths: Object.keys(files),
	};
}

test('setup reads the repository configuration file with readable names in the order the file lists them', async () => {
	const written = await Effect.runPromise(
		readRepositoryConfigurationDocumentAsWritten(widgetSnapshot(configurationWithEarlierNames)),
	);
	const stream = written.streams?.main;
	expect(stream?.release?.publishWhen).toBe('version-pr-merged');
	expect(stream?.prepare?.versionLands).toBe('via-direct-commit');
	expect(stream?.mustPublish).toEqual(['pkg:npm/widget']);
	expect(Object.keys(stream ?? {})).toEqual([
		'packages',
		'versionScope',
		'mustPublish',
		'credentials',
		'prepare',
		'release',
	]);
	expect(stream?.versionScope).toBe('per-package');
});

test('setup refuses a repository configuration file whose stated field has the wrong type', async () => {
	const exit = await Effect.runPromiseExit(
		readRepositoryConfigurationDocumentAsWritten(widgetSnapshot({ streams: { main: { packages: 'pkg:npm/widget' } } })),
	);
	expect(Exit.isFailure(exit)).toBe(true);
});

test('setup writes the chosen settings under their readable names over a file with the earlier names', async () => {
	const snapshot = widgetSnapshot(configurationWithEarlierNames);
	const plan = await Effect.runPromise(previewSetup(
		snapshot,
		discover(snapshot),
		{
			streams: [{
				name: streamName('main'),
				packages: ['pkg:npm/widget'],
				mustPublish: ['pkg:npm/widget'],
				versionScope: 'one-for-stream',
				publishWhen: 'version-commit-pushed',
				versionLands: 'via-version-pr',
				startFrom: ['action'],
				release: { file: 'publish.yml', existingTriggers: 'replace-with-dispatch', commands: '', publicationSteps: {} },
			}],
		},
		{ head: null },
		await resolvedRepositoryConfiguration(snapshot),
	));
	const edit = plan.edits.find(entry => entry.path === configurationPath);
	const proposed: unknown = JSON.parse(edit?.after ?? '{}');
	expect(proposed).toMatchObject({
		streams: {
			main: {
				versionScope: 'one-for-stream',
				mustPublish: ['pkg:npm/widget'],
				prepare: { versionLands: 'via-version-pr' },
				release: {
					publishWhen: 'version-commit-pushed',
					workflow: { setup: { existingTriggers: 'replace-with-dispatch' } },
				},
				startFrom: [{ via: 'action', workflow: 'start-release.yml' }],
			},
		},
	});
	const main = JSON.stringify(proposed);
	for (const earlier of ['"versioning"', '"required"', '"approval"', '"bump"', '"start"', '"triggers"']) {
		expect(main).not.toContain(earlier);
	}
});
