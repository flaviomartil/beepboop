import { Effect } from 'effect';
import { requestGrant } from '@/credentials/grant.ts';
import { operations } from '@/domain/configuration/schema.ts';
import type { Grant, GrantSelection } from '@/domain/credential-grants.ts';
import { qualifiedRefName } from '@/domain/git-ref-names.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import type { ReadyRepository } from '@/domain/repository.ts';

/** Resolve permissions against stored configuration, never browser-supplied scope. */
export function configuredGrant(
	repository: ReadyRepository,
	selection: GrantSelection,
): Effect.Effect<Grant, DomainError> {
	return Effect.gen(function*() {
		const stream = repository.configuration.streams[selection.stream];
		if (!stream) return yield* precondition('Choose a configured stream');
		const workflow = operations(stream).get(selection.operation);
		if (!workflow) return yield* precondition('Choose a configured workflow');
		if (selection.delivery === 'runtime' && !stream.credentials.includes(selection.alias)) {
			return yield* precondition(
				'Add this credential alias to the selected stream’s credentials list in .github/beepboop.json first',
			);
		}
		return yield* requestGrant({
			id: crypto.randomUUID(),
			alias: selection.alias,
			repositoryId: repository.id,
			repository: repository.name,
			operation: selection.operation,
			workflow: workflow.file,
			ref: qualifiedRefName(workflow.ref ?? repository.defaultBranch),
			delivery: selection.delivery,
			...(selection.environment ? { environment: selection.environment } : {}),
			...(selection.delivery !== 'runtime' && selection.secretName ? { secretName: selection.secretName } : {}),
		});
	});
}
