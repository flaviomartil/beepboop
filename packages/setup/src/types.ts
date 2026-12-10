import { Schema } from 'effect';
import { binaryBuild, binaryTargets } from '@/domain/binary-platforms.ts';
import { reservedOperations } from '@/domain/release-operation.ts';
import type { StartOrigin } from '@/domain/release-start.ts';
import { configurableStarts, startOriginSchema } from '@/domain/release-start.ts';
import type { SetupChoices } from '@/domain/setup-choices-and-requests.ts';
import {
	existingTriggersOfLegacyTriggers,
	existingTriggersSchema,
	legacyApprovalPolicies,
	legacyVersionings,
	legacyVersionLandingSchema,
	legacyWorkflowTriggers,
	publishWhenOfLegacyApproval,
	publishWhenSchema,
	versionLandingOfLegacyBump,
	versionLandingSchema,
	versionPrMergeSchema,
	versionScopeOfLegacyVersioning,
	versionScopeSchema,
} from '@/domain/setup-terms.ts';
import { streamNameSchema } from '@/domain/stream-name.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mapped, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';

export type SetupWorkflow = NonNullable<SetupChoices['streams'][number]['release']>;
export type SetupPreparationWorkflow = NonNullable<SetupChoices['streams'][number]['prepare']>;
export type SetupOperation = NonNullable<SetupChoices['streams'][number]['operations']>[number];

const binaryTarget = Schema.Literals(binaryTargets);
const reservedOperation = Schema.Literals(reservedOperations);
export const setupOptionSchema = Schema.Union([
	mutableStruct({ kind: Schema.Literal('package'), stream: streamNameSchema, package: Schema.String }),
	mutableStruct({
		kind: Schema.Literal('workflow'),
		stream: streamNameSchema,
		operation: reservedOperation,
		file: Schema.String,
		job: Schema.optional(Schema.String),
	}),
	mutableStruct({ kind: Schema.Literal('versionScope'), stream: streamNameSchema, value: versionScopeSchema }),
	mutableStruct({ kind: Schema.Literal('publishWhen'), stream: streamNameSchema, value: publishWhenSchema }),
	mutableStruct({
		kind: Schema.Literal('startFrom'),
		stream: streamNameSchema,
		value: Schema.Literals(configurableStarts),
	}),
	mutableStruct({ kind: Schema.Literal('versionLands'), stream: streamNameSchema, value: versionLandingSchema }),
	mutableStruct({ kind: Schema.Literal('versionPrMerge'), stream: streamNameSchema, value: versionPrMergeSchema }),
	mutableStruct({
		kind: Schema.Literal('existingTriggers'),
		stream: streamNameSchema,
		operation: reservedOperation,
		value: existingTriggersSchema,
	}),
	mutableStruct({
		kind: Schema.Literal('binary'),
		stream: streamNameSchema,
		build: binaryBuild,
		targets: mutableArray(binaryTarget),
	}),
	mutableStruct({ kind: Schema.Literal('target'), stream: streamNameSchema, target: binaryTarget }),
]);
export type SetupOption = Decoded<typeof setupOptionSchema>;
const legacySetupOptionSchema = Schema.Union([
	mutableStruct({
		kind: Schema.Literal('versioning'),
		stream: streamNameSchema,
		value: Schema.Literals(legacyVersionings),
	}),
	mutableStruct({
		kind: Schema.Literal('approval'),
		stream: streamNameSchema,
		value: Schema.Literals(legacyApprovalPolicies),
	}),
	mutableStruct({ kind: Schema.Literal('start'), stream: streamNameSchema, value: startOriginSchema }),
	mutableStruct({ kind: Schema.Literal('bump'), stream: streamNameSchema, value: legacyVersionLandingSchema }),
	mutableStruct({
		kind: Schema.Literal('triggers'),
		stream: streamNameSchema,
		operation: reservedOperation,
		value: Schema.Literals(legacyWorkflowTriggers),
	}),
	mutableStruct({ kind: Schema.Literal('required'), stream: Schema.String, package: Schema.String }),
]);
type LegacySetupOption = Decoded<typeof legacySetupOptionSchema>;
const isSetupOption = Schema.is(Schema.toType(setupOptionSchema));
function configurableStartOf(origin: StartOrigin) {
	return configurableStarts.find(start => start === origin);
}
function upgradedSetupOptions(option: SetupOption | LegacySetupOption): SetupOption[] {
	if (isSetupOption(option)) return [option];
	switch (option.kind) {
		case 'versioning':
			return [{ kind: 'versionScope', stream: option.stream, value: versionScopeOfLegacyVersioning[option.value] }];
		case 'approval':
			return [{ kind: 'publishWhen', stream: option.stream, value: publishWhenOfLegacyApproval[option.value] }];
		case 'start': {
			const value = configurableStartOf(option.value);
			return value ? [{ kind: 'startFrom', stream: option.stream, value }] : [];
		}
		case 'bump':
			return [{ kind: 'versionLands', stream: option.stream, value: versionLandingOfLegacyBump[option.value] }];
		case 'triggers':
			return [{
				kind: 'existingTriggers',
				stream: option.stream,
				operation: option.operation,
				value: existingTriggersOfLegacyTriggers[option.value],
			}];
		case 'required':
			return [];
	}
}
export const savedSetupOptionsCodec = mapped(
	mutableArray(Schema.Union([setupOptionSchema, legacySetupOptionSchema])),
	Schema.toType(mutableArray(setupOptionSchema)),
	options => options.flatMap(upgradedSetupOptions),
	options => options,
);
export interface SetupEdit {
	repositoryId: number;
	number: number;
	head: string;
	body: string;
	choices: SetupChoices;
	due: number;
}
