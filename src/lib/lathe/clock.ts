/** Milliseconds the quickest of a few pictures takes. The first one wakes the graphics card up, so it does not count. One that takes no longer than `enough` ends the search. */
export async function clock(draw: () => Promise<number>, enough = 0): Promise<number> {
	let best = Infinity;
	let from = await draw();
	const end = from + 80;
	while (from < end && best > enough) {
		const done = await draw();
		best = Math.min(best, done - from);
		from = done;
	}
	return best;
}
