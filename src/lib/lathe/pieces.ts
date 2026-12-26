import type { Color, Object3D, Vector2, Vector4 } from 'three';
import { fedFor, lead, own, pieceAt, pieceOf, STUB } from './bar.ts';
import { clamp, type Act } from './director.ts';
import { figure, type Cast } from './figures.ts';
import { REACH, type Hand } from './hand.ts';
import { parts, type Look } from './parts.ts';
import { BALL, DONE, type Tie } from './finish.ts';
import { career, careerProgram, cut, KERF, NOSE, partOff, RAW, relight, secondAt, STEP, type Progress, type Tool } from './profile.ts';
import type { Shown } from './shadow.ts';
import type { Raw } from './raw.ts';
import type { Spin } from './spin.ts';
import { CAPS, FAR, grid, turned, type Turned } from './turned.ts';

/** Rings of corners along the bar, one every 0.4 mm where the outline needs them (rings.ts). */
const COLUMNS = 1000;
/** Corners that one side of the bar takes, with those that close its ends. */
export const CORNERS = COLUMNS + 1 + CAPS;
/** Pieces that can be in the picture at once: the one in the chuck, and those that have just been taken off. */
const SLOTS = 3;
/** Further out than this, no picture shows the foot of a piece. */
const GONE = 570;
/** A groove cut by hand can be ten times as deep as it is wide. Its walls are bright steel and hand the light down to each other, so its bottom is dark, not black. */
const DEEP = 0.4;
/** Bar inside the chuck that is still drawn. */
const HELD = 40;
/** Seconds a model takes to come out of the bar when it arrives after its turn. */
const LATE = 0.8;
/** A spindle that only sways in front of the visitor is slower than this, in radians a second. */
const SLOW = 0.3;

const IDLE: Tool = { by: 'tool', s: 0, r: RAW, stock: RAW, bite: 0, marks: DONE };
const steel: Look = { color: [0.63, 0.62, 0.595], roughness: 0.17 };
const lookOf = (piece: number) => parts[piece - 1]?.look ?? steel;
const shaft = careerProgram();

/** How far down a milled piece is cut. The last cut runs on past the end, and its foot takes that up, so that the steel ends exactly where the model begins. */
const level = (s: number, length: number, milled: number) => (s <= milled ? s : milled + ((s - milled) / (length - milled)) * (length + KERF - milled));

/** Where the tool meets the piece in the chuck, with places in the world, and how far that piece is. */
export interface Contact extends Tool {
	x: number;
	piece: number;
	done: number;
	/** How deep it is being parted off, 0 to 1. */
	parted: number;
	/** The mill is at work, not the turning tool. */
	milling: boolean;
	/** The piece on show has a face, and nothing hides it any more: it wants to look at the visitor. */
	facing: boolean;
	/** How far it sways then, in radians, if not as far as the others. */
	sway: number | undefined;
	/** Seconds for which it will still move by itself. */
	busy: number;
	/** The last piece has just been cut through, and fresh bar is still on its way. */
	through: boolean;
	/** Free end of the bar in the chuck. */
	end: number;
	/** Everything in the picture, for the shadow on the paper. */
	shown: Shown[];
}

export interface Row {
	objects: () => Object3D[];
	/** Puts every piece that can be seen where it belongs, and says where the tool cuts. */
	show: (act: Act, hand: Hand, spindle: Spin, now: number, delta: number) => Contact;
	/** Fetches the models one after the other. Each one is handed over before it is first shown, and `arrived` says when it can be. */
	load: (added: (stand: Object3D) => Promise<unknown>, arrived: () => void) => Promise<void>;
	dispose: () => void;
}

interface Slot {
	bar: Turned;
	piece: number;
	state: string;
	/** All radii of the visitor's bar added up. Steel only ever comes off, so this changes with every cut, and with nothing else. */
	steel: number;
	/** Where the tool is while this one is in the chuck. */
	tool: Tool;
}

/** What the spindle has to do for the tool that is at work, if the two are tied to each other. */
export function tieOf({ cut, quick, away }: Pick<Act, 'cut' | 'quick' | 'away'>): Tie | undefined {
	if (pieceOf(cut) > 0 || quick > 0.5 || away > 0) return undefined;
	const tie = secondAt(career, cut)?.tie;
	return tie?.hold ? tie : undefined;
}

