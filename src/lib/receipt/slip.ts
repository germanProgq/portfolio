import { REACH } from '../lathe/hand.ts';
import { RAW, STEP } from '../lathe/profile.ts';
import { links, type Lang, type Words } from '../text/words.ts';
import { apart } from './apart.ts';
import { BARS } from './bars.ts';
import { across, facts } from './facts.ts';
import { sheet } from './paper.ts';
import { arrow, font, LEFT, line, pen, RIGHT, ROLL, SMALL, WIDE, type Pen } from './pen.ts';
import { photo } from './photo.ts';
import type { Tally } from './tally.ts';

/** Dots per millimetre of the part. */
const SCALE = WIDE / REACH;
const TALL = Math.round(RAW * 2 * SCALE);

type Slip = Words['turn']['slip'];
type Context = CanvasRenderingContext2D;

const placeOf = (s: number) => RIGHT - s * SCALE;

/** The part from the side, free end on the right, as the visitor saw it. */
function part(ctx: Context, top: number, { radii }: Tally) {
	const middle = top + TALL / 2;
	const picture = sheet(WIDE, TALL).getContext('2d')!;
	const dots = picture.createImageData(WIDE, TALL);
	photo(radii, WIDE, TALL).forEach((dot, i) => (dots.data[i * 4 + 3] = dot * 255));
	picture.putImageData(dots, 0, 0);
	ctx.imageSmoothingEnabled = false;
	ctx.drawImage(picture.canvas, LEFT, top);
	for (const side of [1, -1]) {
		ctx.lineWidth = 2.4;
		ctx.beginPath();
		for (let i = 0; i < radii.length; i++) ctx.lineTo(placeOf(i * STEP), middle - side * radii[i]! * SCALE);
		ctx.stroke();
	}
	const [free, held] = [radii[0]! * SCALE, radii.at(-1)! * SCALE];
	line(ctx, RIGHT - 1, middle - free, RIGHT - 1, middle + free);
	line(ctx, LEFT + 1, middle - held, LEFT + 1, middle + held);
}

/** Where it is thinnest, between two arrows, as drawings show it. */
function thinnest(ctx: Context, top: number, { thin }: Tally, text: string) {
	const x = placeOf(thin.at);
	const middle = top + TALL / 2;
	const r = (thin.wide / 2) * SCALE;
	line(ctx, x, top - 34, x, middle - r);
	arrow(ctx, x, middle - r, 0, 1);
	line(ctx, x, middle + r, x, top + TALL + 10);
	arrow(ctx, x, middle + r, 0, -1);
	ctx.font = font(SMALL, 600);
	ctx.textAlign = 'center';
	const half = ctx.measureText(text).width / 2;
	ctx.fillText(text, Math.min(RIGHT - half, Math.max(LEFT + half, x)), top - 42);
}

/** Says which line of the list is which place on the part. */
function numbered(ctx: Context, y: number, { steps }: Tally) {
	ctx.font = font(22, 600);
	ctx.textAlign = 'center';
	apart(steps.map(({ at }) => at * SCALE), 26, WIDE).forEach((place, i) => ctx.fillText(String(i + 1), RIGHT - place, y));
}

function length(ctx: Context, y: number, text: string) {
	for (const end of [LEFT + 1, RIGHT - 1]) line(ctx, end, y - 28, end, y + 8);
	line(ctx, LEFT, y, RIGHT, y);
	arrow(ctx, LEFT, y, -1, 0);
	arrow(ctx, RIGHT, y, 1, 0);
	ctx.font = font(SMALL, 600);
	ctx.textAlign = 'center';
	const half = ctx.measureText(text).width / 2 + 12;
	ctx.clearRect(ROLL / 2 - half, y - 16, half * 2, 32);
	ctx.fillText(text, ROLL / 2, y + 10);
}

