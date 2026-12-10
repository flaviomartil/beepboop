import { Result } from 'effect';
import { object } from '@/discovery/domain/managers/manifest-editing.ts';
import type { Snapshot } from '@/domain/inventory.ts';
import type { Diagnostic } from '@/domain/problems/diagnostics.ts';
import { fileProblem } from '@/domain/problems/diagnostics.ts';

export function* packageManifests(
	snapshot: Snapshot,
	diagnostics: Diagnostic[],
): Generator<{ path: string; manifest: Record<string, unknown> }> {
	for (const [path, source] of Object.entries(snapshot.files).sort(([a], [b]) => a.localeCompare(b))) {
		if (path !== 'package.json' && !path.endsWith('/package.json')) continue;
		const parsed = Result.try(() => object(JSON.parse(source)));
		if (Result.isFailure(parsed)) {
			diagnostics.push(fileProblem(path, 'invalid-manifest', 'invalid JSON'));
			continue;
		}
		yield { path, manifest: parsed.success };
	}
}
