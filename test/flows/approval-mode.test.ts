import { expect, test } from 'bun:test';
import { approvalModeOfPublishRequest } from '@/release/domain/execution/approval-mode.ts';

test('a publish request forces, queues or publishes immediately, and force wins over queue', () => {
	expect(approvalModeOfPublishRequest({})).toBe('immediate');
	expect(approvalModeOfPublishRequest({ queue: true })).toBe('queue');
	expect(approvalModeOfPublishRequest({ force: true })).toBe('force');
	expect(approvalModeOfPublishRequest({ force: true, queue: true })).toBe('force');
	expect(approvalModeOfPublishRequest({ force: false, queue: false })).toBe('immediate');
});
