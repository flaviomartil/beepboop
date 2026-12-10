import { validRef } from '@/domain/catalog.ts';

export const tagRefPrefix = 'refs/tags/';

export function observedTagPrefix(ref: string | undefined): string | undefined {
	return ref?.startsWith(tagRefPrefix) && ref.endsWith('*') ? ref.slice(tagRefPrefix.length, -1) : undefined;
}

export function matchesRef(pattern: string, ref: string): boolean {
	if (!validRef(pattern) || !ref.startsWith('refs/')) return false;
	const candidates = pattern.startsWith('refs/')
		? [pattern]
		: [`refs/heads/${pattern}`, `${tagRefPrefix}${pattern}`];
	return candidates.some((value) => value.endsWith('*') ? ref.startsWith(value.slice(0, -1)) : ref === value);
}
