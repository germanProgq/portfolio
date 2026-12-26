import { describe, expect, it } from 'vitest';
import { follow, spin, type Spin, type Wish } from './spin.ts';

const TAU = Math.PI * 2;
const idle: Wish = { side: 1, feed: 0, milling: false, facing: false };

const run = (from: Spin, wish: Wish, seconds: number) => {
	const seen = [from];
	for (let i = 0; i < seconds * 60; i++) seen.push(spin(seen.at(-1)!, wish, i / 60, 1 / 60));
	return seen;
};

describe('the spindle', () => {
	it('runs faster the harder the tool bites, and the other way round for an upright piece', () => {
		const slow = run({ turn: 0, rate: 0 }, idle, 2).at(-1)!;
		const fast = run({ turn: 0, rate: 0 }, { ...idle, feed: 1 }, 2).at(-1)!;
		expect(fast.rate).toBeGreaterThan(slow.rate * 5);
		expect(run({ turn: 0, rate: 0 }, { ...idle, side: -1 }, 2).at(-1)!.rate).toBeLessThan(0);
	});

	it.each([-9, -2.4, 0, 2.4, 9])('turns a finished piece towards the visitor within a second and leaves it there (%s)', (rate) => {
		const seen = run({ turn: 3.1, rate }, { ...idle, facing: true }, 4);
		const off = (turn: number) => Math.abs(turn - Math.round(turn / TAU) * TAU);
		for (const { turn } of seen.slice(60)) expect(off(turn)).toBeLessThan(0.25);
		for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i]!.rate - seen[i - 1]!.rate)).toBeLessThan(2.2);
	});

	it.each([undefined, 0.07])('sways as far as the piece allows, and no further (%s)', (sway) => {
		const turns = run({ turn: 0, rate: 0 }, { ...idle, facing: true, sway }, 24).slice(600).map(({ turn }) => Math.abs(turn));
		expect(Math.max(...turns)).toBeCloseTo(sway ?? 0.15, 2);
	});

	it('keeps turning for as long as the tool bites, face or not', () => {
		expect(run({ turn: 0, rate: 0 }, { ...idle, feed: 0.8, facing: true }, 1).at(-1)!.rate).toBeGreaterThan(8);
	});

	it('stands still while the jaws are open, whatever else goes on', () => {
		const seen = run({ turn: 3.1, rate: 9 }, { ...idle, feed: 1, milling: true, open: true }, 4);
		for (const { rate } of seen.slice(60)) expect(Math.abs(rate)).toBeLessThan(0.01);
		// A brake never turns anything back.
		for (let i = 1; i < seen.length; i++) expect(seen[i]!.turn).toBeGreaterThanOrEqual(seen[i - 1]!.turn);
	});

	it.each([-9, 0, 9])('falls into step with a tool without a jump, and stays exactly in step, forwards and backwards (%s)', (rate) => {
		const seen: Spin[] = [{ turn: 40.3, rate }];
		const tie = (i: number) => ({ angle: 2 - Math.abs(i - 90) * 0.08, hold: Math.min(1, i / 20) });
		for (let i = 0; i < 180; i++) seen.push(follow(seen.at(-1)!, tie(i), 1 / 60));
		for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i]!.turn - seen[i - 1]!.turn)).toBeLessThan(0.7);
		for (let i = 20; i < 180; i++) expect(Math.sin(seen[i + 1]!.turn - tie(i).angle)).toBeCloseTo(0, 9);
		expect(Math.abs(seen[21]!.turn - 40.3)).toBeLessThan(TAU);
	});

	it('stands still, facing the visitor, when less motion is wanted', () => {
		expect(spin({ turn: 6.9, rate: 3 }, idle, 0, 0)).toEqual({ turn: TAU, rate: 0 });
	});
});
