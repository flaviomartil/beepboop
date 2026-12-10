import type { Schema } from 'effect';
import { Effect, Result } from 'effect';
import { builtinPreset } from '@/domain/configuration/builtin-presets.ts';
import {
	previousObservedReleaseWorkflowName,
	renamedObservedReleaseWorkflow,
} from '@/domain/configuration/legacy-names.ts';
import type { DeprecatedKey } from '@/domain/configuration/names.ts';
import { deprecatedKeyMessage, deprecatedKeys, readableConfiguration } from '@/domain/configuration/names.ts';
import { configurationPath } from '@/domain/configuration/path.ts';
import type { Configuration } from '@/domain/configuration/schema.ts';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import { invalid, record, strings } from '@/domain/parsing/schema-result.ts';
import type { PublicRepositoryJsonFile } from '@/domain/preset.ts';
import { parsePresetReference, presetFile } from '@/domain/preset.ts';
import type { PresetRevision, PresetRevisions } from '@/domain/preset-revision.ts';
import { commitPresetRevision, contentDigestPresetRevision } from '@/domain/preset-revision.ts';
import type { Diagnostic } from '@/domain/problems/diagnostics.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { operationInput } from '@/domain/workflow-inputs.ts';
import { isRecord } from '@/kernel/collections/records.ts';
import { shaPattern } from '@/kernel/schema/ids.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';

type Invalid = DomainError | Schema.SchemaError;

export function parseRepositoryConfiguration(value: unknown): Result.Result<Configuration, Schema.SchemaError> {
	const decoded = safeDecode(configurationSchema, value);
	return decoded.success ? Result.succeed(decoded.data) : Result.fail(decoded.error);
}
export function mergeConfiguration(
	base: Record<string, unknown>,
	override: Record<string, unknown>,
): Result.Result<Record<string, unknown>, DomainError> {
	return Result.gen(function*() {
		const result = { ...base };
		if (typeof base.file === 'string' && typeof override.file === 'string' && base.file !== override.file) {
			// Generated phase inputs belong to the old shared workflow, including when inherited from a preset.
			// Keep other inherited inputs and allow an explicitly supplied phase input to override this cleanup.
			const inputs = record(base.inputs);
			if (Result.isSuccess(inputs) && Object.hasOwn(inputs.success, operationInput)) {
				const { [operationInput]: _operation, ...userInputs } = inputs.success;
				result.inputs = userInputs;
			}
		}
		for (const [key, value] of Object.entries(override)) {
			if (['__proto__', 'constructor', 'prototype'].includes(key)) {
				return yield* invalid('Invalid configuration key');
			}
			const prior = result[key];
			result[key] = value
					&& typeof value === 'object'
					&& !Array.isArray(value)
					&& prior
					&& typeof prior === 'object'
					&& !Array.isArray(prior)
				? yield* mergeConfiguration(
					Object.fromEntries(Object.entries(prior)),
					Object.fromEntries(Object.entries(value)),
				)
				: value;
		}
		return result;
	});
}
export interface LoadedPreset {
	readonly value: unknown;
	readonly sha: string;
}
export type PresetLoader = (file: PublicRepositoryJsonFile) => Effect.Effect<LoadedPreset | undefined, DomainError>;
export type ConfigurationOrigin = { kind: 'repository' } | { kind: 'preset'; reference: string };
export type DeprecatedKeyUse = DeprecatedKey & { readonly origin: ConfigurationOrigin };
export interface ResolvedConfiguration {
	configuration: Configuration;
	presetShas: PresetRevisions;
	deprecatedKeys: DeprecatedKeyUse[];
}
interface ConfigurationLayer {
	readonly data: Record<string, unknown>;
	readonly origin: ConfigurationOrigin;
	readonly presets: readonly ConfigurationLayer[];
}

function collectWorkflowNames(data: Record<string, unknown>, namesByStream: Map<string, Set<string>>) {
	if (!isRecord(data.streams)) return;
	for (const [stream, value] of Object.entries(data.streams)) {
		if (!isRecord(value) || !isRecord(value.workflows)) continue;
		const names = namesByStream.get(stream) ?? new Set<string>();
		for (const name of Object.keys(value.workflows)) names.add(name);
		namesByStream.set(stream, names);
	}
}
export function deprecatedKeyDiagnostics(uses: readonly DeprecatedKeyUse[]): Diagnostic[] {
	return uses.map(use => {
		const path = use.origin.kind === 'repository' ? configurationPath : use.origin.reference;
		const place = use.origin.kind === 'repository' ? configurationPath : `Preset ${use.origin.reference}`;
		return {
			code: 'deprecated-key',
			severity: 'warning',
			subject: { kind: 'file', path },
			message: deprecatedKeyMessage(place, use),
		};
	});
}

