import { expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MemoryStorage } from '@root/test/support/do-storage.ts';
import { withEnvironment } from '@root/test/support/process.ts';
import { startTrace, testFile } from '@root/test/support/storage-trace.ts';
import { cliToken } from '@/auth/session-secrets.ts';

const root = new URL('../../', import.meta.url).pathname;
const traceFile = 'test-flows-storage-trace.test.ts.trace';
type Writes = (storage: MemoryStorage) => Promise<void>;

async function traced(directory: string, writes: Writes): Promise<void> {
	await withEnvironment({ BEEPBOOP_STORAGE_TRACE: directory }, async () => {
		const trace = startTrace(testFile());
		await writes(new MemoryStorage('AutomationCoordinator:1', trace));
		trace?.finish();
	});
}

async function compared(...directories: string[]): Promise<{ code: number; output: string }> {
	const child = Bun.spawn([process.execPath, '--no-env-file', 'scripts/storage-trace.ts', ...directories], {
		cwd: root,
		env: { NO_COLOR: '1' },
		stdout: 'pipe',
		stderr: 'pipe',
	});
	const [output, errors, code] = await Promise.all([
		new Response(child.stdout).text(),
		new Response(child.stderr).text(),
		child.exited,
	]);
	return { code, output: output + errors };
}

async function inTemp(work: (temp: string) => Promise<void>): Promise<void> {
	const temp = mkdtempSync(join(tmpdir(), 'beepboop-trace-'));
	try {
		await work(temp);
	} finally {
		rmSync(temp, { recursive: true, force: true });
	}
}

function summary(randomized: number, differ: number, writes = 4): string {
	const report =
		`1 worlds, ${writes} writes compared, ${randomized} equal after renaming random tokens or equal to the second baseline run, ${differ} differ\n`;
	return differ ? `${report}${differ} worlds wrote different storage\n` : report;
}

test('storage traces match across random tokens and report changed documents and write order', () =>
	inTemp(async temp => {
		const signature = (body: string) => `-----BEGIN PGP SIGNATURE-----\n${body}\n-----END PGP SIGNATURE-----`;
		const run = (id: string, folder: string, quarantine: object): Writes => async storage => {
			const delivery = crypto.randomUUID();
			await storage.put(`execution:${id}`, { id, tag: signature(id.slice(0, 4)), path: `/tmp/${folder}/x` });
			await storage.put(`inbox:${delivery}`, { delivery });
			await storage.delete(`inbox:${delivery}`);
			await storage.put('quarantine:x', quarantine);
		};
		const directory = (name: string) => join(temp, name);
		const a = cliToken(), b = cliToken();
		await traced(directory('before'), run(a, 'beepboop-cli-report-Ab12Cd', { error: 'e', at: 1 }));
		await traced(directory('same'), run(b, 'beepboop-cli-report-Zz98Yy', { error: 'e', at: 1 }));
		await traced(directory('reordered'), run(a, 'beepboop-cli-report-Ab12Cd', { at: 1, error: 'e' }));
		await traced(directory('rerun'), run(cliToken(), 'beepboop-cli-report-second', { at: 1, error: 'e' }));
		await traced(directory('swapped'), async storage => {
			await storage.put('quarantine:x', { error: 'e', at: 1 });
			await run(a, 'beepboop-cli-report-Ab12Cd', { error: 'e', at: 1 })(storage);
		});
		await traced(directory('unsettled'), run(a, 'beepboop-cli-report-Ab12Cd', { error: 'e', at: 2 }));
		await traced(directory('extra'), async storage => {
			await run(a, 'beepboop-cli-report-Ab12Cd', { error: 'e', at: 2 })(storage);
			await storage.put('ledger:y', true);
		});

		expect(await compared(directory('before'), directory('same'))).toEqual({ code: 0, output: summary(1, 0) });
		expect(await compared(directory('before'), directory('reordered'))).toEqual({
			code: 1,
			output: [
				`${traceFile} world 1:`,
				'- AutomationCoordinator:1 put "quarantine:x" {"error":"e","at":1}',
				'+ AutomationCoordinator:1 put "quarantine:x" {"at":1,"error":"e"}',
				summary(0, 1),
			].join('\n'),
		});
		expect((await compared(directory('before'), directory('swapped'))).code).toBe(1);
		expect(await compared(directory('before'), directory('unsettled'), directory('unsettled'))).toEqual({
			code: 0,
			output: summary(1, 0),
		});
		expect(await compared(directory('before'), directory('reordered'), directory('unsettled'))).toEqual({
			code: 1,
			output: [
				`${traceFile} world 1:`,
				'- AutomationCoordinator:1 put "quarantine:x" {"error":"e","at":1}',
				'+ AutomationCoordinator:1 put "quarantine:x" {"at":1,"error":"e"}',
				summary(0, 1),
			].join('\n'),
		});
		expect(await compared(directory('before'), directory('same'), directory('rerun'))).toEqual({
			code: 0,
			output: summary(1, 0),
		});
		expect(await compared(directory('before'), directory('extra'), directory('unsettled'))).toEqual({
			code: 1,
			output: [
				`${traceFile} world 1:`,
				'- AutomationCoordinator:1 put "quarantine:x" {"error":"e","at":1}',
				'+ AutomationCoordinator:1 put "quarantine:x" {"error":"e","at":2}',
				'+ AutomationCoordinator:1 put "ledger:y" true',
				summary(0, 1),
			].join('\n'),
		});
		expect(await compared(directory('before'), directory('missing'))).toEqual({
			code: 1,
			output: `${directory('missing')} does not exist\n`,
		});
	}));

