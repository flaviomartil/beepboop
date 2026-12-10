import type { ReleaseGraph } from '@/discovery/domain/release-graph/graph.ts';
import { gateJobs, workflowJobs } from '@/discovery/domain/workflow-analysis/job-gate.ts';
import { isLockfile } from '@/domain/catalog.ts';
import type { Inventory, Package, Snapshot } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import { publishable } from '@/domain/package-publication.ts';
import { observedTagPrefix, tagRefPrefix } from '@/domain/ref-pattern.ts';
import { configuredOperation, releaseOperation } from '@/domain/release-operation.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import { tagPrefix as sourceTagPrefix } from '@/domain/version-tags.ts';
import { workflowPath } from '@/domain/workflow-path.ts';
import { parentDirectory } from '@/kernel/path/relative-path.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';
import { slug, unusedName } from '@/kernel/text/naming.ts';
import { shellQuote } from '@/kernel/text/shell-quote.ts';
import { ledgerCommand } from '@/setup/editing/commands.ts';
import { generatedJobNames } from '@/setup/workflows/generated-job-names.ts';

const cratesOperation = decodeSync(configuredOperation, 'crates');

type Stream = SetupChoices['streams'][number];

const lockCommands: [RegExp, string][] = [
	[/(?:^|\/)Cargo\.lock$/, 'cargo update --workspace'],
	[/(?:^|\/)package-lock\.json$/, 'npm install --package-lock-only'],
	[/(?:^|\/)bun\.lock$/, 'bun install'],
	[/(?:^|\/)pnpm-lock\.yaml$/, 'pnpm install --lockfile-only'],
	[/(?:^|\/)yarn\.lock$/, 'yarn install --mode update-lockfile'],
	[/(?:^|\/)uv\.lock$/, 'uv lock'],
];

