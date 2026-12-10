import { Effect, Schema } from 'effect';
import { inputSchema, nameSchema, outputSchema, platformSchema } from '@/domain/outputs.ts';
import { versionInput } from '@/domain/version-request.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray, mutableStruct, strictStruct } from '@/kernel/schema/structs.ts';

export const plannedOperation = strictStruct({
	id: nameSchema,
	group: nameSchema,
	needs: mutableArray(nameSchema).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
	platform: Schema.optional(platformSchema),
	inputs: mutableArray(inputSchema).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
	outputs: mutableArray(outputSchema).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
});
export const plannedGroup = mutableStruct({
	id: Schema.String,
	packages: mutableArray(Schema.String),
	version: Schema.String,
});
export type PlannedGroup = Decoded<typeof plannedGroup>;
export const releaseSetRequest = strictStruct({
	groups: mutableArray(strictStruct({
		id: nameSchema,
		packages: mutableArray(Schema.String.check(Schema.isMinLength(1))).check(Schema.isMinLength(1)),
		version: versionInput,
	})).check(Schema.isMinLength(1)),
	operations: mutableArray(plannedOperation).check(Schema.isMaxLength(100)).pipe(
		Schema.withDecodingDefault(Effect.succeed([])),
	),
});
