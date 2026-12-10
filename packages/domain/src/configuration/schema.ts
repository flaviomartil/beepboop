import type { CronExpression } from 'cron-parser';
import { CronExpressionParser } from 'cron-parser';
import { Effect, Result, Schema } from 'effect';
import {
	automationEventKinds,
	packageVersionChangedEvent,
	releaseAutomationEvent,
} from '@/domain/automation-events.ts';
import {
	defaultWinGetTagPrefix,
	jobKeyPattern,
	managerNames,
	winGetConfigPattern,
	winGetTagPrefixPattern,
	workflowFilePattern,
} from '@/domain/catalog.ts';
import { actionsRevisionPattern } from '@/domain/configuration/actions-revision.ts';
import { configurationPath } from '@/domain/configuration/path.ts';
import { distributionPathProblem } from '@/domain/distribution-validation.ts';
import { inputSchema, outputSchema, platformSchema } from '@/domain/outputs.ts';
import { parseIdentityUpgradingLegacyTypes } from '@/domain/package-identity.ts';
import { textSchema as nonempty, stringsSchema as strings } from '@/domain/parsing/schema-result.ts';
import { presetReferencePattern } from '@/domain/preset.ts';
import type { Diagnostic, DiagnosticCode } from '@/domain/problems/diagnostics.ts';
import { isDiagnosticCode } from '@/domain/problems/diagnostics.ts';
import { purl } from '@/domain/purl/index.ts';
import { refPolicyValue } from '@/domain/refs.ts';
import type { Operation } from '@/domain/release-operation.ts';
import {
	operationName,
	parseOperation,
	prepareOperation,
	releaseOperation,
	reservedOperations,
} from '@/domain/release-operation.ts';
import { configurableStartsOnly, releaseStarts, storedReleaseStarts } from '@/domain/release-start.ts';
import {
	companionModulesSentence,
	defaultPublishWhen,
	defaultVersionScope,
	legacyApprovalPolicies,
	legacyVersionings,
	legacyVersionLandingSchema,
	mustPublishSentence,
	packageTagsSentence,
	publicationNeedsSentence,
	publishWhenDescription,
	publishWhenOfLegacyApproval,
	publishWhenSchema,
	versionLandingOfLegacyBump,
	versionLandingSchema,
	versionLandsDescription,
	versionPrMergeDescription,
	versionPrMergeSchema,
	versionScopeDescription,
	versionScopeOfLegacyVersioning,
	versionScopeSchema,
} from '@/domain/setup-terms.ts';
import { streamEntries, streamNameSchema } from '@/domain/stream-name.ts';
import { versionFileSchema } from '@/domain/version-files.ts';
import { tagVersionSourceSchema } from '@/domain/version-tags.ts';
import { executionIdInput } from '@/domain/workflow-inputs.ts';
import { tagPrefixSchema, workflowRefSchema, workflowSetup, workflowSetupValue } from '@/domain/workflow-setup.ts';
import { dependencyOrder } from '@/kernel/collections/dependency-order.ts';
import { repositoryRelativePath } from '@/kernel/path/relative-path.ts';
import { identifierPattern } from '@/kernel/schema/ids.ts';
import type { Decoded, ValidationContext } from '@/kernel/schema/structs.ts';
import {
	mapped,
	matchesPattern,
	mutableArray,
	mutableRecord,
	mutableStruct,
	refined,
	schemaIssues,
	strictStruct,
	withValidation,
} from '@/kernel/schema/structs.ts';

export const bindingModes = ['observe', 'dispatch'] as const;
export type BindingMode = (typeof bindingModes)[number];
export const observeMode: BindingMode = 'observe';
export const dispatchMode: BindingMode = 'dispatch';
export const managerNameSchema = Schema.Literals(managerNames);

