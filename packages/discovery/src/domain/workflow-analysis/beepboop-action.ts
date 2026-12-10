const actionRepository = 'kjanat/beepboop/actions/';
const actionPath = String.raw`(?:\$\/|\.\/|kjanat\/beepboop\/)actions\/`;
const actionUse = new RegExp(String.raw`^${actionPath}([\w-]+)(?:@[\w./-]+)?$`);

export function beepboopAction(value: unknown): string | undefined {
	if (typeof value !== 'string') return;
	return actionUse.exec(value)?.[1];
}
const actionRoles = ['begin', 'prepare', 'report', 'publish', 'release', 'start', 'token'] as const;
export type ActionRole = (typeof actionRoles)[number];
export function actionRole(value: unknown): ActionRole | undefined {
	const action = beepboopAction(value);
	return actionRoles.find(role => role === action);
}
export function mentionsAction(source: string, roles: readonly ActionRole[]): boolean {
	return new RegExp(String.raw`${actionPath}(?:${roles.join('|')})\b`).test(source);
}
export function beepboopActionReference(name: string, revision: string | undefined): string {
	return `${actionRepository}${name}@${revision ?? 'v1'}`;
}
