import type { Effect } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';

export interface SealedValue {
	readonly iv: string;
	readonly ciphertext: string;
}

export interface Cipher {
	readonly activeKeyId: string;
	seal(additionalData: string, value: string): Effect.Effect<SealedValue, DomainError>;
	open(keyId: string, additionalData: string, sealed: SealedValue): Effect.Effect<string, DomainError>;
}