const binding = {
	outputs: Schema.optional(mutableArray(outputSchema)),
	artifactInputs: Schema.optional(mutableArray(inputSchema)),
	platform: Schema.optional(platformSchema),
	refs: Schema.optional(refPolicyValue),
	mode: Schema.optional(Schema.Literals(bindingModes)),
	backfill: Schema.optional(Schema.Boolean),
	each: Schema.optional(Schema.Literal('package')),
	needs: Schema.optional(strings),
	needsJobs: Schema.optional(mutableRecord(Schema.String, strings)),
	publications: Schema.optional(strings),
	schedule: Schema.optional(Schema.String),
	file: Schema.String,
	ref: Schema.optional(Schema.String),
	inputs: mutableRecord(Schema.String, Schema.Union([Schema.String, Schema.Boolean, Schema.Finite])).pipe(
		Schema.withDecodingDefault(Effect.succeed({})),
	),
	required: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(true))),
	setup: Schema.optional(workflowSetupValue),
};
export const bindingValue = mutableStruct(binding);
export const streamPrepareFields = {
	strategy: Schema.optional(Schema.Literals(['managed', 'workflow'])),
	workflow: Schema.optional(bindingValue),
	versionLands: Schema.optional(versionLandingSchema),
	versionPrMerge: Schema.optional(versionPrMergeSchema),
};
export const streamReleaseFields = {
	publishWhen: publishWhenSchema,
	workflow: Schema.optional(bindingValue),
};
const streamValue = mutableStruct({
	versionFiles: Schema.optional(mutableArray(versionFileSchema)),
	versionSource: Schema.optional(tagVersionSourceSchema),
	packages: Schema.optional(strings),
	companionModules: Schema.optional(strings),
	packageTags: Schema.optional(strings),
	versionScope: versionScopeSchema,
	concurrency: Schema.Literals(['queue', 'supersede-pending']),
	prepare: mutableStruct(streamPrepareFields),
	release: mutableStruct(streamReleaseFields),
	startFrom: Schema.optional(storedReleaseStarts),
	workflows: mutableRecord(Schema.String, bindingValue),
	legacyReleaseWorkflow: Schema.optional(Schema.String),
	mustPublish: strings,
	publicationNeeds: Schema.optional(mutableRecord(Schema.String, strings)),
	credentials: strings,
	distTags: mutableStruct({ stable: Schema.String, prerelease: Schema.String }),
});
export const streamValueFields = streamValue.fields;
const subscriptionFields = {
	id: Schema.String,
	sourceStream: Schema.optional(streamNameSchema),
	sourceGroup: Schema.optional(Schema.String),
	publication: Schema.optional(Schema.String),
	source: Schema.String,
	workflow: Schema.optional(Schema.String),
};
export const subscriptionIssue = strictStruct({
	title: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(256)),
	body: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(60_000)),
});
const subscriptionValue = Schema.Union([
	mutableStruct({
		...subscriptionFields,
		event: Schema.Literals(automationEventKinds),
		stream: streamNameSchema,
		operation: operationName,
	}),
	mutableStruct({ ...subscriptionFields, event: Schema.Literal(packageVersionChangedEvent), issue: subscriptionIssue }),
]);
export const wingetValue = mutableStruct({
	config: Schema.String,
	tagPrefix: Schema.String,
	automatic: Schema.Boolean,
});
export const configurationValue = mutableStruct({
	actionsRevision: Schema.optional(Schema.String),
	winget: Schema.optional(wingetValue),
	extends: strings,
	managers: mutableArray(managerNameSchema),
	streams: mutableRecord(streamNameSchema, streamValue),
	subscriptions: mutableArray(subscriptionValue),
});

const identifier = Schema.String.check(matchesPattern(identifierPattern));

function issue(ctx: ValidationContext, code: DiagnosticCode, message: string, path: (string | number)[]): void {
	ctx.addIssue({ code: 'custom', message, path, params: { diagnostic: code } });
}

export const packageReference = mapped(
	nonempty,
	refined(nonempty, value => {
		if (!value.startsWith('pkg:')) return true;
		const parsed = parseIdentityUpgradingLegacyTypes(value);
		return Result.isSuccess(parsed) && purl(parsed.success) === value;
	}),
	(value, ctx) => {
		if (!value.startsWith('pkg:')) return value;
		const identity = parseIdentityUpgradingLegacyTypes(value);
		if (Result.isSuccess(identity)) return purl(identity.success);
		ctx.addIssue({ code: 'custom', message: identity.failure.message });
		return value;
	},
	value => value,
).annotate({
	identifier: 'packageReference',
	description:
		'Package URL (versionless for release selection). Legacy manager:name references are accepted for compatibility.',
});
const packageReferences = mutableArray(packageReference);

