import { releaseOperation } from '@/domain/release-operation.ts';
import { dependencyStages } from '@/kernel/collections/dependency-stages.ts';
import type { Execution } from '@/release/domain/execution/types.ts';

function configuredStages(execution: Execution): Map<string, string[]> {
	const stream = execution.configuration.streams[execution.stream];
	if (!stream) return new Map();
	const needs = new Map<string, string[]>([
		['prepare', stream.prepare.workflow?.needs ?? []],
		[releaseOperation, [...stream.release.workflow?.needs ?? [], 'prepare']],
		...Object.entries(stream.workflows).map(([name, binding]): [string, string[]] => [name, binding.needs ?? []]),
	]);
	const order = dependencyStages([...needs.keys()], Object.fromEntries(needs)).flat();
	return new Map(order.map(name => [name, needs.get(name) ?? []]));
}

function follows(stage: string, started: ReadonlySet<string>, needs: ReadonlyMap<string, string[]>): boolean {
	const seen = new Set<string>();
	const reaches = (name: string): boolean => {
		if (seen.has(name)) return false;
		seen.add(name);
		return (needs.get(name) ?? []).some(need => started.has(need) || reaches(need));
	};
	return reaches(stage);
}

export function pipelineStages(latest: Execution, executions: readonly Execution[]): string[] {
	const needs = configuredStages(latest);
	const started = new Set<string>(executions.map(execution => execution.operation));
	return [
		...[...needs.keys()].filter(name => started.has(name) || follows(name, started, needs)),
		...[...started].filter(name => !needs.has(name)),
	];
}
