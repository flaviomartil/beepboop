import { isLockfile } from '@/domain/catalog.ts';
import type { Inventory, Package, Snapshot } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import { publishable } from '@/domain/package-publication.ts';
import type { ReservedOperation } from '@/domain/release-operation.ts';
import { prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { actionReleaseWorkflowFile, setupChoicesSchema } from '@/domain/setup-choices-and-requests.ts';
import { workflowPath } from '@/domain/workflow-path.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';
import { crateScript } from '@/publication/crate-script.ts';
import { defaultTagPrefix, refreshedCommands, suggestedCommands } from '@/setup/editing/commands.ts';
import type { RepositoryConfigurationDocumentAsWritten } from '@/setup/repository-configuration-document.ts';
import type { SetupPreparationWorkflow, SetupWorkflow } from '@/setup/types.ts';
import { actionReleaseOffer } from '@/setup/workflows/action-release.ts';
import { generatedJobNames } from '@/setup/workflows/generated-job-names.ts';
import { workflowActions } from '@/setup/workflows/integrate.ts';

export function workflowPublishesGitHubRelease(
	snapshot: Snapshot,
	stream: SetupChoices['streams'][number],
	workflow: SetupWorkflow | undefined,
	previousPublications: readonly string[] | undefined,
): boolean {
	if (stream.actionRelease) return !!workflow;
	if (!workflow || workflow.binaries || stream.observe?.length || stream.versionSource) return false;
	const release = `github-release:${snapshot.repository.name}`;
	const source = snapshot.files[workflowPath(workflow.file)];
	return !!previousPublications?.includes(release)
		|| !!workflow.tagPrefix && source === undefined || workflowActions(source).has('publish-release');
}
export function preparationWorkflowOf(workflow: SetupWorkflow | undefined): SetupPreparationWorkflow | undefined {
	if (!workflow) return undefined;
	const { tagPrefix: _tagPrefix, binaries: _binaries, ...preparation } = workflow;
	return preparation;
}
export function fillSetupChoiceDefaultsFromRepository(
	snapshot: Snapshot,
	inventory: Inventory,
	choices: SetupChoices,
	written: RepositoryConfigurationDocumentAsWritten,
): SetupChoices {
	const context = {
		inventory,
		preparation: { lockfiles: snapshot.paths.filter(isLockfile), versionFileStreams: [], workflowStreams: [] },
	};
	const candidates = inventory.packages.filter(publishable).map(pkg => ({
		id: packageId(pkg),
		name: pkg.name,
		manifest: pkg.manifest,
		manager: pkg.manager,
		...(pkg.versionSource ? { versionSource: pkg.versionSource } : {}),
	}));
	const writtenStreams = written.streams ?? {};
	const streamCount = new Set([...Object.keys(writtenStreams), ...choices.streams.map(stream => stream.name)]).size;
	const completed = {
		...choices,
		streams: choices.streams.map(stream => {
			const chosen = candidates.filter(pkg => stream.packages.includes(pkg.id));
			const stored = writtenStreams[stream.name];
			const actionPrefix = stored?.release?.workflow?.refs?.prefix
				?? stream.versionSource?.prefix ?? defaultTagPrefix(stream.name, streamCount);
			const elsewhere = new Set([
				...(stream.operations?.filter(entry => !entry.backfill).flatMap(entry => entry.publications) ?? []),
				...(stream.observe?.flatMap(entry => entry.publications) ?? []),
			]);
			const complete = (
				operation: ReservedOperation,
				workflow: SetupWorkflow | undefined,
			): SetupWorkflow | undefined => {
				if (!workflow) return undefined;
				const scope = {
					name: stream.name,
					packages: operation === prepareOperation
						? chosen
						: chosen.filter(pkg => !elsewhere.has(pkg.id) && !workflow.publicationSteps[pkg.id]),
				};
				const build = actionReleaseOffer(snapshot)?.commands ?? '';
				const publication = suggestedCommands(operation, scope, context);
				const combined = operation === releaseOperation && stream.actionRelease?.kind === 'distribution'
						&& snapshot.files[workflowPath(workflow.file)] === undefined && workflow.commands === build
						&& build
					? [build, publication].filter(Boolean).join('\n')
					: workflow.commands;
				const commands = refreshedCommands(operation, combined, scope, candidates, context);
				const generated = commands !== ''
					&& (commands === suggestedCommands(operation, scope, context) || crateScript(commands));
				const source = snapshot.files[workflowPath(workflow.file)];
				const tagged = source === undefined || workflowActions(source).has('publish-refs');
				return {
					...workflow,
					commands,
					...(operation === releaseOperation && stream.actionRelease
						? { tagPrefix: workflow.tagPrefix ?? actionPrefix }
						: {}),
					...(operation === releaseOperation && generated && !workflow.credentials
							&& scope.packages.some(pkg => pkg.manager === 'cargo')
						? { credentials: { CARGO_REGISTRY_TOKEN: 'crates-io' } }
						: {}),
					...(operation === releaseOperation && tagged && !workflow.tagPrefix && !workflow.binaries
							&& !stream.observe?.length
							&& !stream.actionRelease
						? { tagPrefix: stream.versionSource?.prefix ?? defaultTagPrefix(stream.name, streamCount) }
						: {}),
				};
			};
			const operations = stream.operations?.map(entry => {
				const scope = { name: stream.name, packages: chosen.filter(pkg => entry.publications.includes(pkg.id)) };
				const commands = refreshedCommands(releaseOperation, entry.commands, scope, candidates, context);
				const generated = commands !== ''
					&& (commands === suggestedCommands(releaseOperation, scope, context) || crateScript(commands));
				return {
					...entry,
					commands,
					...(generated && !entry.credentials && scope.packages.some(pkg => pkg.manager === 'cargo')
						? { credentials: { CARGO_REGISTRY_TOKEN: 'crates-io' } }
						: {}),
				};
			});
			const publishWhen = stream.publishWhen ?? stored?.release?.publishWhen;
			const startFrom = stream.startFrom
				?? stored?.startFrom?.flatMap(entry => entry.via === 'action' ? [entry.via] : []);
			const versionLands = stream.versionLands ?? stored?.prepare?.versionLands;
			const merge = stream.versionPrMerge ?? stored?.prepare?.versionPrMerge;
			const prepare = preparationWorkflowOf(complete(prepareOperation, stream.prepare)),
				releaseWorkflow = complete(
					releaseOperation,
					stream.release ?? (stream.actionRelease
						? {
							file: actionReleaseWorkflowFile,
							job: generatedJobNames.release,
							existingTriggers: 'replace-with-dispatch',
							commands: stream.actionRelease.kind === 'distribution'
								? actionReleaseOffer(snapshot)?.commands ?? ''
								: '',
							publicationSteps: {},
							tagPrefix: actionPrefix,
						}
						: undefined),
				);
			return {
				...stream,
				...(stream.actionRelease && !stream.packages.length && !stream.versionFiles?.length && !stream.versionSource
					? { versionSource: { kind: 'tags' as const, prefix: releaseWorkflow?.tagPrefix ?? 'v' } }
					: {}),
				...(releaseWorkflow && publishWhen ? { publishWhen } : {}),
				...(startFrom ? { startFrom } : {}),
				...(versionLands ? { versionLands } : {}),
				...(merge ? { versionPrMerge: merge } : {}),
				...(prepare ? { prepare } : {}),
				...(releaseWorkflow ? { release: releaseWorkflow } : {}),
				...(operations ? { operations } : {}),
			};
		}),
	};
	const canonical = safeDecode(setupChoicesSchema, completed);
	return canonical.success ? canonical.data : completed;
}
export function withDependencies(inventory: Inventory, choices: SetupChoices): SetupChoices['streams'] {
	const unreleased = (pkg: Package) =>
		publishable(pkg)
		&& (pkg.publicationStatus === 'missing'
			|| (pkg.publicationStatus === 'published' && pkg.published !== pkg.version));
	const streamed = new Set(choices.streams.flatMap(stream => stream.packages));
	return choices.streams.map(stream => {
		const packages = [...stream.packages];
		for (let index = 0; index < packages.length; index++) {
			const pkg = inventory.packages.find(candidate => packageId(candidate) === packages[index]);
			for (const name of pkg?.dependencies ?? []) {
				const dependency = inventory.packages.find(other =>
					other.manager === pkg?.manager && other.name === name && unreleased(other)
				);
				const id = dependency && packageId(dependency);
				if (!id || streamed.has(id)) continue;
				streamed.add(id);
				packages.push(id);
			}
		}
		const added = packages.filter(id => !stream.packages.includes(id));
		return added.length
			? {
				...stream,
				packages,
				mustPublish: [...stream.mustPublish, ...added.filter(id => !stream.mustPublish.includes(id))],
			}
			: stream;
	});
}