export const utcCronMessage = 'Schedules use five-field UTC cron';
export function fiveFieldCron(value: string): boolean {
	return value.trim().split(/\s+/).length === 5;
}
export function parseUtcCron(value: string): CronExpression {
	return CronExpressionParser.parse(value, { tz: 'UTC' });
}
const cron = refined(
	nonempty,
	value => fiveFieldCron(value) && Result.isSuccess(Result.try(() => parseUtcCron(value))),
	utcCronMessage,
);

const refPolicyFields = {
	prefix: tagPrefixSchema.pipe(
		Schema.withDecodingDefault(Effect.succeed('v')),
	),
	aliases: refined(
		mutableArray(Schema.Literals(['major', 'minor'])),
		aliases => new Set(aliases).size === aliases.length,
		'Invalid aliases',
	).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
};
const refPolicyInput = Schema.Union([
	strictStruct({
		...refPolicyFields,
		phase: Schema.Literals(['version', 'aliases']),
		signed: Schema.optional(Schema.Boolean),
		immutable: Schema.optional(Schema.Boolean),
		distribution: Schema.optional(Schema.Never),
	}),
	strictStruct({
		...refPolicyFields,
		phase: Schema.Literal('version'),
		signed: Schema.Literal(true),
		immutable: Schema.Literal(true),
		distribution: strictStruct({
			files: refined(
				mutableArray(nonempty).check(Schema.isMinLength(1)),
				files => distributionPathProblem(files) === undefined,
				'Use distinct, non-overlapping repository-relative distribution file paths outside Git and workflows',
			),
			ancestry: Schema.Literal('ours'),
		}),
	}),
]);
const refPolicy = mapped(
	refPolicyInput,
	Schema.toType(refPolicyValue),
	({ phase, prefix, aliases, signed, immutable, distribution }) => ({
		phase,
		prefix,
		aliases,
		signed: signed === true,
		...(immutable === undefined ? {} : { immutable }),
		...(distribution === undefined ? {} : { distribution }),
	}),
	(value): Decoded<typeof refPolicyInput> =>
		value.distribution
			? { ...value, phase: 'version', signed: true, immutable: true, distribution: value.distribution }
			: { ...value, distribution: undefined },
);

