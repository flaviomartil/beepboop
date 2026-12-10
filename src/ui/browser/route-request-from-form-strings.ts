import { Effect, Schema } from 'effect';
import type { Route } from '@/contract/routes.ts';
import type { Contract, Encoded } from '@/kernel/schema/structs.ts';

export type FormStrings = { readonly [name: string]: string | undefined | FormStrings };

export function decodeRouteRequestFromFormStrings<Q extends Contract, S extends Contract>(
	route: Route<Q, S>,
	strings: FormStrings,
): Effect.Effect<Encoded<Q>, Schema.SchemaError> {
	return Schema.decodeEffect(Schema.toCodecStringTree(Schema.toEncoded(route.request)))(strings).pipe(
		Effect.tap(encoded => Schema.decodeUnknownEffect(route.request)(encoded)),
	);
}
