import { expect, test } from 'bun:test';
import { gitFileModeOf, isGitFileMode } from '@/domain/git-file-modes.ts';

test('a file with any execute bit maps to the executable Git mode', () => {
	expect(gitFileModeOf(0o100644)).toBe('100644');
	expect(gitFileModeOf(0o100755)).toBe('100755');
	expect(gitFileModeOf(0o100744)).toBe('100755');
	expect(isGitFileMode('100755')).toBe(true);
	expect(isGitFileMode('120000')).toBe(false);
});
