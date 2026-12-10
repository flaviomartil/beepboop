import { Effect, Result, Schema, SchemaGetter } from 'effect';
import type { Parsed } from '@/domain/parsing/schema-result.ts';
import { decode } from '@/domain/parsing/schema-result.ts';
import { fromPromise } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { githubRunConclusion, githubRunEvent, githubWorkflowRunAction } from '@/github/run-values.ts';
import { shaPattern } from '@/kernel/schema/ids.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { matchesPattern, mutableStruct, safeDecode } from '@/kernel/schema/structs.ts';

export function verifySignature(
	body: Uint8Array,
	signature: string | null,
	secret: string,
): Effect.Effect<boolean, DomainError> {
	if (!secret || !signature || !/^sha256=[0-9a-f]{64}$/.test(signature)) return Effect.succeed(false);
	const bytes = new Uint8Array(32);
	for (let i = 0; i < 32; i++) {
		bytes[i] = Number.parseInt(signature.slice(7 + 2 * i, 9 + 2 * i), 16);
	}
	return fromPromise(() =>
		crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
			'verify',
		])
	).pipe(Effect.flatMap(key => fromPromise(() => crypto.subtle.verify('HMAC', key, bytes, new Uint8Array(body)))));
}

const positiveInteger = Schema.Finite.check(Schema.isInt()).check(Schema.isGreaterThan(0));
const repositoryReference = mutableStruct({ id: Schema.Finite });

export const pullRequestEdited = mutableStruct({
	action: Schema.Literal('edited'),
	changes: mutableStruct({ body: mutableStruct({ from: Schema.NullOr(Schema.String) }) }),
	sender: mutableStruct({ id: Schema.Finite }),
	pull_request: mutableStruct({
		number: positiveInteger,
		state: Schema.Literal('open'),
		body: Schema.NullOr(Schema.String),
		user: mutableStruct({ id: Schema.Finite }),
		head: mutableStruct({
			ref: Schema.String,
			sha: Schema.String.check(matchesPattern(shaPattern)),
			repo: repositoryReference,
		}),
		base: mutableStruct({ repo: repositoryReference }),
	}),
});
export type PullRequestEdited = Decoded<typeof pullRequestEdited>;

export const pullRequestMerged = mutableStruct({
	action: Schema.Literal('closed'),
	pull_request: mutableStruct({
		number: positiveInteger,
		merged: Schema.Literal(true),
		merge_commit_sha: Schema.String.check(matchesPattern(shaPattern)),
		user: mutableStruct({ id: Schema.Finite }),
		merged_by: mutableStruct({ id: Schema.Finite, login: Schema.String }),
		head: mutableStruct({ ref: Schema.String, repo: repositoryReference }),
		base: mutableStruct({ repo: repositoryReference }),
	}),
});
export type PullRequestMerged = Decoded<typeof pullRequestMerged>;

const mergedPullRequestEvent = mutableStruct({ kind: Schema.Literal('pull_request_merged'), merge: pullRequestMerged });
export const deprecatedSetupMergeKind = 'setup_merged';
const queuedSetupMergeEvent = mutableStruct({
	kind: Schema.Literal(deprecatedSetupMergeKind),
	merge: pullRequestMerged,
});
type QueuedSetupMergeEvent = Decoded<typeof queuedSetupMergeEvent>;
const deprecatedMergedPullRequestEvent = mutableStruct({
	...mergedPullRequestEvent.fields,
	deprecatedKind: Schema.Literal(deprecatedSetupMergeKind),
});
type DeprecatedMergedPullRequestEvent = Decoded<typeof deprecatedMergedPullRequestEvent>;
const legacySetupMergeEvent = queuedSetupMergeEvent.pipe(
	Schema.decodeTo(deprecatedMergedPullRequestEvent, {
		decode: SchemaGetter.transform((event): DeprecatedMergedPullRequestEvent => ({
			kind: 'pull_request_merged',
			merge: event.merge,
			deprecatedKind: deprecatedSetupMergeKind,
		})),
		encode: SchemaGetter.transform((event): QueuedSetupMergeEvent => ({
			kind: deprecatedSetupMergeKind,
			merge: event.merge,
		})),
	}),
);

