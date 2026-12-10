import { expect, test } from 'bun:test';
import { storedDiagnosticCode } from '@/domain/problems/diagnostics.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';
import { storedDiagnostic } from '@/persistence/codecs/v1.ts';

test('a stored diagnostic keeps a known code and marks a retired one legacy', () => {
	expect(storedDiagnosticCode('license-missing')).toBe('license-missing');
	expect(storedDiagnosticCode('retired-code')).toBe('legacy');
	expect(decodeSync(storedDiagnostic, { code: 'retired-code', severity: 'warning', message: 'Old finding' })).toEqual({
		code: 'legacy',
		severity: 'warning',
		message: 'Old finding',
	});
});
