import { expect, test } from 'bun:test';
import { Effect, Schema } from 'effect';
import { routes } from '@/contract/routes.ts';
import { decodeRouteRequestFromFormStrings } from '@/ui/browser/route-request-from-form-strings.ts';

test('form strings decode into the encoded request of their route', async () => {
	expect(
		await Effect.runPromise(decodeRouteRequestFromFormStrings(routes.wingetSubmit, {
			repositoryId: '42',
			releaseId: '7',
			digest: 'sha256:abc',
			unrelated: 'ignored',
		})),
	).toEqual({ repositoryId: 42, releaseId: 7, digest: 'sha256:abc' });
	expect(
		await Effect.runPromise(decodeRouteRequestFromFormStrings(routes.notificationsSave, {
			destination: {
				name: 'Releases',
				kind: 'http',
				credential: 'release-hook',
				subscribeNew: 'false',
				enabled: 'true',
			},
		})),
	).toEqual({
		destination: { name: 'Releases', kind: 'http', credential: 'release-hook', subscribeNew: false, enabled: true },
	});
	expect(
		await Effect.runPromise(
			decodeRouteRequestFromFormStrings(routes.executionsPublish, { id: 'e1', sourceSha: 'abcdef0' }),
		),
	).toEqual({ id: 'e1', sourceSha: 'abcdef0' });
});

test('form strings that the route request refuses fail with a schema error', async () => {
	const refusal = (decoding: Effect.Effect<unknown, Schema.SchemaError>) => Effect.runPromise(Effect.flip(decoding));
	expect(
		await refusal(
			decodeRouteRequestFromFormStrings(routes.wingetSubmit, { repositoryId: 'octo', releaseId: '7', digest: 'd' }),
		),
	).toBeInstanceOf(Schema.SchemaError);
	expect(
		await refusal(decodeRouteRequestFromFormStrings(routes.executionsRecover, { id: 'e1', recovery: 'sideways' })),
	).toBeInstanceOf(Schema.SchemaError);
	expect(
		await refusal(
			decodeRouteRequestFromFormStrings(routes.repositoriesGates, { repositoryId: undefined, stream: 'main' }),
		),
	).toBeInstanceOf(Schema.SchemaError);
});
