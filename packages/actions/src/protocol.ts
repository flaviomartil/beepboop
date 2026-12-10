import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Data, Effect, Result, Schema } from 'effect';
import type { AnyRoute } from '@/contract/routes.ts';
import { routes } from '@/contract/routes.ts';
import { validDistributionArtifact, validDistributionPath } from '@/domain/distribution-validation.ts';
import { gitFileModeOf } from '@/domain/git-file-modes.ts';
import { array, decode, record, text } from '@/domain/parsing/schema-result.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { refStateSchema } from '@/domain/refs.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import type { TokenPurpose } from '@/domain/workflow-token-purposes.ts';
import { tokenPurposes } from '@/domain/workflow-token-purposes.ts';
import { runWarning } from '@/host/workflow-commands.ts';
import { attemptWith, awaitWith, errorMessage, failWith, rejectWith } from '@/kernel/errors/refusal.ts';
import { responseJson } from '@/kernel/http/body.ts';
import { parseRetryAfter } from '@/kernel/http/http-date.ts';
import { isJson } from '@/kernel/http/json-requests.ts';
import { retryTransient } from '@/kernel/http/retry.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { looseStruct, safeDecode } from '@/kernel/schema/structs.ts';

export const modes = [
	'start',
	'begin',
	'prepared',
	'report',
	'credentials',
	'triage',
	'refs-plan',
	'refs-complete',
	'publish-release',
	'token',
] as const;
export type Mode = (typeof modes)[number];

export const modeRoutes = {
	start: routes.workflowStart,
	begin: routes.workflowBegin,
	prepared: routes.workflowPrepared,
	report: routes.workflowReport,
	credentials: routes.workflowCredentials,
	triage: routes.workflowTriage,
	'refs-plan': routes.workflowRefsPlan,
	'refs-complete': routes.workflowRefsComplete,
	'publish-release': routes.workflowPublishRelease,
	token: routes.workflowToken,
} as const satisfies Record<Mode, AnyRoute>;

export class ActionFailure extends Data.TaggedError('ActionFailure')<{
	readonly message: string;
	readonly retryable?: boolean;
}> {}
export type Invalid = ActionFailure | DomainError;

function actionFailure(message: string): ActionFailure {
	return new ActionFailure({ message });
}

export const fail = failWith(actionFailure);
export const refuse = rejectWith(actionFailure);
export const attempt = attemptWith(actionFailure);
export const attemptAsync = awaitWith(actionFailure);

export function parseMode(value: string | undefined): Result.Result<Mode, ActionFailure> {
	const mode = modes.find(candidate => candidate === value);
	return mode ? Result.succeed(mode) : refuse('Unknown Beepboop action mode');
}

export type Environment = Readonly<Record<string, string | undefined>>;

export function executionIdFrom(environment: Environment): string | undefined {
	return environment.EXECUTION_ID || environment.BEEPBOOP_EXECUTION_ID || undefined;
}

export function required(environment: Environment, name: string): Result.Result<string, ActionFailure> {
	const value = environment[name];
	return value ? Result.succeed(value) : refuse(`${name} is required`);
}

function json(source: string): Result.Result<unknown, ActionFailure> {
	return attempt((): unknown => JSON.parse(source));
}

const permissionInput = /^permission-([a-z]+(?:-[a-z]+)*)$/;
export const defaultTokenPermissions: Readonly<Record<string, 'read' | 'write'>> = {
	contents: 'write',
	pull_requests: 'write',
};

function tokenPurpose(value: string): Result.Result<TokenPurpose, ActionFailure> {
	const purpose = tokenPurposes.find(candidate => candidate === value);
	return purpose ? Result.succeed(purpose) : refuse(`Unknown token purpose ${value}`);
}

