import { isWorkflowPath, workflowDirectory } from '@/domain/workflow-path.ts';
import { repositoryRelativePath } from '@/kernel/path/relative-path.ts';
import { sha256HexPattern } from '@/kernel/schema/ids.ts';

export function validDistributionPath(path: string): boolean {
	return repositoryRelativePath(path) && path.toLowerCase() !== '.github'
		&& path.toLowerCase() !== workflowDirectory.slice(0, -1)
		&& !isWorkflowPath(path.toLowerCase());
}

export function distributionPathProblem(paths: readonly string[]): string | undefined {
	if (!paths.length || new Set(paths).size !== paths.length || paths.some(path => !validDistributionPath(path))) {
		return 'Distribution paths must be unique exact file paths outside Git and workflows';
	}
	if (paths.some(path => paths.some(other => other !== path && path.startsWith(`${other}/`)))) {
		return 'Distribution paths must name files rather than overlapping directories';
	}
}

export function validDistributionArtifact(id: number, digest: string): boolean {
	return Number.isSafeInteger(id) && id > 0 && sha256HexPattern.test(digest);
}
