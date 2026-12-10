import { Result } from 'effect';
import { filled, lacking, licenseFile, readmeFile } from '@/discovery/domain/analysis/metadata-fields.ts';
import { glob, object, tomlTable } from '@/discovery/domain/managers/manifest-editing.ts';
import type { Inventory, Package, Snapshot } from '@/domain/inventory.ts';
import { packageId } from '@/domain/package-identity.ts';
import { publishable } from '@/domain/package-publication.ts';
import type { Diagnostic } from '@/domain/problems/diagnostics.ts';
import { parentDirectory, walkRelative } from '@/kernel/path/relative-path.ts';

const cargoReadmes = ['README.md', 'README.txt', 'README'];

function shipped(snapshot: Snapshot): string[] {
	return [...snapshot.paths, ...(snapshot.links ?? [])];
}
function exists(snapshot: Snapshot, base: string, relative: string): boolean {
	const { path, escaped } = walkRelative(base, relative);
	return !escaped && shipped(snapshot).includes(path);
}
function beside(snapshot: Snapshot, dir: string, pattern: RegExp): boolean {
	return shipped(snapshot).some(path =>
		parentDirectory(path) === dir && pattern.test(path.slice(path.lastIndexOf('/') + 1))
	);
}

function cargoMissing(snapshot: Snapshot, pkg: Package): string[] {
	const manifest = tomlTable(snapshot.files[pkg.manifest] ?? '');
	if (!manifest) return [];
	const own = object(manifest.package);
	const shared = object(object(tomlTable(snapshot.files['Cargo.toml'] ?? '')?.workspace).package);
	const dir = parentDirectory(pkg.manifest);
	const field = (key: string) =>
		object(own[key]).workspace === true ? { value: shared[key], base: '' } : { value: own[key], base: dir };
	const readme = field('readme');
	const licenseText = field('license-file');
	return lacking({
		README: typeof readme.value === 'string'
			? exists(snapshot, readme.base, readme.value)
			: readme.value === true
			? exists(snapshot, readme.base, 'README.md')
			: readme.value === undefined && cargoReadmes.some(name => exists(snapshot, dir, name)),
		description: filled(field('description').value),
		license: filled(field('license').value) || filled(licenseText.value),
		'a license file': licenseText.value === undefined
			|| (typeof licenseText.value === 'string' && exists(snapshot, licenseText.base, licenseText.value)),
		repository: filled(field('repository').value),
	});
}

function npmMissing(snapshot: Snapshot, pkg: Package): string[] {
	const parsed = Result.try(() => object(JSON.parse(snapshot.files[pkg.manifest] ?? '')));
	if (Result.isFailure(parsed)) return [];
	const manifest = parsed.success;
	const dir = parentDirectory(pkg.manifest);
	return lacking({
		README: beside(snapshot, dir, readmeFile),
		description: filled(manifest.description),
		license: filled(manifest.license),
		'a license file': beside(snapshot, dir, licenseFile),
		repository: filled(manifest.repository) || filled(object(manifest.repository).url),
	});
}

function pypiMissing(snapshot: Snapshot, pkg: Package): string[] {
	const project = object(tomlTable(snapshot.files[pkg.manifest] ?? '')?.project);
	const dynamic = Array.isArray(project.dynamic) ? project.dynamic : [];
	const dir = parentDirectory(pkg.manifest);
	const file = (value: unknown) => typeof value === 'string' && exists(snapshot, dir, value);
	const readme = project.readme;
	const license = project.license;
	const patterns = Array.isArray(project['license-files'])
		? project['license-files'].flatMap(pattern => typeof pattern === 'string' ? [pattern] : [])
		: [];
	const prefix = dir ? `${dir}/` : '';
	return lacking({
		README: dynamic.includes('readme') || file(readme) || filled(object(readme).text) || file(object(readme).file),
		license: dynamic.includes('license') || filled(license) || filled(object(license).text)
			|| file(object(license).file)
			|| (Array.isArray(project['license-files']) && project['license-files'].length > 0),
		'a license file': file(object(license).file) || beside(snapshot, dir, licenseFile)
			|| shipped(snapshot).some(path =>
				path.startsWith(`${prefix}LICENSES/`) || patterns.some(pattern => glob(`${prefix}${pattern}`, path))
			),
		urls: dynamic.includes('urls') || Object.values(object(project.urls)).some(filled),
	});
}

function missing(snapshot: Snapshot, pkg: Package): string[] {
	if (!publishable(pkg) || pkg.generated) return [];
	if (pkg.manager === 'cargo') return cargoMissing(snapshot, pkg);
	if (pkg.manager === 'npm') return npmMissing(snapshot, pkg);
	if (pkg.manager === 'pypi') return pypiMissing(snapshot, pkg);
	return [];
}

export function metadataDiagnostics(snapshot: Snapshot, packages: readonly Package[]): Diagnostic[] {
	return packages.flatMap((pkg): Diagnostic[] => {
		const fields = missing(snapshot, pkg);
		return fields.length
			? [{
				code: 'package-metadata',
				severity: 'warning',
				subject: { kind: 'package', key: packageId(pkg) },
				message: `${pkg.name} (${pkg.manifest}) lacks ${fields.join(', ')}`,
			}]
			: [];
	});
}

export function metadataProblems(inventory: Inventory, packages: readonly Package[]): string[] {
	const ids = new Set(packages.map(packageId));
	return inventory.diagnostics.flatMap(entry =>
		entry.code === 'package-metadata' && entry.subject?.kind === 'package' && ids.has(entry.subject.key)
			? [entry.message]
			: []
	);
}
