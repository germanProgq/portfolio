/** Top of every stop, and where the last one ends, in pixels from the top of the page. */
export interface Track {
	tops: number[];
	end: number;
}

/** How far down each stop its words begin. The picture keeps clear of them, and darkens behind them. */
export const wordsAt = (sections: HTMLElement[]): number[] => sections.map((section) => section.querySelector<HTMLElement>('.words')?.offsetTop ?? 0);

export function measure(sections: HTMLElement[], tall: number): Track {
	const tops = sections.map((section) => section.getBoundingClientRect().top + scrollY);
	const last = sections.at(-1);
	return { tops, end: last ? last.getBoundingClientRect().bottom + scrollY - tall : 0 };
}

/** Turns a scroll position into a place on the page: 3.5 is halfway through the fourth stop. */
export function placeAt(y: number, { tops, end }: Track): number {
	const next = tops.findIndex((top) => top > y);
	const stop = (next === -1 ? tops.length : next) - 1;
	if (stop < 0) return 0;
	const from = tops[stop]!;
	const to = tops[stop + 1] ?? Math.max(end, from + 1);
	return stop + Math.min(0.999, Math.max(0, (y - from) / (to - from)));
}

/** The scene has scrolled away, only the drawing sheet is left to see. */
export const isPast = (y: number, { end }: Track, tall: number): boolean => y > end + tall * 0.3;

/** The scroll position for a place on the page: the way back. */
export function scrollFor(place: number, { tops, end }: Track): number {
	const stop = Math.min(tops.length - 1, Math.floor(place));
	const from = tops[stop]!;
	return from + (place - stop) * ((tops[stop + 1] ?? end) - from);
}

/** Where to scroll once the page has changed its shape: the browser keeps the pixels, the visitor wants to keep the place. */
export const sameIn = (y: number, before: Track, after: Track): number => (y > before.end ? y - before.end + after.end : scrollFor(placeAt(y, before), after));
