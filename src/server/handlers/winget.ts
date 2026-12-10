import { Effect } from 'effect';
import type { AutomationService } from '@/automation/service.ts';
import { routes } from '@/contract/routes.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { admin, storedRepository } from '@/server/handlers/kit.ts';

function enrolled(service: AutomationService, id: number): Effect.Effect<RepositoryRecord, DomainError> {
	return storedRepository(service, id, 'Repository not enrolled');
}

export const wingetEndpoints = {
	wingetList: admin(routes.wingetList, (_, { service }) => service.winget().list()),
	wingetRefresh: admin(
		routes.wingetRefresh,
		(_, { service }) => service.winget().reconcile().pipe(Effect.as({ ok: true })),
	),
	wingetReleases: admin(
		routes.wingetReleases,
		(input, { service }) =>
			enrolled(service, input.repositoryId).pipe(Effect.flatMap(repository => service.winget().releases(repository))),
	),
	wingetPreview: admin(
		routes.wingetPreview,
		(input, { service }) =>
			enrolled(service, input.repositoryId).pipe(
				Effect.flatMap(repository => service.winget().plan(repository, input.releaseId)),
			),
	),
	wingetSubmit: admin(routes.wingetSubmit, (input, { service, adminActor }) =>
		Effect.gen(function*() {
			const repository = yield* enrolled(service, input.repositoryId);
			const result = yield* service.winget().submit(repository, input.releaseId, input.digest);
			yield* service.store.audit(adminActor, 'winget.submit', result.plan.id);
			return result;
		})),
} as const;
