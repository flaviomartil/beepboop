import { Effect } from 'effect';
import type { RunIdentity } from '@/auth/actions-oidc.ts';
import { workflowIdentity } from '@/auth/actions-oidc.ts';
import type { AdminOrigin } from '@/auth/admin.ts';
import { administrator, adminOrigin } from '@/auth/admin.ts';
import type { AutomationService, ParsedAutomationBindings } from '@/automation/service.ts';
import type { AnyRoute, Known, Route } from '@/contract/routes.ts';
import type { AdminActor } from '@/domain/audit.ts';
import type { RepositoryRecord } from '@/domain/inventory.ts';
import { fromSync } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { decodeRequest, forbidden, notFound, securityKeyRequired } from '@/domain/problems/domain-error.ts';
import type { ReadyRepository } from '@/domain/repository.ts';
import { readiness, requireReady } from '@/domain/repository.ts';
import type { Contract, Decoded, Encoded } from '@/kernel/schema/structs.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';

export interface Context {
	request: Request;
	env: ParsedAutomationBindings;
	service: AutomationService;
}
export interface AdminContext extends Context {
	actor: string;
	adminActor: AdminActor;
	origin: AdminOrigin;
}
export interface WorkflowContext extends Context {
	identity: RunIdentity;
}
export interface EnrolledContext extends WorkflowContext {
	enrollment: RepositoryRecord;
}

export function storedRepository(
	service: AutomationService,
	id: number,
	missing: string,
): Effect.Effect<RepositoryRecord, DomainError> {
	return service.store.repositories.get(id).pipe(
		Effect.filterOrFail(
			(repository): repository is RepositoryRecord => repository !== undefined,
			() => notFound('repository', missing, String(id)),
		),
	);
}

export function readyRepository(
	service: AutomationService,
	id: number,
	missing: string,
): Effect.Effect<ReadyRepository, DomainError> {
	return storedRepository(service, id, missing).pipe(Effect.flatMap(requireReady));
}

export function deprecatedField(route: AnyRoute, field: string, replacement: string): Effect.Effect<void> {
	return Effect.logWarning('route.deprecated').pipe(Effect.annotateLogs({ path: route.path, field, replacement }));
}

export interface Endpoint<R extends AnyRoute> {
	route: R;
	run(context: Context, read: Effect.Effect<unknown, DomainError>): Effect.Effect<unknown, DomainError>;
}

type Reply<S extends Contract> = Effect.Effect<Known<Encoded<S>>, DomainError>;
type Handle<Q extends Contract, S extends Contract, C> = (input: Decoded<Q>, context: C) => Reply<S>;
interface Elevated<S extends Contract> {
	readonly commit: Reply<S>;
}

function respond<S extends Contract>(schema: S, reply: Reply<S>): Reply<S> {
	return reply.pipe(Effect.tap(result => fromSync(() => decodeSync(schema, result))));
}

function parsed<Q extends Contract>(route: Route<Q, Contract>, read: Effect.Effect<unknown, DomainError>) {
	return read.pipe(Effect.flatMap(raw => decodeRequest(route.request, raw)));
}

export function admin<Q extends Contract, S extends Contract>(
	route: Route<Q, S>,
	handle: Handle<Q, S, AdminContext>,
): Endpoint<Route<Q, S>> {
	return adminWithRequestDecoder(route, route.request, handle);
}

export function adminWithRequestDecoder<Q extends Contract, I extends Contract, S extends Contract>(
	route: Route<Q, S>,
	requestDecoder: I,
	handle: Handle<I, S, AdminContext>,
): Endpoint<Route<Q, S>> {
	return {
		route,
		run: (context, read) =>
			Effect.gen(function*() {
				const actor = yield* administrator(context.request, context.env, context.service.authentication);
				const input = yield* read.pipe(Effect.flatMap(raw => decodeRequest(requestDecoder, raw)));
				const origin = adminOrigin(context.request);
				return yield* respond(
					route.response,
					handle(input, { ...context, actor, adminActor: { kind: 'admin', subject: actor }, origin }),
				);
			}),
	};
}

type ProvenContract = Contract & { readonly Type: { readonly proof?: string | undefined } };

export function elevated<Q extends ProvenContract, S extends Contract>(
	route: Route<Q, S>,
	precheck: (input: Decoded<Q>, context: AdminContext) => Effect.Effect<Elevated<S>, DomainError>,
): Endpoint<Route<Q, S>> {
	return {
		route,
		run: (context, read) =>
			Effect.gen(function*() {
				const actor = yield* administrator(context.request, context.env, context.service.authentication);
				const input = yield* parsed(route, read);
				const origin = adminOrigin(context.request);
				const { commit } = yield* precheck(input, {
					...context,
					actor,
					adminActor: { kind: 'admin', subject: actor },
					origin,
				});
				if (input.proof === undefined) return yield* securityKeyRequired();
				yield* context.service.authentication.authenticators.consume(actor, input.proof);
				return yield* respond(route.response, commit);
			}),
	};
}

function identify(context: Context, allowPullRequestTarget = false): Effect.Effect<RunIdentity, DomainError> {
	return workflowIdentity(
		context.request,
		context.env.APPLICATION_ORIGIN,
		context.env.ownerId,
		context.service.authentication.workflowKeys,
		allowPullRequestTarget,
	);
}

export function workflowToken<Q extends Contract, S extends Contract>(
	route: Route<Q, S>,
	handle: Handle<Q, S, WorkflowContext>,
): Endpoint<Route<Q, S>> {
	return {
		route,
		run: (context, read) =>
			Effect.gen(function*() {
				const identity = yield* identify(context);
				const input = yield* parsed(route, read);
				return yield* respond(route.response, handle(input, { ...context, identity }));
			}),
	};
}

export function workflow<Q extends Contract, S extends Contract>(
	route: Route<Q, S>,
	handle: Handle<Q, S, EnrolledContext>,
	options?: { readonly allowPullRequestTarget: boolean },
): Endpoint<Route<Q, S>> {
	return {
		route,
		run: (context, read) =>
			Effect.gen(function*() {
				const identity = yield* identify(context, options?.allowPullRequestTarget);
				const enrollment = yield* context.service.store.repositories.get(identity.repositoryId);
				if (!enrollment || readiness(enrollment).kind === 'suspended') {
					return yield* forbidden('Repository is not enrolled or has been suspended');
				}
				const input = yield* parsed(route, read);
				return yield* respond(route.response, handle(input, { ...context, identity, enrollment }));
			}),
	};
}
