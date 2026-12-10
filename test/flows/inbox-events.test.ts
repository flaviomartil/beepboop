import { expect, test } from 'bun:test';
import { loggedErrors } from '@root/test/support/process.ts';
import { widget } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { initialSetupBranch } from '@/domain/setup-branches.ts';
import type { PullRequestMerged } from '@/github/webhooks.ts';
import { deprecatedSetupMergeKind, inboxEvent } from '@/github/webhooks.ts';
import { decodeSync, encodeSync } from '@/kernel/schema/structs.ts';

let world: World;
eachWorld(created => {
	world = created;
});

const merge: PullRequestMerged = {
	action: 'closed',
	pull_request: {
		number: 1,
		merged: true,
		merge_commit_sha: 'a'.repeat(40),
		user: { id: 2 },
		merged_by: { id: 3, login: 'octo' },
		head: { ref: initialSetupBranch, repo: { id: 4 } },
		base: { repo: { id: 4 } },
	},
};

test('a queued setup_merged inbox event reads back as a merged pull request and saves under the new kind', () => {
	const legacy = decodeSync(inboxEvent, { kind: deprecatedSetupMergeKind, merge });
	expect(legacy).toEqual({ kind: 'pull_request_merged', merge, deprecatedKind: deprecatedSetupMergeKind });
	expect(encodeSync(inboxEvent, legacy)).toEqual({ kind: 'pull_request_merged', merge });
	expect(decodeSync(inboxEvent, { kind: 'pull_request_merged', merge })).toEqual({
		kind: 'pull_request_merged',
		merge,
	});
});

test('a coordinator routes a stored setup_merged inbox entry and logs its deprecated kind', async () => {
	const repository = widget(world.github);
	const instance = world.coordinators.instance(String(repository.id));
	await instance.startupFinished();
	await instance.storage.put('inbox:legacy', {
		delivery: 'legacy',
		repositoryId: repository.id,
		event: { kind: deprecatedSetupMergeKind, merge },
		attempts: 0,
		due: 0,
	});
	const logs = loggedErrors();
	await instance.object.alarm();
	expect(logs.events()).toContainEqual(expect.objectContaining({
		event: 'inbox.deprecated',
		delivery: 'legacy',
		kind: deprecatedSetupMergeKind,
		replacement: 'pull_request_merged',
	}));
	expect(instance.storage.snapshot().has('inbox:legacy')).toBe(false);
});
