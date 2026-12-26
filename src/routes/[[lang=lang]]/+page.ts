import type { EntryGenerator, PageLoad } from './$types';
import { en } from '#lib/text/en.ts';
import { ru } from '#lib/text/ru.ts';

export const entries: EntryGenerator = () => [{}, { lang: 'ru' }];

export const load: PageLoad = ({ params }) => ({ words: params.lang === 'ru' ? ru : en });
