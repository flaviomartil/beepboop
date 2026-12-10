import { expect, test } from 'bun:test';
import { Schema } from 'effect';
import { parse } from 'yaml';
import { decodeSync, looseStruct, mutableArray, mutableRecord } from '@/kernel/schema/structs.ts';

const actionDefinition = looseStruct({
	inputs: mutableRecord(Schema.String, looseStruct({ default: Schema.optional(Schema.String) })),
	outputs: mutableRecord(Schema.String, looseStruct({ value: Schema.String })),
	runs: looseStruct({
		steps: mutableArray(looseStruct({
			id: Schema.optional(Schema.String),
			uses: Schema.optional(Schema.String),
			run: Schema.optional(Schema.String),
			with: Schema.optional(mutableRecord(Schema.String, Schema.String)),
		})),
	}),
});

async function action(name: string) {
	const text = await Bun.file(new URL(`../../packages/actions/actions/${name}/action.yml`, import.meta.url)).text();
	return decodeSync(actionDefinition, parse(text));
}

test('the deprecated release action warns and hands every input to the start action', async () => {
	const deprecated = await action('release');
	const start = await action('start');
	expect(Object.keys(deprecated.inputs)).toEqual(Object.keys(start.inputs));
	expect(Object.keys(deprecated.inputs).map(name => deprecated.inputs[name]?.default)).toEqual(
		Object.keys(start.inputs).map(name => start.inputs[name]?.default),
	);
	expect(Object.keys(deprecated.outputs)).toEqual(Object.keys(start.outputs));
	const [warning, delegated] = deprecated.runs.steps;
	expect(warning?.run).toContain(
		'::warning::kjanat/beepboop/actions/release is deprecated; use kjanat/beepboop/actions/start',
	);
	expect(delegated?.uses).toBe('$/packages/actions/actions/start');
	expect(delegated?.with).toEqual(
		Object.fromEntries(Object.keys(start.inputs).map(name => [name, `\${{ inputs.${name} }}`])),
	);
	expect(deprecated.outputs['result']?.value).toBe(`\${{ steps.${delegated?.id}.outputs.result }}`);
});
