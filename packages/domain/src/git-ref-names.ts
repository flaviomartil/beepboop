const branchOrTagPrefix = /^refs\/(?:heads|tags)\//;

export function shortRefName(ref: string): string {
	return ref.replace(branchOrTagPrefix, '');
}

export function qualifiedRefName(ref: string): string {
	return ref.startsWith('refs/') ? ref : `refs/heads/${ref}`;
}
