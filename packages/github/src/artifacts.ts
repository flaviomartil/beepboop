import type { Effect } from 'effect';
import { fromPromise } from '@/domain/problems/classify.ts';
import type { DomainError } from '@/domain/problems/domain-error.ts';
import { precondition } from '@/domain/problems/domain-error.ts';
import { githubApiOrigin, githubUserAgent } from '@/github/origins.ts';
import { githubApiVersion } from '@/github/transport.ts';
import type { Fetcher } from '@/kernel/http/fetcher.ts';

export function downloadWorkflowArtifact(
	transport: Fetcher,
	repository: string,
	id: number,
	token: string,
	maximumBytes: number,
): Effect.Effect<Uint8Array, DomainError> {
	return fromPromise(async signal => {
		const redirected = await transport(
			`${githubApiOrigin}/repos/${repository}/actions/artifacts/${id}/zip`,
			{
				headers: {
					Authorization: `Bearer ${token}`,
					'X-GitHub-Api-Version': githubApiVersion,
					'User-Agent': githubUserAgent,
				},
				signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
				redirect: 'manual',
			},
		);
		const location = redirected.headers.get('location');
		await redirected.body?.cancel();
		if (redirected.status !== 302 || !location) {
			throw precondition('GitHub did not provide a workflow artifact download URL');
		}
		const url = new URL(location);
		if (url.protocol !== 'https:' || url.username || url.password) {
			throw precondition('Invalid workflow artifact download URL');
		}
		const response = await transport(url.href, {
			signal: AbortSignal.any([signal, AbortSignal.timeout(60_000)]),
			redirect: 'error',
		});
		if (!response.ok || !response.body) {
			throw precondition(`GitHub HTTP ${response.status} downloading workflow artifact`);
		}
		const reader = response.body.getReader();
		const chunks: Uint8Array[] = [];
		let size = 0;
		try {
			for (;;) {
				const next = await reader.read();
				if (next.done) break;
				size += next.value.byteLength;
				if (size > maximumBytes) throw precondition(`Workflow artifact exceeds ${maximumBytes} bytes`);
				chunks.push(next.value);
			}
		} finally {
			await reader.cancel();
		}
		const bytes = new Uint8Array(size);
		let offset = 0;
		for (const chunk of chunks) {
			bytes.set(chunk, offset);
			offset += chunk.byteLength;
		}
		return bytes;
	});
}
