import { Effect } from 'effect';
import { isLockfile } from '@/domain/catalog.ts';
import type { Edit } from '@/domain/inventory.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { startsFrom } from '@/domain/release-start.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { workflowDirectory, workflowRef } from '@/domain/workflow-path.ts';
import type { Stream } from '@/release/domain/execution/types.ts';

export interface ReleaseStartingWorkflowRun {
	readonly event: string;
	readonly ref: string;
	readonly repository: string;
	readonly workflowRef: string;
}

export function startingWorkflowFile(run: ReleaseStartingWorkflowRun, defaultBranch: string): string | undefined {
	const directory = `${run.repository}/${workflowDirectory}`;
	return run.workflowRef.startsWith(directory)
		? run.workflowRef.slice(directory.length, -`@refs/heads/${defaultBranch}`.length)
		: undefined;
}

export function workflowRunReleaseStartRefusal(
	run: ReleaseStartingWorkflowRun,
	defaultBranch: string,
	streamName: StreamName,
	stream: Stream | undefined,
): string | undefined {
	if (run.event !== 'workflow_dispatch') return 'A release starts only from a workflow_dispatch run';
	const branch = `refs/heads/${defaultBranch}`;
	if (run.ref !== branch) return `Start the release from ${defaultBranch}`;
	const file = startingWorkflowFile(run, defaultBranch);
	const start = startsFrom(stream?.startFrom, 'action');
	const permitted = start?.via === 'action' && start.workflow === file
		&& run.workflowRef === workflowRef(run.repository, start.workflow, branch);
	return permitted ? undefined : `${file ?? run.workflowRef} cannot start releases of ${streamName}`;
}

export interface PreparedFile {
	path: string;
	after: string;
}

export function preparedFilesMatchingPlan(
	plan: { readonly edits: readonly Edit[] },
	proposed: readonly PreparedFile[],
	sourcePaths: readonly string[],
): Effect.Effect<PreparedFile[], DomainError> {
	return Effect.gen(function*() {
		if (new Set(proposed.map(file => file.path)).size !== proposed.length) {
			return yield* precondition('Duplicate prepared path');
		}
		const allowedLocks = new Set(sourcePaths.filter(isLockfile));
		if ([...allowedLocks].some(path => !proposed.some(file => file.path === path))) {
			return yield* precondition('Prepared release is missing a lockfile');
		}
		for (const file of proposed) {
			const planned = plan.edits.find(edit => edit.path === file.path);
			if (!planned && !allowedLocks.has(file.path)) {
				return yield* precondition('Prepared file is outside the release plan');
			}
			if (planned && file.after !== planned.after) {
				return yield* precondition('Prepared manifest differs from the reviewed plan');
			}
		}
		if (plan.edits.some(edit => !proposed.some(file => file.path === edit.path))) {
			return yield* precondition('Prepared release is missing a planned edit');
		}
		return [...proposed];
	});
}
