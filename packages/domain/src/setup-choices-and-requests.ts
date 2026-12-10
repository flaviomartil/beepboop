import { Effect, Schema, Struct } from 'effect';
import { jobKeyPattern, workflowFilePattern } from '@/domain/catalog.ts';
import { actionsRevisionPattern } from '@/domain/configuration/actions-revision.ts';
import type { RenamedConfigurationKey } from '@/domain/configuration/names.ts';
import { distributionPathProblem } from '@/domain/distribution-validation.ts';
import { textSchema as text } from '@/domain/parsing/schema-result.ts';
import { configuredOperation, reservedOperations } from '@/domain/release-operation.ts';
import type { ConfigurableStart, StartOrigin } from '@/domain/release-start.ts';
import { configurableStarts, startOriginSchema } from '@/domain/release-start.ts';
import type { ExistingTriggersChoice, LegacyWorkflowTriggers } from '@/domain/setup-terms.ts';
import {
	defaultExistingTriggers,
	defaultVersionScope,
	existingTriggersOfLegacyTriggers,
	existingTriggersSchema,
	legacyApprovalPolicies,
	legacyVersionings,
	legacyVersionLandingSchema,
	legacyWorkflowTriggers,
	publishWhenOfLegacyApproval,
	publishWhenSchema,
	versionLandingOfLegacyBump,
	versionLandingSchema,
	versionPrMergeSchema,
	versionScopeOfLegacyVersioning,
	versionScopeSchema,
} from '@/domain/setup-terms.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { defaultStreamName, streamNameSchema } from '@/domain/stream-name.ts';
import { versionFileRuleSchema } from '@/domain/version-file-rules.ts';
import type { releaseOnlyWorkflowFields } from '@/domain/workflow-setup.ts';
import {
	generatedPreparationWorkflow,
	generatedWorkflow,
	tagPrefixSchema,
	workflowRefSchema,
} from '@/domain/workflow-setup.ts';
import { isRecord } from '@/kernel/collections/records.ts';
import { identifierPattern } from '@/kernel/schema/ids.ts';
import type { Decoded, ValidationContext } from '@/kernel/schema/structs.ts';
import {
	decodeSync,
	mapped,
	matchesPattern,
	mutableArray,
	mutableRecord,
	mutableStruct,
	refined,
	strictStruct,
} from '@/kernel/schema/structs.ts';
import { unusedName } from '@/kernel/text/naming.ts';

const identifier = Schema.String.check(matchesPattern(identifierPattern));

