import type { GitFileMode } from '@/domain/git-file-modes.ts';
import type { Edit } from '@/domain/inventory.ts';

export interface DistributionFile extends Edit {
	encoding?: 'base64';
	mode?: GitFileMode;
}

export interface DistributionArtifact {
	id: number;
	digest: string;
}
