import { expect, expectTypeOf, test } from 'bun:test';
import type { ConfiguredOperation, Operation, ReservedOperation } from '@/domain/release-operation.ts';
import { operationName, prepareOperation, releaseOperation } from '@/domain/release-operation.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';

test('an operation name is a reserved operation or a configured identifier', () => {
	expectTypeOf<ReservedOperation>().toEqualTypeOf<'prepare' | 'release'>();
	expectTypeOf<Operation>().toEqualTypeOf<ReservedOperation | ConfiguredOperation>();
	expectTypeOf<string>().not.toExtend<Operation>();
	expectTypeOf(decodeSync(operationName, 'docs')).toEqualTypeOf<Operation>();
	const decoded: readonly string[] = [prepareOperation, releaseOperation, 'docs-site'].map(name =>
		decodeSync(operationName, name)
	);
	expect(decoded).toEqual([
		'prepare',
		'release',
		'docs-site',
	]);
	expect(() => decodeSync(operationName, 'not an identifier')).toThrow();
});