function permissionInputs(environment: Environment): Result.Result<Record<string, unknown>, Invalid> {
	return Result.gen(function*() {
		const inputs = yield* record(yield* json(environment.INPUTS || '{}'));
		const separate = Object.entries(inputs).flatMap(([input, level]) => {
			const name = permissionInput.exec(input)?.[1];
			return name && level ? [[name.replaceAll('-', '_'), level] as const] : [];
		});
		if (separate.length && environment.PERMISSIONS) {
			return yield* refuse('Set either permissions or the permission-* inputs');
		}
		if (separate.length) return Object.fromEntries(separate);
		if (environment.PERMISSIONS) return yield* record(yield* json(environment.PERMISSIONS));
		const { TOKEN_REPOSITORY, GITHUB_REPOSITORY } = environment;
		return TOKEN_REPOSITORY && TOKEN_REPOSITORY.toLowerCase() !== GITHUB_REPOSITORY?.toLowerCase()
			? { contents: 'read' }
			: defaultTokenPermissions;
	});
}

function publication(value: unknown, now: number): Result.Result<unknown, Invalid> {
	return Result.gen(function*() {
		const entry = yield* record(value);
		if (entry.outcome !== 'rate-limited') return value;
		const field = yield* text(entry.retryAfter);
		const retryAfter = parseRetryAfter(field, now) ?? (/^\d+$/.test(field.trim()) ? Number.NaN : Date.parse(field));
		if (Number.isNaN(retryAfter)) return yield* refuse('A rate-limited publication needs a Retry-After value');
		return { ...entry, retryAfter: new Date(retryAfter).toISOString() };
	});
}

export const deprecatedBeginOperation = 'publish';

function beginOperation(environment: Environment): string {
	if (environment.OPERATION) return environment.OPERATION;
	Effect.runSync(runWarning(
		`Set the operation input of actions/begin; it falls back to ${deprecatedBeginOperation}, a default that a later version drops. The ${releaseOperation} operation runs the release stage.`,
	));
	return deprecatedBeginOperation;
}

export function requestBody(mode: Mode, environment: Environment, now: number): Result.Result<unknown, Invalid> {
	const executionId = executionIdFrom(environment);
	return Result.gen(function*() {
		switch (mode) {
			case 'start':
				return {
					stream: yield* required(environment, 'STREAM'),
					version: yield* required(environment, 'VERSION'),
				};
			case 'begin':
				return executionId
					? { executionId }
					: {
						stream: environment.STREAM,
						operation: beginOperation(environment),
						...(environment.VERSION ? { version: environment.VERSION } : {}),
					};
			case 'prepared': {
				const path = yield* required(environment, 'PREPARED_FILE');
				return yield* json(yield* attempt(() => readFileSync(path, 'utf8')));
			}
			case 'report': {
				const publications = yield* array(yield* json(environment.PUBLICATIONS || '[]'));
				return {
					executionId,
					publications: yield* Result.all(publications.map(entry => publication(entry, now))),
					artifacts: yield* array(yield* json(environment.ARTIFACTS || '[]')),
				};
			}
			case 'credentials':
				return {
					executionId,
					aliases: yield* Result.all((yield* array(yield* json(environment.ALIASES || '[]'))).map(text)),
				};
			case 'triage':
				return {};
			case 'refs-plan': {
				if (environment.DISTRIBUTION_ARTIFACT_ID || environment.DISTRIBUTION_ARTIFACT_DIGEST) {
					const id = Number(yield* required(environment, 'DISTRIBUTION_ARTIFACT_ID'));
					const digest = yield* required(environment, 'DISTRIBUTION_ARTIFACT_DIGEST');
					if (!validDistributionArtifact(id, digest)) {
						return yield* refuse('Invalid distribution artifact ID or SHA-256 digest');
					}
					return { executionId, artifact: { id, digest } };
				}
				const paths = yield* Result.all((yield* array(yield* json(environment.DISTRIBUTION_PATHS || '[]'))).map(text));
				if (paths.length === 0) return { executionId };
				const root = yield* required(environment, 'GITHUB_WORKSPACE');
				const files = yield* Result.all(paths.map(path => Result.gen(function*() {
					if (!validDistributionPath(path)) return yield* refuse('Invalid distribution path');
					const parts = path.split('/');
					for (let index = 1; index < parts.length; index++) {
						const directory = yield* attempt(() => lstatSync(join(root, ...parts.slice(0, index))));
						if (!directory.isDirectory()) return yield* refuse('Distribution directories must not be symlinks');
					}
					const status = yield* attempt(() => lstatSync(join(root, path)));
					if (!status.isFile()) return yield* refuse('Distribution paths must be regular files');
					const listed = spawnSync('git', ['ls-tree', '--name-only', 'HEAD', '--', path], {
						cwd: root,
						encoding: 'utf8',
					});
					if (listed.status !== 0) return yield* refuse('Could not read the reviewed source tree');
					let before = '';
					if (listed.stdout.trim()) {
						const original = spawnSync('git', ['show', `HEAD:${path}`], { cwd: root, maxBuffer: 64 * 1024 * 1024 });
						if (original.status !== 0) return yield* refuse('Could not read the reviewed distribution file');
						before = original.stdout.toString('base64');
					}
					return {
						path,
						before,
						encoding: 'base64',
						mode: gitFileModeOf(status.mode),
						after: yield* attempt(() => readFileSync(join(root, path)).toString('base64')),
					};
				})));
				return { executionId, files };
			}
			case 'refs-complete':
				return {
					executionId,
					...(environment.VERSION_TAG
						? { versionTag: yield* decode(refStateSchema, yield* json(environment.VERSION_TAG)) }
						: {}),
				};
			case 'publish-release':
				return { executionId };
			case 'token':
				return {
					permissions: yield* permissionInputs(environment),
					...(environment.TOKEN_REPOSITORY ? { repository: environment.TOKEN_REPOSITORY } : {}),
					...(environment.TOKEN_PURPOSE ? { purpose: yield* tokenPurpose(environment.TOKEN_PURPOSE) } : {}),
					includeBotIdentity: true,
					...(executionId ? { executionId } : {}),
				};
		}
	});
}