test('a key that differs between baseline runs leaves token names of other keys intact', () =>
	inTemp(async temp => {
		const directory = (name: string) => join(temp, name);
		const run = (quarantine: object, state: string): Writes => async storage => {
			await storage.put('quarantine:x', quarantine);
			await storage.put('execution:s', { id: 's', run: crypto.randomUUID(), state });
		};
		await traced(directory('before'), run({ error: 'e' }, 'ready'));
		await traced(directory('again'), run({ error: 'e', trace: crypto.randomUUID() }, 'ready'));
		await traced(directory('after'), run({ error: 'e' }, 'failed'));

		expect(await compared(directory('before'), directory('after'), directory('again'))).toEqual({
			code: 1,
			output: [
				`${traceFile} world 1:`,
				'- AutomationCoordinator:1 put "execution:s" {"id":"s","run":"<random 1>","state":"ready"}',
				'+ AutomationCoordinator:1 put "execution:s" {"id":"s","run":"<random 1>","state":"failed"}',
				summary(0, 1, 2),
			].join('\n'),
		});
	}));

test('a random key that only the second baseline run writes leaves other random keys comparable', () =>
	inTemp(async temp => {
		const directory = (name: string) => join(temp, name);
		const run = (value: number, extra: boolean): Writes => async storage => {
			if (extra) await storage.put(`inbox:${crypto.randomUUID()}`, true);
			await storage.put(`execution:${crypto.randomUUID()}`, { value });
			await storage.put('quarantine:x', 1);
		};
		await traced(directory('before'), run(1, false));
		await traced(directory('again'), run(1, true));
		await traced(directory('after'), run(2, false));

		expect(await compared(directory('before'), directory('after'), directory('again'))).toEqual({
			code: 1,
			output: [
				`${traceFile} world 1:`,
				'- AutomationCoordinator:1 put "execution:<random 1>" {"value":1}',
				'+ AutomationCoordinator:1 put "execution:<random 1>" {"value":2}',
				summary(0, 1, 2),
			].join('\n'),
		});
	}));

test('a key that differs between baseline runs fails when the new run writes neither baseline value', () =>
	inTemp(async temp => {
		const directory = (name: string) => join(temp, name);
		const stable = crypto.randomUUID();
		const run = (state: string, transient: boolean): Writes => async storage => {
			if (transient) await storage.put(`execution:${crypto.randomUUID()}`, { state: 'transient' });
			await storage.put(`execution:${stable}`, { state });
		};
		await traced(directory('before'), run('ready', false));
		await traced(directory('again'), run('ready', true));
		await traced(directory('after'), run('failed', false));

		expect(await compared(directory('before'), directory('after'), directory('again'))).toEqual({
			code: 1,
			output: [
				`${traceFile} world 1:`,
				`- AutomationCoordinator:1 put "execution:${stable}" {"state":"ready"}`,
				`+ AutomationCoordinator:1 put "execution:${stable}" {"state":"failed"}`,
				summary(0, 1, 1),
			].join('\n'),
		});
	}));

