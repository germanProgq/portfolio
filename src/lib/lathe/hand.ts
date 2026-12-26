import { Finish } from './finish.ts';
import { NOSE, RAW, SAMPLES, STEP } from './profile.ts';

/** How far along the bar the visitor may cut before the jaws are in the way. */
export const REACH = 168;
/** Any thinner and the bar would snap. */
export const THINNEST = 3;
/** Taking off less than this, in millimetres, is no cut. The bar is kept with fewer digits than the tool, so a tool that rests in it would cut forever. */
const DUST = 1e-3;

/** What the tool takes off on its way. */
export interface Chip {
	/** Square millimetres of the outline. */
	metal: number;
	/** How much of the way was left when it met the metal, 0 to 1. */
	share: number;
	/** Millimetres of air between the edge and the bar where it ends. */
	gap: number;
}

/** The visitor's bars: how many they have used up, a radius and a finish for every sample, and where their tool is. */
export interface Hand {
	used: number;
	draw: (out: Float32Array, bar: number) => void;
	s: number;
	r: number;
	/** Whether the last move cut anything, and what. */
	bite: boolean;
	chip: Chip;
	/** What the tool would take off on a straight way there. */
	probe: (s: number, r: number) => Chip;
}

export interface Bench extends Hand {
	/** The next bar is on its way in, and the tool has to wait. */
	changing: boolean;
	/** Moves the tool there in a straight line, cutting whatever is in the way. */
	move: (s: number, r: number) => void;
	/** Puts the bar aside and takes a new one. */
	fresh: () => void;
	/** Share of the steel removed from the part that can be cut, 0 to 1. */
	gone: () => number;
	thinnest: () => number;
}

interface Steel {
	radii: Float32Array;
	finishes: Float32Array;
}

const LAST = Math.round(REACH / STEP);
const SPREAD = Math.round(NOSE / STEP);

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const within = (s: number, r: number) => ({ s: clamp(s, 0, REACH), r: clamp(r, THINNEST, RAW + 14) });
const raw = (): Steel => ({ radii: new Float32Array(SAMPLES).fill(RAW), finishes: new Float32Array(SAMPLES).fill(Finish.Raw) });

/** Presses the round nose of the tool into a bar at one place. Tells how much metal was there, or how much air. */
function press({ radii, finishes }: Steel, s: number, r: number): Omit<Chip, 'share'> {
	const middle = Math.round(s / STEP);
	let metal = 0;
	let gap = Infinity;
	for (let d = -SPREAD; d <= SPREAD; d++) {
		const i = middle + d;
		if (i < 0 || i > LAST) continue;
		const target = r + NOSE - Math.sqrt(Math.max(0, NOSE ** 2 - (d * STEP) ** 2));
		const deep = radii[i]! - target;
		gap = Math.min(gap, Math.max(0, -deep));
		if (deep < DUST) continue;
		metal += deep * STEP;
		radii[i] = target;
		finishes[i] = Finish.Turned;
	}
	return { metal, gap };
}

/** Leads the tool through a bar in a straight line. */
function carve(bar: Steel, from: { s: number; r: number }, to: { s: number; r: number }): Chip {
	const steps = Math.max(1, Math.ceil(Math.hypot(to.s - from.s, to.r - from.r) / STEP));
	let all: Chip = { metal: 0, share: 0, gap: 0 };
	for (let i = 1; i <= steps; i++) {
		const t = i / steps;
		const { metal, gap } = press(bar, from.s + (to.s - from.s) * t, from.r + (to.r - from.r) * t);
		all = { metal: all.metal + metal, share: all.metal || !metal ? all.share : 1 - (i - 1) / steps, gap };
	}
	return all;
}

/** The last bar in the workshop belongs to whoever is visiting. */
export function bench(): Bench {
	const bar = raw();
	/** The bar before this one, which can still be seen on its way out. */
	const before = raw();
	const trial = raw();
	const lay = (from: Steel, to: Steel) => {
		to.radii.set(from.radii);
		to.finishes.set(from.finishes);
	};

	const own: Bench = {
		used: 0,
		changing: false,
		s: 10,
		r: RAW + 9,
		bite: false,
		chip: { metal: 0, share: 0, gap: 9 },
		draw(out, index) {
			const { radii, finishes } = index < own.used ? before : bar;
			for (let i = 0; i < SAMPLES; i++) {
				out[i * 4] = radii[i]!;
				out[i * 4 + 2] = finishes[i]!;
			}
		},
		probe(s, r) {
			lay(bar, trial);
			return carve(trial, own, within(s, r));
		},
		move(s, r) {
			const to = within(s, r);
			own.chip = carve(bar, own, to);
			own.bite = own.chip.metal > 0;
			Object.assign(own, to);
		},
		fresh() {
			lay(bar, before);
			lay(raw(), bar);
			Object.assign(own, { used: own.used + 1, s: 10, r: RAW + 9, bite: false });
		},
		gone() {
			let left = 0;
			for (let i = 0; i <= LAST; i++) left += bar.radii[i]! ** 2;
			return 1 - left / ((LAST + 1) * RAW ** 2);
		},
		thinnest: () => bar.radii.reduce((low, radius) => Math.min(low, radius), RAW)
	};
	return own;
}
