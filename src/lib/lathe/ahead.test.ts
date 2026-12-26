import { describe, expect, it } from 'vitest';
import { coming, cutter, foresee, FRAME, FULL, GLIDE, work } from './ahead.ts';
import { fedFor, own, pieceAt } from './bar.ts';
import { direct, drawing, firstJob, firstPart, type Act } from './director.ts';
import { parts } from './parts.ts';
import { bench } from './hand.ts';
import { careerProgram, cut, RAW, SAMPLES } from './profile.ts';
import type { Moment } from './stage.ts';

describe('coming', () => {
	/** The same glide as in the loop, frame by frame, after a page that scrolls evenly and then stops. */
	const glide = (seconds: number, stops: number) => {
		const step = 1e-3;
		return Array.from({ length: seconds / step }, (_, i) => i * step).reduce(
			({ u }, t) => {
				const aim = 0.8 * Math.min(t, stops);
				return { u: u + (aim - u) * (1 - Math.exp(-step * GLIDE)), aim };
			},
			{ u: 0, aim: 0 }
		);
	};

	it('knows where the picture will be while the page goes on, and once it has stopped', () => {
		const [now, then] = [glide(0.5, 9), glide(0.65, 9)];
		expect(coming(now.u, now.aim, 0.8, 0.15)).toBeCloseTo(then.u, 2);
		const [still, later] = [glide(0.55, 0.5), glide(0.75, 0.5)];
		expect(coming(still.u, still.aim, 0, 0.2)).toBeCloseTo(later.u, 2);
	});

	it('says what is there now when nobody looks ahead, and never overshoots a page that stands still', () => {
		expect(coming(1.2, 3, 7, 0)).toBeCloseTo(1.2, 10);
		expect(coming(1.2, 3, 0, 9)).toBeCloseTo(3, 10);
	});
});

describe('work', () => {
	it('sees the tool in the metal exactly where the stage does', () => {
		const out = new Float32Array(SAMPLES * 4);
		const pieces = [{ index: 0, program: careerProgram() }, ...parts.map((part, i) => ({ index: i + 1, program: part.program() }))];
		for (const { index, program } of pieces) {
			const { from, to } = pieceAt(index);
			for (let s = 0.37; s < to - from; s += 2.9) {
				expect(work({ cut: from + s, quick: 0 }).bites, `piece ${index} at ${s}`).toBe(cut(program, { s, quick: 0, off: 0 }, out).bite === 1);
			}
		}
	});

	it('mills what cannot be turned, parts off behind it, and leaves the visitor their bar', () => {
		const milled = parts.findIndex((part) => part.milled) + 1;
		const { from, to } = pieceAt(milled);
		expect(work({ cut: from + 5, quick: 0 })).toMatchObject({ piece: milled, milling: true, bites: true, parted: 0 });
		expect(work({ cut: from + 5, quick: 1 }).milling).toBe(false);
		expect(work({ cut: to + 1.5, quick: 0 })).toMatchObject({ done: 1, parted: 0.5, bites: true });
		expect(work({ cut: to, quick: 0 })).toMatchObject({ done: 1, parted: 0, bites: false });
		expect(work({ cut: pieceAt(own + 2).from, quick: 0 })).toMatchObject({ piece: parts.length + 1, bites: false });
	});
});

