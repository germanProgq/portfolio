import { pieceAt, pieceOf } from './bar.ts';
import { RUBS } from './cues.ts';
import { clamp, mix, type Act } from './director.ts';
import type { Hand } from './hand.ts';
import { parts } from './parts.ts';
import { career, CUTTING, job, KERF, RAW, secondAt, STEP, type Feature } from './profile.ts';
import type { Moment } from './stage.ts';

/**
 * A sound that starts now comes to the ear later than the picture to the eye, with wireless headphones a sixth of a
 * second. But the picture glides after the page, so where it will be by then is known: that is what the sound is told.
 */

/** Feeding this many millimetres a second is a full cut. */
export const FULL = 22;
/** How quickly the picture glides after the page: two thirds of the way in 1 / GLIDE seconds. */
export const GLIDE = 10;
/** Seconds over which the speed of the tool is measured: one frame. */
export const FRAME = 1 / 60;

/** Where the picture will be in `h` seconds. It is at `u` now, and glides after a page that is at `aim` and scrolls at `speed`. */
export function coming(u: number, aim: number, speed: number, h: number): number {
	const lag = speed / GLIDE;
	return aim + speed * h - lag + (u - aim + lag) * Math.exp(-h * GLIDE);
}

/** Between two passes over the same metal the tool winds back through the air. */
function inMetal(features: Feature[], s: number): boolean {
	const { feature, turning } = job(features, s);
	const travel = turning * feature.passes;
	return travel >= feature.passes - 1 || travel % 1 <= CUTTING;
}

/** What the tool does at one place of the programme, worked out without shaping any metal. */
export function work(act: Pick<Act, 'cut' | 'quick'>): Pick<Moment, 'piece' | 'done' | 'parted' | 'milling'> & { bites: boolean } {
	const piece = pieceOf(act.cut);
	const { from, to } = pieceAt(piece);
	const s = act.cut - from;
	const parted = clamp((act.cut - to) / KERF);
	const part = parts[piece - 1];
	const features = piece ? part?.program().features : career;
	const busy = !!features && s > 0 && act.cut < to;
	const second = busy && act.quick <= 0.5 ? secondAt(features, s) : undefined;
	const bites = busy && (act.quick > 0.5 || (second ? second.bites : inMetal(features, s)));
	return {
		piece: Math.min(piece, parts.length + 1),
		done: clamp(s / (to - from)),
		parted,
		milling: (s < (part?.milled ?? 0) && act.quick < 0.5) || second?.by === 'mill',
		bites: bites || (parted > 0 && parted < 1)
	};
}

/** Millimetres from the axis. Only a tool that is held comes closer to the bar than this, so any other will not touch it either. */
const HELD = RAW + 2.9;
/** Closer than this many millimetres, the edge lies in its groove. */
const CLOSE = 0.05;
/** Seconds of the visitor's cut that are heard as one. A mouse that creeps takes the metal off in single grains, and a hand hesitates. */
const MEMORY = 0.15;
/** A hand that takes this many square millimetres off the outline in a second is hard at work. */
const STRONG = 300;

/** The edge of the visitor's tool: how hard it is at work, 0 to 1, and how deep in the metal, in mm. */
export interface Edge {
	push: number;
	deep: number;
}
const AIR: Edge = { push: 0, deep: 0 };

/** What came off between two moments, and how far the tool went along the bar for it. */
interface Grain {
	from: number;
	to: number;
	metal: number;
	way: number;
}

const sum = (grains: Grain[], what: 'metal' | 'way') => grains.reduce((all, grain) => all + grain[what], 0);

/** Adds the latest grain, and forgets what is too long ago. Nothing is left once no metal has come off for a while. */
const keep = (grains: Grain[], grain: Grain): Grain[] => {
	const lately = [...grains, grain].filter(({ to }) => to > grain.to - MEMORY);
	return sum(lately, 'metal') > 0 ? lately : [];
};

const weigh = (grains: Grain[]): Edge => {
	if (!grains.length) return AIR;
	const metal = sum(grains, 'metal');
	const push = clamp(metal / (grains.at(-1)!.to - grains[0]!.from) / STRONG);
	// Whatever comes off can be heard, however little it is.
	return { push: mix(RUBS, 1, push), deep: metal / Math.max(STEP, sum(grains, 'way')) };
};

/**
 * Watches the visitor's own tool. Tells, once per frame, how it will be cutting `h` seconds from now if the hand goes on as it
 * does. How a hand sets out, and when it stops, nobody can know: those two are as late as the device is.
 */
export function cutter(hand: Hand): (delta: number, h: number) => Edge {
	let clock = 0;
	let at = { s: hand.s, r: hand.r };
	let speed = { s: 0, r: 0 };
	/** Since the edge met the metal. */
	let lately: Grain[] = [];
	let edge = AIR;

	const ahead = (h: number): Edge => {
		const { metal, share, gap } = hand.probe(at.s + speed.s * h, at.r + speed.r * h);
		return gap > CLOSE ? AIR : weigh(keep(lately, { from: clock + h * (1 - share), to: clock + h, metal, way: Math.abs(speed.s) * h }));
	};

	return (delta, h) => {
		// Some browsers show two frames at the same time.
		if (delta <= 0) return edge;
		const { s, r, bite, chip } = hand;
		const way = { s: s - at.s, r: r - at.r };
		// A mouse counts in whole pixels, so the further ahead, the longer its speed is taken over.
		const blend = h > 0 ? 1 - Math.exp((-3 * delta) / h) : 1;
		speed = { s: mix(speed.s, way.s / delta, blend), r: mix(speed.r, way.r / delta, blend) };
		at = { s, r };
		clock += delta;
		const held = r < HELD;
		lately = held && chip.gap < CLOSE ? keep(lately, { from: clock - delta * chip.share, to: clock, metal: bite ? chip.metal : 0, way: Math.abs(way.s) }) : [];
		edge = held && h > 0 ? ahead(h) : weigh(lately);
		return edge;
	};
}

/** What is heard in one frame: what will be on stage by the time the sound arrives. */
export interface Heard extends Moment {
	/** How deep the visitor's own tool sits in the metal, in mm. The programme does not say. */
	deep: number;
}

/** The moment that belongs to a sound: `now` is on stage, `then` will be in `h` seconds, and `next` one frame after that. */
export function foresee(now: Moment, then: Act, next: Act, edge: Edge, h = 0): Heard {
	const { bites, ...where } = work(then);
	const fed = Number(bites) * clamp((next.cut - then.cut) / FRAME / FULL);
	const { push, deep } = then.hand === 1 ? edge : { push: fed, deep: 0 };
	return { ...now, ...then, ...where, feed: push, deep, run: (next.fed - then.fed) / FRAME, busy: (now.busy ?? 0) - h };
}
