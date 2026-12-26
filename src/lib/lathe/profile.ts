import { DONE, Finish, REELS, THREAD, type Doing, type Marks, type Second, type Which } from './finish.ts';
import { knurling, slotting, threading } from './second.ts';

/** Everything here is in millimetres. `s` runs from the free end of the bar towards the chuck. */

export const LENGTH = 400;
/** One every 0.2 mm, so six land on every 1.2 mm groove and the pattern cannot beat against the grid. */
export const SAMPLES = 2001;
export const STEP = LENGTH / (SAMPLES - 1);
export const RAW = 30;
/** Length of the career part. */
export const SHAFT = 344;
/** Width of the cut that takes a finished piece off. */
export const KERF = 3;

export interface Feature {
	id: string;
	from: number;
	to: number;
	/** How many times the tool goes over it. Deep cuts take several passes, as on a real lathe. */
	passes: number;
	radius: (s: number) => number;
	finish: (s: number) => Finish;
	/** What another tool does here besides. */
	second?: Second;
}

export const GROOVES = { count: 50, pitch: 1.2, depth: 1, from: 201 };

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => t * t * (3 - 2 * t);
const turned = () => Finish.Turned;
const onReel = (s: number) => REELS.some((reel) => s >= reel.from && s <= reel.to);

/** One feature per job, oldest first. The sizes are the CV's own numbers: see the texts for each label. */
export const career: Feature[] = [
	{
		// 20% less sheet metal: 60 mm becomes 48.
		id: 'aztpa',
		from: 0,
		to: 48,
		passes: 1,
		radius: (s) => RAW * 0.8 - Math.max(0, 2 - s),
		finish: turned
	},
	{
		// Leads poured into the CRM: a funnel.
		id: 'ctr',
		from: 48,
		to: 92,
		passes: 2,
		radius: (s) => (s < 76 ? mix(24, 10, ease((s - 48) / 28) * 0.45 + ((s - 48) / 28) * 0.55) : 10),
		finish: turned
	},
	{
		// Slot games: three reels on one shaft.
		id: 'ayuniqa',
		from: 92,
		to: 148,
		passes: 2,
		radius: (s) => (onReel(s) ? 26 : 17),
		finish: turned,
		second: knurling
	},
	{
		// Drive and sensor telemetry: a trend line, turned.
		id: 'levare',
		from: 148,
		to: 200,
		passes: 2,
		radius: (s) => {
			const t = (s - 148) / 52;
			const fade = Math.min(1, t * 8, (1 - t) * 8);
			return 17 + 4 * t + fade * (2.7 * Math.sin(t * 21) + 1.5 * Math.sin(t * 47 + 1));
		},
		finish: turned
	},
	{
		// About 50 chargers: exactly 50 grooves.
		id: 'pando',
		from: 200,
		to: 262,
		passes: 1,
		radius: (s) => {
			const n = (s - GROOVES.from) / GROOVES.pitch;
			const inside = n >= 0 && n < GROOVES.count;
			return 22 - (inside ? GROOVES.depth * Math.sin(Math.PI * (n % 1)) ** 2 : 0);
		},
		finish: turned
	},
	{
		// 50 ms down to 10 ms: 50 mm down to 10. Fifteen slots in the collar for fifteen exchanges.
		id: 'market',
		from: 262,
		to: 308,
		passes: 5,
		radius: (s) => {
			if (s < 271) return 25;
			// Broken as deep as the thread that will run out here.
			if (s >= 305) return 24 - Math.max(0, 307.6 - s);
			const fillet = 9;
			const edge = Math.min(s - 271, 305 - s);
			return edge >= fillet ? 5 : 5 + fillet - Math.sqrt(fillet ** 2 - (fillet - edge) ** 2) + (edge < 0.4 ? (s < 288 ? 11 : 7) : 0);
		},
		finish: turned,
		second: slotting
	},
	{
		// The current job: a thread that is still being cut. It begins in a groove.
		id: 'positron',
		from: 308,
		to: SHAFT,
		passes: 1,
		radius: (s) => (s < THREAD.to ? THREAD.radius : 21),
		finish: turned,
		second: threading
	}
];

/** Takes the sharp outer corners off by `size`, the way every turned edge is broken. */
export function chamfer(radii: Float32Array, size: number): Float32Array {
	const reach = Math.round(size / STEP);
	return radii.map((radius, i) => {
		let lowest = radius;
		for (let d = -reach; d <= reach; d++) {
			const near = radii[Math.min(radii.length - 1, Math.max(0, i + d))]!;
			lowest = Math.min(lowest, Math.max(near, radius - size + Math.abs(d) * STEP));
		}
		return lowest;
	});
}