function bindingSchema() {
	const shape = strictStruct({
		file: Schema.String.check(matchesPattern(workflowFilePattern, { message: 'Workflow must be a filename' })),
		ref: Schema.optional(
			workflowRefSchema,
		),
		inputs: Schema.optional(mutableRecord(Schema.String, Schema.Union([Schema.String, Schema.Boolean, Schema.Finite]))),
		required: Schema.optional(Schema.Boolean),
		needs: Schema.optional(mutableArray(nonempty)),
		needsJobs: Schema.optional(
			mutableRecord(
				identifier,
				mutableArray(Schema.String.check(matchesPattern(jobKeyPattern))).check(Schema.isMinLength(1)),
			),
		).annotate({
			description:
				'Jobs of an observed operation in needs that must succeed before this operation starts, keyed by that operation',
		}),
		schedule: Schema.optional(cron),
		publications: Schema.optional(packageReferences),
		mode: Schema.optional(Schema.Literals(bindingModes)),
		backfill: Schema.optional(Schema.Boolean).annotate({
			description: 'Allow this standalone dispatch operation to run for an existing published release',
		}),
		each: Schema.optional(Schema.Literal('package')),
		refs: Schema.optional(refPolicy),
		platform: Schema.optional(platformSchema),
		outputs: Schema.optional(mutableArray(outputSchema)),
		artifactInputs: Schema.optional(mutableArray(inputSchema)),
		setup: Schema.optional(workflowSetup),
	});
	const checked = withValidation(shape, (binding, ctx) => {
		if (
			binding.backfill && (binding.mode !== 'dispatch' || binding.refs || binding.each || binding.schedule
				|| binding.needs?.length || binding.artifactInputs?.length)
		) {
			issue(
				ctx,
				'reserved-operation',
				'Backfill requires standalone dispatch without refs, a schedule or dependencies',
				[
					'backfill',
				],
			);
		}
		if (
			binding.each
			&& (binding.outputs !== undefined || binding.artifactInputs !== undefined || binding.refs !== undefined)
		) {
			issue(ctx, 'each-package-input', 'Per-package workflows cannot declare outputs, artifact inputs or refs', [
				'each',
			]);
		}
		for (const key of Object.keys(binding.inputs ?? {})) {
			if (key === executionIdInput || (binding.each && key === 'package')) {
				issue(ctx, 'reserved-operation', `Input ${key} is set by Beepboop`, ['inputs', key]);
			}
		}
		const ids = (binding.outputs ?? []).map(output => output.id);
		if (new Set(ids).size !== ids.length) issue(ctx, 'duplicate-identity', 'Duplicate output', ['outputs']);
	});
	return mapped(checked, Schema.toType(bindingValue), binding => ({
		...(binding.outputs ? { outputs: binding.outputs } : {}),
		...(binding.artifactInputs ? { artifactInputs: binding.artifactInputs } : {}),
		...(binding.platform ? { platform: binding.platform } : {}),
		...(binding.refs ? { refs: binding.refs } : {}),
		...(binding.mode === undefined ? {} : { mode: binding.mode }),
		...(binding.backfill === undefined ? {} : { backfill: binding.backfill }),
		...(binding.each === undefined ? {} : { each: binding.each }),
		...(binding.needs === undefined && !binding.artifactInputs
			? {}
			: {
				needs: [
					...new Set([...(binding.needs ?? []), ...(binding.artifactInputs ?? []).map(input => input.operation)]),
				],
			}),
		...(binding.needsJobs === undefined ? {} : { needsJobs: binding.needsJobs }),
		...(binding.publications === undefined ? {} : { publications: binding.publications }),
		...(binding.schedule === undefined ? {} : { schedule: binding.schedule }),
		file: binding.file,
		...(binding.ref === undefined ? {} : { ref: binding.ref }),
		inputs: binding.inputs ?? {},
		required: binding.required !== false,
		...(binding.setup ? { setup: binding.setup } : {}),
	}), value => value).annotate({ identifier: 'workflow' });
}

export const defaultDistTags = { stable: 'latest', prerelease: 'next' };
const distTags = strictStruct({
	stable: nonempty.pipe(Schema.withDecodingDefault(Effect.succeed(defaultDistTags.stable))),
	prerelease: nonempty.pipe(Schema.withDecodingDefault(Effect.succeed(defaultDistTags.prerelease))),
});
const publicationNeeds = mutableRecord(nonempty, mutableArray(nonempty));

