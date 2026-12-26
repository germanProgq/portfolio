import { fedFor, own, pieceAt, shove, SLIDE, type Bar } from './bar.ts';
import { parts } from './parts.ts';
import { blend, poses, type Pose, type Shape } from './poses.ts';
import { career } from './profile.ts';

/** Every stop on the page, in order. `u` counts through them: 3.5 is halfway through the fourth. */
export const stops = ['hero', ...career.map((job) => job.id), 'part', ...parts.map((part) => part.id), 'drawing'];
export const firstJob = 1;
export const overview = firstJob + career.length;
export const firstPart = overview + 1;
export const drawing = firstPart + parts.length;

/** Everything on stage at one moment. The bar's own numbers say which pieces there are, and how far each one is. */
export interface Act extends Bar {
	pose: Pose;
	/** 1 when the bar runs through at speed: one pass for everything, however deep. */
	quick: number;
	/** The jaws: 0 holds the bar, 1 lets it slide. */
	open: number;
	/** 0 is in the cut, 1 is parked out of the way. */
	rest: number;
	/** 1 when the tool works from above, -1 when it works from the right of an upright piece. */
	side: 1 | -1;
	/** 1 when the visitor leads the tool. */
	hand: number;
	/** How far the paper has slid over the workshop. */
	sheet: number;
	/** The tailstock: 0 holds the free end of the shaft, 1 has gone. */
	away: number;
	/** Millimetres that the visitor's finished pieces have slid off the bars that pushed them, all together. */
	slid: number;
	/** The visitor's bars that are left out of the count: back up the page, the last one follows right after the last project. */
	skip: number;
}

export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const span = (value: number, from: number, to: number) => clamp((value - from) / (to - from));
export const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** The part of a stop in which its metal is cut. The rest is for arriving and for a look at the result. */
export const CUT = { from: 0.08, to: 0.78 };
export const MADE = { from: 0.13, to: 0.5 };
/** Where in its stop a finished shaft and a finished project start to be taken off, and where the next piece is ready. */
const OFF = { shaft: 0.62, part: 0.79, ready: 0.08 };
/** Share of the work on a milled piece that passes while the turning tool takes over from the mill. */
const SWAP = 0.1;

/** Share of a change of the visitor's bar in which the tool goes over to its foot. */
const OVER = 0.16;
/** Shares of the rest of that change: the new bar begins to push, and the jaws have stopped it. */
const PUSH = 0.39;
const HELD = 0.75;

/** Where a link to a stop lands: on the finished work. */
export const lands = (stop: number) => (stop === 0 ? 0 : stop === overview ? 0.36 : stop === drawing ? 0.5 : stop < overview ? 0.82 : 0.68);
/** This far from there, in stops, a project still stands finished. */
const NEAR = 0.16;

/** A swipe lets go of the page anywhere. Where the page goes on to from there: the next finished piece on its way, unless one is near. */
export function goesOnTo(place: number, from: number): number | undefined {
	const ends = stops.map((_, stop) => stop + lands(stop)).slice(overview);
	if (place === from || place < ends[0]! || place > ends.at(-1)! || ends.some((end) => Math.abs(end - place) < NEAR)) return undefined;
	return place > from ? ends.find((end) => end > place) : ends.findLast((end) => end < place);
}

type Doing = Omit<Act, 'pose' | 'sheet' | 'quick' | 'away' | 'skip'>;

const doing = (bar: Bar, more: Partial<Doing> = {}): Doing => ({ open: 0, rest: 0, side: 1, hand: 0, slid: 0, ...bar, ...more });

/** Taking a finished piece off and bringing fresh bar: plunge, stop the chuck, open the jaws, push, close them. `off` is where the piece is cut through. */
function change(index: number, t: number, off = 0.3): Doing {
	const bar = {
		cut: mix(pieceAt(index).to, pieceAt(index + 1).from, span(t, 0.04, off)),
		fed: mix(fedFor(index), fedFor(index + 1), ease(span(t, 0.44, 0.94)))
	};
	return doing(bar, { open: ease(span(t, 0.38, 0.46)) * (1 - ease(span(t, 0.92, 1))), rest: ease(span(t, off, off + 0.12)) });
}

/** The tool leaves after the cut and comes back to take the piece off. */
const resting = (t: number, from: number, to: number, off: number) => ease(span(t, from, to)) * (1 - ease(span(t, off - 0.07, off)));

function atJob(at: number): Doing {
	const job = Math.max(0, at - firstJob);
	const index = Math.min(career.length - 1, Math.floor(job));
	const { from, to } = career[index]!;
	return doing({ cut: mix(from, to, span(job - index, CUT.from, CUT.to)), fed: fedFor(0) }, { rest: ease(span(at, overview - 0.08, overview + 0.2)) });
}

