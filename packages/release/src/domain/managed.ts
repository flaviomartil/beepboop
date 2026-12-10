import { Clock, Effect } from 'effect';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { prepareOperation } from '@/domain/release-operation.ts';
import { startOriginLabels } from '@/domain/release-start.ts';
import type { ReadyRepository } from '@/domain/repository.ts';
import { defaultPublishWhen, publishWhenSentences } from '@/domain/setup-terms.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { createExecution } from '@/release/domain/execution/execution.ts';
import type { ExecutionTrigger } from '@/release/domain/execution/trigger.ts';
import type { Execution, PreparationPlan, ReleaseStarted } from '@/release/domain/execution/types.ts';
import { executionId, planIdentity } from '@/release/domain/identity-keys.ts';

export function preparationBody(execution: Pick<Execution, 'configuration' | 'stream' | 'started'>): string {
	const { started } = execution;
	if (started) {
		return `Started from ${
			startOriginLabels[started.via]
		}. Merging this PR publishes the release, and nothing asks again.`;
	}
	const publishWhen = execution.configuration.streams[execution.stream]?.release.publishWhen ?? defaultPublishWhen;
	return `\`publishWhen: ${publishWhen}\`: ${publishWhenSentences[publishWhen]}`;
}

export function createReleasePreparation(
	repository: ReadyRepository,
	stream: StreamName,
	plan: PreparationPlan,
	started?: ReleaseStarted,
): Effect.Effect<Execution, DomainError> {
	return Effect.gen(function*() {
		if (!repository.configuration.streams[stream]?.prepare.workflow) {
			return yield* createManagedPreparation(repository, stream, plan, started);
		}
		if (plan.sourceSha !== repository.sha) return yield* precondition('Preparation source is not available');
		const identity = yield* planIdentity(plan, repository, stream);
		const execution = yield* createExecution(repository, {
			stream,
			operation: prepareOperation,
			trigger: { kind: 'plan', planId: identity },
			sourceSha: repository.sha,
			version: plan._tag === 'Release' ? plan.version : undefined,
		});
		execution.preparation = { _tag: 'Delegated', plan: structuredClone(plan) };
		if (started) execution.started = started;
		return execution;
	});
}

function createManagedPreparation(
	repository: ReadyRepository,
	stream: StreamName,
	plan: PreparationPlan,
	started?: ReleaseStarted,
): Effect.Effect<Execution, DomainError> {
	return Effect.gen(function*() {
		const clock = yield* Clock.Clock;

		const configuration = repository.configuration;
		if (!configuration.streams[stream]) return yield* precondition('Unknown stream');
		if (plan.sourceSha !== repository.sha) return yield* precondition('Preparation source revision changed');
		if (plan.requiresPreparation) {
			return yield* precondition(
				`Lockfiles need regenerating and ${stream} has no preparation workflow. Add one in release setup.`,
			);
		}
		if (!plan.edits.length) return yield* precondition('Preparation has no edits');
		const identity = yield* planIdentity(plan, repository, stream);
		const trigger: ExecutionTrigger = { kind: 'plan', planId: identity };
		const id = yield* executionId(repository.id, stream, prepareOperation, trigger);
		const versions = plan._tag === 'Release'
			? plan.version
			: plan.groups.map(group => `${group.id} ${group.version}`).join(', ');
		const execution: Execution = {
			...(started ? { started } : {}),
			id,
			repositoryId: repository.id,
			repository: repository.name,
			stream,
			operation: prepareOperation,
			trigger,
			configuration: structuredClone(configuration),
			configurationSha: repository.sha,
			presetShas: { ...repository.presetShas },
			sourceSha: plan.sourceSha,
			...(plan._tag === 'Release' ? { version: plan.version } : {}),
			state: 'ready',
			dependencies: [],
			attempts: 0,
			publications: [],
			artifacts: [],
			createdAt: clock.currentTimeMillisUnsafe(),
			updatedAt: clock.currentTimeMillisUnsafe(),
			preparation: {
				_tag: 'Managed',
				plan: structuredClone(plan),
				branch: `release/${stream}/${identity}`,
				title: `chore(release): prepare ${versions}`,
				body: `Prepare ${versions}\n\nSource: ${plan.sourceSha}\nPlan: ${identity}\n\n${
					preparationBody({ configuration, stream, ...(started ? { started } : {}) })
				}`,
			},
		};
		return execution;
	});
}
