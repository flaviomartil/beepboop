import type { Api, Reply } from '@root/test/support/http.ts';
import { field, text } from '@root/test/support/http.ts';
import { one } from '@root/test/support/lists.ts';
import { Schema } from 'effect';
import type { Operation } from '@/domain/release-operation.ts';
import { releaseOperation } from '@/domain/release-operation.ts';
import type { VersionPrMerge } from '@/domain/setup-terms.ts';
import { decodeSync, mutableArray, mutableStruct } from '@/kernel/schema/structs.ts';
import { decodeExecutionV1 } from '@/release/adapters/codecs/execution-v1.ts';
import { newestActiveFirst } from '@/release/domain/execution/order.ts';
import type { Execution } from '@/release/domain/execution/types.ts';

export interface ReleaseRequest {
	repositoryId: number;
	stream: string;
	version: string;
}

export async function prepareRelease(
	api: Api,
	request: ReleaseRequest,
	preparation: { versionPrMerge?: VersionPrMerge } = {},
): Promise<{ plan: Reply; prepared: Reply }> {
	const plan = await api('/api/releases/plan', request);
	const prepared = await api('/api/releases/prepare', {
		...request,
		...preparation,
		sourceSha: text(plan.body, 'sourceSha'),
		planId: text(plan.body, 'planId'),
		start: field(plan.body, 'starts') === true,
	});
	return { plan, prepared };
}

const storedDocuments = mutableStruct({ results: mutableArray(mutableStruct({ document: Schema.String })) });

export async function executions(api: Api): Promise<Execution[]> {
	const listed = await api('/api/executions');
	if (listed.status !== 200) throw new Error(`Expected an execution list, got ${listed.status}`);
	const stored = decodeSync(storedDocuments, await api.world.db.prepare('SELECT document FROM executions').all());
	return stored.results.map(row => decodeExecutionV1(JSON.parse(row.document))).sort(newestActiveFirst);
}

export function releasesOf<T extends { operation: string }>(listed: T[]): T[] {
	return listed.filter(execution => execution.operation === releaseOperation);
}

export async function releaseExecutions(api: Api): Promise<Execution[]> {
	return releasesOf(await executions(api));
}

export async function only(api: Api, operation: Operation): Promise<Execution> {
	return one((await executions(api)).filter(execution => execution.operation === operation), `${operation} execution`);
}

export async function approveRelease(
	api: Api,
	sourceSha: string,
): Promise<{ releaseExecution: Execution; approved: Reply }> {
	const releaseExecution = await only(api, releaseOperation);
	const approved = await api('/api/executions/publish', { id: releaseExecution.id, sourceSha });
	return { releaseExecution, approved };
}
