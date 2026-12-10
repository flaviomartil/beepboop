import type { CLIError } from '@kjanat/dreamcli';
import { arg, group as dreamGroup, flag } from '@kjanat/dreamcli';
import { Deferred, Effect } from 'effect';
import type { Client } from '@/cli/client/api.ts';
import { base, connected, renamedCommandNotice } from '@/cli/command.ts';
import { checkoutRepository } from '@/cli/git-checkout.ts';
import { operationArg, operationFlag } from '@/cli/operation-flag.ts';
import { followInterval, followRelease } from '@/cli/render/follow.ts';
import { lookOf, step } from '@/cli/render/look.ts';
import { failure } from '@/cli/render/output.ts';
import { executionTable, executionView } from '@/cli/render/views.ts';
import { streamNameFlag } from '@/cli/stream-flag.ts';
import { routes } from '@/contract/routes.ts';
import type { ExecutionState, ExecutionView } from '@/contract/views.ts';
import { executionStates, recoveryActions, retiredStates } from '@/contract/views.ts';
import { checkChoices } from '@/domain/release-gates.ts';
import type { Operation } from '@/domain/release-operation.ts';
import { approvalShaPattern } from '@/domain/release-start.ts';
import { repositoryNamePattern } from '@/domain/repository-name.ts';
import type { StreamName } from '@/domain/stream-name.ts';

const executionsGroupName = 'executions';
const runsGroupName = 'runs';
type ExecutionsGroupName = typeof executionsGroupName | typeof runsGroupName;

function subcommand(group: ExecutionsGroupName, name: string, current: string, description: string) {
	return base(name, description).middleware(renamedCommandNotice(
		group === runsGroupName ? `${group} ${name}` : undefined,
		`${executionsGroupName} ${current}`,
	));
}

const publishedSha = flag.string({ pattern: approvalShaPattern });
const recoveryVerb = { reconcile: 'Reconciling', retry: 'Retrying', redispatch: 'Dispatching' } as const;
const checkVerb = {
	rerun: 'Rerunning the checks of',
	skip: 'Skipping the checks of',
	always: 'Switching off the checks of',
} as const;

interface ExecutionListFilters {
	repository?: string | undefined;
	all: boolean;
	stream?: StreamName | undefined;
	operation?: Operation | undefined;
	state: readonly ExecutionState[];
	version?: string | undefined;
	limit?: number | undefined;
}

function listedRepository(
	client: Client,
	filters: Pick<ExecutionListFilters, 'repository' | 'all'>,
	cwd = process.cwd(),
): Effect.Effect<string | undefined, CLIError> {
	return Effect.gen(function*() {
		if (filters.all) return undefined;
		if (filters.repository === undefined) {
			return yield* checkoutRepository(cwd).pipe(Effect.orElseSucceed(() => undefined));
		}
		if (repositoryNamePattern.test(filters.repository)) return filters.repository;
		return (yield* client.call(routes.repositoriesResolve, { repository: filters.repository })).name;
	});
}

export function executionSummary(execution: ExecutionView) {
	return {
		id: execution.id,
		repository: execution.repository,
		stream: execution.stream,
		operation: execution.operation,
		state: execution.state,
		version: execution.version,
		sourceSha: execution.sourceSha,
		updatedAt: execution.updatedAt,
		publications: execution.publications.map(({ id, outcome }) => ({ id, outcome })),
	};
}

function serverFilter(repository: string | undefined, filters: ExecutionListFilters) {
	return {
		...(repository === undefined ? {} : { repository }),
		...(filters.stream === undefined ? {} : { stream: filters.stream }),
		...(filters.operation === undefined ? {} : { operation: filters.operation }),
		...(filters.state.length ? { states: filters.state.join(',') } : {}),
		...(filters.version === undefined ? {} : { version: filters.version }),
		...(filters.limit === undefined ? {} : { limit: filters.limit }),
	};
}

