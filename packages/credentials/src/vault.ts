import { Context, Effect, Layer } from 'effect';
import type { RunIdentity } from '@/auth/actions-oidc.ts';
import type { CredentialStore } from '@/credentials/adapters/d1/credentials.ts';
import type { GrantStore } from '@/credentials/adapters/d1/grants.ts';
import type { SecretDeliveryStore } from '@/credentials/adapters/d1/secret-deliveries.ts';
import type { Cipher } from '@/credentials/cipher.ts';
import { allowsRun, isRuntimeGrant } from '@/credentials/grant.ts';
import type { Actor } from '@/domain/audit.ts';
import { runAttemptActor } from '@/domain/audit.ts';
import type { Grant, SecretDeliveryState, SecretGrant } from '@/domain/credential-grants.ts';
import { credentialAliasPattern } from '@/domain/credential-names.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { forbidden, invalid, notFound } from '@/domain/problems/domain-error.ts';
import type { AuditStore } from '@/persistence/d1/audit.ts';

export interface CredentialStores {
	readonly credentials: CredentialStore;
	readonly grants: GrantStore;
	readonly deliveries: SecretDeliveryStore;
}

export interface SecretWriter {
	write(grant: SecretGrant, value: string): Effect.Effect<void, DomainError>;
}
export interface SecretDeliveryOutcome {
	readonly id: string;
	readonly state: SecretDeliveryState;
}

export const maximumCredentialValueLength = 48_000;

export function validCredential(alias: string, value: string): Effect.Effect<void, DomainError> {
	return !credentialAliasPattern.test(alias) || !value || value.length > maximumCredentialValueLength
		? Effect.fail(invalid('Invalid credential'))
		: Effect.void;
}
export class Vault {
	constructor(
		private audit: AuditStore,
		private stores: CredentialStores,
		private cipher: Cipher,
	) {}
	replace(alias: string, value: string, actor: Actor): Effect.Effect<number, DomainError> {
		return Effect.gen({ self: this }, function*() {
			yield* validCredential(alias, value);
			const version = yield* this.stores.credentials.nextVersion(alias);
			const keyId = this.cipher.activeKeyId;
			const sealed = yield* this.cipher.seal(`${alias}:${version}:${keyId}`, value);
			yield* this.stores.credentials.store(alias, { version, keyId, ...sealed });
			yield* this.audit.record(actor, 'credential.replace', alias);
			return version;
		});
	}
	reveal(alias: string, actor: Actor): Effect.Effect<{ value: string; version: number }, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const sealed = yield* this.stores.credentials.sealed(alias);
			if (!sealed) return yield* notFound('credential', 'No stored value under this credential alias', alias);
			const value = yield* this.cipher.open(sealed.keyId, `${alias}:${sealed.version}:${sealed.keyId}`, sealed);
			yield* this.audit.record(actor, 'credential.reveal', alias);
			return { value, version: sealed.version };
		});
	}
	grant(grant: Grant, actor: Actor): Effect.Effect<void, DomainError> {
		return this.stores.grants.put(grant).pipe(
			Effect.andThen(this.audit.record(actor, 'credential.grant', grant.id)),
		);
	}
	revoke(id: string, actor: Actor): Effect.Effect<void, DomainError> {
		return this.stores.grants.delete(id).pipe(Effect.andThen(this.audit.record(actor, 'grant.revoke', id)));
	}
	runtime(alias: string, operation: string, identity: RunIdentity): Effect.Effect<string, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const allowed = (yield* this.stores.grants.list({ alias, repositoryId: identity.repositoryId })).some(grant =>
				allowsRun(grant, operation, identity)
			);
			if (!allowed) return yield* forbidden('Credential grant denied');
			return (yield* this.reveal(alias, runAttemptActor(identity))).value;
		});
	}
	deliverSecrets(
		alias: string,
		writer: SecretWriter,
		actor: Actor,
	): Effect.Effect<SecretDeliveryOutcome[], DomainError> {
		return Effect.gen({ self: this }, function*() {
			const grants = yield* this.stores.grants.list({ alias });
			const credential = yield* this.reveal(alias, actor);
			const secretGrants = grants.filter((grant): grant is SecretGrant => !isRuntimeGrant(grant));
			return yield* Effect.forEach(secretGrants, grant =>
				writer.write(grant, credential.value).pipe(
					Effect.as<SecretDeliveryState>('succeeded'),
					Effect.orElseSucceed((): SecretDeliveryState => 'failed'),
					Effect.tap(state => this.stores.deliveries.record(grant.id, credential.version, state)),
					Effect.map(state => ({ id: grant.id, state })),
				));
		});
	}
}

export class CredentialReader extends Context.Service<CredentialReader, {
	readonly reveal: (alias: string, actor: Actor) => Effect.Effect<string, DomainError>;
}>()('beepboopbot/credentials/CredentialReader') {}

export function credentialReader(vault: Pick<Vault, 'reveal'>): CredentialReader['Service'] {
	return {
		reveal: (alias, actor) => vault.reveal(alias, actor).pipe(Effect.map(credential => credential.value)),
	};
}

export function credentialReaderLayer(vault: Pick<Vault, 'reveal'>): Layer.Layer<CredentialReader> {
	return Layer.succeed(CredentialReader, credentialReader(vault));
}
