import type { BinaryBuild, BinaryTarget } from '@/domain/binary-platforms.ts';
import {
	binaryTargets,
	candidateOf,
	defaultBinaryTargets,
	supportedTargets,
	unconfigured,
} from '@/domain/binary-platforms.ts';
import { publishable } from '@/domain/package-publication.ts';
import type { ReservedOperation } from '@/domain/release-operation.ts';
import { prepareOperation, releaseOperation, reservedOperations } from '@/domain/release-operation.ts';
import { configurableStarts } from '@/domain/release-start.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { choosesVersionLanding, startable } from '@/domain/setup-choices-and-requests.ts';
import type { SetupPlan } from '@/domain/setup-plan.ts';
import {
	defaultExistingTriggers,
	existingTriggersChoices,
	existingTriggersOfLegacyTriggers,
	publishWhenOfLegacyApproval,
	publishWhens,
	versionLandingOfLegacyBump,
	versionLandings,
	versionPrMerges,
	versionScopeOfLegacyVersioning,
	versionScopes,
} from '@/domain/setup-terms.ts';
import type { SetupOption, SetupWorkflow } from '@/setup/types.ts';

const operations: readonly ReservedOperation[] = reservedOperations;
export function setupOptions(plan: SetupPlan): SetupOption[] {
	const candidates = plan.packageIds.filter((_, index) => {
		const pkg = plan.inventory.packages[index];
		return pkg !== undefined && publishable(pkg);
	});
	const assigned = new Set(plan.choices.streams.flatMap(stream => stream.packages));
	const unassigned = candidates.filter(id => !assigned.has(id));
	return plan.choices.streams.flatMap((stream, index): SetupOption[] => [
		...[...new Set([...stream.packages, ...(index === 0 ? unassigned : [])])].map((id): SetupOption => ({
			kind: 'package',
			stream: stream.name,
			package: id,
		})),
		...operations.flatMap(operation => {
			const current = stream[operation];
			const suggested = plan.workflows.flatMap(evidence => {
				const role = evidence.roles.find(role => role.stream === stream.name && role.operation === operation);
				return role && evidence.file !== current?.file ? [{ file: evidence.file, job: role.job }] : [];
			});
			return [...(current ? [{ file: current.file, job: current.job }] : []), ...suggested].map((
				binding,
			): SetupOption => ({
				kind: 'workflow',
				stream: stream.name,
				operation,
				file: binding.file,
				...(binding.job === undefined ? {} : { job: binding.job }),
			}));
		}),
		...versionScopes.map((value): SetupOption => ({ kind: 'versionScope', stream: stream.name, value })),
		...(stream.release
			? publishWhens.map((value): SetupOption => ({ kind: 'publishWhen', stream: stream.name, value }))
			: []),
		...(startable(stream)
			? configurableStarts.map((value): SetupOption => ({ kind: 'startFrom', stream: stream.name, value }))
			: []),
		...(choosesVersionLanding(stream)
			? versionLandings.map((value): SetupOption => ({ kind: 'versionLands', stream: stream.name, value }))
			: []),
		...(choosesVersionLanding(stream)
			? versionPrMerges.map((value): SetupOption => ({ kind: 'versionPrMerge', stream: stream.name, value }))
			: []),
		...operations.flatMap(operation =>
			stream[operation]
				? existingTriggersChoices.map((value): SetupOption => ({
					kind: 'existingTriggers',
					stream: stream.name,
					operation,
					value,
				}))
				: []
		),
		...binaryOptions(plan, stream),
	]);
}
function binaryOptions(plan: SetupPlan, stream: SetupChoices['streams'][number]): SetupOption[] {
	if (!stream.release) return [];
	const candidates = (plan.binaryCandidates ?? []).filter(candidate => stream.packages.includes(candidate.package));
	const builds = [
		...(stream.release.binaries?.builds ?? []).map(build => ({
			build,
			targets: candidateOf(candidates, build)?.targets ?? [...binaryTargets],
		})),
		...unconfigured(candidates, stream.release?.binaries?.builds ?? []),
	];
	if (!builds.length) return [];
	return [
		...builds.map(({ build, targets }): SetupOption => ({ kind: 'binary', stream: stream.name, build, targets })),
		...offeredTargets(builds.map(({ build }) => build)).map((target): SetupOption => ({
			kind: 'target',
			stream: stream.name,
			target,
		})),
	];
}
export function offeredTargets(builds: readonly BinaryBuild[]): BinaryTarget[] {
	const buildable = new Set(builds.flatMap(build => supportedTargets(build.toolchain)));
	return binaryTargets.filter(target => buildable.has(target));
}
export function optionId(option: SetupOption): string {
	const parts = option.kind === 'workflow'
		? [option.kind, option.stream, option.operation, option.file]
		: option.kind === 'binary'
		? [option.kind, option.stream, option.build.name]
		: option.kind === 'target'
		? [option.kind, option.stream, option.target]
		: option.kind === 'versionScope' || option.kind === 'publishWhen' || option.kind === 'startFrom'
				|| option.kind === 'versionLands' || option.kind === 'versionPrMerge'
		? [option.kind, option.stream, option.value]
		: option.kind === 'existingTriggers'
		? [option.kind, option.stream, option.operation, option.value]
		: [option.kind, option.stream, option.package];
	return optionIdOf(parts);
}
function optionIdOf(parts: readonly string[]): string {
	return parts.map(part => encodeURIComponent(part).replaceAll('-', '%2D')).join(':');
}
function legacyValueOf<K extends string, V extends string>(values: Readonly<Record<K, V>>) {
	return (value: string): V | undefined => {
		const legacy = Object.keys(values).find((key): key is K => key === value);
		return legacy === undefined ? undefined : values[legacy];
	};
}
const currentOptionOfLegacyKind = new Map<string, {
	kind: SetupOption['kind'];
	value: (legacy: string) => string | undefined;
}>([
	['versioning', { kind: 'versionScope', value: legacyValueOf(versionScopeOfLegacyVersioning) }],
	['approval', { kind: 'publishWhen', value: legacyValueOf(publishWhenOfLegacyApproval) }],
	['start', { kind: 'startFrom', value: start => configurableStarts.find(entry => entry === start) }],
	['bump', { kind: 'versionLands', value: legacyValueOf(versionLandingOfLegacyBump) }],
	['triggers', { kind: 'existingTriggers', value: legacyValueOf(existingTriggersOfLegacyTriggers) }],
]);
function currentOptionId(marker: string): string {
	const [kind = '', ...rest] = marker.split(':');
	const legacy = currentOptionOfLegacyKind.get(kind);
	const value = rest.at(-1);
	const current = legacy && value !== undefined ? legacy.value(value) : undefined;
	return legacy && current
		? [optionIdOf([legacy.kind]), ...rest.slice(0, -1), optionIdOf([current])].join(':')
		: marker;
}
export function selected(option: SetupOption, choices: SetupChoices): boolean {
	const stream = choices.streams.find(row => row.name === option.stream);
	if (option.kind === 'workflow') return stream?.[option.operation]?.file === option.file;
	if (option.kind === 'versionScope') return stream?.versionScope === option.value;
	if (option.kind === 'publishWhen') return stream?.publishWhen === option.value;
	if (option.kind === 'startFrom') return stream?.startFrom?.includes(option.value) ?? false;
	if (option.kind === 'versionLands') return stream?.versionLands === option.value;
	if (option.kind === 'versionPrMerge') return (stream?.versionPrMerge ?? 'manual') === option.value;
	if (option.kind === 'existingTriggers') return stream?.[option.operation]?.existingTriggers === option.value;
	if (option.kind === 'binary') {
		return stream?.release?.binaries?.builds.some(build => build.name === option.build.name) ?? false;
	}
	if (option.kind === 'target') return stream?.release?.binaries?.targets.includes(option.target) ?? false;
	return stream?.packages.includes(option.package) ?? false;
}
export function bodyChoices(body: string, options: SetupOption[], base: SetupChoices): SetupChoices {
	const known = new Set(options.map(optionId));
	const ticked = new Map<string, boolean>();
	for (const [, mark, marker] of body.matchAll(/^[ \t]*[-*+] \[([ xX])\] <!-- beepboop:choice:([^\s>]+) -->/gm)) {
		const id = marker && currentOptionId(marker);
		if (id && known.has(id) && !ticked.has(id)) ticked.set(id, mark !== ' ');
	}
	const state = (option: SetupOption) => ticked.get(optionId(option)) ?? selected(option, base);
	return {
		streams: base.streams.map(stream => {
			const own = options.filter(option => option.stream === stream.name);
			const offered = own.flatMap(option => option.kind === 'package' ? [option.package] : []);
			const packages = [...new Set([...stream.packages, ...offered])].filter(id =>
				state({ kind: 'package', stream: stream.name, package: id })
			);
			const binding = (operation: ReservedOperation): SetupWorkflow | undefined => {
				const current = stream[operation];
				const candidates = own.flatMap(option =>
					option.kind === 'workflow' && option.operation === operation ? [option] : []
				);
				if (current && !candidates.some(option => option.file === current.file)) return current;
				const chosen = candidates.filter(state);
				const next = chosen.find(option => option.file !== current?.file) ?? chosen[0];
				if (!next) return undefined;
				if (next.file === current?.file) return current;
				return {
					file: next.file,
					...(next.job === undefined ? {} : { job: next.job }),
					existingTriggers: defaultExistingTriggers,
					commands: '',
					publicationSteps: {},
				};
			};
			const withExistingTriggers = (
				operation: ReservedOperation,
				chosen: SetupWorkflow | undefined,
			): SetupWorkflow | undefined => {
				if (!chosen) return undefined;
				const ticked = own.flatMap(option =>
					option.kind === 'existingTriggers' && option.operation === operation && state(option) ? [option.value] : []
				);
				const value = ticked.find(value => value !== chosen.existingTriggers) ?? ticked[0] ?? chosen.existingTriggers;
				return value === chosen.existingTriggers ? chosen : { ...chosen, existingTriggers: value };
			};
			const built = (chosen: SetupWorkflow | undefined): SetupWorkflow | undefined => {
				const offered = own.flatMap(option => option.kind === 'binary' ? [option] : []);
				if (!chosen || !offered.length) return chosen;
				const kept = offered.filter(state);
				const builds = kept.map(option =>
					chosen.binaries?.builds.find(build => build.name === option.build.name) ?? option.build
				);
				const ticked = own.flatMap(option => option.kind === 'target' && state(option) ? [option.target] : []);
				const targets = ticked.length || chosen.binaries
					? ticked
					: defaultBinaryTargets.filter(target => kept.every(option => option.targets.includes(target)));
				const { binaries: _binaries, ...rest } = chosen;
				return builds.length && targets.length ? { ...rest, binaries: { builds, targets } } : rest;
			};
			const prepare = withExistingTriggers(prepareOperation, binding(prepareOperation)),
				releaseWorkflow = built(withExistingTriggers(releaseOperation, binding(releaseOperation)));
			const scopes = own.flatMap(option => option.kind === 'versionScope' && state(option) ? [option.value] : []);
			const whens = own.flatMap(option => option.kind === 'publishWhen' && state(option) ? [option.value] : []);
			const publishWhen = whens.find(value => value !== stream.publishWhen) ?? whens[0];
			const starting = own.flatMap(option => option.kind === 'startFrom' ? [option] : []);
			const starts = starting.filter(state).map(option => option.value);
			const startFrom = starting.length
				? starts.length || stream.startFrom ? starts : undefined
				: stream.startFrom;
			const landings = own.flatMap(option => option.kind === 'versionLands' && state(option) ? [option.value] : []);
			const versionLands = landings.find(value => value !== stream.versionLands) ?? landings[0];
			const merges = own.flatMap(option => option.kind === 'versionPrMerge' && state(option) ? [option.value] : []);
			const merge = merges.find(value => value !== (stream.versionPrMerge ?? 'manual')) ?? merges[0]
				?? stream.versionPrMerge;
			const {
				prepare: _prepare,
				release: _release,
				observe: _observe,
				publishWhen: _publishWhen,
				startFrom: _startFrom,
				versionLands: _versionLands,
				versionPrMerge: _merge,
				...kept
			} = stream;
			return {
				...kept,
				...(publishWhen ? { publishWhen } : {}),
				...(startFrom ? { startFrom } : {}),
				...(versionLands ? { versionLands } : {}),
				...(merge && (merge !== 'manual' || stream.versionPrMerge) ? { versionPrMerge: merge } : {}),
				name: stream.name,
				packages,
				versionScope: scopes.find(value => value !== stream.versionScope) ?? scopes[0] ?? stream.versionScope,
				mustPublish: stream.observe
					? [
						...stream.mustPublish.filter(id => packages.includes(id)),
						...packages.filter(id => !stream.packages.includes(id) && !stream.mustPublish.includes(id)),
					]
					: packages,
				...(stream.versionSource ? { versionSource: stream.versionSource } : {}),
				...(stream.observe
					? {
						observe: stream.observe.map(entry => ({
							...entry,
							publications: entry.publications.filter(id =>
								packages.includes(id)
								|| !own.some(option => option.kind === 'package' && option.package === id)
							),
						})),
					}
					: {}),
				...(prepare ? { prepare } : {}),
				...(releaseWorkflow ? { release: releaseWorkflow } : {}),
			};
		}),
		...(base.actionsRevision ? { actionsRevision: base.actionsRevision } : {}),
	};
}
