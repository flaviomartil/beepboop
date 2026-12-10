import { expect, test } from 'bun:test';
import { cratesPublishingJobs, traversalFailureMessage } from '@/discovery/domain/workflow-analysis/publishing-jobs.ts';
import type { Snapshot } from '@/domain/inventory.ts';

const snapshot = (files: Record<string, string>): Snapshot => ({
	repository: { id: 1, name: 'octo/widget', defaultBranch: 'main' },
	sha: 'a'.repeat(40),
	files,
	paths: Object.keys(files),
	tags: [],
});

const caller = (uses: string) => `on: push\njobs:\n  call:\n    uses: ${uses}\n`;

test.each([
	{
		uses: './.github/workflows/release.yml',
		failure: { kind: 'cycle-or-limit', trail: ['release.yml', 'release.yml'] },
		message: 'Reusable workflow traversal cannot inspect release.yml → release.yml (cycle or limit).',
	},
	{
		uses: './.github/workflows/missing.yml',
		failure: { kind: 'missing', file: 'missing.yml' },
		message: 'Reusable workflow missing.yml is missing from the inspected revision.',
	},
	{
		uses: 'other/tools/.github/workflows/publish.yml@main',
		failure: { kind: 'foreign', uses: 'other/tools/.github/workflows/publish.yml@main' },
		message:
			'Cannot inspect reusable workflow other/tools/.github/workflows/publish.yml@main from this repository revision.',
	},
])(
	'a crate publisher search reports a reusable workflow it cannot follow ($failure.kind)',
	({ uses, failure, message }) => {
		const found = cratesPublishingJobs(snapshot({ '.github/workflows/release.yml': caller(uses) }), 'release.yml');
		expect(found.jobs).toEqual([]);
		expect(found.failures).toEqual([failure]);
		expect(found.failures.map(traversalFailureMessage)).toEqual([message]);
	},
);
