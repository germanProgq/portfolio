import { BALL, BOWL, Finish, REELS, SLOTS, THREAD, WHEEL, type Second } from './finish.ts';

/** The ways of the tools that do what turning cannot. All of them come out of the place of the page, like everything else. */

const TAU = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const span = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));
const ease = (t: number) => t * t * (3 - 2 * t);

/** The threading tool starts in the groove at the foot, runs off the free end, and goes back over the crests. */
const WAY = { start: 343.6, end: 301.6, over: 28 };
/** Half as wide as the groove it cuts. */
const WIDE = 2.2;

/** The spindle turns the way it always does, so a right-hand thread has to be cut away from the chuck. One turn is one pitch: that is the whole secret. */
export const threading: Second = {
	share: 0.62,
	finish: Finish.Thread,
	on: (s) => s >= THREAD.from && s < THREAD.to,
	at(t) {
		const way = mix(WAY.start, WAY.end, span(t, 0.12, 0.8));
		const root = THREAD.radius - THREAD.depth;
		const lift = span(t, 0.8, 0.85) - span(t, 0.95, 1);
		const from = way - THREAD.pitch / 2;
		return {
			by: 'thread',
			s: mix(way, WAY.start, ease(span(t, 0.85, 0.95))),
			r: mix(root, WAY.over, ease(lift)),
			bites: way < THREAD.to + WIDE && way > THREAD.from - WIDE,
			// The tool comes from above, a quarter of a turn from where the angles are counted.
			tie: { angle: TAU * (0.75 - (way - THREAD.from) / THREAD.pitch), hold: span(t, 0.02, 0.1) * (1 - span(t, 0.81, 0.92)) },
			worked: [from, THREAD.to],
			marks: { uThread: from }
		};
	}
};

/** This far from the collar the ball of the mill touches nothing. */
const CLEAR = 4.6;

/** The mill goes to and fro along the bar. Each time it is clear of the collar, the spindle brings the next place under it. */
export const slotting: Second = {
	share: 0.4,
	finish: Finish.Slots,
	on: (s) => s >= SLOTS.from && s <= SLOTS.to,
	at(t) {
		const way = span(t, 0.1, 0.94) * SLOTS.count;
		const count = Math.min(SLOTS.count - 1, Math.floor(way));
		const stroke = span(way - count, 0, 0.7);
		const next = count + ease(span(way - count, 0.7, 1));
		const ends = [SLOTS.from - CLEAR, SLOTS.to + CLEAR] as const;
		const s = mix(ends[count % 2]!, ends[1 - (count % 2)]!, stroke);
		const lift = 1 - ease(span(t, 0.03, 0.1)) + ease(span(t, 0.95, 1));
		return {
			by: 'mill',
			s,
			r: SLOTS.radius - SLOTS.depth + 8 * lift,
			bites: stroke > 0 && stroke < 1,
			tie: { angle: TAU * (0.25 + (next - 0.5) / SLOTS.count), hold: span(t, 0.01, 0.08) },
			worked: [SLOTS.from, SLOTS.to],
			marks: { uSlots: [count + Math.floor(stroke), s] }
		};
	}
};

/** What the wheel leaves free at both rims of a reel, and how near to them its middle gets. */
const RIM = 2;
const NEAR = RIM + WHEEL.half;

/** The wheel is pressed into one reel after the other and rolls along it. */
export const knurling: Second = {
	share: 0.36,
	finish: Finish.Knurl,
	on: (s) => REELS.some(({ from, to }) => s >= from + RIM && s <= to - RIM),
	at(t) {
		const way = span(t, 0.1, 1) * REELS.length;
		const n = Math.min(REELS.length - 1, Math.floor(way));
		const step = way - n;
		const { from, to, radius } = REELS[n]!;
		const after = REELS[n + 1]?.from ?? to - 2 * NEAR;
		const lift = 1 - ease(span(step, 0.05, 0.3)) + ease(span(step, 0.78, 1));
		const along = mix(from + NEAR, to - NEAR, span(step, 0.32, 0.75));
		const deep = span(step, 0.27, 0.3);
		return {
			by: 'knurl',
			s: mix(along, after + NEAR, ease(span(step, 0.8, 1))),
			r: radius - 0.3 + 9 * lift,
			bites: deep > 0 && step < 0.78,
			worked: [REELS[0]!.from, deep > 0 ? along + WHEEL.half : from],
			marks: { uKnurl: [from, deep] }
		};
	}
};

/** Before the cup is turned: the mill comes down in line with the bar, goes out in one sweep, and then sinks a bowl into the turning end. */
export const hollowing: Second = {
	share: 0.36,
	first: true,
	finish: Finish.Turned,
	on: () => false,
	at(t) {
		const out = ease(span(t, 0.1, 0.32));
		const sink = span(t, 0.32, 0.84);
		const deep = mix(2 * span(t, 0.05, 0.1), BOWL, sink);
		const floor = Math.max(0, Math.sqrt(BOWL ** 2 - deep ** 2) - BALL);
		return {
			by: 'mill',
			along: true,
			s: mix(deep, -70, ease(span(t, 0.86, 1))) - 14 * (1 - ease(span(t, 0, 0.05))),
			r: floor * (sink > 0 ? 0.5 + 0.5 * Math.cos(sink * TAU * 2.5) : out),
			bites: t > 0.05 && t < 0.84,
			worked: [0, 0],
			marks: { uBowl: [deep, mix(BALL, BOWL, out)] }
		};
	}
};
