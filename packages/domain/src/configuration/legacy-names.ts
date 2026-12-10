import { observedReleaseWorkflowName, releaseOperation } from '@/domain/release-operation.ts';
import { unusedName } from '@/kernel/text/naming.ts';

export const previousReleaseStageName = 'promote';
export const previousObservedReleaseWorkflowName = releaseOperation;
export const previousOperationNames: ReadonlyMap<string, string> = new Map([
	[previousReleaseStageName, releaseOperation],
	[previousObservedReleaseWorkflowName, observedReleaseWorkflowName],
]);

export function renamedObservedReleaseWorkflow(taken: (name: string) => boolean): string {
	return unusedName(observedReleaseWorkflowName, index => `${observedReleaseWorkflowName}-${index}`, taken);
}
export const legacyStreamKeyOfStreamKey = {
	versionScope: 'versioning',
	startFrom: 'start',
	mustPublish: 'required',
	publicationNeeds: 'needs',
	distTags: 'channels',
} as const;
const legacyStreamKeys: ReadonlyMap<string, string> = new Map(Object.entries(legacyStreamKeyOfStreamKey));
export function legacyStreamKey(field: string): string | undefined {
	return legacyStreamKeys.get(field);
}
