import { Document } from 'yaml';
import { beepboopActionReference } from '@/discovery/domain/workflow-analysis/beepboop-action.ts';
import { hostedRunners } from '@/domain/runners.ts';
import { semanticVersionIncrements } from '@/domain/version-request.ts';
import { renderWorkflow } from '@/setup/workflows/actions.ts';
import { expression } from '@/setup/workflows/binaries.ts';

export function startWorkflow(
	streams: readonly [string, ...string[]],
	actionsRevision: string | undefined,
): string {
	const [first] = streams;
	return renderWorkflow(
		new Document({
			name: 'Start release',
			on: {
				workflow_dispatch: {
					inputs: {
						stream: { description: 'Release stream', type: 'choice', options: [...streams], default: first },
						bump: {
							description: 'Version bump',
							type: 'choice',
							options: [...semanticVersionIncrements],
							default: 'patch',
						},
						version: { description: 'Semantic version; replaces the bump when set', type: 'string' },
					},
				},
			},
			permissions: {},
			jobs: {
				start: {
					'runs-on': hostedRunners.linux,
					permissions: { 'id-token': 'write' },
					steps: [{
						uses: beepboopActionReference('start', actionsRevision),
						with: { stream: expression('inputs.stream'), version: expression('inputs.version || inputs.bump') },
					}],
				},
			},
		}),
	);
}
