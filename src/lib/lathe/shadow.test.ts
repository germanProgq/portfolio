import { describe, expect, it } from 'vitest';
import { RAW, SAMPLES, STEP } from './profile.ts';
import { BOXES, boxes, COUNT, FROM, outline, type Box, type Shown } from './shadow.ts';

/** A bar with grooves, whose free end is `end` mm from the chuck. */
const bar = (end: number, length: number, ...grooves: [from: number, to: number, r: number][]): Shown => {
	const data = new Float32Array(SAMPLES * 4);
	for (let i = 0; i < SAMPLES; i++) data[i * 4] = grooves.find(([from, to]) => i * STEP >= from && i * STEP <= to)?.[2] ?? RAW;
	return { data, end, length };
};

const cast = (...pieces: Shown[]) => {
	const pairs = new Float32Array(COUNT * 2);
	outline(pairs, pieces);
	return (x: number) => ({ dark: pairs[(x - FROM) * 2]!, radius: pairs[(x - FROM) * 2 + 1]! });
};

describe('the shadow on the paper', () => {
	it('is as thick as the bar, and as the chuck behind it', () => {
		const at = cast(bar(222, 262));
		expect(at(120).dark).toBeCloseTo(1, 2);
		expect(at(120).radius).toBeCloseTo(RAW, 1);
		expect(at(-60).radius).toBeCloseTo(80, 1);
		expect(at(300).dark).toBe(0);
	});

	it('has soft ends', () => {
		const at = cast(bar(222, 262));
		expect(at(222).dark).toBeCloseTo(0.5, 1);
		for (let x = 190; x < 260; x++) expect(Math.abs(at(x + 1).dark - at(x).dark)).toBeLessThan(0.08);
	});

	it('shows narrow grooves as soft dents', () => {
		const at = cast(bar(222, 262, [40, 43, 5], [60, 63, 5], [80, 83, 5]));
		expect(at(160).radius).toBeLessThan(RAW - 2);
		for (let x = 100; x < 200; x++) expect(Math.abs(at(x + 1).radius - at(x).radius)).toBeLessThan(0.8);
	});

	it('belongs to every piece there is, also to one that has just been cut off', () => {
		const at = cast(bar(51, 91), bar(222, 168));
		expect(at(140).dark).toBeCloseTo(1, 2);
		expect(at(52).dark).toBeGreaterThan(0.75);
	});

	it('has the tool in it on the side it comes from, and all three jaws', () => {
		const [above, below] = ([1, -1] as const).map((side) => boxes({ x: 100, y: 30 * side }, side, 0.4));
		expect(above).toHaveLength(BOXES);
		above!.slice(0, 3).forEach(([x, y, long, wide], i) => expect(below![i]).toEqual([200 - x, -y, long, wide]));
		// A third of a turn further on, the next jaw stands where the last one was.
		const jaws = (turn: number) => boxes({ x: 0, y: 0 }, 1, turn).slice(3).map(([, y]: Box) => y.toFixed(6)).sort();
		expect(jaws(0.4 + (2 * Math.PI) / 3)).toEqual(jaws(0.4));
	});
});
