import { expect, test } from 'bun:test';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import type { PublishedRelease } from '@/release/domain/execution-facts.ts';
import { backfillSource } from '@/release/domain/execution-facts.ts';

const release: PublishedRelease = {
	id: 'release-1',
	repository: { id: 7, name: 'octo/widget' },
	stream: defaultStreamName,
	commit: 'a'.repeat(40),
	version: '1.0.0',
	tag: 'v1.0.0',
	releaseId: 42,
	artifacts: [],
	publications: [],
};

test('only a release execution with a published GitHub release can source a backfill', () => {
	const { tag: _tag, ...untagged } = release;
	const { releaseId: _releaseId, ...unpublished } = release;
	expect([
		backfillSource({ operation: releaseOperation, release }),
		backfillSource({ operation: prepareOperation, release }),
		backfillSource({ operation: releaseOperation }),
		backfillSource({ operation: releaseOperation, release: untagged }),
		backfillSource({ operation: releaseOperation, release: unpublished }),
	]).toEqual([release, undefined, undefined, undefined, undefined]);
});
