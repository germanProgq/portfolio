import { describe, expect, it } from 'vitest';
import { silhouette } from './outline.ts';
import { SAMPLES } from './profile.ts';

describe('silhouette', () => {
	const bar = new Float32Array(SAMPLES).fill(30);

	it('closes a mirrored outline of the part', () => {
		const path = silhouette(bar, 100);
		expect(path.startsWith('M')).toBe(true);
		expect(path.trimEnd().toLowerCase().endsWith('z')).toBe(true);
		expect(path).toContain('-30');
		expect(path).not.toContain('NaN');
	});

	it('spends no points on a straight bar, and some on a groove', () => {
		const grooved = bar.map((radius, i) => (i > 200 && i < 260 ? 20 : radius));
		expect(silhouette(grooved, 100).length).toBeGreaterThan(silhouette(bar, 100).length);
	});
});
