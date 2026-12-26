import { describe, expect, it } from 'vitest';
import { BALL, BOWL, REELS, SLOTS, THREAD, WHEEL, type Second } from './finish.ts';
import { parts } from './parts.ts';
import { career, job } from './profile.ts';
import { hollowing, knurling, slotting, threading } from './second.ts';

const TAU = Math.PI * 2;
const walk = (second: Second) => Array.from({ length: 1001 }, (_, i) => second.at(i / 1000));
const pairs = <T>(steps: T[]) => steps.slice(1).map((step, i) => [steps[i]!, step] as const);

describe('the thread', () => {
	const steps = walk(threading);
	const cutting = steps.filter(({ bites }) => bites);

	it('is cut with the insert in its own groove all the time', () => {
		expect(cutting.length).toBeGreaterThan(400);
		for (const { s, tie } of cutting) {
			expect(tie!.hold).toBe(1);
			// The same sum as in the shader: a groove is where this is half a turn. The tool stands on top, a quarter turn up.
			const groove = (s - THREAD.from) / THREAD.pitch - (0.25 - tie!.angle / TAU);
			expect(Math.cos(groove * TAU)).toBeCloseTo(-1, 9);
		}
	});

	it('is a right-hand one: the spindle turns as always while the tool leaves the chuck', () => {
		for (const [before, after] of pairs(cutting)) {
			expect(after.s).toBeLessThan(before.s);
			expect(after.tie!.angle).toBeGreaterThan(before.tie!.angle);
		}
	});

	it('starts and ends with the insert in the groove at the foot, and goes back above the crests', () => {
		for (const { s } of [steps[0]!, steps.at(-1)!]) expect(s).toBeGreaterThan(THREAD.to);
		for (const { s, r, bites } of steps) if (!bites && s < THREAD.to && s > THREAD.from) expect(r).toBeGreaterThan(THREAD.radius);
		for (const [before, after] of pairs(steps)) expect(Math.hypot(after.s - before.s, after.r - before.r)).toBeLessThan(1);
	});
});

describe('the flutes in the collar', () => {
	const steps = walk(slotting);
	/** The flute that lies on top, a quarter turn up, and how far beside its middle the mill stands. The same sum as in the shader. */
	const above = (angle: number) => (0.25 - angle / TAU) * SLOTS.count;

	it('are each cut right under the mill, while the spindle stands still', () => {
		for (const { bites, tie, marks } of steps) {
			if (!bites) continue;
			const share = above(tie!.angle);
			expect(tie!.hold).toBe(1);
			expect(share - Math.floor(share)).toBeCloseTo(0.5, 6);
			expect(Math.floor(share) + marks.uSlots![0]).toBe(0);
		}
	});

	it('come under the mill only when it is clear of the collar', () => {
		for (const [before, after] of pairs(steps)) {
			if (after.tie!.angle === before.tie!.angle) continue;
			expect(Math.max(SLOTS.from - after.s, after.s - SLOTS.to)).toBeGreaterThan(BALL);
		}
	});

	it('are all there in the end', () => expect(steps.at(-1)!.marks.uSlots![0]).toBe(SLOTS.count));
});

it('presses the knurl in only where the wheel has been, and never beside a reel', () => {
	for (const { bites, s, r, worked, marks } of walk(knurling)) {
		const [from, deep] = marks.uKnurl!;
		if (deep > 0) expect(worked[1]).toBeLessThanOrEqual(REELS.at(-1)!.to);
		if (!bites) continue;
		const reel = REELS.find((reel) => reel.from === from)!;
		expect(r).toBeLessThan(reel.radius + 0.1);
		expect(s - WHEEL.half).toBeGreaterThan(reel.from);
		expect(s + WHEEL.half).toBeLessThan(reel.to);
		expect(worked[1]).toBeCloseTo(s + WHEEL.half);
	}
	for (const [before, after] of pairs(walk(knurling))) expect(Math.hypot(after.s - before.s, after.r - before.r)).toBeLessThan(1);
});

it('never lets the mill cut deeper than the bowl, and leaves half a ball', () => {
	for (const { bites, s, r, marks } of walk(hollowing)) {
		const [deep, radius] = marks.uBowl!;
		if (bites) expect(s).toBeCloseTo(deep, 1);
		if (bites && radius === BOWL) expect(Math.hypot(r, s - BALL) + BALL).toBeLessThan(BOWL + 0.1);
	}
	expect(hollowing.at(1).marks.uBowl).toEqual([BOWL, BOWL]);
	// A rim is left between the bowl and the outside.
	const rim = parts.find(({ id }) => id === 'moex')!.program().radii[0]!;
	expect(rim - BOWL).toBeGreaterThan(1);
});

it('leaves the other tool its share of the job, before or after the turning', () => {
	const { from, to } = career.at(-1)!;
	const thread = (share: number) => job(career, from + (to - from) * share);
	expect(thread(0.2)).toMatchObject({ other: 0, busy: false });
	expect(thread(0.2).turning).toBeLessThan(1);
	expect(thread(1 - threading.share / 2)).toMatchObject({ turning: 1, other: expect.closeTo(0.5), busy: true });

	const { features, length } = parts.find(({ id }) => id === 'moex')!.program();
	expect(job(features, (length * hollowing.share) / 2)).toMatchObject({ turning: 0, other: expect.closeTo(0.5), busy: true });
	expect(job(features, length * 0.9)).toMatchObject({ other: 1, busy: false });
});