function streamSchema() {
	const binding = bindingSchema();
	const workflows = mutableRecord(identifier, binding);
	const releaseInput = strictStruct({
		publishWhen: Schema.optional(publishWhenSchema).annotate({ description: publishWhenDescription }),
		approval: Schema.optional(Schema.Literals(legacyApprovalPolicies)).annotate({ deprecated: true }),
		workflow: Schema.optional(binding),
	}).annotate({ identifier: 'releaseStage' });
	const shape = strictStruct({
		versionScope: Schema.optional(versionScopeSchema).annotate({ description: versionScopeDescription }),
		versioning: Schema.optional(Schema.Literals(legacyVersionings)).annotate({ deprecated: true }),
		versionFiles: Schema.optional(mutableArray(versionFileSchema)),
		versionSource: Schema.optional(strictStruct({
			kind: Schema.Literal('tags'),
			prefix: tagPrefixSchema,
		})),
		packages: Schema.optional(packageReferences),
		companionModules: Schema.optional(packageReferences).annotate({ description: companionModulesSentence }),
		packageTags: Schema.optional(packageReferences).annotate({ description: packageTagsSentence }),
		prepare: strictStruct({
			version: Schema.optional(Schema.Literal('manual')).annotate({ deprecated: true }),
			workflow: Schema.optional(binding),
			strategy: Schema.optional(Schema.Literals(['managed', 'workflow'])),
			versionLands: Schema.optional(versionLandingSchema).annotate({ description: versionLandsDescription }),
			bump: Schema.optional(legacyVersionLandingSchema).annotate({ deprecated: true }),
			versionPrMerge: Schema.optional(versionPrMergeSchema).annotate({ description: versionPrMergeDescription }),
		}).pipe(Schema.withDecodingDefault(Effect.succeed({}))),
		release: Schema.optional(releaseInput),
		promote: Schema.optional(releaseInput).annotate({ deprecated: true }),
		startFrom: Schema.optional(releaseStarts),
		start: Schema.optional(releaseStarts).annotate({ deprecated: true }),
		workflows: withValidation(workflows, (value, ctx) => {
			for (const name of reservedOperations) {
				if (Object.hasOwn(value, name)) {
					issue(ctx, 'reserved-operation', `${name} is configured under ${name}.workflow`, [name]);
				}
			}
		}).pipe(Schema.withDecodingDefault(Effect.succeed({}))),
		mustPublish: Schema.optional(packageReferences).annotate({ description: mustPublishSentence }),
		required: Schema.optional(packageReferences).annotate({ deprecated: true }),
		publicationNeeds: Schema.optional(publicationNeeds).annotate({ description: publicationNeedsSentence }),
		needs: Schema.optional(publicationNeeds).annotate({ deprecated: true }),
		credentials: mutableArray(nonempty).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
		distTags: Schema.optional(distTags),
		channels: Schema.optional(distTags).annotate({ deprecated: true }),
		concurrency: Schema.Literals(['queue', 'supersede-pending']).pipe(
			Schema.withDecodingDefault(Effect.succeed('queue')),
		),
	});
	return mapped(shape, Schema.toType(streamValue), stream => {
		const release = stream.release ?? stream.promote ?? {};
		const publicationNeeds = stream.publicationNeeds ?? stream.needs;
		return {
			...(stream.versionFiles === undefined ? {} : { versionFiles: stream.versionFiles }),
			...(stream.versionSource ? { versionSource: stream.versionSource } : {}),
			...(stream.packages === undefined ? {} : { packages: stream.packages }),
			...(stream.companionModules === undefined ? {} : { companionModules: stream.companionModules }),
			...(stream.packageTags === undefined ? {} : { packageTags: stream.packageTags }),
			versionScope: stream.versionScope
				?? (stream.versioning ? versionScopeOfLegacyVersioning[stream.versioning] : defaultVersionScope),
			concurrency: stream.concurrency,
			prepare: {
				...(stream.prepare.strategy === undefined ? {} : { strategy: stream.prepare.strategy }),
				...(stream.prepare.workflow ? { workflow: stream.prepare.workflow } : {}),
				...(stream.prepare.versionLands
					? { versionLands: stream.prepare.versionLands }
					: stream.prepare.bump
					? { versionLands: versionLandingOfLegacyBump[stream.prepare.bump] }
					: {}),
				...(stream.prepare.versionPrMerge ? { versionPrMerge: stream.prepare.versionPrMerge } : {}),
			},
			release: {
				publishWhen: release.publishWhen
					?? (release.approval ? publishWhenOfLegacyApproval[release.approval] : defaultPublishWhen),
				...(release.workflow ? { workflow: release.workflow } : {}),
			},
			...(stream.startFrom ?? stream.start
				? { startFrom: configurableStartsOnly(stream.startFrom ?? stream.start ?? []) }
				: {}),
			workflows: stream.workflows,
			mustPublish: stream.mustPublish ?? stream.required ?? [],
			...(publicationNeeds === undefined ? {} : { publicationNeeds }),
			credentials: stream.credentials,
			distTags: stream.distTags ?? stream.channels ?? defaultDistTags,
		};
	}, value => value).annotate({ identifier: 'stream' });
}

