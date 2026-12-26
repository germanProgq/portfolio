import type { Heard } from './ahead.ts';
import { pieceOf } from './bar.ts';
import { RAW } from './profile.ts';

/** A sound that starts now. `take` says which recording of it, and `loud` how hard, where that is not always the same. */
export interface Cue {
	name: 'bite' | 'free' | 'open' | 'shut' | 'ring' | 'chips' | 'paper';
	take?: number;
	loud?: number;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Feeding slower than this, the edge only rubs, and is not heard. */
export const RUBS = 0.03;
/** The parting tool is so narrow that it is hard at work at this share of the feed. */
const NARROW = 0.55;
/** A journey takes the metal off in a hurry: the cut is part of the rush and not the main thing. */
const HURRY = 0.45;
/** This deep in the metal, in mm, the visitor's edge no longer hisses but growls. */
const DEEP = 6;

export interface Cut {
	/** How loud the edge is. */
	loud: number;
	/** What it sounds like: shares of the clean cut, the heavy one, the parting tool and the mill. */
	tone: { fine: number; heavy: number; part: number; mill: number };
	/** How fast the recordings run. Thinner metal moves slower past the tool, so the note drops. */
	pace: number;
}

/**
 * The cut in this very frame. The edge is in the metal or it is not: a slow feed is only a little quieter, because a page
 * scrolled in small steps feeds in small steps too, and must not chatter.
 */
export function cutting({ feed, deep, size, parted, milling, quick }: Pick<Heard, 'feed' | 'deep' | 'size' | 'parted' | 'milling' | 'quick'>): Cut {
	const push = clamp(parted > 0 ? feed / NARROW : feed);
	const loud = clamp((push - RUBS) / (1 - RUBS)) ** 0.4;
	const thick = clamp(size / (RAW * 2));
	const alone = { fine: 0, heavy: 0, part: 0, mill: 0 };
	if (milling) return { loud, tone: { ...alone, mill: 1 }, pace: 0.96 + push * 0.06 };
	// The neck gets thinner and slower until nothing is left to cut.
	if (parted > 0) return { loud: loud * (1 - 0.45 * clamp(parted) ** 3), tone: { ...alone, part: 1 }, pace: 0.7 + thick * 0.42 };
	const heavy = (clamp(push * (1.35 - thick * 1.1) + deep / DEEP) * Math.PI) / 2;
	return {
		loud: loud * (1 - clamp(quick) * (1 - HURRY)),
		tone: { ...alone, fine: Math.cos(heavy), heavy: Math.sin(heavy) },
		pace: 0.74 + thick * 0.32 + push * 0.06 + clamp(quick) * 0.2
	};
}

/** The recorded motor hums D. At this pace it is the A below, and at that one the G above, so at rest and at full speed it fits the music. */
const HUM = { idle: 0.749, most: 1.335 };

/** How fast the spindle on screen turns, 0 to 1. As in `spin.ts` it is slow for the mill, and on a journey along the upright pieces. */
export const spinning = ({ feed, hand, milling, quick, side }: Pick<Heard, 'feed' | 'hand' | 'milling' | 'quick' | 'side'>) =>
	milling || (quick > 0.5 && side < 0) ? 0 : hand ? Number(feed > 0) : clamp(feed);

/** The motor: its note follows the speed, and its strength the work. */
export const humming = (speed: number, work: number) => ({ loud: 0.55 + 0.45 * clamp(work), pace: HUM.idle * (HUM.most / HUM.idle) ** speed });

/** Millimetres a second at which the bar starts to race, and at which it cannot go any faster. */
const RACE = { from: 280, to: 1300 };

/** The bar on its way through the chuck: pushed along it rumbles, on a journey it races. Its note leans with the speed, but steel keeps its own tones. */
export function sliding(run: number) {
	const speed = Math.abs(run);
	const fast = clamp((speed - RACE.from) / (RACE.to - RACE.from));
	const turn = (Math.min(1, fast * 2.5) * Math.PI) / 2;
	const loud = clamp((speed - 4) / 240) ** 0.6;
	return { slide: loud * Math.cos(turn), rush: loud * Math.sin(turn) * (0.5 + 0.5 * fast), pace: 0.92 + 0.32 * clamp(speed / RACE.to) ** 0.8 };
}

/** Picks one of `count` recordings, never the one it picked last time. */
export function another(random: () => number = Math.random) {
	const last: Record<string, number> = {};
	return (name: string, count: number) => (last[name] = ((last[name] ?? 0) + 1 + Math.floor(random() * Math.max(0, count - 1))) % count);
}

/** Seconds in the air before the tip can touch the metal anew. Between two quick passes it does not. */
const AIR = 0.13;
/** Whoever scrolls on where they stopped finds the edge still in its cut: no further than this share of the piece. */
const STILL = 0.004;
/** The jaws clack when they are wide open, and again when they hold. */
const JAWS = { open: 0.9, shut: 0.04 };
/** Seconds that belong to the crack of a piece coming off alone. */
const CRACK = 0.08;
/** A piece rings the moment it is done, if that took at least this long. One that only rushes past has to stand there for a while first. */
const EARNED = { work: 0.2, stand: 0.15 };
/** The same piece does not ring again for this long, nor come off again, and the jaws do not rattle. */
const AGAIN = { ring: 3, free: 1, jaws: 0.2 };

/** The lock still snaps shut by itself when it is finished. Its recording has the click this many seconds in. */
const CLICK = 0.07;

/** Whether a finished piece is on show, and nothing is being done to it. */
const finished = ({ hand, done, parted, quick, open, busy = 0 }: Heard) =>
	!hand && done >= 1 && !parted && !quick && open <= JAWS.shut && busy <= CLICK;

/** Watches the stage frame by frame, and tells which sounds start. Whatever is already there on the first frame makes none. */
export function cues(): (now: number, moment: Heard) => Cue[] {
	/** When the edge was last in the metal, and where. */
	let left = { now: -1, piece: -1, done: -1 };
	/** The piece in the chuck: when work on it began, when it was done, and whether it has had its note. */
	let job = { piece: -1, began: 0, ready: Infinity, rung: true };
	let before: { made: number; open: boolean; sheet: boolean; quick: boolean } | undefined;
	const played: Record<string, number> = {};

	const rested = (what: string, now: number, pause: number) => {
		if (now - (played[what] ?? -pause) < pause) return false;
		played[what] = now;
		return true;
	};

	const bites = (now: number, moment: Heard) => {
		const { feed, piece, done, parted, hand, quick } = moment;
		if (feed <= RUBS) return false;
		const at = done + parted;
		const anew = now - left.now > AIR && (hand > 0.5 || piece !== left.piece || Math.abs(at - left.done) > STILL);
		left = { now, piece, done: at };
		return anew && !quick;
	};

	const rings = (now: number, moment: Heard) => {
		const { piece, done } = moment;
		if (piece !== job.piece || !done) job = { ...job, piece, began: now };
		if (!finished(moment)) {
			job = { ...job, ready: Infinity, rung: false };
			return false;
		}
		job = { ...job, ready: Math.min(job.ready, now) };
		if (job.rung || (job.ready - job.began < EARNED.work && now - job.ready < EARNED.stand)) return false;
		job = { ...job, rung: true };
		return rested(`ring ${piece}`, now, AGAIN.ring);
	};

	return (now, moment) => {
		const { cut, open, quick, sheet, hand } = moment;
		// A hand can touch the metal as gently as it likes.
		const start: Cue[] = bites(now, moment) ? [{ name: 'bite', loud: hand ? cutting(moment).loud ** 0.5 : 1 }] : [];
		/** Pieces that have come off the bar so far. */
		const made = pieceOf(cut);
		if (before && made > before.made && !quick && rested('free', now, AGAIN.free)) start.push({ name: 'free' });
		const wide = before?.open ? open > JAWS.shut : open > JAWS.open && now - (played.free ?? -1) > CRACK;
		const after = { made, open: wide, sheet: sheet > 0.05, quick: quick > 0.5 };
		if (rings(now, moment)) start.push({ name: 'ring', take: moment.piece });
		if (before) {
			if (after.open !== before.open && rested('jaws', now, AGAIN.jaws)) start.push({ name: after.open ? 'open' : 'shut' });
			if (before.quick && !after.quick) start.push({ name: 'chips' });
			if (after.sheet !== before.sheet) start.push({ name: 'paper', take: after.sheet ? 0 : 1 });
		}
		before = after;
		return start;
	};
}
