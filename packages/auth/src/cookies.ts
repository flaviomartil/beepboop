export const accessCookie = '__Host-beepboop_access';
export const refreshCookie = '__Host-beepboop_refresh';
export const flowCookie = '__Host-beepboop_flow';

export type CookieName = typeof accessCookie | typeof refreshCookie | typeof flowCookie;

export function requestCookies(request: Request): ReadonlyMap<string, string> {
	const cookies = new Map<string, string>();
	for (const pair of request.headers.get('cookie')?.split(';') ?? []) {
		const separator = pair.indexOf('=');
		if (separator < 0) continue;
		const name = pair.slice(0, separator).trim();
		if (name && !cookies.has(name)) cookies.set(name, pair.slice(separator + 1).trim());
	}
	return cookies;
}

export function cookie(request: Request, name: CookieName): string | undefined {
	return requestCookies(request).get(name);
}
