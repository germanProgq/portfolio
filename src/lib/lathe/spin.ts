import type { Tie } from './finish.ts';

const TAU = Math.PI * 2;
/** Turns a second while nothing is cut, and how much faster at full feed, in radians. */
const IDLE = 1.3;
const FULL = 15;
/** Milling is done slowly: the mill does the turning. */
const MILL = 2.4;
/** How quickly the spindle changes its speed, and how it settles in front of the visitor. */
const PICK = 6;
const PULL = 30;
const DRAG = 10;
/** How quickly the brake stops it. */
const BRAKE = 10;
/** How quickly it falls into step with a tool that is tied to it. */
const CATCH = 25;
/** Biting harder than this keeps it turning. */
const BITE = 0.08;
/** A finished piece sways a little, so that the light plays on it: this far to either side, in radians. */
const SWAY = 0.15;

export interface Spin {
	/** Where the spindle is, in radians. A whole number of turns looks at the visitor. */
	turn: number;
	rate: number;
}

export interface Wish {
	side: number;
	/** How hard the tool bites, 0 to 1. */
	feed: number;
	milling: boolean;
	/** The piece on show has a face and should look at the visitor. */
	facing: boolean;
	/** How far that piece sways, if not as far as the others. */
	sway?: number | undefined;
	/** The jaws are open or about to: nobody lets a chuck run then. */
	open?: boolean;
}

/** The spindle in step with a tool. Only the angle counts, not how many turns lie between, so it never runs further than half a turn to get there. */
export function follow({ turn, rate }: Spin, { angle, hold }: Tie, delta: number): Spin {
	const free = turn + rate * (1 - hold) * delta;
	const off = angle - free - Math.round((angle - free) / TAU) * TAU;
	const next = free + off * (delta > 0 && hold < 1 ? 1 - Math.exp(-delta * hold * CATCH) : 1);
	const most = IDLE + FULL;
	return { turn: next, rate: delta > 0 ? Math.min(most, Math.max(-most, (next - turn) / delta)) : 0 };
}

/** The spindle one frame later. It never jumps: a piece with a face coasts on until it looks at the visitor. */
export function spin({ turn, rate }: Spin, { side, feed, milling, facing, open, sway = SWAY }: Wish, now: number, delta: number): Spin {
	if (delta <= 0) return { turn: Math.round(turn / TAU) * TAU, rate: 0 };
	if (open) {
		const next = rate * Math.exp(-delta * BRAKE);
		return { turn: turn + next * delta, rate: next };
	}
	if (!facing || feed > BITE) {
		const want = side * (milling ? MILL : IDLE + feed * FULL);
		const next = rate + (want - rate) * (1 - Math.exp(-delta * PICK));
		return { turn: turn + next * delta, rate: next };
	}
	const goal = Math.round((turn + rate * 0.3) / TAU) * TAU + sway * Math.sin(now * 0.55);
	const next = rate + ((goal - turn) * PULL - rate * DRAG) * delta;
	return { turn: turn + next * delta, rate: next };
}
