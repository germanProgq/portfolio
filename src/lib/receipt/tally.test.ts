import { describe, expect, it } from 'vitest';
import { bench, REACH } from '../lathe/hand.ts';
import { RAW, SAMPLES } from '../lathe/profile.ts';
import { tally } from './tally.ts';

type Cut = [s: number, r: number];

/** What the receipt says about a bar after the tool went along these points. */
const after = (...cuts: Cut[]) => {
	const own = bench();
	const all = new Float32Array(SAMPLES * 4);
	for (const [s, r] of cuts) own.move(s, r);
	own.draw(all, own.used);
	return { ...tally(all.filter((_, i) => i % 4 === 0)), share: own.gone() };
};

/** Turned down to one diameter from the free end up to `s`, then out of the metal. */
const shoulder = (s: number, r: number): Cut[] => [[0, RAW + 5], [0, r], [s, r], [s, RAW + 5]];

/** Straight in, along for `wide` mm, and out again. */
const groove = (s: number, r: number, wide = 0): Cut[] => [[s, RAW + 5], [s, r], [s + wide, r], [s + wide, RAW + 5]];

describe('tally', () => {
	it('sees that nothing has been cut', () => {
		const bar = after();
		expect(bar).toMatchObject({ length: REACH, raw: true, gone: 0, kilos: 0, steps: [{ wide: 60, long: REACH }], more: 0 });
		expect(bar.thin.wide).toBe(60);
	});

	it('weighs the chips', () => {
		// 168 mm of 60 mm steel weigh 3.73 kg. Down to 30 mm all the way, a quarter of it is left.
		const thin = after(...shoulder(REACH, RAW / 2));
		expect(thin.gone).toBeCloseTo(0.75, 2);
		expect(thin.kilos).toBeCloseTo(2.8, 1);
		expect(thin.gone).toBeCloseTo(thin.share, 3);
	});

	it('lists the steps from the free end, and their lengths add up', () => {
		const { steps } = after(...shoulder(100, 25), ...shoulder(60, 18), ...shoulder(20, 9));
		expect(steps.map((step) => Math.round(step.wide))).toEqual([18, 36, 50, 60]);
		for (const [i, long] of [21, 40, 40, 67].entries()) expect(Math.abs(steps[i]!.long - long)).toBeLessThanOrEqual(1);
		expect(steps.reduce((sum, step) => sum + step.long, 0)).toBe(REACH);
	});

	it('finds the thinnest place, in the middle of a flat one', () => {
		const { thin, raw } = after([80, RAW + 5], [80, 6], [100, 6], [100, RAW + 5]);
		expect(raw).toBe(false);
		expect(thin.wide).toBeCloseTo(12, 1);
		expect(thin.at).toBeCloseTo(90, 0);
	});

	it('gives untouched stock its full size, right up to the wall of a groove', () => {
		const { steps } = after([60, RAW + 5], [60, 12], [90, 12], [90, RAW + 5]);
		expect(steps.map((step) => step.wide)).toEqual([60, 24, 60]);
	});

	it('never lists the same diameter twice in a row, because that would be one step', () => {
		const steps = after(...groove(20, 5, 24), ...groove(90, 18), [90, 18], [104, 7], [104, RAW + 5], ...groove(130, 3, 16)).steps.filter((step) => !step.groove);
		expect(steps.length).toBeGreaterThan(3);
		for (const [i, step] of steps.slice(1).entries()) expect(step.wide).not.toBeCloseTo(steps[i]!.wide, 1);
	});

	it('calls narrow cuts grooves, with the size of their floor, and does not split the step they are in', () => {
		const { steps, thin, more } = after(...shoulder(60, 20), ...groove(20, 8.4), ...groove(40, 11, 2), ...groove(110, 15));
		expect(steps.map((step) => step.groove)).toEqual([false, true, true, false, true]);
		expect(steps.map((step) => step.wide)).toEqual([40, 16.8, 22, 60, 30].map((wide) => expect.closeTo(wide, 1)));
		expect(steps.map((step) => step.long)).toEqual([61, 3, 5, 107, 3]);
		expect(thin.wide).toBeCloseTo(steps[1]!.wide, 5);
		expect(more).toBe(0);
	});

	it('numbers them in their order along the part', () => {
		const { steps } = after(...shoulder(60, 20), ...groove(20, 8), ...groove(61, 11), ...groove(110, 15));
		for (const [i, step] of steps.slice(1).entries()) expect(step.at).toBeGreaterThan(steps[i]!.at);
	});

	it('does not take a waist or a cut at the free end for a groove', () => {
		const wave = Array.from({ length: 120 }, (_, i): Cut => [20 + i, 18 + 5 * Math.cos((i / 20) * 2 * Math.PI)]);
		expect(after([20, RAW + 5], ...wave, [140, RAW + 5]).steps.some((step) => step.groove)).toBe(false);
		expect(after(...shoulder(3, 10)).steps[0]).toMatchObject({ groove: false, wide: expect.closeTo(20, 1), long: 4 });
	});

	it('says how many grooves it left out, and never leaves out the thinnest place', () => {
		const { steps, thin, more } = after(...Array.from({ length: 20 }, (_, i) => groove(4 + i * 8, 24 - ((i * 7) % 20))).flat());
		expect(steps.filter((step) => step.groove).length + more).toBe(20);
		expect(Math.min(...steps.map((step) => step.wide))).toBeCloseTo(thin.wide, 5);
	});

	it('never lists more than six steps, however wild the part is', () => {
		const wild = Array.from({ length: 40 }, (_, i): Cut => [i * 4, 12 + 11 * Math.sin(i * 1.7)]);
		const { steps } = after(...wild);
		expect(steps.length).toBeGreaterThan(2);
		expect(steps.length).toBeLessThanOrEqual(6);
		expect(steps.reduce((sum, step) => sum + (step.groove ? 0 : step.long), 0)).toBe(REACH);
	});

	it('does not call a shaky hand a step', () => {
		const shaky = Array.from({ length: 80 }, (_, i): Cut => [i * 2.2, 20 + 0.4 * Math.sin(i)]);
		expect(after([0, RAW + 5], [0, 20], ...shaky).steps).toHaveLength(1);
	});
});
