import type { ManagerName } from '@/domain/catalog.ts';
import { registryLabel } from '@/domain/catalog.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import type { SetupPlan } from '@/domain/setup-plan.ts';
import { tagPrefix } from '@/domain/version-tags.ts';
import { dependencyStages } from '@/kernel/collections/dependency-stages.ts';
import { listed } from '@/kernel/text/listing.ts';

type Stream = SetupChoices['streams'][number];

const registries: Partial<Record<ManagerName, string>> = {
	cargo: registryLabel('cargo'),
	npm: registryLabel('npm'),
	jsr: registryLabel('jsr'),
	pypi: registryLabel('pypi'),
	go: 'the Go module proxy',
	vscode: 'the Visual Studio Marketplace',
	oci: 'the container registry',
	'github-release': 'GitHub releases',
};

function sentence(value: string): string {
	return `${value.charAt(0).toUpperCase()}${value.slice(1)}`;
}

export function streamSummary(
	stream: Stream,
	plan: Pick<SetupPlan, 'inventory' | 'packageIds' | 'workflows' | 'publishingChecks'>,
): string[] {
	const packages = new Map(plan.inventory.packages.map((pkg, index) => [plan.packageIds[index] ?? '', pkg]));
	const existing = new Set(plan.workflows.map(workflow => workflow.file));
	const named = (file: string) => existing.has(file) ? file : `${file} (new)`;
	const publishes = (ids: readonly string[]) => {
		const groups = new Map<string, string[]>();
		const release = ids.some(id => /^(?:pkg:github\/|github-release:)/.test(id));
		for (const id of ids.filter(id => !/^(?:pkg:github\/|github-release:)/.test(id))) {
			const pkg = packages.get(id);
			const registry = pkg?.manager ? registries[pkg.manager] ?? pkg.manager : 'its registry';
			groups.set(registry, [...groups.get(registry) ?? [], pkg?.name ?? id]);
		}
		return listed([
			...[...groups].map(([registry, names]) => `${listed(names)} to ${registry}`),
			...(release ? ['the GitHub release'] : []),
		]);
	};
	const lines: string[] = [];
	if (stream.actionRelease) {
		lines.push(
			'The repository owner must enable immutable Releases before publication. Distribution publication also requires permission to update the default branch; a rejected or bypassed rule stops publication.',
		);
		lines.push(
			'Publishes an immutable signed patch tag and GitHub Release, then advances mutable major and minor refs in a dependent workflow.',
		);
		if (stream.actionRelease.kind === 'distribution') {
			lines.push(
				`Publishes the selected generated files (${
					listed(stream.actionRelease.files)
				}) on version refs. An ours merge preserves descendant history while retaining the source tree on the default branch. Review the build commands and include all runtime assets.`,
			);
		}
	}
	const observed = new Set(stream.observe?.flatMap(entry => entry.publications) ?? []);
	const delegated = new Set(
		stream.operations?.filter(entry => !entry.backfill).flatMap(entry => entry.publications) ?? [],
	);
	const releaseWorkflow = stream.release;
	if (releaseWorkflow) {
		const own = stream.packages.filter(id => !observed.has(id) && !delegated.has(id));
		const registered = own.filter(id => packages.get(id)?.manager !== 'go');
		const tags = releaseWorkflow.tagPrefix
			? [
				`${releaseWorkflow.tagPrefix}<version>`,
				...[...new Set([...own, ...(stream.companionModules ?? [])])].flatMap(id => {
					const pkg = packages.get(id);
					const source = pkg?.manager === 'go' ? pkg.versionSource : undefined;
					const prefix = source === undefined ? '' : tagPrefix(source) ?? '';
					return prefix && prefix !== releaseWorkflow.tagPrefix ? [`${prefix}<version>`] : [];
				}),
			]
			: [];
		const steps = [
			...(registered.length ? [`publishes ${publishes(registered)}`] : []),
			...(tags.length ? [`pushes the ${tags.length === 1 ? 'tag' : 'tags'} ${listed(tags)}`] : []),
		];
		lines.push(
			`When a release publishes, ${named(releaseWorkflow.file)} ${
				steps.length ? steps.join(', then ') : 'runs the publishing commands'
			}.`,
		);
	}
	const files = [...new Set(stream.observe?.map(entry => entry.file) ?? [])];
	for (const file of files) {
		const entries = stream.observe?.filter(entry => entry.file === file) ?? [];
		const workflow = plan.workflows.find(workflow => workflow.file === file);
		const tags = workflow?.events.includes('push') ? workflow.tagPatterns ?? [] : [];
		const filters = [...new Set(entries.flatMap(entry => entry.ref ? [entry.ref] : []))];
		const ids = [...new Set(entries.flatMap(entry => entry.publications))];
		const start = tags.length
			? `Tags matching ${listed(tags)} start ${file}`
			: `${sentence(file)} runs on its own triggers`;
		lines.push(
			`${ids.length ? `${start}. It publishes ${publishes(ids)}` : start}, and Beepboop records each run. ${
				tags.length ? 'Its triggers stay as they are.' : ''
			}`.trimEnd(),
		);
		if (
			filters.length
			&& (filters.length !== tags.length || filters.some((ref, index) => ref !== `refs/tags/${tags[index]}`))
		) {
			lines.push(
				`Beepboop's observation filter for ${file} is ${
					listed(filters)
				}; it selects runs to record and does not change the workflow's triggers.`,
			);
		}
	}
	for (const check of plan.publishingChecks ?? []) {
		if (files.includes(check.file)) lines.push(`${check.subject}: ${check.message}`);
	}
	for (const operation of stream.operations ?? []) {
		if (operation.backfill) {
			lines.push(`${named(operation.file)} can backfill ${publishes(operation.publications)} for a published release.`);
			continue;
		}
		const after = operation.needs.map(name => {
			const file = stream.observe?.find(entry => entry.name === name)?.file ?? name;
			const jobs = operation.needsJobs?.[name];
			return jobs ? `the ${listed(jobs)} ${jobs.length === 1 ? 'job' : 'jobs'} of ${file}` : file;
		});
		const plural = after.length > 1 || operation.needs.some(name => (operation.needsJobs?.[name]?.length ?? 0) > 1);
		lines.push(
			`After ${listed(after)} ${plural ? 'succeed' : 'succeeds'}, ${named(operation.file)} publishes ${
				publishes(operation.publications)
			}.`,
		);
	}
	const prepare = stream.prepare;
	const commands = prepare?.commands.split('\n').map(line => line.trim()).filter(Boolean) ?? [];
	if (prepare) {
		lines.push(
			`${named(prepare.file)} ${
				commands.length ? `runs ${listed(commands.map(command => `\`${command}\``))}` : 'runs its existing jobs'
			} in the version PR.`,
		);
	} else if (stream.release && stream.packages.length) {
		lines.push(
			stream.versionLands === 'via-direct-commit'
				? 'Beepboop pushes the version commit itself.'
				: 'Beepboop opens the version PR itself.',
		);
	}
	const versionFiles = stream.versionFiles?.map(file => file.path) ?? [];
	if (versionFiles.length) {
		lines.push(
			`The version ${stream.versionLands === 'via-direct-commit' ? 'commit' : 'PR'} also updates ${
				listed(versionFiles)
			}.`,
		);
	}
	const publicationNeeds = stream.publicationNeeds ?? {};
	if (Object.keys(publicationNeeds).length) {
		const ids = [...stream.packages, ...(stream.observe ?? []).flatMap(entry => entry.publications)];
		const stages = dependencyStages(ids, publicationNeeds);
		lines.push(
			`Publication order:\n${
				stages.map((stage, index) => `  ${index + 1}. ${stage.length > 1 ? 'In parallel: ' : ''}${publishes(stage)}`)
					.join('\n')
			}`,
		);
	}
	return lines;
}
