import { BufferGeometry, Float32BufferAttribute } from 'three';
import { expect, it } from 'vitest';
import { THREAD } from './finish.ts';
import { pointed } from './insert.ts';

/** Half as wide as the groove it cuts, `y` mm above its root: flanks at 60 degrees that begin where the round root ends. */
const groove = (y: number) => THREAD.root * Math.cos(Math.PI / 6) + (y - THREAD.root / 2) * Math.tan(Math.PI / 6);

it('makes a tip that fills the groove of the thread', () => {
	const heights = [0.8, 1.2, 1.9, 2.6];
	const half = (y: number) => (y < THREAD.root ? Math.sqrt(THREAD.root ** 2 - (THREAD.root - y) ** 2) : THREAD.root - (y - THREAD.root) * 0.02);
	const round = new BufferGeometry();
	round.setAttribute('position', new Float32BufferAttribute(heights.flatMap((y) => [half(y), y, 0]), 3));
	round.setAttribute('normal', new Float32BufferAttribute(heights.flatMap((y) => (y < THREAD.root ? [half(y) / THREAD.root, y / THREAD.root - 1, 0] : [1, 0.02, 0])), 3));
	const made = pointed(round);
	heights.forEach((y, i) => {
		expect(made.getAttribute('position').getX(i)).toBeCloseTo(groove(y), 2);
		// A flank at 60 degrees looks 30 degrees down.
		expect(made.getAttribute('normal').getY(i)).toBeCloseTo(-0.5, 1);
	});
	expect(round.getAttribute('position').getX(0)).toBeCloseTo(half(0.8), 5);
});
