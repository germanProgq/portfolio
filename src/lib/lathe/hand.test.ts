import { describe, expect, it } from 'vitest';
import { bench, REACH, THINNEST } from './hand.ts';
import { Finish } from './finish.ts';
import { RAW, SAMPLES, STEP } from './profile.ts';

const radiusAt = (out: Float32Array, s: number) => out[Math.round(s / STEP) * 4]!;

describe('bench', () => {
	it('starts with an untouched bar', () => {
		const own = bench();
		expect(own.gone()).toBeCloseTo(0, 6);
		expect(own.thinnest()).toBe(RAW);
	});

	it('cuts everything between two far apart drags', () => {
		const own = bench();
		const out = new Float32Array(SAMPLES * 4);
		own.move(20, 22);
		own.move(120, 22);
		own.draw(out, 0);
		for (let s = 20; s <= 120; s += 1) expect(radiusAt(out, s), `at ${s}`).toBeCloseTo(22, 1);
		expect(out[Math.round(60 / STEP) * 4 + 2]).toBe(Finish.Turned);
		expect(radiusAt(out, 140)).toBe(RAW);
		expect(own.bite).toBe(true);
	});

	it('never puts metal back', () => {
		const own = bench();
		own.move(50, 15);
		const before = own.gone();
		own.move(50, RAW + 5);
		own.move(80, RAW + 5);
		expect(own.gone()).toBeGreaterThanOrEqual(before);
		expect(own.bite).toBe(false);
	});

	it('cuts nothing while the tool rests in the metal, however deep', () => {
		const own = bench();
		for (let r = RAW - 1; r > THINNEST; r -= 0.137) {
			own.move(60, r);
			expect(own.bite, `down to ${r}`).toBe(true);
			own.move(60, r);
			expect(own.bite, `resting at ${r}`).toBe(false);
		}
	});

	it('tells how much metal comes off, from where on, and how much air is left', () => {
		const own = bench();
		own.move(20, 24);
		own.move(60, 24);
		expect(own.chip).toMatchObject({ share: 1, gap: 0 });
		expect(own.chip.metal).toBeCloseTo(40 * 6, 0);
		own.move(60, RAW + 4);
		own.move(100, RAW + 4);
		expect(own.chip.metal).toBe(0);
		expect(own.chip.gap).toBeCloseTo(4, 1);
		own.move(100, RAW - 4);
		expect(own.chip.share).toBeCloseTo(0.5, 1);
	});

	it('tries a way out without touching the bar', () => {
		const own = bench();
		own.move(20, 24);
		const [before, tried] = [own.gone(), own.probe(60, 24)];
		expect(own.gone()).toBe(before);
		own.move(60, 24);
		expect(own.chip).toEqual(tried);
	});

	it('stops at the jaws and before the bar would snap', () => {
		const own = bench();
		const out = new Float32Array(SAMPLES * 4);
		own.move(-50, -20);
		own.move(9999, -20);
		own.draw(out, 0);
		expect(own.s).toBe(REACH);
		expect(own.thinnest()).toBeGreaterThanOrEqual(THINNEST);
		expect(radiusAt(out, REACH + 3)).toBe(RAW);
	});

	it('gives a new bar', () => {
		const own = bench();
		own.move(50, 10);
		own.fresh();
		expect(own.gone()).toBeCloseTo(0, 6);
	});

	it('still shows the old bar while the new one pushes it out', () => {
		const own = bench();
		const out = new Float32Array(SAMPLES * 4);
		own.move(50, 10);
		own.fresh();
		expect(own.used).toBe(1);
		own.draw(out, 0);
		expect(radiusAt(out, 49)).toBeLessThan(RAW - 5);
		own.draw(out, 1);
		expect(radiusAt(out, 49)).toBe(RAW);
	});
});
