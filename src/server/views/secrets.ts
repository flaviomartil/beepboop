import type { RepositoryWorkflowChoices } from '@/contract/workflow-choices.ts';
import type { ViewOf } from '@/server/loaders.ts';
import { workflowChoices } from '@/server/views/workflows.ts';

export function secretsPage(data: ViewOf<'secrets'>) {
	const configured = data.repositories.flatMap((repository): RepositoryWorkflowChoices[] => {
		const workflows = workflowChoices(repository);
		return workflows.length ? [{ id: repository.id, name: repository.name, workflows }] : [];
	});
	const grantsByAlias = new Map<string, typeof data.grants>();
	for (const grant of data.grants) {
		const group = grantsByAlias.get(grant.alias);
		if (group) group.push(grant);
		else grantsByAlias.set(grant.alias, [grant]);
	}
	const copyStateByGrantIdAndVersion = new Map<string, Map<number, (typeof data.deliveries)[number]['state']>>();
	for (const delivery of data.deliveries) {
		const copyStateByVersion = copyStateByGrantIdAndVersion.get(delivery.grantId) ?? new Map();
		if (!copyStateByVersion.has(delivery.version)) copyStateByVersion.set(delivery.version, delivery.state);
		copyStateByGrantIdAndVersion.set(delivery.grantId, copyStateByVersion);
	}
	return {
		configured,
		versions: JSON.stringify(Object.fromEntries(data.secrets.map(secret => [secret.alias, secret.version]))),
		secrets: data.secrets.map(secret => {
			const grants = (grantsByAlias.get(secret.alias) ?? []).map(grant => ({
				...grant,
				copy: copyStateByGrantIdAndVersion.get(grant.id)?.get(secret.version),
			}));
			return { ...secret, grants, synchronized: grants.some(grant => grant.delivery !== 'runtime') };
		}),
	};
}
