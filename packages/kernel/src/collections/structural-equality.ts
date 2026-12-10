function definedEntries(value: object): Map<string, unknown> {
	const entries: [string, unknown][] = Object.entries(value);
	return new Map(entries.filter(([, entry]) => entry !== undefined));
}

export function structurallyEqual(left: unknown, right: unknown): boolean {
	if (left === right) return true;
	if (typeof left !== 'object' || typeof right !== 'object' || left === null || right === null) return false;
	if (Array.isArray(left) || Array.isArray(right)) {
		return Array.isArray(left) && Array.isArray(right) && left.length === right.length
			&& left.every((entry, index) => structurallyEqual(entry, right[index]));
	}
	const leftEntries = definedEntries(left);
	const rightEntries = definedEntries(right);
	return leftEntries.size === rightEntries.size
		&& [...leftEntries].every(([key, entry]) =>
			rightEntries.has(key) && structurallyEqual(entry, rightEntries.get(key))
		);
}