/** Millimetres of the bar that are cut after this share of the work on a project. */
function worked(index: number, work: number): number {
	const { from, to } = pieceAt(index);
	const { milled } = parts[index - 1]!;
	if (!milled) return mix(from, to, work);
	return mix(from, to, Math.min(work / (1 - SWAP), Math.max(milled / (to - from), (work - SWAP) / (1 - SWAP))));
}

function atPart(at: number): Doing {
	const index = Math.floor(at) - overview;
	const t = at - Math.floor(at);
	const bar = { cut: worked(index, span(t, MADE.from, MADE.to)), fed: fedFor(index) };
	return doing(bar, { rest: 1 - ease(span(t, OFF.ready, MADE.from)) + resting(t, MADE.to, MADE.to + 0.07, OFF.part) });
}

/** The visitor's own bars: `bars` counts how many they have used up, and is halfway between two while they change. */
function atTurn(t: number, bars: number): Doing {
	const index = own + Math.floor(bars);
	const next = bars - Math.floor(bars);
	const bar = { cut: pieceAt(index).from, fed: fedFor(index) };
	const slid = Math.floor(bars) * SLIDE;
	if (next === 0) return doing(bar, { rest: 1 - ease(span(t, 0.12, 0.28)), hand: ease(span(t, 0.12, 0.28)), slid });
	const part = span(next, OVER, 1);
	const now = change(index, part, 0.22);
	const push = shove(span(part, PUSH, 1));
	// The tool lifts, goes over to the foot of the old bar, and comes back to the hand once the jaws hold the new one.
	const [there, back] = [ease(span(next, 0, OVER)), ease(span(part, HELD, 0.94))];
	return {
		...now,
		fed: bar.fed + push.fed,
		slid: slid + push.slid,
		open: ease(span(part, 0.33, 0.41)) * (1 - ease(span(part, HELD - 0.08, HELD))),
		hand: 1 - there + back,
		rest: Math.max(now.rest * (1 - back), 0.6 * there * (1 - there))
	};
}

function metal(at: number, bars: number): Doing {
	if (at < overview) return atJob(at);
	const stop = Math.floor(at);
	const t = at - stop;
	const index = stop - overview;
	const off = index === 0 ? OFF.shaft : OFF.part;
	if (index > 0 && t < OFF.ready) {
		const before = index === 1 ? OFF.shaft : OFF.part;
		return change(index - 1, (t + 1 - before) / (1 + OFF.ready - before));
	}
	if (stop < drawing && t >= off) return change(index, (t - off) / (1 + OFF.ready - off));
	if (index === 0) return doing({ cut: pieceAt(0).to, fed: fedFor(0) }, { rest: ease(span(at, overview - 0.08, overview + 0.2)) * (1 - ease(span(t, off - 0.09, off))) });
	return stop < drawing ? atPart(at) : atTurn(t, bars);
}

/** The camera travels while one stop hands over to the next. It stands the bar up before the words of the first project come, and lays it down once those of the last have gone. */
function travel(border: number) {
	if (border === firstPart) return { from: border - 0.27, to: border + 0.09 };
	return border === drawing ? { from: border - 0.03, to: border + 0.34 } : { from: border - 0.2, to: border + 0.2 };
}

function camera(u: number, shape: Shape): Pose {
	const set = poses[shape];
	const near = clamp(Math.round(u), 1, drawing);
	const { from, to } = travel(near);
	const across = ease(span(u, from, to));
	const view = blend(set[near - 1]!, set[near]!, across);
	// Each view keeps turning slowly while it is held, and hands that motion over to the next one.
	const drift = mix(u - near + 0.5, u - near - 0.5, across);
	return { ...view, yaw: view.yaw + drift * 5 * (1 - view.paper) };
}

/** Where everything on stage is, for a place on the page. The same input always gives the same picture. */
export function direct(u: number, shape: Shape, bars = 0): Act {
	const at = clamp(u, 0, drawing + 0.999);
	const upright = at >= overview + 0.88 && at < drawing - 0.04;
	// The paper comes up behind the bar when that has nearly lain down and the chuck has left the place of the words. Its light comes with it.
	const sheet = ease(span(at, drawing + 0.21, drawing + 0.43));
	return {
		...metal(at, bars),
		skip: at < drawing + OFF.ready ? Math.ceil(bars) : 0,
		side: upright ? -1 : 1,
		quick: 0,
		pose: { ...camera(at, shape), paper: sheet },
		sheet,
		away: ease(span(at, overview + 0.08, overview + 0.32))
	};
}
