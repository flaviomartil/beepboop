import type { RouteId, Routes } from '@/contract/routes.ts';
import { changeEndpoints } from '@/server/handlers/changes.ts';
import { credentialEndpoints } from '@/server/handlers/credentials.ts';
import type { Endpoint } from '@/server/handlers/kit.ts';
import { notificationEndpoints } from '@/server/handlers/notifications.ts';
import { executionEndpoints } from '@/server/handlers/release/executions.ts';
import { releaseEndpoints } from '@/server/handlers/release/releases.ts';
import { workflowEndpoints } from '@/server/handlers/release/workflow.ts';
import { repositoryEndpoints } from '@/server/handlers/repositories.ts';
import { securityEndpoints } from '@/server/handlers/security.ts';
import { wingetEndpoints } from '@/server/handlers/winget.ts';

export const endpoints = {
	...changeEndpoints,
	...credentialEndpoints,
	...executionEndpoints,
	...notificationEndpoints,
	...releaseEndpoints,
	...repositoryEndpoints,
	...securityEndpoints,
	...wingetEndpoints,
	...workflowEndpoints,
} as const satisfies { [K in RouteId]: Endpoint<Routes[K]> };