describe('cutter', () => {
	const AHEAD = 6;
	/** Leads a tool from place to place, one step a frame. Tells what is cut in each frame, and what the sound was told there. */
	const lead = (own: ReturnType<typeof bench>, steps: { s?: number; r?: number; frames: number }[], ahead = 0) => {
		const cutting = cutter(own);
		return steps.flatMap(({ s = 0, r = 0, frames }) =>
			Array.from({ length: frames }, () => {
				own.move(own.s + s, own.r + r);
				return { cuts: own.bite, ...cutting(FRAME, ahead * FRAME) };
			})
		);
	};
	/** A tool in a groove that is `deep` millimetres deep. */
	const set = (deep: number) => {
		const own = bench();
		own.move(40, RAW - deep);
		return own;
	};
	const loud = (frames: { push: number }[]) => frames.map(({ push }) => push > 0);

	it('tells a skim from a heavy cut, and a slow one from a quick one', () => {
		const at = (deep: number, s: number) => lead(set(deep), [{ s, frames: 20 }]).at(-1)!;
		expect(at(1, 0.5).deep).toBeCloseTo(1, 1);
		expect(at(6, 0.5).deep).toBeCloseTo(6, 0);
		expect(at(6, 0.5).push).toBeGreaterThan(at(1, 0.5).push * 3);
		expect(at(1, 2).push).toBeGreaterThan(at(1, 0.5).push * 2.5);
		expect(at(20, 3).push).toBe(1);
	});

	it('hears a mouse that creeps from pixel to pixel as one even cut', () => {
		const frames = lead(set(3), Array.from({ length: 20 }, () => [{ s: 0.25, frames: 1 }, { frames: 6 }]).flat()).slice(20);
		const pushes = frames.map(({ push }) => push);
		expect(Math.min(...pushes)).toBeGreaterThan(0);
		expect(Math.max(...pushes)).toBeLessThan(Math.min(...pushes) * 2);
	});

	it('sinks while a hand hesitates in the metal, and is gone soon after', () => {
		const cut = lead(set(3), [{ s: 1, frames: 20 }, { frames: 20 }]).slice(19);
		cut.slice(1, 10).forEach(({ push }, i) => expect(push).toBeLessThan(cut[i]!.push));
		expect(loud(cut).indexOf(false) * FRAME).toBeCloseTo(0.16, 1);
	});

	it('is silent in the very frame in which the tool leaves its groove', () => {
		for (const ahead of [0, 0.5]) expect(loud(lead(set(3), [{ s: 1, frames: 10 }, { r: 1, frames: 3 }], ahead).slice(8))).toEqual([true, true, false, false, false]);
	});

	it('hears the tool come down before it is there, when it was asked to', () => {
		const own = bench();
		own.move(40, RAW + 2.8);
		const frames = lead(own, [{ r: -0.2, frames: 40 }, { s: 1, frames: 30 }], AHEAD);
		const [cuts, told] = [frames.findIndex((frame) => frame.cuts), loud(frames).indexOf(true)];
		expect(cuts - told).toBeGreaterThanOrEqual(AHEAD - 1);
		expect(cuts - told).toBeLessThanOrEqual(AHEAD);
		expect(loud(frames.slice(told))).not.toContain(false);
	});

	it('knows a gap in the metal, and the wall behind it, before the tool is there', () => {
		const own = bench();
		// A groove, and then a cut that is not as deep and runs across it.
		for (const [s, r] of [[50, RAW + 9], [50, 9], [70, 9], [70, RAW + 9], [15, RAW + 9], [15, 18]] as const) own.move(s, r);
		const frames = lead(own, [{ s: 1, frames: 80 }], AHEAD);
		const change = (told: boolean, to: boolean, from: number) => frames.findIndex((frame, i) => i >= from && (told ? frame.push > 0 : frame.cuts) === to);
		for (const [to, from] of [[false, 12], [true, 40]] as const) expect(change(false, to, from) - change(true, to, from), `turns ${to}`).toBeGreaterThanOrEqual(AHEAD - 2);
	});

	it('goes on when a browser shows two frames at the same time', () => {
		const own = set(5);
		const cutting = cutter(own);
		own.move(own.s + 1, own.r);
		const { push } = cutting(FRAME, 0);
		expect(push).toBeGreaterThan(0);
		expect(cutting(0, 0).push).toBe(push);
	});

	it('says nothing about a tool that nobody holds', () => {
		const own = bench();
		own.move(40, RAW + 14);
		expect(loud(lead(own, [{ r: -1, frames: 11 }], AHEAD))).not.toContain(true);
	});
});

describe('foresee', () => {
	const now: Moment = { ...direct(firstJob, 'wide'), feed: 0, size: 50, x: 0.2, y: 0, piece: 0, done: 0, parted: 0, run: 0, milling: false };
	const at = (act: Act, by: Partial<Act>) => ({ ...act, ...by });
	const edge = { push: 0.7, deep: 4 };

	it('hears the cut that is about to begin, as hard as the tool will be pushed', () => {
		const then = direct(firstJob + 0.4, 'wide');
		const half = at(then, { cut: then.cut + FULL * FRAME * 0.5 });
		expect(foresee(now, then, half, edge)).toMatchObject({ size: 50, x: 0.2, deep: 0 });
		expect(foresee(now, then, half, edge).feed).toBeCloseTo(0.5, 6);
		expect(foresee(now, then, then, edge).feed).toBe(0);
		// Backwards nothing is cut.
		expect(foresee(now, half, then, edge).feed).toBe(0);
	});

	it('knows how fast the bar runs', () => {
		const then = direct(firstPart + 0.6, 'wide');
		expect(foresee(now, then, at(then, { fed: fedFor(1) - 5 }), edge).run).toBeCloseTo((-5 + fedFor(1) - then.fed) / FRAME, 6);
	});

	it('listens to the visitor once the tool is theirs', () => {
		const mine = direct(drawing + 0.5, 'wide');
		expect(foresee(now, mine, mine, edge)).toMatchObject({ feed: 0.7, deep: 4 });
	});
});
