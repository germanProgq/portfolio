import { STEP } from './profile.ts';

/** Something that hangs over the paper: four numbers per sample, the radius first, from its free end, and where that end is. */
export interface Shown {
	data: Float32Array;
	end: number;
	length: number;
}

/** What is not turned, as a soft box: its middle along the bar and beside it, and how far it reaches from there both ways. */
export type Box = [x: number, y: number, long: number, wide: number];

/** The blade of the tool, its head, and the shank in its block, from its tip upwards. A jaw is as high as its steps are on average. Sizes as in model/machine. */
const TOOL = [[-1, 1, 0, 40], [-6.6, 14.5, 36, 88], [-17, 25, 88, 178]] as const;
const JAW = { high: 27, from: 28.5, to: 78, half: 11.5 };
export const BOXES = TOOL.length + 3;

const box = (left: number, right: number, low: number, high: number): Box => [(left + right) / 2, (low + high) / 2, Math.abs(right - left) / 2, Math.abs(high - low) / 2];

/** The tool with its tip at `tip`, from above or from below, and the three jaws of a chuck that stands at `turn`. */
export function boxes(tip: { x: number; y: number }, side: 1 | -1, turn: number): Box[] {
	const jaws = [1, 3, 5].map((third) => {
		const angle = turn + (third * Math.PI) / 3;
		const [up, flat] = [Math.sin(angle), JAW.half * Math.abs(Math.cos(angle))];
		const ends = [JAW.from * up, JAW.to * up];
		return box(0, JAW.high, Math.min(...ends) - flat, Math.max(...ends) + flat);
	});
	return [...TOOL.map(([left, right, low, high]) => box(tip.x + left * side, tip.x + right * side, tip.y + low * side, tip.y + high * side)), ...jaws];
}

/** The shadow is known for every millimetre, from inside the chuck to further out than any screen shows. */
export const FROM = -140;
export const COUNT = 720;
const CHUCK = { end: 2, radius: 80 };
/** Millimetres. Three plain averages this wide, one after the other, are as soft as light from a broad lamp. */
const SOFT = 13;

/** Averages every second number, beginning with the first or the second. */
function smear(pairs: Float32Array, channel: 0 | 1) {
	const before = pairs.slice();
	const half = SOFT >> 1;
	const at = (i: number) => before[Math.min(COUNT - 1, Math.max(0, i)) * 2 + channel]!;
	let sum = 0;
	for (let i = -half; i < half; i++) sum += at(i);
	for (let i = 0; i < COUNT; i++) {
		sum += at(i + half) - (i ? at(i - half - 1) : 0);
		pairs[i * 2 + channel] = sum / SOFT;
	}
}

/**
 * Fills in two numbers per millimetre: how much of the light is held up there, 0 to 1, and how thick the thing is that
 * does it. Both are blurred along the bar, so a narrow groove is a dent in the shadow and never a stripe.
 */
export function outline(pairs: Float32Array, pieces: Shown[]) {
	pairs.fill(0);
	for (const { data, end, length } of pieces) {
		const last = Math.min(data.length / 4 - 1, Math.round(length / STEP));
		for (let i = 0; i <= last; i++) {
			const mm = Math.floor(end - i * STEP - FROM);
			if (mm < 0 || mm >= COUNT) continue;
			pairs[mm * 2] = pairs[mm * 2]! + STEP;
			pairs[mm * 2 + 1] = pairs[mm * 2 + 1]! + STEP * data[i * 4]!;
		}
	}
	for (let mm = 0; mm < CHUCK.end - FROM; mm++) pairs.set([1, CHUCK.radius], mm * 2);
	for (let i = 0; i < 3; i++) for (const channel of [0, 1] as const) smear(pairs, channel);
	for (let i = 0; i < COUNT; i++) pairs[i * 2 + 1] = pairs[i * 2 + 1]! / Math.max(pairs[i * 2]!, 1e-3);
}