test('traces holding line separator characters in values compare equal', () =>
	inTemp(async temp => {
		const directory = (name: string) => join(temp, name);
		const run: Writes = async storage => {
			await storage.put('note', { body: 'a b c' });
		};
		await traced(directory('before'), run);
		await traced(directory('after'), run);

		expect(await compared(directory('before'), directory('after'))).toEqual({ code: 0, output: summary(0, 0, 1) });
	}));

test('a fixed commit SHA that changes between runs is a difference', () =>
	inTemp(async temp => {
		const directory = (name: string) => join(temp, name);
		const digest = 'c'.repeat(64);
		const run = (sha: string, content: string): Writes => async storage => {
			await storage.put('release:x', { sha, digest: content });
		};
		await traced(directory('before'), run('a'.repeat(40), digest));
		await traced(directory('sha'), run('b'.repeat(40), digest));
		await traced(directory('digest'), run('a'.repeat(40), 'd'.repeat(64)));

		expect(await compared(directory('before'), directory('sha'))).toEqual({
			code: 1,
			output: [
				`${traceFile} world 1:`,
				`- AutomationCoordinator:1 put "release:x" {"sha":"${'a'.repeat(40)}","digest":"${digest}"}`,
				`+ AutomationCoordinator:1 put "release:x" {"sha":"${'b'.repeat(40)}","digest":"${digest}"}`,
				summary(0, 1, 1),
			].join('\n'),
		});
		expect((await compared(directory('before'), directory('digest'))).code).toBe(1);
	}));

test('a token that differs between the baseline runs is random and a token both baselines share is fixed', () =>
	inTemp(async temp => {
		const directory = (name: string) => join(temp, name);
		const run = (commit: string, digest: string): Writes => async storage => {
			const oid = Buffer.from(crypto.getRandomValues(new Uint8Array(20))).toString('hex');
			await storage.put(`tag:${oid}`, { oid, commit, digest });
		};
		const uuidShaped = () => `${crypto.randomUUID()}${crypto.randomUUID()}`.replaceAll('-', '');
		const commit = 'a'.repeat(40), digest = uuidShaped();
		await traced(directory('before'), run(commit, digest));
		await traced(directory('again'), run(commit, digest));
		await traced(directory('after'), run(commit, digest));
		await traced(directory('moved'), run('b'.repeat(40), digest));
		await traced(directory('rehashed'), run(commit, uuidShaped()));

		expect(await compared(directory('before'), directory('after'), directory('again'))).toEqual({
			code: 0,
			output: summary(1, 0, 1),
		});
		expect(await compared(directory('before'), directory('moved'), directory('again'))).toEqual({
			code: 1,
			output: [
				`${traceFile} world 1:`,
				`- AutomationCoordinator:1 put "tag:<random 1>" {"oid":"<random 1>","commit":"${commit}","digest":"${digest}"}`,
				`+ AutomationCoordinator:1 put "tag:<random 1>" {"oid":"<random 1>","commit":"<random 2>","digest":"${digest}"}`,
				summary(0, 1, 1),
			].join('\n'),
		});
		expect(await compared(directory('before'), directory('rehashed'), directory('again'))).toEqual({
			code: 1,
			output: [
				`${traceFile} world 1:`,
				`- AutomationCoordinator:1 put "tag:<random 1>" {"oid":"<random 1>","commit":"${commit}","digest":"${digest}"}`,
				`+ AutomationCoordinator:1 put "tag:<random 1>" {"oid":"<random 1>","commit":"${commit}","digest":"<random 2>"}`,
				summary(0, 1, 1),
			].join('\n'),
		});
	}));

