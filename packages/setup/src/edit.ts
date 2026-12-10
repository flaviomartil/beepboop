import { Schema } from 'effect';
import { setupChoicesLegacyCodec } from '@/domain/setup-choices-and-requests.ts';
import type { Encoded } from '@/kernel/schema/structs.ts';
import { decodeSync, encodeSync, mutableStruct } from '@/kernel/schema/structs.ts';
import type { SetupEdit } from '@/setup/types.ts';

const storedSetupEditSchema = mutableStruct({
	repositoryId: Schema.Finite,
	number: Schema.Finite,
	head: Schema.String,
	body: Schema.String,
	choices: setupChoicesLegacyCodec,
	due: Schema.Finite,
});

export function decodeSetupEditV1(value: unknown): SetupEdit {
	return decodeSync(storedSetupEditSchema, value);
}
export function encodeSetupEditForStorage(edit: SetupEdit): Encoded<typeof storedSetupEditSchema> {
	return encodeSync(storedSetupEditSchema, edit);
}
