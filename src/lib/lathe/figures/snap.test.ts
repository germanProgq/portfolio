import { describe, expect, it } from 'vitest';
import { work } from '../ahead.ts';
import { cues } from '../cues.ts';
import { direct, firstPart, lands } from '../director.ts';
import { parts } from '../parts.ts';
import { FALL, falling, OPEN, snap, WAIT } from './snap.ts';

const FRAME = 1 / 60;

/** Plays `seconds` of a lock that turns `rate` radians a second. Returns every position of the shackle. */
function play(lift: ReturnType<typeof snap>, from: number, seconds: number, free: boolean, rate: number): number[] {
	return Array.from({ length: Math.round(seconds / FRAME) }, (_, i) => lift(from + i * FRAME, free, (from + i * FRAME) * rate).up);
}

describe('the fall of the shackle', () => {
	it('gets faster, hits the lock and hops once more', () => {
		const way = Array.from({ length: 60 }, (_, i) => falling(i / 200));
		expect(way[0]).toBe(OPEN);
		const hit = way.findIndex((place) => place === 0);
		expect(hit).toBeGreaterThan(10);
		expect(way[1]! - way[2]!).toBeLessThan(way[hit - 2]! - way[hit - 1]!);
		expect(Math.max(...way.slice(hit))).toBeCloseTo(0.5, 1);
		expect(way.at(-1)).toBe(0);
	});
});

describe('the lock', () => {
	it('stays open while it is being milled', () => {
		expect(play(snap(), 0, 3, false, 0)).toSatisfy((way: number[]) => way.every((place) => place === OPEN));
	});

	it('waits until it has stopped turning, then shuts', () => {
		const lift = snap();
		expect(Math.min(...play(lift, 0, 2, true, 8))).toBe(OPEN);
		const rest = play(lift, 2, WAIT + 1, true, 0.08);
		expect(rest[Math.floor((WAIT - 0.1) / FRAME)]).toBe(OPEN);
		expect(rest.at(-1)).toBe(0);
	});

	it('knows when the shackle will hit, from the moment it stands still', () => {
		const lift = snap();
		play(lift, 0, 2, true, 8);
		const seen = Array.from({ length: 60 }, (_, i) => lift(2 + i * FRAME, true, 16));
		expect(seen[1]!.busy).toBeCloseTo(WAIT + FALL - FRAME);
		for (const { up, busy } of seen) expect(up).toBeCloseTo(falling(FALL - busy), 9);
		expect(seen.at(-1)!.busy).toBeLessThan(0);
	});

	it.each([0, 0.16])('rings so that the click in its recording is heard as the shackle hits, also if sound comes %s s late', (late) => {
		const place = firstPart + parts.findIndex(({ id }) => id === 'messenger');
		const act = direct(place + lands(place), 'wide');
		const { bites: _, ...where } = work(act);
		const [lift, watch] = [snap(), cues()];
		const heard = Array.from({ length: 300 }, (_, i) => i * FRAME).flatMap((now) => {
			const free = now >= 1;
			const { busy } = lift(now, free, Math.min(now, 2) * 8);
			const moment = { ...act, ...where, done: free ? 1 : 0.9, feed: 0, deep: 0, size: 60, x: 0, y: 0, run: 0, busy: busy - late };
			return watch(now, moment).map(({ name }) => ({ name, before: busy - late }));
		});
		expect(heard).toMatchObject([{ name: 'ring' }]);
		expect(heard[0]!.before).toBeLessThan(0.071);
		expect(heard[0]!.before).toBeGreaterThan(0.053);
	});

	it('does not wait for ever', () => {
		expect(play(snap(), 0, 5, true, 8).at(-1)).toBe(0);
	});

	it('springs open again when the page goes back, from wherever it is', () => {
		const lift = snap();
		play(lift, 0, 2, true, 0);
		const way = play(lift, 2, 1, false, 0);
		expect(way[0]).toBe(0);
		expect(way.at(-1)).toBe(OPEN);
		expect(way).toEqual([...way].sort((a, b) => a - b));
	});
});
