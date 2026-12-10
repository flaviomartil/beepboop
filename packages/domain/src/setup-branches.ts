export const initialSetupBranch = 'automation/setup';
export const earlierInitialSetupBranch = 'automation/onboarding';
export const updateBranch = 'automation/setup-update';
export const deprecatedBeginOperationRenameBranch = 'automation/rename-deprecated-begin-operation';
export const setupBranches = [initialSetupBranch, earlierInitialSetupBranch, updateBranch] as const;
export type SetupBranch = (typeof setupBranches)[number];
export function isSetupBranch(ref: string): ref is SetupBranch {
	return setupBranches.some(branch => branch === ref);
}
export function isInitialSetupBranch(ref: string): boolean {
	return ref === initialSetupBranch || ref === earlierInitialSetupBranch;
}
