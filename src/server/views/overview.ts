import { activeStates } from '@/domain/execution-state-groups.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { readiness } from '@/domain/repository.ts';
import { newestActiveFirst } from '@/release/domain/execution/order.ts';
import { needingUser, releaseSummaries } from '@/release/domain/summaries.ts';
import type { ViewOf } from '@/server/loaders.ts';

const failureAttentionWindow = 7 * 24 * 60 * 60 * 1000;

export function overview({ repositories, executions, completed }: ViewOf<'overview'>, now = Date.now()) {
	const needing = needingUser(executions.readable, completed);
	const cutoff = now - failureAttentionWindow;
	const waiting = executions.readable
		.filter(run => {
			if (!needing.has(run.id)) return false;
			if (run.state === 'cancelled' && run.cancelledBy) return false;
			return run.state !== 'failed' && run.state !== 'cancelled' || run.updatedAt > cutoff;
		})
		.sort(newestActiveFirst);
	const active = executions.readable.filter(e => activeStates.includes(e.state)).length;
	const setup = repositories.readable.filter(r => readiness(r).kind !== 'ready').length
		+ repositories.unreadable.length;
	return {
		attention: waiting.length + executions.unreadable.length,
		waiting,
		unreadable: executions.unreadable.length,
		active,
		setup,
		unconnected: !repositories.readable.length && !repositories.unreadable.length,
		releases: releaseSummaries(executions.readable, repositories.readable, new Set(waiting.map(run => run.id)))
			.filter(({ executions }) =>
				executions.some(run =>
					run.operation === prepareOperation || run.operation === releaseOperation || run.releaseSet
					|| run.release || run.publications.length || run.workflow?.refs || run.workflow?.publications?.length
					|| (run.refNamespace === 'tags' && run.version !== undefined && run.workflow?.publications === undefined)
				)
			)
			.slice(0, 10),
	};
}
