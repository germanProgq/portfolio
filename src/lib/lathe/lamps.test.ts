import { describe, expect, it } from 'vitest';
import { lamps } from './lamps.ts';
import { career } from './profile.ts';

const FRAME = 1 / 60;
const ids = career.map(({ id }) => id);

/** What the lamps give, picture after picture, for as many seconds as every choice lasts. */
const watch = (...choices: [lit: string[] | undefined, seconds: number][]) => {
	const row = lamps();
	return choices.flatMap(([lit, seconds]) =>
		Array.from({ length: Math.round(seconds / FRAME) }, () => {
			row.turn(lit, FRAME);
			return { room: row.room(), cuts: row.cuts.value.map((share) => share * row.room()) };
		})
	);
};
/** How much two neighbouring pictures differ at most. */
const steps = (levels: number[]) => levels.slice(1).map((level, i) => Math.abs(level - levels[i]!));

describe('the lamps over the shaft', () => {
	it('all give the same light while nothing is chosen', () => {
		expect(watch([undefined, 1]).every(({ room, cuts }) => room === 1 && cuts.every((level) => level === 1))).toBe(true);
	});

	it('leave the chosen cuts in the light, a little brighter, and a fifth of it for all the rest', () => {
		const { room, cuts } = watch([['ctr', 'pando', 'moex'], 2]).at(-1)!;
		expect(Math.abs(room - 0.2)).toBeLessThan(0.05);
		cuts.forEach((level, i) => {
			if (ids[i] === 'ctr' || ids[i] === 'pando') {
				expect(level).toBeGreaterThan(1.05);
				expect(level).toBeLessThan(1.5);
			} else expect(level).toBeCloseTo(room, 3);
		});
	});

	it('take a third to half a second, softly at both ends', () => {
		const levels = watch([['levare'], 1]).map(({ room }) => room);
		const dark = levels.at(-1)!;
		const done = levels.findIndex((level) => level < dark + (1 - dark) * 0.05) * FRAME;
		expect(done).toBeGreaterThan(0.3);
		expect(done).toBeLessThan(0.5);
		const change = steps([1, ...levels]);
		const most = Math.max(...change);
		expect(change[0]!).toBeLessThan(most * 0.5);
		expect(change.at(-1)!).toBeLessThan(0.001);
		expect(most).toBeLessThan(0.1);
	});

	it('move over from wherever they are when the choice changes on the way', () => {
		const quiet = Math.max(...steps(watch([['levare'], 1], [['ctr'], 1]).map(({ cuts }) => cuts[3]!)));
		const levels = watch([['levare'], 0.12], [['ctr'], 0.1], [['levare', 'ctr'], 0.07], [undefined, 1]);
		for (const i of ids.keys()) expect(Math.max(...steps(levels.map(({ cuts }) => cuts[i]!)))).toBeLessThan(quiet * 1.2);
		expect(levels.at(-1)!.cuts.every((level) => Math.abs(level - 1) < 0.01)).toBe(true);
	});

	it('are as far after one long picture as after many short ones', () => {
		const [slow, quick] = [lamps(), lamps()];
		slow.turn(['pando'], 0.2);
		for (let i = 0; i < 20; i++) quick.turn(['pando'], 0.01);
		expect(slow.room()).toBeCloseTo(quick.room(), 6);
		slow.cuts.value.forEach((share, i) => expect(share).toBeCloseTo(quick.cuts.value[i]!, 6));
	});

	it('change at once when no time passes, for visitors who asked for less motion', () => {
		const row = lamps();
		row.turn(['positron'], 0);
		expect(row.room()).toBeLessThan(0.25);
		row.turn(undefined, 0);
		expect([row.room(), ...row.cuts.value]).toEqual(Array(career.length + 1).fill(1));
	});
});
