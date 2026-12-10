import { operations } from '@/domain/configuration/schema.ts';
import type { Inventory, RepositoryRecord } from '@/domain/inventory.ts';
import { publishablePackages } from '@/domain/package-identity.ts';
import { prepareOperation } from '@/domain/release-operation.ts';
import type { StreamRelease } from '@/domain/repository-release-view.ts';
import type { VersionLanding } from '@/domain/setup-terms.ts';
import { defaultVersionLanding } from '@/domain/setup-terms.ts';
import type { StartRefusal } from '@/domain/start-refusal.ts';
import { newVersionStartRefusal, streamStartRefusal } from '@/domain/start-refusal.ts';
import { versionsInFiles } from '@/domain/version-tags.ts';
import type { ReleasePlan, Stream, WorkflowBinding } from '@/release/domain/execution/types.ts';

export interface ReleaseTrigger {
	file: string;
	ref?: string;
}
export type PreparationRoute =
	| { kind: 'workflow'; file: string }
	| { kind: 'manifests' }
	| { kind: 'files'; paths: string[] };
export type ReleaseCapability =
	| { kind: 'observes'; triggers: ReleaseTrigger[] }
	| { kind: 'unpublishable' }
	| { kind: 'releases'; workflow: string; automatic: boolean }
	| { kind: 'prepares'; through: PreparationRoute; lands: VersionLanding };
function dispatched(binding: WorkflowBinding | undefined): binding is WorkflowBinding {
	return binding !== undefined && binding.mode !== 'observe';
}

export function releaseCapability(stream: Stream, inventory: Inventory): ReleaseCapability {
	const bindings = [...operations(stream)];
	const publisher = stream.versionScope === 'per-package'
		? bindings.find(([name, binding]) => name !== prepareOperation && dispatched(binding))?.[1]
		: dispatched(stream.release.workflow)
		? stream.release.workflow
		: undefined;
	if (!publisher) {
		const triggers = bindings.flatMap(([, binding]) =>
			binding.mode === 'observe'
				? [{ file: binding.file, ...(binding.ref === undefined ? {} : { ref: binding.ref }) }]
				: []
		);
		return triggers.length ? { kind: 'observes', triggers } : { kind: 'unpublishable' };
	}
	const lands = stream.prepare.versionLands ?? defaultVersionLanding;
	const workflow = stream.prepare.workflow;
	if (workflow && stream.prepare.strategy === 'workflow') {
		return { kind: 'prepares', through: { kind: 'workflow', file: workflow.file }, lands };
	}
	if (versionsInFiles({ ...inventory, packages: publishablePackages(inventory.packages, stream.packages) })) {
		return { kind: 'prepares', through: { kind: 'manifests' }, lands };
	}
	if (stream.versionFiles?.length) {
		return { kind: 'prepares', through: { kind: 'files', paths: stream.versionFiles.map(rule => rule.path) }, lands };
	}
	if (workflow) return { kind: 'prepares', through: { kind: 'workflow', file: workflow.file }, lands };
	return {
		kind: 'releases',
		workflow: publisher.file,
		automatic: stream.release.publishWhen === 'version-commit-pushed' || streamStartRefusal(stream) === undefined,
	};
}

export function startRefusal(
	stream: Stream,
	plan: ReleasePlan,
	inventory: Inventory,
	selected: string[] | undefined,
): StartRefusal | undefined {
	return plan.edits.length || plan.requiresPreparation
		? newVersionStartRefusal(stream, inventory, selected)
		: streamStartRefusal(stream);
}

export function releasable(
	capability: ReleaseCapability,
): capability is Extract<ReleaseCapability, { kind: 'releases' | 'prepares' }> {
	return capability.kind === 'releases' || capability.kind === 'prepares';
}

function listed(items: readonly string[], last: string): string {
	const head = items.slice(0, -1);
	return head.length ? `${head.join(', ')} ${last} ${items.at(-1)}` : (items[0] ?? '');
}

export function capabilitySentence(name: string, capability: ReleaseCapability): string {
	switch (capability.kind) {
		case 'observes':
			return `${
				listed(
					capability.triggers.map(trigger => trigger.ref ? `${trigger.file} on ${trigger.ref}` : trigger.file),
					'or',
				)
			} starts a release of ${name}. Beepboop records the run and starts no release of this stream.`;
		case 'unpublishable':
			return `${name} has no release workflow. Add one in release setup.`;
		case 'releases':
			return `${name} has no version to write. The release goes straight to ${capability.workflow} and ${
				capability.automatic
					? 'publishes once the commit is verified and its checks pass'
					: 'waits for you to publish it'
			}.`;
		case 'prepares': {
			const { through } = capability;
			if (through.kind === 'workflow') return `${through.file} prepares the new version of ${name}.`;
			const target = through.kind === 'manifests' ? 'the package manifests' : listed(through.paths, 'and');
			return capability.lands === 'via-direct-commit'
				? `Beepboop commits the new version of ${name} to ${target}.`
				: `Beepboop opens a version PR that writes the new version of ${name} to ${target}.`;
		}
	}
}

export function streamReleases(repository: RepositoryRecord): Record<string, StreamRelease> {
	return Object.fromEntries(
		Object.entries(repository.configuration?.streams ?? {}).map(([name, stream]) => {
			const capability = releaseCapability(stream, repository.inventory);
			const summary = capabilitySentence(name, capability);
			const release: StreamRelease = capability.kind === 'prepares'
				? {
					kind: capability.kind,
					summary,
					lands: capability.lands,
					through: capability.through.kind,
				}
				: { kind: capability.kind, summary };
			return [name, release];
		}),
	);
}
