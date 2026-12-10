import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import {
	generateAuthenticationOptions,
	generateRegistrationOptions,
	verifyAuthenticationResponse,
	verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { Duration, Effect, Schema, SchemaGetter } from 'effect';
import type { AuthenticatorStore, SavedAuthenticator, StoredAuthenticator } from '@/auth/adapters/d1/authenticators.ts';
import type { EphemeralDocumentStore } from '@/auth/adapters/d1/ephemeral-documents.ts';
import { consumeElevation, grantElevation } from '@/auth/elevation.ts';
import type { SecurityChallenge } from '@/auth/ephemeral-documents.ts';
import type { AuthBindings } from '@/auth/service.ts';
import { record } from '@/domain/parsing/schema-result.ts';
import { fromPromise, fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { decodeRequest, forbidden, notFound, precondition } from '@/domain/problems/domain-error.ts';
import { base64, bytes } from '@/kernel/crypto/base64.ts';
import { mapped, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';

const clientExtensionResults = Schema.Unknown.pipe(
	Schema.decodeTo(mutableStruct({}), {
		decode: SchemaGetter.transform(() => ({})),
		encode: SchemaGetter.transform(() => ({})),
	}),
);
const registrationResponse: Schema.Codec<RegistrationResponseJSON, unknown> = mutableStruct({
	id: Schema.String,
	rawId: Schema.String,
	type: Schema.Literal('public-key'),
	response: mutableStruct({
		clientDataJSON: Schema.String,
		attestationObject: Schema.String,
		authenticatorData: Schema.optional(Schema.String),
		transports: Schema.optional(mutableArray(Schema.String)),
		publicKeyAlgorithm: Schema.optional(Schema.Finite),
		publicKey: Schema.optional(Schema.String),
	}),
	clientExtensionResults,
});
const authenticationResponse: Schema.Codec<AuthenticationResponseJSON, unknown> = mutableStruct({
	id: Schema.String,
	rawId: Schema.String,
	type: Schema.Literal('public-key'),
	response: mutableStruct({
		clientDataJSON: Schema.String,
		authenticatorData: Schema.String,
		signature: Schema.String,
		userHandle: Schema.optional(mapped(
			Schema.NullOr(Schema.String),
			Schema.UndefinedOr(Schema.String),
			value => value ?? undefined,
			value => value ?? null,
		)),
	}),
	clientExtensionResults,
});

export function enrollmentRefusal(register: boolean, enrolled: number): string | undefined {
	return !register && enrolled === 0 ? 'Enroll an authenticator first.' : undefined;
}

type RegistrationChallenge = Exclude<SecurityChallenge, { kind: 'authenticate' }>;
export type SecurityRequest =
	| { readonly kind: 'authenticate' }
	| { readonly kind: 'register'; readonly label?: string | undefined; readonly proof?: string | undefined };

export const securityChallengeLifetime = Duration.minutes(2);

export class Authenticators {
	private readonly documents: EphemeralDocumentStore;
	private readonly store: AuthenticatorStore;
	constructor(private env: AuthBindings, store: AuthenticatorStore, documents: EphemeralDocumentStore) {
		this.documents = documents;
		this.store = store;
	}
	private saved(subject: string): Effect.Effect<StoredAuthenticator[], DomainError> {
		return this.store.saved(subject);
	}
	private authenticators(subject: string): Effect.Effect<SavedAuthenticator[], DomainError> {
		return this.saved(subject).pipe(Effect.map(entries => entries.map(entry => entry.authenticator)));
	}
	options(
		subject: string,
		request: SecurityRequest,
	): Effect.Effect<{ id: string; options: unknown }, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const authenticators = yield* this.authenticators(subject);
			const register = request.kind === 'register';
			const kind = !register
				? 'authenticate'
				: authenticators.length === 0
				? 'register-initial'
				: 'register-additional';
			if (request.kind === 'register' && kind === 'register-additional') {
				yield* this.consume(subject, request.proof ?? '');
			}
			const rpID = new URL(this.env.APPLICATION_ORIGIN).hostname;
			const refusal = enrollmentRefusal(register, authenticators.length);
			if (refusal) return yield* precondition(refusal);
			const options = register
				? yield* fromPromise(() =>
					generateRegistrationOptions({
						rpID,
						rpName: 'Beepboop',
						userName: subject,
						userID: new TextEncoder().encode(subject),
						excludeCredentials: authenticators.map(authenticator => ({ id: authenticator.id })),
						authenticatorSelection: {
							authenticatorAttachment: 'cross-platform',
							userVerification: 'required',
							residentKey: 'discouraged',
						},
						preferredAuthenticatorType: 'securityKey',
						supportedAlgorithmIDs: [-7, -257],
					})
				)
				: yield* fromPromise(() =>
					generateAuthenticationOptions({
						rpID,
						userVerification: 'required',
						allowCredentials: authenticators.map(authenticator => ({
							id: authenticator.id,
							transports: authenticator.transports,
						})),
					})
				);
			const id = crypto.randomUUID();
			const challenge: SecurityChallenge = {
				kind,
				subject,
				...(request.kind === 'register' && request.label !== undefined ? { label: request.label.slice(0, 80) } : {}),
				challenge: options.challenge,
			};
			yield* this.documents.open('security-challenge', id, challenge, securityChallengeLifetime);
			return { id, options };
		});
	}
	private register(
		subject: string,
		challenge: RegistrationChallenge,
		response: unknown,
		rpID: string,
	): Effect.Effect<{ proof?: string }, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const parsed = yield* decodeRequest(registrationResponse, response);
			const expectedChallenge = challenge.challenge;
			const result = yield* fromPromise(() =>
				verifyRegistrationResponse({
					response: parsed,
					expectedChallenge,
					expectedOrigin: this.env.APPLICATION_ORIGIN,
					expectedRPID: rpID,
					requireUserVerification: true,
					supportedAlgorithmIDs: [-7, -257],
				})
			);
			if (
				!result.verified
				|| result.registrationInfo.credentialBackedUp
				|| result.registrationInfo.credentialDeviceType !== 'singleDevice'
			) {
				return yield* precondition('A physical security key is required');
			}
			const registered = result.registrationInfo.credential;
			const authenticator: SavedAuthenticator = {
				id: registered.id,
				publicKey: base64(registered.publicKey),
				counter: registered.counter,
				...(registered.transports === undefined ? {} : { transports: registered.transports }),
				...(challenge.label === undefined ? {} : { label: challenge.label }),
			};
			const insert = challenge.kind === 'register-initial'
				? this.store.enrollInitial(subject, authenticator)
				: this.store.enroll(subject, authenticator);
			if ((yield* insert).meta.changes !== 1) {
				return yield* precondition('Initial key was already enrolled; authenticate with the existing key');
			}
			return {};
		});
	}
	verify(subject: string, id: string, response: unknown): Effect.Effect<{ proof?: string }, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const challenge = yield* this.documents.take('security-challenge', id);
			if (challenge === undefined) return yield* forbidden('Challenge expired; request a new authenticator challenge');
			if (challenge.subject !== subject) return yield* forbidden('Challenge subject mismatch');
			const rpID = new URL(this.env.APPLICATION_ORIGIN).hostname;
			if (challenge.kind !== 'authenticate') return yield* this.register(subject, challenge, response, rpID);
			const responseId = (yield* Effect.fromResult(record(response))).id;
			const stored = (yield* this.saved(subject)).find(entry => entry.authenticator.id === responseId);
			if (!stored) return yield* precondition('Unknown authenticator');
			const saved = stored.authenticator;
			const parsed = yield* decodeRequest(authenticationResponse, response);
			const expectedChallenge = challenge.challenge;
			const publicKey = yield* fromSync(() => bytes(saved.publicKey));
			const result = yield* fromPromise(() =>
				verifyAuthenticationResponse({
					response: parsed,
					expectedChallenge,
					expectedOrigin: this.env.APPLICATION_ORIGIN,
					expectedRPID: rpID,
					credential: { ...saved, publicKey },
					requireUserVerification: true,
				})
			);
			if (!result.verified) return yield* precondition('Authentication failed');
			const update = yield* this.store.replace(saved.id, stored.document, {
				...saved,
				counter: result.authenticationInfo.newCounter,
			});
			if (update.meta.changes !== 1) return yield* precondition('Authenticator changed during verification');
			return { proof: yield* grantElevation(this.documents, subject) };
		});
	}
	consume(subject: string, proof: string): Effect.Effect<void, DomainError> {
		return consumeElevation(this.documents, subject, proof);
	}
	list(subject: string): Effect.Effect<{ id: string; label: string }[], DomainError> {
		return this.authenticators(subject).pipe(
			Effect.map(authenticators =>
				authenticators.map(authenticator => ({ id: authenticator.id, label: authenticator.label ?? 'Authenticator' }))
			),
		);
	}
	removable(subject: string, id: string): Effect.Effect<void, DomainError> {
		return Effect.gen({ self: this }, function*() {
			const authenticators = yield* this.authenticators(subject);
			if (!authenticators.some(authenticator => authenticator.id === id)) {
				return yield* notFound('authenticator', 'Unknown authenticator', id);
			}
			if (authenticators.length < 2) return yield* precondition('Cannot remove the last enrolled key');
		});
	}
	remove(subject: string, id: string): Effect.Effect<void, DomainError> {
		return this.store.remove(subject, id).pipe(
			Effect.filterOrFail(
				result => result.meta.changes === 1,
				() => precondition('Cannot remove the last enrolled key or an unknown key'),
			),
			Effect.asVoid,
		);
	}
}
