import { Schema } from 'effect';
import { countSchema, shaSchema, textSchema } from '@/domain/parsing/schema-result.ts';
import { githubRunConclusion, githubRunEvent, githubRunStatus } from '@/github/run-values.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';

const identified = mutableStruct({ id: Schema.Finite });
const verification = mutableStruct({ verified: Schema.Boolean });

export const appSchema = mutableStruct({ slug: textSchema });
export const userSchema = mutableStruct({ login: Schema.String, type: Schema.String, id: countSchema });
export const installationSchema = mutableStruct({
	id: countSchema,
	account: mutableStruct({ id: countSchema, login: textSchema }),
	suspended_at: Schema.NullOr(Schema.String),
	permissions: Schema.optional(Schema.Record(Schema.String, Schema.String)),
});
export const accessTokenSchema = mutableStruct({ token: textSchema, expires_at: Schema.optional(Schema.String) });
export const repositorySchema = mutableStruct({
	id: countSchema,
	full_name: Schema.String,
	owner: identified,
	default_branch: textSchema,
	private: Schema.Boolean,
	allow_auto_merge: Schema.optional(Schema.Boolean),
	allow_squash_merge: Schema.optional(Schema.Boolean),
	allow_merge_commit: Schema.optional(Schema.Boolean),
	allow_rebase_merge: Schema.optional(Schema.Boolean),
});
export const commitSchema = mutableStruct({ sha: shaSchema, commit: mutableStruct({ verification }) });
export const gitObjectSchema = mutableStruct({ sha: shaSchema, type: Schema.String });
export type GitObject = Decoded<typeof gitObjectSchema>;
export const gitRefSchema = mutableStruct({ object: gitObjectSchema });
export const gitTagSchema = mutableStruct({
	object: gitObjectSchema,
	tag: Schema.String,
	verification: Schema.optional(verification),
});
export const gitCommitSchema = mutableStruct({
	tree: mutableStruct({ sha: shaSchema }),
	parents: mutableArray(mutableStruct({ sha: shaSchema })),
	verification,
});
export const createdSchema = mutableStruct({ sha: shaSchema });
export const repositoryNodeSchema = mutableStruct({ node_id: textSchema });
export const gitCommitMessageSchema = mutableStruct({
	message: Schema.String,
	tree: mutableStruct({ sha: shaSchema }),
	parents: mutableArray(mutableStruct({ sha: shaSchema })),
});
export const createdTagSchema = mutableStruct({
	sha: shaSchema,
	verification: mutableStruct({ verified: Schema.Boolean, reason: Schema.optional(Schema.String) }),
});
export const treeSchema = mutableStruct({
	truncated: Schema.Boolean,
	tree: mutableArray(mutableStruct({ path: textSchema, type: textSchema, mode: textSchema })),
});
export const blobTreeSchema = mutableStruct({
	truncated: Schema.Boolean,
	tree: mutableArray(mutableStruct({ path: textSchema, type: textSchema, mode: textSchema, sha: textSchema })),
});
export const githubContentEncodings = ['base64', 'none'] as const;
export const contentSchema = mutableStruct({
	encoding: Schema.Literals(githubContentEncodings),
	content: Schema.String,
	size: Schema.Finite,
});
export const namedSchema = mutableStruct({ name: textSchema });
export const matchingRefSchema = mutableStruct({ ref: textSchema });
export const ruleSchema = mutableStruct({ type: Schema.String });
export const comparisonSchema = mutableStruct({
	status: Schema.String,
	ahead_by: Schema.Finite,
	merge_base_commit: mutableStruct({ sha: shaSchema }),
	commits: mutableArray(
		mutableStruct({ sha: shaSchema, author: Schema.NullOr(identified), commit: mutableStruct({ verification }) }),
	),
	files: mutableArray(mutableStruct({ filename: Schema.String })),
});
export const pullSchema = mutableStruct({
	number: countSchema,
	node_id: textSchema,
	html_url: textSchema,
	state: Schema.Literals(['open', 'closed']),
	merged: Schema.optional(Schema.Boolean),
	merged_at: Schema.NullOr(Schema.String),
	title: Schema.String,
	body: Schema.NullOr(Schema.String),
	assignees: Schema.optional(Schema.NullOr(mutableArray(mutableStruct({ login: Schema.String })))),
	requested_reviewers: Schema.optional(Schema.NullOr(mutableArray(mutableStruct({ login: Schema.String })))),
	head: mutableStruct({ ref: Schema.String, sha: shaSchema, repo: identified }),
	auto_merge: Schema.optional(
		Schema.NullOr(mutableStruct({ enabled_by: Schema.NullOr(mutableStruct({ login: Schema.String })) })),
	),
	base: mutableStruct({ ref: textSchema, repo: mutableStruct({ id: Schema.Finite, default_branch: textSchema }) }),
	labels: Schema.optional(Schema.NullOr(mutableArray(mutableStruct({ name: Schema.String })))),
});
export type GitHubPull = Decoded<typeof pullSchema>;
export const issueEventSchema = mutableStruct({ event: Schema.String, commit_id: Schema.NullOr(Schema.String) });
export const workflowRunSchema = mutableStruct({
	id: countSchema,
	created_at: Schema.optional(Schema.DateTimeUtcFromString),
	repository: identified,
	head_repository: Schema.optional(Schema.NullOr(identified)),
	display_title: textSchema,
	path: textSchema,
	event: githubRunEvent,
	status: Schema.NullOr(githubRunStatus),
	conclusion: Schema.NullOr(githubRunConclusion),
	head_sha: shaSchema,
	head_branch: Schema.NullOr(Schema.String),
	run_attempt: countSchema,
});
export type GitHubWorkflowRun = Decoded<typeof workflowRunSchema>;
export const workflowRunsSchema = mutableStruct({ workflow_runs: mutableArray(workflowRunSchema) });
export const workflowJobsSchema = mutableStruct({
	total_count: Schema.Finite.check(Schema.isInt()).check(Schema.isGreaterThanOrEqualTo(0)),
	jobs: mutableArray(mutableStruct({
		name: Schema.String,
		status: githubRunStatus,
		conclusion: Schema.NullOr(githubRunConclusion),
		started_at: Schema.optional(Schema.NullOr(Schema.String)),
		completed_at: Schema.optional(Schema.NullOr(Schema.String)),
		runner_id: Schema.optional(Schema.NullOr(Schema.Finite)),
		steps: Schema.optional(Schema.NullOr(mutableArray(Schema.Unknown))),
	})),
});
export const dispatchSchema = Schema.NullOr(mutableStruct({ workflow_run_id: Schema.optional(countSchema) }));
export const githubReleaseAssetStates = ['uploaded', 'open', 'starter'] as const;
export const releaseAssetSchema = mutableStruct({
	id: countSchema,
	name: textSchema,
	state: Schema.Literals(githubReleaseAssetStates),
	content_type: textSchema,
});
export const uploadedReleaseAssetSchema = mutableStruct({
	id: Schema.Finite.check(Schema.isInt()),
	name: Schema.String,
	label: Schema.NullOr(Schema.String),
	digest: Schema.NullOr(Schema.String),
	size: Schema.Finite.check(Schema.isInt()).check(Schema.isGreaterThanOrEqualTo(0)),
	state: Schema.Literals(githubReleaseAssetStates),
});
export type UploadedReleaseAsset = Decoded<typeof uploadedReleaseAssetSchema>;
export const draftReleaseUploadSchema = mutableStruct({
	id: Schema.Finite.check(Schema.isInt()),
	draft: Schema.Boolean,
	tag_name: Schema.String,
	upload_url: Schema.String,
});
export const releaseSchema = mutableStruct({
	immutable: Schema.optional(Schema.Boolean),
	id: countSchema,
	tag_name: Schema.String,
	target_commitish: Schema.String,
	draft: Schema.Boolean,
	prerelease: Schema.Boolean,
	html_url: Schema.String,
	author: identified,
	assets: mutableArray(releaseAssetSchema),
});
export type GitHubRelease = Decoded<typeof releaseSchema>;
export const releaseNotesSchema = mutableStruct({ body: Schema.String });
export const artifactSchema = mutableStruct({
	workflow_run: identified,
	expired: Schema.Boolean,
	name: Schema.String,
	digest: Schema.optional(Schema.NullOr(Schema.String)),
	expires_at: Schema.NullOr(Schema.String),
});
export const checkRunsSchema = mutableStruct({
	total_count: Schema.Finite,
	check_runs: mutableArray(
		mutableStruct({
			name: Schema.String,
			status: githubRunStatus,
			conclusion: Schema.NullOr(githubRunConclusion),
			details_url: Schema.NullOr(Schema.String),
		}),
	),
});
export const githubCombinedCommitStatusStates = ['error', 'failure', 'pending', 'success'] as const;
export const commitStatusSchema = mutableStruct({
	state: Schema.Literals(githubCombinedCommitStatusStates),
	total_count: Schema.Finite,
});
