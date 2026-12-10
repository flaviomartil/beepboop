import { Schema } from 'effect';
import { parsePresetReference } from '@/domain/preset.ts';
import { shaPattern } from '@/kernel/schema/ids.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mapped, matchesPattern, mutableRecord, mutableStruct } from '@/kernel/schema/structs.ts';

const sha1Hex = Schema.String.check(matchesPattern(shaPattern));
export const presetRevisionSchema = Schema.Union([
	mutableStruct({ kind: Schema.Literal('commit'), sha: sha1Hex }),
	mutableStruct({ kind: Schema.Literal('content-digest'), algorithm: Schema.Literal('SHA-1'), digest: sha1Hex }),
]);
export type PresetRevision = Decoded<typeof presetRevisionSchema>;
export type PresetRevisions = Record<string, PresetRevision>;

export function commitPresetRevision(sha: string): PresetRevision {
	return { kind: 'commit', sha };
}
export function contentDigestPresetRevision(digest: string): PresetRevision {
	return { kind: 'content-digest', algorithm: 'SHA-1', digest };
}
export function presetRevisionText(revision: PresetRevision): string {
	return revision.kind === 'commit' ? revision.sha : revision.digest;
}
export function presetRevisionTexts(revisions: PresetRevisions): Record<string, string> {
	return Object.fromEntries(
		Object.entries(revisions).map(([reference, revision]) => [reference, presetRevisionText(revision)]),
	);
}

function storedRevision(reference: string, stored: PresetRevision | string): PresetRevision {
	if (typeof stored !== 'string') return stored;
	return parsePresetReference(reference)?.kind === 'builtin'
		? contentDigestPresetRevision(stored)
		: commitPresetRevision(stored);
}

export const storedPresetRevisions = mapped(
	mutableRecord(Schema.String, Schema.Union([presetRevisionSchema, Schema.String])),
	mutableRecord(Schema.String, presetRevisionSchema),
	stored =>
		Object.fromEntries(
			Object.entries(stored).map(([reference, revision]) => [reference, storedRevision(reference, revision)]),
		),
	revisions => revisions,
);
