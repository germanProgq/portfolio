import { along, way } from './bar.ts';
import { ease, mix, span, type Act } from './director.ts';
import { blend } from './poses.ts';

/** Seconds a journey takes: a long one is faster, not longer. */
export const lasting = (a: Act, b: Act) => 0.75 + 0.85 * (1 - Math.exp(-way(a, b) / 300));

/** 0 at both ends of a journey, 1 for most of it. */
const under = (t: number, edge: number) => ease(span(t, 0, edge)) * (1 - ease(span(t, 1 - edge, 1)));

/**
 * One moment of a journey between two places anywhere on the page, `t` from 0 to 1. The bar runs through the chuck past
 * the tool, forwards or backwards, and the camera takes the straight way, standing back a little when the way is long.
 */
export function between(a: Act, b: Act, t: number): Act {
	if (t <= 0) return a;
	if (t >= 1) return b;
	const k = ease(t);
	const far = way(a, b);
	const busy = far > 1 ? under(t, 0.16) : 0;
	const flips = a.side !== b.side;
	// The tool changes sides while it is out of the picture.
	const working = busy * (flips ? 1 - under(span(t, 0.28, 0.72), 0.4) : 1);
	const pose = blend(a.pose, b.pose, k);
	const back = 1 + 0.32 * Math.sin(Math.PI * k) * (1 - Math.exp(-far / 260));
	return {
		...along(a, b, k),
		pose: { ...pose, tall: pose.tall * back, wide: pose.wide * back },
		quick: Math.max(mix(a.quick, b.quick, k), busy),
		open: Math.max(mix(a.open, b.open, k), busy * Math.min(1, Math.abs(b.fed - a.fed) / 20)),
		rest: Math.min(1, mix(a.rest, b.rest, k) * (1 - working) + busy - working),
		side: t < 0.5 ? a.side : b.side,
		hand: mix(a.hand, b.hand, k) * (1 - busy),
		sheet: mix(a.sheet, b.sheet, k),
		away: mix(a.away, b.away, ease(b.away > a.away ? span(t, 0, 0.5) : span(t, 0.5, 1))),
		slid: mix(a.slid, b.slid, k),
		skip: Math.max(a.skip, b.skip)
	};
}

export interface Journey {
	/** The picture at this moment, on the way to wherever the page is now. */
	at: (now: number, to: Act) => Act;
	/** 0 at the start, 1 on arrival. */
	done: (now: number) => number;
	/** Where it was heading last. */
	goal: () => Act;
}

/** Sets out from what is on screen. If that is a journey itself, it plays on underneath, so nothing ever stops short. */
export function journey(from: Act, to: Act, start: number, before?: Journey): Journey {
	const time = lasting(from, to);
	const done = (now: number) => Math.min(1, (now - start) / time);
	let goal = to;
	const leave = (now: number) => (before ? before.at(now, before.goal()) : from);
	return {
		done,
		at(now, there) {
			goal = there;
			return done(now) < 1 ? between(leave(now), there, done(now)) : there;
		},
		goal: () => goal
	};
}
