import type { deserialize } from 'bun:jsc';
import { cloned, durableObjectState, MemoryStorage } from '@root/test/support/do-storage.ts';
import type { StorageTrace } from '@root/test/support/storage-trace.ts';

export interface RpcCall {
	object: string;
	method: string;
	at: number;
}

function stub(name: string, target: object, calls: RpcCall[]): ReturnType<typeof deserialize> {
	return new Proxy(Object.create(null), {
		get(_, property) {
			if (typeof property !== 'string' || property === 'then') return undefined;
			if (property === 'name') return name;
			return async (...args: unknown[]) => {
				calls.push({ object: name, method: property, at: Date.now() });
				const method: unknown = Reflect.get(target, property);
				if (typeof method !== 'function') throw new TypeError(`RPC method ${property} does not exist`);
				return cloned(await Reflect.apply(method, target, cloned(args)));
			};
		},
	});
}

export interface Instance<T> {
	name: string;
	object: T;
	storage: MemoryStorage;
	startupFinished: () => Promise<unknown>;
}

export class FakeNamespace<T extends Rpc.DurableObjectBranded> {
	readonly instances = new Map<string, Instance<T>>();
	readonly calls: RpcCall[] = [];
	constructor(
		readonly className: string,
		private readonly create: (state: DurableObjectState) => T,
		private readonly trace?: StorageTrace,
	) {}
	instance(name: string): Instance<T> {
		const existing = this.instances.get(name);
		if (existing) return existing;
		const storage = new MemoryStorage(`${this.className}:${name}`, this.trace);
		const blockedStartups: Promise<unknown>[] = [];
		const object = this.create(durableObjectState(name, storage, blockedStartups));
		const created = { name, object, storage, startupFinished: () => Promise.all(blockedStartups) };
		this.instances.set(name, created);
		return created;
	}
	getByName(name: string): DurableObjectStub<T> {
		return stub(`${this.className}:${name}`, this.instance(name).object, this.calls);
	}
	idFromName(name: string): DurableObjectId {
		return { name, toString: () => name, equals: other => other.toString() === name };
	}
	idFromString(id: string): DurableObjectId {
		return this.idFromName(id);
	}
	newUniqueId(): DurableObjectId {
		return this.idFromName(crypto.randomUUID());
	}
	get(id: DurableObjectId): DurableObjectStub<T> {
		return this.getByName(id.toString());
	}
	jurisdiction(): FakeNamespace<T> {
		return this;
	}
}
