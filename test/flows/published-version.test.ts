import { expect, test } from 'bun:test';
import { publishedVersion } from '@/domain/package-identity.ts';

test('GoReleaser publishes a v-prefixed tag version and other managers publish the version itself', () => {
	expect(publishedVersion('goreleaser', '1.2.3')).toBe('v1.2.3');
	expect(publishedVersion('goreleaser', 'v1.2.3')).toBe('v1.2.3');
	expect(publishedVersion('npm', '1.2.3')).toBe('1.2.3');
});
