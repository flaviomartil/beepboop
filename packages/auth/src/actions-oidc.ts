import { Clock, Effect, Schema } from 'effect';
import type { JwsKeyResolver } from 'micro509/jose';
import { verified, withinTokenLength } from '@/auth/jwt.ts';
import { shaSchema } from '@/domain/parsing/schema-result.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { forbidden, unauthenticated } from '@/domain/problems/domain-error.ts';
import type { WorkflowEventName } from '@/github/events.ts';
import { workflowEventName } from '@/github/events.ts';

export const githubActionsIssuer = 'https://token.actions.githubusercontent.com';

export interface RunIdentity {
	readonly reusableWorkflowSha: string | null;
	readonly repositoryId: number;
	readonly repository: string;
	readonly ownerId: number;
	readonly actorId: number;
	readonly runId: number;
	readonly runAttempt: number;
	readonly sha: string;
	readonly workflowSha: string;
	readonly workflowRef: string;
	readonly ref: string;
	readonly deploymentEnvironment: string | null;
	readonly event: WorkflowEventName;
}

const numericClaim = Schema.FiniteFromString.check(Schema.isInt()).check(Schema.isGreaterThan(0));

const workflowClaims = Schema.Struct({
	repository_id: numericClaim,
	repository: Schema.NonEmptyString,
	repository_owner_id: numericClaim,
	actor_id: numericClaim,
	run_id: numericClaim,
	run_attempt: numericClaim,
	sha: shaSchema,
	workflow_sha: shaSchema,
	workflow_ref: Schema.NonEmptyString,
	job_workflow_ref: Schema.optional(Schema.String),
	job_workflow_sha: Schema.optional(shaSchema),
	ref: Schema.NonEmptyString,
	event_name: workflowEventName,
	environment: Schema.optional(Schema.String),
});
const decodeWorkflowClaims = Schema.decodeUnknownEffect(workflowClaims);

export function workflowIdentity(
	request: Request,
	audience: string,
	ownerId: number,
	workflowKeys: JwsKeyResolver,
	allowPullRequestTarget = false,
): Effect.Effect<RunIdentity, DomainError> {
	return Effect.gen(function*() {
		const token = request.headers.get('authorization')?.replace(/^Bearer /, '');
		if (!withinTokenLength(token)) return yield* unauthenticated('Workflow authentication required');
		const now = yield* Clock.currentTimeMillis;
		const { claims } = yield* verified(token, 'github-actions', {
			key: workflowKeys,
			algorithms: ['RS256'],
			tokenType: { unchecked: true },
			claims: {
				issuer: githubActionsIssuer,
				now: () => new Date(now),
				audience,
				requiredClaims: ['exp', 'iat', 'sub'],
				futureIssuedAt: 'allow',
			},
		});
		const payload = yield* decodeWorkflowClaims(claims).pipe(
			Effect.mapError(() => unauthenticated('Workflow identity claims are invalid')),
		);
		const identity: RunIdentity = {
			repositoryId: payload.repository_id,
			repository: payload.repository,
			ownerId: payload.repository_owner_id,
			actorId: payload.actor_id,
			runId: payload.run_id,
			runAttempt: payload.run_attempt,
			sha: payload.sha,
			workflowSha: payload.workflow_sha,
			reusableWorkflowSha: payload.job_workflow_sha === undefined || payload.job_workflow_ref === payload.workflow_ref
				? null
				: payload.job_workflow_sha,
			workflowRef: payload.workflow_ref,
			ref: payload.ref,
			event: payload.event_name,
			deploymentEnvironment: payload.environment ?? null,
		};
		if (identity.ownerId !== ownerId || (!allowPullRequestTarget && identity.event === 'pull_request_target')) {
			return yield* forbidden('Workflow identity is not eligible');
		}
		return identity;
	});
}

export type RunExpectation =
	| { readonly _tag: 'SameRun'; readonly mismatch: string }
	| { readonly _tag: 'SameRunAndName'; readonly mismatch: string };
