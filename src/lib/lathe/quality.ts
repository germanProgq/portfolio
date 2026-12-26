/** What drawing one frame may take at sixty a second, in milliseconds, to leave some room for the rest. */
export const BUDGET = 11;
/** The coarsest picture still worth showing, in drawn pixels per CSS pixel. Only for cards that are really too weak for more. */
export const COARSEST = 0.7;
/** On a quicker screen: the share of the time between two frames that drawing may take. */
const ROOM = 0.72;
/** The quickest screen worth keeping up with, in milliseconds from frame to frame. */
const QUICKEST = 6.5;
/** So many times the usual gap after the last one, and a frame feels late. */
const LATE = 1.4;
/** A frame may take this long before the picture gets softer than it should. */
const SLOW = 20;
/** Milliseconds of every frame that do not depend on the number of pixels. */
const ALWAYS = 2;
/** What a browser that saves power gives: thirty pictures a second, in milliseconds from one to the next. */
const HALVED = 33.3;
/** Drawing may take so long there. That is less than the gap at sixty a second, for the moment they are back. */
const SPARE = 15;
/** Longest wait between two measurements that changed nothing, in seconds or so. */
const PATIENCE = 32;
/** A smaller picture has to cost less than this share of the larger one, or the pixels were not the trouble. */
const HELPS = 0.8;
/** Milliseconds a browser needs to get going again after the visitor was somewhere else. */
const SETTLING = 2500;

/**
 * How many sides a round bar gets: `asked`, or what fits where a mesh cannot have more than `most` corners.
 * Every side takes `corners` of them, and one row more closes the circle.
 */
export const sides = (asked: number, corners: number, most: number): number => Math.min(asked, Math.floor(most / corners) - 1);

export interface Quality {
	/** Drawn pixels per CSS pixel right now. */
	ratio: () => number;
	/** Sets the sharpest picture this screen can use, the softest that still looks good on it, and the coarsest that a card may get that is too weak for that. */
	limit: (finest: number, least: number, floor?: number) => void;
	/** Takes the time between two frames on screen, and tells when it is worth timing how long the next one takes to draw. */
	shown: (gap: number) => boolean;
	/** Whether the latest pictures came later than this screen could show them. */
	late: () => boolean;
	/** Takes what the very first picture cost, while nothing else can be known yet. Tells whether the ratio changed, like `timed`. */
	first: (cost: number) => boolean;
	/** Takes what one frame cost to draw, and tells whether the ratio changed. */
	timed: (cost: number) => boolean;
	/** The visitor was somewhere else: what comes now says nothing about the machine. */
	rest: () => void;
	/** Whether even the coarsest picture would cost more than `most`, going by a frame that cost `cost`. */
	beyond: (cost: number, most: number) => boolean;
}

/**
 * Decides how sharp the picture can be on this visitor's machine. Late frames only raise the question:
 * the machine may be busy, or the screen itself slow, as on a phone saving power. The measured cost decides,
 * the best of three before anything gets softer, because other programs use the same graphics card.
 */
export function quality(): Quality {
	let [finest, least, floor] = [1, 1, COARSEST];
	let share = 1;
	let gaps: number[] = [];
	let spent = 0;
	let costs: number[] = [];
	let wait = 1;
	let skip = 0;
	let pause = 0;
	/** The machine is busy with something else: a smaller picture took just as long. */
	let busy = false;
	let last = { ratio: 0, cost: 0 };
	/** The quickest rhythm this screen has shown. */
	let beat = 16.7;
	let late = false;
	/** The browser shows thirty pictures a second, evenly, although the card could do more. */
	let saves = false;

	const ratio = () => finest * share;
	const aim = () => (saves ? SPARE : Math.min(BUDGET, beat * ROOM));
	const fitting = (cost: number) => {
		// Drawing time grows with the number of pixels, so with the square of the ratio.
		const each = Math.max(cost - ALWAYS, 0.1) / ratio() ** 2;
		const [sharp, soft] = [aim(), SLOW].map((most) => Math.sqrt((most - ALWAYS) / each)) as [number, number];
		return Math.min(finest, sharp > least ? sharp : Math.max(busy ? least : floor, Math.min(least, soft)));
	};
	const take = (cost: number) => {
		const before = ratio();
		busy = cost > aim() && (busy || (before < last.ratio && cost > last.cost * HELPS));
		last = { ratio: before, cost };
		const to = fitting(cost);
		if (to > before * 0.95 && to < before * 1.1 && to !== finest) return false;
		share = to / finest;
		return to !== before;
	};

	return {
		ratio,
		late: () => late,
		limit(to, atLeast, lowest = COARSEST) {
			[finest, least, floor] = [to, Math.min(to, atLeast), lowest];
			share = Math.min(1, Math.max(floor / finest, share));
		},
		shown(gap) {
			if (pause > 0) {
				pause -= gap;
				return false;
			}
			gaps.push(gap);
			spent += gap;
			if (gaps.length < 9 || (gaps.length < 50 && spent < 900)) return false;
			// The median, so that a single hiccup raises no question.
			const sorted = gaps.sort((a, b) => a - b);
			const middle = sorted[gaps.length >> 1]!;
			saves = Math.abs(sorted[gaps.length >> 3]! - HALVED) < 3 && last.cost < SPARE;
			gaps = [];
			spent = 0;
			beat = Math.max(QUICKEST, Math.min(beat, middle));
			late = middle > beat * LATE;
			if (!late && share === 1) return false;
			if (skip === 0) return true;
			skip -= 1;
			return false;
		},
		first(cost) {
			last = { ratio: ratio(), cost };
			share = fitting(cost) / finest;
			return share !== 1;
		},
		timed(cost) {
			costs.push(cost);
			if (costs.length < 3 && fitting(cost) < ratio() * 0.95) return false;
			const changed = take(Math.min(...costs));
			costs = [];
			wait = changed ? 1 : Math.min(PATIENCE, wait * 2);
			skip = changed ? 0 : wait;
			return changed;
		},
		rest() {
			pause = SETTLING;
			gaps = [];
			costs = [];
			spent = 0;
		},
		beyond: (cost, most) => cost * (floor / ratio()) ** 2 > most
	};
}