const observed = strictStruct(
	mutableStruct({
		name: identifier,
		file: Schema.String.check(matchesPattern(workflowFilePattern)),
		ref: Schema.optional(workflowRefSchema),
		publications: mutableArray(Schema.String).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
		needs: Schema.optional(mutableArray(identifier)),
	}).fields,
);
const operationFields = {
	...generatedWorkflow.fields,
	...{
		name: refined(
			configuredOperation,
			name => !reservedOperations.some(reserved => reserved === name),
			'prepare and release are reserved operation names',
		),
		backfill: Schema.optional(Schema.Literal(true)),
		needs: mutableArray(identifier),
		needsJobs: Schema.optional(
			mutableRecord(
				identifier,
				mutableArray(Schema.String.check(matchesPattern(jobKeyPattern))).check(Schema.isMinLength(1)),
			),
		),
		publications: mutableArray(Schema.String).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
	},
};
function operationDependencyProblem(
	operation: { readonly backfill?: true; readonly needs: readonly string[]; readonly needsJobs?: unknown },
): string | undefined {
	if (operation.backfill) {
		return operation.needs.length === 0 && !operation.needsJobs
			? undefined
			: 'A backfill cannot depend on release operations';
	}
	return operation.needs.length > 0 ? undefined : 'Select a dependency or enable backfill';
}
const operation = strictStruct(mutableStruct(operationFields).fields).check(
	Schema.makeFilter(operationDependencyProblem),
);
export const actionReleaseWorkflowFile = 'release.yml';
export const actionAliasesOperation = decodeSync(configuredOperation, 'aliases');
export function actionAliasesWorkflowFile(stream: StreamName): string {
	return `${stream === defaultStreamName ? 'action' : stream}-aliases.yml`;
}
export const actionReleaseKinds = ['source', 'distribution'] as const;
export const actionReleaseKind = Schema.Literals(actionReleaseKinds);
/** Opt in to immutable patch releases and mutable major/minor action refs. */
export const actionRelease = Schema.Union([
	strictStruct({ kind: Schema.Literal('source') }),
	strictStruct({
		kind: Schema.Literal('distribution'),
		files: refined(
			mutableArray(Schema.String.check(matchesPattern(/^(?:[\w.-]+\/)*[\w.-]+$/))).check(Schema.isMinLength(1)),
			files => distributionPathProblem(files) === undefined,
			'Use distinct, non-overlapping repository-relative distribution file paths outside Git and workflows',
		),
	}),
]);
const sharedStreamFields = {
	name: streamNameSchema,
	packages: mutableArray(Schema.String),
	versionPrMerge: Schema.optional(versionPrMergeSchema),
	actionRelease: Schema.optional(actionRelease),
	versionSource: Schema.optional(strictStruct(
		mutableStruct({
			kind: Schema.Literal('tags'),
			prefix: tagPrefixSchema,
		}).fields,
	)),
	versionFiles: Schema.optional(mutableArray(versionFileRuleSchema)),
	companionModules: Schema.optional(mutableArray(Schema.String)),
	observe: Schema.optional(mutableArray(observed)),
	publicationNeeds: Schema.optional(mutableRecord(Schema.String, mutableArray(Schema.String))),
};
const setupStreamFields = {
	...sharedStreamFields,
	versionScope: versionScopeSchema,
	publishWhen: Schema.optional(publishWhenSchema),
	startFrom: Schema.optional(mutableArray(Schema.Literals(configurableStarts))),
	versionLands: Schema.optional(versionLandingSchema),
	mustPublish: mutableArray(Schema.String),
	prepare: Schema.optional(generatedPreparationWorkflow),
	release: Schema.optional(generatedWorkflow),
	operations: Schema.optional(mutableArray(operation)),
};
export const setupStream = strictStruct(mutableStruct(setupStreamFields).fields);
type SetupStream = Decoded<typeof setupStream>;
export function choosesVersionLanding(stream: SetupStream): boolean {
	return !!stream.release && stream.versionSource?.kind !== 'tags';
}
export function startable(stream: SetupStream): boolean {
	return !!stream.release && stream.versionScope !== 'per-package';
}
export function emptySetupStream(name: StreamName): SetupStream {
	return { name, packages: [], mustPublish: [], versionScope: 'one-for-stream' };
}
export function unusedAddedSetupStreamName(existing: readonly StreamName[]): StreamName {
	const taken = new Set<string>(existing);
	const named = (index: number) => `release-${existing.length + index}`;
	return decodeSync(streamNameSchema, unusedName(named(1), named, name => taken.has(name)));
}
const actionsRevisionField = Schema.optional(Schema.String.check(matchesPattern(actionsRevisionPattern)));
export const setupChoicesSchema = strictStruct(
	mutableStruct({
		streams: mutableArray(setupStream),
		/** Full commit of the published Actions distribution, required for external actions. */
		actionsRevision: actionsRevisionField,
	}).fields,
);
export type SetupChoices = Decoded<typeof setupChoicesSchema>;

