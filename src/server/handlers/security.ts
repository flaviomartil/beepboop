import { Effect } from 'effect';
import { routes } from '@/contract/routes.ts';
import { admin, elevated } from '@/server/handlers/kit.ts';

export const securityEndpoints = {
	authenticatorsOptions: admin(
		routes.authenticatorsOptions,
		(input, { service, actor }) => service.authentication.authenticators.options(actor, input),
	),
	authenticatorsVerify: admin(
		routes.authenticatorsVerify,
		(input, { service, actor }) => service.authentication.authenticators.verify(actor, input.id, input.response),
	),
	authenticatorsRemove: elevated(
		routes.authenticatorsRemove,
		(input, { service, actor, adminActor }) =>
			Effect.gen(function*() {
				const authenticators = service.authentication.authenticators;
				yield* authenticators.removable(actor, input.id);
				return {
					commit: Effect.gen(function*() {
						yield* authenticators.remove(actor, input.id);
						yield* service.store.audit(adminActor, 'authenticator.remove', input.id);
						return { removed: true };
					}),
				};
			}),
	),
	cliSessionsRevoke: admin(routes.cliSessionsRevoke, (input, { service, adminActor }) =>
		Effect.gen(function*() {
			yield* service.authentication.cliSessions.revoke(input.id);
			yield* service.store.audit(adminActor, 'cli.revoke', input.id.slice(0, 12));
			return { ok: true };
		})),
	cliSessionsRevokeAll: admin(routes.cliSessionsRevokeAll, (_, { service, adminActor }) =>
		Effect.gen(function*() {
			yield* service.authentication.cliSessions.revokeAll();
			yield* service.store.audit(adminActor, 'cli.revoke-all', 'all');
			return { ok: true };
		})),
} as const;
