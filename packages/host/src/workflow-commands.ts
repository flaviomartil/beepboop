import { Effect } from 'effect';

function escapedData(value: string): string {
	return value.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
}

function escapedProperty(value: string): string {
	return escapedData(value).replaceAll(':', '%3A').replaceAll(',', '%2C');
}

export function warning(message: string, file: string): Effect.Effect<void> {
	return Effect.sync(() => console.log(`::warning file=${escapedProperty(file)}::${escapedData(message)}`));
}

export function runWarning(message: string): Effect.Effect<void> {
	return Effect.sync(() => console.log(`::warning::${escapedData(message)}`));
}

export function mask(value: string): Effect.Effect<void> {
	return Effect.sync(() =>
		console.log(`::add-mask::${value.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`)
	);
}