/** A list of cuts, and the piece they leave behind, sampled once. */
export interface Program {
	features: Feature[];
	length: number;
	radii: Float32Array;
	finishes: Float32Array;
}

export const place = (i: number) => i * STEP;

const grooved = (s: number) => s >= GROOVES.from && s <= GROOVES.from + GROOVES.count * GROOVES.pitch;

/**
 * The last cut runs on over the place where the piece will be taken off, so no raw rim is left at its foot.
 * `fine` marks places too delicate for the edges to be broken.
 */
export function program(features: Feature[], fine: (s: number) => boolean = () => false): Program {
	const length = features.at(-1)!.to;
	const at = (s: number) => features.find((feature) => s >= feature.from && s < feature.to);
	const foot = features.at(-1)!.radius(length - STEP);
	const spots = Array.from({ length: SAMPLES }, (_, i) => place(i));
	const beyond = (s: number, there: number, further: number) => (s < length + KERF ? there : further);
	const sharp = Float32Array.from(spots, (s) => at(s)?.radius(s) ?? beyond(s, foot, RAW));
	const soft = chamfer(sharp, 0.7);
	return {
		features,
		length,
		radii: soft.map((radius, i) => (fine(spots[i]!) ? sharp[i]! : radius)),
		finishes: Float32Array.from(spots, (s) => at(s)?.finish(s) ?? beyond(s, Finish.Turned, Finish.Raw))
	};
}

export const careerProgram = () => program(career, grooved);

export interface Tool {
	by: Which;
	/** Where the cutting edge is along the bar. */
	s: number;
	/** Its distance from the axis. */
	r: number;
	/** The radius it is cutting away from. */
	stock: number;
	/** 0 when moving through air, 1 when in the metal. */
	bite: number;
	/** It comes from the free end, not from the side. */
	along?: boolean;
	/** What the shader is told about the work of the other tools. */
	marks: Marks;
}

const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));

/** Round nose of the cutting insert, and the share of each pass spent cutting rather than winding back. */
export const NOSE = 1.2;
export const CUTTING = 0.86;

/** How far one piece is. */
export interface Progress {
	/** Millimetres of it that are cut. */
	s: number;
	/** 1 when it is cut in a single pass, however deep. */
	quick: number;
	/** How deep the cut is that takes it off: 1 goes through. */
	off: number;
	/** The turning tool is back at its foot to take it off. */
	leaving?: boolean;
}

/** What is being done once `s` mm of a piece are cut: which feature, how much of it, how far its turning is, how far the work of the other tool, and whether that one is at work now. */
export function job(features: Feature[], s: number) {
	const found = features.findIndex((feature) => s < feature.to);
	const index = found < 0 ? features.length - 1 : found;
	const feature = features[index]!;
	const share = clamp((s - feature.from) / (feature.to - feature.from));
	const { share: extra = 0, first } = feature.second ?? {};
	const turning = clamp((first ? share - extra : share) / (1 - extra));
	const other = extra ? clamp((first ? share : share - 1 + extra) / extra) : 0;
	return { index, feature, share, turning, other, busy: extra > 0 && (first ? other < 1 : other > 0) };
}

/** What another tool than the turning one does there, if it is its turn. */
export function secondAt(features: Feature[], s: number): Doing | undefined {
	const { feature, other, busy } = job(features, s);
	return busy ? feature.second!.at(other) : undefined;
}

/** Where a tool in a hurry rides, and how fast a cut starts to show behind it. */
const HURRY = RAW - 2;
const SHARP = 0.8;

/** Puts in what second tools have made of the turned metal: everything on the features before this one, and here what is done. */
function refine(out: Float32Array, features: Feature[], index: number, [from, to]: [number, number]): void {
	features.slice(0, index + 1).forEach(({ second }, n) => {
		for (let i = 0; second && i < SAMPLES; i++) {
			const s = place(i);
			if (second.on(s) && (n < index || (s >= from && s < to))) out[i * 4 + 2] = second.finish;
		}
	});
}

