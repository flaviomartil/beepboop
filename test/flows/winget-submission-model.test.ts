import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { call, cliTransport } from '@root/test/support/client.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld, origin } from '@root/test/support/world.ts';
import { experimental_AstroContainer } from 'astro/container';
import { Effect, Result, Schema } from 'effect';
import { routes } from '@/contract/routes.ts';
import type {
	PendingWinGetSubmission,
	WinGetPlan,
	WinGetSubmission,
	WinGetSubmissionCheckOutcome,
} from '@/domain/winget-submission.ts';
import { openWinGetSubmissionStates, winGetSubmissionStates } from '@/domain/winget-submission.ts';
import { RepositoryGateway } from '@/github/repository-gateway.ts';
import { decodeSync, mutableStruct } from '@/kernel/schema/structs.ts';
import type { WinGetCommitCheckRuns, WinGetCommitStatus } from '@/publication/winget/submission.ts';
import {
	failedWinGetSubmission,
	parseSubmission,
	winGetSubmissionCheckOutcomeOfCommit,
	winGetSubmissionFromPullRequest,
	winGetSubmissionId,
	winGetSubmissionOpen,
	winGetSubmissionPullRequest,
	winGetSubmissionRetryable,
	winGetSubmissionReviewOutcomeOfPullRequestReviews,
} from '@/publication/winget/submission.ts';

let world: World;
eachWorld(created => {
	world = created;
});

const plan: WinGetPlan = {
	id: '42:10',
	repositoryId: 42,
	repository: 'octo/widget',
	releaseId: 10,
	tag: 'v1.1.0',
	version: '1.1.0',
	packageIdentifier: 'Octo.Widget',
	sourceSha: 'a'.repeat(40),
	configurationSha: 'b'.repeat(64),
	files: {},
	digest: 'c'.repeat(64),
	releaseUrl: 'https://github.com/octo/widget/releases/tag/v1.1.0',
};
const pullRequest = { number: 123, url: 'https://github.com/microsoft/winget-pkgs/pull/123', head: 'd'.repeat(40) };
const pending: PendingWinGetSubmission = { plan, state: 'pending', updatedAt: 1 };
const submissionOfEveryState: WinGetSubmission[] = [
	pending,
	{ plan, state: 'open', ...pullRequest, updatedAt: 1 },
	{ plan, state: 'merged', ...pullRequest, updatedAt: 1 },
	{ plan, state: 'closed', ...pullRequest, updatedAt: 1 },
	{ plan, state: 'failed', reason: 'GitHub refused the branch', updatedAt: 1 },
];

test('legacy WinGet documents load with review outcomes and only the fields of their state', () => {
	const stray = { number: 7, url: 'https://example.test/7', head: 'e'.repeat(40), checks: 'passed', reason: 'x' };
	expect(parseSubmission(JSON.stringify({ ...pending, ...stray, reviews: 'Awaiting review' }))).toEqual(pending);
	expect(
		parseSubmission(
			JSON.stringify({ plan, state: 'open', ...pullRequest, reviews: 'Changes requested', updatedAt: 1 }),
		),
	).toEqual({ plan, state: 'open', ...pullRequest, reviews: 'changes-requested', updatedAt: 1 });
	expect(
		parseSubmission(
			JSON.stringify({
				plan,
				state: 'merged',
				...pullRequest,
				checks: 'passed',
				reviews: 'Awaiting review',
				reason: 'x',
				updatedAt: 1,
			}),
		),
	).toEqual({ plan, state: 'merged', ...pullRequest, checks: 'passed', reviews: 'awaiting-review', updatedAt: 1 });
	expect(
		parseSubmission(
			JSON.stringify({ plan, state: 'closed', ...pullRequest, reviews: 'awaiting-review', updatedAt: 1 }),
		),
	).toEqual({ plan, state: 'closed', ...pullRequest, reviews: 'awaiting-review', updatedAt: 1 });
	expect(
		parseSubmission(
			JSON.stringify({
				plan,
				state: 'failed',
				...pullRequest,
				checks: 'failed',
				reviews: 'Awaiting review',
				reason: 'r',
				updatedAt: 1,
			}),
		),
	).toEqual({ plan, state: 'failed', ...pullRequest, reason: 'r', updatedAt: 1 });
	expect(parseSubmission(JSON.stringify({ plan, state: 'failed', number: 7, reason: 'r', updatedAt: 1 }))).toEqual({
		plan,
		state: 'failed',
		reason: 'r',
		updatedAt: 1,
	});
});

