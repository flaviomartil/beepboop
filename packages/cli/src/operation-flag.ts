import { arg, flag } from '@kjanat/dreamcli';
import type { Operation } from '@/domain/release-operation.ts';
import { parseOperation } from '@/domain/release-operation.ts';

function operationFrom(raw: unknown): Operation {
	const operation = typeof raw === 'string' ? parseOperation(raw) : undefined;
	if (operation === undefined) {
		throw new Error(`Expected prepare, release or a configured operation name, got ${String(raw)}`);
	}
	return operation;
}

export const operationFlag = flag.custom(operationFrom);
export const operationArg = arg.custom(operationFrom);
