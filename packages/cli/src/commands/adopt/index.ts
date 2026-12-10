import type { Ask, CLIError, Out } from '@kjanat/dreamcli';
import { flag } from '@kjanat/dreamcli';
import { Effect } from 'effect';
import type { Client } from '@/cli/client/api.ts';
import type { repositoryArg } from '@/cli/command.ts';
import { base, checkoutArg, connected } from '@/cli/command.ts';
import { chooseSetup } from '@/cli/commands/adopt/choices.ts';
import { setupFlagRecord } from '@/cli/commands/adopt/flag-builders.ts';
import type { SetupFlagValues } from '@/cli/commands/adopt/flags.ts';
import { applySetupFlags, readSetupFlags } from '@/cli/commands/adopt/flags.ts';
import { checkoutRepository } from '@/cli/git-checkout.ts';
import { readJson } from '@/cli/json-file.ts';
import type { Look } from '@/cli/render/look.ts';
import { lookOf, registryOf, step, table } from '@/cli/render/look.ts';
import { emit, failure, prompted, unprompted } from '@/cli/render/output.ts';
import { routes } from '@/contract/routes.ts';
import { failsOn } from '@/domain/binary-platforms.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import {
	deprecatedSetupChoiceWarnings,
	setupChoicesInputCodec,
	setupChoicesReadableCodec,
} from '@/domain/setup-choices-and-requests.ts';
import type { SetupPlan, SetupPlanInput } from '@/domain/setup-plan.ts';
import { parseSetupPlanInput, setupPlan } from '@/domain/setup-plan.ts';
import { repositoryReference } from '@/github/repository-reference.ts';
import { encodeSync, safeDecode, schemaIssues } from '@/kernel/schema/structs.ts';
import { listed } from '@/kernel/text/listing.ts';
import { streamSummary } from '@/setup/summary.ts';

