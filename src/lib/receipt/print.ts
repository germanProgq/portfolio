import type { Lang, Words } from '../text/words.ts';
import { burn, DOT, paper, sheet } from './paper.ts';
import { letters, ROLL } from './pen.ts';
import { compose } from './slip.ts';
import type { Tally } from './tally.ts';

export { aloud } from './facts.ts';
export { smaller } from './paper.ts';

/** Longer than any slip gets, in dots. */
const ENOUGH = 2600;

/** Lets the page draw a picture. In one go all this takes a phone half a second, and the spindle would stand still for as long. */
const breathe = () => new Promise((done) => setTimeout(done));

/** Prints the receipt on a canvas. */
export async function print(words: Words['turn']['slip'], lang: Lang, sum: Tally, when: Date): Promise<HTMLCanvasElement> {
	await letters(words);
	await breathe();
	const ctx = sheet(ROLL * DOT, ENOUGH * DOT).getContext('2d', { willReadFrequently: true })!;
	ctx.scale(DOT, DOT);
	const long = compose(ctx, words, lang, sum, when);
	await breathe();
	const ink = burn(ctx.getImageData(0, 0, ROLL * DOT, Math.round(long) * DOT));
	await breathe();
	return paper(ink);
}
