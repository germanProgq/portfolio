import { describe, expect, it } from 'vitest';
import { bench } from '../lathe/hand.ts';
import { SAMPLES } from '../lathe/profile.ts';
import { en } from '../text/en.ts';
import { ru } from '../text/ru.ts';
import { aloud, facts } from './facts.ts';
import { tally } from './tally.ts';

/** What the receipt knows about a bar after the tool went along these points. */
const after = (...cuts: [s: number, r: number][]) => {
	const own = bench();
	const all = new Float32Array(SAMPLES * 4);
	for (const [s, r] of cuts) own.move(s, r);
	own.draw(all, own.used);
	return tally(all.filter((_, i) => i % 4 === 0));
};

const waist = after([60, 40], [60, 12.7], [90, 12.7], [90, 40]);
/** So many narrow grooves, each one deeper than the last. */
const grooved = (many: number) => after(...Array.from({ length: many }, (_, i) => [[10 + i * 6, 40], [10 + i * 6, 20 - i / 2], [10 + i * 6, 40]] as [number, number][]).flat());

describe('the receipt', () => {
	it('sells a stick to whoever cut nothing', () => {
		const { item, steps, sums } = facts(en.turn.slip, 'en', after());
		expect(item).toBe('1 × very expensive stick');
		expect(steps).toEqual([['Step 1', 'Ø60.0', '×', '168 mm']]);
		expect(sums.at(-1)).toEqual(['Turned into chips', '0%, 0 kg']);
	});

	it('lists what was cut', () => {
		const { item, steps, sums } = facts(en.turn.slip, 'en', waist);
		expect(item).toBe('1 × one-off steel part');
		expect(steps.map(([name, wide]) => [name, wide])).toEqual([['Step 1', 'Ø60.0'], ['Step 2', 'Ø25.4'], ['Step 3', 'Ø60.0']]);
		expect(sums).toEqual([['Length', '168 mm'], ['Thinnest place', 'Ø25.4 mm'], ['Turned into chips', expect.stringMatching(/^1\d%, 0\.\d\d kg$/)]]);
	});

	it('lists the deepest grooves, and gives the others away for nothing', () => {
		const { steps, more } = facts(en.turn.slip, 'en', grooved(8));
		expect(steps.map(([name, wide]) => `${name} ${wide}`)).toEqual(['Step 1 Ø60.0', 'Groove 2 Ø37.0', 'Groove 3 Ø36.0', 'Groove 4 Ø35.0', 'Groove 5 Ø34.0', 'Groove 6 Ø33.0']);
		expect(more).toBe('+ 3 more grooves, on the house');
		expect(facts(en.turn.slip, 'en', grooved(5)).more).toBe('');
		expect([6, 7, 10, 26].map((many) => facts(ru.turn.slip, 'ru', grooved(many)).more)).toEqual(['+ ещё 1 канавка, в\u00a0подарок', '+ ещё 2 канавки, в\u00a0подарок', '+ ещё 5 канавок, в\u00a0подарок', '+ ещё 21 канавка, в\u00a0подарок']);
	});

	it('is read aloud in both languages, with the numbers written as they are there', () => {
		expect(aloud(en.turn.slip, 'en', waist)).toMatch(/^1 × one-off steel part\. Length: 168 mm\. Thinnest place: Ø25\.4 mm\. .+Total: 1 interview$/);
		expect(aloud(ru.turn.slip, 'ru', waist)).toMatch(/^1 × деталь, второй такой нет\. Длина: 168 мм\. Где тонко: Ø25,4 мм\. .+Итого: 1 собеседование$/);
	});
});