const legacyTriggerFields = {
	existingTriggers: Schema.optional(existingTriggersSchema),
	triggers: Schema.optional(Schema.Literals(legacyWorkflowTriggers)),
};
function upgradedTriggers<T extends { existingTriggers?: ExistingTriggersChoice; triggers?: LegacyWorkflowTriggers }>(
	{ existingTriggers, triggers, ...rest }: T,
) {
	return {
		...rest,
		existingTriggers: existingTriggers
			?? (triggers ? existingTriggersOfLegacyTriggers[triggers] : defaultExistingTriggers),
	};
}
const workflowFieldsWithoutTriggers = Struct.omit(generatedWorkflow.fields, ['existingTriggers']);
const preparationWorkflowFieldsWithoutTriggers = Struct.omit(generatedPreparationWorkflow.fields, ['existingTriggers']);
const releaseOnlyWorkflowFieldsOnEarlierPreparation = {
	tagPrefix: Schema.optional(Schema.Unknown),
	binaries: Schema.optional(Schema.Unknown),
} satisfies Record<(typeof releaseOnlyWorkflowFields)[number], Schema.Top>;
const operationFieldsWithoutTriggers = Struct.omit(operationFields, ['existingTriggers']);
const setupWorkflowLegacyCodec = mapped(
	strictStruct({ ...workflowFieldsWithoutTriggers, ...legacyTriggerFields }),
	Schema.toType(generatedWorkflow),
	upgradedTriggers,
	workflow => workflow,
);
const setupPreparationWorkflowLegacyCodec = mapped(
	strictStruct({
		...preparationWorkflowFieldsWithoutTriggers,
		...legacyTriggerFields,
		...releaseOnlyWorkflowFieldsOnEarlierPreparation,
	}),
	Schema.toType(generatedPreparationWorkflow),
	({ tagPrefix: _tagPrefix, binaries: _binaries, ...preparation }) => upgradedTriggers(preparation),
	preparation => preparation,
);
const setupOperationLegacyCodec = mapped(
	strictStruct({ ...operationFieldsWithoutTriggers, ...legacyTriggerFields }).check(
		Schema.makeFilter(operationDependencyProblem),
	),
	Schema.toType(operation),
	upgradedTriggers,
	entry => entry,
);
const readableStream = strictStruct({
	...setupStreamFields,
	startFrom: Schema.optional(mutableArray(startOriginSchema)),
});
type ReadableStream = Decoded<typeof readableStream>;
const legacyStream = strictStruct({
	...readableStream.fields,
	versionScope: Schema.optional(versionScopeSchema),
	versioning: Schema.optional(Schema.Literals(legacyVersionings)),
	approval: Schema.optional(Schema.Literals(legacyApprovalPolicies)),
	start: Schema.optional(mutableArray(startOriginSchema)),
	bump: Schema.optional(legacyVersionLandingSchema),
	mustPublish: Schema.optional(mutableArray(Schema.String)),
	required: Schema.optional(mutableArray(Schema.String)),
	needs: Schema.optional(mutableRecord(Schema.String, mutableArray(Schema.String))),
	prepare: Schema.optional(setupPreparationWorkflowLegacyCodec),
	release: Schema.optional(setupWorkflowLegacyCodec),
	operations: Schema.optional(mutableArray(setupOperationLegacyCodec)),
});
type LegacyStream = Decoded<typeof legacyStream>;
function configurableStartsOf(origins: readonly StartOrigin[]): ConfigurableStart[] {
	return configurableStarts.filter(start => origins.includes(start));
}
function internalStream({ startFrom, ...rest }: ReadableStream): SetupStream {
	return { ...rest, ...(startFrom ? { startFrom: configurableStartsOf(startFrom) } : {}) };
}
function upgradedStream(stream: LegacyStream, context: ValidationContext): SetupStream {
	const { versionScope: scope, versioning, approval, start, bump, mustPublish, required, needs, ...rest } = stream;
	const chosenScope = scope ?? (versioning && versionScopeOfLegacyVersioning[versioning]);
	const chosenMustPublish = mustPublish ?? required;
	if (!chosenScope) context.addIssue({ path: ['versionScope'], message: 'Missing key: versionScope' });
	if (!chosenMustPublish) context.addIssue({ path: ['mustPublish'], message: 'Missing key: mustPublish' });
	const publishWhen = rest.publishWhen ?? (approval && publishWhenOfLegacyApproval[approval]);
	const startFrom = rest.startFrom ?? start;
	const versionLands = rest.versionLands ?? (bump && versionLandingOfLegacyBump[bump]);
	const publicationNeeds = rest.publicationNeeds ?? needs;
	return internalStream({
		...rest,
		versionScope: chosenScope ?? defaultVersionScope,
		mustPublish: chosenMustPublish ?? [],
		...(publishWhen ? { publishWhen } : {}),
		...(startFrom ? { startFrom } : {}),
		...(versionLands ? { versionLands } : {}),
		...(publicationNeeds ? { publicationNeeds } : {}),
	});
}
export const setupStreamReadableCodec = mapped(
	readableStream,
	Schema.toType(setupStream),
	internalStream,
	stream => stream,
);
const setupStreamLegacyCodec = mapped(
	legacyStream,
	Schema.toType(setupStream),
	upgradedStream,
	stream => stream,
);
export const setupChoicesReadableCodec = strictStruct({
	streams: mutableArray(setupStreamReadableCodec),
	/** Full commit of the published Actions distribution, required for external actions. */
	actionsRevision: actionsRevisionField,
});
export type ReadableSetupChoices = typeof setupChoicesReadableCodec.Encoded;
export const setupChoicesLegacyCodec = strictStruct({
	streams: mutableArray(setupStreamLegacyCodec),
	actionsRevision: actionsRevisionField,
});

