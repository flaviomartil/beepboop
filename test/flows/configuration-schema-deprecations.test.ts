import { expect, test } from 'bun:test';
import { Effect } from 'effect';
import { removedConfigurationKeys, renamedConfigurationKeys } from '@/domain/configuration/names.ts';
import { isRecord } from '@/kernel/collections/records.ts';
import { renderedConfigurationSchema } from '@/tooling/schema/render.ts';

function deprecatedProperties(node: unknown): [string, boolean][] {
	if (Array.isArray(node)) return node.flatMap(deprecatedProperties);
	if (!isRecord(node)) return [];
	const own = isRecord(node.properties)
		? Object.entries(node.properties).flatMap(([name, property]): [string, boolean][] => {
			if (!isRecord(property) || property.deprecated !== true) return [];
			if (removedConfigurationKeys.includes(name)) return [[name, true]];
			const replacement = renamedConfigurationKeys.find(entry => entry.key === name)?.replacement;
			return [[name, replacement !== undefined && isRecord(node.properties) && replacement in node.properties]];
		})
		: [];
	return [...own, ...Object.values(node).flatMap(deprecatedProperties)];
}

test('the configuration schema marks each earlier key name deprecated next to its replacement, and each removed key', async () => {
	const schema: unknown = JSON.parse(await Effect.runPromise(renderedConfigurationSchema));
	const marked = deprecatedProperties(schema);
	expect(marked.every(([, replaced]) => replaced)).toBe(true);
	expect([...new Set(marked.map(([name]) => name))].sort()).toEqual(
		[...new Set([...renamedConfigurationKeys.map(entry => entry.key), ...removedConfigurationKeys])].sort(),
	);
});
