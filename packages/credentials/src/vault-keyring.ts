import { Result, Schema } from 'effect';
import { bytes } from '@/kernel/crypto/base64.ts';
import { mutableRecord, safeDecode } from '@/kernel/schema/structs.ts';

export const vaultKeyLength = 32;

export interface VaultKeyring {
	readonly keys: ReadonlyMap<string, Uint8Array<ArrayBuffer>>;
	readonly activeKeyId: string;
}

export interface VaultKeyringBindings {
	readonly VAULT_KEYS: string;
	readonly VAULT_ACTIVE_KEY: string;
}

export type VaultKeyringProblem =
	| { readonly _tag: 'KeysNotJsonObjectOfStrings' }
	| { readonly _tag: 'KeyNotBase64'; readonly keyId: string }
	| { readonly _tag: 'KeyWrongLength'; readonly keyId: string; readonly length: number }
	| { readonly _tag: 'ActiveKeyMissing'; readonly activeKeyId: string };

const vaultKeysJson = Schema.fromJsonString(mutableRecord(Schema.String, Schema.String));

export function describeVaultKeyringProblem(problem: VaultKeyringProblem): string {
	switch (problem._tag) {
		case 'KeysNotJsonObjectOfStrings':
			return 'VAULT_KEYS must be a JSON object of strings';
		case 'KeyNotBase64':
			return `VAULT_KEYS.${problem.keyId} must be base64`;
		case 'KeyWrongLength':
			return `VAULT_KEYS.${problem.keyId} must decode to ${vaultKeyLength} bytes, not ${problem.length}`;
		case 'ActiveKeyMissing':
			return `VAULT_ACTIVE_KEY ${problem.activeKeyId} is not a key in VAULT_KEYS`;
	}
}

export function parseVaultKeyring(bindings: VaultKeyringBindings): Result.Result<VaultKeyring, VaultKeyringProblem> {
	const encoded = safeDecode(vaultKeysJson, bindings.VAULT_KEYS);
	if (!encoded.success) return Result.fail({ _tag: 'KeysNotJsonObjectOfStrings' });
	const keys = new Map<string, Uint8Array<ArrayBuffer>>();
	for (const [keyId, value] of Object.entries(encoded.data)) {
		const decoded = Result.try(() => bytes(value));
		if (Result.isFailure(decoded)) return Result.fail({ _tag: 'KeyNotBase64', keyId });
		if (decoded.success.length !== vaultKeyLength) {
			return Result.fail({ _tag: 'KeyWrongLength', keyId, length: decoded.success.length });
		}
		keys.set(keyId, decoded.success);
	}
	if (!keys.has(bindings.VAULT_ACTIVE_KEY)) {
		return Result.fail({ _tag: 'ActiveKeyMissing', activeKeyId: bindings.VAULT_ACTIVE_KEY });
	}
	return Result.succeed({ keys, activeKeyId: bindings.VAULT_ACTIVE_KEY });
}
