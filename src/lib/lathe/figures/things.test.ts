import { describe, expect, it } from 'vitest';
import { rests } from '../pieces.ts';
import { lid, lift } from './auctions.ts';
import { drew } from './promdesign.ts';
import { burning } from './residents.ts';

const seconds = Array.from({ length: 1500 }, (_, i) => i / 100);
/** The largest change from one hundredth of a second to the next. */
const jump = (values: number[]) => Math.max(...values.slice(1).map((value, i) => Math.abs(value - values[i]!)));

describe('the lid of the gift', () => {
	const heights = seconds.map(lift);
	it('waits, opens, and is closed again long before the next time', () => {
		expect(lift(0)).toBe(0);
		expect(lift(0.7)).toBe(0);
		expect(lift(3)).toBeGreaterThan(0.9);
		expect(heights.slice(460).every((height) => height === 0)).toBe(true);
	});
	it('never sinks into the box and never jumps', () => {
		expect(Math.min(...heights)).toBeGreaterThanOrEqual(0);
		expect(jump(heights)).toBeLessThan(0.05);
	});
	it('moves only while the box rests: it drops within a quarter of a second when that ends, and opens again at the next rest', () => {
		const height = lid();
		const film = (from: number, to: number, resting: boolean) => Array.from({ length: (to - from) * 60 }, (_, i) => height(from + i / 60, resting));
		expect(Math.max(...film(0, 9, false))).toBe(0);
		expect(film(9, 12, true).at(-1)).toBeGreaterThan(0.9);
		const fall = film(12, 13, false);
		expect(fall[1]).toBeGreaterThan(0.9);
		expect(Math.max(...fall.slice(15))).toBeLessThan(0.06);
		expect(fall.at(-1)).toBe(0);
		expect(film(13, 16, true).at(-1)).toBeGreaterThan(0.9);
	});
});

describe('a piece rests', () => {
	const away = { rest: 1, quick: 0 };
	it('when it is finished, its spindle hardly turns and the tools have gone', () => {
		expect(rests(away, true, -0.1)).toBe(true);
	});
	it.each([
		['it is still being cut or parted off', away, false, 0],
		['the spindle runs', away, true, -1.3],
		['a tool comes back', { ...away, rest: 0.95 }, true, 0],
		['the bar runs past on a ride', { ...away, quick: 1 }, true, 0]
	])('but not while %s', (_, act, whole, rate) => {
		expect(rests(act, whole, rate)).toBe(false);
	});
});

describe('the lights of the house', () => {
	const homes = Array.from({ length: 96 }, (_, i) => i + 2);
	it('are off while the house is being cut, and the entrance comes first', () => {
		expect([0, 1, ...homes].every((lamp) => burning(lamp, 0) === 0)).toBe(true);
		expect(burning(0, 1.2)).toBe(1);
		expect(homes.every((lamp) => burning(lamp, 1.2) === 0)).toBe(true);
	});
	it('burn in most windows in the evening, but not in all of them', () => {
		const lit = homes.filter((lamp) => burning(lamp, 5) > 0.99).length;
		expect(lit).toBeGreaterThan(70);
		expect(lit).toBeLessThan(96);
	});
	it('let a few people come and go, softly, and leave the entrance alone', () => {
		const later = Array.from({ length: 6000 }, (_, i) => 5 + i / 50);
		const nights = homes.map((lamp) => later.map((t) => burning(lamp, t)));
		const restless = nights.filter((night) => Math.max(...night) - Math.min(...night) > 0.9).length;
		expect(restless).toBeGreaterThan(8);
		expect(restless).toBeLessThan(35);
		expect(Math.max(...nights.map(jump))).toBeLessThan(0.05);
		expect(later.every((t) => burning(0, t) === 1)).toBe(true);
	});
});

describe('the compass', () => {
	it('rests first, gathers speed, then draws evenly', () => {
		expect(drew(0.7)).toBe(0);
		expect(drew(1.2) - drew(1.1)).toBeLessThan(drew(2.4) - drew(2.3));
		expect(drew(10) - drew(9)).toBeCloseTo(drew(20) - drew(19), 9);
		expect(jump(seconds.map(drew))).toBeLessThan(0.006);
	});
});
