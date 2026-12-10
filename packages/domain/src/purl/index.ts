import { Result } from 'effect';
import { PackageURL } from 'packageurl-js';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import type { ComponentDefinition, TypeDefinition } from '@/domain/purl/definition.ts';
import { parseTypeDefinition } from '@/domain/purl/definition.ts';
import definitions from '@/domain/purl/definitions/index.ts';
import { attemptWith, rejectWith } from '@/kernel/errors/refusal.ts';

export type { ComponentDefinition, TypeDefinition } from '@/domain/purl/definition.ts';
export type {
	KnownPackageIdentity,
	KnownPackageType,
	ProposedPackageIdentity,
	ProposedPackageType,
	RegisteredPackageIdentity,
	RegisteredPackageType,
} from '@/domain/purl/identity.generated.ts';

export interface PackageIdentity {
	type: string;
	namespace?: string;
	name: string;
	version?: string;
	qualifiers?: Record<string, string>;
	subpath?: string;
}
export const purlDefinitions: ReadonlyMap<string, TypeDefinition> = new Map(
	definitions.map(value => {
		const definition = Result.getOrThrow(parseTypeDefinition(value));
		return [definition.type, definition];
	}),
);

function stringIdentity(
	parts: ReturnType<typeof PackageURL.parseString>,
	qualifiers: Record<string, string> | undefined,
): PackageIdentity {
	return {
		type: parts[0] ?? '',
		namespace: parts[1],
		name: parts[2] ?? '',
		version: parts[3],
		qualifiers,
		subpath: parts[5],
	};
}

export type InvalidPackageUrl = DomainError;

export function invalidPackageUrl(message: string): InvalidPackageUrl {
	return precondition(message);
}
const invalid = rejectWith(invalidPackageUrl);
const library = attemptWith(invalidPackageUrl);

/** Identities read from stored or discovered records, which were validated with parsePackageIdentity. */
export function packageIdentity(input: PackageIdentity | string): PackageIdentity {
	return Result.getOrThrow(parsePackageIdentity(input));
}

