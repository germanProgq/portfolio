/** Numbers in a row, each as near to its own place as the others allow, and none outside. */
export function apart(places: number[], gap: number, end: number): number[] {
	const all = [...places];
	for (let round = 0; round < 60; round++) {
		all.forEach((place, i) => {
			const lack = i ? gap - (place - all[i - 1]!) : 0;
			if (lack > 0) [all[i - 1], all[i]] = [all[i - 1]! - lack / 2, place + lack / 2];
		});
		all[0] = Math.max(gap / 2, all[0]!);
		all[all.length - 1] = Math.min(end - gap / 2, all.at(-1)!);
	}
	return all;
}
