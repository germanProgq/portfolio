import type { Expression } from './milky-face.ts';

export interface Mood {
	eyes: Expression;
	mouth: Expression;
}

const asleep: Mood = { eyes: 'sleep', mouth: 'sleep' };
const startled: Mood = { eyes: 'wow', mouth: 'wow' };
const happy: Mood = { eyes: 'joy', mouth: 'joy' };
export const awake: Mood = { eyes: 'open', mouth: 'open' };

/** Seconds since she came to rest, until which she looks like this. */
const waking: [until: number, mood: Mood][] = [
	[0.35, asleep],
	[1.6, startled],
	[3, happy]
];
/** She stands in front of the visitor when she is turned away from them by less than this, in radians, and rests when she turns slower than this, in radians a second. */
const FRONT = 0.35;
const RESTING = 1.2;
/** The blade tickles her once it is this deep. */
const FELT = 0.02;

/** How long she has been free and at rest, `delta` seconds later. She waits until she stands in front of the visitor, or nobody would see her wake up. */
export function rested(free: number, done: number, { aside, rate }: { aside: number; rate: number }, delta: number): number {
	if (done < 1) return 0;
	return free > 0 || (Math.abs(aside) < FRONT && Math.abs(rate) < RESTING) ? free + delta : 0;
}

/** Her face `free` seconds after she came to rest. `off` is how deep she is being parted off: that startles her, and then she is happy to go. */
export function moodAt(free: number, off = 0): Mood {
	if (off >= 1) return happy;
	if (off > FELT) return startled;
	return waking.find(([until]) => free < until)?.[1] ?? awake;
}

export interface Spot {
	x: number;
	y: number;
}

/** So far away, in screen heights, that her eyes are halfway to the corner. */
const HALF = 0.3;

/** Where she looks to see `at` from `head`, each from -1 to 1. Both places are in screen heights, right and up. */
export function gaze(at: Spot, head: Spot): Spot {
	const x = at.x - head.x;
	const y = at.y - head.y;
	const far = Math.hypot(x, y) + HALF;
	return { x: x / far, y: y / far };
}

/** How far her eyes turn for every radian the visitor is off to the side, or above. */
const TURN = { x: 3.4, y: 1.5 };

/** Where she looks to keep her eyes on the visitor while the spindle sways: `eye` is where the camera is for her, z straight ahead. */
export const contact = (eye: Spot & { z: number }): Spot => ({
	x: Math.atan2(eye.x, eye.z) * TURN.x,
	y: Math.atan2(eye.y, Math.hypot(eye.x, eye.z)) * TURN.y
});

/** Moves towards the goal a little slower than the eye itself could. */
export const lazily = (from: Spot, to: Spot, delta: number, speed: number): Spot => {
	const k = 1 - Math.exp(-delta * speed);
	return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
};
