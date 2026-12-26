/** How bright red, amber and green are, 0 to 1. */
export type Lamps = readonly [red: number, amber: number, green: number];

type Step = readonly [seconds: number, lamps: Lamps];

const dark: Lamps = [0, 0, 0];
const red: Lamps = [1, 0, 0];
const amber: Lamps = [0, 1, 0];
const green: Lamps = [0, 0, 1];
const blink: Step[] = [[0.5, dark], [0.5, green]];

/** When it wakes up: a breath, every lamp once, all together, and another breath. */
const test: Step[] = [[0.2, dark], [0.2, red], [0.2, [1, 1, 0]], [0.7, [1, 1, 1]], [0.45, dark]];
const round: Step[] = [[2.2, red], [1, [1, 1, 0]], [1.7, green], ...blink, ...blink, ...blink, [1.2, amber]];

const long = (steps: Step[]) => steps.reduce((sum, [seconds]) => sum + seconds, 0);
export const ROUND = long(round);
export const TEST = long(test);

function at(steps: Step[], time: number): Lamps {
	let left = time;
	return steps.find(([seconds]) => (left -= seconds) < 0)?.[1] ?? steps.at(-1)![1];
}

/** What the controller switches on, `time` seconds after it has woken up. */
export const signal = (time: number): Lamps => (time < TEST ? at(test, time) : at(round, (time - TEST) % ROUND));

/** LEDs answer fast but softly: they come on a little quicker than they go out. */
export const fade = (from: number, to: number, seconds: number) => to + (from - to) * Math.exp(-seconds / (to > from ? 0.045 : 0.075));

/** Radians a second. It turns faster while it is being worked on, and more slowly once it settles in front of the visitor. */
const REST = 1.2;

/**
 * Since when it has been awake. It sleeps in the bar and while the lathe spins, because nobody could see the test. Its foot
 * is turned last, so it may fall asleep once more: the breath before the test hides that.
 */
export function awaken(awake: number | undefined, now: number, free: boolean, ahead: boolean, turning: number): number | undefined {
	if (!free || turning > REST) return undefined;
	return awake ?? (ahead ? now : undefined);
}