/** Apply the pinned type definition without discarding qualifiers or package subpaths. */
export function parsePackageIdentity(
	input: PackageIdentity | string,
): Result.Result<PackageIdentity, InvalidPackageUrl> {
	return Result.gen(function*() {
		if (typeof input === 'string' && /\/@[^/]*$/.test(input.split(/[?#]/)[0] ?? '')) {
			return yield* invalid('Package name required');
		}
		let parseInput = input;
		let qualifiers = typeof input === 'string' ? undefined : input.qualifiers;
		if (typeof input === 'string') {
			const fragment = input.indexOf('#');
			const end = fragment < 0 ? input.length : fragment;
			const question = input.indexOf('?');
			if (question >= 0 && question < end) {
				const pairs = new Map<string, string>();
				for (const pair of input.slice(question + 1, end).split('&')) {
					const equal = pair.indexOf('=');
					if (equal < 0) return yield* invalid('Qualifier requires key=value');
					const key = pair.slice(0, equal);
					if (pairs.has(key)) return yield* invalid(`Duplicate qualifier key: ${key}`);
					pairs.set(key, yield* library(() => decodeURIComponent(pair.slice(equal + 1))));
				}
				qualifiers = Object.fromEntries(pairs);
				parseInput = input.slice(0, question) + input.slice(end);
			}
		}
		for (const key of Object.keys(qualifiers ?? {})) {
			if (key !== key.toLowerCase()) return yield* invalid('Qualifier keys must be lowercase');
			if (!/^[a-z][a-z0-9._-]*$/.test(key)) return yield* invalid('Invalid qualifier key');
		}
		const raw: PackageIdentity = typeof parseInput === 'string'
			? stringIdentity(yield* library(() => PackageURL.parseString(parseInput)), qualifiers)
			: parseInput;
		return yield* definedIdentity(raw, qualifiers, typeof parseInput === 'string');
	});
}

function definedIdentity(
	raw: PackageIdentity,
	qualifiers: Record<string, string> | undefined,
	fromString: boolean,
): Result.Result<PackageIdentity, InvalidPackageUrl> {
	return Result.gen(function*() {
		const type = raw.type.toLowerCase();
		if (!/^[a-z][a-z0-9.-]*$/.test(type)) return yield* invalid('Invalid package URL type');
		if (type === 'git' && fromString && raw.namespace?.includes('/')) {
			const [host, ...path] = raw.namespace.split('/');
			raw.namespace = host;
			raw.name = [...path, raw.name].join('/');
		}
		const definition = purlDefinitions.get(type);
		// packageurl-js 2.x lowercases npm names, contrary to the current definition.
		// Use its core syntax validation/encoding and apply current type rules here.
		// Textual name normalization from the pinned definitions. Case-sensitive Hackage
		// names keep their case; pub names use lowercase ASCII words separated by underscores.
		// See https://github.com/package-url/packageurl-js/issues/95
		// and https://github.com/package-url/packageurl-js/pull/98
		const nativeName = type === 'hackage'
			? raw.name.replace(/[_\s]+/g, '-')
			: type === 'pub'
			? raw.name.toLowerCase().replace(/[^a-z0-9]/g, '_')
			: raw.name;
		const parsed = yield* library(() =>
			new PackageURL(
				!definition || type === 'npm' ? 'generic' : type,
				raw.namespace,
				nativeName,
				raw.version,
				raw.qualifiers,
				raw.subpath,
			)
		);
		parsed.type = type;
		// PURL qualifier values are URI components, not form data: '+' is literal, and spaces are significant.
		parsed.qualifiers = qualifiers
			? Object.fromEntries(Object.entries(qualifiers).filter(([, value]) => value !== ''))
			: undefined;
		function component(
			value: string | undefined,
			rule: ComponentDefinition | undefined,
			name: string,
		): Result.Result<string | undefined, InvalidPackageUrl> {
			if (rule?.requirement === 'required' && !value) return invalid(`${type} requires ${name}`);
			if (rule?.requirement === 'prohibited' && value) return invalid(`${type} prohibits ${name}`);
			const normalized = rule?.case_sensitive === false ? value?.toLowerCase() : value;
			if (normalized && rule?.permitted_characters && !new RegExp(rule.permitted_characters).test(normalized)) {
				return invalid(`Invalid ${type} ${name}`);
			}
			return Result.succeed(normalized);
		}
		const namespace = yield* component(parsed.namespace, definition?.namespace_definition, 'namespace');
		const name = yield* component(parsed.name, definition?.name_definition, 'name');
		const version = yield* component(parsed.version, definition?.version_definition, 'version');
		const subpath = yield* component(parsed.subpath, definition?.subpath_definition, 'subpath');
		for (const qualifier of definition?.qualifiers_definition ?? []) {
			if (qualifier.requirement === 'required' && !parsed.qualifiers?.[qualifier.key]) {
				return yield* invalid(`${type} requires qualifier ${qualifier.key}`);
			}
		}
		if (type === 'cpan' && name?.includes('::')) {
			return yield* invalid('CPAN requires a distribution name, not a module name');
		}
		if (!name) return yield* invalid('Package name required');
		return {
			type,
			name,
			...(namespace ? { namespace } : {}),
			...(version ? { version } : {}),
			...(parsed.qualifiers && Object.keys(parsed.qualifiers).length ? { qualifiers: { ...parsed.qualifiers } } : {}),
			...(subpath ? { subpath } : {}),
		};
	});
}

export function purl(input: PackageIdentity | string): string {
	const identity = packageIdentity(input);
	const result = new PackageURL(
		'generic',
		identity.namespace,
		identity.name,
		identity.version,
		identity.qualifiers,
		identity.subpath,
	);
	result.type = identity.type;
	result.qualifiers = identity.qualifiers;
	if (identity.type === 'git' && identity.name.includes('/')) {
		const segments = identity.name.split('/');
		result.name = segments.pop() ?? '';
		result.namespace = [identity.namespace, ...segments].join('/');
	}
	const serialized = result.toString().replaceAll('%3A', ':');
	return identity.type === 'deb' ? serialized.replaceAll('+', '%2B') : serialized;
}
