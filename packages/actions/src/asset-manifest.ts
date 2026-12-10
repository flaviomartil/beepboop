import { basename, extname } from 'node:path';
import { parse } from 'csv-parse/sync';
import { Effect, Schema } from 'effect';
import { runWarning } from '@/host/workflow-commands.ts';
import { decodeSync, matchesPattern, mutableArray, refined, strictStruct } from '@/kernel/schema/structs.ts';

export const assetManifestFormats = ['auto', 'nl-sv', 'csv', 'tsv', 'json', 'ndjson'] as const;
export type AssetManifestFormat = (typeof assetManifestFormats)[number];
type RecordFormat = Exclude<AssetManifestFormat, 'auto'>;

export function assetManifestFormat(value: string | undefined): AssetManifestFormat {
	if (value === undefined || value === '') return 'auto';
	const format = assetManifestFormats.find(candidate => candidate === value);
	if (format === undefined) throw new Error(`Unknown asset manifest format: ${value}`);
	return format;
}

const nonblank = refined(
	Schema.String,
	value => value.trim().length > 0 && !value.includes('\0'),
	'Expected nonblank text',
);
const filename = refined(
	nonblank,
	value => !/[\\/]/.test(value) && value !== '.' && value !== '..',
	'Expected a filename',
);
const entry = strictStruct({
	asset: nonblank,
	sha256: Schema.optionalKey(Schema.String.check(matchesPattern(/^(?:sha256:)?[a-f\d]{64}$/i))),
	label: Schema.optionalKey(nonblank),
	displayname: Schema.optionalKey(nonblank),
	name: Schema.optionalKey(filename),
});
const manifest = mutableArray(entry).check(Schema.isMinLength(1));
export interface AssetManifestEntry {
	readonly asset: string;
	readonly sha256?: string;
	readonly label?: string;
	readonly name?: string;
}

const columns = ['asset', 'sha256', 'label', 'name'];
const deprecatedLabelColumn = 'displayname';

function delimited(input: string, delimiter: string) {
	const rows = parse(input, { delimiter, skip_empty_lines: true, relax_column_count: true });
	const first = rows[0] ?? [];
	let keys = columns;
	const known = (key: string) => columns.includes(key) || key === deprecatedLabelColumn;
	if (first.includes('asset') && (first[0] === 'asset' || first.every(known))) {
		const unknown = first.find(key => !known(key));
		if (unknown !== undefined) throw new Error(`Unknown asset manifest column: ${unknown}`);
		if (new Set(first).size !== first.length) throw new Error('Asset manifest has duplicate column names');
		keys = first;
		rows.shift();
	}
	return rows.map((row, index) => {
		if (row.length > keys.length) throw new Error(`Too many fields in asset manifest record ${index + 1}`);
		return Object.fromEntries(row.flatMap((value, i) => value === '' ? [] : [[keys[i], value]]));
	});
}

function records(input: string, format: RecordFormat): unknown {
	switch (format) {
		case 'csv':
		case 'tsv':
			return delimited(input, format === 'csv' ? ',' : '\t');
		case 'json':
			return JSON.parse(input);
		case 'ndjson':
			return input.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line));
		case 'nl-sv':
			return input.split(/\r?\n/).filter(line => line.trim()).map(asset => ({ asset }));
	}
}

function detectFormat(input: string, manifestPath: string): RecordFormat {
	const extension = extname(manifestPath).slice(1).toLowerCase();
	const named = assetManifestFormats.find(format => format !== 'auto' && format === extension);
	if (named !== undefined && named !== 'auto') return named;
	if (extension === 'jsonl') return 'ndjson';

	const text = input.trimStart();
	if (text.startsWith('[')) return 'json';
	if (text.startsWith('{')) return 'ndjson';

	// A delimiter inside a quoted filename belongs to the field.
	const delimiter = text.replace(/"(?:[^"]|"")*"/g, '').match(/[,\t]/)?.[0];
	if (delimiter === '\t') return 'tsv';
	if (delimiter === ',' || /^"/m.test(text)) return 'csv';
	return 'nl-sv';
}

export function parseAssetManifest(
	input: string,
	format: AssetManifestFormat = 'auto',
	manifestPath = '',
): AssetManifestEntry[] {
	const source = input.replace(/^\uFEFF/, '');
	const entries = decodeSync(
		manifest,
		records(source, format === 'auto' ? detectFormat(source, manifestPath) : format),
	);
	const names = new Set<string>();
	const parsed: AssetManifestEntry[] = [];
	for (const item of entries) {
		const name = decodeSync(filename, item.name ?? basename(item.asset));
		if (names.has(name)) throw new Error(`Duplicate release asset name: ${name}`);
		names.add(name);
		if (item.displayname !== undefined) {
			if (item.label !== undefined) throw new Error(`Set either label or ${deprecatedLabelColumn} for ${item.asset}`);
			Effect.runSync(runWarning(`The asset manifest field ${deprecatedLabelColumn} is deprecated; use label`));
		}
		const label = item.label ?? item.displayname;
		parsed.push({
			asset: item.asset,
			...(item.sha256 === undefined ? {} : { sha256: item.sha256.toLowerCase().replace(/^sha256:/, '') }),
			...(label === undefined ? {} : { label }),
			...(item.name === undefined ? {} : { name: item.name }),
		});
	}
	return parsed;
}
