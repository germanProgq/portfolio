import type { Words } from './words.ts';

/** Every language the jobs were done in, that of the newest job first. */
export const toolsOf = ({ work }: Words): string[] => [...new Set([...work.jobs].reverse().flatMap((job) => job.tools))];

/** The jobs and the projects that were made with a tool. Projects name its version as well: C++17 is C++. */
export const madeWith = ({ work, made }: Words, tool: string): string[] =>
	[
		...work.jobs.filter((job) => job.tools.includes(tool)),
		...made.projects.filter((project) => project.tools.split(', ').some((own) => own.replace(/\d+$/, '') === tool))
	].map(({ id }) => id);
