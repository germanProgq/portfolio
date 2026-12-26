import { RAW } from '../lathe/profile.ts';

/** How bright polished steel looks where it faces down (-1), towards the eye (0) and up (1): a lamp above, a lit bench below. */
const LIGHT = [
	[-1, 0.5],
	[-0.88, 0.46],
	[-0.7, 0.14],
	[-0.34, 0.08],
	[0, 0.36],
	[0.22, 0.66],
	[0.4, 1.02],
	[0.62, 1.05],
	[0.8, 0.5],
	[1, 0.2]
] as const;

function shine(up: number): number {
	const next = Math.max(1, LIGHT.findIndex(([at]) => at >= up));
	const [a, b] = [LIGHT[next - 1]!, LIGHT[next]!];
	return a[1] + ((b[1] - a[1]) * (up - a[0])) / (b[0] - a[0]);
}

/** A number from 0 to 1 that looks random and is always the same for the same place. */
export const grain = (x: number, y = 0) => {
	const wave = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
	return wave - Math.floor(wave);
};

/** Turns brightness into printed dots, the way Bill Atkinson did it for the first Macintosh: clean whites, solid blacks. */
export function dither(light: Float32Array, wide: number): Uint8Array {
	const left = light.slice();
	const dots = new Uint8Array(light.length);
	const spill = [1, 2, wide - 1, wide, wide + 1, wide * 2];
	for (let i = 0; i < left.length; i++) {
		const white = left[i]! > 0.5;
		dots[i] = white ? 0 : 1;
		const miss = (left[i]! - Number(white)) / 8;
		for (const step of spill) if (i + step < left.length) left[i + step]! += miss;
	}
	return dots;
}

/** The part from the side as black dots, free end on the right, as the visitor saw it. */
export function photo(radii: ArrayLike<number>, wide: number, tall: number): Uint8Array {
	const light = new Float32Array(wide * tall).fill(1);
	const scale = tall / 2 / RAW;
	const at = (x: number) => radii[Math.round((1 - Math.min(wide - 1, Math.max(0, x)) / (wide - 1)) * (radii.length - 1))]!;
	const mm = wide / (radii.length / 5);
	for (let x = 0; x < wide; x++) {
		const r = at(x);
		const slope = ((at(x + 1) - at(x - 1)) / 2) * mm;
		const lean = Math.hypot(1, slope);
		const raw = r > RAW - 0.05;
		// Every pass of the tool leaves a ring that is a little lighter or darker than its neighbours.
		const ring = 0.86 + 0.28 * grain(x);
		for (let y = 0; y < tall; y++) {
			const up = (tall / 2 - y - 0.5) / (r * scale);
			if (Math.abs(up) > 1) continue;
			const glow = shine(up / lean) - (slope / lean) * 0.3;
			light[y * wide + x] = raw ? 0.1 + 0.5 * glow * (0.7 + 0.6 * grain(x >> 3, y >> 1)) : glow * ring;
		}
	}
	return dither(light, wide);
}
