import { REACH } from '../lathe/hand.ts';
import { RAW, STEP } from '../lathe/profile.ts';
import { groovesOf, NARROW } from './grooves.ts';

/** Steel weighs 7.85 g per cubic centimetre: this is kilograms per cubic millimetre. */
const STEEL = 7.85e-6;
/** Lines on the receipt, and how many of them grooves get even if the steps could use them all. */
const MOST = 6;
const GROOVES = 2;
/** The tool itself is this wide, in mm: nothing shorter is a step. */
const LEAST = 2;
/** How much closer to the real outline another step must come to be worth a line on the receipt, in mm² of the side view. */
const WORTH = 10;

/** A stretch of about the same diameter, or a groove in it. All in mm. */
export interface Step {
	groove: boolean;
	wide: number;
	long: number;
	/** Where it begins, from the free end, and where its number belongs in the picture. */
	from: number;
	at: number;
}

export interface Tally {
	/** One radius every `STEP` mm, from the free end to the jaws. */
	radii: Float32Array;
	length: number;
	thin: { at: number; wide: number };
	/** Share of the steel that is on the floor now, 0 to 1, and its weight. */
	gone: number;
	kilos: number;
	/** From the free end on. The steps alone are as long as the part. */
	steps: Step[];
	/** Grooves that found no room on the list. The deepest are always on it. */
	more: number;
	/** Nobody has cut anything yet. */
	raw: boolean;
}

const middle = (sorted: number[]) => sorted[sorted.length >> 1]!;

/** How far every stretch is from the cylinder that the receipt would call it: [where it begins][how long it is, less one]. */
const misses = (slices: number[]) =>
	slices.map((_, from) => {
		const sorted: number[] = [];
		return slices.slice(from).map((r) => {
			sorted.splice(sorted.findLastIndex((one) => one <= r) + 1, 0, r);
			const thick = middle(sorted);
			return sorted.reduce((sum, one) => sum + Math.abs(one - thick), 0);
		});
	});

/** The few cylinders that describe the outline best, one slice per mm: where each of them ends. */
function endsOf(slices: number[], most: number): number[] {
	const miss = misses(slices);

	// For one step, then two, and so on: the best way to cover every beginning of the bar.
	let best = slices.map((_, i) => ({ cost: i + 1 < LEAST ? Infinity : miss[0]![i]!, ends: [i + 1] }));
	let found = best.at(-1)!;
	for (let count = 2; count <= most; count++) {
		const before = best;
		best = before.map((one, i) => {
			let cost = Infinity;
			let from = 0;
			for (let k = 0; k <= i - LEAST; k++) {
				const total = before[k]!.cost + miss[k + 1]![i - k - 1]! + WORTH;
				if (total < cost) [cost, from] = [total, k];
			}
			return cost === Infinity ? { ...one, cost } : { cost, ends: [...before[from]!.ends, i + 1] };
		});
		if (best.at(-1)!.cost < found.cost) found = best.at(-1)!;
	}
	return found.ends;
}

/** What the receipt lists. */
function listed(radii: Float32Array, thin: Tally['thin']): Pick<Tally, 'steps' | 'more'> {
	const { grooves, plain } = groovesOf(radii);
	const perMm = Math.round(1 / STEP);
	const slices = Array.from({ length: REACH }, (_, mm) => plain[mm * perMm + (perMm >> 1)]!);
	const ends = endsOf(slices, MOST - Math.min(GROOVES, grooves.length));
	const steps = ends.map((end, i): Step => {
		const from = ends[i - 1] ?? 0;
		const sorted = slices.slice(from, end).sort((a, b) => a - b);
		const free = grooves.find((groove) => groove.from >= from && groove.from < end)?.from ?? end;
		// The one in the middle, so that a sloping end does not change the diameter of the whole step. A short step is as thin as its thinnest place.
		const wide = end - from > NARROW ? middle(sorted) * 2 : thin.at >= from && thin.at < end ? thin.wide : sorted[0]! * 2;
		return { groove: false, wide, long: end - from, from, at: (from + free) / 2 };
	});
	const deepest = [...grooves].sort((a, b) => a.radius - b.radius).slice(0, MOST - steps.length);
	for (const { from, to, radius } of deepest) steps.push({ groove: true, wide: radius * 2, long: Math.round(to - from), from, at: (from + to) / 2 });
	return { steps: steps.sort((a, b) => a.from - b.from), more: grooves.length - deepest.length };
}

/** Everything the receipt says about a part. Takes a radius for every sample of the bar. */
export function tally(all: Float32Array): Tally {
	const radii = all.slice(0, Math.round(REACH / STEP) + 1);
	const least = radii.reduce((low, r) => Math.min(low, r), RAW);
	const first = radii.findIndex((r) => r <= least + 0.05);
	let last = first;
	while (last < radii.length - 1 && radii[last + 1]! <= least + 0.05) last++;

	const gone = 1 - radii.reduce((sum, r) => sum + r * r, 0) / (radii.length * RAW ** 2);
	const thin = { at: ((first + last) / 2) * STEP, wide: least * 2 };
	return {
		radii,
		length: REACH,
		thin,
		gone,
		kilos: gone * Math.PI * RAW ** 2 * REACH * STEEL,
		...listed(radii, thin),
		raw: least > RAW - 0.05
	};
}
