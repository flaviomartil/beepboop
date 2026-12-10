export const approvalModes = ['immediate', 'queue', 'force'] as const;
export type ApprovalMode = (typeof approvalModes)[number];

export function approvalModeOfPublishRequest(
	request: { readonly force?: boolean | undefined; readonly queue?: boolean | undefined },
): ApprovalMode {
	if (request.force === true) return 'force';
	return request.queue === true ? 'queue' : 'immediate';
}
