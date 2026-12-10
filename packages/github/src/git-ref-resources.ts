import { Effect, Schema } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { gitRefSchema } from '@/github/resources.ts';
import type { GitHubRequests } from '@/github/transport.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';

export type GitRef = Decoded<typeof gitRefSchema>;
export type GitRefNamespace = 'tags' | 'heads';
export const gitRefNamespaces: readonly GitRefNamespace[] = ['tags', 'heads'];

function gitRefPath(repository: string, namespace: GitRefNamespace, name: string): string {
	return `/repos/${repository}/git/ref/${namespace}/${encodeURIComponent(name)}`;
}

export function readGitRef(
	github: GitHubRequests,
	repository: string,
	namespace: GitRefNamespace,
	name: string,
	token: string,
): Effect.Effect<GitRef | undefined, DomainError> {
	return github.read(Schema.NullOr(gitRefSchema), gitRefPath(repository, namespace, name), token).pipe(
		Effect.map(found => found ?? undefined),
	);
}

export function readExistingGitRef(
	github: GitHubRequests,
	repository: string,
	namespace: GitRefNamespace,
	name: string,
	token: string,
): Effect.Effect<GitRef, DomainError> {
	return github.read(gitRefSchema, gitRefPath(repository, namespace, name), token);
}
