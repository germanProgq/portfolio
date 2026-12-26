import { REACH, THINNEST } from '../lathe/hand.ts';
import { RAW } from '../lathe/profile.ts';

interface Spot {
	/** Along the bar, and away from its axis, in mm. */
	s: number;
	r: number;
}

/** A real slide is heavy: it follows the hand, but only this fast, in mm per second. Through air it may hurry. */
const SPEED = { along: 190, across: 70, air: 480 };
/** Here the tool passes over the raw bar. */
export const CLEAR = RAW + 3;

const step = (from: number, to: number, most: number) => from + Math.max(-most, Math.min(most, to - from));

/** In the metal the tool goes to the hand in a straight line, so that a cone stays smooth however rarely the hand reports. */
function straight(tool: Spot, goal: Spot, delta: number): Spot {
	const time = Math.max(Math.abs(goal.s - tool.s) / SPEED.along, Math.abs(goal.r - tool.r) / SPEED.across);
	const share = time > delta ? delta / time : 1;
	return { s: tool.s + (goal.s - tool.s) * share, r: tool.r + (goal.r - tool.r) * share };
}

/** Where the tool goes next. It cuts only while it is held: let go, and it backs straight out before it goes anywhere. */
export function steer(tool: Spot, hand: Spot, held: boolean, delta: number): Spot {
	const out = tool.r >= CLEAR;
	const goal = { s: Math.min(REACH, Math.max(0, hand.s)), r: Math.max(THINNEST, hand.r) };
	if (held && !out) return straight(tool, goal, delta);
	const s = out ? step(tool.s, goal.s, SPEED.air * delta) : tool.s;
	// Held far away, it travels there above the bar first and only then comes down, as a turner would do it.
	if (held && Math.abs(goal.s - s) < 0.5) return { s, r: step(tool.r, goal.r, SPEED.across * delta) };
	return { s, r: step(tool.r, held ? CLEAR : Math.max(CLEAR, goal.r), SPEED.air * delta) };
}
