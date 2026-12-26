import { describe, expect, it } from 'vitest';
import { placeAt, sameIn, scrollFor } from './scroll.ts';

const track = { tops: [0, 900, 2100, 3300], end: 3700 };

describe('placeAt', () => {
	it('counts through the stops', () => {
		expect(placeAt(0, track)).toBe(0);
		expect(placeAt(450, track)).toBeCloseTo(0.5);
		expect(placeAt(900, track)).toBe(1);
		expect(placeAt(2700, track)).toBeCloseTo(2.5);
	});

	it('stays inside the page when the browser overscrolls', () => {
		expect(placeAt(-120, track)).toBe(0);
		expect(placeAt(99999, track)).toBeCloseTo(3.999);
	});

	it('undoes itself', () => {
		for (const y of [0, 100, 899, 900, 2500, 3650]) expect(scrollFor(placeAt(y, track), track)).toBeCloseTo(y, 3);
	});

	it('survives a page with nothing measured yet', () => {
		expect(placeAt(10, { tops: [], end: 0 })).toBe(0);
	});
});

describe('sameIn', () => {
	const turned = { tops: [0, 500, 1400, 2000], end: 2100 };

	it('finds the same place on a page that has changed its shape', () => {
		for (const y of [0, 450, 1500, 2100, 3000]) expect(placeAt(sameIn(y, track, turned), turned)).toBeCloseTo(placeAt(y, track), 5);
	});

	it('keeps the distance to the last stop below it', () => {
		expect(sameIn(4100, track, turned)).toBe(2500);
	});
});
