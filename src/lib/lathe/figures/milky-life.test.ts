import { describe, expect, it } from 'vitest';
import { contact, gaze, lazily, moodAt, rested } from './milky-life.ts';

describe('waking up', () => {
	it('sleeps, is surprised, laughs, and stays awake with a smile', () => {
		expect([0, 1, 2.5, 4, Infinity].map((free) => moodAt(free).eyes)).toEqual(['sleep', 'wow', 'joy', 'open', 'open']);
	});
	it('waits until she stands still in front of the visitor', () => {
		const front = { aside: 0.1, rate: 0.1 };
		expect(rested(0, 0.99, front, 0.1)).toBe(0);
		expect(rested(0, 1, { ...front, aside: 2 }, 0.1)).toBe(0);
		expect(rested(0, 1, { ...front, rate: -5 }, 0.1)).toBe(0);
		expect(rested(0, 1, front, 0.1)).toBe(0.1);
	});
	it('stays awake when she is turned away, and falls asleep when the steel comes back', () => {
		expect(rested(5, 1, { aside: 3, rate: 9 }, 0.1)).toBe(5.1);
		expect(rested(5, 0.5, { aside: 0, rate: 0 }, 0.1)).toBe(0);
	});
});

describe('being taken off', () => {
	it('startles her, even out of her sleep, and then she is happy to go', () => {
		expect([0, 0.5, 1].map((off) => moodAt(9, off).eyes)).toEqual(['open', 'wow', 'joy']);
		expect(moodAt(0, 0.5).eyes).toBe('wow');
	});
});

describe('eyes', () => {
	it('look straight at the visitor when the pointer is on her', () => {
		expect(gaze({ x: 0.4, y: 0.1 }, { x: 0.4, y: 0.1 })).toEqual({ x: 0, y: 0 });
	});
	it('look towards the pointer, further the further it is, and never past the corner', () => {
		const near = gaze({ x: -0.2, y: 0 }, { x: 0, y: 0 });
		const far = gaze({ x: -50, y: 0 }, { x: 0, y: 0 });
		expect(near.x).toBeLessThan(0);
		expect(far.x).toBeLessThan(near.x);
		expect(far.x).toBeGreaterThan(-1);
	});
	it('stay on the visitor while she turns', () => {
		expect(contact({ x: 0, y: 0, z: 500 })).toEqual({ x: 0, y: 0 });
		const turned = contact({ x: 60, y: 130, z: 500 });
		expect(turned.x).toBeGreaterThan(0.2);
		expect(turned.y).toBeGreaterThan(0.2);
	});
	it('take their time, and arrive', () => {
		const soon = lazily({ x: 0, y: 0 }, { x: 1, y: -1 }, 0.016, 4);
		expect(soon.x).toBeGreaterThan(0);
		expect(soon.x).toBeLessThan(0.1);
		expect(lazily({ x: 0, y: 0 }, { x: 1, y: -1 }, 60, 4).y).toBeCloseTo(-1);
	});
});
