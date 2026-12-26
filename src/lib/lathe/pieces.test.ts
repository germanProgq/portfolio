import { Texture } from 'three';
import { describe, expect, it } from 'vitest';
import { work } from './ahead.ts';
import { pieceAt } from './bar.ts';
import { CUT, direct, firstJob, firstPart, MADE } from './director.ts';
import type { Second } from './finish.ts';
import { bench } from './hand.ts';
import { parts } from './parts.ts';
import { row } from './pieces.ts';
import { career } from './profile.ts';
import { hollowing, knurling, slotting, threading } from './second.ts';

const picture = new Texture();
const bars = row(8, 4, { value: 0 }, { value: 0 }, { value: [] }, { skin: picture, form: picture, end: picture, dispose: () => {} });
/** What is at the metal at a place of the page, on stage and in what the sound is told. */
const seen = (u: number) => {
	const act = direct(u, 'wide');
	const { by, along, milling, bite } = bars.show(act, bench(), { turn: 0, rate: 0 }, 0, 0);
	const heard = work(act);
	return { by, along: !!along, milling, bites: bite === 1, heard: { milling: heard.milling, bites: heard.bites } };
};

/** The middle of what a second tool does at a stop. */
const middle = (stop: number, { from, to }: { from: number; to: number }, { share, first }: Second) => stop + from + (to - from) * (first ? share / 2 : 1 - share / 2);
const job = (id: string) => firstJob + career.findIndex((feature) => feature.id === id);
const trophy = parts.findIndex(({ id }) => id === 'moex');

describe('the tool at the metal', () => {
	it.each([
		['the wheel for the knurls', middle(job('ayuniqa'), CUT, knurling), { by: 'knurl', along: false, milling: false }],
		['the mill for the slots', middle(job('market'), CUT, slotting), { by: 'mill', along: false, milling: true }],
		['the pointed one for the thread', middle(job('positron'), CUT, threading), { by: 'thread', along: false, milling: false }],
		['the mill for the bowl, in line with the bar', middle(firstPart + trophy, MADE, hollowing), { by: 'mill', along: true, milling: true }],
		['the turning tool for the outside of the cup', firstPart + trophy + 0.42, { by: 'tool', along: false, milling: false }]
	])('is %s', (_, u, want) => {
		const { heard, ...tool } = seen(u);
		expect(tool).toMatchObject(want);
		expect(heard).toEqual({ milling: want.milling, bites: tool.bites });
	});

	it('is back to being the turning tool when a finished piece is taken off', () => {
		const { cut } = direct(firstPart + trophy + 0.86, 'wide');
		expect(cut).toBeGreaterThan(pieceAt(trophy + 1).to);
		expect(seen(firstPart + trophy + 0.86)).toMatchObject({ by: 'tool', bites: true, milling: false });
	});
});
