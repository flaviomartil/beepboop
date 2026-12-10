export const startApprover = 'start';
export const mergeApprover = 'merge';
export const executionApprovers = [mergeApprover, startApprover] as const;
export type ExecutionApprover = (typeof executionApprovers)[number];
