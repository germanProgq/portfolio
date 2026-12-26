import { BoxGeometry, Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { KNURL, REELS, WHEEL } from './finish.ts';
import { above, ROLLS, tread } from './wheel.ts';

describe('the knurling wheel', () => {
	const spots = tread().getAttribute('position');
	const normals = tread().getAttribute('normal');
	const corners = Array.from({ length: spots.count }, (_, i) => ({ spot: new Vector3().fromBufferAttribute(spots, i), normal: new Vector3().fromBufferAttribute(normals, i) }));
	const outside = corners.filter(({ spot }) => Math.hypot(spot.x, spot.z) > 5);

	it('fits its ridges into the grooves it leaves on a reel', () => {
		const teeth = new Set(outside.filter(({ spot }) => Math.hypot(spot.x, spot.z) > WHEEL.radius - 0.01 && Math.abs(spot.y - WHEEL.half) < 0.01).map(({ spot }) => Math.round((Math.atan2(spot.z, spot.x) + 7) * 1e4)));
		expect(teeth.size * ROLLS).toBeCloseTo(Math.floor((2 * Math.PI * REELS[0]!.radius) / KNURL));
	});

	it('is closed: every side of it looks outwards', () => {
		for (const { spot, normal } of outside) {
			const out = Math.abs(normal.y) > 0.99 ? spot.y * normal.y : spot.x * normal.x + spot.z * normal.z;
			expect(out).toBeGreaterThan(0);
		}
		expect(Math.max(...corners.map(({ spot }) => Math.hypot(spot.x, spot.z)))).toBeCloseTo(WHEEL.radius);
	});
});

it('keeps only what lies higher', () => {
	const { index } = above(new Mesh(new BoxGeometry(2, 10, 2)), 4).geometry;
	expect(index!.count).toBe(6);
});