export const githubPushEvent = 'push';
export const githubReleaseEvent = 'release';
export const githubWorkflowRunEvent = 'workflow_run';
export const githubPullRequestEvent = 'pull_request';
export const repositoryWebhookEvents = [
	githubPushEvent,
	githubReleaseEvent,
	githubWorkflowRunEvent,
	githubPullRequestEvent,
] as const;
export type RepositoryWebhookEvent = (typeof repositoryWebhookEvents)[number];
export const installationWebhookEvents = ['installation', 'installation_repositories'] as const;
export type InstallationWebhookEvent = (typeof installationWebhookEvents)[number];
export type HandledWebhookEvent = RepositoryWebhookEvent | InstallationWebhookEvent;
export function handledWebhookEvent(event: string | null): HandledWebhookEvent | undefined {
	return [...repositoryWebhookEvents, ...installationWebhookEvents].find(handled => handled === event);
}
export function isInstallationWebhookEvent(event: HandledWebhookEvent): event is InstallationWebhookEvent {
	return installationWebhookEvents.some(installation => installation === event);
}

const pushPayload = mutableStruct({ ref: Schema.String });
const releasePayload = mutableStruct({ action: Schema.String, release: mutableStruct({ tag_name: Schema.String }) });
const workflowRunPayload = mutableStruct({
	action: githubWorkflowRunAction,
	workflow_run: mutableStruct({
		id: positiveInteger,
		conclusion: Schema.optional(Schema.NullOr(githubRunConclusion)),
		event: githubRunEvent,
		path: Schema.String,
		head_repository: Schema.optional(Schema.NullOr(mutableStruct({ id: Schema.Finite.check(Schema.isInt()) }))),
	}),
});
const closedPullRequestPayload = mutableStruct({ action: Schema.Literal('closed') });
const editedPullRequestPayload = mutableStruct({ action: Schema.Literal('edited') });

export const inboxEvent = Schema.Union([
	mutableStruct({ kind: Schema.Literal('push'), ref: Schema.String }),
	mutableStruct({ kind: Schema.Literal('release'), action: Schema.String, tag: Schema.optional(Schema.String) }),
	mutableStruct({
		kind: Schema.Literal('workflow_run'),
		action: githubWorkflowRunAction,
		run: mutableStruct({
			id: positiveInteger,
			conclusion: Schema.NullOr(githubRunConclusion),
			event: githubRunEvent,
			path: Schema.String,
			headRepositoryId: Schema.NullOr(Schema.Finite.check(Schema.isInt())),
		}),
	}),
	mutableStruct({ kind: Schema.Literal('pull_request'), edit: pullRequestEdited }),
	mergedPullRequestEvent,
	legacySetupMergeEvent,
]);
export type InboxEvent = Decoded<typeof inboxEvent>;

export function repositoryInboxEvent(event: RepositoryWebhookEvent, payload: unknown): Parsed<InboxEvent | undefined> {
	switch (event) {
		case githubPushEvent:
			return Result.map(decode(pushPayload, payload), push => ({ kind: event, ref: push.ref }));
		case githubReleaseEvent:
			return Result.map(decode(releasePayload, payload), release => ({
				kind: event,
				action: release.action,
				tag: release.release.tag_name,
			}));
		case githubWorkflowRunEvent:
			return Result.map(decode(workflowRunPayload, payload), ({ action, workflow_run: run }) => ({
				kind: event,
				action,
				run: {
					id: run.id,
					conclusion: run.conclusion ?? null,
					event: run.event,
					path: run.path,
					headRepositoryId: run.head_repository?.id ?? null,
				},
			}));
		case githubPullRequestEvent: {
			if (safeDecode(closedPullRequestPayload, payload).success) {
				const merge = safeDecode(pullRequestMerged, payload);
				return Result.succeed(merge.success ? { kind: 'pull_request_merged', merge: merge.data } : undefined);
			}
			if (!safeDecode(editedPullRequestPayload, payload).success) return Result.succeed(undefined);
			const edit = safeDecode(pullRequestEdited, payload);
			return Result.succeed(edit.success ? { kind: event, edit: edit.data } : undefined);
		}
	}
}