/** Fills `out` with radius, slope, finish and openness for every sample. Returns where the tool is. */
export function cut({ features, radii, finishes, length }: Program, { s: done, quick, off, leaving }: Progress, out: Float32Array): Tool {
	const { index, feature, share, turning, other, busy } = job(features, done);
	const end = feature.to + (index === features.length - 1 ? KERF : 0);
	const travel = turning * feature.passes;
	const pass = Math.min(feature.passes - 1, Math.floor(travel));
	const again = pass < feature.passes - 1;
	const forward = clamp((travel - pass) / (again ? CUTTING : 1));
	const back = again ? clamp((travel - pass - CUTTING) / (1 - CUTTING)) : 0;
	const s = mix(feature.from, end, forward);
	const straight = mix(feature.from, end, share);
	const depth = (i: number, passes: number) => mix(RAW, radii[i]!, passes / feature.passes);

	for (let i = 0; i < SAMPLES; i++) {
		const here = place(i);
		let radius = RAW;
		let finish: number = Finish.Raw;
		if (here < feature.from) {
			radius = radii[i]!;
			finish = finishes[i]!;
		} else if (here < end) {
			const behind = clamp((s - here) / SHARP + Math.min(0.5, s / SHARP));
			const final = pass === feature.passes - 1;
			const once = clamp((straight - here) / SHARP + Math.min(0.5, straight / SHARP));
			radius = mix(mix(depth(i, pass), depth(i, pass + 1), behind), mix(RAW, radii[i]!, once), quick);
			finish = behind > 0.5 ? (final ? finishes[i]! : Finish.Turned) : pass > 0 ? Finish.Turned : Finish.Raw;
			if (quick > 0.5) finish = once > 0.5 ? finishes[i]! : Finish.Raw;
		}
		out[i * 4] = radius;
		out[i * 4 + 2] = finish;
	}
	const second = feature.second?.at(other);
	const slow = busy && quick <= 0.5;
	refine(out, features, index, slow ? second!.worked : [0, quick > 0.5 ? straight : 0]);
	const marks: Marks = { ...DONE, ...(other > 0 && second?.marks) };
	const neck = partOff(out, length, off);
	relight(out);
	if (slow && !leaving) {
		const { by, s, r, along, bites } = second!;
		return { by, s, r, along, stock: depth(Math.max(0, Math.round(s / STEP)), pass + 1), bite: Number(bites), marks };
	}

	const first = Math.round(feature.from / STEP);
	const final = Math.round(end / STEP) - 1;
	const spread = Math.round(NOSE / STEP);
	// The nose is round, so it rides on whatever is highest under it instead of digging into the last cut.
	const ride = (middle: number, passes: number) => {
		const under = Math.round((middle - NOSE) / STEP);
		let highest = 0;
		for (let d = -spread; d <= spread; d++) {
			const i = clamp(under + d, 0, final);
			const target = i < first ? radii[i]! : depth(i, passes);
			highest = Math.max(highest, target - NOSE + Math.sqrt(Math.max(0, NOSE ** 2 - (d * STEP) ** 2)));
		}
		return highest;
	};

	const home = ease(back);
	const lift = ease(Math.min(1, back * 4, (1 - back) * 4));
	const r = back > 0 ? mix(ride(end, pass + 1), ride(feature.from, pass + 2), home) : ride(s, pass + 1);
	const cutting = done > 0 && done < length && back === 0;
	return {
		by: 'tool',
		s: mix(mix(s, feature.from, home), straight, quick) - NOSE,
		r: mix(off > 0 ? neck : mix(r, RAW + 6, lift), HURRY, quick),
		stock: off > 0 ? neck : depth(clamp(Math.round(s / STEP), 0, final), pass),
		bite: cutting || (off > 0 && off < 1) ? 1 : 0,
		marks
	};
}

/** Sinks the parting cut into the bar behind a piece of this length. Returns the radius that is left there. */
export function partOff(out: Float32Array, length: number, off: number): number {
	const first = Math.ceil(length / STEP);
	const neck = out[first * 4]! * (1 - off);
	if (off <= 0) return neck;
	for (let i = first; place(i) < length + KERF; i++) {
		out[i * 4] = neck;
		out[i * 4 + 2] = Finish.Turned;
	}
	return neck;
}

const REACH = Math.round(24 / STEP);
/** Walls count for less the further away they are, and for nothing at the end of the reach, so no edge shows there. */
const PULL = Float32Array.from({ length: REACH }, (_, d) => (1 - (d / REACH) ** 2) / (Math.max(1, d) * STEP));

/** Works out slope, and how much of the room each spot can see: deep grooves see little and go dark, but no darker than `least`. */
export function relight(out: Float32Array, least = 0): void {
	for (let i = 0; i < SAMPLES; i++) {
		const before = Math.max(0, i - 1);
		const after = Math.min(SAMPLES - 1, i + 1);
		const radius = out[i * 4]!;
		out[i * 4 + 1] = (out[after * 4]! - out[before * 4]!) / ((after - before) * STEP);

		let left = 0;
		let right = 0;
		for (let d = 2; d < REACH; d++) {
			if (i - d >= 0) left = Math.max(left, (out[(i - d) * 4]! - radius) * PULL[d]!);
			if (i + d < SAMPLES) right = Math.max(right, (out[(i + d) * 4]! - radius) * PULL[d]!);
		}
		out[i * 4 + 3] = Math.max(least, 1 - 0.5 * (left / Math.hypot(1, left) + right / Math.hypot(1, right)));
	}
}
