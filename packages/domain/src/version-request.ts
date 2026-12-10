import { Effect, Result, Schema } from 'effect';
import { invalid, record, text } from '@/domain/parsing/schema-result.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { compareVersions } from '@/domain/semver.ts';
import { semVer } from '@/domain/version.ts';
import { matchesPattern, safeDecode, strictStruct } from '@/kernel/schema/structs.ts';

export const semanticVersionIncrements = ['patch', 'minor', 'major'] as const;
export type SemanticVersionIncrement = (typeof semanticVersionIncrements)[number];
const plainBumps = [...semanticVersionIncrements, 'next', 'stable'] as const;

export type VersionRequest =
	| { version: string }
	| { bump: SemanticVersionIncrement }
	| { bump: 'prerelease'; base: SemanticVersionIncrement; identifier: string }
	| { bump: 'next' | 'stable' };

const prereleaseIdentifierPattern = /^[A-Za-z][A-Za-z0-9-]*$/;
const increment = Schema.Literals(semanticVersionIncrements);
export const versionRequest = Schema.Union([
	strictStruct({ version: semVer }),
	strictStruct({ bump: increment }),
	strictStruct({
		bump: Schema.Literal('prerelease'),
		base: increment,
		identifier: Schema.String.check(matchesPattern(prereleaseIdentifierPattern)),
	}),
	strictStruct({ bump: Schema.Literals(['next', 'stable']) }),
]);
export const versionInput = Schema.Union([semVer, versionRequest]);

function parseSemanticVersionText(value: unknown): Effect.Effect<string, DomainError> {
	return Effect.fromResult(
		text(value).pipe(Result.flatMap(input => {
			const parsed = safeDecode(semVer, input);
			return parsed.success ? Result.succeed(parsed.data) : invalid('Invalid value format');
		})),
	);
}

export function parseVersionRequest(value: unknown): Effect.Effect<VersionRequest, DomainError> {
	return Effect.gen(function*() {
		if (typeof value === 'string') return { version: yield* parseSemanticVersionText(value) };
		const input = yield* Effect.fromResult(record(value));
		const allowed = input.version !== undefined
			? ['version']
			: input.bump === 'prerelease'
			? ['bump', 'base', 'identifier']
			: ['bump'];
		if (Object.keys(input).some(key => !allowed.includes(key))) return yield* precondition('Ambiguous version request');
		if (input.version !== undefined) return { version: yield* parseSemanticVersionText(input.version) };
		const bump = plainBumps.find(kind => kind === input.bump);
		if (bump) return { bump };
		const base = semanticVersionIncrements.find(kind => kind === input.base);
		if (input.bump === 'prerelease' && base) {
			const identifier = yield* Effect.fromResult(text(input.identifier));
			if (!prereleaseIdentifierPattern.test(identifier)) return yield* precondition('Invalid prerelease identifier');
			return { bump: 'prerelease', base, identifier };
		}
		return yield* precondition('Invalid version request');
	});
}
export function nextVersion(current: string, request: VersionRequest): Effect.Effect<string, DomainError> {
	return Effect.gen(function*() {
		const normalized = (yield* parseSemanticVersionText(current)).split('+')[0] ?? '';
		const split = normalized.indexOf('-');
		const core = split < 0 ? normalized : normalized.slice(0, split);
		const pre = split < 0 ? undefined : normalized.slice(split + 1);
		let target: string;
		if ('version' in request) target = yield* parseSemanticVersionText(request.version);
		else if (request.bump === 'stable') {
			if (!pre) return yield* precondition('A stable version requires a prerelease');
			target = core;
		} else if (request.bump === 'next') {
			if (!pre || !/\.\d+$/.test(pre)) return yield* precondition('Prerelease increment requires a numeric counter');
			target = `${core}-${pre.replace(/\d+$/, counter => String(BigInt(counter) + 1n))}`;
		} else {
			if (pre) return yield* precondition('Choose next, stable, or an explicit version for a prerelease');
			const values = core.split('.').map(BigInt);
			const kind = request.bump === 'prerelease' ? request.base : request.bump;
			const index = kind === 'major' ? 0 : kind === 'minor' ? 1 : 2;
			const value = values[index];
			if (value === undefined) return yield* precondition('Invalid version');
			values[index] = value + 1n;
			for (let i = index + 1; i < 3; i++) values[i] = 0n;
			target = values.join('.') + (request.bump === 'prerelease' ? `-${request.identifier}.1` : '');
		}
		if (compareVersions(target, normalized) <= 0) return yield* precondition('Target version must be newer');
		return target;
	});
}