function within(path: string, command: string): string {
	const parent = parentDirectory(path);
	return parent ? `(cd ${shellQuote(parent)} && ${command})` : command;
}
function unusedFile(base: string, taken: string[]): string {
	const file = unusedName(`${base}.yml`, index => `${base}-${index}.yml`, name => taken.includes(name));
	taken.push(file);
	return file;
}
export function addGeneratedWorkflowsToObservedTagStreams(
	streams: Stream[],
	snapshot: Snapshot,
	inventory: Inventory,
	graph: ReleaseGraph,
): Stream[] {
	const tagged = streams.filter(stream => stream.observe?.some(entry => entry.ref?.startsWith(tagRefPrefix)));
	const taken = inventory.workflows.map(workflow => workflow.file);
	const names = new Set(streams.map(entry => entry.name));
	const generatedByStream = new Map(
		tagged.flatMap(stream => {
			const generated = generatedWorkflowsForObservedTagStream(
				stream,
				tagged.length === 1,
				{ streams, snapshot, inventory, graph },
				taken,
				names,
			);
			return generated ? [[stream, generated] as const] : [];
		}),
	);
	return [
		...streams.map(entry => generatedByStream.get(entry)?.completed ?? entry),
		...[...generatedByStream.values()].flatMap(generated => generated.independent),
	];
}
function generatedWorkflowsForObservedTagStream(
	stream: Stream,
	absorbs: boolean,
	{ streams, snapshot, inventory, graph }: {
		streams: Stream[];
		snapshot: Snapshot;
		inventory: Inventory;
		graph: ReleaseGraph;
	},
	taken: string[],
	names: Set<string>,
): { completed: Stream; independent: Stream[] } | undefined {
	if (stream.prepare || stream.release) return;
	const refs = [
		...new Set(
			(stream.observe ?? []).flatMap(entry => observedTagPrefix(entry.ref) ?? []),
		),
	];
	const [tagPrefix] = refs;
	if (refs.length !== 1 || !tagPrefix) return;
	const targeted = new Set(graph.streams.flatMap(proposal => proposal.targets.flatMap(target => target.packages)));
	const byId = new Map(inventory.packages.map(pkg => [packageId(pkg), pkg]));
	const versions = new Set(
		stream.packages.flatMap(id => {
			const pkg = byId.get(id);
			return pkg?.version && sourceTagPrefix(pkg.versionSource) === undefined ? [pkg.version] : [];
		}),
	);
	const [version] = versions;
	if (versions.size > 1) return;
	const open = (pkg: Package) =>
		absorbs && publishable(pkg) && !targeted.has(packageId(pkg))
		&& !streams.some(entry => entry.packages.includes(packageId(pkg)));
	const order = inventory.publicationOrder;
	const rank = (pkg: Package) => {
		const index = order.indexOf(packageId(pkg));
		return index < 0 ? order.length : index;
	};
	const crates = inventory.packages.filter(pkg =>
		pkg.manager === 'cargo' && open(pkg) && version !== undefined && pkg.version === version
	).sort((left, right) => rank(left) - rank(right));
	const modules = inventory.packages.flatMap(pkg => {
		const prefix = sourceTagPrefix(pkg.versionSource);
		return pkg.manager === 'go' && open(pkg) && prefix !== undefined ? [{ pkg, prefix }] : [];
	});
	const released = ({ prefix }: { prefix: string }) => (snapshot.tags ?? []).some(tag => tag.startsWith(prefix));
	const added = [...crates, ...modules.filter(module => !released(module)).map(({ pkg }) => pkg)].map(packageId);
	const lockfiles = snapshot.paths.filter(isLockfile);
	const tests = Object.entries(snapshot.files).filter(([path]) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(path))
		.flatMap(([, source]) =>
			[...source.matchAll(/^\s*(?:-\s+)?run:\s*(cargo test\b[^\n#]*)$/gm)].map(match => match[1]?.trim())
		)
		.filter((command): command is string => !!command && !/\$\{\{/.test(command));
	const cargo = crates.length > 0 || stream.packages.some(id => byId.get(id)?.manager === 'cargo');
	const preparation = version === undefined ? [] : [
		...lockfiles.flatMap(path => {
			const command = lockCommands.find(([pattern]) => pattern.test(path))?.[1];
			return command ? [within(path, command)] : [];
		}),
		...(cargo
			? [
				tests[0] ?? (snapshot.paths.some(path => /(?:^|\/)Cargo\.lock$/.test(path))
					? 'cargo test --workspace --locked'
					: 'cargo test --workspace'),
			]
			: []),
	];
	const moduleIds = modules.filter(module => !released(module)).map(({ pkg }) => packageId(pkg));
	const crateIds = new Map(crates.map(pkg => [pkg.name, packageId(pkg)]));
	const proposal = graph.streams.find(entry => entry.id === stream.name);
	const orders = new Map(
		(proposal?.targets ?? []).flatMap(target => target.packages.map(id => [id, target.order] as const)),
	);
	const starter = (stream.observe ?? []).find(entry => entry.ref === `refs/tags/${tagPrefix}*`);
	const observed = [...new Set(starter?.publications ?? [])];
	const starterJobs = starter && workflowJobs(snapshot.files[workflowPath(starter.file)] ?? '');
	const gate = starter && starterJobs
		? gateJobs(
			starterJobs,
			(proposal?.targets ?? []).flatMap(target =>
				target.jobs.flatMap(job => job.startsWith(`${starter.file}#`) ? [job.slice(starter.file.length + 1)] : [])
			),
		)
		: [];
	const publicationNeeds: Record<string, string[]> = {};
	const depend = (id: string, dependencies: readonly string[]) => {
		const unique = [...new Set(dependencies)].filter(dependency => dependency !== id);
		if (unique.length) publicationNeeds[id] = unique;
	};
	for (const id of observed) {
		const order = orders.get(id) ?? 0;
		depend(id, [...moduleIds, ...observed.filter(other => (orders.get(other) ?? 0) < order)]);
	}
	for (const pkg of crates) {
		depend(packageId(pkg), [
			...(starter ? gate.length ? moduleIds : observed : []),
			...pkg.dependencies.flatMap(name => crateIds.get(name) ?? []),
		]);
	}
	if (!starter) { for (const id of moduleIds) depend(id, crates.map(packageId)); }
	const publish = {
		existingTriggers: 'keep-and-report' as const,
		commands: ledgerCommand,
		publicationSteps: {},
		credentials: { CARGO_REGISTRY_TOKEN: 'crates-io' },
	};
	const { versionSource, ...rest } = stream;
	const completed: Stream = {
		...rest,
		...(version === undefined && versionSource ? { versionSource } : {}),
		...(starter
			? {
				observe: (stream.observe ?? []).map(entry =>
					entry === starter ? { ...entry, needs: [releaseOperation] } : entry
				),
			}
			: {}),
		...(Object.keys(publicationNeeds).length ? { publicationNeeds } : {}),
		packages: [...stream.packages, ...added],
		mustPublish: [...stream.mustPublish, ...added.filter(id => !byId.get(id)?.optional)],
		...(preparation.length
			? {
				prepare: {
					file: unusedFile('prepare-release', taken),
					job: generatedJobNames.prepare,
					existingTriggers: 'keep-and-report',
					commands: preparation.join('\n'),
					publicationSteps: {},
				},
			}
			: {}),
		...(starter
			? {
				release: {
					file: unusedFile(`release-${stream.name}`, taken),
					job: generatedJobNames.release,
					existingTriggers: 'keep-and-report',
					commands: '',
					publicationSteps: {},
					tagPrefix,
				},
				...(crates.length
					? {
						operations: [{
							name: cratesOperation,
							file: unusedFile('publish-crates', taken),
							...publish,
							needs: [starter.name],
							...(gate.length ? { needsJobs: { [starter.name]: gate } } : {}),
							publications: crates.map(packageId),
						}],
					}
					: {}),
			}
			: { release: { file: unusedFile('release-crates', taken), ...publish, tagPrefix } }),
	};
	const independent = modules.filter(released).map(({ pkg, prefix }): Stream => {
		const base = slug(prefix.replace(/\/?v$/, '')) || 'go';
		const first = /^[a-z]/.test(base) ? base.slice(0, 64) : `go-${base}`.slice(0, 64);
		const name = decodeSync(
			streamNameSchema,
			unusedName(first, index => `${first.slice(0, 63 - String(index).length)}-${index}`, taken => names.has(taken)),
		);
		names.add(name);
		return {
			name,
			packages: [packageId(pkg)],
			versionScope: 'one-for-stream',
			mustPublish: [packageId(pkg)],
			versionSource: { kind: 'tags', prefix },
			prepare: {
				file: unusedFile(`prepare-${name}`, taken),
				existingTriggers: 'keep-and-report',
				commands: within(pkg.manifest, 'go mod tidy -diff'),
				publicationSteps: {},
			},
			release: {
				file: unusedFile(`release-${name}`, taken),
				existingTriggers: 'keep-and-report',
				commands: '',
				publicationSteps: {},
				tagPrefix: prefix,
			},
		};
	});
	return { completed, independent };
}