function readableChoices(choices: SetupChoices) {
	return encodeSync(setupChoicesReadableCodec, choices);
}
function readablePlan(plan: SetupPlan) {
	return encodeSync(setupPlan, plan);
}
function parsePlan(value: unknown): Effect.Effect<SetupPlanInput, CLIError> {
	return parseSetupPlanInput(value).pipe(Effect.mapError(error => failure(error.message, 'INVALID_PLAN')));
}
function setupRepository(
	client: Client,
	repository: string,
	flags: Readonly<Record<string, unknown>> & { choices?: string; plan?: string; apply: boolean; output?: string },
	ask: Ask,
	out: Out,
): Effect.Effect<void, CLIError> {
	return Effect.gen(function*() {
		const look = lookOf(out);
		const given = yield* readSetupFlags(flags);
		if (flags.plan) {
			if (!flags.apply || flags.choices || given) {
				return yield* Effect.fail(
					failure('Use --plan with --apply, without --choices or setup flags', 'INVALID_FLAGS'),
				);
			}
			const { plan: reviewed, deprecatedKeys } = yield* parsePlan(yield* readJson(flags.plan));
			for (const warning of deprecatedSetupChoiceWarnings(`--plan ${flags.plan}`, deprecatedKeys)) out.warn(warning);
			const requested = yield* repositoryReference(repository).pipe(
				Effect.mapError(error => failure(error.message, 'INVALID_REPOSITORY')),
			);
			if (
				requested.owner
					? reviewed.repository !== `${requested.owner}/${requested.name}`
					: !reviewed.repository.endsWith(`/${requested.name}`)
			) {
				return yield* Effect.fail(failure('The reviewed plan belongs to another repository', 'PLAN_MISMATCH'));
			}
			yield* emit(
				out,
				yield* step(
					out,
					`Opening the setup PR for ${look.pkg(reviewed.repository)}`,
					client.call(routes.setupApply, {
						repository,
						choices: readableChoices(reviewed.choices),
						planId: reviewed.planId,
						sourceSha: reviewed.sourceSha,
						setupHead: reviewed.setupHead,
					}),
					result => `Setup PR ${look.link(result.url)}`,
				),
			);
			return;
		}
		if (flags.apply) {
			return yield* Effect.fail(failure('--apply needs --plan pointing to a reviewed preview', 'PLAN_REQUIRED'));
		}
		yield* step(
			out,
			`Inspecting ${look.pkg(repository)}`,
			client.call(routes.repositoriesResolve, { repository }).pipe(
				Effect.catchIf(
					error => error.code === 'NOT_FOUND',
					() => client.call(routes.repositoriesDiscover, { repository }),
				),
			),
			found => `Inspected ${look.pkg(found.name)} at ${look.sha(found.sha)}`,
		);
		const initial = yield* step(
			out,
			'Building the setup plan',
			client.call(routes.setupPreview, { repository }),
			plan => `Setup plan for ${look.sha(plan.sourceSha)} is ready`,
		);
		const reviewing = !!flags.choices || !!flags.output || out.jsonMode;
		const describe = (plan: SetupPlan) => {
			out.log(look.heading(`Proposed setup for ${look.pkg(plan.repository)} at ${look.sha(plan.sourceSha)}:`));
			for (const stream of plan.choices.streams) {
				out.log(`Release stream ${stream.name}:\n${streamSummary(stream, plan).map(line => `- ${line}`).join('\n')}`);
				const rows = packageRows(plan, stream.packages, stream.mustPublish, look);
				if (rows.length) table(out, rows);
				const targets = targetRows(plan, stream, look);
				if (targets.length) table(out, targets);
			}
			if (plan.edits.length) out.log(`The setup PR writes ${listed(plan.edits.map(edit => edit.path))}.`);
			for (const message of plan.blockers) out.log(look.state('failed', message));
			for (const message of plan.notes) out.log(message);
		};
		const opened = (plan: SetupPlan) =>
			step(
				out,
				'Opening the setup PR',
				client.call(routes.setupApply, {
					repository,
					choices: readableChoices(plan.choices),
					planId: plan.planId,
					sourceSha: plan.sourceSha,
					setupHead: plan.setupHead,
				}),
				result => `Setup PR ${look.link(result.url)}`,
			);
		const open = (plan: SetupPlan) =>
			opened(plan).pipe(Effect.map(result => out.log(`Setup PR: ${look.link(result.url)}`)));
		if (given && !flags.choices) {
			const flagged = yield* applySetupFlags(initial.choices, given, initial);
			const plan = yield* step(
				out,
				'Building the setup plan from your flags',
				client.call(routes.setupPreview, { repository, choices: readableChoices(flagged) }),
				() => 'Setup plan is ready',
			);
			const output = flags.output;
			if (output) {
				yield* Effect.tryPromise({
					try: () => Bun.write(output, `${JSON.stringify(readablePlan(plan), null, 2)}\n`),
					catch: () => failure('Could not write setup preview', 'OUTPUT_FAILED'),
				});
			}
			if (out.jsonMode) return yield* emit(out, readablePlan(plan));
			describe(plan);
			if (plan.blockers.length) return out.setExitCode(1);
			if (output) return out.log(`Open the setup PR with: beepboop adopt ${repository} --plan ${output} --apply`);
			if (!plan.edits.length) return out.log('Release setup already matches.');
			return yield* open(plan);
		}
		if (!reviewing) {
			describe(initial);
			if (!initial.blockers.length && !initial.edits.length) return out.log('Release setup already matches.');
			if (!initial.blockers.length) {
				const accepted = yield* unprompted(
					prompted(() =>
						ask({
							kind: 'confirm',
							message: 'Open or refresh the setup PR with this proposal? Answer no to choose the setup yourself.',
							default: true,
						})
					),
					() => Effect.succeed(true),
				);
				if (accepted) return yield* open(initial);
			}
		}
		const choices: SetupChoices | undefined = flags.choices
			? given ? yield* chosenWithFlags(flags.choices, given, initial, out) : yield* readChoices(flags.choices, out)
			: out.jsonMode || flags.output
			? initial.choices
			: yield* unprompted(chooseSetup(initial, ask, out), () => Effect.undefined);
		if (choices === undefined) return out.setExitCode(1);
		const plan = yield* step(
			out,
			'Building the setup plan from your choices',
			client.call(routes.setupPreview, { repository, choices: readableChoices(choices) }),
			() => 'Setup plan is ready',
		);
		const output = flags.output;
		if (output) {
			yield* Effect.tryPromise({
				try: () => Bun.write(output, `${JSON.stringify(readablePlan(plan), null, 2)}\n`),
				catch: () => failure('Could not write setup preview', 'OUTPUT_FAILED'),
			});
		}
		if (out.jsonMode) return yield* emit(out, readablePlan(plan));
		if (output) {
			describe(plan);
			if (plan.blockers.length) return out.setExitCode(1);
			return out.log(`Open the setup PR with: beepboop adopt ${repository} --plan ${output} --apply`);
		}
		out.log(`Inspected commit: ${look.sha(plan.sourceSha)}`);
		for (const edit of plan.edits) {
			out.log(`\n${look.heading(edit.path)}\nCurrent:\n${edit.before}\nProposed:\n${edit.after}`);
		}
		for (const message of plan.blockers) out.log(look.state('failed', message));
		for (const message of plan.notes) out.log(message);
		if (plan.blockers.length) return out.setExitCode(1);
		if (!plan.edits.length) return out.log('Release setup already matches.');
		if (
			!flags.choices
			&& (yield* prompted(() =>
				ask({ kind: 'confirm', message: 'Open or refresh the setup PR with these exact changes?', default: false })
			))
		) {
			const result = yield* step(
				out,
				'Opening the setup PR',
				client.call(routes.setupApply, {
					repository,
					choices: readableChoices(choices),
					planId: plan.planId,
					sourceSha: plan.sourceSha,
					setupHead: plan.setupHead,
				}),
				applied => `Setup PR ${look.link(applied.url)}`,
			);
			out.log(look.link(result.url));
		}
	});
}

