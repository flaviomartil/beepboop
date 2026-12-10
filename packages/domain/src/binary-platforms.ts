import { Effect, Schema } from 'effect';
import { hostedRunners } from '@/domain/runners.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import {
	matchesPattern,
	mutableArray,
	mutableStruct,
	refined,
	strictStruct,
	withValidation,
} from '@/kernel/schema/structs.ts';

export const defaultBinaryTargets = [
	'linux-amd64',
	'linux-arm64',
	'darwin-amd64',
	'darwin-arm64',
	'windows-amd64',
	'windows-arm64',
] as const;
export const binaryTargets = [
	...defaultBinaryTargets,
	'android-amd64',
	'android-arm64',
	'android-arm',
	'android-386',
	'freebsd-amd64',
	'freebsd-386',
	'freebsd-arm64',
	'netbsd-amd64',
	'netbsd-arm64',
	'openbsd-amd64',
	'openbsd-arm64',
	'dragonfly-amd64',
	'solaris-amd64',
	'illumos-amd64',
	'aix-ppc64',
] as const;
export type BinaryTarget = (typeof binaryTargets)[number];
const directory = refined(
	Schema.String.check(matchesPattern(/^(?:\.|[\w.-]+(?:\/[\w.-]+)*)$/)),
	value => !value.split('/').includes('..'),
	'Invalid directory',
);
const binaryName = Schema.String.check(matchesPattern(/^[A-Za-z0-9][\w.-]*$/));
export const assetPlaceholders = [
	'name',
	'version',
	'ext',
	'go.os',
	'go.arch',
	'rust.target',
	'node.platform',
	'node.arch',
	'uname.os',
	'uname.arch',
] as const;
export type AssetPlaceholder = (typeof assetPlaceholders)[number];
const asset = refined(
	Schema.String.check(matchesPattern(/^(?:[\w.-]|\{[\w.]+\})+$/)),
	value =>
		[...value.matchAll(/\{([\w.]+)\}/g)].every(([, key]) => assetPlaceholders.some(placeholder => placeholder === key)),
	'Unknown asset placeholder',
);
export const binaryBuild = Schema.Union([
	strictStruct(
		mutableStruct({
			toolchain: Schema.Literal('go'),
			name: binaryName,
			module: directory,
			package: refined(
				Schema.String.check(matchesPattern(/^\.(?:\/[\w.-]+)*$/)),
				value => !value.split('/').includes('..'),
				'Invalid package',
			).pipe(Schema.withDecodingDefault(Effect.succeed('.'))),
			asset: asset.pipe(Schema.withDecodingDefault(Effect.succeed('{name}-{go.os}-{go.arch}{ext}'))),
		}).fields,
	),
	strictStruct(
		mutableStruct({
			toolchain: Schema.Literal('cargo'),
			name: binaryName,
			manifest: refined(
				Schema.String.check(matchesPattern(/^(?:[\w.-]+\/)*Cargo\.toml$/)),
				value => !value.split('/').includes('..'),
				'Invalid manifest',
			),
			asset: asset.pipe(Schema.withDecodingDefault(Effect.succeed('{name}-{rust.target}{ext}'))),
		}).fields,
	),
]);
export type BinaryBuild = Decoded<typeof binaryBuild>;
export const binaries = withValidation(
	strictStruct(
		mutableStruct({
			builds: refined(
				mutableArray(binaryBuild).check(Schema.isMinLength(1)),
				builds => new Set(builds.map(build => build.name)).size === builds.length,
				'Binary names must be unique',
			),
			targets: refined(
				mutableArray(Schema.Literals(binaryTargets)).check(Schema.isMinLength(1)),
				targets => new Set(targets).size === targets.length,
				'Targets must be unique',
			).pipe(Schema.withDecodingDefault(Effect.succeed([...defaultBinaryTargets]))),
		}).fields,
	),
	(binaries, context) => {
		for (const build of binaries.builds) {
			for (const target of binaries.targets) {
				if (!supportedTargets(build.toolchain).includes(target)) {
					context.addIssue({
						code: 'custom',
						path: ['targets'],
						message: `${build.toolchain} has no build recipe for ${target}`,
					});
				}
			}
		}
	},
);
export type BinaryRelease = Decoded<typeof binaries>;
export type VersionDeclaration = { kind: 'const' } | { kind: 'var'; type: string };
export type UnsettableVersion = VersionDeclaration & { file: string };
export interface BinaryCandidate {
	package: string;
	build: BinaryBuild;
	targets: BinaryTarget[];
	reason?: string;
	unsettableVersion?: UnsettableVersion;
}
export function candidateOf(
	candidates: readonly BinaryCandidate[] | undefined,
	build: BinaryBuild,
): BinaryCandidate | undefined {
	const same = (a: string, b: string) => directoryPath(a) === directoryPath(b);
	return candidates?.find(({ build: found }) =>
		found.toolchain === 'go'
			? build.toolchain === 'go' && same(found.module, build.module) && same(found.package, build.package)
			: build.toolchain === 'cargo' && same(found.manifest, build.manifest) && found.name === build.name
	);
}
function directoryPath(path: string): string {
	return path.split('/').filter(part => part && part !== '.').join('/');
}
export function unconfigured(
	candidates: readonly BinaryCandidate[],
	builds: readonly BinaryBuild[],
): BinaryCandidate[] {
	const names = new Set(builds.map(build => build.name));
	return candidates.filter(candidate => {
		const fresh = !names.has(candidate.build.name) && !builds.some(build => candidateOf([candidate], build));
		names.add(candidate.build.name);
		return fresh;
	});
}
export function failsOn(
	candidates: readonly BinaryCandidate[] | undefined,
	build: BinaryBuild,
	target: BinaryTarget,
): boolean {
	const candidate = candidateOf(candidates, build);
	return candidate !== undefined && !candidate.targets.includes(target);
}
export function leftOut(candidate: BinaryCandidate): string | undefined {
	return candidate.reason && `${candidate.build.name} leaves out Windows: ${candidate.reason}.`;
}
export function unbuildable(candidate: BinaryCandidate, targets: readonly BinaryTarget[]): BinaryTarget[] {
	return targets.filter(target => !candidate.targets.includes(target));
}
export interface BuildPlatform {
	names: Record<Exclude<AssetPlaceholder, 'name' | 'version'>, string>;
	runner: string;
	cargo: 'native' | 'cross' | false;
	go: boolean;
}
function platform(
	go: [string, string],
	rust: string,
	node: [string, string],
	uname: [string, string],
	runner: string,
): BuildPlatform {
	return {
		names: {
			ext: go[0] === 'windows' ? '.exe' : '',
			'go.os': go[0],
			'go.arch': go[1],
			'rust.target': rust,
			'node.platform': node[0],
			'node.arch': node[1],
			'uname.os': uname[0],
			'uname.arch': uname[1],
		},
		runner,
		cargo: 'native',
		go: true,
	};
}
export const platforms: Record<BinaryTarget, BuildPlatform> = {
	'linux-amd64': platform(
		['linux', 'amd64'],
		'x86_64-unknown-linux-gnu',
		['linux', 'x64'],
		['Linux', 'x86_64'],
		hostedRunners.linux,
	),
	'linux-arm64': platform(
		['linux', 'arm64'],
		'aarch64-unknown-linux-gnu',
		['linux', 'arm64'],
		['Linux', 'aarch64'],
		hostedRunners.linuxArm64,
	),
	'darwin-amd64': platform(
		['darwin', 'amd64'],
		'x86_64-apple-darwin',
		['darwin', 'x64'],
		['Darwin', 'x86_64'],
		hostedRunners.macosIntel,
	),
	'darwin-arm64': platform(
		['darwin', 'arm64'],
		'aarch64-apple-darwin',
		['darwin', 'arm64'],
		['Darwin', 'arm64'],
		hostedRunners.macos,
	),
	'windows-amd64': platform(
		['windows', 'amd64'],
		'x86_64-pc-windows-msvc',
		['win32', 'x64'],
		['Windows', 'x86_64'],
		hostedRunners.windows,
	),
	'windows-arm64': platform(
		['windows', 'arm64'],
		'aarch64-pc-windows-msvc',
		['win32', 'arm64'],
		['Windows', 'aarch64'],
		hostedRunners.windowsArm64,
	),
	'android-amd64': {
		...platform(
			['android', 'amd64'],
			'x86_64-linux-android',
			['android', 'x64'],
			['Linux', 'x86_64'],
			hostedRunners.linux,
		),
		cargo: 'cross',
		go: false,
	},
	'android-arm64': {
		...platform(
			['android', 'arm64'],
			'aarch64-linux-android',
			['android', 'arm64'],
			['Linux', 'aarch64'],
			hostedRunners.linux,
		),
		cargo: 'cross',
		go: false,
	},
	'android-arm': {
		...platform(
			['android', 'arm'],
			'armv7-linux-androideabi',
			['android', 'arm'],
			['Linux', 'arm'],
			hostedRunners.linux,
		),
		cargo: 'cross',
		go: false,
	},
	'android-386': {
		...platform(['android', '386'], 'i686-linux-android', ['android', 'ia32'], ['Linux', '386'], hostedRunners.linux),
		cargo: 'cross',
		go: false,
	},
	'freebsd-amd64': {
		...platform(
			['freebsd', 'amd64'],
			'x86_64-unknown-freebsd',
			['freebsd', 'x64'],
			['FreeBSD', 'x86_64'],
			hostedRunners.linux,
		),
		cargo: 'cross',
		go: true,
	},
	'freebsd-386': {
		...platform(
			['freebsd', '386'],
			'i686-unknown-freebsd',
			['freebsd', 'ia32'],
			['FreeBSD', '386'],
			hostedRunners.linux,
		),
		cargo: 'cross',
		go: true,
	},
	'freebsd-arm64': {
		...platform(['freebsd', 'arm64'], '', ['freebsd', 'arm64'], ['FreeBSD', 'aarch64'], hostedRunners.linux),
		cargo: false,
		go: true,
	},
	'netbsd-amd64': {
		...platform(
			['netbsd', 'amd64'],
			'x86_64-unknown-netbsd',
			['netbsd', 'x64'],
			['NetBSD', 'x86_64'],
			hostedRunners.linux,
		),
		cargo: 'cross',
		go: true,
	},
	'netbsd-arm64': {
		...platform(['netbsd', 'arm64'], '', ['netbsd', 'arm64'], ['NetBSD', 'aarch64'], hostedRunners.linux),
		cargo: false,
		go: true,
	},
	'openbsd-amd64': {
		...platform(['openbsd', 'amd64'], '', ['openbsd', 'x64'], ['OpenBSD', 'x86_64'], hostedRunners.linux),
		cargo: false,
		go: true,
	},
	'openbsd-arm64': {
		...platform(['openbsd', 'arm64'], '', ['openbsd', 'arm64'], ['OpenBSD', 'aarch64'], hostedRunners.linux),
		cargo: false,
		go: true,
	},
	'dragonfly-amd64': {
		...platform(['dragonfly', 'amd64'], '', ['dragonfly', 'x64'], ['DragonFly', 'x86_64'], hostedRunners.linux),
		cargo: false,
		go: true,
	},
	'solaris-amd64': {
		...platform(['solaris', 'amd64'], '', ['sunos', 'x64'], ['SunOS', 'x86_64'], hostedRunners.linux),
		cargo: false,
		go: true,
	},
	'illumos-amd64': {
		...platform(['illumos', 'amd64'], '', ['sunos', 'x64'], ['SunOS', 'x86_64'], hostedRunners.linux),
		cargo: false,
		go: true,
	},
	'aix-ppc64': {
		...platform(['aix', 'ppc64'], '', ['aix', 'ppc64'], ['AIX', 'ppc64'], hostedRunners.linux),
		cargo: false,
		go: true,
	},
};

export function supportedTargets(toolchain: 'go' | 'cargo'): BinaryTarget[] {
	return binaryTargets.filter(target => platforms[target][toolchain] !== false);
}

export function binaryAssetName(build: BinaryBuild, target: BinaryTarget): string {
	const names: Record<string, string> = { ...platforms[target].names, name: build.name, version: '{version}' };
	return build.asset.replace(/\{([\w.]+)\}/g, (_, key: string) => names[key] ?? '');
}

export interface BinaryLeg {
	build: string;
	target: BinaryTarget;
	job: string;
	asset: string;
}
export function binaryLegs(release: BinaryRelease, version: string): BinaryLeg[] {
	return release.builds.flatMap(build =>
		release.targets.map(target => {
			const names = platforms[target].names;
			const label = build.toolchain === 'go' ? `${names['go.os']}/${names['go.arch']}` : names['rust.target'];
			return {
				build: build.name,
				target,
				job: `Build ${build.name} (${label})`,
				asset: binaryAssetName(build, target).replaceAll('{version}', version),
			};
		})
	);
}
