import { Schema } from 'effect';
import type { AutoMergeMethod, VersionLanding } from '@/domain/setup-terms.ts';
import { autoMergeMethods } from '@/domain/setup-terms.ts';
import { mutableStruct } from '@/kernel/schema/structs.ts';

export type AutoMerge =
	| { method: AutoMergeMethod; state: 'enabled' }
	| { method: AutoMergeMethod; state: 'refused'; note: string };
export type PreparationResult =
	| { kind: 'pull-request'; url: string; head: string; autoMerge?: AutoMerge }
	| { kind: 'commit'; url: string; head: string };
export const versionLandingOfPreparationResult = {
	'pull-request': 'via-version-pr',
	commit: 'via-direct-commit',
} as const satisfies Record<PreparationResult['kind'], VersionLanding>;

const autoMergeMethod = Schema.Literals(autoMergeMethods);
export const autoMergeSchema = Schema.Union([
	mutableStruct({ method: autoMergeMethod, state: Schema.Literal('enabled') }),
	mutableStruct({ method: autoMergeMethod, state: Schema.Literal('refused'), note: Schema.String }),
]);
export const preparationResultSchema: Schema.Codec<PreparationResult, unknown> = Schema.Union([
	mutableStruct({
		kind: Schema.Literal('pull-request'),
		url: Schema.String,
		head: Schema.String,
		autoMerge: Schema.optional(autoMergeSchema),
	}),
	mutableStruct({ kind: Schema.Literal('commit'), url: Schema.String, head: Schema.String }),
]);