const deprecatedStreamKeys = [
	{ key: 'versioning', replacement: 'versionScope' },
	{ key: 'approval', replacement: 'publishWhen' },
	{ key: 'start', replacement: 'startFrom' },
	{ key: 'bump', replacement: 'versionLands' },
	{ key: 'required', replacement: 'mustPublish' },
	{ key: 'needs', replacement: 'publicationNeeds' },
] as const;
function deprecatedWorkflowKeys(value: unknown, path: string): RenamedConfigurationKey[] {
	return isRecord(value) && Object.hasOwn(value, 'triggers')
		? [{ key: `${path}.triggers`, replacement: `${path}.existingTriggers` }]
		: [];
}
function releaseOnlyKeysOnPreparation(value: unknown, path: string): RenamedConfigurationKey[] {
	if (!isRecord(value)) return [];
	return Object.keys(releaseOnlyWorkflowFieldsOnEarlierPreparation).flatMap(key =>
		Object.hasOwn(value, key) ? [{ key: `${path}.prepare.${key}`, replacement: `${path}.release.${key}` }] : []
	);
}
function deprecatedStreamKeysOf(stream: unknown, path: string): RenamedConfigurationKey[] {
	if (!isRecord(stream)) return [];
	const operations = Array.isArray(stream.operations) ? stream.operations : [];
	return [
		...deprecatedStreamKeys.flatMap(entry =>
			Object.hasOwn(stream, entry.key)
				? [{ key: `${path}.${entry.key}`, replacement: `${path}.${entry.replacement}` }]
				: []
		),
		...deprecatedWorkflowKeys(stream.prepare, `${path}.prepare`),
		...releaseOnlyKeysOnPreparation(stream.prepare, path),
		...deprecatedWorkflowKeys(stream.release, `${path}.release`),
		...operations.flatMap((entry, index) => deprecatedWorkflowKeys(entry, `${path}.operations[${index}]`)),
	];
}
function deprecatedSetupChoiceKeys(choices: unknown): RenamedConfigurationKey[] {
	if (!isRecord(choices) || !Array.isArray(choices.streams)) return [];
	return choices.streams.flatMap((stream, index) => deprecatedStreamKeysOf(stream, `streams[${index}]`));
}
const deprecatedKey = mutableStruct({ key: Schema.String, replacement: Schema.String });
export const setupChoicesInputCodec = mapped(
	Schema.toEncoded(setupChoicesLegacyCodec),
	mutableStruct({ choices: setupChoicesLegacyCodec, deprecatedKeys: mutableArray(deprecatedKey) }),
	choices => ({ choices, deprecatedKeys: deprecatedSetupChoiceKeys(choices) }),
	({ choices }) => choices,
);
export type SetupChoicesInput = Decoded<typeof setupChoicesInputCodec>;
export function deprecatedSetupChoiceWarnings(origin: string, keys: readonly RenamedConfigurationKey[]): string[] {
	return keys.map(entry => `${origin}: ${entry.key} is deprecated. Use ${entry.replacement}.`);
}

export const setupPreviewRequest = mutableStruct({
	repository: text,
	choices: Schema.optional(setupChoicesReadableCodec),
});
export const setupPreviewRequestInput = mutableStruct({
	...setupPreviewRequest.fields,
	choices: Schema.optional(setupChoicesInputCodec),
});
export const setupApplyRequest = mutableStruct({
	repository: text,
	choices: Schema.optional(setupChoicesReadableCodec),
	planId: Schema.String,
	sourceSha: Schema.String,
	setupHead: Schema.NullOr(Schema.String),
	takeOver: Schema.optional(Schema.Boolean),
});
export const setupApplyRequestInput = mutableStruct({
	...setupApplyRequest.fields,
	choices: Schema.optional(setupChoicesInputCodec),
});
export const setupApplyResponse = mutableStruct({
	url: Schema.String,
	warnings: Schema.optional(mutableArray(Schema.String)),
});
