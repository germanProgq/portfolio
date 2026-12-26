import type { Lang, Words } from '../text/words.ts';
import type { Tally } from './tally.ts';

type Slip = Words['turn']['slip'];

/** Writes a diameter the way readers of this language do, always to a tenth of a millimetre. */
export const across = (lang: Lang, wide: number) => `Ø${wide.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;

/** "3 more grooves" takes another ending than "5 more" in some languages. */
const more = (words: Slip, lang: Lang, many: number) => {
	const form = new Intl.PluralRules(lang).select(many);
	return (form === 'one' || form === 'few' ? words.more[form] : words.more.other).replace('#', String(many));
};

/** What the receipt says about a part. A row is a name and its figures. */
export function facts(words: Slip, lang: Lang, sum: Tally) {
	const number = (value: number, digits: number) => value.toLocaleString(lang, { maximumFractionDigits: digits });
	return {
		item: sum.raw ? words.stick : words.item,
		steps: sum.steps.map(({ groove, wide, long }, i) => [`${groove ? words.groove : words.step} ${i + 1}`, across(lang, wide), '×', `${long} ${words.mm}`]),
		more: sum.more ? more(words, lang, sum.more) : '',
		sums: [
			[words.length, `${sum.length} ${words.mm}`],
			[words.thin, `${across(lang, sum.thin.wide)} ${words.mm}`],
			[words.gone, `${number(sum.gone * 100, sum.gone < 0.1 ? 1 : 0)}%, ${number(sum.kilos, 2)} ${words.kg}`]
		]
	};
}

/** The same in one breath, for people who cannot see the picture. */
export function aloud(words: Slip, lang: Lang, sum: Tally): string {
	const { item, sums } = facts(words, lang, sum);
	return [item, ...sums.map((row) => row.join(': ')), `${words.total}: ${words.price}`].join('. ');
}
