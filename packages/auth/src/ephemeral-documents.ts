import { Schema } from 'effect';
import { loginSecretPattern } from '@/auth/session-secrets.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { matchesPattern, mutableStruct } from '@/kernel/schema/structs.ts';

const challengeFields = { subject: Schema.String, challenge: Schema.String };
const registrationFields = { ...challengeFields, label: Schema.optional(Schema.String) };
export const securityChallenge = Schema.Union([
	mutableStruct({ kind: Schema.Literal('authenticate'), ...challengeFields }),
	mutableStruct({ kind: Schema.Literal('register-initial'), ...registrationFields }),
	mutableStruct({ kind: Schema.Literal('register-additional'), ...registrationFields }),
]);
export type SecurityChallenge = Decoded<typeof securityChallenge>;

export const loginFlow = mutableStruct({
	state: Schema.String,
	verifier: Schema.String,
	cliChallenge: Schema.NullOr(Schema.String.check(matchesPattern(loginSecretPattern))),
	return: Schema.String,
}).pipe(Schema.encodeKeys({ cliChallenge: 'cli' }));
export type LoginFlow = Decoded<typeof loginFlow>;

export const ephemeralDocuments = {
	'login-flow': loginFlow,
	'security-challenge': securityChallenge,
	elevation: mutableStruct({ subject: Schema.String }),
	'cli-approval': mutableStruct({ subject: Schema.String }),
} as const;
export type EphemeralDocumentKind = keyof typeof ephemeralDocuments;
export type EphemeralDocument<K extends EphemeralDocumentKind> = Decoded<(typeof ephemeralDocuments)[K]>;
