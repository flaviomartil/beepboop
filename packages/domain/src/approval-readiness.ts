import { Schema } from 'effect';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray, strictStruct } from '@/kernel/schema/structs.ts';

export const approvalReadinessFields = {
	problems: mutableArray(Schema.String),
	blocked: mutableArray(Schema.String),
};
export const approvalReadinessSchema = strictStruct(approvalReadinessFields);
export type ApprovalReadiness = Decoded<typeof approvalReadinessSchema>;
