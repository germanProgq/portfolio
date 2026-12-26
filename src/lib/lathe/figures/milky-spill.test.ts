import { expect, it } from 'vitest';
import { bed, spill } from './milky-spill.ts';

/** Every point of the running milk: how far from the axis, and how high over the bottom of the piece. */
const points = (share: number) => {
	const { shape, pour } = spill([0.5, 0.5]);
	pour(share);
	const { array } = shape.getAttribute('position');
	return Array.from({ length: array.length / 3 }, (_, i) => ({ r: Math.hypot(array[i * 3]!, array[i * 3 + 2]!), y: array[i * 3 + 1]! }));
};

it('hides in the dish until it is poured', () => {
	for (const { r, y } of points(0)) expect(y - 10).toBeLessThan(1.3 * Math.sqrt(1 - Math.exp(Math.min(0, r - 14.6))) + 0.05);
});

it('runs over the edge and down the steel, never into it', () => {
	const line = bed();
	const steel = (y: number) => {
		const i = line.findIndex((p) => p[1] <= y);
		const [a, b] = [line[i - 1]!, line[i]!];
		return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
	};
	const poured = points(1);
	expect(Math.min(...poured.map(({ y }) => y))).toBeLessThan(8);
	expect(Math.max(...poured.map(({ r }) => r))).toBeLessThan(18.6);
	for (const { r, y } of poured) if (y < 9.7) expect(r).toBeGreaterThan(steel(y) - 0.3);
});