test('release workflow steps compare with the storage writes of their world', () =>
	inTemp(async temp => {
		const directory = (name: string) => join(temp, name);
		const steps = (state: string) => async (name: string) => {
			await withEnvironment({ BEEPBOOP_STORAGE_TRACE: directory(name) }, async () => {
				const trace = startTrace(testFile());
				await new MemoryStorage('AutomationCoordinator:1', trace).put('release-set:p', { ids: ['a'] });
				trace?.write('ReleaseWorkflow:release-p', 'do', 'Load release operations', [{ id: 'a' }]);
				trace?.write('ReleaseWorkflow:release-p', 'do', 'a: reconcile 0', state);
				trace?.write('ReleaseWorkflow:release-p', 'sleep', 'a: deferred 0', 60_000);
				trace?.write('ReleaseWorkflow:release-p', 'wait', 'a: wait 0', 'a');
				trace?.write('ReleaseWorkflow:release-p', 'throw', 'a: reconcile 1', new Error('gone'));
				trace?.write('ReleaseWorkflow:release-p', 'do', 'Record coordination failure');
				trace?.finish();
			});
		};
		await steps('running')('before');
		await steps('running')('after');
		await steps('succeeded')('changed');

		expect(readFileSync(join(directory('before'), traceFile), 'utf8')).toBe([
			'## world 1',
			'AutomationCoordinator:1 put "release-set:p" {"ids":["a"]}',
			'ReleaseWorkflow:release-p do "Load release operations" [{"id":"a"}]',
			'ReleaseWorkflow:release-p do "a: reconcile 0" "running"',
			'ReleaseWorkflow:release-p sleep "a: deferred 0" 60000',
			'ReleaseWorkflow:release-p wait "a: wait 0" "a"',
			'ReleaseWorkflow:release-p throw "a: reconcile 1" Error("gone")',
			'ReleaseWorkflow:release-p do "Record coordination failure"',
			'',
		].join('\n'));
		expect(await compared(directory('before'), directory('after'))).toEqual({ code: 0, output: summary(0, 0, 7) });
		expect(await compared(directory('before'), directory('changed'))).toEqual({
			code: 1,
			output: [
				`${traceFile} world 1:`,
				'- ReleaseWorkflow:release-p do "a: reconcile 0" "running"',
				'+ ReleaseWorkflow:release-p do "a: reconcile 0" "succeeded"',
				summary(0, 1, 7),
			].join('\n'),
		});
	}));

test('a trace directory that is not a complete trace is refused', () =>
	inTemp(async temp => {
		const directory = (name: string, text: string) => {
			mkdirSync(join(temp, name));
			writeFileSync(join(temp, name, 'x.trace'), text);
			return join(temp, name);
		};
		const valid = directory('valid', '## world 1\nAutomationCoordinator:1 put "k" 1\n');
		const empty = directory('empty', '## world 1\n');
		const incomplete = 'x.trace is not a complete storage trace';
		const invalid = (line: number, text: string) => `x.trace:${line} is not a storage trace line: ${text}`;
		const cases: [string, string][] = [
			['garbage\n', incomplete],
			['', incomplete],
			['## world 1\nAutomationCoordinator:1 put "k" 1', incomplete],
			['## world 1\nAutomationCoordinator:1 put "k"\n', invalid(2, 'AutomationCoordinator:1 put "k"')],
			['## world 1\nAutomationCoordinator:1 jump "k"\n', invalid(2, 'AutomationCoordinator:1 jump "k"')],
			['## world 1\nReleaseWorkflow:x sleep "k"\n', invalid(2, 'ReleaseWorkflow:x sleep "k"')],
			['## world 1\nReleaseWorkflow:x do "k"1\n', invalid(2, 'ReleaseWorkflow:x do "k"1')],
			['## world one\n', invalid(1, '## world one')],
		];

		for (const [index, [text, message]] of cases.entries()) {
			const broken = directory(`broken-${index}`, text);
			expect(await compared(valid, broken)).toEqual({ code: 1, output: `${message}\n` });
			expect(await compared(broken, valid)).toEqual({ code: 1, output: `${message}\n` });
		}
		expect(await compared(empty, empty)).toEqual({ code: 0, output: summary(0, 0, 0) });
	}));

test('traces too long to align are listed in full', () =>
	inTemp(async temp => {
		const directory = (name: string) => join(temp, name);
		const run = (tag: string): Writes => async storage => {
			for (let index = 0; index < 2100; index++) await storage.put(`k${index}`, `${tag}${index}`);
		};
		await traced(directory('before'), run('a'));
		await traced(directory('after'), run('b'));

		const { code, output } = await compared(directory('before'), directory('after'));
		expect(code).toBe(1);
		expect(output.split('\n').slice(0, 3)).toEqual([
			`${traceFile} world 1:`,
			'~ 2100 before lines and 2100 after lines are too many to align',
			'- AutomationCoordinator:1 put "k0" "a0"',
		]);
		expect(output).toContain('+ AutomationCoordinator:1 put "k2099" "b2099"');
	}));
