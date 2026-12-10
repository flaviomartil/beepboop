import { expect, test } from 'bun:test';
import { Effect, Result } from 'effect';
import type { GitHubRunConclusion, GitHubRunEvent } from '@/github/run-values.ts';
import { handledWebhookEvent, isInstallationWebhookEvent, repositoryInboxEvent } from '@/github/webhooks.ts';
import { requestBody } from '@/server/request-body.ts';

const conclusion: GitHubRunConclusion = 'success';
const event: GitHubRunEvent = 'push';
const run = { id: 9, conclusion, event, path: '.github/workflows/release.yml' };

test('only repository and installation events are handled', () => {
	expect(handledWebhookEvent('release')).toBe('release');
	expect(handledWebhookEvent('installation_repositories')).toBe('installation_repositories');
	expect(handledWebhookEvent('check_suite')).toBeUndefined();
	expect(handledWebhookEvent(null)).toBeUndefined();
	expect(isInstallationWebhookEvent('installation')).toBe(true);
	expect(isInstallationWebhookEvent('push')).toBe(false);
});

test('repository webhooks decode into inbox events', () => {
	expect(repositoryInboxEvent('push', { ref: 'refs/heads/main' })).toEqual(
		Result.succeed({ kind: 'push', ref: 'refs/heads/main' }),
	);
	expect(repositoryInboxEvent('release', { action: 'published', release: { tag_name: 'v1.0.0' } })).toEqual(
		Result.succeed({ kind: 'release', action: 'published', tag: 'v1.0.0' }),
	);
	expect(repositoryInboxEvent('workflow_run', { action: 'completed', workflow_run: run })).toEqual(
		Result.succeed({ kind: 'workflow_run', action: 'completed', run: { ...run, headRepositoryId: null } }),
	);
	expect(
		repositoryInboxEvent('workflow_run', {
			action: 'completed',
			workflow_run: { ...run, conclusion: null, head_repository: { id: 4 } },
		}),
	).toEqual(
		Result.succeed({
			kind: 'workflow_run',
			action: 'completed',
			run: { ...run, conclusion: null, headRepositoryId: 4 },
		}),
	);
});

test('a workflow run value GitHub adds later decodes as an unknown value and keeps its text', () => {
	const decoded = repositoryInboxEvent('workflow_run', {
		action: 'reviewed',
		workflow_run: { ...run, conclusion: 'future_conclusion', event: 'future_event' },
	});
	const inbox = Result.getOrThrow(decoded);
	const values = inbox?.kind === 'workflow_run' ? [inbox.action, inbox.run.conclusion, inbox.run.event] : [];
	expect(values.map(value => String(value))).toEqual(['reviewed', 'future_conclusion', 'future_event']);
});

test('a malformed repository webhook is refused instead of losing its fields', () => {
	expect(Result.isFailure(repositoryInboxEvent('release', { action: 'published', release: {} }))).toBe(true);
	expect(Result.isFailure(repositoryInboxEvent('push', {}))).toBe(true);
	expect(Result.isFailure(repositoryInboxEvent('workflow_run', { action: 'completed', workflow_run: {} }))).toBe(true);
});

test('a pull request that neither merges nor edits an open pull request concerns no automation', () => {
	expect(repositoryInboxEvent('pull_request', { action: 'opened' })).toEqual(Result.succeed(undefined));
	expect(
		repositoryInboxEvent('pull_request', { action: 'closed', pull_request: { number: 3, merged: false } }),
	).toEqual(Result.succeed(undefined));
	expect(repositoryInboxEvent('pull_request', { action: 'edited', pull_request: { state: 'closed' } })).toEqual(
		Result.succeed(undefined),
	);
});

test('a request body is read whole, and a missing or oversized body is refused', async () => {
	const read = (request: Request) => Effect.runPromise(Effect.result(requestBody(request)));
	const sent = await read(new Request('https://test/api', { method: 'POST', body: '{"a":1}' }));
	expect(Result.map(sent, bytes => new TextDecoder().decode(bytes))).toEqual(Result.succeed('{"a":1}'));
	const missing = await read(new Request('https://test/api', { method: 'POST' }));
	expect(Result.isFailure(missing) && missing.failure.message).toBe('Missing body');
	const large = await read(new Request('https://test/api', { method: 'POST', body: 'x'.repeat(1_048_577) }));
	expect(Result.isFailure(large) && large.failure.message).toBe('Body too large');
});
