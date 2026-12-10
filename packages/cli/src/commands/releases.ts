import type { CLIError, InteractiveResult, Out } from '@kjanat/dreamcli';
import { arg, flag, group } from '@kjanat/dreamcli';
import { Effect } from 'effect';
import { Client } from '@/cli/client/api.ts';
import { base, connected, enrolled, renamedCommandNotice, repository, runCommand } from '@/cli/command.ts';
import { releaseVersion } from '@/cli/commands/release/index.ts';
import { readJson } from '@/cli/json-file.ts';
import { lookOf, step } from '@/cli/render/look.ts';
import { failure } from '@/cli/render/output.ts';
import { executionTable, executionView, planView } from '@/cli/render/views.ts';
import { streamNameFlag } from '@/cli/stream-flag.ts';
import { routes } from '@/contract/routes.ts';
import type { ExecutionView, PlanReview } from '@/contract/views.ts';
import { releaseSetRequest } from '@/contract/views.ts';
import { prepareOperation } from '@/domain/release-operation.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { shaPattern } from '@/kernel/schema/ids.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';

type ReviewOperation = 'plan' | typeof prepareOperation | 'plan-set' | 'prepare-set';
interface Review {
	plan: ReviewOperation;
	prepare: ReviewOperation;
	subject: string;
}
interface ReviewFlags {
	server: string;
	stream: StreamName;
	sourceSha?: string | undefined;
	planId?: string | undefined;
}
type ReleaseRequest<I> = I & { repositoryId: number; stream: StreamName };
interface ReleaseReview<I> {
	review: Review;
	operation: ReviewOperation;
	flags: ReviewFlags;
	repository: string;
	input: Effect.Effect<I, CLIError>;
	selection: string;
	plan(client: Client, request: ReleaseRequest<I>): Effect.Effect<PlanReview, CLIError>;
	prepare(
		client: Client,
		request: ReleaseRequest<I> & { sourceSha: string; planId: string },
	): Effect.Effect<ExecutionView, CLIError>;
}
function releaseSetPlanFile(path: string, raw: unknown) {
	const plan = safeDecode(releaseSetRequest, raw);
	return plan.success
		? Effect.succeed({ plan: plan.data })
		: Effect.fail(failure(`${path} is not a release plan: ${plan.error.message}`, 'INVALID_FILE'));
}
const singleReview: Review = { plan: 'plan', prepare: prepareOperation, subject: 'Prepare' };
const setReview: Review = { plan: 'plan-set', prepare: 'prepare-set', subject: 'prepare-set' };
const releaseStream = streamNameFlag.prompt({ kind: 'input', message: 'Release stream' }).required();
const releaseVersionFlag = flag.string();
const reviewedSourceSha = flag.string({ pattern: shaPattern });
const reviewedPlanId = flag.string();
const reviewFlags = (review: Review) => ({
	'source-sha': reviewedSourceSha.describe(`Required for ${review.prepare}: source SHA from ${review.plan}`),
	sourceSha: reviewedSourceSha.deprecated('Use --source-sha'),
	'plan-id': reviewedPlanId.describe(`Required for ${review.prepare}: plan identity from ${review.plan}`),
	planId: reviewedPlanId.deprecated('Use --plan-id'),
});
interface ReviewedFlags {
	readonly 'source-sha'?: string | undefined;
	readonly sourceSha?: string | undefined;
	readonly 'plan-id'?: string | undefined;
	readonly planId?: string | undefined;
}
function reviewed(flags: ReviewedFlags) {
	return { sourceSha: flags['source-sha'] ?? flags.sourceSha, planId: flags['plan-id'] ?? flags.planId };
}
function reviewPrompts(review: Review, operation: ReviewOperation, flags: ReviewedFlags): InteractiveResult {
	const { sourceSha, planId } = reviewed(flags);
	return operation === review.prepare
		? {
			'source-sha': sourceSha === undefined && { kind: 'input', message: 'Reviewed source SHA from plan' },
			'plan-id': planId === undefined && { kind: 'input', message: 'Plan ID from preview' },
		}
		: {};
}
function reviewRelease<I extends object>(
	{ review, operation, flags, repository, input, selection, plan, prepare }: ReleaseReview<I>,
	out: Out,
): Promise<void> {
	return runCommand(out)(Effect.gen(function*() {
		if (operation === review.prepare && (!flags.sourceSha || !flags.planId)) {
			return yield* Effect.fail(failure(
				`${review.subject} needs --source-sha and --plan-id`,
				'PLAN_REQUIRED',
				`Run beepboop releases ${review.plan} first`,
			));
		}
		const client = yield* Client.at(flags.server);
		const look = lookOf(out);
		const target = yield* step(
			out,
			`Reading ${look.pkg(repository)}`,
			enrolled(client, repository),
			found => `${look.pkg(found.name)} at ${look.sha(found.sha)}`,
		);
		const request = { repositoryId: target.id, stream: flags.stream, ...(yield* input) };
		if (operation === review.plan) {
			const planned = yield* step(
				out,
				`Planning ${target.name} / ${flags.stream} on the server`,
				plan(client, request),
				() => 'Plan is ready',
			);
			return yield* planView(
				out,
				planned,
				(sourceSha, planId) =>
					`beepboop releases ${review.prepare} ${target.name} --stream ${flags.stream} ${selection} --source-sha ${sourceSha} --plan-id ${planId}`,
			);
		}
		if (flags.sourceSha && flags.planId) {
			const prepared = yield* step(
				out,
				`Preparing ${target.name} / ${flags.stream}`,
				prepare(client, { ...request, sourceSha: flags.sourceSha, planId: flags.planId }),
				() => 'Preparation is queued',
			);
			yield* executionView(out, prepared);
		}
	}));
}
let releaseGroup = group('releases').description('Preview and prepare releases through repository policy');
for (const operation of ['plan', prepareOperation] as const) {
	const review = reviewFlags(singleReview);
	releaseGroup = releaseGroup.command(
		repository(
			operation,
			operation === 'plan'
				? 'Preview a release without changing the repository'
				: 'Prepare a release from a reviewed plan',
		)
			.flag('stream', releaseStream)
			.flag('release-version', releaseVersionFlag.describe('Version or bump (major, minor, patch)'))
			.flag('releaseVersion', releaseVersionFlag.deprecated('Use --release-version'))
			.flag('source-sha', review['source-sha'])
			.flag('sourceSha', review.sourceSha)
			.flag('plan-id', review['plan-id'])
			.flag('planId', review.planId)
			.interactive(({ flags }) => ({
				...reviewPrompts(singleReview, operation, flags),
				'release-version': flags['release-version'] === undefined && flags.releaseVersion === undefined && {
					kind: 'input',
					message: 'Version or bump (major, minor, patch)',
				},
			}))
			.action(({ flags, args, out }) => {
				const version = flags['release-version'] ?? flags.releaseVersion;
				return reviewRelease({
					review: singleReview,
					operation,
					flags: { ...flags, ...reviewed(flags) },
					repository: args.repository,
					input: version === undefined
						? Effect.fail(failure('Pass --release-version', 'VERSION_REQUIRED'))
						: releaseVersion(version).pipe(Effect.map(version => ({ version }))),
					selection: `--release-version ${version ?? ''}`,
					plan: (client, request) => client.call(routes.releasesPlan, request),
					prepare: (client, request) => client.call(routes.releasesPrepare, { ...request, start: false }),
				}, out);
			}),
	);
}
for (const operation of ['plan-set', 'prepare-set'] as const) {
	const review = reviewFlags(setReview);
	releaseGroup = releaseGroup.command(
		repository(
			operation,
			operation === 'plan-set'
				? 'Preview an independent monorepo release'
				: 'Prepare an independent monorepo release from a reviewed plan',
		)
			.flag('stream', releaseStream)
			.flag(
				'plan',
				flag.path({ type: 'file' }).prompt({ kind: 'input', message: 'Release plan JSON file' }).required().describe(
					'Release plan JSON file',
				),
			)
			.flag('source-sha', review['source-sha'])
			.flag('sourceSha', review.sourceSha)
			.flag('plan-id', review['plan-id'])
			.flag('planId', review.planId)
			.interactive(({ flags }) => reviewPrompts(setReview, operation, flags))
			.action(({ flags, args, out }) =>
				reviewRelease({
					review: setReview,
					operation,
					flags: { ...flags, ...reviewed(flags) },
					repository: args.repository,
					input: readJson(flags.plan).pipe(Effect.flatMap(raw => releaseSetPlanFile(flags.plan, raw))),
					selection: `--plan ${flags.plan}`,
					plan: (client, request) => client.call(routes.releasesPlanSet, request),
					prepare: (client, request) => client.call(routes.releasesPrepareSet, request),
				}, out)
			),
	);
}
const startSetCommandName = 'start-set';
function startSetCommand(name: string) {
	return base(name, 'Start publication for a completed monorepo release set')
		.middleware(renamedCommandNotice(
			name === startSetCommandName ? undefined : `releases ${name}`,
			`releases ${startSetCommandName}`,
		))
		.arg('preparationId', arg.string().prompt({ kind: 'input', message: 'Preparation ID' }).required())
		.flag('source-sha', reviewedSourceSha.describe('Reviewed source commit SHA'))
		.flag('sourceSha', reviewedSourceSha.deprecated('Use --source-sha'))
		.interactive(({ flags }) => ({
			'source-sha': flags['source-sha'] === undefined && flags.sourceSha === undefined && {
				kind: 'input',
				message: 'Reviewed source commit SHA',
			},
		}))
		.action(connected((client, { flags, args, out }) =>
			Effect.gen(function*() {
				const sourceSha = flags['source-sha'] ?? flags.sourceSha;
				if (sourceSha === undefined) {
					return yield* Effect.fail(failure('Pass --source-sha with the reviewed commit SHA', 'SOURCE_SHA_REQUIRED'));
				}
				const look = lookOf(out);
				yield* executionTable(
					out,
					yield* step(
						out,
						`Starting the release set ${look.id(args.preparationId)} at ${look.sha(sourceSha)}`,
						client.call(routes.releasesStartSet, {
							preparationId: args.preparationId,
							sourceSha,
						}),
						started => `Started ${started.length} ${started.length === 1 ? 'execution' : 'executions'}`,
					),
				);
			})
		));
}
export const releases = releaseGroup.command(startSetCommand(startSetCommandName)).command(
	startSetCommand('start').hidden(),
);
