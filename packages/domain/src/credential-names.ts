import { Schema } from 'effect';
import { matchesPattern } from '@/kernel/schema/structs.ts';

export const credentialAliasPattern = /^[\w:\x2d]{1,64}$/;
export const credentialAlias = Schema.String.check(matchesPattern(credentialAliasPattern));
export const credentialAliasDescription = 'Use 1\u201364 letters, digits, underscores, hyphens, or colons.';
export const githubSecretNamePattern = /^[A-Z_][A-Z0-9_]*$/;
