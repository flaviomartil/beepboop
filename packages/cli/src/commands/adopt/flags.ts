import type { CLIError } from '@kjanat/dreamcli';
import { Effect, Schema } from 'effect';
import { failure } from '@/cli/render/output.ts';
import type { BinaryBuild, BinaryTarget } from '@/domain/binary-platforms.ts';
import { binaryTargets } from '@/domain/binary-platforms.ts';
import { previousReleaseStageName } from '@/domain/configuration/legacy-names.ts';
import { packageLabel } from '@/domain/package-label.ts';
import type { ReservedOperation } from '@/domain/release-operation.ts';
import { prepareOperation, releaseOperation, reservedOperations } from '@/domain/release-operation.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { emptySetupStream, setupChoicesSchema, setupStream } from '@/domain/setup-choices-and-requests.ts';
import type { SetupPlan } from '@/domain/setup-plan.ts';
import {
	existingTriggersOfLegacyTriggers,
	publishWhenOfLegacyApproval,
	versionLandingOfLegacyBump,
	versionScopeOfLegacyVersioning,
} from '@/domain/setup-terms.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { parseStreamName } from '@/domain/stream-name.ts';
import { mutableArray, safeDecode, schemaIssues } from '@/kernel/schema/structs.ts';
import type { Selection } from '@/setup/editing/commands.ts';
import { suggestedCommands, ungenerated } from '@/setup/editing/commands.ts';
import type { ChoicesField, StreamField, WorkflowField } from '@/setup/editing/fields.ts';
import { choicesFields, preparationWorkflowFields, streamFields, workflowFields } from '@/setup/editing/fields.ts';
import { binaryTargetDefaults, generatedJob, inferredJob, offeredBinaries } from '@/setup/editing/rules.ts';

type Stream = SetupChoices['streams'][number];
type FlagKind = 'stream' | 'text' | 'list' | 'packages' | 'json' | 'workflow' | 'binaries';

export const choicesFlagKinds = { streams: 'stream', actionsRevision: 'text' } as const satisfies Record<
	ChoicesField,
	FlagKind
>;
export const streamFlagKinds = {
	name: 'stream',
	packages: 'packages',
	mustPublish: 'packages',
	versionScope: 'text',
	publishWhen: 'text',
	startFrom: 'list',
	versionLands: 'text',
	versionPrMerge: 'text',
	actionRelease: 'json',
	versionSource: 'json',
	versionFiles: 'json',
	companionModules: 'packages',
	observe: 'json',
	publicationNeeds: 'json',
	prepare: 'workflow',
	release: 'workflow',
	operations: 'json',
} as const satisfies Record<StreamField, FlagKind>;
export const workflowFlagKinds = {
	file: 'text',
	job: 'text',
	existingTriggers: 'text',
	commands: 'text',
	publicationSteps: 'json',
	credentials: 'json',
	tagPrefix: 'text',
	binaries: 'json',
} as const satisfies Record<WorkflowField, FlagKind>;

type SetupFlagPathName = ChoicesField | StreamField | `${StreamField}.${WorkflowField}`;
const fixedNames: Readonly<Partial<Record<SetupFlagPathName, readonly string[]>>> = {
	streams: ['stream'],
	name: ['stream'],
	packages: ['package'],
	companionModules: ['companion-module'],
	mustPublish: ['must-publish', 'required'],
	versionScope: ['version-scope', 'versioning'],
	startFrom: ['start-from', 'start'],
	versionLands: ['version-lands', 'bump'],
	publishWhen: ['publish-when', 'approval'],
	publicationNeeds: ['publication-needs', 'needs'],
	'prepare.existingTriggers': ['prepare-existing-triggers', 'prepare-triggers'],
	'release.existingTriggers': ['release-existing-triggers', 'release-triggers'],
	'release.binaries': ['binary', 'target'],
};
const deprecatedNames = new Set([
	'required',
	'versioning',
	'start',
	'bump',
	'approval',
	'needs',
	'prepare-triggers',
	'release-triggers',
]);
const previousReleaseFlagPrefix = `${previousReleaseStageName}-`;
const releaseFlagPrefix = `${releaseOperation}-`;
const currentValuesOfLegacyFlag = new Map<string, Readonly<Record<string, string>>>([
	['versioning', versionScopeOfLegacyVersioning],
	['bump', versionLandingOfLegacyBump],
	['approval', publishWhenOfLegacyApproval],
	['prepare-triggers', existingTriggersOfLegacyTriggers],
	['release-triggers', existingTriggersOfLegacyTriggers],
	['promote-triggers', existingTriggersOfLegacyTriggers],
]);
function currentValue(name: string, value: unknown): unknown {
	const values = currentValuesOfLegacyFlag.get(name);
	if (typeof value !== 'string' || !values || !Object.hasOwn(values, value)) return value;
	return values[value];
}
const roles = reservedOperations;

