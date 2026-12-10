import { Schema, SchemaGetter } from 'effect';
import { parseActor } from '@/domain/audit.ts';
import { automationEventKinds } from '@/domain/automation-events.ts';
import { managerNameSchema } from '@/domain/configuration/schema.ts';
import { executionApprovers } from '@/domain/execution-approvers.ts';
import { executionIdentifier } from '@/domain/execution-id.ts';
import { approvalRequest } from '@/domain/execution-state-groups.ts';
import { executionStates } from '@/domain/execution-states.ts';
import { githubRunState } from '@/domain/github-run-state.ts';
import type { Edit } from '@/domain/inventory.ts';
import { inputSchema, outputSchema, platformSchema } from '@/domain/outputs.ts';
import { identityOf, packageId } from '@/domain/package-identity.ts';
import { stringsSchema as strings } from '@/domain/parsing/schema-result.ts';
import type { PreparationResult } from '@/domain/preparation-result.ts';
import { autoMergeSchema, preparationResultSchema } from '@/domain/preparation-result.ts';
import { storedPresetRevisions } from '@/domain/preset-revision.ts';
import { invalid } from '@/domain/problems/domain-error.ts';
import { outcomes } from '@/domain/publication-outcomes.ts';
import type { RefState } from '@/domain/refs.ts';
import { refPlanSchema } from '@/domain/refs.ts';
import { gateFindings, gateSkip, legacyGateFindings } from '@/domain/release-gates.ts';
import { operationName, releaseOperation } from '@/domain/release-operation.ts';
import { startOriginSchema } from '@/domain/release-start.ts';
import { versionPrMergeSchema } from '@/domain/setup-terms.ts';
import { storedActor } from '@/domain/stored-actor.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { decodeSync, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import { timestamp } from '@/kernel/schema/timestamp.ts';
import { storedBinding, storedConfiguration } from '@/persistence/codecs/configuration.ts';
import { storedWithDistTags } from '@/persistence/codecs/dist-tag.ts';
import { identity, pkg } from '@/persistence/codecs/v1.ts';
import type { Publication } from '@/publication/domain/publication.ts';
import { completion, inState, neverDispatched } from '@/release/domain/execution/execution.ts';
import type { ResolvedInput } from '@/release/domain/execution/outputs.ts';
import type { ExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import { parseExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import type {
	Artifact,
	AutomationEvent,
	Execution,
	ExecutionState,
	Preparation,
	PreparationOutcome,
	PreparationPlan,
	ReleasePlan,
	ReleaseReference,
} from '@/release/domain/execution/types.ts';
import type { ReleaseSetPlan } from '@/release/domain/planning/plan.ts';

export { preparationResultSchema, refPlanSchema };

const edit: Schema.Codec<Edit, unknown> = mutableStruct({
	path: Schema.String,
	before: Schema.String,
	after: Schema.String,
});
const releasePlanFields = {
	lockfiles: Schema.optional(strings),
	version: Schema.String,
	sourceSha: Schema.String,
	edits: mutableArray(edit),
	packages: mutableArray(pkg),
	diagnostics: strings,
	requiresPreparation: Schema.Boolean,
};
const releaseSetPlanFields = {
	lockfiles: strings,
	sourceSha: Schema.String,
	groups: mutableArray(mutableStruct({ id: Schema.String, packages: strings, version: Schema.String })),
	operations: mutableArray(mutableStruct({
		id: Schema.String,
		group: Schema.String,
		needs: strings,
		platform: Schema.optional(platformSchema),
		inputs: mutableArray(inputSchema),
		outputs: mutableArray(outputSchema),
		version: Schema.String,
	})),
	publicationOrder: strings,
	edits: mutableArray(edit),
	diagnostics: strings,
	requiresPreparation: Schema.Boolean,
};
const releasePlan: Schema.Codec<ReleasePlan, unknown> = mutableStruct({
	_tag: Schema.Literal('Release'),
	...releasePlanFields,
});
const releaseSetPlan: Schema.Codec<ReleaseSetPlan, unknown> = mutableStruct({
	_tag: Schema.Literal('ReleaseSet'),
	...releaseSetPlanFields,
});
const plan = Schema.Union([releasePlan, releaseSetPlan]);
const legacyPlan = Schema.Union([mutableStruct(releasePlanFields), mutableStruct(releaseSetPlanFields)]);
const outcome = Schema.Literals(outcomes);
const publicationFields = mutableStruct({
	identity: Schema.optional(identity),
	id: Schema.String,
	manager: managerNameSchema,
	name: Schema.String,
	version: Schema.String,
	digest: Schema.optional(Schema.String),
	url: Schema.optional(Schema.String),
	distTag: Schema.optional(Schema.String),
	required: Schema.Boolean,
});
const packagePublication: Schema.Codec<Publication, unknown> = Schema.Union([
	mutableStruct({ ...publicationFields.fields, ...{ outcome } }),
	mutableStruct({
		...publicationFields.fields,
		...{
			outcome: Schema.Literal('rate-limited'),
			retryAfter: timestamp,
		},
	}),
]);
const artifact: Schema.Codec<Artifact, unknown> = mutableStruct({
	id: Schema.Finite,
	runId: Schema.Finite,
	name: Schema.String,
	digest: Schema.String,
	expiresAt: Schema.String,
});
const releaseReference: Schema.Codec<ReleaseReference, unknown> = mutableStruct({
	id: Schema.String,
	group: Schema.optional(Schema.String),
	repository: mutableStruct({ id: Schema.Finite, name: Schema.String }),
	stream: streamNameSchema,
	commit: Schema.String,
	version: Schema.String,
	tag: Schema.optional(Schema.String),
	releaseId: Schema.optional(Schema.Finite),
	publications: mutableArray(packagePublication),
	artifacts: mutableArray(artifact),
});
const resolvedInput: Schema.Codec<ResolvedInput, unknown> = mutableStruct({
	...inputSchema.fields,
	executionId: Schema.String,
	sourceSha: Schema.String,
	version: Schema.optional(Schema.String),
	platform: Schema.optional(platformSchema),
	kind: outputSchema.fields.kind,
	artifact,
});
const shaLike = Schema.String;
export const executionTriggerSchema: Schema.Codec<ExecutionTrigger, unknown> = Schema.Union([
	mutableStruct({ kind: Schema.Literal('plan'), planId: Schema.String }),
	mutableStruct({ kind: Schema.Literal('release'), version: Schema.String, sourceSha: shaLike }),
	mutableStruct({ kind: Schema.Literal('observed'), runId: Schema.Finite }),
	mutableStruct({ kind: Schema.Literal('backfill'), parentId: Schema.String, sourceSha: shaLike }),
	mutableStruct({ kind: Schema.Literal('schedule'), tick: Schema.Finite }),
	mutableStruct({ kind: Schema.Literal('release-set'), preparationId: Schema.String, sourceSha: shaLike }),
	mutableStruct({ kind: Schema.Literal('subscription'), subscriptionId: Schema.String, eventId: Schema.String }),
	mutableStruct({ kind: Schema.Literal('legacy'), key: Schema.String }),
]);
const releaseStarted = mutableStruct({
	via: startOriginSchema,
	actor: storedActor,
	force: Schema.optional(Schema.Literal(true)),
});
export const preparationOutcomeSchema: Schema.Codec<PreparationOutcome, unknown> = mutableStruct({
	result: preparationResultSchema,
	started: Schema.optional(releaseStarted),
});
const preparationProgress = {
	head: Schema.optional(Schema.String),
	result: Schema.optional(preparationResultSchema),
};
const preparationSchema: Schema.Codec<Preparation, unknown> = Schema.Union([
	mutableStruct({
		_tag: Schema.Literal('Managed'),
		plan,
		branch: Schema.String,
		title: Schema.String,
		body: Schema.String,
		...preparationProgress,
	}),
	mutableStruct({
		_tag: Schema.Literal('Delegated'),
		plan,
		edits: Schema.optional(mutableArray(edit)),
		...preparationProgress,
	}),
]);
const legacyPreparationResult = mutableStruct({
	url: Schema.String,
	head: Schema.String,
	kind: Schema.optional(Schema.Literal('commit')),
	autoMerge: Schema.optional(autoMergeSchema),
});
const legacyPreparationFields = {
	prepared: Schema.optional(mutableStruct({
		edits: mutableArray(edit),
		head: Schema.optional(Schema.String),
		result: Schema.optional(legacyPreparationResult),
	})),
	managed: Schema.optional(mutableStruct({
		kind: Schema.Literal('prepare'),
		plan: legacyPlan,
		branch: Schema.String,
		title: Schema.String,
		body: Schema.String,
		head: Schema.optional(Schema.String),
		result: Schema.optional(legacyPreparationResult),
	})),
	plan: Schema.optional(legacyPlan),
};
export const refStatesSchema: Schema.Codec<RefState[], unknown> = mutableArray(
	mutableStruct({ name: Schema.String, oid: Schema.String, commit: Schema.String }),
);
const releaseSetFields = {
	preparationId: executionIdentifier,
	group: Schema.String,
	workflowId: Schema.optional(Schema.String),
	operationCount: Schema.optional(Schema.Finite),
	workflowError: Schema.optional(Schema.String),
};
const storedReleaseSet = mutableStruct({
	...releaseSetFields,
	mustPublish: Schema.optional(strings),
	required: Schema.optional(strings),
});
const executionFields = {
	preparation: Schema.optional(preparationSchema),
	releaseSet: Schema.optional(mutableStruct({ ...releaseSetFields, mustPublish: strings })),
	resolvedInputs: Schema.optional(mutableArray(resolvedInput)),
	refPlan: Schema.optional(refPlanSchema),
	confirmedTagOid: Schema.optional(Schema.String),
	reclaims: Schema.optional(refStatesSchema),
	discoveredPublicationIds: Schema.optional(mutableArray(Schema.String)),
	moduleTags: Schema.optional(mutableArray(mutableStruct({ id: Schema.String, prefix: Schema.String }))),
	packageTags: Schema.optional(
		mutableArray(mutableStruct({
			prefix: Schema.String,
			probes: mutableArray(mutableStruct({ reference: Schema.String, publication: packagePublication })),
		})),
	),
	refNamespace: Schema.optional(Schema.Literals(['heads', 'tags'])),
	upstreamRelease: Schema.optional(releaseReference),
	release: Schema.optional(releaseReference),
	id: executionIdentifier,
	repositoryId: Schema.Finite,
	repository: Schema.String,
	stream: streamNameSchema,
	operation: operationName,
	trigger: executionTriggerSchema,
	configuration: storedConfiguration,
	configurationSha: Schema.String,
	presetShas: storedPresetRevisions,
	sourceSha: Schema.String,
	workflowSha: Schema.optional(Schema.String),
	helperShas: Schema.optional(strings),
	version: Schema.optional(Schema.String),
	dependencies: mutableArray(executionIdentifier),
	workflow: Schema.optional(mutableStruct({ ...storedBinding.fields, ...{ ref: Schema.String } })),
	runId: Schema.optional(Schema.Finite),
	runCreatedAt: Schema.optional(Schema.Finite),
	runAttempt: Schema.optional(Schema.Finite),
	github: Schema.optional(githubRunState),
	attempts: Schema.Finite,
	initiatedBy: Schema.optional(storedActor),
	package: Schema.optional(mutableStruct({ id: Schema.String, manager: managerNameSchema })),
	publishKind: Schema.optional(Schema.Literals(['new', 'update'])),
	notBefore: Schema.optional(Schema.Finite),
	supersededRuns: Schema.optional(mutableArray(Schema.Finite)),
	currentWorkflow: Schema.optional(Schema.Boolean),
	draftRelease: Schema.optional(mutableStruct({ id: Schema.Finite, tag: Schema.String })),
	titled: Schema.optional(Schema.Boolean),
	approvedBy: Schema.optional(Schema.Literals(executionApprovers)),
	started: Schema.optional(releaseStarted),
	skippedGates: Schema.optional(mutableArray(gateSkip)),
	gateFindings: Schema.optional(gateFindings),
	reruns: Schema.optional(mutableArray(mutableStruct({ id: Schema.Finite, attempt: Schema.Finite }))),
	versionPrMerge: Schema.optional(versionPrMergeSchema),
	approvedAt: Schema.optional(Schema.Finite),
	publications: mutableArray(packagePublication),
	artifacts: mutableArray(artifact),
	createdAt: Schema.Finite,
	updatedAt: Schema.Finite,
	reason: Schema.optional(Schema.String),
};
const statesWithoutStateFields = executionStates.filter(
	(state): state is Exclude<ExecutionState, 'awaiting-approval' | 'cancelled' | 'dispatching'> =>
		state !== 'awaiting-approval' && state !== 'cancelled' && state !== 'dispatching',
);
export const executionSchema: Schema.Codec<Execution, unknown> = Schema.Union([
	mutableStruct({
		...executionFields,
		state: Schema.Literal('awaiting-approval'),
		approvalRequest: Schema.optional(approvalRequest),
	}),
	mutableStruct({
		...executionFields,
		state: Schema.Literal('cancelled'),
		cancelledBy: Schema.optional(storedActor),
	}),
	mutableStruct({ ...executionFields, state: Schema.Literal('dispatching'), dispatchedAt: Schema.Finite }),
	mutableStruct({ ...executionFields, state: Schema.Literals(statesWithoutStateFields) }),
]);
const storedExecutionSchema = mutableStruct({
	...executionFields,
	...legacyPreparationFields,
	releaseSet: Schema.optional(storedReleaseSet),
	trigger: Schema.optional(executionTriggerSchema),
	eventId: Schema.optional(Schema.String),
	reservation: Schema.optional(Schema.Literals(['new', 'update'])),
	state: Schema.Literals(executionStates),
	approvalRequest: Schema.optional(approvalRequest),
	cancelledBy: Schema.optional(storedActor),
	dispatchedAt: Schema.optional(Schema.Finite),
});
type StoredExecution = Decoded<typeof storedExecutionSchema>;
type StoredReleaseSet = Decoded<typeof storedReleaseSet>;
type LegacyPreparationResult = Decoded<typeof legacyPreparationResult>;
type LegacyPlan = Decoded<typeof legacyPlan>;
export const automationEventSchema: Schema.Codec<AutomationEvent, unknown> = mutableStruct({
	occurredAt: Schema.optional(Schema.Finite),
	id: Schema.String,
	source: Schema.String,
	event: Schema.Literals(automationEventKinds),
	version: Schema.optional(Schema.String),
	workflow: Schema.optional(Schema.String),
	release: Schema.optional(releaseReference),
});

export function identifyExecution(execution: Execution): Execution {
	return {
		...execution,
		publications: execution.publications.map(publication => {
			const identified = { ...publication, identity: identityOf(publication, execution.repository) };
			return {
				...identified,
				id: publication.id === `${publication.manager}:${publication.name}` || publication.id.startsWith('pkg:')
					? packageId(identified)
					: publication.id,
			};
		}),
	};
}
export function currentState(execution: Execution): Execution {
	const actor = execution.reason?.match(/^Cancelled by (.+)$/)?.[1];
	if (execution.state === 'cancelled' && execution.cancelledBy === undefined && actor !== undefined) {
		return { ...execution, cancelledBy: parseActor(actor) };
	}
	if (execution.state !== 'blocked' || execution.github?.kind === 'action-required') return execution;
	if (execution.operation === releaseOperation && neverDispatched(execution)) {
		return inState(execution, 'awaiting-approval');
	}
	if (execution.runId !== undefined && completion(execution, true) === 'verifying') {
		return inState(execution, 'verifying');
	}
	return execution;
}
function currentResult({ kind, url, head, autoMerge }: LegacyPreparationResult): PreparationResult {
	if (kind === 'commit') return { kind, url, head };
	return { kind: 'pull-request', url, head, ...(autoMerge ? { autoMerge } : {}) };
}
function taggedPlan(plan: LegacyPlan): PreparationPlan {
	return 'groups' in plan ? { _tag: 'ReleaseSet', ...plan } : { _tag: 'Release', ...plan };
}
function storedPreparation({ prepared, managed, plan }: StoredExecution): Preparation | undefined {
	if (managed) {
		return {
			_tag: 'Managed',
			plan: taggedPlan(managed.plan),
			branch: managed.branch,
			title: managed.title,
			body: managed.body,
			...(managed.head === undefined ? {} : { head: managed.head }),
			...(managed.result ? { result: currentResult(managed.result) } : {}),
		};
	}
	if (!plan) {
		if (prepared) throw invalid('Stored preparation has no plan', ['plan']);
		return undefined;
	}
	return {
		_tag: 'Delegated',
		plan: taggedPlan(plan),
		...(prepared ? { edits: prepared.edits } : {}),
		...(prepared?.head === undefined ? {} : { head: prepared.head }),
		...(prepared?.result ? { result: currentResult(prepared.result) } : {}),
	};
}
function currentReleaseSet({ required, mustPublish, ...set }: StoredReleaseSet): NonNullable<Execution['releaseSet']> {
	const current = mustPublish ?? required;
	if (!current) throw invalid('Stored release set has no mustPublish', ['releaseSet', 'mustPublish']);
	return { ...set, mustPublish: current };
}
function currentShape(stored: StoredExecution): Execution {
	const {
		prepared: _prepared,
		managed: _managed,
		plan: _plan,
		state,
		approvalRequest: storedApprovalRequest,
		cancelledBy,
		dispatchedAt,
		trigger: storedTrigger,
		eventId,
		releaseSet: storedSet,
		reservation,
		...storedCommon
	} = stored;
	const trigger = storedTrigger ?? (eventId === undefined ? undefined : parseExecutionTrigger(eventId));
	if (!trigger) throw invalid('Stored execution has no trigger', ['trigger']);
	const publishKind = storedCommon.publishKind ?? reservation;
	const releaseSet = storedSet === undefined ? undefined : currentReleaseSet(storedSet);
	const common = {
		...storedCommon,
		trigger,
		...(publishKind === undefined ? {} : { publishKind }),
		...(releaseSet === undefined ? {} : { releaseSet }),
	};
	const preparation = common.preparation ?? storedPreparation(stored);
	const findings = common.gateFindings ?? legacyGateFindings(common.reason);
	const fields = {
		...common,
		...(preparation ? { preparation } : {}),
		...(findings.length ? { gateFindings: findings } : {}),
	};
	switch (state) {
		case 'awaiting-approval':
			return { ...fields, state, ...(storedApprovalRequest ? { approvalRequest: storedApprovalRequest } : {}) };
		case 'cancelled':
			return { ...fields, state, ...(cancelledBy === undefined ? {} : { cancelledBy }) };
		case 'dispatching':
			return { ...fields, state, dispatchedAt: dispatchedAt ?? fields.updatedAt };
		default:
			return { ...fields, state };
	}
}
const storedPublicationDistTags = Schema.Unknown.pipe(Schema.decodeTo(Schema.Unknown, {
	decode: SchemaGetter.transform(storedWithDistTags),
	encode: SchemaGetter.transform(value => value),
}));
export function decodeExecutionV1(value: unknown): Execution {
	return currentState(
		identifyExecution(currentShape(decodeSync(storedExecutionSchema, decodeSync(storedPublicationDistTags, value)))),
	);
}
export function decodeEventV1(value: unknown): AutomationEvent {
	return decodeSync(automationEventSchema, decodeSync(storedPublicationDistTags, value));
}
export {
	edit as editSchema,
	plan as preparationPlanSchema,
	releaseReference as releaseReferenceSchema,
	resolvedInput as resolvedInputSchema,
};
