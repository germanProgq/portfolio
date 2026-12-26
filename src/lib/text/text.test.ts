import { describe, expect, it } from 'vitest';
import { drawing, firstPart, stops } from '../lathe/director.ts';
import { marks } from '../lathe/marks.ts';
import { bind } from './bind.ts';
import { en } from './en.ts';
import { ru } from './ru.ts';

/** The same tree with every text replaced by what kind of thing it is. */
const shape = (value: unknown): unknown => {
	if (Array.isArray(value)) return value.map(shape);
	if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]));
	return typeof value;
};

const texts = (value: unknown): string[] => {
	if (typeof value === 'string') return [value];
	return value && typeof value === 'object' ? Object.values(value).flatMap(texts) : [];
};

describe('texts', () => {
	it('say the same things in both languages', () => {
		expect(shape(ru)).toEqual(shape(en));
		expect(ru.work.jobs.map((job) => job.id)).toEqual(en.work.jobs.map((job) => job.id));
		expect(ru.made.projects.map((project) => [project.id, project.link?.href])).toEqual(en.made.projects.map((project) => [project.id, project.link?.href]));
	});

	it.each([en, ru])('leave nothing empty ($lang)', (words) => {
		expect(texts(words).filter((text) => !text.trim())).toEqual([]);
	});

	it.each([en, ru])('have words for every stop, and one fact for every mark on the shaft ($lang)', (words) => {
		const { jobs } = words.work;
		const projects = words.made.projects.map((project) => project.id);
		expect(['hero', ...jobs.map((job) => job.id), 'part']).toEqual(stops.slice(0, firstPart));
		expect(projects.toSorted()).toEqual(stops.slice(firstPart, drawing).toSorted());
		expect(marks).toHaveLength(jobs.length);
		expect([...words.revisions.marks]).toHaveLength(jobs.length);
	});

	it('leave no short Russian word at the end of a line', () => {
		expect(bind({ all: ['Я и в Go — как дома', 3] })).toEqual({ all: ['Я\u00a0и\u00a0в\u00a0Go\u00a0— как дома', 3] });
		// Not before a link either.
		expect(bind(['Или сразу к ', 'чертежу', '.'])).toEqual(['Или\u00a0сразу к\u00a0', 'чертежу', '.']);
		expect(texts(ru).filter((text) => /(?<![а-яё])([а-яё]{1,2}|для|без|при|под|над|про|или) | —/iu.test(text))).toEqual([]);
	});

	it('never gives away a phone number', () => {
		expect([...texts(en), ...texts(ru)].filter((text) => /\+?\d[\d\s().-]{8,}\d/.test(text))).toEqual([]);
	});
});
