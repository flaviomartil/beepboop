import { Effect, Schema } from 'effect';
import { binaryBuild, binaryTargets } from '@/domain/binary-platforms.ts';
import { managerNames } from '@/domain/catalog.ts';
import type { RenamedConfigurationKey } from '@/domain/configuration/names.ts';
import { publicationSchema } from '@/domain/package-publication.ts';
import { stringsSchema as strings } from '@/domain/parsing/schema-result.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { setupChoicesInputCodec, setupChoicesReadableCodec } from '@/domain/setup-choices-and-requests.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import { versionSourceWrittenAsTextSchema } from '@/domain/version-tags.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mapped, mutableArray, mutableStruct, safeDecode, schemaIssues } from '@/kernel/schema/structs.ts';

const publication = publicationSchema({
	publication: 'Invalid package publication',
	reason: 'Invalid exclusion reason',
});
const evidence = mutableStruct({
	tagPatterns: Schema.optional(strings),
	file: Schema.String,
	jobs: strings,
	steps: mutableArray(mutableStruct({ job: Schema.String, id: Schema.String, label: Schema.String })),
	events: strings,
	roles: mutableArray(mutableStruct({ job: Schema.String, stream: streamNameSchema, operation: Schema.String })),
	preparationJobs: strings,
	reportingJobs: strings,
	jobObstacles: Schema.optional(Schema.Record(Schema.String, strings)),
	prepares: Schema.Boolean,
	reports: Schema.Boolean,
	publishes: Schema.Boolean,
});
const actionReleaseOffer = mutableStruct({
	manifests: strings,
	files: strings,
	missing: strings,
	commands: Schema.String,
});
export const setupPlan = mutableStruct({
	actionReleaseOffer: Schema.optional(actionReleaseOffer),
	publishingChecks: Schema.optional(mutableArray(mutableStruct({
		file: Schema.String,
		subject: Schema.String,
		status: Schema.Literals(['passed', 'action-required', 'failed']),
		message: Schema.String,
	}))),
	repository: Schema.String,
	sourceSha: Schema.String,
	planId: Schema.String,
	setupHead: Schema.NullOr(Schema.String),
	choices: setupChoicesReadableCodec,
	inventory: mutableStruct({
		packages: mutableArray(mutableStruct({
			name: Schema.String,
			manifest: Schema.String,
			publication,
			versionSource: Schema.optional(versionSourceWrittenAsTextSchema),
			manager: Schema.optional(Schema.Literals(managerNames)),
		})),
		publicationOrder: Schema.optional(strings),
	}),
	preparation: Schema.optional(
		mutableStruct({ lockfiles: strings, versionFileStreams: strings, workflowStreams: strings }),
	),
	packageIds: strings,
	workflows: mutableArray(evidence),
	edits: mutableArray(mutableStruct({ path: Schema.String, before: Schema.String, after: Schema.String })),
	blockers: strings,
	notes: strings,
	releasePlanMarkdownLines: Schema.optional(strings),
	binaryCandidates: Schema.optional(mutableArray(mutableStruct({
		package: Schema.String,
		build: binaryBuild,
		targets: mutableArray(Schema.Literals(binaryTargets)),
		reason: Schema.optional(Schema.String),
		unsettableVersion: Schema.optional(Schema.Union([
			mutableStruct({ file: Schema.String, kind: Schema.Literal('const') }),
			mutableStruct({ file: Schema.String, kind: Schema.Literal('var'), type: Schema.String }),
		])),
	}))),
	branchConflict: mapped(Schema.Unknown, Schema.Boolean, value => value === true, value => value),
	prior: Schema.optional(mutableStruct({ url: Schema.String, superseded: Schema.Boolean })),
});
export type SetupPlan = Decoded<typeof setupPlan>;
export type PublishingCheck = NonNullable<SetupPlan['publishingChecks']>[number];

const setupPlanInput = mutableStruct({
	...setupPlan.fields,
	choices: setupChoicesInputCodec,
	actionRelease: Schema.optional(actionReleaseOffer),
	adoption: Schema.optional(strings),
});
const earlierActionReleaseOfferName: RenamedConfigurationKey = {
	key: 'actionRelease',
	replacement: 'actionReleaseOffer',
};
const earlierReleasePlanMarkdownLinesName: RenamedConfigurationKey = {
	key: 'adoption',
	replacement: 'releasePlanMarkdownLines',
};
export interface SetupPlanInput {
	readonly plan: SetupPlan;
	readonly deprecatedKeys: readonly RenamedConfigurationKey[];
}

export function parseSetupPlan(value: unknown): Effect.Effect<SetupPlan, DomainError> {
	return parseSetupPlanInput(value).pipe(Effect.map(input => input.plan));
}

export function parseSetupPlanInput(value: unknown): Effect.Effect<SetupPlanInput, DomainError> {
	const parsed = safeDecode(setupPlanInput, value);
	if (parsed.success) {
		const { choices, actionRelease, adoption, ...plan } = parsed.data;
		const actionReleaseOffer = plan.actionReleaseOffer ?? actionRelease;
		const releasePlanMarkdownLines = plan.releasePlanMarkdownLines ?? adoption;
		return Effect.succeed({
			plan: {
				...plan,
				...(actionReleaseOffer ? { actionReleaseOffer } : {}),
				...(releasePlanMarkdownLines ? { releasePlanMarkdownLines } : {}),
				choices: choices.choices,
			},
			deprecatedKeys: [
				...choices.deprecatedKeys,
				...(actionRelease ? [earlierActionReleaseOfferName] : []),
				...(adoption ? [earlierReleasePlanMarkdownLinesName] : []),
			],
		});
	}
	const unknown =
		schemaIssues(parsed.error).flatMap(issue =>
			issue.code === 'unrecognized_keys' && issue.path[0] === 'choices' ? [issue] : []
		)[0];
	return Effect.fail(precondition(
		unknown
			? `The setup choices contain ${
				(unknown.keys ?? []).join(', ')
			}, which this beepboop version does not support. Upgrade beepboop and run the command again.`
			: schemaIssues(parsed.error)[0]?.message ?? 'Invalid setup plan',
	));
}
