import { describe, expect, it } from 'vitest';
import { spin } from '../spin.ts';
import { awaken, fade, ROUND, signal, TEST, type Lamps } from './signal.ts';

/** Every lamp picture of a stretch of time, repeats left out. */
const seen = (from: number, to: number) => {
	const looks: string[] = [];
	for (let t = from; t < to; t += 0.02) {
		const look = signal(t).join('');
		if (looks.at(-1) !== look) looks.push(look);
	}
	return looks;
};

describe('the traffic light', () => {
	it('tests all three lamps once, then starts with red', () => {
		expect(seen(0, TEST)).toEqual(['000', '100', '110', '111', '000']);
		expect(signal(TEST + 0.01)).toEqual([1, 0, 0]);
	});

	it('runs a European round of about nine seconds, over and over', () => {
		expect(ROUND).toBeCloseTo(9, 0);
		const once = ['100', '110', '001', '000', '001', '000', '001', '000', '001', '010'];
		expect(seen(TEST, TEST + ROUND - 0.03)).toEqual(once);
		expect(seen(TEST + ROUND * 7 + 0.01, TEST + ROUND * 8 - 0.03)).toEqual(once);
	});

	it('never shows red and green together after the test', () => {
		const clash = ([red, , green]: Lamps) => red > 0 && green > 0;
		for (let t = TEST; t < TEST + ROUND; t += 0.05) expect(clash(signal(t))).toBe(false);
	});

	it('sleeps while the lathe spins and wakes up as it comes to rest', () => {
		let lathe = { turn: 0, rate: 0 };
		let awake: number | undefined;
		const run = (from: number, to: number, feed: number, free = true) => {
			for (let now = from; now < to; now += 1 / 60) {
				lathe = spin(lathe, { side: 1, feed, milling: feed === 1, facing: true }, now, 1 / 60);
				awake = awaken(awake, now, free, Math.cos(lathe.turn) > 0.96, Math.abs(lathe.rate));
			}
			return awake;
		};
		expect(run(0, 6, 1)).toBeUndefined();
		const woke = run(6, 9, 0);
		expect(woke).toBeGreaterThan(6.2);
		expect(woke).toBeLessThan(7.5);
		expect(run(9, 90, 0)).toBe(woke);
		expect(run(90, 91, 0.5)).toBeUndefined();
		expect(run(91, 94, 0)).toBeGreaterThan(91);
		expect(run(94, 95, 0, false)).toBeUndefined();
	});

	it('fades like an LED, whatever the frame rate', () => {
		expect(fade(0, 1, 0.045)).toBeCloseTo(0.63, 2);
		expect(fade(fade(1, 0, 0.02), 0, 0.03)).toBeCloseTo(fade(1, 0, 0.05), 10);
		expect(fade(0.4, 0.4, 1)).toBe(0.4);
	});
});
