import { Effect, Schema } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { GitHubRelease } from '@/github/resources.ts';
import { releaseNotesSchema, releaseSchema } from '@/github/resources.ts';
import type { GitHubRequests } from '@/github/transport.ts';
import { mutableArray } from '@/kernel/schema/structs.ts';

export interface ReleaseNotesRequest {
	readonly tag_name: string;
	readonly target_commitish: string;
}

export function generateReleaseNotes(
	github: GitHubRequests,
	repository: string,
	token: string,
	request: ReleaseNotesRequest,
): Effect.Effect<string, DomainError> {
	return github.read(releaseNotesSchema, `/repos/${repository}/releases/generate-notes`, token, 'POST', request).pipe(
		Effect.map(generated => generated.body),
	);
}

export function readReleaseById(
	github: GitHubRequests,
	repository: string,
	releaseId: number,
	token: string,
): Effect.Effect<GitHubRelease | undefined, DomainError> {
	return github.read(Schema.NullOr(releaseSchema), `/repos/${repository}/releases/${releaseId}`, token).pipe(
		Effect.map(found => found ?? undefined),
	);
}

export function readExistingReleaseById(
	github: GitHubRequests,
	repository: string,
	releaseId: number,
	token: string,
): Effect.Effect<GitHubRelease, DomainError> {
	return github.read(releaseSchema, `/repos/${repository}/releases/${releaseId}`, token);
}

export function releaseExists(
	github: GitHubRequests,
	repository: string,
	releaseId: number,
	token: string,
): Effect.Effect<boolean, DomainError> {
	return github.call(`/repos/${repository}/releases/${releaseId}`, token).pipe(Effect.map(found => found !== null));
}

export function readReleaseByTag(
	github: GitHubRequests,
	repository: string,
	tag: string,
	token: string,
): Effect.Effect<GitHubRelease | undefined, DomainError> {
	return github.read(
		Schema.NullOr(releaseSchema),
		`/repos/${repository}/releases/tags/${encodeURIComponent(tag)}`,
		token,
	).pipe(Effect.map(found => found ?? undefined));
}

export function listReleases(
	github: GitHubRequests,
	repository: string,
	token: string,
): Effect.Effect<GitHubRelease[], DomainError> {
	return github.read(mutableArray(releaseSchema), `/repos/${repository}/releases?per_page=100`, token);
}

export function createRelease(
	github: GitHubRequests,
	repository: string,
	token: string,
	release: Readonly<Record<string, unknown>>,
): Effect.Effect<GitHubRelease, DomainError> {
	return github.read(releaseSchema, `/repos/${repository}/releases`, token, 'POST', release);
}

export function updateRelease(
	github: GitHubRequests,
	repository: string,
	releaseId: number,
	token: string,
	changes: Readonly<Record<string, unknown>>,
): Effect.Effect<GitHubRelease, DomainError> {
	return github.read(releaseSchema, `/repos/${repository}/releases/${releaseId}`, token, 'PATCH', changes);
}

export function deleteRelease(
	github: GitHubRequests,
	repository: string,
	releaseId: number,
	token: string,
): Effect.Effect<unknown, DomainError> {
	return github.call(`/repos/${repository}/releases/${releaseId}`, token, 'DELETE');
}
