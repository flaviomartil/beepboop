import { expect, test } from 'bun:test';
import { bearer } from '@root/test/support/http.ts';
import { widget, widgetConfiguration } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { hookUpdateReply } from '@/contract/views.ts';
import { decodeSync } from '@/kernel/schema/structs.ts';

let world: World;
eachWorld(created => {
	world = created;
});

const commit = 'b'.repeat(40);
const release = {
	id: 'upstream-release',
	repository: { id: 99, name: 'octo/hooks' },
	stream: 'main',
	commit,
	version: '1.1.0',
	tag: 'v1.1.0',
	artifacts: [],
	publications: [],
};

test('a hook update previews the edits for a verified release event, then opens its pull request', async () => {
	const repository = widget(world.github);
	const configuration = JSON.parse(widgetConfiguration());
	world.github.push(repository, {
		'.github/beepboop.json': JSON.stringify({ ...configuration, managers: [...configuration.managers, 'pre-commit'] }),
		'.pre-commit-config.yaml':
			'repos:\n  - repo: https://github.com/octo/hooks\n    rev: v1.0.0\n    hooks:\n      - id: check\n',
	}, 'Use the upstream hooks');
	const api = bearer(world, await world.cliSession());
	expect((await api('/api/repositories/discover', { repository: repository.name })).status).toBe(200);
	await world.db.prepare('INSERT INTO release_events(id,document,created_at) VALUES(?,?,?)').bind(
		'event-1',
		JSON.stringify({ id: 'event-1', source: 'octo/hooks', event: 'release', version: '1.1.0', release }),
		Date.now(),
	).run();
	const request = { repositoryId: repository.id, releaseEventId: 'event-1' };

	const preview = decodeSync(hookUpdateReply, (await api('/api/hooks/update', request)).body);
	expect(preview.kind === 'preview' && preview.edits.map(edit => [edit.path, edit.after.includes('rev: v1.1.0')]))
		.toEqual([['.pre-commit-config.yaml', true]]);
	expect(repository.pulls).toEqual([]);

	const opened = decodeSync(hookUpdateReply, (await api('/api/hooks/update', { ...request, preview: false })).body);
	const [pull] = repository.pulls;
	expect([opened.kind, pull?.title, pull?.head.ref]).toEqual([
		'pull-request',
		'chore: update hooks to 1.1.0',
		`release/hooks/99/${commit}`,
	]);
	expect((await world.db.prepare("SELECT action FROM audit WHERE action='hooks.update'").all()).results).toHaveLength(
		1,
	);
});
