import { describe, expect, it } from 'vitest';
import { relight, SAMPLES, STEP } from './profile.ts';

describe('relight', () => {
	const at = (mm: number) => Math.round(mm / STEP);
	/** A deep neck, 34 mm wide, in a plain bar. */
	const necked = new Float32Array(SAMPLES * 4);
	for (let i = 0; i < SAMPLES; i++) necked[i * 4] = i > at(100) && i < at(134) ? 5 : 30;
	relight(necked);
	const light = Array.from({ length: SAMPLES }, (_, i) => necked[i * 4 + 3]!);

	it('leaves the open bar bright and darkens the foot of a wall', () => {
		expect(light[at(50)]).toBe(1);
		expect(light[at(101)]).toBeLessThan(0.6);
	});

	it('fades between the walls without a sudden ring', () => {
		for (let i = at(102); i < at(132); i++) expect(Math.abs(light[i + 1]! - light[i]!)).toBeLessThan(0.02);
	});

	it('leaves as much light at the bottom of the narrowest groove as it is told to', () => {
		const slit = new Float32Array(SAMPLES * 4);
		for (let i = 0; i < SAMPLES; i++) slit[i * 4] = i > at(100) && i < at(103) ? 5 : 30;
		relight(slit, 0.4);
		expect(slit[at(101.6) * 4 + 3]).toBeCloseTo(0.4);
		expect(slit[at(50) * 4 + 3]).toBe(1);
	});
});
