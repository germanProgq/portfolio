import { describe, expect, it } from 'vitest';
import { RAW } from '../lathe/profile.ts';
import { dither, photo } from './photo.ts';

const count = (dots: Uint8Array) => dots.reduce((sum, dot) => sum + dot, 0);

describe('dither', () => {
	it('leaves white white, black black, and grey about half full', () => {
		const flat = (light: number) => count(dither(new Float32Array(100 * 100).fill(light), 100)) / 1e4;
		expect(flat(1)).toBe(0);
		expect(flat(0)).toBe(1);
		expect(flat(0.5)).toBeGreaterThan(0.4);
		expect(flat(0.5)).toBeLessThan(0.6);
	});
});

describe('photo', () => {
	const bar = new Float32Array(841).fill(RAW);
	const [wide, tall] = [420, 160];

	it('prints nothing outside the part, and the free end on the right', () => {
		// The first 40 mm are turned down to a third.
		const turned = bar.map((r, i) => (i < 200 ? 10 : r));
		const dots = photo(turned, wide, tall);
		const row = (y: number) => dots.slice(y * wide, (y + 1) * wide);
		const above = row(tall / 2 - 40);
		expect(count(above.slice(0, 300))).toBeGreaterThan(50);
		expect(count(above.slice(330))).toBe(0);
		expect(count(row(tall / 2 + 5).slice(330))).toBeGreaterThan(10);
	});

	it('is lit from above', () => {
		const dots = photo(bar, wide, tall);
		const half = (wide * tall) / 2;
		expect(count(dots.slice(half))).toBeGreaterThan(count(dots.slice(0, half)) * 1.3);
	});

	it('is the same picture every time', () => {
		expect(photo(bar, wide, tall)).toEqual(photo(bar, wide, tall));
	});
});
