import { Effect } from 'effect';
import type { Cipher } from '@/credentials/cipher.ts';
import type { VaultKeyring } from '@/credentials/vault-keyring.ts';
import { fromPromise } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { base64, bytes } from '@/kernel/crypto/base64.ts';

export function webCryptoCipher(keyring: VaultKeyring): Cipher {
	const key = (id: string): Effect.Effect<CryptoKey, DomainError> =>
		Effect.gen(function*() {
			const raw = keyring.keys.get(id);
			if (!raw) return yield* precondition('Encryption key unavailable');
			return yield* fromPromise(() => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']));
		});
	return {
		activeKeyId: keyring.activeKeyId,
		seal: (additionalData, value) =>
			Effect.gen(function*() {
				const iv = crypto.getRandomValues(new Uint8Array(12));
				const active = yield* key(keyring.activeKeyId);
				const ciphertext = yield* fromPromise(() =>
					crypto.subtle.encrypt(
						{ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(additionalData) },
						active,
						new TextEncoder().encode(value),
					)
				);
				return { ciphertext: base64(new Uint8Array(ciphertext)), iv: base64(iv) };
			}),
		open: (keyId, additionalData, sealed) =>
			Effect.gen(function*() {
				const stored = yield* key(keyId);
				const clear = yield* fromPromise(() =>
					crypto.subtle.decrypt(
						{ name: 'AES-GCM', iv: bytes(sealed.iv), additionalData: new TextEncoder().encode(additionalData) },
						stored,
						bytes(sealed.ciphertext),
					)
				);
				return new TextDecoder().decode(clear);
			}),
	};
}
