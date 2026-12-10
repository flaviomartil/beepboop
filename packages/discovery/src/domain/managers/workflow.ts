import { Result } from 'effect';
import { object } from '@/discovery/domain/managers/manifest-editing.ts';
import type { DiscovererOf } from '@/discovery/domain/managers/registry.ts';
import { emptyInventory } from '@/discovery/domain/managers/registry.ts';
import { workflowEvents } from '@/discovery/domain/release-graph/calls.ts';
import { actionRole } from '@/discovery/domain/workflow-analysis/beepboop-action.ts';
import { workflowEvidence } from '@/discovery/domain/workflow-analysis/workflow-evidence.ts';
import type { ManagerName } from '@/domain/catalog.ts';
import { githubActionsYaml } from '@/domain/parsing/yaml.ts';
import { fileProblem } from '@/domain/problems/diagnostics.ts';
import { workflowDirectory } from '@/domain/workflow-path.ts';
export const workflowDiscoverer: DiscovererOf<'workflow'> = {
	name: 'workflow',
	discover(snapshot) {
		const inventory = emptyInventory();
		const detected = new Set<ManagerName>();
		for (const [path, source] of Object.entries(snapshot.files).sort(([a], [b]) => a.localeCompare(b))) {
			if (!/^\.github\/workflows\/[^/]+\.ya?ml$/.test(path)) continue;
			const parsed = Result.all({
				evidence: workflowEvidence(path.slice(workflowDirectory.length), source),
				workflow: githubActionsYaml(source),
			});
			if (Result.isFailure(parsed)) {
				inventory.diagnostics.push(fileProblem(path, 'invalid-manifest', parsed.failure.message));
				continue;
			}
			const { evidence, workflow } = parsed.success;
			const trigger = workflow.on;
			const events = workflowEvents(workflow);
			const jobs = object(workflow.jobs);
			const push = object(object(trigger).push);
			const createsRelease = Object.values(jobs).some(job => {
				const steps = object(job).steps;
				return Array.isArray(steps) && steps.some(step => {
					const { uses, run } = object(step);
					return (typeof uses === 'string'
						&& /^(?:softprops\/action-gh-release|ncipollo\/release-action|kjanat\/beepboop\/actions\/publish-tagged-release)@/
							.test(uses))
						|| (typeof run === 'string' && /\bgh release create\b/.test(run));
				});
			});
			const ledger = Object.values(jobs).some(job => {
				const steps = object(job).steps;
				return Array.isArray(steps) && steps.some(step => actionRole(object(step).uses) === 'publish');
			});
			const localActions = [
				...source.matchAll(/uses:\s*["']?((?:\.\/|\$\/)[^\s"']+)/g),
			].flatMap((m) => m[1] ?? []);
			inventory.workflows.push({
				...(Array.isArray(push.tags) ? { tagPatterns: push.tags.map(String) } : {}),
				...(Array.isArray(push.branches) ? { branchPatterns: push.branches.map(String) } : {}),
				...(createsRelease ? { createsRelease } : {}),
				...(ledger ? { ledger } : {}),
				file: path.slice(workflowDirectory.length),
				name: String(workflow.name ?? path),
				events,
				jobs: Object.keys(jobs),
				localActions,
				dispatchInputs: Object.keys(object(object(object(trigger).workflow_dispatch).inputs)),
				publication: !evidence.prepares
					&& (evidence.publishes || evidence.reports || /\b(?:publish|release|deploy|promotion|promote)\b/i.test(
						String(workflow.name ?? path),
					)),
			});
			detected.add('workflow');
			if (events.includes('release') || createsRelease || /gh release|releases\/|release-action/.test(source)) {
				detected.add('github-release');
			}
			if (/docker\/(?:build-push|metadata)-action|skopeo copy/.test(source)) detected.add('oci');
		}

		inventory.managers = [...detected];
		return inventory;
	},
};
