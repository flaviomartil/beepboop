export const regularFileMode = '100644';
export const executableFileMode = '100755';
export const gitFileModes = [regularFileMode, executableFileMode] as const;
export type GitFileMode = (typeof gitFileModes)[number];

export function gitFileModeOf(permissions: number): GitFileMode {
	return permissions & 0o111 ? executableFileMode : regularFileMode;
}

export function isGitFileMode(mode: string): mode is GitFileMode {
	return gitFileModes.some(known => known === mode);
}
