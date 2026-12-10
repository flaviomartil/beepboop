import { Predicate } from 'effect';
import { builtinPresets } from '@/domain/configuration/builtin-presets.ts';
import { readableConfiguration } from '@/domain/configuration/names.ts';
import { defaultPreset } from '@/domain/preset.ts';
import { structurallyEqual } from '@/kernel/collections/structural-equality.ts';

function unstated(value: Record<string, unknown>, inherited: unknown, stated: unknown): Record<string, unknown> {
	if (!Predicate.isObject(inherited)) return value;
	const kept: [string, unknown][] = [];
	for (const [key, field] of Object.entries(value)) {
		const written = Predicate.isObject(stated) && Object.hasOwn(stated, key);
		if (written || !Object.hasOwn(inherited, key)) {
			kept.push([key, field]);
			continue;
		}
		const base = inherited[key];
		if (structurallyEqual(field, base)) continue;
		if (Predicate.isObject(field) && !Array.isArray(field) && Predicate.isObject(base)) {
			const rest = unstated({ ...field }, base, undefined);
			if (Object.keys(rest).length) kept.push([key, rest]);
			continue;
		}
		kept.push([key, field]);
	}
	return Object.fromEntries(kept);
}

export function withoutDefaults(written: unknown, stored: unknown): unknown {
	const preset = builtinPresets.default;
	if (
		!Predicate.isObject(written) || !Predicate.isObject(written.streams) || !Predicate.isObject(preset)
		|| !Array.isArray(written.extends) || written.extends.at(-1) !== defaultPreset
	) return written;
	const inherited = preset.streams;
	const readable = readableConfiguration(stored);
	const storedStreams = Predicate.isObject(readable) ? readable.streams : undefined;
	return {
		...written,
		streams: Object.fromEntries(
			Object.entries(written.streams).map(([name, stream]) => [
				name,
				Predicate.isObject(stream) && Predicate.isObject(inherited)
					? unstated(
						{ ...stream },
						Object.hasOwn(inherited, name) ? inherited[name] : undefined,
						Predicate.isObject(storedStreams) && Object.hasOwn(storedStreams, name) ? storedStreams[name] : undefined,
					)
					: stream,
			]),
		),
	};
}
