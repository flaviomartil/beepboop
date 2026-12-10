import { expect, test } from 'bun:test';
import { Effect } from 'effect';
import { repositoryNameParts } from '@/domain/repository-name.ts';
import { githubApiOrigin, githubUserAgent } from '@/github/origins.ts';
import { workflowRunSchema } from '@/github/resources.ts';
import { GitHubRejection, githubRequest } from '@/github/transport.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';

function answering(status: number, message: string, headers: Record<string, string> = {}) {
	const requests: { url: string; userAgent: string | null }[] = [];
	const transport: Fetcher = async (input, init) => {
		requests.push({ url: String(input), userAgent: new Headers(init?.headers).get('user-agent') });
		return Response.json({ message }, { status, headers });
	};
	return { requests, transport };
}

async function rejection(status: number, message: string, headers?: Record<string, string>) {
	const { transport } = answering(status, message, headers);
	const failure = await Effect.runPromise(Effect.flip(githubRequest(transport, '/repos/octo/widget', 'token', 'POST')));
	if (!(failure instanceof GitHubRejection)) throw new Error('Expected a GitHub rejection');
	return failure;
}

test('GitHub rejections name the problem their status describes', async () => {
	expect((await rejection(401, 'Bad credentials')).problem).toEqual({
		code: 'forbidden',
		reason: expect.stringContaining('Bad credentials'),
	});
	expect((await rejection(403, 'Resource not accessible by integration')).problem.code).toBe('forbidden');
	const limited = await rejection(403, 'API rate limit exceeded', { 'retry-after': '30' });
	expect(limited.problem).toEqual({ code: 'upstream', service: 'github', retryable: true });
	expect(limited.retryAt).toBeNumber();
	expect((await rejection(429, 'Too many requests')).problem.code).toBe('upstream');
	const unprocessable = await rejection(422, 'Validation Failed');
	expect(unprocessable.problem.code).toBe('precondition');
	expect(unprocessable.status).toBe(422);
});

test('GitHub requests go to the API origin with the Beepboop user agent', async () => {
	const { requests, transport } = answering(200, 'ok');
	await Effect.runPromise(githubRequest(transport, '/repos/octo/widget', 'token'));
	expect(requests).toEqual([{ url: `${githubApiOrigin}/repos/octo/widget`, userAgent: githubUserAgent }]);
});

test('a repository name splits into its owner and repository only when it is a valid full name', () => {
	expect(repositoryNameParts('octo/widget')).toEqual({ owner: 'octo', repository: 'widget' });
	expect(repositoryNameParts('octo/..')).toBeUndefined();
	expect(repositoryNameParts('widget')).toBeUndefined();
	expect(repositoryNameParts('octo/widget/extra')).toBeUndefined();
});

test('a workflow run keeps a status, conclusion and event that GitHub adds later', () => {
	const run = decodeSync(workflowRunSchema, {
		id: 1,
		repository: { id: 2 },
		display_title: 'Release',
		path: '.github/workflows/release.yml',
		event: 'future_event',
		status: 'future_status',
		conclusion: 'future_conclusion',
		head_sha: 'a'.repeat(40),
		head_branch: null,
		run_attempt: 1,
	});
	expect([run.event, run.status, run.conclusion].map(value => String(value))).toEqual([
		'future_event',
		'future_status',
		'future_conclusion',
	]);
	expect(decodeSync(workflowRunSchema, { ...run, status: 'completed', conclusion: 'success' }).conclusion).toBe(
		'success',
	);
});
