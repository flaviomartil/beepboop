import { expect, test } from 'bun:test';
import { TestD1 } from '@root/test/support/d1.ts';
import { Effect, Schema } from 'effect';
import { open } from 'tweetnacl-sealedbox-js';
import { CredentialStore } from '@/credentials/adapters/d1/credentials.ts';
import { GrantStore } from '@/credentials/adapters/d1/grants.ts';
import { SecretDeliveryStore } from '@/credentials/adapters/d1/secret-deliveries.ts';
import { githubSecretWriter } from '@/credentials/adapters/github/secret-writer.ts';
import { webCryptoCipher } from '@/credentials/adapters/webcrypto/cipher.ts';
import { requestGrant } from '@/credentials/grant.ts';
import { Vault } from '@/credentials/vault.ts';
import { decode } from '@/domain/parsing/schema-result.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import type { Permissions } from '@/github/app.ts';
import type { SecretTarget } from '@/github/secrets.ts';
import { putSecret } from '@/github/secrets.ts';
import type { GitHubRequests } from '@/github/transport.ts';
import { base64, bytes } from '@/kernel/crypto/base64.ts';
import { mutableStruct } from '@/kernel/schema/structs.ts';
import { AuditStore } from '@/persistence/d1/audit.ts';

interface Exchange {
	method: string;
	path: string;
	token: string;
	body: unknown;
}

const sealedSecret = mutableStruct({ encrypted_value: Schema.String, key_id: Schema.String });
const jwk = mutableStruct({ x: Schema.String, d: Schema.String });

async function keyPair() {
	const pair = await crypto.subtle.generateKey({ name: 'X25519' }, true, ['deriveBits']);
	if (!('privateKey' in pair)) throw new Error('X25519 returned a single key');
	const { x, d } = Schema.decodeUnknownSync(jwk)(await crypto.subtle.exportKey('jwk', pair.privateKey));
	return { publicKey: Buffer.from(x, 'base64url'), secretKey: Buffer.from(d, 'base64url') };
}

function fakeGitHub(publicKey: Uint8Array) {
	const exchanges: Exchange[] = [];
	const github: GitHubRequests = {
		call: (path, token, method = 'GET', body) =>
			Effect.sync(() => {
				exchanges.push({ method, path, token, body });
				return null;
			}),
		read: (schema, path, token, method = 'GET', body) =>
			Effect.suspend(() => {
				exchanges.push({ method, path, token, body });
				return Effect.fromResult(decode(schema, { key: base64(publicKey), key_id: 'key-7' }));
			}),
	};
	return { exchanges, github };
}

for (
	const [name, target, path] of [
		[
			'a repository secret',
			{ scope: 'repository', repository: 'octo/widget' },
			'/repos/octo/widget/actions/secrets',
		],
		[
			'an environment secret',
			{ scope: 'environment', repositoryId: 42, environment: 'release/npm' },
			'/repositories/42/environments/release%2Fnpm/secrets',
		],
	] satisfies [string, SecretTarget, string][]
) {
	test(`${name} is sealed to the public key and written under its path`, async () => {
		const keys = await keyPair();
		const fake = fakeGitHub(keys.publicKey);
		await Effect.runPromise(putSecret(fake.github, target, 'NPM_TOKEN', 'hunter2', 'token-1'));
		expect(fake.exchanges.map(({ method, path, token }) => [method, path, token])).toEqual([
			['GET', `${path}/public-key`, 'token-1'],
			['PUT', `${path}/NPM_TOKEN`, 'token-1'],
		]);
		const put = Schema.decodeUnknownSync(sealedSecret)(fake.exchanges[1]?.body);
		expect(put.key_id).toBe('key-7');
		const opened = open(bytes(put.encrypted_value), keys.publicKey, keys.secretKey);
		expect(opened && new TextDecoder().decode(opened)).toBe('hunter2');
	});
}

test('delivering secrets writes each secret grant with its scope and records the outcome', async () => {
	const db = new TestD1();
	const stores = {
		credentials: new CredentialStore(db),
		grants: new GrantStore(db),
		deliveries: new SecretDeliveryStore(db),
	};
	const vault = new Vault(
		new AuditStore(db),
		stores,
		webCryptoCipher({ keys: new Map([['v1', new Uint8Array(32).fill(3)]]), activeKeyId: 'v1' }),
	);
	const grant = (fields: Record<string, unknown>) =>
		requestGrant({
			alias: 'npm-token',
			repositoryId: 42,
			repository: 'octo/widget',
			operation: releaseOperation,
			workflow: 'release.yml',
			ref: 'refs/heads/main',
			secretName: 'NPM_TOKEN',
			...fields,
		});
	const keys = await keyPair();
	const fake = fakeGitHub(keys.publicKey);
	const tokens: Permissions[] = [];
	const writer = githubSecretWriter({
		...fake.github,
		token: (_name, _id, permissions) => Effect.sync(() => (tokens.push(permissions), 'token-1')),
	});
	const outcomes = await Effect.runPromise(Effect.gen(function*() {
		yield* vault.replace('npm-token', 'hunter2', { kind: 'admin', subject: 'admin' });
		yield* vault.grant(yield* grant({ id: 'repository', delivery: 'repository' }), { kind: 'admin', subject: 'admin' });
		yield* vault.grant(yield* grant({ id: 'environment', delivery: 'environment', environment: 'release' }), {
			kind: 'admin',
			subject: 'admin',
		});
		yield* vault.grant(yield* grant({ id: 'runtime', delivery: 'runtime' }), { kind: 'admin', subject: 'admin' });
		return yield* vault.deliverSecrets('npm-token', writer, { kind: 'admin', subject: 'admin' });
	}));
	expect(outcomes).toEqual([{ id: 'repository', state: 'succeeded' }, { id: 'environment', state: 'succeeded' }]);
	expect(tokens).toEqual([{ secrets: 'write', contents: 'read' }, { environments: 'write', contents: 'read' }]);
	expect(fake.exchanges.filter(exchange => exchange.method === 'PUT').map(exchange => exchange.path)).toEqual([
		'/repos/octo/widget/actions/secrets/NPM_TOKEN',
		'/repositories/42/environments/release/secrets/NPM_TOKEN',
	]);
	const deliveries = await Effect.runPromise(stores.deliveries.list());
	expect([...deliveries].sort((left, right) => left.grantId.localeCompare(right.grantId))).toEqual([
		expect.objectContaining({ grantId: 'environment', version: 1, state: 'succeeded' }),
		expect.objectContaining({ grantId: 'repository', version: 1, state: 'succeeded' }),
	]);
});
