import { describe, expect, it } from 'vitest';
import { parts } from './parts.ts';
import { careerProgram, cut, LENGTH, SAMPLES, type Program } from './profile.ts';
import { rings } from './rings.ts';

const COLUMNS = 1000;
const shapes: [string, Program][] = [['the shaft', careerProgram()], ...parts.map(({ id, program }): [string, Program] => [id, program()])];

/** A piece that is cut this far, and the rings it gets. */
const seen = (program: Program, share: number, off = 0) => {
	const data = new Float32Array(SAMPLES * 4);
	cut(program, { s: program.length * share, quick: 0, off }, data);
	const out = new Float32Array(COLUMNS + 1);
	rings(data, out);
	return { data, out, places: [...out.slice(0, out.indexOf(LENGTH) + 1)] };
};

describe('the rings of the mesh', () => {
	it.each(shapes)('keep the outline of %s, wherever the cut is', (_, program) => {
		for (const [share, off] of [[0, 0], [0.13, 0], [0.4, 0], [0.77, 0], [1, 0], [1, 0.5], [1, 1]] as const) {
			const { data, places } = seen(program, share, off);
			const radius = (i: number) => data[i * 8]!;
			const worst = places.slice(1).reduce((most, to, k) => {
				const [a, b] = [places[k]!, to].map((s) => Math.round(s / 0.4)) as [number, number];
				const between = Array.from({ length: b - a }, (_, i) => Math.abs(radius(a + i) - radius(a) - ((radius(b) - radius(a)) * i) / (b - a)));
				return Math.max(most, ...between);
			}, 0);
			expect(worst).toBeLessThan(0.02);
		}
	});

	it('go from one end to the other, none twice, and the rest lies at the far end', () => {
		const { out, places } = seen(careerProgram(), 1);
		expect(places[0]).toBe(0);
		expect(places.at(-1)).toBe(LENGTH);
		expect(places.every((s, i) => i === 0 || s > places[i - 1]!)).toBe(true);
		expect(out.slice(places.length - 1).every((s) => s === LENGTH)).toBe(true);
	});

	it('are few along a raw bar', () => {
		expect(seen(careerProgram(), 0).places.length).toBeLessThan(COLUMNS / 3.5);
	});

	it('are all there next to a wall, for the shader looks at them', () => {
		const { data, places } = seen(careerProgram(), 1);
		for (let i = 3; i < COLUMNS - 3; i++) if (Math.abs(data[i * 8]! - data[(i + 1) * 8]!) > 0.4) for (let k = -2; k <= 3; k++) expect(places).toContain(Math.fround((i + k) * 0.4));
	});
});
