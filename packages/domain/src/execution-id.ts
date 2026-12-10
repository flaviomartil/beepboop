import { Schema } from 'effect';

export const executionIdentifier = Schema.String.check(Schema.isMinLength(1)).pipe(Schema.brand('ExecutionId'));
export type ExecutionId = typeof executionIdentifier.Type;