/** A finished piece may move by itself while its spindle hardly turns and the tools are away from it. */
export const rests = ({ rest, quick }: Pick<Act, 'rest' | 'quick'>, whole: boolean, rate: number) => whole && rest > 0.99 && quick < 0.5 && Math.abs(rate) < SLOW;

export function row(rows: number, taps: number, pixel: { value: number }, paper: { value: number }, lamps: { value: number[] }, raw: Raw): Row {
	const corners = grid(COLUMNS, rows);
	const slots: Slot[] = Array.from({ length: SLOTS }, () => ({ bar: turned(COLUMNS, corners, taps, pixel, paper, lamps, raw), piece: -1, state: '', steel: 0, tool: IDLE }));
	const models = new Map<number, { cast: Cast; ready: number }>();
	/** Pieces whose model has not arrived yet. They stay raw until it has. */
	const awaited = new Set(parts.flatMap((part, i) => (part.milled ? [i + 1] : [])));

	const dress = (slot: Slot, piece: number) => {
		if (slot.piece === piece) return;
		Object.assign(slot, { piece, state: '', steel: 0 });
		const look = lookOf(piece);
		slot.bar.material.color.setRGB(...look.color);
		slot.bar.material.roughness = look.roughness;
		(slot.bar.uniforms['uPaint']!.value as Vector4[]).forEach((paint, i) => paint.set(...(look.paint?.[i] ?? [0, 0, 0, 0])));
		slot.bar.uniforms['uFrom']!.value = pieceAt(piece).from;
		slot.bar.uniforms['uFace']!.value = piece ? 1 : 0;
	};

	/** Shapes one piece. Nothing is worked out twice while nothing changes. */
	const shape = (slot: Slot, progress: Progress, hand: Hand): Tool => {
		const { data } = slot.bar;
		if (slot.piece >= own) {
			hand.draw(data, slot.piece - own);
			const neck = partOff(data, REACH, progress.off);
			let steel = 0;
			for (let i = 0; i < data.length; i += 4) steel += data[i]!;
			if (steel !== slot.steel) {
				slot.steel = steel;
				relight(data, DEEP);
				slot.bar.touch();
			}
			return { ...IDLE, s: REACH + KERF - NOSE, r: neck, stock: neck, bite: Number(progress.off > 0 && progress.off < 1) };
		}
		const tool = cut(slot.piece ? parts[slot.piece - 1]!.program() : shaft, progress, data);
		slot.bar.touch();
		return tool;
	};

	/** The face of a piece mirrors the foot of the one before it, in its colour. */
	const ahead = (piece: number, radius: number, gap: number) => {
		const { uniforms } = slots[piece % SLOTS]!.bar;
		(uniforms['uAhead']!.value as Vector2).set(radius, gap);
		(uniforms['uFoot']!.value as Color).setRGB(...lookOf(piece - 1).color);
	};

	/** Stands the model on its foot, and shows as much of it as has been cut free. */
	const place = ({ stand, free, play }: Cast, foot: number, from: number, turn: number, ...moment: Parameters<Cast['play']>) => {
		stand.visible = true;
		stand.position.x = foot;
		stand.rotation.x = -turn;
		free(from);
		play(...moment);
	};

	/** The piece in the chuck. */
	let here = 0;

	return {
		objects: () => slots.map((slot) => slot.bar.mesh),
		show(act, hand, { turn, rate }, now, delta) {
			const current = pieceOf(act.cut);
			here = current;
			for (const slot of slots) slot.bar.mesh.visible = false;
			models.forEach(({ cast }) => (cast.stand.visible = false));
			const shown: Shown[] = [];
			let contact: Contact | undefined;
			for (let piece = current; piece >= 0 && piece > current - SLOTS; piece--) {
				const { from, to } = pieceAt(piece);
				const length = to - from;
				const end = act.fed - from + lead(piece, act);
				if (end - length > GONE) continue;
				const slot = slots[piece % SLOTS]!;
				dress(slot, piece < own ? piece : piece + act.skip);
				const inside = piece === current;
				const model = models.get(piece);
				if (model && model.ready < 1) model.ready = delta === 0 ? 1 : Math.min(1, model.ready + delta / LATE);
				const ready = model?.ready ?? (awaited.has(piece) ? 0 : 1);
				const s = Math.min(length, act.cut - from) * ready;
				const parted = clamp((act.cut - to) / KERF);
				const { milled = 0 } = parts[piece - 1] ?? {};
				const deep = level(s, length, milled);
				const leaving = act.away > 0 && act.cut >= to;
				const state = `${s} ${parted} ${act.quick} ${leaving}`;
				// The visitor's bar changes under their hand, so it is always looked at again.
				if (state !== slot.state || piece >= own) {
					slot.tool = shape(slot, { s: milled ? (deep * length) / (length + KERF) : s, off: parted, quick: act.quick, leaving }, hand);
					slot.state = state;
					for (const [name, value] of Object.entries(slot.tool.marks)) slot.bar.uniforms[name]!.value = value;
				}
				slot.bar.trim(inside ? end + HELD : length + KERF / 2);
				shown.push({ data: slot.bar.data, end, length: inside ? end + HELD : length });
				ahead(piece, 0, FAR);
				if (!inside) ahead(piece + 1, slot.bar.data[Math.round((length - 1) / STEP) * 4]!, KERF + lead(piece, act));
				slot.bar.mesh.position.x = end;
				slot.bar.uniforms['uCentre']!.value = piece ? 0 : clamp(1 - act.away * 100);
				slot.bar.uniforms['uTurn']!.value = turn;
				slot.bar.mesh.visible = true;
				// Before the first cut the top of the model lies right in the face of the bar, and would show through it as a jagged line.
				if (model) place(model.cast, end - length, s < 0.01 ? end + 1 : end - deep, turn, now, clamp(s / milled), delta === 0, inside && rests(act, s >= milled && parted === 0, rate), parted);
				if (!inside) continue;
				const slow = act.quick < 0.5;
				// The tool withdraws from the middle, and the mill waits.
				const through = slow && s === 0 && act.hand === 0 && act.fed < fedFor(piece) - 0.01;
				const figure = slow && !through && milled > 0 && s < milled;
				contact = {
					...slot.tool,
					...(figure && { by: 'mill', ...(model && { r: model.cast.reach(length - s, turn) }) }),
					...(through && { r: 0 }),
					x: through ? STUB - KERF + NOSE : end - (figure ? s - BALL : slot.tool.s),
					piece: Math.min(piece, parts.length + 1),
					done: clamp(s / length),
					parted,
					milling: figure || (slow && !through && slot.tool.by === 'mill'),
					sway: model?.cast.sway,
					busy: model?.cast.busy() ?? 0,
					facing: milled > 0 && s >= milled,
					through,
					end,
					shown
				};
			}
			return contact!;
		},
		async load(added, arrived) {
			const waiting = new Map(parts.flatMap(({ id, milled }, i) => (milled ? [[i + 1, id] as const] : [])));
			const failed = new Set<number>();
			const next = () => {
				if (!waiting.size) return undefined;
				// The nearest first: a visitor may open the page right at a piece.
				const [piece, id] = [...waiting].reduce((a, b) => (Math.abs(b[0] - here) < Math.abs(a[0] - here) ? b : a));
				waiting.delete(piece);
				return { piece, id, coming: figure(id).catch((error: unknown) => console.error(`The model of ${id} did not load.`, error)) };
			};
			for (let one = next(); one; ) {
				const { piece, id, coming } = one;
				const cast = await coming;
				if (!cast && !failed.has(piece)) waiting.set(piece, id);
				if (!cast) failed.add(piece);
				// It travels while the graphics card gets to know this one.
				one = next();
				if (!cast) continue;
				await added(cast.stand);
				// If its raw bar is in the picture already, it comes out of it slowly.
				const seen = slots.some((slot) => slot.piece === piece && slot.bar.mesh.visible);
				models.set(piece, { cast, ready: Number(!seen) });
				arrived();
			}
		},
		dispose() {
			slots.forEach((slot) => slot.bar.dispose());
			models.forEach(({ cast }) => cast.dispose());
		}
	};
}
