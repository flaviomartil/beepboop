import { spawnSync } from 'node:child_process';
import {
	appendFileSync,
	closeSync,
	constants,
	existsSync,
	lstatSync,
	openSync,
	readFileSync,
	realpathSync,
	writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { Effect, Result } from 'effect';
import type { ActionFailure, Invalid } from '@/actions/protocol.ts';
import { attempt, refuse, required } from '@/actions/protocol.ts';
import { array, record, sha, string, strings, text } from '@/domain/parsing/schema-result.ts';
import { prepareOperation } from '@/domain/release-operation.ts';
import { checkoutAt } from '@/host/git.ts';
import { runMain } from '@/host/main.ts';
import { hasPathSegment } from '@/kernel/path/relative-path.ts';

interface PlannedEdit {
	path: string;
	before: string;
	after: string;
}

interface Preparation {
	id: string;
	sourceSha: string;
	edits: PlannedEdit[];
	lockfiles: string[];
}

const preparationModes = ['apply', 'submit'] as const;
type PreparationMode = (typeof preparationModes)[number];

export function preparationMode(value: string | undefined): Result.Result<PreparationMode, ActionFailure> {
	const mode = preparationModes.find(candidate => candidate === value);
	return mode ? Result.succeed(mode) : refuse('Preparation mode must be apply or submit');
}

function plannedEdit(value: unknown): Result.Result<PlannedEdit, Invalid> {
	return Result.gen(function*() {
		const edit = yield* record(value);
		return { path: yield* text(edit.path), before: yield* string(edit.before), after: yield* string(edit.after) };
	});
}

function preparation(source: string): Result.Result<Preparation, Invalid> {
	return Result.gen(function*() {
		const input = yield* record(yield* attempt((): unknown => JSON.parse(source)));
		const contextFile = input.contextFile;
		const context = typeof contextFile === 'string'
			? yield* record(yield* attempt((): unknown => JSON.parse(readFileSync(contextFile, 'utf8'))))
			: input;
		if (context.operation !== prepareOperation || !context.plan || !context.id) {
			return yield* refuse('Expected a preparation execution');
		}
		const plan = yield* record(context.plan);
		return {
			id: yield* text(context.id),
			sourceSha: yield* sha(context.sourceSha),
			edits: yield* Result.all((yield* array(plan.edits)).map(plannedEdit)),
			lockfiles: plan.lockfiles === undefined ? [] : yield* strings(plan.lockfiles),
		};
	});
}

function safe(root: string, path: string): Result.Result<string, ActionFailure> {
	if (isAbsolute(path) || hasPathSegment(path, ['..', '.git'])) {
		return refuse('Unsafe planned edit path');
	}
	return attempt(() => {
		const target = resolve(root, path), parent = realpathSync(dirname(target));
		const part = relative(root, parent);
		return {
			target,
			escapes: part === '..' || part.startsWith('../') || isAbsolute(part)
				|| existsSync(target) && lstatSync(target).isSymbolicLink(),
		};
	}).pipe(
		Result.flatMap(({ target, escapes }) =>
			escapes ? refuse('Planned edit escapes the checkout') : Result.succeed(target)
		),
	);
}

function overwrite(target: string, content: string): Result.Result<void, ActionFailure> {
	return attempt(() => {
		const descriptor = openSync(target, constants.O_WRONLY | constants.O_TRUNC | constants.O_NOFOLLOW);
		try {
			writeFileSync(descriptor, content);
		} finally {
			closeSync(descriptor);
		}
	});
}

function prepare(environment: NodeJS.ProcessEnv): Result.Result<void, Invalid> {
	return Result.gen(function*() {
		const { id, sourceSha, edits, lockfiles } = yield* preparation(yield* required(environment, 'EXECUTION_CONTEXT'));
		const mode = yield* preparationMode(environment.PREPARATION_MODE);
		const workspace = yield* required(environment, 'GITHUB_WORKSPACE');
		const root = yield* attempt(() => realpathSync(workspace));
		if (!checkoutAt(root, sourceSha)) return yield* refuse('Checkout must match the planned source commit');
		if (mode === 'apply') {
			for (const edit of edits) {
				const target = yield* safe(root, edit.path);
				if ((yield* attempt(() => readFileSync(target, 'utf8'))) !== edit.before) {
					return yield* refuse(`${edit.path} changed since planning`);
				}
			}
			for (const edit of edits) yield* overwrite(yield* safe(root, edit.path), edit.after);
			console.log(
				`Applied ${edits.length} planned edits. Run the repository generators and checks before submitting.`,
			);
		} else {
			const result = spawnSync('git', ['diff', '--name-only', '-z', 'HEAD'], { cwd: root, encoding: 'utf8' });
			if (result.status !== 0) return yield* refuse('Cannot inspect prepared changes');
			const paths = new Set([
				...edits.map(edit => edit.path),
				...lockfiles,
				...result.stdout.split('\0').filter(Boolean),
			]);
			const files: { path: string; content: string }[] = [];
			for (const path of paths) {
				const target = yield* safe(root, path);
				files.push({ path, content: yield* attempt(() => readFileSync(target, 'utf8')) });
			}
			const target = join(yield* required(environment, 'RUNNER_TEMP'), `prepared-files-${id}.json`);
			const variables = yield* required(environment, 'GITHUB_ENV');
			yield* attempt(() => writeFileSync(target, JSON.stringify({ executionId: id, files }), { mode: 0o600 }));
			yield* attempt(() => appendFileSync(variables, `PREPARED_FILE=${target}\n`));
		}
	});
}

if (import.meta.main) await runMain(Effect.fromResult(prepare(process.env)));