test('WinGet documents without the fields of their state, unknown values or broken JSON are refused', () => {
	for (
		const document of [
			JSON.stringify({ plan, state: 'open', updatedAt: 1 }),
			JSON.stringify({ plan, state: 'failed', updatedAt: 1 }),
			JSON.stringify({ plan, state: 'open', ...pullRequest, reviews: 'Approved', updatedAt: 1 }),
			JSON.stringify({ plan, state: 'open', ...pullRequest, checks: 'green', updatedAt: 1 }),
			JSON.stringify({ plan, state: 'draft', updatedAt: 1 }),
			'{"plan":',
		]
	) {
		expect(() => parseSubmission(document)).toThrow();
	}
});

test('every WinGet submission state round-trips through its stored document', () => {
	expect(submissionOfEveryState.map(submission => submission.state)).toEqual([...winGetSubmissionStates]);
	for (const submission of submissionOfEveryState) {
		expect(parseSubmission(JSON.stringify(submission))).toEqual(submission);
	}
	const failedWithPullRequest: WinGetSubmission = { plan, state: 'failed', ...pullRequest, reason: 'r', updatedAt: 1 };
	expect(parseSubmission(JSON.stringify(failedWithPullRequest))).toEqual(failedWithPullRequest);
});

test('pending and failed WinGet submissions are retryable, pending and open ones are reconciled', () => {
	expect(submissionOfEveryState.map(submission => [submission.state, winGetSubmissionRetryable(submission)])).toEqual([
		['pending', true],
		['open', false],
		['merged', false],
		['closed', false],
		['failed', true],
	]);
	expect(submissionOfEveryState.map(submission => [submission.state, winGetSubmissionOpen(submission)])).toEqual([
		['pending', true],
		['open', true],
		['merged', false],
		['closed', false],
		['failed', false],
	]);
	expect([...openWinGetSubmissionStates]).toEqual(['pending', 'open']);
});

test('a WinGet submission id joins the repository and release ids', () => {
	expect(winGetSubmissionId(42, 10)).toBe('42:10');
});

test('a failed WinGet submission keeps the pull request of the attempt it replaces', () => {
	expect(submissionOfEveryState.map(winGetSubmissionPullRequest)).toEqual([
		undefined,
		pullRequest,
		pullRequest,
		pullRequest,
		undefined,
	]);
	expect(failedWinGetSubmission(pending, 'GitHub refused the branch', 2)).toEqual({
		plan,
		state: 'failed',
		reason: 'GitHub refused the branch',
		updatedAt: 2,
	});
	expect(
		failedWinGetSubmission(
			{ plan, state: 'open', ...pullRequest, checks: 'passed', reviews: 'awaiting-review', updatedAt: 1 },
			'Save failed',
			2,
		),
	).toEqual({ plan, state: 'failed', ...pullRequest, reason: 'Save failed', updatedAt: 2 });
});

test('a WinGet pull request maps to merged, closed or open', () => {
	const pull = { number: 123, html_url: pullRequest.url, head: { sha: pullRequest.head } };
	expect(winGetSubmissionFromPullRequest(plan, { ...pull, state: 'closed', merged_at: '2026-01-01T00:00:00Z' }, 5))
		.toEqual({ plan, state: 'merged', ...pullRequest, updatedAt: 5 });
	expect(winGetSubmissionFromPullRequest(plan, { ...pull, state: 'closed', merged_at: null }, 5)).toEqual({
		plan,
		state: 'closed',
		...pullRequest,
		updatedAt: 5,
	});
	expect(winGetSubmissionFromPullRequest(plan, { ...pull, state: 'open', merged_at: null }, 5)).toEqual({
		plan,
		state: 'open',
		...pullRequest,
		updatedAt: 5,
	});
	expect(winGetSubmissionFromPullRequest(plan, pull, 5).state).toBe('open');
});

