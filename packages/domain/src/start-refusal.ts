import type { Stream } from '@/domain/configuration/schema.ts';
import { observeMode } from '@/domain/configuration/schema.ts';
import type { Inventory } from '@/domain/inventory.ts';
import { publishablePackages } from '@/domain/package-identity.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import { versionsInFiles } from '@/domain/version-tags.ts';

export function releaseWorkflowTagPrefix(stream: Stream): string | undefined {
	const workflow = stream.release.workflow;
	return workflow !== undefined && workflow.mode !== observeMode && !workflow.ref?.includes('*')
			&& workflow.refs?.phase === 'version'
		? workflow.refs.prefix
		: undefined;
}

/** Managed version files can carry a release to its merge when the release publishes the corresponding tag. */
export function releaseTagPrefix(stream: Stream, inventory: Inventory): string | undefined {
	if (stream.versionSource) return stream.versionSource.prefix;
	if (
		stream.versionScope !== 'one-for-stream' || stream.prepare.strategy === 'workflow' || !stream.versionFiles?.length
	) {
		return undefined;
	}
	const packages = publishablePackages(inventory.packages, stream.packages);
	return versionsInFiles({ ...inventory, packages }) ? undefined : releaseWorkflowTagPrefix(stream);
}

export type StartRefusal =
	| { readonly kind: 'needs-one-shared-version' }
	| { readonly kind: 'release-workflow-misses-tag-prefix'; readonly prefix: string }
	| { readonly kind: 'preparation-runs-in-workflow'; readonly file: string }
	| { readonly kind: 'only-some-packages-selected' }
	| { readonly kind: 'version-outside-package-manifests' };

export function startRefusalMessage(stream: StreamName, refusal: StartRefusal): string {
	switch (refusal.kind) {
		case 'needs-one-shared-version':
			return `${stream} cannot start releases: it needs one shared version`;
		case 'release-workflow-misses-tag-prefix':
			return `${stream} needs a dispatchable release workflow that publishes a version tag with prefix "${refusal.prefix}"`;
		case 'preparation-runs-in-workflow':
			return `${stream} prepares its version in ${refusal.file}, and Beepboop cannot follow that preparation to its merge`;
		case 'only-some-packages-selected':
			return `${stream} shares one version across its packages, and a release of only some of them does not start publication`;
		case 'version-outside-package-manifests':
			return `${stream} keeps its version outside package manifests, and merging a version bump there does not start publication`;
	}
}

export function streamStartRefusal(stream: Stream): StartRefusal | undefined {
	if (stream.versionScope === 'per-package') return { kind: 'needs-one-shared-version' };
	if (stream.versionSource?.kind === 'tags' && releaseWorkflowTagPrefix(stream) !== stream.versionSource.prefix) {
		return { kind: 'release-workflow-misses-tag-prefix', prefix: stream.versionSource.prefix };
	}
	return undefined;
}

function preparationRefusal(
	stream: Stream,
	inventory: Inventory,
	selected: string[] | undefined,
): StartRefusal | undefined {
	const delegated = stream.prepare.strategy === 'workflow' ? stream.prepare.workflow : undefined;
	if (delegated) return { kind: 'preparation-runs-in-workflow', file: delegated.file };
	const chosen = publishablePackages(inventory.packages, selected);
	if (chosen.length < publishablePackages(inventory.packages, stream.packages).length) {
		return { kind: 'only-some-packages-selected' };
	}
	if (releaseTagPrefix(stream, inventory) !== undefined) return undefined;
	return versionsInFiles({ ...inventory, packages: chosen })
		? undefined
		: { kind: 'version-outside-package-manifests' };
}

export function newVersionStartRefusal(
	stream: Stream,
	inventory: Inventory,
	selected = stream.packages,
): StartRefusal | undefined {
	return streamStartRefusal(stream) ?? preparationRefusal(stream, inventory, selected);
}
