import { describe, expect, it } from 'vitest';
import { direct, drawing, firstJob, firstPart, overview, type Act } from './director.ts';
import type { Pose } from './poses.ts';
import { between, journey, lasting } from './ride.ts';

const at = (u: number, bars = 0) => direct(u, 'wide', bars);
const trips: [string, Act, Act][] = [
	['from the opening to the last project', at(0), at(drawing - 0.32)],
	['from the shaft back to a job', at(overview + 0.36), at(firstJob + 2.82)],
	['one project on', at(firstPart + 0.68), at(firstPart + 1.68)],
	['out of a half cut project to the bar of the visitor', at(firstPart + 3.3), at(drawing + 0.5)],
	['back to the top from there', at(drawing + 0.5, 2), at(0)],
	['between two jobs', at(firstJob + 0.82), at(firstJob + 5.82)]
];

/** Everything a jump would show in, and the most it may change in a sixtieth of a second. */
const limits: Partial<Record<keyof Pose, number>> = { yaw: 4, pitch: 2, x: 0.06, y: 0.06, roll: 0.06, paper: 0.08 };

describe('a journey', () => {
	it.each(trips)('%s starts and ends exactly on the picture of the page', (_, a, b) => {
		expect(between(a, b, 0)).toEqual(a);
		expect(between(a, b, 1)).toEqual(b);
		for (const [t, there] of [[1e-4, a], [1 - 1e-4, b]] as const) {
			const here = between(a, b, t);
			for (const key of ['cut', 'fed', 'open', 'rest', 'quick', 'sheet', 'away', 'hand'] as const) expect(here[key], key).toBeCloseTo(there[key], 1);
			for (const key of Object.keys(there.pose) as (keyof Pose)[]) expect(Math.abs(here.pose[key] - there.pose[key]), key).toBeLessThan(0.1);
		}
	});

	it.each(trips)('%s never jumps', (_, a, b) => {
		const frames = Math.ceil(lasting(a, b) * 60);
		for (let i = 1; i <= frames; i++) {
			const [before, after] = [between(a, b, (i - 1) / frames), between(a, b, i / frames)];
			for (const [key, limit] of Object.entries(limits)) expect(Math.abs(after.pose[key as keyof Pose] - before.pose[key as keyof Pose]), `${key} in frame ${i}`).toBeLessThan(limit);
			for (const key of ['open', 'rest', 'quick', 'hand', 'away', 'sheet'] as const) expect(Math.abs(after[key] - before[key]), `${key} in frame ${i}`).toBeLessThan(0.45);
		}
	});

	it.each(trips)('%s is over soon', (_, a, b) => {
		expect(lasting(a, b)).toBeGreaterThanOrEqual(0.75);
		expect(lasting(a, b)).toBeLessThanOrEqual(1.6);
	});

	it('changes the side of the tool only while it is out of the picture', () => {
		const [, a, b] = trips[1]!;
		const flip = Array.from({ length: 200 }, (_, i) => between(at(firstPart + 0.68), b, i / 200)).find((act, i, all) => i && act.side !== all[i - 1]!.side)!;
		expect(flip.rest).toBeGreaterThan(0.95);
		expect(between(a, b, 0.5).side).toBe(1);
	});

	it('goes on from where it is when the visitor changes their mind on the way', () => {
		const [a, b, c] = [at(0), at(firstPart + 4.68), at(firstJob + 1.82)];
		const first = journey(a, b, 10);
		const middle = first.at(10.6, b);
		const second = journey(middle, c, 10.6, first);
		expect(second.at(10.6, c)).toEqual(middle);
		let before = middle;
		for (let now = 10.6; now < 10.6 + lasting(middle, c); now += 1 / 60) {
			const here = second.at(now, c);
			expect(Math.abs(here.pose.roll - before.pose.roll)).toBeLessThan(0.08);
			expect(Math.abs(here.pose.yaw - before.pose.yaw)).toBeLessThan(5);
			before = here;
		}
		expect(second.at(13, c)).toEqual(c);
	});
});
