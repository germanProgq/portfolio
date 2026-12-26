import { REACH } from './hand.ts';
import { parts } from './parts.ts';
import { KERF, SHAFT } from './profile.ts';

/** The whole page is cut from one long bar. Places on it are in mm, counted from its very first end. */

/** Raw bar left standing between the jaws and the foot of every piece. */
export const STUB = 54;

export interface Piece {
	from: number;
	to: number;
}

/** What the lathe has done so far: mm of the bar that are cut, and mm that have come out of the chuck. */
export interface Bar {
	cut: number;
	fed: number;
}

/** The shaft, the projects in their order, and the visitor's own. */
const pieces = [SHAFT, ...parts.map((part) => part.length), REACH].reduce<Piece[]>((row, length) => {
	const from = row.length ? row.at(-1)!.to + KERF : 0;
	return [...row, { from, to: from + length }];
}, []);

/** The first piece that belongs to the visitor. Every new bar they ask for is one more. */
export const own = pieces.length - 1;

export function pieceAt(index: number): Piece {
	if (index <= own) return pieces[index]!;
	const { from, to } = pieces[own]!;
	const on = (index - own) * (REACH + KERF);
	return { from: from + on, to: to + on };
}

/** The piece that sits in the chuck once `cut` mm are cut: the last one begun. */
export function pieceOf(cut: number): number {
	const known = pieces.findLastIndex((piece) => piece.from <= cut);
	return known < own ? known : own + Math.floor((cut - pieces[own]!.from + 1e-6) / (REACH + KERF));
}

/** How much of the bar is out of the chuck while this piece is cut. */
export const fedFor = (index: number) => pieceAt(index).to + STUB;

const share = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));

/** How much would be out if the bar ran past a tool that stands still, the way it does on a fast journey. */
export function running(cut: number): number {
	const index = pieceOf(cut);
	if (index === 0) return fedFor(0);
	const { from, to } = pieceAt(index);
	return fedFor(index - 1) + (fedFor(index) - fedFor(index - 1)) * share(cut, from, to);
}

const later = (a: Bar, b: Bar) => b.cut > a.cut || (b.cut === a.cut && b.fed >= a.fed);
const order = (a: Bar, b: Bar) => (later(a, b) ? [a, b] : [b, a]) as [Bar, Bar];

/** Millimetres of metal that pass between two states. */
export function way(a: Bar, b: Bar): number {
	const [low, high] = order(a, b);
	return high.cut - low.cut + Math.max(0, high.fed - Math.max(low.fed, running(high.cut)));
}

/** A state on the way from `a` to `b`, forwards or backwards. The bar never jumps and never turns round. */
export function along(a: Bar, b: Bar, part: number): Bar {
	const [low, high] = order(a, b);
	const gone = low.cut + way(a, b) * (low === a ? part : 1 - part);
	const cut = Math.min(high.cut, gone);
	return { cut, fed: Math.max(low.fed, running(cut)) + gone - cut };
}

/** How far a finished piece has flown off the bar that pushes it, after it was pushed `by` mm. */
export const lift = (by: number) => 0.02 * Math.max(0, by - 6) ** 2;

/** How far a piece of the visitor slides on alone, once the jaws hold the bar that pushed it: out of every picture. */
export const SLIDE = 210;
/** Share of the way on which it gathers speed, and the last millimetres of the bar, in which the jaws stop it. */
const START = 0.12;
const BRAKE = 16;

/**
 * The visitor's next bar shoves the finished piece out of the picture. Both go at one speed, then the bar stops and the
 * piece does not. `t` runs from 0 to 1, and `fed` and `slid` are millimetres.
 */
export function shove(t: number): { fed: number; slid: number } {
	const all = REACH + KERF;
	const gone = ((all + SLIDE) * (t < START ? t ** 2 / (2 * START) : t - START / 2)) / (1 - START / 2);
	const late = Math.min(2 * BRAKE, gone - all + BRAKE);
	const fed = late < 0 ? gone : all - BRAKE + late - late ** 2 / (4 * BRAKE);
	return { fed, slid: gone - fed };
}

/** How many millimetres further than the bar behind it a finished piece has moved. */
export function lead(piece: number, { fed, slid }: { fed: number; slid: number }): number {
	const pushed = Math.max(0, fed - fedFor(piece));
	if (piece < own) return lift(pushed);
	// The visitor's next bar closes the cut before it pushes, and never lets go of what it pushes.
	const alone = Math.min(SLIDE, Math.max(0, slid - (piece - own) * SLIDE));
	// Where only the very widest screens can still see it, it hurries to get out of those as well.
	return alone + 0.04 * Math.max(0, alone - 150) ** 2 - Math.min(KERF, pushed);
}
