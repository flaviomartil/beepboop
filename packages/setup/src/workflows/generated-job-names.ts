import { previousReleaseStageName } from '@/domain/configuration/legacy-names.ts';
import type { ReservedOperation } from '@/domain/release-operation.ts';

export const generatedJobNames = {
	prepare: 'prepare',
	release: 'release',
} as const satisfies Record<ReservedOperation, string>;
export const deprecatedGeneratedReleaseJob = 'publish';
export const releaseJobMarkersWrittenByPreviousGenerator = {
	beginStepOperation: previousReleaseStageName,
	dispatchedOperationInputValue: 'publish',
} as const;
