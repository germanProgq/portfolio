/** How far the shackle stands out while the lock is open, in millimetres. */
export const OPEN = 5;
/** Seconds the lock stands still before the shackle drops. */
export const WAIT = 0.45;
/** After this many seconds it no longer waits for the lock to stand still. */
const LATEST = 4;
/** Turning faster than this, in radians a second, nobody would see it drop. */
const CALM = 0.4;
/** Seconds it takes to drop, and to spring open again. */
export const FALL = 0.13;
const RISE = 0.22;

/** Where the shackle is `t` seconds after it was let go: it falls faster and faster, and bounces twice. */
export function falling(t: number): number {
	if (t < FALL) return OPEN * (1 - (Math.max(0, t) / FALL) ** 2);
	const hop = (from: number, long: number, high: number) => {
		const share = (t - FALL - from) / long;
		return share > 0 && share < 1 ? 4 * high * share * (1 - share) : 0;
	};
	return hop(0, 0.1, 0.5) + hop(0.1, 0.05, 0.1);
}

export interface Shackle {
	/** How far it stands out, in millimetres. */
	up: number;
	/** Seconds until it hits the lock, if that goes on turning, or standing, as it does. */
	busy: number;
}

/** Shuts the lock once it has been cut free and has stopped turning. Going back it springs open again. */
export function snap(): (now: number, free: boolean, turn: number) => Shackle {
	let before = { now: -Infinity, turn: 0 };
	let was = false;
	/** When it was cut free, or went back into the bar, and where the shackle was then. */
	let since = -Infinity;
	let left = OPEN;
	/** Since when it stands still, and when the shackle was let go. */
	let calm = 0;
	let gone = Infinity;

	const lift = (now: number) => {
		if (was) return Math.min(left, falling(now - gone));
		const share = Math.min(1, (now - since) / RISE);
		return left + (OPEN - left) * (1 - (1 - share) ** 3);
	};

	return (now, free, turn) => {
		if (free !== was) {
			left = lift(now);
			was = free;
			since = now;
			gone = Infinity;
		}
		// The shorter way round, because the angle starts again after a full turn.
		const by = Math.abs(Math.atan2(Math.sin(turn - before.turn), Math.cos(turn - before.turn)));
		const step = now - before.now;
		// After a long gap nobody knows how often it went round.
		if (step > 0.25 || by > CALM * step) calm = now;
		before = { now, turn };
		const due = Math.min(Math.max(calm, since) + WAIT, since + LATEST);
		if (was && gone === Infinity && now > due) gone = now;
		return { up: lift(now), busy: (gone < Infinity ? gone : due) + FALL - now };
	};
}