export interface Failure {
	message: string;
	retryable: boolean;
}

const failureEnvelope = looseStruct({
	error: Schema.optional(Schema.String),
	problem: Schema.optional(looseStruct({ code: Schema.optional(Schema.String) })),
});

export function failureOf(response: Response): Effect.Effect<Failure> {
	const prefix = `Beepboop request failed: HTTP ${response.status}`;
	if (!isJson(response)) return Effect.succeed({ message: prefix, retryable: false });
	return responseJson(response).pipe(
		Effect.orElseSucceed(() => undefined),
		Effect.map((body): Failure => {
			const envelope = safeDecode(failureEnvelope, body);
			if (!envelope.success) return { message: prefix, retryable: false };
			const { error } = envelope.data;
			const code = envelope.data.problem?.code;
			return {
				message: `${prefix}${code ? ` ${code}` : ''}${error ? `: ${error}` : ''}`,
				retryable: code === 'upstream',
			};
		}),
	);
}

export function retried<E>(
	send: Effect.Effect<Response, E>,
	idempotent: boolean,
	attempts: number,
): Effect.Effect<unknown, E | ActionFailure> {
	const once: Effect.Effect<unknown, E | ActionFailure> = Effect.gen(function*() {
		const response = yield* send;
		if (response.ok) {
			if (!isJson(response)) return yield* fail(`Beepboop answered HTTP ${response.status} without JSON`);
			return yield* responseJson(response).pipe(Effect.mapError(({ cause }) =>
				cause instanceof SyntaxError
					? actionFailure(`Beepboop answered HTTP ${response.status} with invalid JSON`)
					: new ActionFailure({ message: errorMessage(cause), retryable: true })
			));
		}
		const failure = yield* failureOf(response);
		return yield* new ActionFailure(failure);
	});
	return once.pipe(
		retryTransient({
			attempts,
			delay: 1000,
			while: (error: E | ActionFailure) => error instanceof ActionFailure && error.retryable === true && idempotent,
		}),
	);
}

export interface Exchanged<R extends AnyRoute> {
	readonly response: Decoded<R['response']>;
	readonly body: unknown;
}

export function exchange<R extends AnyRoute, E>(
	route: R,
	send: Effect.Effect<Response, E>,
	attempts = 3,
): Effect.Effect<Exchanged<R>, E | Invalid> {
	return retried(send, route.idempotent, attempts).pipe(
		Effect.flatMap(body =>
			Effect.fromResult(decode(route.response, body)).pipe(Effect.map(response => ({ response, body })))
		),
	);
}