export const adoptCommand = (
	name: string,
	description: string,
	target: typeof repositoryArg | typeof checkoutArg,
) =>
	base(name, description).arg('repository', target)
		.flag(
			'choices',
			flag.path({ mustExist: true }).describe('Advanced: JSON setup choices to preview instead of the proposal'),
		)
		.flag('output', flag.path().describe('Advanced: save the preview as JSON instead of opening the PR'))
		.flag('plan', flag.path({ mustExist: true }).describe('Advanced: saved preview to apply with --apply'))
		.flag('apply', flag.boolean().default(false).describe('Advanced: apply the exact saved --plan'))
		.flags(setupFlagRecord())
		.action(connected((client, { flags, args, ask, out }) =>
			Effect.gen(function*() {
				const name = args.repository ?? (yield* checkoutRepository(process.cwd()));
				yield* setupRepository(client, name, flags, ask, out);
			})
		));
export const adopt = adoptCommand(
	'adopt',
	'Propose release setup for this checkout and open the setup PR',
	checkoutArg,
);

function readChoices(file: string, out: Out): Effect.Effect<SetupChoices, CLIError> {
	return Effect.gen(function*() {
		const raw = yield* readJson(file);
		const parsed = safeDecode(setupChoicesInputCodec, raw);
		if (parsed.success) {
			const { choices, deprecatedKeys } = parsed.data;
			for (const warning of deprecatedSetupChoiceWarnings(`--choices ${file}`, deprecatedKeys)) out.warn(warning);
			return choices;
		}
		const [issue] = schemaIssues(parsed.error);
		return yield* Effect.fail(
			failure(
				`--choices ${file}: ${issue ? `${issue.path.join('.')}: ${issue.message}` : parsed.error.message}`,
				'INVALID_CHOICES',
			),
		);
	});
}

function chosenWithFlags(file: string, given: SetupFlagValues, plan: SetupPlan, out: Out) {
	return readChoices(file, out).pipe(Effect.flatMap(choices => applySetupFlags(choices, given, plan)));
}

function packageRows(plan: SetupPlan, ids: readonly string[], required: readonly string[], look: Look) {
	return ids.flatMap(id => {
		const pkg = plan.inventory.packages[plan.packageIds.indexOf(id)];
		return pkg
			? [{
				package: look.pkg(pkg.name),
				registry: pkg.manager ? registryOf(pkg.manager) : 'unknown',
				manifest: pkg.manifest,
				release: required.includes(id) ? look.state('published', 'required') : look.state('skipped', 'optional'),
			}]
			: [];
	});
}
function targetRows(plan: SetupPlan, stream: SetupPlan['choices']['streams'][number], look: Look) {
	const release = stream.release?.binaries;
	return (release?.builds ?? []).flatMap(build =>
		release?.targets.map(target => ({
			binary: look.pkg(build.name),
			target,
			build: failsOn(plan.binaryCandidates, build, target)
				? look.state('failed', 'expected to fail')
				: look.state('published', 'builds'),
		})) ?? []
	);
}
