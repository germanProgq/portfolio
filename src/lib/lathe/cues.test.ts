import { describe, expect, it } from 'vitest';
import { work } from './ahead.ts';
import type { Heard } from './ahead.ts';
import { another, cues, cutting, humming, sliding, spinning } from './cues.ts';
import { direct, drawing, firstJob, firstPart, lands, overview, type Act } from './director.ts';
import { parts } from './parts.ts';
import { RAW } from './profile.ts';
import { journey } from './ride.ts';
import { ROLL, takes } from './takes.ts';

const turning = { feed: 0.6, deep: 0, size: RAW * 2, parted: 0, milling: false, quick: 0 };

describe('cutting', () => {
	it('is silent in the air, and there as soon as the edge is in the metal', () => {
		expect(cutting({ ...turning, feed: 0 }).loud).toBe(0);
		expect(cutting({ ...turning, feed: 0.1 }).loud).toBeGreaterThan(0.33);
		expect(cutting({ ...turning, feed: 1 }).loud).toBe(1);
	});

	it('hardly wavers when the page moves in small steps', () => {
		const [push, pause] = [cutting({ ...turning, feed: 0.7 }), cutting({ ...turning, feed: 0.2 })];
		expect(20 * Math.log10(push.loud / pause.loud)).toBeLessThan(5);
	});

	it('drops in pitch and gets heavier as the metal gets thinner', () => {
		const [thick, thin] = [cutting(turning), cutting({ ...turning, size: 10 })];
		expect(thin.pace).toBeLessThan(thick.pace * 0.85);
		expect(thin.tone.heavy).toBeGreaterThan(thick.tone.heavy);
		expect(thin.tone.fine).toBeLessThan(thick.tone.fine);
	});

	it('hisses when the visitor skims the bar, and growls when they dig in', () => {
		const at = (deep: number) => cutting({ ...turning, feed: 0.2, deep }).tone;
		expect(at(0.4).fine).toBeGreaterThan(0.95);
		expect(at(3).heavy).toBeGreaterThan(at(0.4).heavy + 0.4);
		expect(at(9).heavy).toBeCloseTo(1, 5);
	});

	it.each([
		['fine and heavy', {}, ['fine', 'heavy']],
		['the parting tool', { parted: 0.4 }, ['part']],
		['the mill', { milling: true }, ['mill']]
	])('is always equally strong, and only %s', (_, more, names) => {
		const heard = Object.entries(cutting({ ...turning, ...more }).tone).filter(([, share]) => share > 0);
		expect(heard.map(([name]) => name)).toEqual(names);
		expect(heard.reduce((sum, [, share]) => sum + share ** 2, 0)).toBeCloseTo(1, 5);
	});

	it('thins out as the neck does, and steps back on a journey', () => {
		const at = (parted: number) => cutting({ ...turning, parted }).loud;
		expect(at(0.95)).toBeLessThan(at(0.1) * 0.7);
		expect(cutting({ ...turning, quick: 1 }).loud).toBeLessThan(cutting(turning).loud * 0.5);
	});

	it('takes no harm from sizes and feeds that cannot be', () => {
		expect(cutting({ ...turning, feed: 9, size: 900 })).toEqual(cutting({ ...turning, feed: 1 }));
		expect(cutting({ ...turning, feed: -1, size: -5 })).toEqual(cutting({ ...turning, feed: 0, size: 0 }));
	});
});

describe('sliding', () => {
	it('is silent while the bar stands still, and the same in both directions', () => {
		expect(sliding(0)).toMatchObject({ slide: 0, rush: 0 });
		expect(sliding(-500)).toEqual(sliding(500));
	});

	it('grinds when the bar is pushed, roars when it races, and rises with its speed', () => {
		expect(sliding(120).slide).toBeGreaterThan(sliding(120).rush + 0.5);
		expect(sliding(1200).rush).toBeGreaterThan(sliding(1200).slide + 0.5);
		const speeds = Array.from({ length: 30 }, (_, i) => sliding(i * 45));
		speeds.slice(1).forEach(({ slide, rush, pace }, i) => {
			const before = speeds[i]!;
			expect(pace).toBeGreaterThan(before.pace);
			expect(Math.max(slide, rush)).toBeGreaterThan(0);
		});
	});
});

describe('the motor', () => {
	const at = { feed: 0, hand: 0, milling: false, quick: 0, side: 1 } as const;

	it('turns as the spindle on screen does', () => {
		expect(spinning(at)).toBe(0);
		expect(spinning({ ...at, feed: 0.5 })).toBe(0.5);
		expect(spinning({ ...at, feed: 0.5, milling: true })).toBe(0);
		expect(spinning({ ...at, feed: 1, quick: 1 })).toBe(1);
		expect(spinning({ ...at, feed: 1, quick: 1, side: -1 })).toBe(0);
		// The visitor's bar turns at full speed however little they take off.
		expect(spinning({ ...at, feed: 0.1, hand: 1 })).toBe(1);
	});

	it('gets higher with the speed and louder with the work, in tune at both ends', () => {
		const D = 293.66;
		expect(humming(0, 0).pace * D).toBeCloseTo(220, 0);
		expect(humming(1, 0).pace * D).toBeCloseTo(392, 0);
		expect(humming(0, 1).loud).toBeGreaterThan(humming(0, 0).loud * 1.7);
	});
});

describe('another', () => {
	it('uses every recording, and never the same one twice in a row', () => {
		const pick = another();
		const picked = Array.from({ length: 400 }, () => pick('bite', 5));
		expect(new Set(picked)).toEqual(new Set([0, 1, 2, 3, 4]));
		expect(picked.some((take, i) => take === picked[i - 1])).toBe(false);
	});
});

