import { Schema } from 'effect';
import { statesWaitingOnReleaseGates } from '@/domain/execution-state-groups.ts';
import type { ExecutionState } from '@/domain/execution-states.ts';
import { textSchema } from '@/domain/parsing/schema-result.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import { storedActor } from '@/domain/stored-actor.ts';
import type { StreamName } from '@/domain/stream-name.ts';
import type { Decoded } from '@/kernel/schema/structs.ts';
import { mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';

export const releaseGate = Schema.Union([
	mutableStruct({ kind: Schema.Literals(['signature', 'status', 'metadata']) }),
	mutableStruct({ kind: Schema.Literal('check'), name: textSchema }),
]);
export type ReleaseGate = Decoded<typeof releaseGate>;

export const gateSkip = mutableStruct({ gate: releaseGate, actor: storedActor, at: Schema.Finite });
export type GateSkip = Decoded<typeof gateSkip>;

export function sameGate(left: ReleaseGate, right: ReleaseGate): boolean {
	return left.kind === right.kind && (left.kind !== 'check' || right.kind !== 'check' || left.name === right.name);
}

export function gateLabel(gate: ReleaseGate): string {
	switch (gate.kind) {
		case 'signature':
			return 'commit signature';
		case 'status':
			return 'commit status';
		case 'metadata':
			return 'package metadata';
		case 'check':
			return `check ${gate.name}`;
	}
}

export const checkChoices = ['rerun', 'skip', 'always'] as const;
export type CheckChoice = (typeof checkChoices)[number];
const names = mutableArray(Schema.String);
export const gateFinding = Schema.Union([
	mutableStruct({
		kind: Schema.Literals([
			'signature-unverified',
			'no-checks-yet',
			'no-verification-check-yet',
			'too-many-check-runs',
		]),
	}),
	mutableStruct({ kind: Schema.Literals(['checks-failed', 'checks-running']), checks: names }),
	mutableStruct({ kind: Schema.Literal('commit-status'), state: Schema.String, waiting: Schema.Boolean }),
	mutableStruct({ kind: Schema.Literal('metadata-incomplete'), problems: names }),
	mutableStruct({ kind: Schema.Literal('manifest-problem'), problem: Schema.String }),
]);
export type GateFinding = Decoded<typeof gateFinding>;
export const gateFindings = mutableArray(gateFinding);

const checksFailedPrefix = 'checks failed: ';
const commitStatusPrefix = 'commit status ';
const metadataIncompletePrefix = 'metadata incomplete: ';

export function gateFindingText(finding: GateFinding): string {
	switch (finding.kind) {
		case 'signature-unverified':
			return 'signature unverified';
		case 'no-checks-yet':
			return 'no checks yet';
		case 'no-verification-check-yet':
			return 'no verification check yet';
		case 'too-many-check-runs':
			return 'over 100 check runs';
		case 'checks-failed':
			return `${checksFailedPrefix}${finding.checks.join(', ')}`;
		case 'checks-running':
			return `${finding.checks.join(', ')} running`;
		case 'commit-status':
			return `${commitStatusPrefix}${finding.state}`;
		case 'metadata-incomplete':
			return `${metadataIncompletePrefix}${finding.problems.join('; ')}`;
		case 'manifest-problem':
			return finding.problem;
	}
}

export function gateFindingsReason(findings: readonly GateFinding[]): string {
	return findings.map(gateFindingText).join('; ');
}

export function gateFindingWaits(finding: GateFinding): boolean {
	switch (finding.kind) {
		case 'checks-running':
		case 'no-checks-yet':
		case 'no-verification-check-yet':
			return true;
		case 'commit-status':
			return finding.waiting;
		default:
			return false;
	}
}

export interface GateStop {
	readonly reason?: string | undefined;
	readonly gateFindings?: readonly GateFinding[] | undefined;
}

export function currentGateFindings(stop: GateStop): readonly GateFinding[] {
	const findings = stop.gateFindings ?? [];
	return findings.length && stop.reason === gateFindingsReason(findings) ? findings : [];
}

export function stoppedByGates(stop: GateStop): boolean {
	return currentGateFindings(stop).some(finding =>
		finding.kind === 'checks-failed' || finding.kind === 'signature-unverified'
		|| finding.kind === 'metadata-incomplete' || (finding.kind === 'commit-status' && !finding.waiting)
	);
}

export function rerunnable(stop: GateStop): boolean {
	return currentGateFindings(stop).some(finding => finding.kind === 'checks-failed');
}

function legacyFinding(part: string): GateFinding | undefined {
	if (part === 'signature unverified') return { kind: 'signature-unverified' };
	if (part === 'no checks yet') return { kind: 'no-checks-yet' };
	if (part === 'no verification check yet') return { kind: 'no-verification-check-yet' };
	if (part === 'over 100 check runs') return { kind: 'too-many-check-runs' };
	if (part.startsWith(checksFailedPrefix)) {
		return { kind: 'checks-failed', checks: part.slice(checksFailedPrefix.length).split(', ') };
	}
	if (part.startsWith(commitStatusPrefix)) {
		const state = part.slice(commitStatusPrefix.length);
		return { kind: 'commit-status', state, waiting: state === 'pending' };
	}
	return undefined;
}

export function legacyGateFindings(reason: string | undefined): GateFinding[] {
	if (reason === undefined) return [];
	if (reason.startsWith(metadataIncompletePrefix)) {
		return [{ kind: 'metadata-incomplete', problems: reason.slice(metadataIncompletePrefix.length).split('; ') }];
	}
	const parts = reason.split('; ');
	const recognized = parts.map(legacyFinding);
	if (!recognized.some(finding => finding !== undefined && !gateFindingWaits(finding))) return [];
	return parts.map((part, index) =>
		recognized[index]
			?? (part.endsWith(' running')
				? { kind: 'checks-running', checks: part.slice(0, -' running'.length).split(', ') }
				: { kind: 'manifest-problem', problem: part })
	);
}

export function gatedRelease<
	T extends { operation: string; stream: StreamName; state: ExecutionState; createdAt: number },
>(
	executions: readonly T[],
	stream: StreamName,
): T | undefined {
	const releaseExecutions = executions
		.filter(execution => execution.operation === releaseOperation && execution.stream === stream)
		.sort((left, right) => right.createdAt - left.createdAt);
	const newest = releaseExecutions[0];
	return releaseExecutions.find(execution => statesWaitingOnReleaseGates.includes(execution.state))
		?? (newest?.state === 'failed' ? newest : undefined);
}
