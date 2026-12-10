import { Effect, Result, Struct } from 'effect';
import {
	legacyStreamKey,
	previousObservedReleaseWorkflowName,
	previousReleaseStageName,
} from '@/domain/configuration/legacy-names.ts';
import {
	bindingWithRenamedReferences,
	publicationRenames,
	renamedPublicationNeeds,
	renamedReferences,
} from '@/domain/configuration/names.ts';
import type { Configuration } from '@/domain/configuration/schema.ts';
import { configurationValue } from '@/domain/configuration/schema.ts';
import type { ExecutionId } from '@/domain/execution-id.ts';
import { executionIdentifier } from '@/domain/execution-id.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import { presetRevisionTexts } from '@/domain/preset-revision.ts';
import { fromPromise } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { observedReleaseWorkflowName, prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import {
	legacyApprovalOfPublishWhen,
	legacyBumpOfVersionLanding,
	legacyTriggersOfExistingTriggers,
	legacyVersioningOfVersionScope,
} from '@/domain/setup-terms.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { defaultStreamName } from '@/domain/stream-name.ts';
import { versionSourceText } from '@/domain/version-tags.ts';
import { dependencyOrder } from '@/kernel/collections/dependency-order.ts';
import { isRecord } from '@/kernel/collections/records.ts';
import { sha256Hex } from '@/kernel/crypto/sha256.ts';
import { encodeSync, mutableStruct } from '@/kernel/schema/structs.ts';
import type { ExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import { executionTriggerKey, sameExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import type { Execution, ReleasePlan } from '@/release/domain/execution/types.ts';
import { alreadyPrepared } from '@/release/domain/planning/editors.ts';
import type { PlannedOperation, ReleaseSetPlan } from '@/release/domain/planning/plan.ts';

const identifiedConfiguration = mutableStruct(Struct.omit(configurationValue.fields, ['actionsRevision']));

// Stored execution and plan identities hash the release stage as promote and the adopted release.yml workflow as release.
const releaseStageIdentityName = previousReleaseStageName;
const observedReleaseWorkflowIdentityName = previousObservedReleaseWorkflowName;

function identifiedOperationName(name: string): string {
	if (name === releaseOperation) return releaseStageIdentityName;
	if (name === releaseStageIdentityName) return `workflow:${name}`;
	if (name === observedReleaseWorkflowName) return observedReleaseWorkflowIdentityName;
	return name;
}

function identifiedOperation(operation: string): string {
	const [name = operation, ...packageTarget] = operation.split('#');
	return [identifiedOperationName(name), ...packageTarget].join('#');
}

type OperationNames = Readonly<Record<string, string>>;

function historicalOperationNames(legacyReleaseWorkflow?: string): OperationNames {
	return {
		[releaseOperation]: releaseStageIdentityName,
		[releaseStageIdentityName]: `workflow:${releaseStageIdentityName}`,
		...(legacyReleaseWorkflow ? { [legacyReleaseWorkflow]: observedReleaseWorkflowIdentityName } : {}),
	};
}

function historicalName(name: string, names: OperationNames): string {
	return Object.hasOwn(names, name) ? names[name] ?? name : name;
}

function identifiedWorkflowSetup(setup: unknown): unknown {
	if (!isRecord(setup)) return setup;
	return Object.fromEntries(
		Object.entries(setup).map(([key, value]) =>
			key === 'existingTriggers'
				? ['triggers', Object.entries(legacyTriggersOfExistingTriggers).find(([name]) => name === value)?.[1] ?? value]
				: [key, value]
		),
	);
}

function identifiedBinding(binding: unknown, operations: OperationNames, publications: OperationNames): unknown {
	const renamed = bindingWithRenamedReferences(binding, operations, publications);
	return isRecord(renamed) && 'setup' in renamed
		? { ...renamed, setup: identifiedWorkflowSetup(renamed.setup) }
		: renamed;
}

function identifiedRole(
	key: string,
	value: unknown,
	operations: OperationNames,
	publications: OperationNames,
): unknown {
	if (!isRecord(value)) return value;
	const { workflow, ...role } = value;
	const bound = 'workflow' in value ? { workflow: identifiedBinding(workflow, operations, publications) } : {};
	if (key === releaseOperation) {
		const { publishWhen, ...rest } = role;
		const approval = Object.entries(legacyApprovalOfPublishWhen).find(([name]) => name === publishWhen)?.[1];
		return { ...(approval ? { approval } : {}), ...bound, ...rest };
	}
	const { strategy, versionLands, ...rest } = role;
	const bump = Object.entries(legacyBumpOfVersionLanding).find(([name]) => name === versionLands)?.[1];
	return {
		...(strategy === undefined ? {} : { strategy }),
		version: 'manual',
		...bound,
		...(bump ? { bump } : {}),
		...rest,
	};
}

function identifiedStream(stream: Record<string, unknown>, operations: OperationNames): unknown {
	const publications = publicationRenames(operations);
	return Object.fromEntries(
		Object.entries(stream).filter(([field]) => field !== 'legacyReleaseWorkflow').map(([field, value]) => {
			const key = legacyStreamKey(field) ?? field;
			if (key === prepareOperation || key === releaseOperation) {
				return [historicalName(key, operations), identifiedRole(key, value, operations, publications)];
			}
			if (key === 'versioning') {
				return [key, Object.entries(legacyVersioningOfVersionScope).find(([name]) => name === value)?.[1] ?? value];
			}
			if (key === 'workflows' && isRecord(value)) {
				return [
					key,
					Object.fromEntries(
						Object.entries(value).map(([name, binding]) => [
							historicalName(name, operations),
							identifiedBinding(binding, operations, publications),
						]),
					),
				];
			}
			if (key === 'required') return [key, renamedReferences(value, publications)];
			if (key === 'needs') return [key, renamedPublicationNeeds(value, publications)];
			return [key, value];
		}),
	);
}

export function executionId(
	repositoryId: number,
	stream: StreamName,
	operation: string,
	trigger: ExecutionTrigger,
): Effect.Effect<ExecutionId, DomainError> {
	return identityHash(repositoryId, stream, identifiedOperation(operation), executionTriggerKey(trigger)).pipe(
		Effect.map(id => executionIdentifier.make(id)),
	);
}

const observedReleaseWorkflowWithSuffix = new RegExp(`^${observedReleaseWorkflowName}-[0-9]+$`);

export type ReadStoredExecution = (id: ExecutionId) => Effect.Effect<Execution | undefined, DomainError>;

export function resolveObservedExecution(
	read: ReadStoredExecution,
	repositoryId: number,
	stream: StreamName,
	operation: string,
	trigger: Extract<ExecutionTrigger, { kind: 'observed' }>,
): Effect.Effect<{ id: ExecutionId; existing?: Execution }, DomainError> {
	return Effect.gen(function*() {
		const preferred = identifiedOperation(operation);
		// A migrated release workflow may have gained a suffix. Its sibling may own the literal
		// observe-release hash, even though new identities normally hash that name as release.
		const historical = operation === observedReleaseWorkflowName
			? operation
			: observedReleaseWorkflowWithSuffix.test(operation)
			? observedReleaseWorkflowIdentityName
			: undefined;
		const candidates = historical === undefined ? [preferred] : [preferred, historical];
		let available: ExecutionId | undefined;
		for (const name of candidates) {
			const hash = yield* identityHash(repositoryId, stream, name, executionTriggerKey(trigger));
			const id = executionIdentifier.make(hash);
			const existing = yield* read(id);
			if (
				existing?.repositoryId === repositoryId && existing.stream === stream
				&& existing.operation === operation && sameExecutionTrigger(existing.trigger, trigger)
			) return { id, existing };
			// Only reuse the old release hash for a suffixed binding when its record already exists.
			if (!existing && (name === preferred || operation === observedReleaseWorkflowName)) available ??= id;
		}
		if (available === undefined) {
			return yield* precondition(`Execution ID already belongs to another operation: ${operation}`);
		}
		return { id: available };
	});
}

function identityHash(repositoryId: number, scope: string, operation: string, key: string) {
	return fromPromise(() => sha256Hex(JSON.stringify([repositoryId, scope, operation, key])));
}

export function subscriptionIssueId(
	repositoryId: number,
	subscriptionId: string,
	eventId: string,
): Effect.Effect<string, DomainError> {
	return identityHash(repositoryId, subscriptionId, 'issue', `package:${eventId}`);
}

function identifiedReleaseSetOperations(
	operations: readonly PlannedOperation[],
	names: OperationNames,
): PlannedOperation[] {
	const identified = operations.map(operation => ({
		...operation,
		id: historicalName(operation.id, names),
		needs: operation.needs.map(needed => historicalName(needed, names)).sort(),
		inputs: operation.inputs.map(input => ({ ...input, operation: historicalName(input.operation, names) })),
	}));
	if (identified.every((operation, index) => operation.id === operations[index]?.id)) return identified;

	// Planning traverses sorted operation IDs and dependencies. Restore that order as well as the old names.
	const byId = new Map(identified.map(operation => [operation.id, operation]));
	const order = dependencyOrder(
		[...byId.keys()].sort(),
		id => {
			const operation = byId.get(id);
			return operation ? Result.succeed(operation.needs) : Result.fail(undefined);
		},
		() => Result.fail(undefined),
	);
	return Result.match(order, {
		onFailure: () => identified,
		onSuccess: ids => ids.flatMap(id => {
			const operation = byId.get(id);
			return operation ? [operation] : [];
		}),
	});
}

function identifiedPlanDiagnostics(plan: ReleasePlan | ReleaseSetPlan): string[] {
	const alreadyPreparedDiagnostics = new Set(
		('groups' in plan ? plan.groups.map(group => group.version) : [plan.version])
			.map(version => alreadyPrepared(version, plan.sourceSha)),
	);
	return plan.diagnostics.map(diagnostic => {
		switch (diagnostic) {
			case 'Preparation workflow must regenerate lockfiles and generated version carriers before the release':
				return 'Preparation workflow must regenerate lockfiles and generated version carriers before promotion';
			case 'Preparation workflow must regenerate lockfiles before the release':
				return 'Preparation workflow must regenerate lockfiles before promotion';
			default:
				return alreadyPreparedDiagnostics.has(diagnostic)
					? diagnostic.replace('Preparing creates its release', 'Preparing creates its promotion')
					: diagnostic;
		}
	});
}

export function planIdentity(
	plan: ReleasePlan | ReleaseSetPlan,
	provenance?: Pick<RepositoryRecord, 'configuration' | 'presetShas'>,
	stream: StreamName = defaultStreamName,
): Effect.Effect<string, DomainError> {
	const { _tag: _kind, ...fields } = plan;
	const diagnostics = identifiedPlanDiagnostics(plan);
	const configuration = provenance?.configuration;
	const operations = historicalOperationNames(configuration?.streams[stream]?.legacyReleaseWorkflow);
	const identifiedPlan = 'packages' in fields
		? {
			...fields,
			packages: fields.packages.map(pkg => ({ ...pkg, versionSource: versionSourceText(pkg.versionSource) })),
			diagnostics,
		}
		: { ...fields, operations: identifiedReleaseSetOperations(fields.operations, operations), diagnostics };
	return fromPromise(() =>
		sha256Hex(JSON.stringify({
			plan: identifiedPlan,
			configuration: configuration && identifiedConfigurationEncoding(configuration),
			presetShas: provenance?.presetShas && presetRevisionTexts(provenance.presetShas),
		}))
	);
}

function identifiedConfigurationEncoding(configuration: Configuration): unknown {
	const encoded = encodeSync(identifiedConfiguration, configuration);
	const streams = Object.fromEntries(
		Object.entries(encoded.streams).map(([name, stream]) => [
			name,
			identifiedStream(stream, historicalOperationNames(stream.legacyReleaseWorkflow)),
		]),
	);
	const subscriptions = encoded.subscriptions.map(subscription =>
		'operation' in subscription
			? {
				...subscription,
				operation: historicalName(
					subscription.operation,
					historicalOperationNames(encoded.streams[subscription.stream]?.legacyReleaseWorkflow),
				),
			}
			: subscription
	);
	return Object.fromEntries(
		Object.entries(encoded).map(([key, value]) => [
			key,
			key === 'streams' ? streams : key === 'subscriptions' ? subscriptions : value,
		]),
	);
}

export function releaseEventId(
	execution: Pick<Execution, 'repositoryId' | 'stream' | 'configurationSha' | 'sourceSha' | 'releaseSet'> & {
		version: string;
	},
): string {
	return `release:${execution.repositoryId}:${execution.stream}:${execution.configurationSha}:${execution.sourceSha}:${execution.version}${
		execution.releaseSet ? `:${execution.releaseSet.preparationId}:${execution.releaseSet.group}` : ''
	}`;
}

export function sameReleaseEvent(
	left: Pick<Execution, 'repositoryId' | 'trigger' | 'sourceSha' | 'configurationSha'>,
	right: Pick<Execution, 'repositoryId' | 'trigger' | 'sourceSha' | 'configurationSha'>,
): boolean {
	return left.repositoryId === right.repositoryId && sameExecutionTrigger(left.trigger, right.trigger)
		&& left.sourceSha === right.sourceSha && left.configurationSha === right.configurationSha;
}
