import { Effect } from 'effect';
import type { RunIdentity } from '@/auth/actions-oidc.ts';
import { configuredGrant } from '@/credentials/access.ts';
import type { CredentialStore } from '@/credentials/adapters/d1/credentials.ts';
import type { GrantStore } from '@/credentials/adapters/d1/grants.ts';
import type { SecretDeliveryStore } from '@/credentials/adapters/d1/secret-deliveries.ts';
import type { SecretWriter, Vault } from '@/credentials/vault.ts';
import { validCredential } from '@/credentials/vault.ts';
import type { Actor } from '@/domain/audit.ts';
import type { GrantSelection } from '@/domain/credential-grants.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { conflict, forbidden, notFound, precondition } from '@/domain/problems/domain-error.ts';
import type { ReadyRepository } from '@/domain/repository.ts';

export interface CredentialEndpoints {
	readonly credentials: CredentialStore;
	readonly grants: GrantStore;
	readonly deliveries: SecretDeliveryStore;
	readonly vault: Vault;
	readonly writer: SecretWriter;
	readonly readyRepository: (id: number) => Effect.Effect<ReadyRepository, DomainError>;
	readonly wake: (repositoryId: number) => Effect.Effect<void, DomainError>;
}

function stored(credentials: CredentialStore, alias: string): Effect.Effect<void, DomainError> {
	return credentials.activeVersion(alias).pipe(
		Effect.filterOrFail(
			version => version !== undefined,
			() => notFound('credential', 'No stored value under this credential alias', alias),
		),
		Effect.asVoid,
	);
}

export function listCredentials(endpoints: CredentialEndpoints) {
	return Effect.all({
		credentials: endpoints.credentials.list(),
		grants: endpoints.grants.list(),
		deliveries: endpoints.deliveries.list(),
	});
}

export const replaceCredential = Effect.fnUntraced(function*(
	endpoints: CredentialEndpoints,
	input: { readonly alias: string; readonly value: string; readonly expectedVersion?: number | null | undefined },
	actor: Actor,
) {
	yield* validCredential(input.alias, input.value);
	if (input.expectedVersion !== undefined) {
		const current = (yield* endpoints.credentials.activeVersion(input.alias)) ?? null;
		if (current !== input.expectedVersion) {
			return yield* conflict('stale-version', `${input.alias} changed since you checked it; review it again`);
		}
	}
	return {
		commit: endpoints.vault.replace(input.alias, input.value, actor).pipe(Effect.map(version => ({ version }))),
	};
});

export function revealCredential(endpoints: CredentialEndpoints, alias: string, actor: Actor) {
	return stored(endpoints.credentials, alias).pipe(Effect.as({ commit: endpoints.vault.reveal(alias, actor) }));
}

export function deliverCredentialSecrets(endpoints: CredentialEndpoints, alias: string, actor: Actor) {
	return stored(endpoints.credentials, alias).pipe(
		Effect.as({ commit: endpoints.vault.deliverSecrets(alias, endpoints.writer, actor) }),
	);
}

export const grantCredential = Effect.fnUntraced(function*(
	endpoints: CredentialEndpoints,
	selection: GrantSelection & { readonly repositoryId: number },
	actor: Actor,
) {
	const ready = yield* endpoints.readyRepository(selection.repositoryId);
	const grant = yield* configuredGrant(ready, selection);
	if ((yield* endpoints.credentials.activeVersion(grant.alias)) === undefined) {
		return yield* precondition('Store a value under this credential alias before granting access');
	}
	return {
		commit: endpoints.vault.grant(grant, actor).pipe(
			Effect.andThen(endpoints.wake(grant.repositoryId)),
			Effect.as({ granted: true }),
		),
	};
});

export const revokeGrant = Effect.fnUntraced(function*(endpoints: CredentialEndpoints, grantId: string, actor: Actor) {
	if (!(yield* endpoints.grants.has(grantId))) {
		return yield* notFound('grant', 'Unknown grant', grantId);
	}
	return { commit: endpoints.vault.revoke(grantId, actor).pipe(Effect.as({ revoked: true })) };
});

export const deliverCredentials = Effect.fnUntraced(function*(
	vault: Pick<Vault, 'runtime'>,
	request: {
		readonly allowed: readonly string[];
		readonly aliases: readonly string[];
		readonly operation: string;
		readonly run: RunIdentity;
	},
) {
	const values: Record<string, string> = {};
	for (const alias of request.aliases) {
		if (!request.allowed.includes(alias)) return yield* forbidden('Credential alias not requested by the stream');
		values[alias] = yield* vault.runtime(alias, request.operation, request.run);
	}
	return values;
});
