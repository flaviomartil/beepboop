export function dependencyStages<K extends string>(
	ids: readonly K[],
	needs: Readonly<Partial<Record<K, readonly K[]>>>,
): K[][] {
	const remaining = [...new Set(ids)];
	const done = new Set<K>();
	const stages: K[][] = [];
	while (remaining.length) {
		const ready = remaining.filter(id =>
			(needs[id] ?? []).every(dependency => done.has(dependency) || !remaining.includes(dependency))
		);
		const stage = ready.length ? ready : [...remaining];
		stages.push(stage);
		for (const id of stage) {
			done.add(id);
			remaining.splice(remaining.indexOf(id), 1);
		}
	}
	return stages;
}
