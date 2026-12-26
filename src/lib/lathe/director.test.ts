import { describe, expect, it } from 'vitest';
import { fedFor, lead, own, pieceAt, pieceOf } from './bar.ts';
import { CUT, direct, drawing, firstJob, firstPart, goesOnTo, lands, MADE, overview, stops, type Act } from './director.ts';
import { SLOTS, THREAD } from './finish.ts';
import { parts } from './parts.ts';
import { shapeOf, type Pose } from './poses.ts';
import { career, careerProgram, cut, GROOVES, KERF, SAMPLES, STEP } from './profile.ts';

const steps = Array.from({ length: drawing * 400 }, (_, i) => i / 400);
const shapes = ['wide', 'narrow', 'small', 'short', 'strip'] as const;

describe('direct', () => {
	it('has one stop for the opening, each job, the shaft, each project and the bar of the visitor', () => {
		expect(stops).toHaveLength(1 + 7 + 1 + 9 + 1);
		expect(new Set(stops).size).toBe(stops.length);
	});

	it.each(shapes)('never jumps, whichever way the page is scrolled (%s)', (shape) => {
		const limits: Partial<Record<keyof Pose, number>> = { out: 6, yaw: 2, pitch: 1, tall: 8, x: 0.03, y: 0.03, roll: 0.03, paper: 0.03 };
		for (let i = 1; i < steps.length; i++) {
			const before = direct(steps[i - 1]!, shape).pose;
			const after = direct(steps[i]!, shape).pose;
			for (const [key, limit] of Object.entries(limits)) {
				const name = key as keyof Pose;
				expect(Math.abs(after[name] - before[name]), `${name} at ${steps[i]}`).toBeLessThan(limit);
			}
		}
	});

	it('picks a framing for every kind of screen', () => {
		expect(shapeOf(1440, 900)).toBe('wide');
		expect(shapeOf(390, 844)).toBe('narrow');
		expect(shapeOf(360, 640)).toBe('small');
		expect(shapeOf(844, 390)).toBe('short');
		expect(shapeOf(863, 304)).toBe('strip');
	});

	it('only ever cuts and feeds forwards on the way down the page, without a jump', () => {
		let before = direct(0, 'wide');
		for (const u of steps.slice(1)) {
			const after = direct(u, 'wide');
			for (const [key, most] of [['cut', 3.2], ['fed', 7]] as const) {
				expect(after[key] - before[key], `${key} at ${u}`).toBeGreaterThanOrEqual(-1e-9);
				expect(after[key] - before[key], `${key} at ${u}`).toBeLessThan(most);
			}
			for (const key of ['open', 'rest', 'sheet', 'away', 'hand'] as const) expect(Math.abs(after[key] - before[key]), `${key} at ${u}`).toBeLessThan(0.25);
			before = after;
		}
	});

	it('moves the bar only while the jaws are open and the tool is out of the way', () => {
		for (let i = 1; i < steps.length; i++) {
			const [before, after] = [direct(steps[i - 1]!, 'wide'), direct(steps[i]!, 'wide')];
			if (after.fed - before.fed < 0.01) continue;
			expect(after.open, `jaws at ${steps[i]}`).toBeGreaterThan(0.3);
			expect(after.rest, `tool at ${steps[i]}`).toBeGreaterThan(0.3);
		}
	});

	it('shows the finished shaft without the tailstock, which would stand behind the rail', () => {
		expect(direct(overview, 'wide').away).toBe(0);
		expect(direct(overview + lands(overview), 'wide').away).toBe(1);
	});

	it('cuts each job inside its own stop and leaves none unfinished', () => {
		career.forEach(({ from, to }, i) => {
			expect(direct(firstJob + i + CUT.from - 0.02, 'wide').cut).toBeCloseTo(from, 5);
			expect(direct(firstJob + i + CUT.to + 0.01, 'wide').cut).toBeCloseTo(to, 5);
		});
	});

	it('shows each project finished, on its stub, with the tool out of the way', () => {
		parts.forEach((_, i) => {
			for (const t of [MADE.to + 0.1, 0.7]) {
				const act = direct(firstPart + i + t, 'wide');
				expect(act).toMatchObject({ cut: pieceAt(i + 1).to, fed: fedFor(i + 1), open: 0 });
			}
		});
	});

	it('takes a swipe that lets go between two pieces on to the next finished one', () => {
		const [shaft, first, second] = [overview, firstPart, firstPart + 1].map((stop) => stop + lands(stop)) as [number, number, number];
		expect(goesOnTo(firstPart + 0.1, shaft)).toBe(first);
		expect(goesOnTo(second - 0.4, first)).toBe(second);
		expect(goesOnTo(second - 0.4, second)).toBe(first);
		for (const [place, from] of [[first + 0.1, first], [firstJob + 0.3, firstJob], [drawing + 0.9, second], [second - 0.4, second - 0.4]] as const) expect(goesOnTo(place, from)).toBeUndefined();
	});

	it('lands every link on finished work', () => {
		const at = (stop: number): Act => direct(stop + lands(stop), 'wide');
		career.forEach(({ to }, i) => expect(at(firstJob + i).cut).toBeCloseTo(to, 5));
		for (const stop of [overview, ...parts.map((_, i) => firstPart + i)]) expect(at(stop)).toMatchObject({ cut: pieceAt(stop - overview).to, fed: fedFor(stop - overview) });
		expect(at(drawing)).toMatchObject({ hand: 1, rest: 0, sheet: 1, cut: pieceAt(parts.length + 1).from });
	});

	it.each(shapes)('lays the visitor’s bar down before the paper comes up, and has the tool ready before the last words (%s)', (shape) => {
		for (let i = 0; i <= 400; i++) {
			const { sheet, hand, pose } = direct(drawing + i / 800, shape);
			expect(pose.paper).toBe(sheet);
			if (sheet > 0.1) expect(pose.roll).toBeLessThan(0.07);
			// From here on the paper uncovers the title.
			if (sheet < 0.18) continue;
			expect(pose.roll).toBeLessThan(0.04);
			expect(hand).toBeGreaterThan(0.99);
		}
	});

	it('gives the visitor one new bar after the other', () => {
		const seen = Array.from({ length: 201 }, (_, i) => direct(drawing + 0.5, 'wide', i / 100));
		for (let i = 1; i < seen.length; i++) {
			expect(seen[i]!.fed - seen[i - 1]!.fed).toBeGreaterThanOrEqual(0);
			expect(seen[i]!.fed - seen[i - 1]!.fed).toBeLessThan(8);
		}
		expect([0, 100, 200].map((i) => pieceOf(seen[i]!.cut))).toEqual([0, 1, 2].map((more) => parts.length + 1 + more));
		expect(seen[50]!.hand).toBe(0);
	});

	it('pushes the visitor’s finished piece out of the picture with the next bar, at one speed', () => {
		const seen = Array.from({ length: 401 }, (_, i) => direct(drawing + 0.5, 'wide', 1 + i / 400)).map((act) => ({
			open: act.open,
			face: act.fed - pieceAt(own + 2).from,
			foot: act.fed - pieceAt(own + 1).to + lead(own + 1, act)
		}));
		const steps = seen.slice(1).map((after, i) => ({ ...after, bar: after.face - seen[i]!.face, piece: after.foot - seen[i]!.foot }));
		const full = Math.max(...steps.map(({ bar }) => bar));
		for (const { face, foot, open, bar, piece } of steps) {
			expect(foot).toBeGreaterThan(face - 1e-6);
			// Up to where the jaws stop the bar, the two touch as soon as the cut is closed.
			if (piece > 0.1 && face < 200) expect(foot - face).toBeLessThan(0.1);
			if (bar > 0.01) expect(open).toBeGreaterThan(0.3);
			// Further out, only the very widest screens can still see it.
			if (face > 80 && foot < 370) expect(piece).toBeCloseTo(full, 3);
		}
		expect(seen.at(-1)!.foot).toBeGreaterThan(570);
		expect(direct(drawing + 0.5, 'wide', 2)).toMatchObject({ open: 0, hand: 1, fed: fedFor(own + 2) });
	});

	it('keeps the visitor’s last bar in the chuck on the way back up the page', () => {
		const [above, below] = [0.0799, 0.0801].map((t) => {
			const act = direct(drawing + t, 'wide', 2);
			const piece = pieceOf(act.cut);
			return { bar: piece + act.skip, end: act.fed - pieceAt(piece).from };
		});
		expect([above!.bar, below!.bar]).toEqual([own + 2, own + 2]);
		expect(above!.end).toBeCloseTo(below!.end, 2);
	});
});

