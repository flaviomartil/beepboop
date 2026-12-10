import { expect, test } from 'bun:test';
import { Option } from 'effect';
import { configurationSchema } from '@/domain/configuration/schema.ts';
import { validDistributionPath } from '@/domain/distribution-validation.ts';
import { parseWatchedPackage } from '@/domain/watched-registries.ts';
import { botIdentityOf, botLogin, parseBotIdentity } from '@/github/bot-identity.ts';
import { repositoryRelativePath } from '@/kernel/path/relative-path.ts';
import { safeDecode } from '@/kernel/schema/structs.ts';

test('a watched package names a known registry and a package', () => {
	expect(parseWatchedPackage('jsr:@scope/name')).toEqual({ registry: 'jsr', name: '@scope/name' });
	expect(parseWatchedPackage('npm:a:b')).toEqual({ registry: 'npm', name: 'a:b' });
	for (const source of ['npmx', 'npm:', ':svgo', 'pypi:svgo', '']) expect(parseWatchedPackage(source)).toBeUndefined();
});

test('distribution paths stay outside Git metadata and workflows', () => {
	for (const path of ['dist/cli.js', '.github/action.yml', 'a/.gitignore']) {
		expect(validDistributionPath(path)).toBe(true);
	}
	for (
		const path of [
			'',
			'/etc/passwd',
			'a\\b',
			'a\0b',
			'a//b',
			'./a',
			'a/../b',
			'.Git/config',
			'.github',
			'.GitHub/Workflows',
			'.github/workflows/release.yml',
		]
	) expect(validDistributionPath(path)).toBe(false);
});

test('version files, WinGet configuration and distribution files share one repository-relative path rule', () => {
	for (const path of ['package.json', 'winget/widget.json', '.github/version.txt', 'a/.gitignore']) {
		expect(repositoryRelativePath(path)).toBe(true);
	}
	for (const path of ['', '/abs', 'C:/x', 'a\\b', 'a\0b', 'a//b', './a', 'a/./b', 'a/../b', '.git/config', '.GIT/x']) {
		expect(repositoryRelativePath(path)).toBe(false);
	}
	const versionFile = (path: string) =>
		safeDecode(configurationSchema, {
			streams: { main: { versionFiles: [{ path, format: 'json', key: ['version'] }] } },
		})
			.success;
	expect([versionFile('package.json'), versionFile('.GIT/package.json')]).toEqual([true, false]);
	const winget = (config: string) => safeDecode(configurationSchema, { winget: { config } }).success;
	expect([winget('winget/widget.json'), winget('winget/./widget.json'), winget('.git/widget.json')]).toEqual([
		true,
		false,
		false,
	]);
});

test('a bot identity carries the noreply address of its login and ID', () => {
	expect(botLogin('beepboop-app')).toEqual(Option.some('beepboop-app[bot]'));
	expect(botLogin('Beepboop')).toEqual(Option.none());
	const identity = botIdentityOf('beepboop-app[bot]', 42);
	expect(identity.email).toBe('42+beepboop-app[bot]@users.noreply.github.com');
	expect(parseBotIdentity(identity)).toEqual(Option.some(identity));
	for (
		const claimed of [
			{ ...identity, email: '43+beepboop-app[bot]@users.noreply.github.com' },
			{ ...identity, login: 'beepboop-app' },
			{ ...identity, id: 0 },
			{ ...identity, id: 1.5 },
			undefined,
		]
	) expect(parseBotIdentity(claimed)).toEqual(Option.none());
});
