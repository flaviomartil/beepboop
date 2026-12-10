import type { KnownPackageType } from '@/domain/purl/identity.generated.ts';

export const managerNames = [
	'pre-commit',
	'cargo',
	'npm',
	'jsr',
	'pypi',
	'github-release',
	'oci',
	'goreleaser',
	'go',
	'vscode',
	'manifest',
	'workflow',
] as const;
export type ManagerName = (typeof managerNames)[number];
export const workflowFilePattern = /^[\w-][\w.-]*\.ya?ml$/;
export const jobKeyPattern = /^[A-Za-z_][A-Za-z0-9_-]*$/;
export const tagPrefixPattern = /^(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]*$/;
export function validTagPrefix(value: string): boolean {
	return tagPrefixPattern.test(value) && !value.includes('..');
}
export const winGetConfigPattern = /^[\w./-]+\.json$/;
export const winGetTagPrefixPattern = /^[\w.-]*$/;
export const defaultWinGetTagPrefix = 'v';
/** Ref patterns are deliberately limited to one trailing wildcard. */
export const refPattern = /^(?:refs\/(?:heads|tags)\/)?[A-Za-z0-9][A-Za-z0-9._/-]*\*?$/;
export function validRef(value: string): boolean {
	return refPattern.test(value) && !value.includes('..') && !value.includes('//');
}
export const reportableManagerNames = managerNames.filter((name): name is Exclude<ManagerName, 'pre-commit'> =>
	name !== 'pre-commit'
);
export function isManagerName(value: string): value is ManagerName {
	return managerNames.some(name => name === value);
}

export const managerDestinationIds = [
	'npm',
	'crates-io',
	'jsr',
	'pypi',
	'go-proxy',
	'github-release',
	'oci',
	'vscode-marketplace',
	'open-vsx',
] as const;
export const downstreamManifestDestinationIds = ['homebrew', 'scoop', 'aur'] as const;
export const registryDestinationIds = [...managerDestinationIds, ...downstreamManifestDestinationIds] as const;
export const manifestDestinationIds = ['winget'] as const;
export type ManifestDestinationId = (typeof manifestDestinationIds)[number];
export const destinationIds = [...registryDestinationIds, ...manifestDestinationIds] as const;
export type ManagerDestinationId = (typeof managerDestinationIds)[number];
export type RegistryDestinationId = (typeof registryDestinationIds)[number];
export type DestinationId = (typeof destinationIds)[number];

export const destinationLabels = {
	npm: 'npm',
	'crates-io': 'crates.io',
	jsr: 'JSR',
	pypi: 'PyPI',
	'go-proxy': 'Go module proxy',
	'github-release': 'GitHub release',
	oci: 'Container registry',
	'vscode-marketplace': 'Visual Studio Marketplace',
	'open-vsx': 'Open VSX',
	homebrew: 'Homebrew',
	scoop: 'Scoop',
	aur: 'AUR',
	winget: 'WinGet',
} as const satisfies Record<DestinationId, string>;

