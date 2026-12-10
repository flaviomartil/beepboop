import { Schema } from 'effect';
import { decodeSync, mutableStruct } from '@/kernel/schema/structs.ts';
import type { Execution, SubscriptionDelivery } from '@/release/domain/execution/types.ts';

const deliveryFields = {
	id: Schema.String,
	eventId: Schema.String,
	repositoryId: Schema.Finite,
};
const deliverySchema = Schema.Union([
	mutableStruct({ ...deliveryFields, execution: Schema.Unknown }),
	mutableStruct({ ...deliveryFields, issue: mutableStruct({ title: Schema.String, body: Schema.String }) }),
]);

export function decodeDeliveryV1(
	value: unknown,
	decodeExecution: (value: unknown) => Execution,
): SubscriptionDelivery {
	const delivery = decodeSync(deliverySchema, value);
	return 'execution' in delivery ? { ...delivery, execution: decodeExecution(delivery.execution) } : delivery;
}