test('WinGet validation waits on running checks and fails on failed ones', () => {
	const run = (status: string, conclusion: string | null) => ({ status, conclusion });
	const runs = (...checkRuns: { status: string; conclusion: string | null }[]): WinGetCommitCheckRuns => ({
		total_count: checkRuns.length,
		check_runs: checkRuns,
	});
	const status = (state: string, total_count: number): WinGetCommitStatus => ({ state, total_count });
	const cases: [WinGetCommitCheckRuns, WinGetCommitStatus, WinGetSubmissionCheckOutcome][] = [
		[{ total_count: 101, check_runs: [run('completed', 'success')] }, status('success', 1), 'pending'],
		[runs(run('completed', 'success')), status('pending', 1), 'pending'],
		[runs(run('completed', 'success')), status('failure', 1), 'failed'],
		[runs(run('completed', 'success')), status('error', 1), 'failed'],
		[runs(run('completed', 'success'), run('in_progress', null)), status('pending', 0), 'pending'],
		[runs(run('completed', 'success'), run('completed', 'failure')), status('pending', 0), 'failed'],
		[runs(run('completed', null)), status('pending', 0), 'failed'],
		[
			runs(run('completed', 'success'), run('completed', 'neutral'), run('completed', 'skipped')),
			status('pending', 0),
			'passed',
		],
		[runs(), status('success', 1), 'passed'],
		[runs(), status('success', 0), 'pending'],
		[runs(), status('pending', 0), 'pending'],
	];
	expect(cases.map(([checkRuns, commitStatus]) => winGetSubmissionCheckOutcomeOfCommit(checkRuns, commitStatus)))
		.toEqual(cases.map(([, , expected]) => expected));
});

test('WinGet review outcome follows the latest deciding review of each reviewer', () => {
	const review = (state: string, login: string) => ({ state, user: { login } });
	expect(winGetSubmissionReviewOutcomeOfPullRequestReviews([])).toEqual(Result.succeed('awaiting-review'));
	expect(
		winGetSubmissionReviewOutcomeOfPullRequestReviews([review('APPROVED', 'a'), review('CHANGES_REQUESTED', 'b')]),
	).toEqual(Result.succeed('changes-requested'));
	expect(
		winGetSubmissionReviewOutcomeOfPullRequestReviews([review('CHANGES_REQUESTED', 'a'), review('APPROVED', 'a')]),
	).toEqual(Result.succeed('awaiting-review'));
	expect(
		winGetSubmissionReviewOutcomeOfPullRequestReviews([review('CHANGES_REQUESTED', 'a'), review('DISMISSED', 'a')]),
	).toEqual(Result.succeed('awaiting-review'));
	expect(
		winGetSubmissionReviewOutcomeOfPullRequestReviews([
			review('CHANGES_REQUESTED', 'a'),
			{ state: 'COMMENTED', user: null },
		]),
	).toEqual(Result.succeed('changes-requested'));
	expect(Result.isFailure(winGetSubmissionReviewOutcomeOfPullRequestReviews([{ state: 'APPROVED', user: null }])))
		.toBe(true);
});

test('the WinGet list answers every stored submission in the typed contract shape', async () => {
	for (const [index, submission] of submissionOfEveryState.entries()) {
		await world.db.prepare('INSERT INTO winget_submissions(id,package,version,document,updated_at) VALUES(?,?,?,?,?)')
			.bind(`42:${index}`, plan.packageIdentifier, `1.1.${index}`, JSON.stringify(submission), index).run();
	}
	const listed = await call(routes.wingetList, {}, cliTransport(world, await world.cliSession()));
	expect(listed).toHaveLength(submissionOfEveryState.length);
	expect(listed).toEqual(expect.arrayContaining(submissionOfEveryState));
});

