import { grain } from './photo.ts';

/** Pixels per dot of the print head. */
export const DOT = 2;
/** Room around the slip for its shadow, in pixels. */
export const AIR = 48;

/** The edge a slip was torn off at: small teeth, some of them blunt, and a line that wanders, because nobody tears straight. */
const tear = (x: number, wide: number, seed: number) => {
	const pitch = 22;
	const n = Math.floor(x / pitch);
	const t = x / pitch - n;
	const deep = 6 + 9 * grain(n, seed);
	const along = x / wide;
	return deep * (1 - Math.abs(t * 2 - 1)) + 9 * along + 4 * Math.sin(along * 5 + seed) + 15 * Math.max(0, along - 0.86) * 7 * grain(1, seed) + 1.5 * grain(x, seed);
};

const outline = (wide: number, tall: number) => {
	const path = new Path2D();
	for (let x = 0; x <= wide; x += 2) path.lineTo(x, tear(x, wide, 3) + 4);
	for (let x = wide; x >= 0; x -= 2) path.lineTo(x, tall - 40 + tear(x, wide, 8));
	path.closePath();
	return path;
};

export const sheet = (wide: number, tall: number) => {
	const canvas = document.createElement('canvas');
	canvas.width = wide;
	canvas.height = tall;
	return canvas;
};

/** Few shades, or the picture would be twice as heavy. */
const shade = (dark: number) => Math.round(dark * 32) / 32;

/** What the heat leaves on the paper. A few pins of the print head are weak, it needs some rows to get hot, the paper moves on in tiny steps, and the more pins burn at once, the less current each of them gets. */
export function burn(ink: ImageData): HTMLCanvasElement {
	const { width, height, data } = ink;
	const pins = Float32Array.from({ length: width }, (_, x) => (grain(x >> 1, 2) > 0.993 ? 0.74 : 1));
	const heat = new Float32Array(width);
	for (let y = 0; y < height; y++) {
		const from = y * width * 4;
		let busy = 0;
		for (let i = from + 3; i < from + width * 4; i += 4) if (data[i]! > 127) busy++;
		const row = (y % DOT ? 0.94 : 1) * (0.975 + 0.05 * grain(y >> 3, 6)) * (1 - (0.08 * busy) / width);
		for (let x = 0; x < width; x++) {
			const i = from + x * 4;
			const black = data[i + 3]!;
			heat[x] = heat[x]! + ((black > 127 ? 1 : 0) - heat[x]!) * 0.2;
			if (!black) continue;
			data[i] = 27;
			data[i + 1] = 28;
			data[i + 2] = 34;
			data[i + 3] = black * shade(Math.min(1, pins[x]! * row * (0.8 + 0.2 * Math.min(1, heat[x]! * 1.5))));
		}
	}
	const canvas = sheet(width, height);
	canvas.getContext('2d')!.putImageData(ink, 0, 0);
	return canvas;
}

/** Puts the print on thermal paper: torn at both ends, slightly curled, with its shadow. */
export function paper(ink: HTMLCanvasElement): HTMLCanvasElement {
	const { width: wide, height: tall } = ink;
	const canvas = sheet(wide + AIR * 2, tall + AIR * 2);
	const ctx = canvas.getContext('2d')!;
	const shape = outline(wide, tall);
	ctx.translate(AIR, AIR);

	ctx.save();
	ctx.fillStyle = '#f5f6f5';
	for (const [blur, down, dark] of [
		[34, 14, 0.3],
		[6, 2, 0.28]
	] as const) {
		ctx.shadowColor = `rgb(0 0 0 / ${dark})`;
		ctx.shadowBlur = blur;
		ctx.shadowOffsetY = down;
		ctx.fill(shape);
	}
	ctx.restore();

	ctx.save();
	ctx.clip(shape);
	ctx.drawImage(ink, 0, 0);
	const curl = ctx.createLinearGradient(0, 0, 0, tall);
	for (const [at, dark] of [[0, 0.1], [0.05, 0], [0.4, 0.035], [0.72, 0], [0.94, 0.02], [1, 0.12]] as const) curl.addColorStop(at, `rgb(40 52 60 / ${dark})`);
	ctx.fillStyle = curl;
	ctx.fillRect(0, 0, wide, tall);
	ctx.restore();
	return canvas;
}

/** A smaller copy to show on the page. Halved step by step: a browser that shrinks a picture a lot in one go skips most of its rows. */
export function smaller(big: HTMLCanvasElement, wide: number): HTMLCanvasElement {
	// Hidden while it was being printed, the page has no width at all.
	if (wide >= big.width || big.width < 2) return big;
	const next = Math.max(wide, Math.ceil(big.width / 2));
	const canvas = sheet(next, Math.round((big.height * next) / big.width));
	const ctx = canvas.getContext('2d')!;
	ctx.imageSmoothingQuality = 'high';
	ctx.drawImage(big, 0, 0, canvas.width, canvas.height);
	return smaller(canvas, wide);
}