function publishCommand(group: ExecutionsGroupName, name: string) {
	return subcommand(group, name, 'publish', 'Publish a release waiting for you, from the exact reviewed source commit')
		.arg('id', arg.string().prompt({ kind: 'input', message: 'Execution ID' }).required())
		.flag('source-sha', publishedSha.describe('Reviewed commit SHA, full or at least 7 characters'))
		.flag('sourceSha', publishedSha.deprecated('Use --source-sha'))
		.interactive(({ flags }) => ({
			'source-sha': flags['source-sha'] === undefined && flags.sourceSha === undefined && {
				kind: 'input',
				message: 'Reviewed source commit SHA (7+ characters)',
			},
		}))
		.details('While checks run, press q to detach, Ctrl+C to cancel, or f to force publication.')
		.flag(
			'force',
			flag.boolean().default(false).describe('Publish even when the signature or checks fail or are running'),
		)
		.flag('detach', flag.boolean().default(false).describe('Leave approval queued when checks are running'))
		.action(connected(Effect.fnUntraced(function*(client, { flags, args, out }) {
			const look = lookOf(out);
			const reviewedSha = flags['source-sha'] ?? flags.sourceSha;
			if (reviewedSha === undefined) {
				return yield* Effect.fail(failure('Pass --source-sha with the reviewed commit SHA', 'SOURCE_SHA_REQUIRED'));
			}
			let execution = yield* step(
				out,
				`Publishing ${look.id(args.id)} at ${look.sha(reviewedSha)}`,
				client.call(routes.executionsPublish, {
					id: args.id,
					sourceSha: reviewedSha,
					force: flags.force,
					queue: true,
				}),
				approved => approved.approvalRequest ? 'Publication queued' : 'Publication started',
			);
			if (!execution.approvalRequest) return yield* executionView(out, execution);

			const input = process.stdin;
			if (flags.detach || out.jsonMode || !input.isTTY || !process.stderr.isTTY) {
				if (!out.jsonMode) out.status('Beepboop will publish after the checks pass.');
				return yield* executionView(out, execution);
			}

			const ref = { id: execution.id, repositoryId: execution.repositoryId };
			const sourceSha = execution.approvalRequest.sourceSha;
			const pressed = yield* Deferred.make<'q' | '\x03' | 'f'>();
			const onInput = (chunk: Buffer) => {
				const key = chunk.toString();
				if (key === 'q' || key === '\x03' || key === 'f') Deferred.doneUnsafe(pressed, Effect.succeed(key));
			};
			yield* Effect.acquireRelease(
				Effect.sync(() => {
					const raw = input.isRaw;
					const paused = input.isPaused();
					input.setRawMode(true);
					input.on('data', onInput);
					input.resume();
					return { raw, paused };
				}),
				({ raw, paused }) => Effect.sync(() => {
					input.off('data', onInput);
					input.setRawMode(raw);
					if (paused || !input.listenerCount('data')) input.pause();
				}),
			);
			if (execution.reason) out.status(execution.reason);
			out.status('q detach · Ctrl+C cancel release · f force publish');
			const poll = Effect.gen(function*() {
				while (execution.approvalRequest) {
					yield* client.pause(followInterval);
					const latest = yield* client.call(routes.executionsGet, ref);
					if (latest.approvalRequest && latest.reason && latest.reason !== execution.reason) {
						out.status(latest.reason);
					}
					execution = latest;
				}
			});
			const key = yield* Effect.raceFirst(Deferred.await(pressed), poll);
			switch (key) {
				case 'q':
					out.status('Beepboop will publish after the checks pass.');
					break;
				case '\x03':
					execution = yield* step(
						out,
						'Cancelling the release',
						client.call(routes.executionsCancel, ref),
						() => 'Release cancelled',
					);
					out.setExitCode(130);
					break;
				case 'f':
					execution = yield* step(
						out,
						'Forcing publication',
						client.call(routes.executionsPublish, {
							...ref,
							sourceSha,
							force: true,
						}),
						() => 'Publication started',
					);
					break;
				default:
					if (execution.state === 'awaiting-approval' || retiredStates.includes(execution.state)) {
						out.setExitCode(1);
					}
			}
			yield* executionView(out, execution);
		}, Effect.scoped)));
}
function executionsGroup(group: ExecutionsGroupName, description: string) {
	return dreamGroup(group).description(description)
		.command(
			subcommand(group, 'list', 'list', 'List executions; in a Git checkout only that repository, unless --all')
				.example('beepboop executions list', "This checkout's repository, or every repository outside a checkout")
				.example(
					'beepboop executions list --all --state failed --state blocked',
					'Failed and blocked executions everywhere',
				)
				.example(
					'beepboop executions list --repository owner/name --stream main --limit 5',
					'The latest executions of one stream',
				)
				.flag(
					'repository',
					flag.string().env('BEEPBOOP_REPOSITORY').describe(
						'Repository: name, owner/name or GitHub URL; default the checkout',
					),
				)
				.flag(
					'all',
					flag.boolean().default(false).describe('List every repository, ignoring the checkout and --repository'),
				)
				.flag('stream', streamNameFlag.describe('Only this release stream'))
				.flag('operation', operationFlag.describe('Only this operation, such as prepare or release'))
				.flag('state', flag.array(flag.enum(executionStates)).describe('Only these states; repeat it'))
				.flag('release-version', flag.string().describe('Only this version'))
				.flag('releaseVersion', flag.string().deprecated('Use --release-version'))
				.flag('limit', flag.number().int().min(1).max(200).describe('Show at most this many executions, 1 to 200'))
				.flag('full', flag.boolean().default(false).describe('With --json, print whole records instead of the summary'))
				.action(connected((client, { flags, out }) =>
					Effect.gen(function*() {
						const filters = {
							repository: flags.repository,
							all: flags.all,
							stream: flags.stream,
							operation: flags.operation,
							state: flags.state ?? [],
							version: flags['release-version'] ?? flags.releaseVersion,
							limit: flags.limit,
						};
						const repository = yield* listedRepository(client, filters);
						const found = yield* step(
							out,
							'Listing executions',
							client.call(routes.executionsList, serverFilter(repository, filters)),
							rows => `${rows.length} ${rows.length === 1 ? 'execution' : 'executions'}`,
						);
						yield* executionTable(out, found, flags.full ? found : found.map(executionSummary));
					})
				)),
		)
		.command(publishCommand(group, 'publish'))
		.command(
			subcommand(group, 'checks', 'checks', 'Rerun the checks that stop a release, or release without them')
				.details(
					'`rerun` reruns the failed jobs of each failing check and waits for them. `skip` releases this release without the checks that stop it. `always` switches those checks off for every later release of the stream.',
				)
				.example('beepboop executions checks EXECUTION_ID --choice rerun', 'Rerun the failed checks and wait')
				.arg('id', arg.string().prompt({ kind: 'input', message: 'Execution ID' }).required())
				.flag(
					'choice',
					flag.enum(checkChoices).prompt({ kind: 'select', message: 'What next?' }).required().describe(
						'rerun, skip or always',
					),
				)
				.action(connected((client, { flags, args, out }) =>
					Effect.gen(function*() {
						const look = lookOf(out);
						yield* executionView(
							out,
							yield* step(
								out,
								`${checkVerb[flags.choice]} ${look.id(args.id)}`,
								client.call(routes.executionsChecks, { id: args.id, choice: flags.choice }),
								execution => `${look.id(execution.id)} is ${execution.state}`,
							),
						);
					})
				)),
		)
		.command(
			subcommand(group, 'cancel', 'cancel', 'Cancel an execution and its running workflow run')
				.arg('id', arg.string().prompt({ kind: 'input', message: 'Execution ID' }).required())
				.action(connected((client, { args, out }) =>
					Effect.gen(function*() {
						const look = lookOf(out);
						yield* executionView(
							out,
							yield* step(
								out,
								`Cancelling ${look.id(args.id)}`,
								client.call(routes.executionsCancel, { id: args.id }),
								cancelled => `Cancelled ${look.id(cancelled.id)}`,
							),
						);
					})
				)),
		)
		.command(
			subcommand(group, 'backfill', 'backfill', 'Run a configured operation for a published release')
				.arg('id', arg.string().required())
				.arg('operation', operationArg)
				.action(
					connected((client, { args, out }) =>
						client.call(routes.executionsBackfill, { id: args.id, operation: args.operation }).pipe(
							Effect.flatMap(execution => executionView(out, execution)),
						)
					),
				),
		)
		.command(
			subcommand(
				group,
				'recover',
				'recover',
				'Reconcile an execution, retry it, or run the current workflow for its release commit',
			)
				.details(
					[
						'`reconcile` rereads the execution from GitHub. `retry` re-runs the failed jobs of its workflow run, or dispatches a new workflow run.',
						'`redispatch` runs the workflow at the head of the stream workflow ref for a failed or cancelled release whose version tags already target its release commit. The workflow must check out the `sourceSha` from `actions/begin`. Use it when the fix for the failure is in the workflow and the version tag cannot move. The command follows the release.',
					].join('\n\n'),
				)
				.example('beepboop executions recover EXECUTION_ID --action retry', 'Re-run the failed jobs')
				.example(
					'beepboop executions recover EXECUTION_ID --action redispatch',
					'Release the tagged commit with the current workflow',
				)
				.arg('id', arg.string().prompt({ kind: 'input', message: 'Execution ID' }).required()).flag(
					'action',
					flag.enum(recoveryActions).prompt({ kind: 'select', message: 'Recovery action' })
						.default('reconcile'),
				)
				.action(connected((client, { flags, args, out }) =>
					Effect.gen(function*() {
						const look = lookOf(out);
						const recovered = yield* step(
							out,
							`${recoveryVerb[flags.action]} ${look.id(args.id)}`,
							client.call(routes.executionsRecover, { id: args.id, recovery: flags.action }),
							execution => `${look.id(execution.id)} is ${execution.state}`,
						);
						if (flags.action !== 'redispatch' || out.jsonMode || recovered.version === undefined) {
							return yield* executionView(out, recovered);
						}
						return yield* followRelease(client, out, {
							repository: recovered.repository,
							repositoryId: recovered.repositoryId,
							stream: recovered.stream,
							version: recovered.version,
							execution: recovered,
							bumped: false,
							releaseExecution: recovered.id,
						});
					})
				)),
		);
}

export const executions = executionsGroup(executionsGroupName, 'Follow, publish, cancel and recover executions');
export const runs = executionsGroup(
	runsGroupName,
	`Deprecated: use beepboop ${executionsGroupName}`,
).command(publishCommand(runsGroupName, 'approve')).hidden();
