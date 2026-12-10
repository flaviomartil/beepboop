import { Schema, SchemaGetter, SchemaTransformation } from 'effect';
import {
	acknowledged,
	approvalReadiness,
	binaryProgress,
	credentialsView,
	executionStates,
	executionView,
	hookUpdateReply,
	packageTagPage,
	planReview,
	recoveryActions,
	releaseSetRequest,
	securityChallenge,
	securityProof,
	streamGates,
	workflowBeginView,
} from '@/contract/views.ts';
import { changesResponse } from '@/domain/change-feed.ts';
import { GrantSelection, secretDeliveryStates } from '@/domain/credential-grants.ts';
import { executionIdentifier } from '@/domain/execution-id.ts';
import { gitFileModes } from '@/domain/git-file-modes.ts';
import { requestedPermissions } from '@/domain/github-app-permissions.ts';
import {
	destinationInput,
	notificationsView,
	subscriptionInput,
	watchInput,
} from '@/domain/notification-request-and-view-schemas.ts';
import { shaSchema as sha, textSchema as text } from '@/domain/parsing/schema-result.ts';
import { preparationResultSchema } from '@/domain/preparation-result.ts';
import {
	claimStep,
	nextStep,
	publishClaimRequest,
	publishNextRequest,
	publishReportRequest,
	publishRunnerPaths,
	reportStep,
} from '@/domain/publication-ledger-protocol.ts';
import { refPlanSchema } from '@/domain/refs.ts';
import { checkChoices, releaseGate } from '@/domain/release-gates.ts';
import { operationName } from '@/domain/release-operation.ts';
import { approvalShaPattern } from '@/domain/release-start.ts';
import { validRepository } from '@/domain/repository-name.ts';
import { repositoryView } from '@/domain/repository-release-view.ts';
import { setupApplyRequest, setupApplyResponse, setupPreviewRequest } from '@/domain/setup-choices-and-requests.ts';
import { setupPlan } from '@/domain/setup-plan.ts';
import { versionPrMergeSchema } from '@/domain/setup-terms.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import { versionInput } from '@/domain/version-request.ts';
import { winGetSubmissionSchema } from '@/domain/winget-submission.ts';
import { reportedArtifactSchema, reportedPublicationSchema } from '@/domain/workflow-report.ts';
import { tokenPurposes } from '@/domain/workflow-token-purposes.ts';
import type { Contract, Decoded, Encoded } from '@/kernel/schema/structs.ts';
import {
	looseStruct,
	mutableArray,
	mutableRecord,
	mutableStruct,
	numberFromInput,
	refined,
} from '@/kernel/schema/structs.ts';

export type Method = 'GET' | 'POST';
export type Auth = 'admin' | 'elevated' | 'workflow' | 'workflow-token';

export interface Route<Q extends Contract = Contract, R extends Contract = Contract> {
	method: Method;
	path: `/api/${string}`;
	deprecatedPath?: `/api/${string}`;
	auth: Auth;
	idempotent: boolean;
	request: Q;
	response: R;
}

function route<const Q extends Contract, const R extends Contract>(definition: Route<Q, R>): Route<Q, R> {
	return definition;
}

const id = Schema.Finite.check(Schema.isInt()).check(Schema.isGreaterThan(0)).check(
	Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER),
);
const proof = Schema.optional(text);
const none = mutableStruct({});
const authenticatorChallengeRequest = Schema.Union([
	mutableStruct({ kind: Schema.Literal('authenticate') }),
	mutableStruct({ kind: Schema.Literal('register'), label: Schema.optional(Schema.String), proof }),
]);
const executionRef = mutableStruct({ id: text, repositoryId: Schema.optional(id) });
export const executionFilter = mutableStruct({
	repository: Schema.optional(text),
	stream: Schema.optional(text),
	operation: Schema.optional(operationName),
	states: Schema.optional(text.pipe(
		Schema.decodeTo(Schema.Array(Schema.String), {
			decode: SchemaGetter.split(),
			encode: SchemaGetter.transform(states => states.join(',')),
		}),
		Schema.decodeTo(Schema.Array(Schema.Literals(executionStates)), SchemaTransformation.passthroughSupertype()),
	)),
	version: Schema.optional(text),
	limit: Schema.optional(
		numberFromInput.check(Schema.isInt()).check(Schema.isGreaterThanOrEqualTo(1)).check(
			Schema.isLessThanOrEqualTo(200),
		),
	),
});
export type ExecutionFilter = Decoded<typeof executionFilter>;

