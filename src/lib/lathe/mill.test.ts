import { BoxGeometry, Group, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BALL } from './finish.ts';
import { wayAround } from './mill.ts';

const TAU = Math.PI * 2;
/** A board that has nothing but corners, with a tail that sticks out to the front, 28 mm from the axis and 30 mm above the foot. */
const boxes = [
	{ size: new Vector3(44, 80, 6), at: new Vector3(0, 40, 0) },
	{ size: new Vector3(2, 2, 25), at: new Vector3(0, 30, 15.5) }
];
const thing = new Group().add(
	...boxes.map(({ size, at }) => {
		const box = new Mesh(new BoxGeometry(size.x, size.y, size.z));
		box.position.copy(at);
		return box;
	})
);
const steps = (from: number, to: number, step: number) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);

/** How far the thing is from the mill, if it comes in from this direction with its tip at `out`. */
function gap(out: number, up: number, angle: number): number {
	const [away, spot] = [new Vector3(Math.sin(angle), 0, Math.cos(angle)), new Vector3()];
	const far = (t: number) => {
		spot.copy(away).multiplyScalar(out + BALL + t).setY(up + BALL);
		return Math.min(...boxes.map(({ size, at }) => Math.hypot(...(['x', 'y', 'z'] as const).map((side) => Math.max(0, Math.abs(spot[side] - at[side]) - size[side] / 2)))));
	};
	return Math.min(...steps(0, 40, 1).map(far)) - BALL;
}

describe('the way of the mill', () => {
	const way = wayAround(thing);

	it('never enters the model, whichever way that is turned and however deep the cut is', () => {
		for (const up of steps(0, 80, 2.7)) for (const angle of steps(0, TAU, 0.05)) expect(gap(way(up, angle), up, angle)).toBeGreaterThan(0);
	});

	it('comes close where nothing is in its way, and back to the axis above the top', () => {
		expect(way(60, 0)).toBeLessThan(3 + 10);
		expect(way(25, 0)).toBeGreaterThan(28);
		expect(way(110, 1)).toBe(0);
	});

	it('never jumps while the spindle turns and the page scrolls, also not where a turn begins', () => {
		for (const up of steps(0, 110, 1.9)) {
			for (const angle of steps(-TAU, TAU, 0.04)) {
				expect(Math.abs(way(up, angle + 0.04) - way(up, angle))).toBeLessThan(0.5);
				expect(Math.abs(way(up + 0.3, angle) - way(up, angle))).toBeLessThan(0.7);
			}
		}
	});
});
