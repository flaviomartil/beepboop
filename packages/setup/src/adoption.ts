import { staticGuard } from '@/discovery/domain/release-graph/bindings.ts';
import type { ReleaseGraph, StreamProposal, StreamWorkflow, Target } from '@/discovery/domain/release-graph/graph.ts';
import { code } from '@/discovery/domain/release-graph/graph.ts';
import type { ObservedDestination } from '@/discovery/domain/release-graph/workflows.ts';
import { literalPrefix } from '@/discovery/domain/release-graph/workflows.ts';
import type { Inventory, Snapshot } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import { publishable } from '@/domain/package-publication.ts';
import { observedWorkflowPrefix, reservedOperations } from '@/domain/release-operation.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import { latestTag, tagPrefix as sourceTagPrefix } from '@/domain/version-tags.ts';
import { identifierPattern } from '@/kernel/schema/ids.ts';
import { slug, unusedName } from '@/kernel/text/naming.ts';
import { escapeRegExp } from '@/kernel/text/patterns.ts';
import { releasePlanHeading } from '@/setup/blocks.ts';

const labels: Record<ObservedDestination, string> = {
	npm: 'npm',
	jsr: 'JSR',
	'crates-io': 'crates.io',
	pypi: 'PyPI',
	oci: 'container registry',
	'oci-artifact': 'OCI artifacts',
	'github-release': 'GitHub release',
	'go-proxy': 'Go module proxy',
	aur: 'AUR',
	homebrew: 'Homebrew',
	scoop: 'Scoop',
	winget: 'WinGet',
	'vscode-marketplace': 'Visual Studio Marketplace',
	'open-vsx': 'Open VSX',
	'zed-extensions': 'Zed extension registry',
	docs: 'documentation',
};
function list(values: string[]): string {
	return values.map(code).join(', ');
}
function bindingName(file: string, taken: Set<string>): string {
	const stem = slug(file.replace(/\.ya?ml$/, ''));
	let name = identifierPattern.test(stem) && !reservedOperations.some(operation => operation === stem)
		? stem
		: `${observedWorkflowPrefix}${stem}`;
	name = name.slice(0, 64);
	const candidate = unusedName(name, index => `${name.slice(0, 60)}-${index}`, used => taken.has(used));
	taken.add(candidate);
	return candidate;
}

type Observation = { name: string; file: string; ref?: string; publications: string[] };

function branchRef(patterns: readonly string[]): string {
	const [only] = patterns;
	return patterns.length === 1 && only !== undefined && /^[\w./-]+$/.test(only) ? `refs/heads/${only}` : 'refs/heads/*';
}

