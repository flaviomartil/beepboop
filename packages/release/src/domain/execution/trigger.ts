export type ExecutionTrigger =
	| { kind: 'plan'; planId: string }
	| { kind: 'release'; version: string; sourceSha: string }
	| { kind: 'observed'; runId: number }
	| { kind: 'backfill'; parentId: string; sourceSha: string }
	| { kind: 'schedule'; tick: number }
	| { kind: 'release-set'; preparationId: string; sourceSha: string }
	| { kind: 'subscription'; subscriptionId: string; eventId: string }
	| { kind: 'legacy'; key: string };

export function executionTriggerKey(trigger: ExecutionTrigger): string {
	switch (trigger.kind) {
		case 'plan':
			return `plan:${trigger.planId}`;
		case 'release':
			return `release:${trigger.version}:${trigger.sourceSha}`;
		case 'observed':
			return `observed:${trigger.runId}`;
		case 'backfill':
			return `backfill:${trigger.parentId}:${trigger.sourceSha}`;
		case 'schedule':
			return `schedule:${trigger.tick}`;
		case 'release-set':
			return `release-set:${trigger.preparationId}:${trigger.sourceSha}`;
		case 'subscription':
			return `${trigger.subscriptionId}:${trigger.eventId}`;
		case 'legacy':
			return trigger.key;
	}
}

const reservedPrefixes = ['plan', 'release', 'observed', 'backfill', 'schedule', 'release-set'];

function parsedTrigger(key: string): ExecutionTrigger | undefined {
	const plan = /^plan:(.+)$/.exec(key);
	if (plan?.[1]) return { kind: 'plan', planId: plan[1] };
	const release = /^release:([^:]+):([^:]+)$/.exec(key);
	if (release?.[1] && release[2]) return { kind: 'release', version: release[1], sourceSha: release[2] };
	const observed = /^observed:([1-9][0-9]*)$/.exec(key);
	if (observed?.[1] && Number.isSafeInteger(Number(observed[1]))) {
		return { kind: 'observed', runId: Number(observed[1]) };
	}
	const backfill = /^backfill:([^:]+):([^:]+)$/.exec(key);
	if (backfill?.[1] && backfill[2]) return { kind: 'backfill', parentId: backfill[1], sourceSha: backfill[2] };
	const schedule = /^schedule:(0|[1-9][0-9]*)$/.exec(key);
	if (schedule?.[1] && Number.isSafeInteger(Number(schedule[1]))) {
		return { kind: 'schedule', tick: Number(schedule[1]) };
	}
	const releaseSet = /^release-set:([^:]+):([^:]+)$/.exec(key);
	if (releaseSet?.[1] && releaseSet[2]) {
		return { kind: 'release-set', preparationId: releaseSet[1], sourceSha: releaseSet[2] };
	}
	const subscription = /^([a-z][a-z0-9-]{0,63}):(.+)$/.exec(key);
	if (subscription?.[1] && subscription[2] && !reservedPrefixes.includes(subscription[1])) {
		return { kind: 'subscription', subscriptionId: subscription[1], eventId: subscription[2] };
	}
	return undefined;
}

export function parseExecutionTrigger(key: string): ExecutionTrigger {
	const trigger = parsedTrigger(key);
	return trigger && executionTriggerKey(trigger) === key ? trigger : { kind: 'legacy', key };
}

export function sameExecutionTrigger(left: ExecutionTrigger, right: ExecutionTrigger): boolean {
	return executionTriggerKey(left) === executionTriggerKey(right);
}
