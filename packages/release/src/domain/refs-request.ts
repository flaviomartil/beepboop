import { Effect } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import type { RefState } from '@/domain/refs.ts';
import type { DistributionArtifact, DistributionFile } from '@/release/domain/distribution-files.ts';

export type RefsRequest =
	| { readonly _tag: 'PlanRefs'; readonly files: readonly DistributionFile[] }
	| { readonly _tag: 'PlanFromArtifact'; readonly artifact: DistributionArtifact }
	| { readonly _tag: 'CompleteRefs'; readonly versionTag?: RefState };

export function refsRequest(
	complete: boolean,
	files: readonly DistributionFile[],
	artifact: DistributionArtifact | undefined,
	versionTag?: RefState,
): Effect.Effect<RefsRequest, DomainError> {
	if (versionTag && !complete) return Effect.fail(precondition('Version tag supplied before ref confirmation'));
	if (artifact) {
		return complete || files.length
			? Effect.fail(precondition('Unexpected distribution artifact'))
			: Effect.succeed({ _tag: 'PlanFromArtifact', artifact });
	}
	return Effect.succeed(
		complete ? { _tag: 'CompleteRefs', ...(versionTag ? { versionTag } : {}) } : { _tag: 'PlanRefs', files },
	);
}
