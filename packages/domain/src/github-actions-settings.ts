import type { Effect } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';

export interface GitHubActionsVariable {
	readonly name: string;
	readonly value?: string;
}
export interface GitHubActionsSettings {
	readonly environmentExists: (environment: string) => Effect.Effect<boolean, DomainError>;
	readonly secretExistsInEnvironment: (environment: string, name: string) => Effect.Effect<boolean, DomainError>;
	readonly secretExistsInRepositoryOrOrganization: (name: string) => Effect.Effect<boolean, DomainError>;
	readonly findVariableInEnvironmentRepositoryOrOrganization: (
		name: string,
		environment?: string,
	) => Effect.Effect<GitHubActionsVariable | undefined, DomainError>;
}
