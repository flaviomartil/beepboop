import type { ExecutionId } from '@/domain/execution-id.ts';
import { executionIdentifier } from '@/domain/execution-id.ts';
import type { Operation } from '@/domain/release-operation.ts';
import { parseOperation } from '@/domain/release-operation.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';

export function executionIdOf(text: string): ExecutionId {
	return decodeSync(executionIdentifier, text);
}

export function operationOf(name: string): Operation {
	const operation = parseOperation(name);
	if (!operation) throw new Error(`Not an operation name: ${name}`);
	return operation;
}
