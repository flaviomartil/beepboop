import { Effect } from 'effect';
import { routes } from '@/contract/routes.ts';
import { notFound } from '@/domain/problems/domain-error.ts';
import { admin, elevated } from '@/server/handlers/kit.ts';

export const changeEndpoints = {
	changes: admin(routes.changes, (input, { service }) => service.changes.since(input.since, input.repositoryId)),
	adminReindex: elevated(routes.adminReindex, (input, { service, adminActor }) =>
		Effect.gen(function*() {
			const known = (yield* service.store.repositories.read()).map(entry =>
				entry.kind === 'readable' ? entry.value.id : entry.id
			);
			if (input.repositoryId !== undefined && !known.includes(input.repositoryId)) {
				return yield* notFound('repository', 'Unknown repository', String(input.repositoryId));
			}
			const targets = input.repositoryId === undefined ? known : [input.repositoryId];
			return {
				commit: Effect.gen(function*() {
					const counts = yield* Effect.forEach(targets, id => service.coordinators.reindex(id));
					yield* service.store.audit(adminActor, 'admin.reindex', targets.join(','));
					return { queued: counts.reduce((sum, count) => sum + count, 0) };
				}),
			};
		})),
} as const;
