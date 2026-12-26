import { describe, expect, it } from 'vitest';
import { along, fedFor, lift, own, pieceAt, pieceOf, running, STUB, way, type Bar } from './bar.ts';
import { parts } from './parts.ts';
import { KERF } from './profile.ts';

const done = (index: number): Bar => ({ cut: pieceAt(index).to, fed: fedFor(index) });

describe('the bar', () => {
	it('holds the shaft, every project and as many bars for the visitor as they like, one behind the other', () => {
		expect(own).toBe(parts.length + 1);
		for (let i = 1; i < own + 4; i++) expect(pieceAt(i).from).toBeCloseTo(pieceAt(i - 1).to + KERF, 6);
	});

	it('knows which piece is in the chuck', () => {
		for (let i = 0; i < own + 4; i++) {
			const { from, to } = pieceAt(i);
			for (const cut of [from, (from + to) / 2, to, to + KERF * 0.9]) expect(pieceOf(cut), `${cut}`).toBe(i);
		}
	});

	it('leaves every finished piece on the same stub', () => {
		for (let i = 0; i < own + 2; i++) expect(running(pieceAt(i).to)).toBeCloseTo(pieceAt(i).to + STUB, 6);
	});
});

describe('a journey along the bar', () => {
	const half: Bar = { cut: (pieceAt(4).from + pieceAt(4).to) / 2, fed: fedFor(4) };
	const fresh: Bar = { cut: pieceAt(6).from, fed: (fedFor(5) + fedFor(6)) / 2 };
	const trips: [string, Bar, Bar][] = [
		['from the untouched bar to the last project', { cut: 0, fed: fedFor(0) }, done(own - 1)],
		['one project on', done(2), done(3)],
		['back to a job', done(7), { cut: 148, fed: fedFor(0) }],
		['out of a half cut project', half, done(8)],
		['back out of it', half, done(1)],
		['into the middle of a change of bars', done(1), fresh],
		['nowhere', half, half]
	];

	it.each(trips)('%s starts and ends exactly there', (_, a, b) => {
		for (const [part, there] of [[0, a], [1, b]] as const) {
			const here = along(a, b, part);
			expect(here.cut).toBeCloseTo(there.cut, 6);
			expect(here.fed).toBeCloseTo(there.fed, 6);
		}
	});

	it.each(trips)('%s never jumps and never turns round', (_, a, b) => {
		const STEPS = 2000;
		const step = way(a, b) / STEPS;
		const heading = Math.sign(b.cut - a.cut || b.fed - a.fed);
		for (let i = 1; i <= STEPS; i++) {
			const [before, after] = [along(a, b, (i - 1) / STEPS), along(a, b, i / STEPS)];
			for (const key of ['cut', 'fed'] as const) {
				expect((after[key] - before[key]) * heading).toBeGreaterThanOrEqual(-1e-6);
				expect(Math.abs(after[key] - before[key])).toBeLessThanOrEqual(step * 1.1 + 1e-6);
			}
		}
	});

	it('lets go of a finished piece only after the next one has begun to push', () => {
		expect(lift(-20)).toBe(0);
		expect(lift(5)).toBe(0);
		expect(lift(90)).toBeGreaterThan(120);
	});
});
