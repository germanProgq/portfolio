import type { Words } from '../text/words.ts';

/** Everything on the slip is measured in dots of the print head, eight to a millimetre. */
export const ROLL = 640;
/** Leaves just the width of the bar code. */
export const LEFT = 43;
export const RIGHT = ROLL - LEFT;
export const WIDE = RIGHT - LEFT;
/** The size of most of the text. */
export const SMALL = 28;

type Context = CanvasRenderingContext2D;

export const font = (size: number, weight: number) => `${weight} ${size}px "Geologica Variable", system-ui, sans-serif`;

/** Loads the letters the slip needs: the page itself may not have used all of them yet. */
export const letters = (words: Words['turn']['slip']) => document.fonts.load(font(40, 700), JSON.stringify(words));

/** Writes line under line. */
export function pen(ctx: Context) {
	let y = 0;
	const set = (size: number, weight: number, align: CanvasTextAlign = 'left') => {
		ctx.font = font(size, weight);
		ctx.textAlign = align;
	};

	/** Digits stand in cells of one width, so figures in different lines stand exactly under each other. */
	const cells = (text: string) => {
		const cell = Math.max(...Array.from({ length: 10 }, (_, digit) => ctx.measureText(String(digit)).width));
		return (text.match(/\d|\D+/g) ?? []).map((part) => {
			const wide = ctx.measureText(part).width;
			return /\d/.test(part) ? { part, wide: cell, in: (cell - wide) / 2 } : { part, wide, in: 0 };
		});
	};
	const widthOf = (text: string) => cells(text).reduce((sum, { wide }) => sum + wide, 0);
	/** Writes figures, and returns where they end. */
	const figures = (text: string, x: number) =>
		cells(text).reduce((from, { part, wide, in: indent }) => {
			ctx.fillText(part, from + indent, y);
			return from + wide;
		}, x);

	return {
		/** Moves the paper on, and returns where it is now. */
		skip: (dots: number) => (y += dots),
		/** One line, as large as the paper allows. */
		fit(text: string, weight: number) {
			set(100, weight);
			const box = ctx.measureText(text);
			const size = (WIDE / (box.actualBoundingBoxRight + box.actualBoundingBoxLeft)) * 100;
			set(size, weight);
			y += Math.round(size * 0.74);
			ctx.fillText(text, LEFT + (box.actualBoundingBoxLeft * size) / 100, y);
		},
		text(text: string, size: number, weight: number, lead = 1.3) {
			set(size, weight);
			let line = '';
			const print = () => {
				y += Math.round(size * lead);
				ctx.fillText(line, LEFT, y);
			};
			for (const word of text.split(' ')) {
				const longer = line ? `${line} ${word}` : word;
				if (line && ctx.measureText(longer).width > WIDE) {
					print();
					line = word;
				} else line = longer;
			}
			print();
		},
		/** Names on the left, figures in columns on the right, and dots to lead the eye across. */
		table(rows: string[][], weight: number, dots = true) {
			set(SMALL, weight);
			const columns = rows[0]!.map((_, k) => Math.max(...rows.map((row) => widthOf(row[k]!))));
			const space = ctx.measureText(' ').width;
			for (const [name, ...values] of rows) {
				y += 40;
				set(SMALL, 400);
				const from = figures(name!, LEFT) + 10;
				set(SMALL, weight);
				let x = RIGHT;
				let to = x;
				for (const [i, value] of [...values.entries()].reverse()) {
					to = x - widthOf(value);
					figures(value, to);
					x -= columns[i + 1]! + space;
				}
				if (dots) for (let x = Math.ceil(from / 10) * 10; x < to - 10; x += 10) ctx.fillRect(x, y - 3, 3, 3);
			}
		},
		/** A thread, cut right across the paper. */
		thread() {
			y += 34;
			ctx.lineWidth = 2.6;
			ctx.beginPath();
			for (let x = LEFT; x < RIGHT - 4; x += 8) {
				ctx.moveTo(x, y);
				ctx.lineTo(x + 6, y - 14);
			}
			ctx.stroke();
			y += 6;
		}
	};
}

export type Pen = ReturnType<typeof pen>;

/** The point of an arrow that comes from the direction (-dx, -dy). */
export const arrow = (ctx: Context, x: number, y: number, dx: number, dy: number) => {
	ctx.beginPath();
	ctx.moveTo(x, y);
	ctx.lineTo(x - dx * 14 - dy * 4, y - dy * 14 - dx * 4);
	ctx.lineTo(x - dx * 14 + dy * 4, y - dy * 14 + dx * 4);
	ctx.fill();
};

export const line = (ctx: Context, ...points: number[]) => {
	ctx.lineWidth = 2;
	ctx.beginPath();
	for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
	ctx.stroke();
};