export function adoptionChoices(
	graph: ReleaseGraph,
	inventory: Inventory,
	repository?: string,
): SetupChoices['streams'] {
	const known = new Map(inventory.packages.filter(publishable).map(pkg => [packageId(pkg), pkg]));
	const fileVersioned = (id: string) => {
		const pkg = known.get(id);
		return !!pkg && sourceTagPrefix(pkg.versionSource) === undefined;
	};
	return graph.streams.map(stream => {
		const verifiable = stream.targets.filter(target => target.destination !== 'open-vsx');
		const packages = [...new Set(verifiable.flatMap(target => target.packages))].filter(id => known.has(id));
		const optional = new Set(
			verifiable.flatMap(target => target.mustPublish ? target.optionalVariants : target.packages),
		);
		const required = packages.filter(id => {
			const pkg = known.get(id);
			return !!pkg && !pkg.optional && !optional.has(pkg.name) && !optional.has(id);
		});
		const fileVersions = packages.some(fileVersioned);
		const versionScope: SetupChoices['streams'][number]['versionScope'] = stream.versionGroup.lockstep === 'conflicting'
			? 'per-package'
			: packages.length || stream.trigger.kind === 'tags'
			? 'one-for-stream'
			: 'none';
		const taken = new Set<string>();
		const tagPrefix = stream.trigger.kind === 'tags'
			? stream.trigger.prefix
			: stream.versionGroup.source.kind === 'tags'
			? stream.versionGroup.source.prefix
			: undefined;
		const members = new Map(stream.workflows.map(member => [member.file, member]));
		const collected = new Set<string>();
		const collect = (self: StreamWorkflow, entry: StreamWorkflow): Omit<Observation, 'name'>[] => {
			const key = `${self.file}\n${entry.file}`;
			if (collected.has(key)) return [];
			collected.add(key);
			const reached = new Set<string>();
			const downstream: StreamWorkflow[] = [];
			const visit = (file: string) => {
				const member = members.get(file);
				if (!member || reached.has(file)) return;
				if (file !== self.file && (member.role === 'entry' || member.role === 'cadence')) return;
				reached.add(file);
				for (const next of member.starts) {
					const child = members.get(next);
					if (child && member.completions.includes(next) && child.role !== 'entry' && child.role !== 'cadence') {
						downstream.push(child);
					} else visit(next);
				}
			};
			visit(self.file);
			const files = [...reached];
			const families = [
				...new Set(entry.tagPatterns.filter(pattern => !pattern.startsWith('!')).map(literalPrefix)),
			].filter(Boolean);
			const compatible = (jobReference: string, prefix: string | undefined) => {
				const [file = '', job = '', ...guard] = jobReference.split('#');
				const parts = [members.get(file)?.conditions[job], guard.join('#')].filter(Boolean);
				const condition = parts.join(' ');
				if (prefix === undefined || !condition || families.length < 2) return true;
				const sample = `${prefix}1.0.0`;
				const outcomes = parts.map(part =>
					staticGuard(part, {
						github: { ref: `refs/tags/${sample}`, ref_name: sample, 'event.release.tag_name': sample },
					})
				);
				if (outcomes.includes(false)) return false;
				if (outcomes.every(outcome => outcome === true)) return true;
				const mentions = families.flatMap(family =>
					[...condition.matchAll(new RegExp(`['"](?:refs/tags/)?${escapeRegExp(family)}`, 'g'))].map(match => {
						const compared = /^[^()]*\)\s*(==|!=)\s*(true|false)\b/.exec(
							condition.slice(match.index + match[0].length),
						);
						const flipped = compared ? (compared[1] === '==') === (compared[2] === 'false') : false;
						return {
							family,
							negated: /!\s*\w+\(\s*[^()]*$|!=\s*$/.test(condition.slice(0, match.index)) !== flipped,
						};
					})
				);
				const positive = mentions.filter(mention => !mention.negated).map(mention => mention.family);
				const negative = mentions.filter(mention => mention.negated).map(mention => mention.family);
				return positive.length ? positive.includes(prefix) : !negative.includes(prefix);
			};
			const ownJob = (job: string) => files.some(file => job.startsWith(`${file}#`));
			const coveredFor = (prefix?: string) =>
				new Set(
					verifiable.flatMap(target =>
						target.destination === 'github-release' && entry.events.includes('release')
							? target.packages
							: target.sources
							? Object.entries(target.sources).filter(([job]) => ownJob(job) && compatible(job, prefix)).flatMap((
								[, ids],
							) => ids)
							: target.jobs.some(ownJob)
							? target.packages
							: []
					),
				);
			const covered = coveredFor();
			const released = (prefix?: string) =>
				repository !== undefined
				&& verifiable.some(target =>
					target.destination === 'github-release' && target.repository === undefined
					&& target.jobs.some(job => ownJob(job) && compatible(job, prefix))
				);
			const tagged = entry.tagPatterns.length > 0 || entry.events.includes('release');
			const dispatched = entry.events.includes('workflow_dispatch') || self.events.includes('workflow_dispatch');
			const cadence = entry.role === 'cadence';
			const tagPatterns = entry.tagPatterns.filter(pattern => !pattern.startsWith('!'));
			const contexts: { ref?: string; publications: string[] }[] = [
				...(tagged
					? [
						...new Set(
							tagPatterns.length
								? tagPatterns.map(literalPrefix)
								: [tagPrefix ?? ''],
						),
					].map(prefix => {
						const scoped = coveredFor(prefix);
						return {
							ref: `refs/tags/${prefix}*`,
							publications: cadence ? [] : [
								...required.filter(id => {
									const pkg = known.get(id);
									const tagged = pkg === undefined ? undefined : sourceTagPrefix(pkg.versionSource);
									return scoped.has(id) && (tagged === undefined || prefix === '' || tagged === prefix);
								}),
								...(released(prefix) ? [`pkg:github/${repository}`] : []),
							],
						};
					})
					: []),
				...(entry.branchPatterns.length
					? [{
						ref: branchRef(entry.branchPatterns),
						publications: cadence || !dispatched
							? []
							: required.filter(id => covered.has(id) && fileVersioned(id)),
					}]
					: []),
				...(!entry.branchPatterns.length && !tagged
					? [{
						publications: cadence || !dispatched
							? []
							: required.filter(id => covered.has(id) && fileVersioned(id)),
					}]
					: []),
			];
			return [
				...contexts.map(context => ({
					file: self.file,
					...(context.ref ? { ref: context.ref } : {}),
					publications: context.publications,
				})),
				...downstream.flatMap(member => collect(member, entry)),
			];
		};
		const merged = new Map<string, Omit<Observation, 'name'>>();
		for (
			const binding of stream.workflows.filter(entry => entry.role === 'entry' || entry.role === 'cadence').flatMap(
				entry => collect(entry, entry),
			)
		) {
			const key = `${binding.file}\n${binding.ref ?? ''}`;
			const existing = merged.get(key);
			merged.set(
				key,
				existing
					? { ...existing, publications: [...new Set([...existing.publications, ...binding.publications])] }
					: binding,
			);
		}
		const observe: Observation[] = [...merged.values()].map(binding => ({
			name: bindingName(binding.file, taken),
			...binding,
		}));
		const versionSource: SetupChoices['streams'][number]['versionSource'] =
			stream.trigger.kind === 'tags' && !fileVersions ? { kind: 'tags', prefix: stream.trigger.prefix } : undefined;
		return {
			name: stream.id,
			packages,
			versionScope,
			mustPublish: required,
			...(versionSource ? { versionSource } : {}),
			...(observe.length ? { observe } : {}),
		};
	});
}

