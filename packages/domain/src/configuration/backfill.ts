import type { WorkflowBinding } from '@/domain/configuration/schema.ts';
import type { Operation } from '@/domain/release-operation.ts';
import { reservedOperations } from '@/domain/release-operation.ts';

export type BackfillRefusal =
	| { readonly kind: 'operation-not-enabled-for-backfills'; readonly operation: Operation }
	| { readonly kind: 'workflow-off-default-branch'; readonly ref: string; readonly defaultBranch: string };

export function backfillRefusal(
	operation: Operation,
	binding?: Pick<WorkflowBinding, 'backfill' | 'ref'>,
	defaultBranch?: string,
): BackfillRefusal | undefined {
	if (!binding?.backfill || reservedOperations.some(reserved => reserved === operation)) {
		return { kind: 'operation-not-enabled-for-backfills', operation };
	}
	if (binding.ref && defaultBranch && binding.ref !== defaultBranch && binding.ref !== `refs/heads/${defaultBranch}`) {
		return { kind: 'workflow-off-default-branch', ref: binding.ref, defaultBranch };
	}
	return undefined;
}

export function backfillRefusalMessage(refusal: BackfillRefusal): string {
	switch (refusal.kind) {
		case 'operation-not-enabled-for-backfills':
			return 'Select an operation enabled for backfills in repository configuration';
		case 'workflow-off-default-branch':
			return 'Backfill workflow must run on the repository default branch';
	}
}
