import { expect, test } from 'bun:test';
import { dependencyStages } from '@/kernel/collections/dependency-stages.ts';

test('dependency stages order each id after the ids it needs', () => {
	expect(dependencyStages(['app', 'core', 'cli', 'core'], { app: ['core'], cli: ['app', 'core'] })).toEqual([
		['core'],
		['app'],
		['cli'],
	]);
});

test('a need outside the listed ids does not hold an id back', () => {
	expect(dependencyStages(['app'], { app: ['external'] })).toEqual([['app']]);
});

test('ids that need each other share the last stage', () => {
	expect(dependencyStages(['base', 'a', 'b'], { a: ['b', 'base'], b: ['a'] })).toEqual([['base'], ['a', 'b']]);
});
