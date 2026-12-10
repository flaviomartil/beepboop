import { existsSync } from 'node:fs';
import { Clock, Effect, Schema } from 'effect';
import type { Environment, Invalid } from '@/actions/protocol.ts';
import { attempt, executionIdFrom, required } from '@/actions/protocol.ts';
import { call, serviceOrigin } from '@/actions/session.ts';
import { githubSecretNamePattern } from '@/domain/credential-names.ts';
import { textSchema } from '@/domain/parsing/schema-result.ts';
import { runMain } from '@/host/main.ts';
import { runWarning } from '@/host/workflow-commands.ts';
import { decodeSync, matchesPattern, mutableRecord } from '@/kernel/schema/structs.ts';
import type { RunnerFailure } from '@/publication/runner/publish.ts';
import { command, publicRepository, publishPackages, requireAll } from '@/publication/runner/publish.ts';

const credentialEnvironment = mutableRecord(Schema.String.check(matchesPattern(githubSecretNamePattern)), textSchema);

export function credentialEnvironmentInput(environment: Environment): string {
	if (!environment.DEPRECATED_CREDENTIALS) return environment.CREDENTIAL_ENV || '{}';
	Effect.runSync(runWarning('The credentials input of actions/publish is deprecated; use credential-env'));
	return environment.CREDENTIAL_ENV && environment.CREDENTIAL_ENV !== '{}'
		? environment.CREDENTIAL_ENV
		: environment.DEPRECATED_CREDENTIALS;
}

export const main: Effect.Effect<void, Invalid | RunnerFailure> = Effect.gen(function*() {
	const clock = yield* Clock.Clock;
	const environment = process.env;
	const origin = yield* serviceOrigin;
	const executionId = yield* Effect.fromResult(
		required({ EXECUTION_ID: executionIdFrom(environment) }, 'EXECUTION_ID'),
	);
	const mapping = yield* Effect.fromResult(
		attempt(() => decodeSync(credentialEnvironment, JSON.parse(credentialEnvironmentInput(environment)))),
	);
	const entries = yield* publishPackages({
		executionId,
		credentials: mapping,
		provenance: publicRepository(environment.REPOSITORY_PRIVATE),
		...(environment.NPM_TARBALLS ? { tarballs: environment.NPM_TARBALLS } : {}),
		call: (path, body) => call(origin, path, body),
		run: command,
		sleep: milliseconds => Effect.sleep(milliseconds),
		exists: path => existsSync(path),
		now: () => clock.currentTimeMillisUnsafe(),
		log: line => console.log(line),
	});
	yield* requireAll(entries);
});

if (import.meta.main) await runMain(main);
