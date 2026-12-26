export type Lang = 'en' | 'ru';

export interface Job {
	id: string;
	company: string;
	role: string;
	when: string;
	where: string;
	/** The languages it was done in. On the finished shaft they are what its cuts were made with. */
	tools: string[];
	points: string[];
	/** The one thing to remember, in a few words. It hangs on the metal. */
	fact: string;
}

export interface Project {
	id: string;
	name: string;
	when: string;
	about: string;
	tools: string;
	points: string[];
	link?: { href: string; label: string };
}

/** A sentence with a link in it: what comes before, the link itself, and what comes after. */
export type Linked = [before: string, link: string, after: string];

export interface Words {
	lang: Lang;
	title: string;
	description: string;
	nav: {
		label: string;
		skip: string;
		top: string;
		work: string;
		projects: string;
		contact: string;
		other: { label: string; name: string };
		sound: string;
		rail: string;
	};
	hero: {
		title: string;
		lead: Linked;
		story: Linked;
		/** The way to the drawing where the 3D scene is missing, and the story with it. */
		sheet: string;
		mail: string;
		cv: string;
	};
	work: { title: string; jobs: Job[] };
	part: { title: string; text: string; with: string };
	made: { title: string; tools: string; projects: Project[] };
	turn: {
		title: string;
		text: string;
		pad: string;
		fresh: string;
		receipt: string;
		saved: string;
		/** What is printed on the receipt. */
		slip: {
			file: string;
			shop: string[];
			motto: string;
			item: string;
			/** Instead of the item, when nothing has been cut. */
			stick: string;
			step: string;
			groove: string;
			/** When there are more grooves than lines. # stands for how many, and languages have up to three endings for them. */
			more: { one: string; few: string; other: string };
			length: string;
			thin: string;
			gone: string;
			mm: string;
			kg: string;
			total: string;
			price: string;
			pay: string;
			notes: string[];
			code: string;
			thanks: string;
		};
	};
	/** The fields of the last sheet, in the order they are read. Where the workshop's name for one is a riddle, the office's name stands beside it. */
	notes: { id: string; name: string; office?: string; text: string }[];
	/** The table of changes on that sheet: every job is one, and `marks` has a letter or a number for each. */
	revisions: { name: string; office: string; marks: string; heads: { mark: string; when: string; company: string; role: string } };
	block: {
		title: string;
		/** The one field that is still empty. A name typed there goes into the subject of the mail, after this word. */
		approved: string;
		empty: string;
		before: string;
		after: string;
		mail: string;
		cv: string;
		elsewhere: string;
	};
}

export const links = {
	mail: 'mailto:gvinok@duck.com',
	address: 'gvinok@duck.com',
	cv: 'German-Vinokurov-CV.pdf',
	linkedin: 'https://www.linkedin.com/in/german-vinokurov-300b26320',
	github: 'https://github.com/germanProgq'
} as const;
