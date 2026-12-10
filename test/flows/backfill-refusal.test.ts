import { expect, test } from 'bun:test';
import { backfillRefusal, backfillRefusalMessage } from '@/domain/configuration/backfill.ts';
import { parseOperation, prepareOperation, releaseOperation } from '@/domain/release-operation.ts';

const docs = parseOperation('docs');
if (docs === undefined) throw new Error('docs is a configured operation name');

test('a backfill is refused for a reserved or disabled operation and for a workflow off the default branch', () => {
	expect(backfillRefusal(releaseOperation, { backfill: true }, 'main')).toEqual({
		kind: 'operation-not-enabled-for-backfills',
		operation: releaseOperation,
	});
	expect(backfillRefusal(docs, { backfill: false }, 'main')).toEqual({
		kind: 'operation-not-enabled-for-backfills',
		operation: docs,
	});
	expect(backfillRefusal(docs, undefined, 'main')).toEqual({
		kind: 'operation-not-enabled-for-backfills',
		operation: docs,
	});
	expect(backfillRefusal(docs, { backfill: true, ref: 'refs/heads/next' }, 'main')).toEqual({
		kind: 'workflow-off-default-branch',
		ref: 'refs/heads/next',
		defaultBranch: 'main',
	});
	expect(backfillRefusal(docs, { backfill: true, ref: 'refs/heads/main' }, 'main')).toBeUndefined();
	expect(backfillRefusal(docs, { backfill: true, ref: 'main' }, 'main')).toBeUndefined();
	expect(backfillRefusal(docs, { backfill: true }, 'main')).toBeUndefined();
});

test('an operation name parses as a reserved or configured operation', () => {
	expect(parseOperation('release')).toBe(releaseOperation);
	expect(parseOperation('prepare')).toBe(prepareOperation);
	expect(parseOperation('docs')).toBe(docs);
	expect(parseOperation('not an operation')).toBeUndefined();
});

test('each backfill refusal names what to change', () => {
	expect(backfillRefusalMessage({ kind: 'operation-not-enabled-for-backfills', operation: docs })).toBe(
		'Select an operation enabled for backfills in repository configuration',
	);
	expect(backfillRefusalMessage({ kind: 'workflow-off-default-branch', ref: 'refs/heads/next', defaultBranch: 'main' }))
		.toBe('Backfill workflow must run on the repository default branch');
});
