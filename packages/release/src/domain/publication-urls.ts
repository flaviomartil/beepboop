import { matchesPublication, selectorKey } from '@/domain/package-identity.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import { githubHref } from '@/publication/domain/links.ts';
import { publicationTargetHref } from '@/publication/domain/target-href.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import { executionTags } from '@/release/domain/github-release.ts';
import { resolvePublicationTarget } from '@/release/domain/reference-probe.ts';

type TargetExecution = Pick<
	Execution,
	| 'repository'
	| 'version'
	| 'operation'
	| 'stream'
	| 'configuration'
	| 'publications'
	| 'workflow'
	| 'package'
	| 'release'
	| 'draftRelease'
	| 'moduleTags'
	| 'discoveredPublicationIds'
>;

function selectedPublicationIds(execution: TargetExecution, refId: string): Set<string> {
	const declared = execution.workflow?.publications;
	const binding = execution.package;
	if (binding) return new Set([declared?.find(id => selectorKey(id) === binding.id) ?? binding.id]);
	if (declared) return new Set(declared);
	const reported = execution.publications.filter(publication => publication.id !== refId);
	if (execution.operation === releaseOperation) {
		const configured = execution.configuration.streams[execution.stream]?.packages;
		if (configured !== undefined) return new Set(configured);
		const ids = new Set(execution.discoveredPublicationIds);
		for (const publication of reported) {
			if (!execution.discoveredPublicationIds?.some(id => matchesPublication(id, publication))) ids.add(publication.id);
		}
		return ids;
	}
	return new Set(reported.map(publication => publication.id));
}

/** Link the execution’s selected publications, using recorded publication versions when available. */
export function plannedPublicationUrls(execution: TargetExecution): {
	publicationUrls: Record<string, string>;
	publicationUrl?: string;
} {
	const refId = `refs:${execution.operation}`;
	const selected = selectedPublicationIds(execution, refId);
	const targets = new Set(selected);
	targets.delete(refId);
	const policy = execution.workflow?.refs;
	if (policy?.phase === 'version') {
		for (const { id } of execution.moduleTags ?? []) targets.add(id);
	}

	const { refTag, releaseTag } = executionTags(
		execution.version,
		policy,
		execution.release?.tag ?? execution.draftRelease?.tag,
	);
	const urls = new Map<string, string>();
	if (refTag) urls.set(refId, githubHref(execution.repository, 'tree', refTag));
	for (const id of targets) {
		const target = resolvePublicationTarget(id, execution.publications, execution.version);
		const url = target && publicationTargetHref(target, execution.repository, releaseTag);
		if (url) urls.set(id, url);
	}
	const [primary = refId] = selected;
	const publicationUrl = selected.size <= 1 ? urls.get(primary) : undefined;
	return { publicationUrls: Object.fromEntries(urls), ...(publicationUrl ? { publicationUrl } : {}) };
}