describe('the career part', () => {
	const made = careerProgram();
	const radius = (s: number) => made.radii[Math.round(s / STEP)]!;

	it('uses the numbers from the CV as its sizes', () => {
		expect(radius(30)).toBeCloseTo(30 * 0.8, 3);
		expect(radius(266) * 2).toBeCloseTo(50, 3);
		expect(radius(288) * 2).toBeCloseTo(10, 3);
	});

	it('has exactly fifty grooves', () => {
		let count = 0;
		for (let i = Math.floor(GROOVES.from / STEP); i * STEP < 262; i++) {
			const [a, b, c] = [made.radii[i - 1]!, made.radii[i]!, made.radii[i + 1]!];
			if (b < a && b <= c && b < 21.5) count++;
		}
		expect(count).toBe(50);
	});

	it('never leaves the tool inside the finished metal', () => {
		const out = new Float32Array(SAMPLES * 4);
		for (let s = 0.1; s < made.length; s += 0.63) {
			const tool = cut(made, { s, quick: 0, off: 0 }, out);
			const i = Math.min(SAMPLES - 1, Math.max(0, Math.round(tool.s / STEP)));
			// The others go below the turned metal, each as deep as what it leaves there.
			const below = { tool: 0, thread: THREAD.depth, knurl: 0.62, mill: SLOTS.depth }[tool.by];
			expect(tool.r, `at ${s.toFixed(1)}`).toBeGreaterThanOrEqual(made.radii[i]! - below - 0.01);
			expect(out.every(Number.isFinite)).toBe(true);
		}
	});

	it('only ever removes metal', () => {
		const before = new Float32Array(SAMPLES * 4);
		const after = new Float32Array(SAMPLES * 4);
		for (let s = 2; s < made.length; s += 9) {
			cut(made, { s: s - 2, quick: 0, off: 0 }, before);
			cut(made, { s, quick: 0, off: 0 }, after);
			for (let i = 0; i < SAMPLES; i += 3) expect(after[i * 4]!).toBeLessThanOrEqual(before[i * 4]! + 0.01);
		}
	});
});

