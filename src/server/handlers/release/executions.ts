import { Effect } from 'effect';
import type { AutomationService } from '@/automation/service.ts';
import { routes } from '@/contract/routes.ts';
import { backfillRefusal, backfillRefusalMessage } from '@/domain/configuration/backfill.ts';
import { executionIdentifier } from '@/domain/execution-id.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { notFound, precondition } from '@/domain/problems/domain-error.ts';
import { requireReady } from '@/domain/repository.ts';
import { readExistingGitRef } from '@/github/git-ref-resources.ts';
import { readExistingReleaseById } from '@/github/release-resources.ts';
import { approvalModeOfPublishRequest } from '@/release/domain/execution/approval-mode.ts';
import { createExecution } from '@/release/domain/execution/execution.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import { backfillSource } from '@/release/domain/execution-facts.ts';
import { admin } from '@/server/handlers/kit.ts';
import { executionViewOf, executionViewsOf } from '@/server/handlers/release/execution-view.ts';

const shortId = /^[0-9a-f]{8,63}$/;

function execution(
	service: AutomationService,
	id: string,
	repositoryId?: number,
): Effect.Effect<Execution, DomainError> {
	return Effect.gen(function*() {
		const matches = shortId.test(id) ? yield* service.store.executionsStarting(id) : [];
		if (matches.length > 1) return yield* precondition(`Several executions start with ${id}; give more of the ID`);
		const known = matches[0]
			?? (repositoryId === undefined && !shortId.test(id) ? yield* service.store.execution(id) : undefined);
		const owner = repositoryId ?? known?.repositoryId;
		const full = known?.id ?? executionIdentifier.make(id);
		const found = owner === undefined
			? undefined
			: yield* service.coordinators.execution(owner, full);
		if (!found) return yield* notFound('execution', 'Unknown execution', id);
		return found;
	});
}

export const executionEndpoints = {
	executionsList: admin(
		routes.executionsList,
		(input, { service }) =>
			(Object.values(input).some(value => value !== undefined)
				? service.store.filteredExecutions(input)
				: service.store.executions()).pipe(Effect.map(executionViewsOf)),
	),
	executionsGet: admin(
		routes.executionsGet,
		(input, { service }) => execution(service, input.id, input.repositoryId).pipe(Effect.map(executionViewOf)),
	),
	executionsBinaries: admin(
		routes.executionsBinaries,
		(input, { service }) =>
			execution(service, input.id, input.repositoryId).pipe(
				Effect.flatMap(found => service.coordinators.binaryProgress(found.repositoryId, found.id)),
			),
	),
	executionsApprovalReadiness: admin(
		routes.executionsApprovalReadiness,
		(input, { service }) =>
			execution(service, input.id, input.repositoryId).pipe(
				Effect.flatMap(found => service.coordinators.approvalReadiness(found.repositoryId, found.id)),
			),
	),
	executionsCancel: admin(
		routes.executionsCancel,
		(input, { service, actor }) =>
			execution(service, input.id, input.repositoryId).pipe(
				Effect.flatMap(found =>
					service.coordinators.cancel(found.repositoryId, found.id, { kind: 'admin', subject: actor })
				),
				Effect.map(executionViewOf),
			),
	),
	executionsPublish: admin(
		routes.executionsPublish,
		(input, { service, actor }) =>
			execution(service, input.id, input.repositoryId).pipe(
				Effect.flatMap(found =>
					service.coordinators.approve(
						found.repositoryId,
						found.id,
						input.sourceSha,
						{ kind: 'admin', subject: actor },
						approvalModeOfPublishRequest(input),
					)
				),
				Effect.map(executionViewOf),
			),
	),
	executionsChecks: admin(
		routes.executionsChecks,
		(input, { service, actor }) =>
			execution(service, input.id, input.repositoryId).pipe(
				Effect.flatMap(found => service.coordinators.resolveChecks(found.repositoryId, found.id, input.choice, {
					kind: 'admin',
					subject: actor,
				})),
				Effect.map(executionViewOf),
			),
	),
	executionsBackfill: admin(routes.executionsBackfill, (input, { service, adminActor }) =>
		Effect.gen(function*() {
			const parent = yield* execution(service, input.id, input.repositoryId);
			const release = backfillSource(parent);
			if (!release) return yield* precondition('Backfill requires a release with a published GitHub release');
			const repository = yield* requireReady(yield* service.catalog.refresh(parent.repository, parent.repositoryId));
			const binding = repository.configuration.streams[parent.stream]?.workflows[input.operation];
			const refusal = backfillRefusal(input.operation, binding, repository.defaultBranch);
			if (refusal) return yield* precondition(backfillRefusalMessage(refusal));
			const gateway = service.gateway;
			const token = yield* gateway.token(parent.repository, parent.repositoryId, { contents: 'read' });
			const published = yield* readExistingReleaseById(gateway, parent.repository, release.releaseId, token);
			const ref = yield* readExistingGitRef(gateway, parent.repository, 'tags', release.tag, token);
			const target = yield* gateway.peelTag(parent.repository, ref.object, token);
			if (
				published.draft !== false || published.tag_name !== release.tag
				|| target.type !== 'commit' || target.sha !== release.commit
			) {
				return yield* precondition('Published release no longer matches the recorded tag and commit');
			}
			const backfill = yield* createExecution(repository, {
				stream: parent.stream,
				operation: input.operation,
				trigger: { kind: 'backfill', parentId: parent.id, sourceSha: repository.sha },
				sourceSha: release.commit,
				version: release.version,
				upstreamRelease: release,
			});
			backfill.initiatedBy = adminActor;
			return executionViewOf(yield* service.enqueue(repository, backfill));
		})),
	executionsRecover: admin(
		routes.executionsRecover,
		(input, { service, actor }) =>
			execution(service, input.id, input.repositoryId).pipe(
				Effect.flatMap(found =>
					service.coordinators.recover(found.repositoryId, found.id, input.recovery, {
						kind: 'admin',
						subject: actor,
					})
				),
				Effect.map(executionViewOf),
			),
	),
} as const;
