import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Clock, Effect, Option } from 'effect';
import type { Environment, Invalid } from '@/actions/protocol.ts';
import { attempt, exchange, fail, modeRoutes, parseMode, requestBody, required } from '@/actions/protocol.ts';
import { identityToken, postJson, readServiceOrigin } from '@/actions/session.ts';
import type { ResponseOf, Routes } from '@/contract/routes.ts';
import { configurationPath } from '@/domain/configuration/path.ts';
import { parseBotIdentity } from '@/github/bot-identity.ts';
import type { OutputFailure } from '@/host/github-output.ts';
import { writeOutputTo } from '@/host/github-output.ts';
import { runMain } from '@/host/main.ts';
import { mask, runWarning, warning } from '@/host/workflow-commands.ts';

function outputWriter(environment: Environment) {
	return (name: string, value: string) => writeOutputTo(environment.GITHUB_OUTPUT, name, value);
}

function writeBegin(begun: ResponseOf<Routes['workflowBegin']>, body: unknown, environment: Environment) {
	const writeOutput = outputWriter(environment);
	return Effect.gen(function*() {
		yield* writeOutput('publication-url', begun.publicationUrl ?? '');
		yield* writeOutput('publication-urls', JSON.stringify(begun.publicationUrls));
		yield* writeOutput('execution-id', begun.id);
		const annotations = begun.configurationWarningAnnotations
			?? begun.configurationWarnings.map(message => ({ file: configurationPath, message }));
		for (const { file, message } of annotations) yield* warning(message, file);
		const directory = yield* Effect.fromResult(required(environment, 'RUNNER_TEMP'));
		const contextFile = join(directory, `execution-context-${crypto.randomUUID()}.json`);
		yield* Effect.fromResult(attempt(() => writeFileSync(contextFile, JSON.stringify(body), { mode: 0o600 })));
		const {
			id,
			repositoryId,
			repository,
			stream,
			operation,
			state,
			version,
			sourceSha,
			updatedAt,
			draftRelease,
			upstreamRelease,
			force,
		} = begun;
		yield* writeOutput(
			'context',
			JSON.stringify({
				id,
				repositoryId,
				repository,
				stream,
				operation,
				state,
				version,
				sourceSha,
				updatedAt,
				draftRelease,
				upstreamRelease,
				force,
				contextFile,
			}),
		);
		const environmentFile = yield* Effect.fromResult(required(environment, 'GITHUB_ENV'));
		yield* Effect.fromResult(attempt(() => appendFileSync(environmentFile, `BEEPBOOP_EXECUTION_ID=${id}\n`)));
	});
}

function writeCredentials(values: ResponseOf<Routes['workflowCredentials']>, environment: Environment) {
	const writeOutput = outputWriter(environment);
	return Effect.gen(function*() {
		for (const [alias, value] of Object.entries(values)) {
			yield* mask(value);
			yield* writeOutput(alias, value);
		}
		yield* writeOutput('values', JSON.stringify(values));
	});
}

function writeTriage(triage: ResponseOf<Routes['workflowTriage']>, environment: Environment) {
	return mask(triage.key).pipe(Effect.andThen(outputWriter(environment)('typesafe-api-key', triage.key)));
}

function writeToken(issued: ResponseOf<Routes['workflowToken']>, environment: Environment) {
	const writeOutput = outputWriter(environment);
	return Effect.gen(function*() {
		const bot = parseBotIdentity(issued.bot);
		if (Option.isNone(bot)) return yield* fail('Invalid bot identity response');
		const { login, id, email } = bot.value;
		yield* writeOutput('bot-login', login);
		yield* writeOutput('bot-id', String(id));
		yield* writeOutput('bot-email', email);
		const gitIdentity = JSON.stringify({
			GIT_AUTHOR_NAME: login,
			GIT_AUTHOR_EMAIL: email,
			GIT_COMMITTER_NAME: login,
			GIT_COMMITTER_EMAIL: email,
		});
		yield* writeOutput('git-identity', gitIdentity);
		yield* writeOutput('gitId', gitIdentity);
		yield* runWarning('The gitId output of actions/token is deprecated; read git-identity');
		yield* mask(issued.token);
		yield* writeOutput('token', issued.token);
	});
}

function action(input: string | undefined, environment: Environment): Effect.Effect<void, Invalid | OutputFailure> {
	return Effect.gen(function*() {
		const mode = yield* Effect.fromResult(parseMode(input));
		const origin = yield* readServiceOrigin(environment);
		const token = yield* identityToken(origin, environment);
		const body = JSON.stringify(
			yield* Effect.fromResult(requestBody(mode, environment, yield* Clock.currentTimeMillis)),
		);
		const send = Effect.suspend(() => postJson(origin, modeRoutes[mode].path, token, body));
		switch (mode) {
			case 'begin': {
				const begun = yield* exchange(modeRoutes.begin, send);
				return yield* writeBegin(begun.response, begun.body, environment);
			}
			case 'credentials':
				return yield* writeCredentials((yield* exchange(modeRoutes.credentials, send)).response, environment);
			case 'triage':
				return yield* writeTriage((yield* exchange(modeRoutes.triage, send)).response, environment);
			case 'token':
				return yield* writeToken((yield* exchange(modeRoutes.token, send)).response, environment);
			default: {
				const answered = yield* exchange(modeRoutes[mode], send);
				return yield* outputWriter(environment)('result', JSON.stringify(answered.body));
			}
		}
	});
}

export function run(input: string | undefined, environment: Environment): Promise<void> {
	return Effect.runPromise(action(input, environment));
}

if (import.meta.main) await runMain(action(process.argv[2], process.env));
