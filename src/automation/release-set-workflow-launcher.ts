import { Context, Effect, Layer } from 'effect';
import type { ExecutionId } from '@/domain/execution-id.ts';
import { fromPromise } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';

export interface ReleaseSetWorkflowParams {
	repositoryId: number;
	preparationId: ExecutionId;
}

export type ReleaseSetWorkflowStatus = 'active' | 'complete' | 'interrupted';

const releaseSetWorkflowStatuses = {
	queued: 'active',
	running: 'active',
	paused: 'active',
	waiting: 'active',
	waitingForPause: 'active',
	rollingBack: 'active',
	unknown: 'active',
	complete: 'complete',
	errored: 'interrupted',
	terminated: 'interrupted',
} as const satisfies Record<InstanceStatus['status'], ReleaseSetWorkflowStatus>;

export function releaseSetWorkflowStatus(status: InstanceStatus['status']): ReleaseSetWorkflowStatus {
	return releaseSetWorkflowStatuses[status];
}

export interface ReleaseSetWorkflowInstance {
	readonly status: Effect.Effect<ReleaseSetWorkflowStatus, DomainError>;
	readonly notify: (execution: ExecutionId) => Effect.Effect<void, DomainError>;
	readonly restart: Effect.Effect<void, DomainError>;
}

export class ReleaseSetWorkflowLauncher extends Context.Service<ReleaseSetWorkflowLauncher, {
	readonly create: (id: string, params: ReleaseSetWorkflowParams) => Effect.Effect<void, DomainError>;
	readonly get: (id: string) => Effect.Effect<ReleaseSetWorkflowInstance, DomainError>;
}>()('beepboop/automation/ReleaseSetWorkflowLauncher') {
	static layer(binding: () => Workflow<ReleaseSetWorkflowParams>): Layer.Layer<ReleaseSetWorkflowLauncher> {
		return Layer.succeed(ReleaseSetWorkflowLauncher, {
			create: (id, params) => fromPromise(() => binding().create({ id, params })).pipe(Effect.asVoid),
			get: id =>
				fromPromise(() => binding().get(id)).pipe(Effect.map((instance): ReleaseSetWorkflowInstance => ({
					status: fromPromise(() => instance.status()).pipe(
						Effect.map(status => releaseSetWorkflowStatus(status.status)),
					),
					notify: execution => fromPromise(() => instance.sendEvent({ type: execution, payload: {} })),
					restart: fromPromise(() => instance.restart()),
				}))),
		});
	}
}
