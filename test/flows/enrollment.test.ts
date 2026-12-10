import { expect, spyOn, test } from 'bun:test';
import { KeyObject, sign } from 'node:crypto';
import { bearer, field, text } from '@root/test/support/http.ts';
import type { World } from '@root/test/support/world.ts';
import { adminSubject, eachWorld, origin } from '@root/test/support/world.ts';
import { Effect } from 'effect';
import type { CborValue } from '@/cli/fido2/cbor.ts';
import { encode } from '@/cli/fido2/cbor.ts';

let world: World;
eachWorld(created => {
	world = created;
});

async function registration(challenge: string, keys?: CryptoKeyPair) {
	const pair = keys
		?? await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
	const publicKey = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
	const cose = await Effect.runPromise(Effect.fromResult(encode(new Map<number, CborValue>([
		[1, 2],
		[3, -7],
		[-1, 1],
		[-2, publicKey.slice(1, 33)],
		[-3, publicKey.slice(33)],
	]))));
	const credentialId = crypto.getRandomValues(new Uint8Array(32));
	const rpIdHash = new Uint8Array(
		await crypto.subtle.digest('SHA-256', new TextEncoder().encode(new URL(origin).hostname)),
	);
	const authData = new Uint8Array([
		...rpIdHash,
		0x45,
		0,
		0,
		0,
		0,
		...new Uint8Array(16),
		0,
		credentialId.length,
		...credentialId,
		...cose,
	]);
	const attestation = await Effect.runPromise(Effect.fromResult(encode(new Map<string, CborValue>([
		['fmt', 'none'],
		['attStmt', new Map()],
		['authData', authData],
	]))));
	const id = Buffer.from(credentialId).toString('base64url');
	return {
		id,
		rawId: id,
		type: 'public-key',
		clientExtensionResults: {},
		response: {
			clientDataJSON: Buffer.from(JSON.stringify({ type: 'webauthn.create', challenge, origin })).toString('base64url'),
			attestationObject: Buffer.from(attestation).toString('base64url'),
		},
	};
}

test.each(
	[
		['omitted', {}, true, 200],
		['null', { userHandle: null }, true, 200],
		['string', { userHandle: Buffer.from(adminSubject).toString('base64url') }, true, 200],
		['invalid', { userHandle: 42 }, true, 400],
		['omitted with a bad signature', {}, false, 422],
	] as const,
)('authentication handles %s userHandle', async (_name, userHandle, validSignature, status) => {
	const api = bearer(world, await world.cliSession());
	const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
	const enrollment = await api('/api/authenticators/options', { kind: 'register' });
	const credential = await registration(text(field(enrollment.body, 'options'), 'challenge'), pair);
	expect(
		(await api('/api/authenticators/verify', {
			id: text(enrollment.body, 'id'),
			response: credential,
		})).status,
	).toBe(200);
	const authentication = await api('/api/authenticators/options', { kind: 'authenticate' });
	expect(authentication.status).toBe(200);
	const clientDataJSON = Buffer.from(JSON.stringify({
		type: 'webauthn.get',
		challenge: text(field(authentication.body, 'options'), 'challenge'),
		origin,
	}));
	const rpIdHash = new Uint8Array(
		await crypto.subtle.digest('SHA-256', new TextEncoder().encode(new URL(origin).hostname)),
	);
	const authenticatorData = Buffer.from([...rpIdHash, 0x05, 0, 0, 0, 1]);
	const clientDataHash = Buffer.from(await crypto.subtle.digest('SHA-256', clientDataJSON));
	const signature = sign(
		'sha256',
		validSignature ? Buffer.concat([authenticatorData, clientDataHash]) : Buffer.from('wrong assertion'),
		KeyObject.from(pair.privateKey),
	);
	const verified = await api('/api/authenticators/verify', {
		id: text(authentication.body, 'id'),
		response: {
			id: credential.id,
			rawId: credential.rawId,
			type: 'public-key',
			clientExtensionResults: {},
			response: {
				clientDataJSON: clientDataJSON.toString('base64url'),
				authenticatorData: authenticatorData.toString('base64url'),
				signature: signature.toString('base64url'),
				...userHandle,
			},
		},
	});
	expect(verified.status).toBe(status);
	if (status === 200) expect(text(verified.body, 'proof')).not.toBe('');
	else expect(verified.body).not.toHaveProperty('proof');
});

test('a challenge request names its kind', async () => {
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/authenticators/options', { kind: 'register' })).status).toBe(200);
	const refused = await api('/api/authenticators/options', { kind: 'authenticate' });
	expect([refused.status, text(refused.body, 'error')]).toEqual([422, 'Enroll an authenticator first.']);
	expect((await api('/api/authenticators/options', { register: true })).status).toBe(400);
});