export function resolveConfiguration(
	value: unknown,
	load: PresetLoader,
): Effect.Effect<ResolvedConfiguration, Invalid> {
	const presetShas: PresetRevisions = {};
	const cache = new Map<string, { readonly value: unknown; readonly revision: PresetRevision }>();
	const published = (file: PublicRepositoryJsonFile) =>
		load(file).pipe(
			Effect.filterOrFail(
				(found): found is LoadedPreset => found !== undefined,
				() => precondition('Preset missing'),
			),
		);
	return Effect.gen(function*() {
		const namesByStream = new Map<string, Set<string>>();
		const visit = Effect.fnUntraced(
			function*(raw: unknown, stack: string[]): Effect.fn.Return<ConfigurationLayer, DomainError> {
				if (stack.length > 16) return yield* precondition('Preset nesting limit exceeded');
				const reference = stack.at(-1);
				const origin: ConfigurationOrigin = reference === undefined
					? { kind: 'repository' }
					: { kind: 'preset', reference };
				const data = yield* Effect.fromResult(record(raw));
				collectWorkflowNames(data, namesByStream);
				const presets: ConfigurationLayer[] = [];
				for (const reference of yield* Effect.fromResult(strings(data.extends ?? []))) {
					const parsed = parsePresetReference(reference);
					if (!parsed) return yield* precondition('Invalid preset reference');
					if (stack.includes(reference)) {
						return yield* precondition(`Preset cycle: ${[...stack, reference].join(' -> ')}`);
					}
					const loaded = cache.get(reference) ?? (parsed.kind === 'builtin'
						? yield* builtinPreset(parsed.preset).pipe(
							Effect.map(({ value, digest }) => ({ value, revision: contentDigestPresetRevision(digest) })),
						)
						: yield* published(presetFile(parsed)).pipe(
							Effect.map(({ value, sha }) => ({ value, revision: commitPresetRevision(sha) })),
						));
					cache.set(reference, loaded);
					if (loaded.revision.kind === 'commit' && !shaPattern.test(loaded.revision.sha)) {
						return yield* precondition('Preset must resolve to a commit');
					}
					presetShas[reference] = loaded.revision;
					presets.push(yield* visit(loaded.value, [...stack, reference]));
				}
				return { data, origin, presets };
			},
		);

		const layers = yield* visit(value, []);
		const observedNames = new Map<string, string>();
		for (const [stream, workflows] of namesByStream) {
			if (workflows.has(previousObservedReleaseWorkflowName)) {
				observedNames.set(stream, renamedObservedReleaseWorkflow(name => workflows.has(name)));
			}
		}
		const deprecated: DeprecatedKeyUse[] = [];
		const resolveLayer = (
			{ data, origin, presets }: ConfigurationLayer,
		): Result.Result<Record<string, unknown>, DomainError> =>
			Result.gen(function*() {
				deprecated.push(...deprecatedKeys(data, observedNames).map(key => ({ ...key, origin })));
				let resolved: Record<string, unknown> = {};
				for (const preset of presets) resolved = yield* mergeConfiguration(resolved, yield* resolveLayer(preset));
				const readable = yield* record(readableConfiguration(data, observedNames));
				return yield* mergeConfiguration(resolved, readable);
			});
		const merged = yield* Effect.fromResult(resolveLayer(layers));
		const configuration = yield* Effect.fromResult(parseRepositoryConfiguration(merged));
		// Record which binding came from workflows.release without exposing the marker in repository config.
		for (const [name, stream] of Object.entries(configuration.streams)) {
			const legacyReleaseWorkflow = observedNames.get(name);
			if (legacyReleaseWorkflow && Object.hasOwn(stream.workflows, legacyReleaseWorkflow)) {
				stream.legacyReleaseWorkflow = legacyReleaseWorkflow;
			}
		}
		return { configuration, presetShas, deprecatedKeys: deprecated };
	});
}