const subscriptionCommon = { id: identifier, source: nonempty, stream: streamNameSchema, operation: operationName };
function subscriptionSchema() {
	const release = strictStruct({
		...subscriptionCommon,
		event: Schema.Literal(releaseAutomationEvent),
		sourceStream: Schema.optional(streamNameSchema),
		sourceGroup: Schema.optional(nonempty),
		publication: Schema.optional(nonempty),
	});
	const packageChanged = strictStruct({ ...subscriptionCommon, event: Schema.Literal(packageVersionChangedEvent) });
	const packageIssue = strictStruct({
		id: identifier,
		source: nonempty,
		event: Schema.Literal(packageVersionChangedEvent),
		issue: subscriptionIssue,
	});
	const workflowRun = strictStruct({
		...subscriptionCommon,
		event: Schema.Literal('workflow_run'),
		workflow: Schema.String.check(
			matchesPattern(workflowFilePattern, { message: 'Workflow subscription requires an exact filename' }),
		),
	});
	return mapped(
		Schema.Union([release, packageChanged, packageIssue, workflowRun]),
		Schema.toType(subscriptionValue).check(
			Schema.makeFilter(value => value.event !== 'workflow_run' || typeof value.workflow === 'string'),
		),
		subscription => subscription,
		value =>
			value.event === 'workflow_run'
				? { ...value, event: 'workflow_run' as const, workflow: value.workflow ?? '' }
				: value.event === releaseAutomationEvent
				? { ...value, event: releaseAutomationEvent }
				: { ...value, event: 'package.version.changed' as const },
	).annotate({ identifier: 'subscription' });
}

const winget = mapped(
	strictStruct({
		config: refined(
			Schema.String.check(matchesPattern(winGetConfigPattern)),
			repositoryRelativePath,
			'Invalid WinGet configuration path',
		).annotate({ description: 'Path to WinGet package JSON in the release commit' }),
		tagPrefix: Schema.String.check(matchesPattern(winGetTagPrefixPattern)).pipe(
			Schema.withDecodingDefault(Effect.succeed(defaultWinGetTagPrefix)),
		),
		automatic: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))),
	}),
	Schema.toType(wingetValue),
	({ config, tagPrefix, automatic }) => ({ config, tagPrefix, automatic }),
	value => value,
);

export type WorkflowBinding = Decoded<ReturnType<typeof bindingSchema>>;
export type Stream = Decoded<ReturnType<typeof streamSchema>>;
export type Subscription = Decoded<ReturnType<typeof subscriptionSchema>>;
export function operations(stream: Stream): ReadonlyMap<Operation, WorkflowBinding> {
	const result = new Map<Operation, WorkflowBinding>();
	for (const [name, binding] of Object.entries(stream.workflows)) {
		const operation = parseOperation(name);
		if (operation !== undefined && !reservedOperations.some(reserved => reserved === operation)) {
			result.set(operation, binding);
		}
	}
	if (stream.prepare.workflow) result.set(prepareOperation, stream.prepare.workflow);
	if (stream.release.workflow) result.set(releaseOperation, stream.release.workflow);
	return result;
}

export function operationNamed(
	configured: ReadonlyMap<Operation, WorkflowBinding>,
	name: string,
): WorkflowBinding | undefined {
	const operation = parseOperation(name);
	return operation === undefined ? undefined : configured.get(operation);
}

function graph(stream: Stream, path: (string | number)[], ctx: ValidationContext): void {
	const operationsOf = operations(stream);
	const bindingOf = (name: string) => operationNamed(operationsOf, name);
	const where = (name: string): (string | number)[] =>
		reservedOperations.some(reserved => reserved === name) ? [...path, name, 'workflow'] : [...path, 'workflows', name];
	let cyclic = false;
	dependencyOrder(
		operationsOf.keys(),
		(name, dependent): Result.Result<readonly string[] | undefined> => {
			const operation = bindingOf(name);
			if (operation) return Result.succeed(operation.needs ?? []);
			if (dependent !== undefined) {
				issue(ctx, 'unknown-reference', `Unknown dependency ${name}`, [...where(dependent), 'needs']);
			}
			return Result.succeed(undefined);
		},
		name => {
			if (!cyclic) issue(ctx, 'cycle', 'Operation dependency cycle', where(name));
			cyclic = true;
			return Result.void;
		},
	);
	if (cyclic) return;
	const approved = (name: string): boolean =>
		name === releaseOperation || (bindingOf(name)?.needs ?? []).some(approved);
	for (const [name, operation] of operationsOf) {
		for (const needed of operation.needs ?? []) {
			if (bindingOf(needed)?.backfill) {
				issue(ctx, 'reserved-operation', `Operation ${name} cannot depend on backfill ${needed}`, [
					...where(name),
					'needs',
				]);
			}
		}
		for (const input of operation.artifactInputs ?? []) {
			if (!bindingOf(input.operation)?.outputs?.some(output => output.id === input.output)) {
				issue(
					ctx,
					'unknown-reference',
					`Unknown output: ${input.operation}/${input.output}`,
					[...where(name), 'artifactInputs'],
				);
			}
		}
		for (const needed of Object.keys(operation.needsJobs ?? {})) {
			if (!operation.needs?.includes(needed) || bindingOf(needed)?.mode !== observeMode) {
				issue(ctx, 'unknown-reference', `needsJobs.${needed} must name an observed operation listed in needs`, [
					...where(name),
					'needsJobs',
					needed,
				]);
			}
		}
		if (operation.refs && !approved(name)) {
			issue(ctx, 'unknown-reference', 'Ref publication must run after the release workflow', [
				...where(name),
				'refs',
			]);
		}
	}
}

