import { describe, expect, it } from 'vitest';
import { apart } from './apart.ts';

describe('the numbers under the part', () => {
	it('stay where they belong as long as there is room', () => {
		expect(apart([40, 100, 300], 26, 554)).toEqual([40, 100, 300]);
	});

	it('make room for each other, and stay in their order and on the paper', () => {
		const places = apart([1, 2, 3, 280, 552, 553], 26, 554);
		for (const [i, place] of places.slice(1).entries()) expect(place - places[i]!).toBeGreaterThan(25);
		expect(places[0]).toBeGreaterThanOrEqual(13);
		expect(places.at(-1)).toBeLessThanOrEqual(541);
	});
});
