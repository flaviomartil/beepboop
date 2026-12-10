import { expect, spyOn, test } from 'bun:test';
import { Effect, Result } from 'effect';
import { preparationMode } from '@/actions/prepare.ts';
import { deprecatedBeginOperation, executionIdFrom, failureOf, requestBody } from '@/actions/protocol.ts';
import { credentialEnvironmentInput } from '@/actions/publish.ts';
import { pullRequestGitHub } from '@/actions/pull-request.ts';

function warnings(run: () => void): string[] {
	const log = spyOn(console, 'log').mockImplementation(() => {});
	try {
		run();
		return log.mock.calls.map(call => String(call[0]));
	} finally {
		log.mockRestore();
	}
}

test('an observed begin without an operation falls back to publish and warns', () => {
	let body: unknown;
	expect(warnings(() => {
		body = Result.getOrThrow(requestBody('begin', { STREAM: 'main', VERSION: '1.2.3' }, 0));
	})).toEqual([expect.stringMatching(/^::warning::Set the operation input of actions\/begin/)]);
	expect(body).toEqual({ stream: 'main', operation: deprecatedBeginOperation, version: '1.2.3' });
	expect(Result.getOrThrow(requestBody('begin', { STREAM: 'main', OPERATION: 'release' }, 0))).toEqual({
		stream: 'main',
		operation: 'release',
	});
});

test('a begin with an execution ID sends only that ID, from the input or the job environment', () => {
	expect(Result.getOrThrow(requestBody('begin', { EXECUTION_ID: 'e1', STREAM: 'main' }, 0))).toEqual({
		executionId: 'e1',
	});
	expect(executionIdFrom({ BEEPBOOP_EXECUTION_ID: 'e2' })).toBe('e2');
	expect(executionIdFrom({ EXECUTION_ID: '', BEEPBOOP_EXECUTION_ID: '' })).toBeUndefined();
});

test('credential aliases and the version tag receipt are parsed before the request', () => {
	expect(Result.isFailure(requestBody('credentials', { EXECUTION_ID: 'e1', ALIASES: '[1]' }, 0))).toBe(true);
	expect(Result.getOrThrow(requestBody('credentials', { EXECUTION_ID: 'e1', ALIASES: '["npm-token"]' }, 0)))
		.toEqual({ executionId: 'e1', aliases: ['npm-token'] });
	const tag = { name: 'v1.2.3', oid: 'a'.repeat(40), commit: 'b'.repeat(40) };
	expect(Result.getOrThrow(requestBody('refs-complete', { EXECUTION_ID: 'e1', VERSION_TAG: JSON.stringify(tag) }, 0)))
		.toEqual({ executionId: 'e1', versionTag: tag });
	expect(Result.isFailure(requestBody('refs-complete', { EXECUTION_ID: 'e1', VERSION_TAG: '{"name":1}' }, 0)))
		.toBe(true);
});

test('a failure body that is no error envelope reports only the HTTP status', async () => {
	const failure = await Effect.runPromise(failureOf(Response.json(['unexpected'], { status: 500 })));
	expect(failure).toEqual({ message: 'Beepboop request failed: HTTP 500', retryable: false });
	const upstream = await Effect.runPromise(
		failureOf(Response.json({ error: 'GitHub is down', problem: { code: 'upstream' } }, { status: 502 })),
	);
	expect(upstream).toEqual({ message: 'Beepboop request failed: HTTP 502 upstream: GitHub is down', retryable: true });
});

test('the deprecated credentials input of the publish action still maps credentials and warns', () => {
	expect(warnings(() => {
		expect(credentialEnvironmentInput({ CREDENTIAL_ENV: '{"NPM_TOKEN":"npm-token"}' })).toBe(
			'{"NPM_TOKEN":"npm-token"}',
		);
		expect(credentialEnvironmentInput({})).toBe('{}');
	})).toEqual([]);
	let mapped = '';
	expect(warnings(() => {
		mapped = credentialEnvironmentInput({ CREDENTIAL_ENV: '{}', DEPRECATED_CREDENTIALS: '{"NPM_TOKEN":"old"}' });
	})).toEqual(['::warning::The credentials input of actions/publish is deprecated; use credential-env']);
	expect(mapped).toBe('{"NPM_TOKEN":"old"}');
});

test('the preparation mode is apply or submit', () => {
	expect(Result.getOrThrow(preparationMode('apply'))).toBe('apply');
	expect(Result.getOrThrow(preparationMode('submit'))).toBe('submit');
	const refused = preparationMode('merge');
	expect(Result.isFailure(refused) && refused.failure.message).toBe('Preparation mode must be apply or submit');
});

test('the pull request action refuses GitHub requests after its budget ends', async () => {
	let requested = false;
	const github = pullRequestGitHub('token', () => {
		requested = true;
		return Promise.resolve(Response.json({}));
	}, Date.now() - 1);
	const failure = await Effect.runPromise(Effect.flip(github.send('GET', '/repos/octo/widget', undefined)));
	expect(failure.message).toBe('The pull request action exceeded its 5-minute budget; inspect the branch and rerun');
	expect(requested).toBe(false);
});
