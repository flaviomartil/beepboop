import { Effect, Schema, SchemaRepresentation } from 'effect';
import { targetsSchema } from '@/discovery/domain/managers/targets.ts';
import { removedConfigurationKeys, renamedConfigurationKeys } from '@/domain/configuration/names.ts';
import { configurationSchemaUrl } from '@/domain/configuration/path.ts';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import { isRecord } from '@/kernel/collections/records.ts';
import type { ToolFailure } from '@/tooling/runtime.ts';
import { attempt, format, readText, refuse } from '@/tooling/runtime.ts';

export const schemaPath = new URL('../../../schemas/v1.json', import.meta.url).pathname;

export const renderedConfigurationSchema: Effect.Effect<string, ToolFailure> = Effect.gen(function*() {
	const { $schema, ...rest } = yield* attempt(() => jsonSchema(configurationSchema));
	const document = { $schema, $id: configurationSchemaUrl, ...rest };
	const source = `${JSON.stringify(withDeprecatedKeys(document), null, '\t')}\n`;
	return yield* format(schemaPath, source).pipe(
		Effect.catch(() => refuse('Cannot format the generated configuration schema')),
	);
});

export function assertCurrent(path: string): Effect.Effect<void, ToolFailure> {
	return Effect.gen(function*() {
		const current = yield* readText(path);
		if (current === undefined || current !== (yield* renderedConfigurationSchema)) {
			return yield* refuse(`The configuration schema is stale; run schema:generate: ${path}`);
		}
	});
}

export const targetsSchemaPath = new URL('../../../schemas/targets.v1.json', import.meta.url).pathname;
export const renderedTargetsSchema: Effect.Effect<string, ToolFailure> = Effect.gen(function*() {
	const { $schema, ...rest } = yield* attempt(() => jsonSchema(targetsSchema));
	return yield* format(
		targetsSchemaPath,
		`${JSON.stringify({ $schema, $id: 'https://beepboop.kjanat.dev/schema/targets.v1.json', ...rest }, null, '\t')}\n`,
	);
});
export const assertTargetsCurrent: Effect.Effect<void, ToolFailure> = Effect.gen(function*() {
	if ((yield* readText(targetsSchemaPath)) !== (yield* renderedTargetsSchema)) {
		return yield* refuse('The targets schema is stale; run schema:generate');
	}
});

function withDeprecatedKeys(node: unknown): unknown {
	if (Array.isArray(node)) return node.map(withDeprecatedKeys);
	if (!isRecord(node)) return node;
	const visited = Object.fromEntries(Object.entries(node).map(([key, value]) => [key, withDeprecatedKeys(value)]));
	const properties = visited.properties;
	if (!isRecord(properties)) return visited;
	const marked = Object.fromEntries(
		Object.entries(properties).map(([name, property]) => {
			const renamed = renamedConfigurationKeys.find(entry =>
				entry.key === name && Object.hasOwn(properties, entry.replacement)
			);
			const deprecated = renamed !== undefined || removedConfigurationKeys.includes(name);
			return [name, deprecated && isRecord(property) ? { ...property, deprecated: true } : property];
		}),
	);
	return { ...visited, properties: marked };
}

function jsonSchema(schema: Schema.Constraint) {
	const representation = SchemaRepresentation.toRepresentation(Schema.toEncoded(schema).ast);
	const document = SchemaRepresentation.toJsonSchemaDocument({
		...representation,
		representation: jsonValues(representation.representation),
		references: Object.fromEntries(
			Object.entries(representation.references).map(([key, value]) => [key, jsonValues(value)]),
		),
	});
	return {
		$schema: 'https://json-schema.org/draft/2020-12/schema',
		...document.schema,
		...(Object.keys(document.definitions).length ? { $defs: document.definitions } : {}),
	};
}

function jsonValues(original: SchemaRepresentation.Representation): SchemaRepresentation.Representation {
	const node = original;
	switch (node._tag) {
		case 'Undefined':
			return { ...node, _tag: 'Never' };
		case 'Union': {
			const types = node.types.filter(type => type._tag !== 'Undefined').map(jsonValues);
			const only = types[0];
			return types.length === 1 && only && !node.checks.length
				? only._tag === 'Reference'
					? only
					: { ...only, annotations: { ...('annotations' in only ? only.annotations : {}), ...node.annotations } }
				: { ...node, types };
		}
		case 'Objects':
			return {
				...node,
				propertySignatures: node.propertySignatures.map(property => ({ ...property, type: jsonValues(property.type) })),
				indexSignatures: node.indexSignatures.map(index => ({
					parameter: jsonValues(index.parameter),
					type: jsonValues(index.type),
				})),
			};
		case 'Arrays':
			return {
				...node,
				elements: node.elements.map(element => ({ ...element, type: jsonValues(element.type) })),
				rest: node.rest.map(jsonValues),
			};
		case 'Suspend':
			return { ...original, _tag: 'Suspend', checks: [], thunk: jsonValues(node.thunk) };
		default:
			return node;
	}
}
