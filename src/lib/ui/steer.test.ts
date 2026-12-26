import { describe, expect, it } from 'vitest';
import { bench, REACH } from '../lathe/hand.ts';
import { RAW, SAMPLES, STEP } from '../lathe/profile.ts';
import { CLEAR, steer } from './steer.ts';

const FRAME = 1 / 60;

/** Leads the tool for a while. `hand` says where the hand is after so many seconds. */
const lead = (own: ReturnType<typeof bench>, seconds: number, held: boolean, hand: (t: number) => { s: number; r: number }) => {
	const path: { s: number; r: number }[] = [];
	for (let t = 0; t < seconds; t += FRAME) {
		const next = steer(own, hand(t), held, FRAME);
		own.move(next.s, next.r);
		path.push({ s: own.s, r: own.r });
	}
	return path;
};

describe('steer', () => {
	it('cuts nothing while the button is up, wherever the hand goes', () => {
		const own = bench();
		lead(own, 3, false, (t) => ({ s: t * 60, r: 30 - t * 20 }));
		expect(own.gone()).toBe(0);
		expect(own.s).toBeCloseTo(REACH, 0);
	});

	it('cuts where the hand is held', () => {
		const own = bench();
		lead(own, 1.5, true, (t) => ({ s: 40 + t * 40, r: 20 }));
		expect(own.thinnest()).toBeCloseTo(20, 1);
		expect(own.gone()).toBeGreaterThan(0.1);
	});

	it('cuts a smooth cone, even when the hand is heard of only now and then', () => {
		const own = bench();
		own.move(100, 28);
		lead(own, 1, true, (t) => {
			const heard = Math.min(0.72, Math.floor(t / 0.06) * 0.06);
			return { s: 100 - heard * 50, r: 28 - heard * 30 };
		});
		const all = new Float32Array(SAMPLES * 4);
		own.draw(all, own.used);
		const [from, to] = [68, 94];
		const radius = (s: number) => all[Math.round(s / STEP) * 4]!;
		const slope = (radius(to) - radius(from)) / (to - from);
		for (let s = from; s <= to; s++) expect(Math.abs(radius(s) - radius(from) - slope * (s - from)), `at ${s}`).toBeLessThan(0.05);
	});

	it('comes down on a hand that is already moving', () => {
		const own = bench();
		own.move(20, CLEAR);
		lead(own, 0.8, true, (t) => ({ s: 60 + t * 75, r: 12 }));
		expect(own.thinnest()).toBeLessThan(13);
	});

	it('travels above the bar to a hand far away, and only then comes down', () => {
		const own = bench();
		own.move(5, CLEAR);
		const path = lead(own, 1.5, true, () => ({ s: 150, r: 15 }));
		for (const { s } of path.filter(({ r }) => r < RAW)) expect(s).toBeCloseTo(150, 0);
		expect(own.thinnest()).toBeCloseTo(15, 1);
	});

	it('backs straight out when let go, without cutting on the way', () => {
		const own = bench();
		lead(own, 1.2, true, () => ({ s: 80, r: 10 }));
		const before = own.gone();
		lead(own, 1, false, () => ({ s: 20, r: 10 }));
		expect(own.gone()).toBe(before);
		expect(own.s).toBeCloseTo(20, 0);
	});

	it('also cuts for a hand beyond the free end or the jaws', () => {
		for (const s of [-30, REACH + 30]) {
			const own = bench();
			lead(own, 1.5, true, () => ({ s, r: 18 }));
			expect(own.thinnest(), `at ${s}`).toBeCloseTo(18, 1);
		}
	});
});
