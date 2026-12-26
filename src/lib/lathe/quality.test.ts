import { describe, expect, it } from 'vitest';
import { BUDGET, COARSEST, quality, sides } from './quality.ts';

const at = (finest: number, least = finest * 0.6) => {
	const picture = quality();
	picture.limit(finest, least);
	return picture;
};

/** Plays seconds of a page: frames arrive every `gap` ms and one frame costs `cost(ratio, ms)` ms to draw. Returns how often it was timed. */
const play = (picture: ReturnType<typeof quality>, seconds: number, gap: number, cost: (ratio: number, t: number) => number) => {
	let timings = 0;
	for (let t = 0; t < seconds * 1000; t += gap) {
		if (!picture.shown(gap)) continue;
		timings += 1;
		picture.timed(cost(picture.ratio(), t));
	}
	return timings;
};

describe('sides', () => {
	it('gives the bar all the sides it asks for on an ordinary graphics card', () => {
		expect(sides(128, 1005, 2 ** 32 - 1)).toBe(128);
	});

	it('leaves out some where the driver cannot count that far', () => {
		const few = sides(72, 1005, 65535);
		expect(few).toBeLessThan(72);
		expect((few + 1) * 1005).toBeLessThanOrEqual(65535);
	});
});

describe('quality', () => {
	it('is as sharp as the screen allows on a fast machine, without ever stopping to measure', () => {
		const picture = at(2);
		expect(picture.first(6)).toBe(false);
		expect(play(picture, 20, 16.7, () => 6)).toBe(0);
		expect(picture.ratio()).toBe(2);
	});

	it('fits the budget at once when the first picture takes too long', () => {
		const picture = at(1.6, 0.8);
		expect(picture.first(BUDGET * 2)).toBe(true);
		expect(picture.ratio()).toBeGreaterThan(0.99);
		expect(picture.ratio()).toBeLessThan(1.15);
	});

	it('takes a picture that is a little late on a weak card before it gets soft, and never one below the coarsest', () => {
		const after = (cost: number) => {
			const picture = at(2, 1.2);
			picture.first(cost);
			return picture.ratio();
		};
		expect(after(45)).toBe(1.2);
		expect(after(90)).toBeLessThan(1.2);
		expect(after(10_000)).toBe(COARSEST);
	});

	it('may go lower where a screen is so large that the coarsest share would still be a lot of work', () => {
		const picture = quality();
		picture.limit(1, 0.6, 0.5);
		expect(picture.beyond(BUDGET * 3.9, BUDGET)).toBe(false);
		expect(picture.beyond(BUDGET * 4.1, BUDGET)).toBe(true);
		picture.first(10_000);
		expect(picture.ratio()).toBe(0.5);
	});

	it('knows when even the coarsest picture would be too slow', () => {
		const picture = at(1.4);
		expect(picture.beyond(BUDGET * 3.9, BUDGET)).toBe(false);
		expect(picture.beyond(BUDGET * 4.1, BUDGET)).toBe(true);
	});

	it('helps a slow card within three seconds, and then stays put', () => {
		const picture = at(1.5, 0.7);
		const card = (ratio: number) => 2 + 18 * ratio ** 2;
		play(picture, 3, 60, card);
		const settled = picture.ratio();
		expect(card(settled)).toBeLessThan(BUDGET * 1.2);
		expect(play(picture, 60, 16.7, card)).toBeLessThan(12);
		expect(picture.ratio()).toBe(settled);
	});

	it('does not believe a busy moment: one quick picture among three slow ones tells what the card can do', () => {
		const picture = at(1.6);
		const card = (ratio: number) => 2 + 2.5 * ratio ** 2;
		let n = 0;
		play(picture, 20, 40, (ratio) => card(ratio) * (n++ % 3 === 1 ? 1 : 6));
		expect(picture.ratio()).toBe(1.6);
	});

	it('is never soft for the sake of others: a screen of 2 keeps at least 1.2 while the machine is busy', () => {
		const picture = at(2, 1.2);
		play(picture, 30, 90, () => 40);
		expect(picture.ratio()).toBe(1.2);
	});

	it('takes back a guess that was made while the page was loading on a busy machine', () => {
		const picture = at(2, 1.2);
		picture.first(100);
		expect(picture.ratio()).toBeLessThan(0.9);
		play(picture, 4, 90, () => 100);
		expect(picture.ratio()).toBe(1.2);
	});

	it('gets sharp again within three seconds after a busy time', () => {
		const picture = at(2, 1.2);
		play(picture, 10, 90, () => 40);
		play(picture, 3, 16.7, (ratio) => 2 + 1.5 * ratio ** 2);
		expect(picture.ratio()).toBe(2);
	});

	it('gives up a little sharpness on a screen of 120 pictures a second to keep up with it, but only a little', () => {
		const picture = at(2, 1.2);
		play(picture, 1, 8.3, () => 5);
		expect(picture.ratio()).toBe(2);
		play(picture, 3, 16.7, (ratio) => 2 + 1.5 * ratio ** 2);
		expect(picture.ratio()).toBeCloseTo(1.63, 1);
		play(picture, 6, 16.7, (ratio) => 2 + 6 * ratio ** 2);
		expect(picture.ratio()).toBe(1.2);
	});

	it('does not look at the first seconds after the visitor comes back', () => {
		const picture = at(2);
		picture.rest();
		expect(play(picture, 2.4, 80, () => 60)).toBe(0);
		expect(play(picture, 2, 80, () => 60)).toBeGreaterThan(0);
	});

	it('stays sharp on a screen that only shows thirty frames a second, and soon stops asking', () => {
		const picture = at(2);
		expect(play(picture, 120, 33.3, () => 6)).toBeLessThan(9);
		expect(picture.ratio()).toBe(2);
	});

	it('does not get softer because the browser saves power and only shows thirty', () => {
		const picture = at(2, 1.2);
		const card = (ratio: number) => 2 + 3 * ratio ** 2;
		picture.first(5);
		play(picture, 8, 33.3, card);
		expect(picture.ratio()).toBe(2);
		expect(play(picture, 120, 33.3, card)).toBeLessThan(9);
		expect(picture.ratio()).toBe(2);
	});

	it('ignores a single hiccup', () => {
		const picture = at(2);
		expect([...Array(30).fill(16.7), 400, ...Array(60).fill(16.7)].some((gap) => picture.shown(gap))).toBe(false);
	});

	it('keeps its share when the window changes size', () => {
		const picture = at(2, 0.7);
		picture.first(38);
		const share = picture.ratio() / 2;
		expect(share).toBeLessThan(0.8);
		picture.limit(1.6, 0.6);
		expect(picture.ratio()).toBeCloseTo(1.6 * share, 5);
	});
});
