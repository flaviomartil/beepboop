import { unfinishedStates } from '@/domain/execution-state-groups.ts';
import type { Execution } from '@/release/domain/execution/types.ts';

export interface Listed {
	unfinished: boolean;
	createdAt: number;
	id: string;
}

export function listed(execution: Execution): Listed {
	return { unfinished: unfinishedStates.includes(execution.state), createdAt: execution.createdAt, id: execution.id };
}

export function listOrder(a: Listed, b: Listed): number {
	return Number(b.unfinished) - Number(a.unfinished) || b.createdAt - a.createdAt
		|| (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function newestActiveFirst(a: Execution, b: Execution): number {
	return listOrder(listed(a), listed(b));
}
