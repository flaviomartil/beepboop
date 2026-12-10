import { Context, Effect, Layer, Match, Ref } from 'effect';
import {
	commitVersion,
	enableAutoMerge,
	pullRequest,
	resumePreparation,
} from '@/automation/preparation-pull-requests.ts';
import { Automation } from '@/automation/service.ts';
import type { PreparationResult } from '@/domain/preparation-result.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { logRecovered } from '@/domain/problems/failure-log.ts';
import { retryTransient } from '@/kernel/http/retry.ts';
import { preparationCheckpoint, preparationFinished } from '@/release/domain/execution/execution.ts';
import type { Execution } from '@/release/domain/execution/types.ts';
import type { PreparationRequest } from '@/release/domain/preparation-request.ts';
import { Background } from '@/release/services/coordinator/background.ts';
import { CoordinatorLock } from '@/release/services/coordinator/coordinator-lock.ts';
import { Executions } from '@/release/services/coordinator/executions.ts';

export interface PreparationSubmission {
	readonly result: PreparationResult;
	readonly execution: Execution;
}

export class PreparationWriter extends Context.Service<PreparationWriter, {
	readonly submit: (request: PreparationRequest) => Effect.Effect<PreparationSubmission, DomainError>;
}>()('beepboop/automation/PreparationWriter') {
	static readonly layer = Layer.effect(
		PreparationWriter,
		Effect.gen(function*() {
			const { gateway } = yield* Automation;
			const executions = yield* Executions;
			const lock = yield* CoordinatorLock;
			const background = yield* Background;
			const autoMerge = (execution: Execution, result: PreparationResult) => {
				const method = execution.versionPrMerge
					?? execution.configuration.streams[execution.stream]?.prepare.versionPrMerge;
				if (result.kind === 'commit' || result.autoMerge || !method || method === 'manual') return Effect.void;
				return background.fork(
					enableAutoMerge(gateway, execution.repository, execution.repositoryId, result.url, method, 'version PR').pipe(
						retryTransient<DomainError>({
							attempts: 3,
							delay: 1000,
							while: error => error.problem.code === 'upstream',
						}),
						Effect.flatMap(merge =>
							lock.serialized(Effect.gen(function*() {
								const current = yield* executions.get(execution.id);
								if (current.preparation?.result?.head !== result.head) return;
								yield* executions.put(preparationFinished(current, { ...result, autoMerge: merge }));
							}))
						),
						logRecovered('preparation.auto-merge-failed', { executionId: execution.id, url: result.url }),
					),
				);
			};
			const opened = ({ url, head }: { url: string; head: string }): PreparationResult => ({
				kind: 'pull-request',
				url,
				head,
			});
			const write = (request: PreparationRequest): Effect.Effect<PreparationSubmission, DomainError> =>
				Effect.gen(function*() {
					const latest = yield* Ref.make(request.execution);
					const checkpoint = (head: string) =>
						Ref.updateAndGet(latest, execution => preparationCheckpoint(execution, head)).pipe(
							Effect.flatMap(executions.put),
						);
					const result = yield* Match.valueTags(request, {
						CommitVersion: ({ snapshot, message, edits, head }) =>
							commitVersion(gateway, snapshot, message, edits, head, checkpoint),
						ResumePullRequest: ({ snapshot, branch, title, body, head }) =>
							resumePreparation(gateway, snapshot, branch, title, body, head).pipe(Effect.map(opened)),
						OpenPullRequest: ({ snapshot, branch, title, body, edits, coAuthored }) =>
							pullRequest(gateway, { snapshot, branch, title, body, edits, checkpoint, coAuthored }).pipe(
								Effect.map(opened),
							),
					});
					return { result, execution: yield* Ref.get(latest) };
				});
			return PreparationWriter.of({
				submit: request =>
					write(request).pipe(Effect.tap(submission => autoMerge(request.execution, submission.result))),
			});
		}),
	);
}