/** What the stage would say about this act. */
const stage = (act: Act, feed = 0): Heard => {
	const { bites: _, ...where } = work(act);
	return { ...act, ...where, feed, deep: 0, size: 60, x: 0, y: 0, run: 0 };
};

/** Plays a visit at sixty frames a second. Returns what started, and when. */
const visit = (seconds: number, at: (t: number) => Heard) => {
	const watch = cues();
	return Array.from({ length: seconds * 60 }, (_, i) => i / 60).flatMap((t) => watch(t, at(t)).map((cue) => ({ ...cue, t })));
};
const names = (heard: { name: string }[]) => heard.map(({ name }) => name);

describe('cues', () => {
	it('bites in the very frame the tip meets the metal', () => {
		const heard = visit(4, (t) => stage(direct(firstJob + 0.3, 'wide'), t >= 1 && t < 2 ? 0.5 : 0));
		expect(heard).toMatchObject([{ name: 'bite', t: 1 }]);
	});

	it('bites as gently as the visitor touches the metal', () => {
		const mine = direct(drawing + 0.5, 'wide');
		const [soft, hard] = [0.05, 0.7].map((feed) => visit(1, (t) => stage(mine, t > 0.5 ? feed : 0))[0]!.loud!);
		expect(hard).toBeGreaterThan(0.85);
		expect(soft).toBeLessThan(hard * 0.7);
	});

	it('does not bite again for somebody who scrolls on where they stopped', () => {
		const heard = visit(3, (t) => stage(direct(firstJob + 0.3 + Math.floor(t * 2) * 1e-4, 'wide'), (t * 2) % 1 < 0.5 ? 0.5 : 0));
		expect(names(heard)).toEqual(['bite']);
	});

	it('takes off every finished piece, and lets the next one ring in its turn', () => {
		const heard = visit(90, (t) => stage(direct((t / 90) * (drawing + 0.5), 'wide')));
		const pieces = [0, ...parts.map((_, i) => i + 1)];
		expect(heard.filter(({ name }) => name !== 'paper').map(({ name, take = -1 }) => [name, take])).toEqual(
			pieces.flatMap((piece) => [['ring', piece], ['free', -1], ['open', -1], ['shut', -1]])
		);
		expect(heard.filter(({ name }) => name === 'paper')).toMatchObject([{ take: 0 }]);
		expect(heard[0]!.t).toBeLessThan((overview / (drawing + 0.5)) * 90);
	});

	it('does not ring over and over for someone who hovers around the end of a cut', () => {
		expect(names(visit(2, (t) => stage(direct(firstPart + 0.5 + 0.05 * Math.sin(t * 20), 'wide'))))).toEqual(['ring']);
	});

	it('rings only for the piece at which a journey ends', () => {
		const [from, to] = [direct(firstPart + 0.6, 'wide'), direct(firstPart + 6 + lands(firstPart), 'wide')];
		const trip = journey(from, to, 0.5);
		const heard = visit(4, (t) => {
			const act = t < 0.5 ? from : trip.at(t, to);
			return stage(act, act.quick);
		});
		expect(heard.map(({ name, take = -1 }) => [name, take])).toEqual([['open', -1], ['chips', -1], ['shut', -1], ['ring', 7]]);
	});

	/** The page scrolls evenly from the finished shaft to the last finished piece, in this many seconds. */
	const flick = (seconds: number) => {
		const [from, to] = [overview + lands(overview), drawing - 1 + lands(firstPart)];
		return visit(seconds + 1, (t) => stage(direct(from + Math.min(1, t / seconds) * (to - from), 'wide')));
	};

	it('hears the piece come off, and only then the jaws', () => {
		for (const seconds of [6, 30, 120]) {
			const heard = flick(seconds);
			const free = heard.filter(({ name }) => name === 'free');
			expect(free.length).toBeGreaterThan(seconds < 10 ? 3 : 8);
			for (const { t } of free) for (const open of heard.filter(({ name }) => name === 'open')) expect(open.t > t && open.t - t < 0.08, `${seconds} s: ${t}, ${open.t}`).toBe(false);
		}
	});

	it('gives no note to pieces that rush past, except to the one it stops at, and the jaws do not rattle', () => {
		const heard = flick(2);
		expect(heard.filter(({ name }) => name === 'ring')).toMatchObject([{ take: parts.length }]);
		const jaws = heard.filter(({ name }) => name === 'open' || name === 'shut');
		jaws.slice(1).forEach(({ t }, i) => expect(t - jaws[i]!.t).toBeGreaterThan(0.19));
	});

	it.each([overview + 0.5, firstPart + 0.7, drawing + 0.5])('makes no fuss about what is already there when it is turned on (%s)', (u) => {
		expect(visit(1, () => stage(direct(u, 'wide')))).toEqual([]);
	});
});

describe('takes', () => {
	it('has a bell for the shaft and one for every part', () => expect(takes.ring).toHaveLength(1 + parts.length));

	it('lie one behind the other without touching', () => {
		const looped = new Set<string>(['idle', 'fine', 'heavy', 'part', 'mill', 'slide', 'rush', 'room']);
		const slots = Object.entries(takes).flatMap(([name, set]) => {
			const roll = looped.has(name) ? ROLL : 0;
			return set.map(([start, length]) => [start - roll, start + length + roll] as const);
		});
		slots.slice(1).forEach(([start], i) => expect(start).toBeGreaterThan(slots[i]![1]));
	});
});
