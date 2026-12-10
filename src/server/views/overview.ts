import { activeStates } from '@/domain/execution-state-groups.ts';
import { readiness } from '@/domain/repository.ts';
import { newestActiveFirst } from '@/release/domain/execution/order.ts';
import { needingUser, releaseSummaries } from '@/release/domain/summaries.ts';
import type { ViewOf } from '@/server/loaders.ts';

export function overview({ repositories, executions, completed }: ViewOf<'overview'>) {
	const needing = needingUser(executions.readable, completed);
	const waiting = executions.readable
		.filter(run => needing.has(run.id))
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
		releases: releaseSummaries(executions.readable, repositories.readable, needing).slice(0, 10),
	};
}