export interface SetupFlagPath {
	path: string;
	kind: FlagKind;
	names: readonly string[];
}

function named(path: SetupFlagPathName, kind: FlagKind): SetupFlagPath {
	const names = fixedNames[path] ?? [path.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`).replaceAll('.', '-')];
	const previousNames = names.flatMap(name =>
		name.startsWith(releaseFlagPrefix) ? [`${previousReleaseFlagPrefix}${name.slice(releaseFlagPrefix.length)}`] : []
	);
	return { path, kind, names: [...names, ...previousNames] };
}

export const setupFlagPaths: readonly SetupFlagPath[] = [
	...choicesFields.map(field => named(field, choicesFlagKinds[field])),
	...streamFields.flatMap(field => {
		const kind = streamFlagKinds[field];
		if (kind !== 'workflow') return [named(field, kind)];
		return (field === releaseOperation ? workflowFields : preparationWorkflowFields).map(entry =>
			named(
				`${field}.${entry}`,
				field === releaseOperation && entry === 'binaries' ? 'binaries' : workflowFlagKinds[entry],
			)
		);
	}),
];

export type SetupFlagValues = ReadonlyMap<string, unknown>;

const text = Schema.String;
const list = mutableArray(Schema.String);

export function readSetupFlags(
	given: Readonly<Record<string, unknown>>,
): Effect.Effect<SetupFlagValues | undefined, CLIError> {
	return Effect.gen(function*() {
		const values = new Map<string, unknown>();
		for (const { kind, names } of setupFlagPaths) {
			for (const name of names) {
				if (values.has(name)) continue;
				const raw = given[name];
				if (kind === 'stream' || kind === 'text') {
					const parsed = safeDecode(text, raw);
					if (parsed.success) values.set(name, parsed.data);
				} else if (kind === 'json') {
					const parsed = safeDecode(text, raw);
					if (!parsed.success) continue;
					values.set(
						name,
						yield* Effect.try({
							try: (): unknown => JSON.parse(parsed.data),
							catch: () => failure(`--${name} is not valid JSON`, 'INVALID_FLAG'),
						}),
					);
				} else {
					const parsed = safeDecode(list, raw);
					if (parsed.success && parsed.data.length) values.set(name, parsed.data);
				}
			}
		}
		return values.size ? values : undefined;
	});
}

function packageIds(plan: SetupPlan, flag: string, names: readonly string[]): Effect.Effect<string[], CLIError> {
	return Effect.forEach(names, name => {
		if (plan.packageIds.includes(name)) return Effect.succeed(name);
		const matches = plan.packageIds.filter((id, index) =>
			plan.inventory.packages[index]?.name === name || packageLabel(id) === name
		);
		const [only, ...more] = matches;
		if (only && !more.length) return Effect.succeed(only);
		return Effect.fail(
			matches.length
				? failure(`--${flag} ${name} names several packages: ${matches.join(', ')}`, 'AMBIGUOUS_PACKAGE')
				: failure(
					`--${flag} ${name} is not a discovered package`,
					'UNKNOWN_PACKAGE',
					`Discovered packages: ${plan.inventory.packages.map(pkg => pkg.name).join(', ') || 'none'}`,
				),
		);
	});
}

function flagOf(path: readonly PropertyKey[]): string {
	const [field, entry] = path.map(String);
	const nested = entry && (field === prepareOperation || field === releaseOperation)
		? `${field}.${entry}`
		: field ?? '';
	const found = setupFlagPaths.find(candidate => candidate.path === nested);
	return found
		? found.names.filter(name => !deprecatedNames.has(name) && !name.startsWith(previousReleaseFlagPrefix))
			.map(name => `--${name}`).join(' and ')
		: nested;
}

function binaries(
	plan: SetupPlan,
	stream: Stream,
	packages: readonly string[],
	builds: readonly string[] | undefined,
	targets: readonly BinaryTarget[] | undefined,
): Effect.Effect<{ builds: BinaryBuild[]; targets: BinaryTarget[] }, CLIError> {
	return Effect.gen(function*() {
		const existing = stream.release?.binaries;
		const candidates = (plan.binaryCandidates ?? []).filter(candidate => packages.includes(candidate.package));
		const chosen = builds
			? yield* Effect.forEach(builds, name => {
				const build = existing?.builds.find(entry => entry.name === name)
					?? candidates.find(candidate => candidate.build.name === name)?.build;
				return build ? Effect.succeed(build) : Effect.fail(
					failure(
						`--binary ${name} is not a binary of ${stream.name}`,
						'UNKNOWN_BINARY',
						`Binaries: ${
							[...new Set(
								[...existing?.builds ?? [], ...candidates.map(entry => entry.build)].map(entry => entry.name),
							)]
								.join(', ') || 'none'
						}`,
					),
				);
			})
			: existing?.builds;
		if (!chosen) {
			return yield* Effect.fail(failure('--target needs --binary', 'BINARY_REQUIRED'));
		}
		const offered = offeredBinaries(plan, packages, stream.release);
		return {
			builds: chosen,
			targets: targets
				? [...targets]
				: binaryTargetDefaults(
					chosen.map(build => offered.find(entry => entry.build.name === build.name) ?? { build }),
					stream.release,
				),
		};
	});
}

function generated(
	plan: SetupPlan,
	stream: StreamName,
	role: ReservedOperation,
	packages: readonly string[],
	given: Record<string, unknown>,
): Effect.Effect<Record<string, unknown>, CLIError> {
	return Effect.gen(function*() {
		const file = safeDecode(text, given.file);
		if (!file.success) return given;
		const evidence = plan.workflows.find(workflow => workflow.file === file.data);
		const job = safeDecode(text, given.job).data
			?? (evidence ? inferredJob(role, stream, file.data, evidence, undefined) : generatedJob(role));
		if (job === undefined) {
			return yield* Effect.fail(
				failure(
					`--${role}-job names the job in ${file.data}`,
					'JOB_REQUIRED',
					`Jobs: ${evidence?.jobs.join(', ') ?? 'none'}`,
				),
			);
		}
		const integrated = role === prepareOperation
			? evidence?.preparationJobs.includes(job)
			: evidence?.reportingJobs.includes(job);
		const selection: Selection = {
			name: stream,
			packages: plan.packageIds.flatMap((id, index) => {
				const pkg = plan.inventory.packages[index];
				return pkg && packages.includes(id) ? [{ ...pkg, id }] : [];
			}),
		};
		if (given.commands === undefined && !integrated && ungenerated(selection).length) {
			return yield* Effect.fail(
				failure(
					`Beepboop cannot generate ${role} commands for ${ungenerated(selection).map(pkg => pkg.name).join(', ')}`,
					'COMMANDS_REQUIRED',
					`Give them with --${role}-commands`,
				),
			);
		}
		return {
			...given,
			job,
			commands: given.commands ?? (integrated ? '' : suggestedCommands(role, selection, plan)),
		};
	});
}

export function applySetupFlags(
	choices: SetupChoices,
	values: SetupFlagValues,
	plan: SetupPlan,
): Effect.Effect<SetupChoices, CLIError> {
	return Effect.gen(function*() {
		const streams = structuredClone(choices.streams);
		const value = (name: string) => values.get(name);
		const strings = (name: string) => {
			const parsed = safeDecode(list, value(name));
			return parsed.success ? parsed.data : undefined;
		};
		const streamPaths = setupFlagPaths.filter(entry => !choicesFields.some(field => field === entry.path));
		const streamFlagged = streamPaths.some(entry =>
			entry.kind !== 'stream' && entry.names.some(name => values.has(name))
		);
		const given = safeDecode(text, value('stream'));
		const requested = given.success ? parseStreamName(given.data) : undefined;
		if (given.success && requested === undefined) {
			return yield* Effect.fail(
				failure(
					`${given.data} is not a release stream name`,
					'INVALID_STREAM',
					'Use lowercase letters, numbers and hyphens, starting with a letter.',
				),
			);
		}
		let target: Stream | undefined;
		if (requested) {
			target = streams.find(stream => stream.name === requested);
			if (!target) {
				target = emptySetupStream(requested);
				streams.push(target);
			}
		} else if (streamFlagged) {
			const [only, ...more] = streams;
			if (!only || more.length) {
				return yield* Effect.fail(
					failure(
						'Name the release stream these flags change with --stream',
						'STREAM_REQUIRED',
						`Release streams: ${streams.map(stream => stream.name).join(', ') || 'none'}`,
					),
				);
			}
			target = only;
		}
		if (target) {
			const current = target;
			const entered: Record<string, unknown> = { ...current };
			const roleEntries: Record<string, Record<string, unknown> | undefined> = {
				prepare: current.prepare ? { ...current.prepare } : undefined,
				release: current.release ? { ...current.release } : undefined,
			};
			for (const entry of streamPaths) {
				if (entry.kind === 'stream' || entry.kind === 'binaries') continue;
				const name = entry.names.find(candidate => values.has(candidate));
				if (name === undefined) continue;
				const [field, nested] = entry.path.split('.');
				const role = roles.find(candidate => candidate === field);
				const given = entry.kind === 'packages'
					? yield* packageIds(plan, name, strings(name) ?? [])
					: currentValue(name, value(name));
				if (role && nested) {
					roleEntries[role] = { ...roleEntries[role], [nested]: given };
					continue;
				}
				if (field) entered[field] = given;
			}
			const packages = safeDecode(list, entered.packages).data ?? current.packages;
			if (values.has('package') && !values.has('must-publish') && !values.has('required')) {
				entered.mustPublish = [...packages];
			}
			const builds = strings('binary');
			const targets = safeDecode(mutableArray(Schema.Literals(binaryTargets)), value('target')).data;
			if (builds || targets) {
				if (!roleEntries.release) {
					return yield* Effect.fail(
						failure('--binary and --target need a release workflow', 'RELEASE_REQUIRED', 'Add --release-file'),
					);
				}
				roleEntries.release.binaries = yield* binaries(plan, current, packages, builds, targets);
			}
			for (const role of roles) {
				const next = roleEntries[role];
				if (!next) continue;
				entered[role] = current[role] ? next : yield* generated(plan, current.name, role, packages, next);
			}
			const parsed = safeDecode(setupStream, entered);
			if (!parsed.success) {
				const [issue] = schemaIssues(parsed.error);
				return yield* Effect.fail(
					failure(
						issue ? `${flagOf(issue.path)}: ${issue.message}` : parsed.error.message,
						'INVALID_FLAG',
					),
				);
			}
			streams[streams.indexOf(current)] = parsed.data;
		}
		const revision = safeDecode(text, value('actions-revision'));
		const result = safeDecode(setupChoicesSchema, {
			...choices,
			streams,
			...(revision.success ? { actionsRevision: revision.data } : {}),
		});
		if (!result.success) {
			const [issue] = schemaIssues(result.error);
			return yield* Effect.fail(
				failure(
					issue && issue.path[0] === 'actionsRevision'
						? `--actions-revision: ${issue.message}`
						: issue
						? `${issue.path.join('.')}: ${issue.message}`
						: result.error.message,
					'INVALID_FLAG',
				),
			);
		}
		return result.data;
	});
}
