import { expect, test } from 'bun:test';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect, Exit, Layer, Result } from 'effect';
import { applicationLayerFromUnparsedBindings } from '@/automation/service.ts';
import { describeVaultKeyringProblem, parseVaultKeyring } from '@/credentials/vault-keyring.ts';

let world: World;
eachWorld(created => {
	world = created;
});

const key = (fill: number, length = 32) => Buffer.alloc(length, fill).toString('base64');

test('a keyring with an active key parses into key bytes', () => {
	const parsed = parseVaultKeyring({ VAULT_KEYS: JSON.stringify({ v1: key(1), v2: key(2) }), VAULT_ACTIVE_KEY: 'v2' });
	expect(Result.isSuccess(parsed) && parsed.success.activeKeyId).toBe('v2');
	expect(Result.isSuccess(parsed) && [...parsed.success.keys.keys()]).toEqual(['v1', 'v2']);
	expect(Result.isSuccess(parsed) && parsed.success.keys.get('v1')).toEqual(new Uint8Array(32).fill(1));
});

test.each([
	['not JSON', 'v1', 'VAULT_KEYS must be a JSON object of strings'],
	[JSON.stringify({ v1: 7 }), 'v1', 'VAULT_KEYS must be a JSON object of strings'],
	[JSON.stringify({ v1: '%%%' }), 'v1', 'VAULT_KEYS.v1 must be base64'],
	[JSON.stringify({ v1: key(1, 16) }), 'v1', 'VAULT_KEYS.v1 must decode to 32 bytes, not 16'],
	[JSON.stringify({ v1: key(1) }), 'v2', 'VAULT_ACTIVE_KEY v2 is not a key in VAULT_KEYS'],
])('the keyring %p with active key %p is refused: %s', (keys, active, message) => {
	const parsed = parseVaultKeyring({ VAULT_KEYS: keys, VAULT_ACTIVE_KEY: active });
	expect(Result.isFailure(parsed) && describeVaultKeyringProblem(parsed.failure)).toBe(message);
});

test('the application layer refuses unparsed bindings with a broken keyring', async () => {
	const exit = await Effect.runPromiseExit(
		Layer.build(applicationLayerFromUnparsedBindings({ ...world.env, VAULT_ACTIVE_KEY: 'v9' })).pipe(Effect.scoped),
	);
	expect(Exit.isFailure(exit) && String(exit.cause)).toContain('VAULT_ACTIVE_KEY v9 is not a key in VAULT_KEYS');
});
