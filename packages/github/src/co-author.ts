export interface GitHubAccount {
	readonly login: string;
	readonly id: number;
}

export function coAuthorTrailer(account: GitHubAccount): string {
	return `Co-authored-by: ${account.login} <${account.id}+${account.login}@users.noreply.github.com>`;
}