export const configurationSchema = mapped(
	withValidation(
		strictStruct({
			$schema: Schema.optional(Schema.String),
			extends: mutableArray(
				Schema.String.check(matchesPattern(presetReferencePattern, { message: 'Invalid preset reference' })),
			).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
			managers: mutableArray(managerNameSchema).pipe(
				Schema.withDecodingDefault(Effect.succeed([...managerNames])),
			),
			streams: mutableRecord(streamNameSchema, streamSchema()).pipe(Schema.withDecodingDefault(Effect.succeed({}))),
			subscriptions: mutableArray(subscriptionSchema()).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
			winget: Schema.optional(winget),
			actionsRevision: Schema.optional(Schema.String.check(matchesPattern(actionsRevisionPattern))).annotate({
				description: 'Published Actions version or full commit that setup pins in generated workflows',
			}),
		}),
		(configuration, ctx) => {
			for (const [name, stream] of streamEntries(configuration.streams)) graph(stream, ['streams', name], ctx);
			const ids = new Set<string>();
			configuration.subscriptions.forEach((subscription, index) => {
				if (ids.has(subscription.id)) {
					issue(ctx, 'duplicate-identity', 'Duplicate subscription', ['subscriptions', index, 'id']);
				}
				ids.add(subscription.id);
				if ('issue' in subscription) return;
				const stream = Object.hasOwn(configuration.streams, subscription.stream)
					? configuration.streams[subscription.stream]
					: undefined;
				if (!stream || !operations(stream).has(subscription.operation)) {
					issue(ctx, 'unknown-reference', 'Subscription references an unknown operation', [
						'subscriptions',
						index,
						'operation',
					]);
				}
			});
		},
	),
	Schema.toType(configurationValue),
	configuration => ({
		...(configuration.winget === undefined ? {} : { winget: configuration.winget }),
		...(configuration.actionsRevision === undefined ? {} : { actionsRevision: configuration.actionsRevision }),
		extends: configuration.extends,
		managers: configuration.managers,
		streams: configuration.streams,
		subscriptions: configuration.subscriptions,
	}),
	value => value,
).annotate({ title: 'Repository release automation' });
export type Configuration = Decoded<typeof configurationSchema>;

function codeOf(issue: ReturnType<typeof schemaIssues>[number]): DiagnosticCode {
	if (issue.code !== 'custom') return 'invalid-configuration';
	const code = issue.params?.diagnostic;
	return typeof code === 'string' && isDiagnosticCode(code) ? code : 'invalid-configuration';
}

export function issueMessage(issue: ReturnType<typeof schemaIssues>[number]): string {
	return issue.path.length ? `${issue.path.map(String).join('.')}: ${issue.message}` : issue.message;
}

export function configurationProblem(message: string, code: DiagnosticCode = 'invalid-configuration'): Diagnostic {
	return { code, severity: 'blocking', subject: { kind: 'file', path: configurationPath }, message };
}

export function configurationDiagnostics(error: Schema.SchemaError): Diagnostic[] {
	return schemaIssues(error).map(issue => configurationProblem(issueMessage(issue), codeOf(issue)));
}
