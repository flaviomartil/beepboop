import { Schema } from 'effect';

export const permissionLevels = ['read', 'write'] as const;
export type PermissionLevel = (typeof permissionLevels)[number];
export const requestedPermissions = Schema.Record(Schema.String, Schema.Literals(permissionLevels));
