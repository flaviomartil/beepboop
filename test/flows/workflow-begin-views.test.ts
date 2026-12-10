import { expect, test } from 'bun:test';
import { hookUpdateReply } from '@/contract/views.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import {
	workflowBeginPreparationPlanView,
	workflowBeginReleaseReferenceView,
	workflowBeginResolvedInputView,
} from '@/domain/workflow-begin-views.ts';
import type { Decoded, Encoded } from '@/kernel/schema/structs.ts';
import { decodeSync, safeDecode } from '@/kernel/schema/structs.ts';

const upstreamRelease: Decoded<typeof workflowBeginReleaseReferenceView> = {
	id: 'release-1',
	repository: { id: 7, name: 'octo/widget' },
	stream: defaultStreamName,
	commit: 'a'.repeat(40),
	version: '1.0.0',
	tag: 'v1.0.0',
	publications: [{
		id: 'pkg:npm/widget',
		manager: 'npm',
		name: 'widget',
		version: '1.0.0',
		outcome: 'succeeded',
		identity: { type: 'npm', name: 'widget', version: '1.0.0' },
		required: true,
	}],
	artifacts: [],
};

test('the begin views keep the fields that they do not name', () => {
	expect(decodeSync(workflowBeginReleaseReferenceView, upstreamRelease)).toEqual(upstreamRelease);
	const plan: Encoded<typeof workflowBeginPreparationPlanView> = {
		_tag: 'Release',
		version: '1.1.0',
		sourceSha: 'b'.repeat(40),
		edits: [{ path: 'package.json', before: '{}', after: '{"version":"1.1.0"}' }],
		packages: [{ manager: 'npm', name: 'widget', version: '1.0.0', manifest: 'package.json', dependencies: [] }],
		diagnostics: [],
		requiresPreparation: false,
	};
	expect(decodeSync(workflowBeginPreparationPlanView, plan)).toEqual(plan);
	const input: Encoded<typeof workflowBeginResolvedInputView> = {
		operation: 'build',
		output: 'binary',
		executionId: 'build-1',
		sourceSha: 'c'.repeat(40),
		kind: 'binary',
		artifact: { id: 1, runId: 2, name: 'binary', digest: 'sha256:d', expiresAt: '2026-12-01T00:00:00Z' },
	};
	expect(decodeSync(workflowBeginResolvedInputView, input)).toEqual(input);
	const preview: Decoded<typeof hookUpdateReply> = {
		kind: 'preview',
		sourceSha: 'd'.repeat(40),
		upstreamRelease,
		edits: [],
	};
	expect(decodeSync(hookUpdateReply, preview)).toEqual(preview);
});

test('the begin views refuse a field of the wrong shape', () => {
	expect(safeDecode(workflowBeginReleaseReferenceView, { ...upstreamRelease, version: 1 }).success).toBe(false);
	expect(safeDecode(workflowBeginPreparationPlanView, { _tag: 'Other' }).success).toBe(false);
	expect(
		safeDecode(workflowBeginResolvedInputView, {
			operation: 'build',
			output: 'binary',
			executionId: 'build-1',
			sourceSha: 'c'.repeat(40),
			kind: 'tarball',
			artifact: { id: 1, runId: 2, name: 'binary', digest: 'd', expiresAt: 'x' },
		}).success,
	).toBe(false);
});
