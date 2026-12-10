export const repositoryNameText = String.raw`[\w.-]+\/[\w.-]+`;
export const repositoryNamePattern = new RegExp(`^${repositoryNameText}$`);

export function validRepository(repository: string): boolean {
	return repositoryNamePattern.test(repository) && repository.split('/').every(part => part !== '.' && part !== '..');
}

export interface RepositoryNameParts {
	readonly owner: string;
	readonly repository: string;
}
export function repositoryNameParts(fullName: string): RepositoryNameParts | undefined {
	if (!validRepository(fullName)) return undefined;
	const [owner, repository] = fullName.split('/');
	return owner && repository ? { owner, repository } : undefined;
}
