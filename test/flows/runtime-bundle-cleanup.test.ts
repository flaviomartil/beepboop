import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { removeRuntimeBundlesOfEndedProcesses } from '@root/test/support/actions.ts';

test('a test process removes the runtime bundles that ended test processes left behind', () => {
	const directory = mkdtempSync(join(tmpdir(), 'runtime-bundle-cleanup-'));
	try {
		const ended = Bun.spawnSync(['true']).pid;
		for (const name of [`beepboop-runtime-bundle-${ended}`, `beepboop-runtime-bundle-${process.pid}`, 'unrelated']) {
			mkdirSync(join(directory, name));
		}
		removeRuntimeBundlesOfEndedProcesses(directory);
		expect(readdirSync(directory).sort()).toEqual([`beepboop-runtime-bundle-${process.pid}`, 'unrelated']);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
});
