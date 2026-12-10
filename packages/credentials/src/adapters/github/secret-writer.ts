import { Effect } from 'effect';
import type { SecretWriter } from '@/credentials/vault.ts';
import type { SecretGrant } from '@/domain/credential-grants.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { Permissions } from '@/github/app.ts';
import type { SecretTarget } from '@/github/secrets.ts';
import { putSecret } from '@/github/secrets.ts';
import type { GitHubRequests } from '@/github/transport.ts';

export interface SecretWriterGateway extends GitHubRequests {
	token(name: string, id: number, permissions: Permissions): Effect.Effect<string, DomainError>;
}

function secretTarget(grant: SecretGrant): SecretTarget {
	return grant.delivery === 'environment'
		? { scope: 'environment', repositoryId: grant.repositoryId, environment: grant.environment }
		: { scope: 'repository', repository: grant.repository };
}

export function githubSecretWriter(gateway: SecretWriterGateway): SecretWriter {
	return {
		write: (grant, value) =>
			Effect.gen(function*() {
				const permissions: Permissions = grant.delivery === 'environment'
					? { environments: 'write', contents: 'read' }
					: { secrets: 'write', contents: 'read' };
				const token = yield* gateway.token(grant.repository, grant.repositoryId, permissions);
				yield* putSecret(gateway, secretTarget(grant), grant.secretName, value, token);
			}),
	};
}