function view(ctx: Context, write: Pen, sum: Tally, lang: Lang) {
	const top = write.skip(sum.raw ? 24 : 88);
	part(ctx, top, sum);
	if (!sum.raw) thinnest(ctx, top, sum, across(lang, sum.thin.wide));
	const numbers = sum.steps.length > 1 ? 34 : 0;
	if (numbers) numbered(ctx, top + TALL + numbers, sum);
	length(ctx, top + TALL + numbers + 40, String(sum.length));
	write.skip(TALL + numbers + 56);
}

/** A bar code as thick as the raw bar. What is left of the steel is black. What went into chips is pale, every second row, because scanners give up on bars of different lengths. */
function code(ctx: Context, write: Pen, { radii }: Tally) {
	const many = [...BARS].reduce((total, width) => total + Number(width), 0);
	const unit = Math.floor(WIDE / many);
	const wide = many * unit;
	const tall = 170;
	const top = write.skip(28);
	const from = Math.round((ROLL - wide) / 2);
	let next = 0;
	/** The black ones, dot by dot: every second width is a gap. */
	const black = [...BARS].flatMap((width, i) => {
		const here = next;
		next += Number(width) * unit;
		return i % 2 ? [] : Array.from({ length: next - here }, (_, dot) => here + dot);
	});
	for (const x of black) ctx.fillRect(from + x, top, 1, tall);
	for (let row = 1; row < tall; row += 2) ctx.clearRect(from, top + row, wide, 1);
	for (const x of black) {
		const r = radii[Math.round((1 - x / (wide - 1)) * (radii.length - 1))]!;
		const long = Math.round((r / RAW) * tall);
		ctx.fillRect(from + x, Math.round(top + (tall - long) / 2), 1, long);
	}
	write.skip(tall);
}

/** The sum, white on black: the letters are what the print head leaves out. */
function total(ctx: Context, write: Pen, words: Slip) {
	const top = write.skip(26);
	ctx.fillRect(LEFT, top, WIDE, 96);
	ctx.globalCompositeOperation = 'destination-out';
	ctx.font = font(100, 700);
	const size = Math.min(42, ((WIDE - 100) / ctx.measureText(words.total + words.price).width) * 100);
	ctx.font = font(size, 700);
	const base = top + 48 + size * 0.35;
	ctx.textAlign = 'left';
	ctx.fillText(words.total, LEFT + 20, base);
	ctx.textAlign = 'right';
	ctx.fillText(words.price, RIGHT - 20, base);
	ctx.globalCompositeOperation = 'source-over';
	write.skip(96 + 10);
}

/** Sets the whole slip in black on nothing, and returns how long it is. */
export function compose(ctx: Context, words: Slip, lang: Lang, sum: Tally, when: Date): number {
	const { item, steps, more, sums } = facts(words, lang, sum);
	const day = lang === 'ru' ? when.toLocaleDateString('ru') : when.toLocaleDateString('en-GB', { dateStyle: 'medium' });
	const write = pen(ctx);
	ctx.fillStyle = ctx.strokeStyle = '#000';

	write.skip(76);
	for (const [i, word] of words.shop.entries()) {
		if (i) write.skip(22);
		write.fit(word.toUpperCase(), 800);
	}
	write.skip(18);
	write.text(words.motto, SMALL, 500);
	write.table([[day, when.toLocaleTimeString('en-GB', { timeStyle: 'short' })]], 400, false);
	write.thread();
	write.skip(6);
	write.text(item, 38, 700, 1.2);
	view(ctx, write, sum, lang);

	write.skip(14);
	write.table(steps, 600);
	if (more) write.text(more, SMALL, 400, 40 / SMALL);
	write.thread();
	write.table(sums, 600);
	total(ctx, write, words);

	write.text(words.pay, SMALL, 500);
	write.skip(14);
	write.fit(links.address, 700);
	write.skip(22);
	write.thread();
	for (const note of words.notes) {
		write.text(note, SMALL, 500);
		write.skip(8);
	}
	code(ctx, write, sum);
	write.skip(6);
	for (const line of words.code.split('\n')) write.text(line, 24, 500);
	write.skip(16);
	write.text(words.thanks, 38, 700);
	return write.skip(76);
}
