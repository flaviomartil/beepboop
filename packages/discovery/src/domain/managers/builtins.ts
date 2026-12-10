import { Result } from 'effect';
import { cargoDiscoverer } from '@/discovery/domain/managers/cargo.ts';
import { goDiscoverer } from '@/discovery/domain/managers/go.ts';
import { goreleaserDiscoverer } from '@/discovery/domain/managers/goreleaser.ts';
import { jsrDiscoverer } from '@/discovery/domain/managers/jsr.ts';
import { npmDiscoverer } from '@/discovery/domain/managers/npm.ts';
import { discoverHooks } from '@/discovery/domain/managers/precommit.ts';
import { pypiDiscoverer } from '@/discovery/domain/managers/pypi.ts';
import type { DiscovererOf } from '@/discovery/domain/managers/registry.ts';
import { DiscoveryRegistry, emptyInventory } from '@/discovery/domain/managers/registry.ts';
import { vscodeDiscoverer } from '@/discovery/domain/managers/vscode.ts';
import { workflowDiscoverer } from '@/discovery/domain/managers/workflow.ts';
import type { ManagerName } from '@/domain/catalog.ts';
import { managerSpec } from '@/domain/catalog.ts';
import type { Inventory, Snapshot } from '@/domain/inventory.ts';

function workflowDetected<M extends ManagerName>(name: M): (snapshot: Snapshot) => Inventory {
	return snapshot => {
		const result = emptyInventory();
		if (workflowDiscoverer.discover(snapshot).managers.includes(name)) result.managers.push(name);
		return result;
	};
}

export const discoverers = {
	cargo: cargoDiscoverer,
	npm: npmDiscoverer,
	vscode: vscodeDiscoverer,
	jsr: jsrDiscoverer,
	pypi: pypiDiscoverer,
	workflow: workflowDiscoverer,
	'github-release': { name: 'github-release', discover: workflowDetected('github-release') },
	oci: { name: 'oci', discover: workflowDetected('oci') },
	goreleaser: goreleaserDiscoverer,
	go: goDiscoverer,
	manifest: {
		name: 'manifest',
		discover(snapshot) {
			const result = emptyInventory();
			const { markers } = managerSpec('manifest');
			if (Object.keys(snapshot.files).some(path => markers.some(marker => marker.test(path)))) {
				result.managers.push('manifest');
			}
			return result;
		},
	},
	'pre-commit': {
		name: 'pre-commit',
		discover(snapshot) {
			const result = emptyInventory();
			const hooks = discoverHooks(snapshot);
			if (Result.isSuccess(hooks)) {
				result.references = hooks.success;
				if (result.references.length) result.managers.push('pre-commit');
			} else {
				result.diagnostics.push(hooks.failure);
			}
			return result;
		},
	},
} satisfies { [M in ManagerName]: DiscovererOf<M> };

export const discoveryRegistry = new DiscoveryRegistry(discoverers);
