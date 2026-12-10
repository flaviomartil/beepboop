import type { CLISchema, CommandSchema, CompletionContext, CompletionHandler } from '@kjanat/dreamcli';
import { flag, parse } from '@kjanat/dreamcli';
import { Effect } from 'effect';
import { Client } from '@/cli/client/api.ts';
import { defaultServer } from '@/cli/config.ts';
import { checkoutRepository } from '@/cli/git-checkout.ts';
import { routes } from '@/contract/routes.ts';
import { textSchema } from '@/domain/parsing/schema-result.ts';
import type { SetupPlan } from '@/domain/setup-plan.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';

interface CompletedCommandInput {
	readonly repository: string | undefined;
	readonly server: string | undefined;
}

const noCompletedCommandInput: CompletedCommandInput = { repository: undefined, server: undefined };

function completedCommandInput({ argv, commandPath }: CompletionContext, schema: CLISchema): CompletedCommandInput {
	let commands = schema.commands, offset = 0, selected: CommandSchema | undefined;
	for (const name of commandPath) {
		selected = commands.find(command => command.name === name);
		if (!selected) return noCompletedCommandInput;
		const command = selected;
		const index = argv.findIndex((token, index) =>
			index >= offset && (token === command.name || command.aliases.includes(token))
		);
		if (index < 0) return noCompletedCommandInput;
		offset = index + 1;
		commands = selected.commands;
	}
	if (!selected) return noCompletedCommandInput;
	const builtins = Object.fromEntries(
		Object.entries(schema.builtins)
			.filter(([, mode]) => mode === 'on')
			.map(([name]) => [
				name,
				(name === 'quiet' ? flag.boolean().alias('q') : name === 'help' ? flag.boolean().alias('h') : flag.boolean())
					.schema,
			]),
	);
	const parsed = parse({ ...selected, flags: { ...builtins, ...selected.flags } }, argv.slice(offset));
	return {
		repository: safeDecode(textSchema, parsed.args.repository).data,
		server: safeDecode(textSchema, parsed.flags.server).data,
	};
}

function candidates(pick: (plan: SetupPlan) => readonly string[]): CompletionHandler {
	return context =>
		Effect.runPromise(Effect.gen(function*() {
			const { app } = yield* Effect.promise(() => import('@/cli/main.ts'));
			const input = completedCommandInput(context, app.schema);
			const client = yield* Client.at(input.server ?? context.env.BEEPBOOP_SERVER ?? defaultServer);
			const repository = input.repository ?? (yield* checkoutRepository(process.cwd()));
			return pick(yield* client.call(routes.setupPreview, { repository }));
		}));
}

export const packageCandidates = candidates(plan =>
	plan.inventory.packages.map((pkg, index) =>
		plan.inventory.packages.filter(other => other.name === pkg.name).length === 1
			? pkg.name
			: plan.packageIds[index] ?? pkg.name
	)
);

export const binaryCandidates = candidates(plan =>
	[
		...plan.choices.streams.flatMap(stream => stream.release?.binaries?.builds ?? []),
		...(plan.binaryCandidates ?? []).map(candidate => candidate.build),
	].map(build => build.name)
);
