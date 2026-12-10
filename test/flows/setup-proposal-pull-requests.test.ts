import { expect, test } from 'bun:test';
import { one } from '@root/test/support/lists.ts';
import { widget } from '@root/test/support/repositories.ts';
import type { World } from '@root/test/support/world.ts';
import { eachWorld } from '@root/test/support/world.ts';
import { Effect } from 'effect';
import {
	refreshSetupProposalPullRequest,
	setupProposalPullRequest,
} from '@/automation/setup-proposal-pull-requests.ts';
import { repositorySnapshot } from '@/discovery/snapshot/repository-snapshot.ts';
import { configurationPath } from '@/domain/configuration/path.ts';
import type { Edit } from '@/domain/inventory.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { initialSetupBranch } from '@/domain/setup-branches.ts';
import { RepositoryGateway } from '@/github/repository-gateway.ts';
import { setupBlock } from '@/setup/blocks.ts';

let world: World;
eachWorld(created => {
	world = created;
});

async function openedSetupProposal() {
	const repository = widget(world.github);
	const gateway = new RepositoryGateway(world.env, Number(world.env.OWNER_ID));
	const snapshot = await Effect.runPromise(repositorySnapshot(gateway, repository.name, repository.id));
	const edit: Edit = { path: configurationPath, before: snapshot.files[configurationPath] ?? '', after: '{}\n' };
	const draft = { snapshot, branch: initialSetupBranch, title: 'Set up releases', edits: [edit] };
	const created = await Effect.runPromise(
		setupProposalPullRequest(gateway, { ...draft, body: 'First plan', previouslyGeneratedSetupEdits: [] }),
	);
	return { repository, gateway, snapshot, edit, draft, created, pull: one(repository.pulls, 'setup PR') };
}

async function refusal(effect: Effect.Effect<unknown, DomainError>): Promise<string> {
	return (await Effect.runPromise(Effect.flip(effect))).message;
}

test('a setup proposal places its body in the setup block when it opens and when it refreshes', async () => {
	const { gateway, snapshot, created, pull } = await openedSetupProposal();
	expect(pull.body).toBe(`${setupBlock('First plan')}\n`);
	await Effect.runPromise(
		refreshSetupProposalPullRequest(
			gateway,
			snapshot,
			initialSetupBranch,
			'Set up releases',
			'Second plan',
			created.head,
		),
	);
	expect(pull.body).toContain(setupBlock('Second plan'));
	expect(pull.body).not.toContain('First plan');
});

test('a setup proposal refuses a branch that someone edited or extended, unless it takes the branch over', async () => {
	const { repository, gateway, edit, draft } = await openedSetupProposal();
	const edited = world.github.push(
		repository,
		{ [configurationPath]: '{"edited":true}\n' },
		'Edit',
		initialSetupBranch,
	);
	expect(
		await refusal(setupProposalPullRequest(gateway, {
			...draft,
			body: 'Plan',
			expectedHead: edited.sha,
			previouslyGeneratedSetupEdits: [edit],
		})),
	).toBe(`Setup branch was edited: ${configurationPath}`);
	const extended = world.github.push(repository, { 'NOTES.md': 'notes\n' }, 'Notes', initialSetupBranch);
	expect(
		await refusal(setupProposalPullRequest(gateway, {
			...draft,
			body: 'Plan',
			expectedHead: extended.sha,
			previouslyGeneratedSetupEdits: [edit],
		})),
	).toBe('Setup branch contains unrelated changes; review it before refreshing');
	const taken = await Effect.runPromise(
		setupProposalPullRequest(gateway, {
			...draft,
			body: 'Plan',
			expectedHead: extended.sha,
			previouslyGeneratedSetupEdits: [edit],
			takeOver: true,
		}),
	);
	expect(taken.head).not.toBe(extended.sha);
});

test('a setup proposal refuses to update a pull request that was closed during the refresh', async () => {
	const { gateway, edit, draft, created, pull } = await openedSetupProposal();
	pull.state = 'closed';
	expect(
		await refusal(setupProposalPullRequest(gateway, {
			...draft,
			body: 'Plan',
			expectedHead: created.head,
			previouslyGeneratedSetupEdits: [edit],
			existingPull: pull.number,
		})),
	).toBe('Setup pull request changed during refresh');
});