test('reconciling an open WinGet submission stores its validation and review outcome', async () => {
	const { WinGetService } = await import('@/publication/winget/service.ts');
	await world.db.prepare('INSERT INTO winget_submissions(id,package,version,document,updated_at) VALUES(?,?,?,?,?)')
		.bind(
			plan.id,
			plan.packageIdentifier,
			plan.version,
			JSON.stringify({ plan, state: 'open', ...pullRequest, reviews: 'Awaiting review', updatedAt: 1 }),
			1,
		).run();
	const calls: string[] = [];
	world.network.serve('api.github.com', request => {
		const path = new URL(request.url).pathname;
		calls.push(`${request.method} ${path}`);
		if (path === '/repos/microsoft/winget-pkgs/pulls/123') {
			return Response.json({
				number: 123,
				html_url: pullRequest.url,
				head: { sha: pullRequest.head },
				state: 'open',
				merged_at: null,
			});
		}
		if (path === `/repos/microsoft/winget-pkgs/commits/${pullRequest.head}/check-runs`) {
			return Response.json({
				total_count: 1,
				check_runs: [{ name: 'validate', status: 'completed', conclusion: 'success', details_url: null }],
			});
		}
		if (path === `/repos/microsoft/winget-pkgs/commits/${pullRequest.head}/status`) {
			return Response.json({ state: 'pending', total_count: 0 });
		}
		if (path === '/repos/microsoft/winget-pkgs/pulls/123/reviews') {
			return Response.json([{ state: 'CHANGES_REQUESTED', user: { login: 'moderator' } }]);
		}
		return Response.json({ message: 'Unexpected request' }, { status: 403 });
	});
	const service = new WinGetService(world.db, new RepositoryGateway(world.env, 42), {
		WINGET_GITHUB_TOKEN: 'test-token',
		WINGET_FORK: 'octo/winget-pkgs',
	});
	await Effect.runPromise(service.reconcile());
	expect(await Effect.runPromise(service.get(plan.id))).toMatchObject({
		plan,
		state: 'open',
		...pullRequest,
		checks: 'passed',
		reviews: 'changes-requested',
	});
	expect(calls).toHaveLength(4);
});

test('the WinGet page labels review outcomes and offers a retry for pending and failed submissions', async () => {
	type Component = Parameters<experimental_AstroContainer['renderToString']>[0];
	const module = mutableStruct({
		default: Schema.declare<Component>((value): value is Component => typeof value === 'function'),
	});
	const loaded: unknown = await import(join(import.meta.dir, '../../src/components/WinGet.astro'));
	const container = await experimental_AstroContainer.create();
	const render = (submission: WinGetSubmission) =>
		container.renderToString(decodeSync(module, loaded).default, {
			props: {
				data: {
					section: 'winget',
					repositories: [],
					submissions: { kind: 'loaded', value: [submission] },
					ready: true,
				},
			},
			request: new Request(`${origin}/winget`),
		});
	const changesRequested = await render({
		plan,
		state: 'open',
		...pullRequest,
		reviews: 'changes-requested',
		updatedAt: 1,
	});
	expect(changesRequested).toContain('Changes requested');
	expect(changesRequested).toContain(pullRequest.url);
	expect(changesRequested).not.toContain('winget-retry');
	expect(await render({ plan, state: 'merged', ...pullRequest, reviews: 'awaiting-review', updatedAt: 1 })).toContain(
		'Awaiting review',
	);
	const failed = await render({ plan, state: 'failed', reason: 'GitHub refused the branch', updatedAt: 1 });
	expect(failed).toContain('GitHub refused the branch');
	expect(failed).toContain('winget-retry');
	expect(failed).not.toContain(pullRequest.url);
	expect(await render(pending)).toContain('winget-retry');
});