describe('cutting in a hurry', () => {
	const made = careerProgram();
	const out = new Float32Array(SAMPLES * 4);

	it('finishes everything behind the tool in one pass, and leaves the rest of the bar alone', () => {
		cut(made, { s: 180, quick: 1, off: 0 }, out);
		for (let i = 0; i * STEP < 178; i += 7) expect(out[i * 4]).toBeCloseTo(made.radii[i]!, 4);
		for (let i = Math.ceil(182 / STEP); i < SAMPLES; i += 7) expect(out[i * 4]).toBe(30);
	});

	it('goes over into the slow way without a jump', () => {
		const [slow, fast] = [0, 0.02].map((quick) => ({ ...cut(made, { s: 120, quick, off: 0 }, out), radius: out[Math.round(140 / STEP) * 4]! }));
		expect(Math.abs(slow!.r - fast!.r)).toBeLessThan(1);
		expect(Math.abs(slow!.radius - fast!.radius)).toBeLessThan(1);
	});
});

describe('parting off', () => {
	const made = parts[0]!.program();
	const out = new Float32Array(SAMPLES * 4);
	const neck = Math.ceil((made.length + KERF / 2) / STEP) * 4;

	it('leaves no raw rim at the foot, and cuts through behind it', () => {
		cut(made, { s: made.length, quick: 0, off: 0 }, out);
		expect(out[neck]).toBeCloseTo(made.radii[Math.floor(made.length / STEP) - 1]!, 0);
		const half = cut(made, { s: made.length, quick: 0, off: 0.5 }, out);
		expect(out[neck]).toBeCloseTo(half.r, 5);
		cut(made, { s: made.length, quick: 0, off: 1 }, out);
		expect(out[neck]).toBe(0);
		expect(out[Math.ceil((made.length + KERF + 1) / STEP) * 4]).toBe(30);
	});
});

describe('project parts', () => {
	it.each(parts.map((part) => [part.id, part] as const))('%s fits the bar and the chuck', (_, part) => {
		const { radii } = part.program();
		const used = radii.slice(0, Math.floor(part.length / STEP));
		expect(Math.max(...used)).toBeLessThanOrEqual(30);
		expect(Math.min(...used)).toBeGreaterThanOrEqual(0);
		expect(part.length).toBeLessThanOrEqual(98);
		expect(part.milled).toBeLessThan(part.length);
	});
});
