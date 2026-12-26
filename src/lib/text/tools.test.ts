import { describe, expect, it } from 'vitest';
import { bind } from './bind.ts';
import { en } from './en.ts';
import { ru } from './ru.ts';
import { madeWith, toolsOf } from './tools.ts';

describe.each([en, ru])('tools ($lang)', (words) => {
	it('come in the order of the jobs, the newest job first', () => {
		expect(toolsOf(words)).toEqual(['Rust', bind('C++'), 'Python', 'C#']);
	});

	it.each([
		['Rust', ['ayuniqa', 'market', 'positron', 'moex', 'messenger', 'veltos']],
		['C++', ['ayuniqa', 'levare', 'market', 'milky', 'messenger', 'residents', 'traffic']],
		['Python', ['ctr', 'pando', 'moex', 'delivery']],
		['C#', ['levare']]
	])('find what was made with them: %s', (tool, made) => {
		expect(madeWith(words, bind(tool))).toEqual(made);
	});

	it('are the ones that the words of their job name, and no job names another', () => {
		for (const { id, role, points, tools } of words.work.jobs) {
			const told = [role, ...points].join(' ');
			expect({ id, tools: tools.toSorted() }).toEqual({ id, tools: toolsOf(words).filter((tool) => told.includes(tool)).toSorted() });
		}
	});
});
