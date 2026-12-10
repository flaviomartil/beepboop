import { Effect, Layer } from 'effect';
import { PendingSetupEditStore } from '@/automation/setup-edits.ts';
import { fromSync } from '@/domain/problems/classify.ts';
import { DurableStorage } from '@/persistence/durable/storage.ts';
import { Keys } from '@/release/adapters/do/keys.ts';
import { decodeSetupEditV1, encodeSetupEditForStorage } from '@/setup/edit.ts';

export const pendingSetupEditStoreInDurableStorage = Layer.effect(
	PendingSetupEditStore,
	Effect.gen(function*() {
		const storage = yield* DurableStorage;
		return PendingSetupEditStore.of({
			read: storage.read(Keys.setupEdit).pipe(
				Effect.flatMap(value => value === undefined ? Effect.undefined : fromSync(() => decodeSetupEditV1(value))),
			),
			write: edit => storage.write(Keys.setupEdit, encodeSetupEditForStorage(edit)),
			clear: storage.clear(Keys.setupEdit),
		});
	}),
);