function targetLine(target: Target): string {
	const names =
		target.variants.length && target.names.length === 1 && target.names[0]?.startsWith(`${target.variants.length} `)
			? `${target.names[0]} (${
				target.optionalVariants.length ? `${target.optionalVariants.length} optional` : 'all required'
			})`
			: target.destination === 'github-release' && (target.variants.length || target.binaries?.length)
			? `${target.names.map(code).join(', ')} with ${
				[...(target.binaries?.length ? [`binaries ${list(target.binaries)}`] : []), ...target.variants].join(', ')
			}`
			: target.names.length
			? list(target.names)
			: 'packages named at run time';
	const flags = [
		...(target.mustPublish ? [] : ['optional']),
		...(target.downstream ? ['submission; merged availability is checked separately'] : []),
		...(target.repository ? [`published to ${code(target.repository)}`] : []),
	];
	return `${labels[target.destination]}: ${names}${flags.length ? ` (${flags.join('; ')})` : ''}, from ${
		list(target.jobs)
	}`;
}

export function startCommand(stream: StreamProposal, snapshot: Snapshot): string {
	if (stream.trigger.kind === 'tags') {
		const prefix = stream.trigger.prefix;
		const latest = latestTag(snapshot.tags ?? [], prefix);
		const next = latest
			? latest.replace(
				/^(\d+)\.(\d+)\.(\d+).*$/,
				(_, major: string, minor: string, patch: string) => `${major}.${minor}.${Number(patch) + 1}`,
			)
			: '0.1.0';
		const tag = `${prefix}${next}`;
		return `${latest ? `Latest release ${code(`${prefix}${latest}`)}. ` : 'No release tag yet. '}${
			stream.targets.some(target => target.destination === 'crates-io')
				? 'Once publishing prerequisites are satisfied, start'
				: 'Start'
		} the next release with ${
			code(`git tag ${tag} && git push origin ${tag}`)
		}; Beepboop observes the workflows it starts.`;
	}
	if (stream.trigger.kind === 'dispatch') {
		return `Start a release with ${
			code(`gh workflow run ${stream.trigger.workflow}`)
		}; Beepboop observes the run and its publications.`;
	}
	if (stream.trigger.kind === 'schedule') {
		return `${code(stream.trigger.workflow)} runs on its schedule; Beepboop observes each run.`;
	}
	return `${code(stream.trigger.kind === 'branch' ? stream.trigger.workflow : 'release')} starts on its own triggers.`;
}

const roles: Record<StreamProposal['workflows'][number]['role'], string> = {
	entry: 'starts the release',
	called: 'runs from the release',
	recovery: 'runs from the release and can be dispatched alone to recover a destination',
	cadence: 'publishes a scheduled cadence of the release',
	initiator: 'prepares and starts the release',
	maintenance: 'runs separately to maintain aliases, release notes or downstream packages',
};