test('two initial enrollment challenges can commit only one first key', async () => {
	const api = bearer(world, await world.cliSession());
	const first = await api('/api/authenticators/options', { kind: 'register' });
	const second = await api('/api/authenticators/options', { kind: 'register' });
	expect(first.status).toBe(200);
	expect(second.status).toBe(200);
	const firstKey = await registration(text(field(first.body, 'options'), 'challenge'));
	const secondKey = await registration(text(field(second.body, 'options'), 'challenge'));
	for (const [options, response, expected] of [[first, firstKey, 200], [second, secondKey, 422]] as const) {
		const verified = await api('/api/authenticators/verify', { id: text(options.body, 'id'), response });
		expect(verified.status).toBe(expected);
	}
	expect(world.db.execute('SELECT id FROM authenticators WHERE subject=?', [adminSubject]).rows)
		.toEqual([{ id: firstKey.id }]);
});

test('enrollment racing the credential read retains the guarded initial mode', async () => {
	const api = bearer(world, await world.cliSession());
	const execute = world.db.execute.bind(world.db);
	let injected = false;
	spyOn(world.db, 'execute').mockImplementation((query, values) => {
		const result = execute(query, values);
		if (!injected && query === 'SELECT document FROM authenticators WHERE subject=?') {
			injected = true;
			execute('INSERT INTO authenticators(id,subject,document) VALUES(?,?,?)', [
				'a2V5',
				adminSubject,
				JSON.stringify({ id: 'a2V5', publicKey: 'AQID', counter: 0 }),
			]);
		}
		return result;
	});
	const options = await api('/api/authenticators/options', { kind: 'register' });
	expect(injected).toBe(true);
	expect(options.status).toBe(200);
	const response = await registration(text(field(options.body, 'options'), 'challenge'));
	expect((await api('/api/authenticators/verify', { id: text(options.body, 'id'), response })).status).toBe(422);
	expect(execute('SELECT id FROM authenticators WHERE subject=?', [adminSubject]).rows).toEqual([{ id: 'a2V5' }]);
});

test('additional enrollment requires fresh proof and consumes it only once', async () => {
	const api = bearer(world, await world.cliSession());
	const initial = await api('/api/authenticators/options', { kind: 'register' });
	const initialKey = await registration(text(field(initial.body, 'options'), 'challenge'));
	expect(
		(await api('/api/authenticators/verify', {
			id: text(initial.body, 'id'),
			response: initialKey,
		})).status,
	).toBe(200);
	expect((await api('/api/authenticators/options', { kind: 'register' })).status).toBe(403);
	await world.elevate();
	const additional = await api('/api/authenticators/options', { kind: 'register', proof: 'proof' });
	expect(additional.status).toBe(200);
	expect((await api('/api/authenticators/options', { kind: 'register', proof: 'proof' })).status).toBe(403);
	const additionalKey = await registration(text(field(additional.body, 'options'), 'challenge'));
	expect(
		(await api('/api/authenticators/verify', {
			id: text(additional.body, 'id'),
			response: additionalKey,
		})).status,
	).toBe(200);
	expect(
		world.db.execute('SELECT id FROM authenticators WHERE subject=? ORDER BY id', [adminSubject]).rows.map(row =>
			row.id
		),
	)
		.toEqual([initialKey.id, additionalKey.id].sort());
});

test('overlapping additional enrollment requests redeem the same proof only once', async () => {
	const api = bearer(world, await world.cliSession());
	const initial = await api('/api/authenticators/options', { kind: 'register' });
	const initialKey = await registration(text(field(initial.body, 'options'), 'challenge'));
	expect((await api('/api/authenticators/verify', { id: text(initial.body, 'id'), response: initialKey })).status).toBe(
		200,
	);
	await world.elevate();
	const first = api('/api/authenticators/options', { kind: 'register', proof: 'proof' });
	const second = api('/api/authenticators/options', { kind: 'register', proof: 'proof' });
	const replies = await Promise.all([first, second]);
	expect(replies.map(reply => reply.status).sort()).toEqual([200, 403]);
	expect(world.db.execute('SELECT id FROM authenticators WHERE subject=?', [adminSubject]).rows)
		.toEqual([{ id: initialKey.id }]);
});

test('legacy enrollment challenges expire instead of inferring an authorized mode', async () => {
	const api = bearer(world, await world.cliSession());
	world.db.execute('INSERT INTO ephemeral_documents(id,kind,document,expires_at) VALUES(?,?,?,?)', [
		'legacy',
		'security-challenge',
		JSON.stringify({ subject: adminSubject, register: true, first: false, challenge: 'old' }),
		Date.now() + 120_000,
	]);
	expect((await api('/api/authenticators/verify', { id: 'legacy', response: {} })).status).toBe(403);
	expect(world.db.execute('SELECT id FROM authenticators', []).rows).toHaveLength(0);
});

test('CLI logout revokes the bearer session once and refuses other bearers', async () => {
	const token = await world.cliSession();
	const logout = (authorization: string) =>
		world.handle(
			new Request(`${origin}/auth/cli/logout`, { method: 'POST', headers: { Authorization: authorization } }),
		);
	expect((await logout(`Bearer ${token}0`)).status).toBe(401);
	expect((await logout(`Basic ${token}`)).status).toBe(401);
	expect((await logout(`Bearer ${token}`)).status).toBe(200);
	expect((await logout(`Bearer ${token}`)).status).toBe(401);
	expect(world.db.execute('SELECT id FROM cli_sessions', []).rows).toHaveLength(0);
});