export const routes = {
	wingetList: route({
		method: 'GET',
		path: '/api/winget',
		auth: 'admin',
		idempotent: true,
		request: none,
		response: mutableArray(winGetSubmissionSchema),
	}),
	repositoriesList: route({
		method: 'GET',
		path: '/api/repositories',
		auth: 'admin',
		idempotent: true,
		request: none,
		response: mutableArray(repositoryView),
	}),
	executionsList: route({
		method: 'GET',
		path: '/api/executions',
		auth: 'admin',
		idempotent: true,
		request: executionFilter,
		response: mutableArray(executionView),
	}),
	notificationsList: route({
		method: 'GET',
		path: '/api/notifications',
		auth: 'admin',
		idempotent: true,
		request: none,
		response: notificationsView,
	}),
	credentialsList: route({
		method: 'GET',
		path: '/api/credentials',
		auth: 'admin',
		idempotent: true,
		request: none,
		response: credentialsView,
	}),
	wingetRefresh: route({
		method: 'POST',
		path: '/api/winget/refresh',
		auth: 'admin',
		idempotent: true,
		request: none,
		response: acknowledged,
	}),
	wingetReleases: route({
		method: 'POST',
		path: '/api/winget/releases',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ repositoryId: id }),
		response: mutableArray(looseStruct({ id: Schema.Finite, tag: Schema.String, name: Schema.String })),
	}),
	wingetPreview: route({
		method: 'POST',
		path: '/api/winget/preview',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ repositoryId: id, releaseId: id }),
		response: looseStruct({
			digest: Schema.String,
			sourceSha: Schema.String,
			files: mutableRecord(Schema.String, Schema.String),
		}),
	}),
	wingetSubmit: route({
		method: 'POST',
		path: '/api/winget/submit',
		auth: 'admin',
		idempotent: false,
		request: mutableStruct({ repositoryId: id, releaseId: id, digest: text }),
		response: winGetSubmissionSchema,
	}),
	repositoriesResolve: route({
		method: 'POST',
		path: '/api/repositories/resolve',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ repository: text }),
		response: repositoryView,
	}),
	repositoriesPackageTags: route({
		method: 'POST',
		path: '/api/repositories/package-tags',
		auth: 'admin',
		idempotent: false,
		request: mutableStruct({
			repositoryId: id,
			stream: streamNameSchema,
			apply: Schema.Boolean,
			after: Schema.optional(text),
		}),
		response: packageTagPage,
	}),
	repositoriesGates: route({
		method: 'POST',
		path: '/api/repositories/gates',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ repositoryId: id, stream: streamNameSchema }),
		response: streamGates,
	}),
	repositoriesGateSkip: route({
		method: 'POST',
		path: '/api/repositories/gates/skip',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({
			repositoryId: id,
			stream: streamNameSchema,
			gate: releaseGate,
			skip: Schema.optional(Schema.Boolean),
		}),
		response: streamGates,
	}),
	repositoriesGateRestore: route({
		method: 'POST',
		path: '/api/repositories/gates/restore',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ repositoryId: id, stream: streamNameSchema, gate: releaseGate }),
		response: streamGates,
	}),
	repositoriesDiscover: route({
		method: 'POST',
		path: '/api/repositories/discover',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ repository: text, repositoryId: Schema.optional(id) }),
		response: repositoryView,
	}),
	setupPreview: route({
		method: 'POST',
		path: '/api/repositories/setup/preview',
		auth: 'admin',
		idempotent: true,
		request: setupPreviewRequest,
		response: setupPlan,
	}),
	setupApply: route({
		method: 'POST',
		path: '/api/repositories/setup/apply',
		auth: 'admin',
		idempotent: false,
		request: setupApplyRequest,
		response: setupApplyResponse,
	}),
	hooksUpdate: route({
		method: 'POST',
		path: '/api/hooks/update',
		deprecatedPath: '/api/releases/update-references',
		auth: 'admin',
		idempotent: false,
		request: mutableStruct({ repositoryId: id, releaseEventId: text, preview: Schema.optional(Schema.Boolean) }),
		response: hookUpdateReply,
	}),
	releasesStartSet: route({
		method: 'POST',
		path: '/api/releases/start-set',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ preparationId: executionIdentifier, sourceSha: sha }),
		response: mutableArray(executionView),
	}),
	releasesPlanSet: route({
		method: 'POST',
		path: '/api/releases/plan-set',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ repositoryId: id, stream: streamNameSchema, plan: releaseSetRequest }),
		response: planReview,
	}),
	releasesPrepareSet: route({
		method: 'POST',
		path: '/api/releases/prepare-set',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({
			repositoryId: id,
			stream: streamNameSchema,
			plan: releaseSetRequest,
			sourceSha: sha,
			planId: text,
		}),
		response: executionView,
	}),
	releasesPlan: route({
		method: 'POST',
		path: '/api/releases/plan',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({
			repositoryId: id,
			stream: streamNameSchema,
			version: versionInput,
			packages: Schema.optional(mutableArray(text)),
			force: Schema.optional(Schema.Boolean),
		}),
		response: planReview,
	}),
	releasesPrepare: route({
		method: 'POST',
		path: '/api/releases/prepare',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({
			repositoryId: id,
			stream: streamNameSchema,
			version: versionInput,
			packages: Schema.optional(mutableArray(text)),
			sourceSha: sha,
			planId: text,
			versionPrMerge: Schema.optional(versionPrMergeSchema),
			start: Schema.optional(Schema.Boolean),
			force: Schema.optional(Schema.Boolean),
		}),
		response: executionView,
	}),
	executionsGet: route({
		method: 'POST',
		path: '/api/executions/get',
		auth: 'admin',
		idempotent: true,
		request: executionRef,
		response: executionView,
	}),
	executionsBinaries: route({
		method: 'POST',
		path: '/api/executions/binaries',
		auth: 'admin',
		idempotent: true,
		request: executionRef,
		response: binaryProgress,
	}),
	executionsApprovalReadiness: route({
		method: 'POST',
		path: '/api/executions/approval-readiness',
		auth: 'admin',
		idempotent: true,
		request: executionRef,
		response: approvalReadiness,
	}),
	executionsCancel: route({
		method: 'POST',
		path: '/api/executions/cancel',
		auth: 'admin',
		idempotent: true,
		request: executionRef,
		response: executionView,
	}),
	executionsPublish: route({
		method: 'POST',
		path: '/api/executions/publish',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({
			...executionRef.fields,
			sourceSha: refined(
				text,
				value => approvalShaPattern.test(value),
				'Expected a lowercase commit SHA with 7 to 40 hexadecimal characters',
			),
			force: Schema.optional(Schema.Boolean),
			queue: Schema.optional(Schema.Boolean),
		}),
		response: executionView,
	}),
	executionsBackfill: route({
		method: 'POST',
		path: '/api/executions/backfill',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ ...executionRef.fields, operation: operationName }),
		response: executionView,
	}),
	executionsRecover: route({
		method: 'POST',
		path: '/api/executions/recover',
		auth: 'admin',
		idempotent: false,
		request: mutableStruct({ ...executionRef.fields, recovery: Schema.Literals(recoveryActions) }),
		response: executionView,
	}),
	executionsChecks: route({
		method: 'POST',
		path: '/api/executions/checks',
		auth: 'admin',
		idempotent: false,
		request: mutableStruct({ ...executionRef.fields, choice: Schema.Literals(checkChoices) }),
		response: executionView,
	}),
	cliSessionsRevoke: route({
		method: 'POST',
		path: '/api/cli-sessions/revoke',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ id: text }),
		response: acknowledged,
	}),
	cliSessionsRevokeAll: route({
		method: 'POST',
		path: '/api/cli-sessions/revoke-all',
		auth: 'admin',
		idempotent: true,
		request: none,
		response: acknowledged,
	}),
	authenticatorsOptions: route({
		method: 'POST',
		path: '/api/authenticators/options',
		auth: 'admin',
		idempotent: false,
		request: authenticatorChallengeRequest,
		response: securityChallenge,
	}),
	authenticatorsVerify: route({
		method: 'POST',
		path: '/api/authenticators/verify',
		auth: 'admin',
		idempotent: false,
		request: mutableStruct({ id: text, response: Schema.Unknown }),
		response: securityProof,
	}),
	authenticatorsRemove: route({
		method: 'POST',
		path: '/api/authenticators/remove',
		auth: 'elevated',
		idempotent: false,
		request: mutableStruct({ id: text, proof }),
		response: looseStruct({ removed: Schema.Boolean }),
	}),
	watchedPackagesAdd: route({
		method: 'POST',
		path: '/api/watched-packages/add',
		auth: 'admin',
		idempotent: true,
		request: watchInput,
		response: acknowledged,
	}),
	watchedPackagesRemove: route({
		method: 'POST',
		path: '/api/watched-packages/remove',
		auth: 'admin',
		idempotent: true,
		request: watchInput,
		response: acknowledged,
	}),
	notificationsSubscription: route({
		method: 'POST',
		path: '/api/notifications/subscription',
		auth: 'admin',
		idempotent: true,
		request: subscriptionInput,
		response: acknowledged,
	}),
	notificationsSave: route({
		method: 'POST',
		path: '/api/notifications/save',
		auth: 'admin',
		idempotent: false,
		request: mutableStruct({ destination: destinationInput }),
		response: looseStruct({ id: Schema.String }),
	}),
	notificationsRemove: route({
		method: 'POST',
		path: '/api/notifications/remove',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({ id: text }),
		response: acknowledged,
	}),
	credentialsReplace: route({
		method: 'POST',
		path: '/api/credentials/replace',
		auth: 'elevated',
		idempotent: false,
		request: mutableStruct({
			alias: text,
			value: text,
			proof,
			expectedVersion: Schema.optional(Schema.NullOr(Schema.Finite.check(Schema.isInt()))),
		}),
		response: looseStruct({ version: Schema.Finite }),
	}),
	credentialsReveal: route({
		method: 'POST',
		path: '/api/credentials/reveal',
		auth: 'elevated',
		idempotent: false,
		request: mutableStruct({ alias: text, proof }),
		response: looseStruct({ value: Schema.String, version: Schema.Finite }),
	}),
	credentialsDeliverSecrets: route({
		method: 'POST',
		path: '/api/credentials/deliver-secrets',
		auth: 'elevated',
		idempotent: false,
		request: mutableStruct({ alias: text, proof }),
		response: mutableArray(looseStruct({ id: Schema.String, state: Schema.Literals(secretDeliveryStates) })),
	}),
	credentialsGrant: route({
		method: 'POST',
		path: '/api/credentials/grant',
		auth: 'elevated',
		idempotent: false,
		request: mutableStruct({ selection: mutableStruct({ ...GrantSelection.fields, repositoryId: id }), proof }),
		response: looseStruct({ granted: Schema.Boolean }),
	}),
	grantsRevoke: route({
		method: 'POST',
		path: '/api/grants/revoke',
		auth: 'elevated',
		idempotent: false,
		request: mutableStruct({ grantId: text, proof }),
		response: looseStruct({ revoked: Schema.Boolean }),
	}),
	changes: route({
		method: 'GET',
		path: '/api/v1/changes',
		auth: 'admin',
		idempotent: true,
		request: mutableStruct({
			since: numberFromInput.check(Schema.isInt()).check(Schema.isGreaterThanOrEqualTo(0)),
			repositoryId: Schema.optional(numberFromInput.pipe(Schema.decodeTo(id))),
		}),
		response: changesResponse,
	}),
	adminReindex: route({
		method: 'POST',
		path: '/api/v1/admin/reindex',
		auth: 'elevated',
		idempotent: true,
		request: mutableStruct({ repositoryId: Schema.optional(id), proof }),
		response: mutableStruct({ queued: Schema.Finite.check(Schema.isInt()).check(Schema.isGreaterThanOrEqualTo(0)) }),
	}),
	workflowToken: route({
		method: 'POST',
		path: '/api/workflow/token',
		auth: 'workflow-token',
		idempotent: false,
		request: mutableStruct({
			permissions: Schema.optional(requestedPermissions),
			repository: Schema.optional(refined(Schema.String, validRepository, 'Expected a repository in owner/name form')),
			purpose: Schema.optional(Schema.Literals(tokenPurposes)),
			includeBotIdentity: Schema.optional(Schema.Boolean),
			identity: Schema.optional(Schema.Boolean),
			executionId: Schema.optional(executionIdentifier),
		}),
		response: looseStruct({
			token: Schema.String,
			bot: Schema.optional(looseStruct({ login: Schema.String, id: Schema.Finite, email: Schema.String })),
		}),
	}),
	workflowStart: route({
		method: 'POST',
		path: '/api/workflow/start',
		auth: 'workflow',
		idempotent: true,
		request: mutableStruct({
			stream: streamNameSchema,
			version: Schema.String.check(Schema.isMinLength(1)),
		}),
		response: executionView,
	}),
	workflowBegin: route({
		method: 'POST',
		path: '/api/workflow/begin',
		auth: 'workflow',
		idempotent: true,
		request: Schema.Union([
			mutableStruct({ executionId: executionIdentifier }),
			mutableStruct({ stream: streamNameSchema, operation: operationName, version: Schema.optional(text) }),
		]),
		response: workflowBeginView,
	}),
	workflowPrepared: route({
		method: 'POST',
		path: '/api/workflow/prepared',
		auth: 'workflow',
		idempotent: true,
		request: mutableStruct({
			executionId: executionIdentifier,
			files: mutableArray(mutableStruct({ path: text, content: text })),
		}),
		response: Schema.Union([preparationResultSchema, mutableStruct({ unchanged: Schema.Literal(true) })]),
	}),
	workflowReport: route({
		method: 'POST',
		path: '/api/workflow/report',
		auth: 'workflow',
		idempotent: true,
		request: mutableStruct({
			executionId: executionIdentifier,
			publications: Schema.optional(mutableArray(reportedPublicationSchema)),
			artifacts: Schema.optional(mutableArray(reportedArtifactSchema)),
		}),
		response: executionView,
	}),
	workflowCredentials: route({
		method: 'POST',
		path: publishRunnerPaths.credentials,
		auth: 'workflow',
		idempotent: true,
		request: mutableStruct({ executionId: executionIdentifier, aliases: mutableArray(text) }),
		response: mutableRecord(Schema.String, Schema.String),
	}),
	workflowTriage: route({
		method: 'POST',
		path: '/api/workflow/triage',
		auth: 'workflow',
		idempotent: true,
		request: mutableStruct({}),
		response: mutableStruct({ key: Schema.NonEmptyString }),
	}),
	workflowRefsPlan: route({
		method: 'POST',
		path: '/api/workflow/refs-plan',
		auth: 'workflow',
		idempotent: true,
		request: mutableStruct({
			executionId: executionIdentifier,
			artifact: Schema.optional(mutableStruct({ id, digest: text })),
			files: Schema.optional(mutableArray(mutableStruct({
				path: text,
				before: Schema.String,
				after: Schema.String,
				encoding: Schema.optional(Schema.Literal('base64')),
				mode: Schema.optional(Schema.Literals(gitFileModes)),
			}))),
		}),
		response: refPlanSchema,
	}),
	workflowRefsComplete: route({
		method: 'POST',
		path: '/api/workflow/refs-complete',
		auth: 'workflow',
		idempotent: true,
		request: mutableStruct({
			executionId: executionIdentifier,
			versionTag: Schema.optional(mutableStruct({ name: text, oid: sha, commit: sha })),
		}),
		response: refPlanSchema,
	}),
	workflowPublishRelease: route({
		method: 'POST',
		path: '/api/workflow/publish-release',
		deprecatedPath: '/api/workflow/release',
		auth: 'workflow',
		idempotent: true,
		request: mutableStruct({ executionId: executionIdentifier }),
		response: executionView,
	}),
	workflowPublishNext: route({
		method: 'POST',
		path: publishRunnerPaths.next,
		auth: 'workflow',
		idempotent: true,
		request: publishNextRequest,
		response: nextStep,
	}),
	workflowPublishClaim: route({
		method: 'POST',
		path: publishRunnerPaths.claim,
		auth: 'workflow',
		idempotent: true,
		request: publishClaimRequest,
		response: claimStep,
	}),
	workflowPublishReport: route({
		method: 'POST',
		path: publishRunnerPaths.report,
		auth: 'workflow',
		idempotent: true,
		request: publishReportRequest,
		response: reportStep,
	}),
} as const;

export type Routes = typeof routes;
export type RouteId = keyof Routes;
export type AnyRoute = Route<Contract, Contract>;
export type RequestOf<R extends AnyRoute> = Decoded<R['request']>;
export type InputOf<R extends AnyRoute> = Encoded<R['request']>;
export type ResponseOf<R extends AnyRoute> = Decoded<R['response']>;
export type Known<T> = T extends readonly (infer U)[] ? Known<U>[]
	: T extends object ? { [P in keyof T as string extends P ? never : P]: Known<T[P]> }
	: T;
export type ResultOf<R extends AnyRoute> = Known<Encoded<R['response']>>;

export function isRouteId(key: string): key is RouteId {
	return Object.hasOwn(routes, key);
}
export const routeIds: readonly RouteId[] = Object.keys(routes).filter(isRouteId);