export function releaseGraphMarkdown(graph: ReleaseGraph, snapshot: Snapshot): string[] {
	const lines: string[] = [releasePlanHeading, ''];
	if (graph.mirror) {
		lines.push(
			`This repository publishes no builds of its own. ${
				code(graph.mirror.producer)
			} builds the assets it receives (named in ${code(graph.mirror.source)}). Configure releases in ${
				code(graph.mirror.producer)
			} and declare this repository as its mirror destination there.`,
			'',
		);
	}
	for (const stream of graph.streams) {
		lines.push(`### Stream ${code(stream.id)}`, '');
		const trigger = stream.trigger.kind === 'tags'
			? `tags matching ${list(stream.trigger.patterns)}`
			: stream.trigger.kind === 'dispatch'
			? `manual dispatch of ${code(stream.trigger.workflow)}`
			: stream.trigger.kind === 'schedule'
			? `the schedule of ${code(stream.trigger.workflow)}`
			: stream.trigger.kind === 'branch'
			? `pushes that run ${code(stream.trigger.workflow)}`
			: 'published GitHub releases';
		lines.push(`- Starts from ${trigger}.`);
		lines.push(
			`- Workflows: ${stream.workflows.map(entry => `${code(entry.file)} ${roles[entry.role]}`).join('; ')}.`,
		);
		lines.push(`- Cadences: ${stream.cadences.join(', ')}.`);
		if (stream.facets.length) lines.push(`- Categories: ${stream.facets.join(', ')}.`);
		const group = stream.versionGroup;
		const source = group.source.kind === 'tags'
			? `tags starting with ${code(group.source.prefix)}`
			: group.source.kind === 'file'
			? code(group.source.path)
			: 'no version';
		const carriers = group.carriers.length
			? ` Version carriers: ${
				group.carriers.length > 12
					? `${group.carriers.length} files, ${
						group.carriers.filter(carrier => carrier.status === 'declared').length
					} declared`
					: group.carriers.map(carrier => `${code(carrier.path)} (${carrier.status})`).join(', ')
			}.`
			: '';
		lines.push(`- Version: ${source}.${carriers}`);
		if (stream.targets.length) {
			lines.push('- Publication order:');
			const orders = [...new Set(stream.targets.map(target => target.order))].sort((a, b) => a - b);
			orders.forEach((order, index) => {
				for (const target of stream.targets.filter(candidate => candidate.order === order)) {
					lines.push(`  ${index + 1}. ${targetLine(target)}`);
				}
			});
		}
		if (stream.aliases.length) {
			lines.push(`- Moving aliases update in ${list(stream.aliases)}, after the publications they depend on.`);
		}
		for (const item of stream.evidence) {
			lines.push(`- ${item.status === 'declared' ? 'Evidence' : 'Review'}: ${item.detail}`);
		}
		for (const item of group.evidence) {
			lines.push(`- ${item.status === 'declared' ? 'Version evidence' : 'Version review'}: ${item.detail}`);
		}
		lines.push(`- ${startCommand(stream, snapshot)}`, '');
	}
	if (graph.incomplete.length) {
		lines.push('### Not ready to publish', '');
		for (const product of graph.incomplete) {
			lines.push(
				`- ${code(product.name)} (${product.kind === 'vscode-extension' ? 'VS Code extension' : 'Zed extension'}, ${
					code(product.manifest)
				})${product.recipe ? `. Build recipe: ${code(product.recipe)}` : ''}. Possible destinations: ${
					product.destinations.map(destination => labels[destination]).join(', ')
				}. Existing releases do not require it.`,
				...product.gaps.map(gap => `  - ${gap}`),
			);
		}
		lines.push('');
	}
	if (graph.omissions.length) {
		lines.push('### Left out', '');
		for (const omission of graph.omissions) lines.push(`- ${code(omission.subject)}: ${omission.reason}.`);
		lines.push('');
	}
	if (graph.notes.length) {
		lines.push('### Notes', '', ...graph.notes.map(note => `- ${note}`), '');
	}
	if (graph.unresolved.length) {
		lines.push('### Decisions needed', '');
		for (const item of graph.unresolved) lines.push(`- ${item}`);
		lines.push('');
	}
	return lines;
}
