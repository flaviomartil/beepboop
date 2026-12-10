import { Effect } from 'effect';
import type { ReleaseGraph } from '@/discovery/domain/release-graph/graph.ts';
import type { WorkflowEvidence } from '@/discovery/domain/workflow-analysis/workflow-evidence.ts';
import { workflowEvidence } from '@/discovery/domain/workflow-analysis/workflow-evidence.ts';
import type { BinaryCandidate, BinaryRelease } from '@/domain/binary-platforms.ts';
import { defaultBinaryTargets, unconfigured } from '@/domain/binary-platforms.ts';
import type { Configuration, Stream, WorkflowBinding } from '@/domain/configuration/schema.ts';
import { observeMode } from '@/domain/configuration/schema.ts';
import type { Inventory, Package, Snapshot } from '@/domain/inventory.ts';
import { packageId, selectorKey } from '@/domain/package-identity.ts';
import { publishable } from '@/domain/package-publication.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import type { ReservedOperation } from '@/domain/release-operation.ts';
import { configuredOperation, prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { defaultStreamName, isStreamName } from '@/domain/stream-name.ts';
import { tagPrefix } from '@/domain/version-tags.ts';
import { workflowPath } from '@/domain/workflow-path.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';
import { adoptionChoices } from '@/setup/adoption.ts';
import { preparationWorkflowOf } from '@/setup/choices.ts';
import { addGeneratedWorkflowsToObservedTagStreams } from '@/setup/observed-tag-stream-workflows.ts';
import type { SetupWorkflow } from '@/setup/types.ts';
import { actionReleaseOffer } from '@/setup/workflows/action-release.ts';

export function requirablePackage(pkg: Package | undefined): boolean {
	return !!pkg && publishable(pkg) && !(tagPrefix(pkg.versionSource) !== undefined && pkg.version === undefined);
}
export function withRegistryStatus(inventory: Inventory, stored: Inventory | undefined): Inventory {
	const checked = new Map(stored?.packages.map(pkg => [packageId(pkg), pkg.publicationStatus]));
	return {
		...inventory,
		packages: inventory.packages.map(pkg => {
			const publicationStatus = checked.get(packageId(pkg));
			return publicationStatus === undefined ? pkg : { ...pkg, publicationStatus };
		}),
	};
}
export function evidence(snapshot: Snapshot, inventory: Inventory): Effect.Effect<WorkflowEvidence[], DomainError> {
	return Effect.forEach(
		inventory.workflows,
		w =>
			Effect.fromResult(workflowEvidence(w.file, snapshot.files[workflowPath(w.file)] ?? '')).pipe(
				Effect.map(evidence => ({ ...evidence, ...(w.tagPatterns?.length ? { tagPatterns: w.tagPatterns } : {}) })),
			),
	);
}
export function suggested(
	snapshot: Snapshot,
	workflows: WorkflowEvidence[],
	inventory: Inventory,
	graph: ReleaseGraph,
	resolved?: Configuration,
	saved?: SetupChoices,
	candidates: readonly BinaryCandidate[] = [],
): SetupChoices {
	const configured = resolved?.streams ?? {};
	const revision = resolved?.actionsRevision ?? saved?.actionsRevision;
	const names = new Set([
		...Object.keys(configured).filter(isStreamName),
		...workflows.flatMap(w => w.roles.map(role => role.stream)),
	]);
	if (!names.size) {
		const adopted = adoptionChoices(graph, inventory, snapshot.repository.name);
		if (adopted.length) {
			return { streams: addGeneratedWorkflowsToObservedTagStreams(adopted, snapshot, inventory, graph) };
		}
		names.add(defaultStreamName);
	}
	const key = (reference: string) => selectorKey(reference, inventory.packages);
	const streams: SetupChoices['streams'] = [];
	for (const name of names) {
		const current: Stream | undefined = configured[name];
		const packages = current?.packages?.map(key) ?? [];
		const covered = current?.packages ? packages : inventory.packages.filter(publishable).map(packageId);
		const observe = Object.entries(current?.workflows ?? {}).flatMap(([binding, workflow]) => {
			if (workflow.mode !== observeMode) return [];
			const needs = workflow.needs ?? [];
			return [{
				name: binding,
				file: workflow.file,
				...(workflow.ref === undefined ? {} : { ref: workflow.ref }),
				publications: workflow.publications?.map(key) ?? covered,
				...(needs.length ? { needs: [...needs] } : {}),
			}];
		});
		const versionSource: SetupChoices['streams'][number]['versionSource'] = current?.versionSource
			? { kind: 'tags', prefix: current.versionSource.prefix }
			: undefined;
		const selected = current?.packages || observe.length
			? covered
			: inventory.packages.filter(pkg =>
				publishable(pkg) && (
					names.size === 1 || pkg.manifest.split('/').slice(0, -1).includes(name)
				)
			).map(packageId);
		const previous = saved?.streams.find(stream => stream.name === name);
		const generator = (binding: WorkflowBinding, before: SetupWorkflow | undefined) => {
			if (binding.setup) return binding.setup;
			if (!before || before.file !== binding.file) return undefined;
			const { file: _file, ...input } = before;
			return input;
		};
		const choose = (operation: ReservedOperation): SetupWorkflow | undefined => {
			const binding = current?.[operation].workflow;
			const input = binding ? generator(binding, previous?.[operation]) : undefined;
			if (binding && input) {
				const role = workflows.find(w => w.file === binding.file)?.roles.find(entry =>
					entry.stream === name && entry.operation === operation
				);
				const job = input.job ?? role?.job;
				return { ...input, file: binding.file, ...(job === undefined ? {} : { job }) };
			}
			const matches = workflows.filter(w => w.roles.some(role => role.stream === name && role.operation === operation));
			const evidence = binding
				? workflows.find(w => w.file === binding.file)
				: matches.length === 1
				? matches[0]
				: undefined;
			if (!evidence) return undefined;
			return {
				file: evidence.file,
				job: evidence.roles.find(role => role.stream === name && role.operation === operation)?.job,
				existingTriggers: 'keep-and-report' as const,
				commands: '',
				publicationSteps: {},
			};
		};
		const operations = Object.entries(current?.workflows ?? {}).flatMap(([operation, binding]) => {
			const configuredName = safeDecode(configuredOperation, operation);
			if (!configuredName.success || binding.mode === observeMode) return [];
			const before = previous?.operations?.find(entry => entry.name === operation);
			const input = generator(binding, before);
			const needs = [...(binding.needs ?? [])];
			const backfill = binding.backfill === true;
			if (!input || (!backfill && !needs.length)) return [];
			const needsJobs = binding.needsJobs ?? {};
			return [{
				...input,
				name: configuredName.data,
				file: binding.file,
				needs,
				...(backfill ? { backfill: true as const } : {}),
				...(Object.keys(needsJobs).length
					? { needsJobs: Object.fromEntries(Object.entries(needsJobs).map(([needed, jobs]) => [needed, [...jobs]])) }
					: {}),
				publications: binding.publications?.map(key) ?? [],
			}];
		});
		const publicationNeeds = current?.publicationNeeds ?? {};
		const companionModules = current?.companionModules?.map(key) ?? [];
		const policy = current?.release.workflow?.refs;
		const aliasPolicy = current?.workflows.aliases?.refs;
		const actionRelease = actionReleaseOffer(snapshot) && policy?.immutable === true && policy.signed
				&& aliasPolicy?.aliases.includes('major') && aliasPolicy.aliases.includes('minor')
			? policy.distribution
				? { kind: 'distribution' as const, files: policy.distribution.files }
				: { kind: 'source' as const }
			: undefined;
		streams.push({
			name,
			...(actionRelease ? { actionRelease } : {}),
			...(observe.length ? { observe } : {}),
			...(versionSource ? { versionSource } : {}),
			...(companionModules.length ? { companionModules } : {}),
			...(current?.versionFiles?.length ? { versionFiles: current.versionFiles } : {}),
			...(Object.keys(publicationNeeds).length
				? {
					publicationNeeds: Object.fromEntries(
						Object.entries(publicationNeeds).map(([needed, values]) => [needed, [...values]]),
					),
				}
				: {}),
			...(operations.length ? { operations } : {}),
			packages: selected,
			versionScope: current?.versionScope ?? 'one-for-stream',
			mustPublish: current
				? current.mustPublish.map(key)
				: selected.filter(id => requirablePackage(inventory.packages.find(pkg => packageId(pkg) === id))),
			prepare: preparationWorkflowOf(choose(prepareOperation)),
			release: proposeBinaries(
				choose(releaseOperation),
				current?.release.workflow?.setup !== undefined
					|| observe.some(entry => entry.publications.includes(key(`pkg:github/${snapshot.repository.name}`))),
				candidates.filter(candidate => selected.includes(candidate.package)),
			),
		});
	}
	return { streams, ...(revision ? { actionsRevision: revision } : {}) };
}
function proposeBinaries(
	releaseWorkflow: SetupWorkflow | undefined,
	held: boolean,
	candidates: readonly BinaryCandidate[],
): SetupWorkflow | undefined {
	if (!releaseWorkflow || held || releaseWorkflow.binaries || !candidates.length) return releaseWorkflow;
	return { ...releaseWorkflow, binaries: binaryRelease(candidates) };
}
export function binaryRelease(candidates: readonly BinaryCandidate[]): BinaryRelease {
	const proposed = unconfigured(candidates, []);
	return {
		builds: proposed.map(candidate => candidate.build),
		targets: defaultBinaryTargets.filter(target => proposed.every(candidate => candidate.targets.includes(target))),
	};
}