export const goreleaserConfig = /^(?:\.config\/)?\.?goreleaser[^/]*\.ya?ml$/;
export const hookConfig = /(?:^|\/)\.pre-commit-config\.ya?ml$/;
const packageJson = /(?:^|\/)package\.json$/;
export const jsrManifest = /(?:^|\/)(?:jsr|deno)\.jsonc?$/;
export const jsrPackageNamePattern = /^@[a-z0-9][a-z0-9-]*\/[a-z0-9][a-z0-9-]*$/;
export const npmPackageNamePattern = /^(?:@[a-z0-9-~][a-z0-9-._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;
export const npmTargets = /(?:^|\/)(?:targets?|platforms|build-matrix)\.json$/;

export interface ManagerDestinations {
	primary: ManagerDestinationId;
	secondary: readonly ManagerDestinationId[];
}
export interface ManagerSpec {
	purlType: KnownPackageType | undefined;
	manifests: readonly RegExp[];
	markers: readonly RegExp[];
	lockfiles: readonly string[];
	destinations: ManagerDestinations | undefined;
	versionPolicy: 'equals-execution' | 'free';
	verifiable: boolean;
}
export const managerCatalog = {
	'pre-commit': {
		manifests: [hookConfig],
		markers: [],
		lockfiles: [],
		purlType: undefined,
		destinations: undefined,
		versionPolicy: 'free',
		verifiable: false,
	},
	cargo: {
		manifests: [/(?:^|\/)Cargo\.toml$/],
		markers: [],
		lockfiles: ['Cargo.lock'],
		purlType: 'cargo',
		destinations: { primary: 'crates-io', secondary: [] },
		versionPolicy: 'equals-execution',
		verifiable: true,
	},
	npm: {
		manifests: [packageJson, npmTargets],
		markers: [],
		lockfiles: ['package-lock.json', 'bun.lock', 'pnpm-lock.yaml', 'yarn.lock'],
		purlType: 'npm',
		destinations: { primary: 'npm', secondary: [] },
		versionPolicy: 'equals-execution',
		verifiable: true,
	},
	jsr: {
		manifests: [jsrManifest],
		markers: [],
		lockfiles: [],
		purlType: 'jsr',
		destinations: { primary: 'jsr', secondary: [] },
		versionPolicy: 'equals-execution',
		verifiable: true,
	},
	pypi: {
		manifests: [/(?:^|\/)pyproject\.toml$/],
		markers: [],
		lockfiles: ['uv.lock'],
		purlType: 'pypi',
		destinations: { primary: 'pypi', secondary: [] },
		versionPolicy: 'equals-execution',
		verifiable: true,
	},
	'github-release': {
		manifests: [],
		markers: [],
		lockfiles: [],
		purlType: 'github',
		destinations: { primary: 'github-release', secondary: [] },
		versionPolicy: 'free',
		verifiable: false,
	},
	oci: {
		manifests: [],
		markers: [],
		lockfiles: [],
		purlType: undefined,
		destinations: { primary: 'oci', secondary: [] },
		versionPolicy: 'free',
		verifiable: true,
	},
	goreleaser: {
		manifests: [goreleaserConfig],
		markers: [],
		lockfiles: [],
		purlType: 'github',
		destinations: { primary: 'github-release', secondary: [] },
		versionPolicy: 'free',
		verifiable: true,
	},
	go: {
		manifests: [/(?:^|\/)go\.mod$/],
		markers: [],
		lockfiles: [],
		purlType: 'golang',
		destinations: { primary: 'go-proxy', secondary: [] },
		versionPolicy: 'free',
		verifiable: true,
	},
	vscode: {
		manifests: [packageJson],
		markers: [],
		lockfiles: [],
		purlType: 'vscode-extension',
		destinations: { primary: 'vscode-marketplace', secondary: ['open-vsx'] },
		versionPolicy: 'equals-execution',
		verifiable: true,
	},
	manifest: {
		manifests: [],
		markers: [/(?:^|\/)(?:Casks|Formula|bucket)\/[^/]+\.(?:rb|json)$/],
		lockfiles: [],
		purlType: undefined,
		destinations: undefined,
		versionPolicy: 'free',
		verifiable: false,
	},
	workflow: {
		manifests: [/^\.github\/workflows\/[^/]+\.ya?ml$/],
		markers: [],
		lockfiles: [],
		purlType: undefined,
		destinations: undefined,
		versionPolicy: 'free',
		verifiable: false,
	},
} as const satisfies Record<ManagerName, ManagerSpec>;

const lockfileNames = new Set<string>(managerNames.flatMap(name => managerSpec(name).lockfiles));
export function isLockfile(path: string): boolean {
	return lockfileNames.has(path.slice(path.lastIndexOf('/') + 1));
}
export function managerSpec(name: ManagerName): ManagerSpec {
	return managerCatalog[name];
}
export function canVerifyPublication(manager: ManagerName): boolean {
	return managerSpec(manager).verifiable;
}
type RegistryManager = {
	[M in ManagerName]: (typeof managerCatalog)[M]['destinations'] extends undefined ? never : M;
}[ManagerName];
export function registryLabel(manager: RegistryManager): string {
	return destinationLabels[managerCatalog[manager].destinations.primary];
}
export function managersPublishingTo(destination: string): ManagerName[] {
	return managerNames.filter(name => managerSpec(name).destinations?.primary === destination);
}
export function destinationsOf(manager: ManagerName): ManagerDestinationId[] {
	const mapped = managerSpec(manager).destinations;
	return mapped ? [mapped.primary, ...mapped.secondary] : [];
}
export const identifiedManagers = managerNames.filter(name => managerSpec(name).purlType !== undefined);
export function destinationOfPurlType(type: string): ManagerDestinationId | undefined {
	return managerNames.flatMap(name => {
		const { purlType, destinations } = managerSpec(name);
		return purlType === type && destinations ? [destinations.primary] : [];
	})[0];
}

export function legacyJsrIdentity(identity: {
	type: string;
	namespace?: string;
	qualifiers?: Readonly<Record<string, string>>;
}): boolean {
	return identity.type === 'generic' && identity.namespace?.startsWith('@') === true
		&& ['https://jsr.io', 'https://jsr.io/'].includes(identity.qualifiers?.repository_url ?? '');
}
