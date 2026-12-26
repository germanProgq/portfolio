import { describe, expect, it, vi } from 'vitest';
import { GLIDE } from './ahead.ts';
import { cutting } from './cues.ts';
import { fader, gate } from './fader.ts';

/**
 * An audio parameter that can be asked for its value at any time. It knows only what `fader.ts` uses, and is as forgetful as
 * Firefox: once nothing is left on its timeline, it is back at 1.
 */
function dial() {
	let events: { at: number; to: number; slow: number }[] = [];
	const param = {
		setValueAtTime: (to: number, at: number) => events.push({ at, to, slow: 0 }),
		setTargetAtTime: (to: number, at: number, slow: number) => events.push({ at, to, slow }),
		cancelScheduledValues: (from: number) => (events = events.filter(({ at }) => at < from))
	} as unknown as AudioParam;
	const value = (when: number) =>
		events
			.toSorted((a, b) => a.at - b.at)
			.reduce((level, { at, to, slow }, i, all) => {
				const until = Math.min(when, all[i + 1]?.at ?? when);
				return until <= at ? level : to + (level - to) * Math.exp(-(until - at) / slow);
			}, 1);
	return { param, value };
}

/** Plays frames through a gate, 60 a second. Returns the level every millisecond, as it is before the next frame can change it. */
const play = (seconds: number, loud: (t: number) => number, { draws = () => true, led = false }: { draws?: (t: number) => boolean; led?: boolean } = {}) => {
	const { param, value } = dial();
	vi.stubGlobal('GainNode', class { gain = param; connect() {} });
	const strike = gate(fader({ currentTime: -0.01 } as BaseAudioContext, {} as AudioNode).gain);
	const levels: number[] = [];
	let frame = 0;
	for (let ms = 0; ms < seconds * 1000; ms++) {
		const t = ms / 1000;
		if (t >= frame / 60) {
			if (draws(t)) strike(t, loud(t), 1, led);
			frame += 1;
		}
		levels.push(value(t));
	}
	return levels;
};

describe('gate', () => {
	const cut = (from: number, to: number) => (t: number) => (t >= from && t < to ? 0.9 : 0);

	it('is open five milliseconds after the edge meets the metal, and shut soon after it has left', () => {
		const levels = play(1.5, cut(0.5, 1));
		expect(Math.max(...levels.slice(0, 500))).toBe(0);
		expect(levels[506]).toBeGreaterThan(0.85);
		expect(levels[985]).toBeCloseTo(0.9, 2);
		// The last frame with metal is the one before the thousandth millisecond.
		expect(levels[1048]).toBeLessThan(0.09);
		expect(levels[1100]).toBeLessThan(1e-3);
	});

	it('is just as sharp when the first frame shows only a sliver of the bite', () => {
		const levels = play(1, (t) => (t < 0.5 ? 0 : t < 0.515 ? 0.3 : 0.9));
		expect(levels[523]).toBeGreaterThan(0.85);
	});

	it('is shut just as soon when the last frame has only a little bite left', () => {
		const levels = play(1.5, (t) => (t < 0.5 || t >= 1 ? 0 : t > 0.98 ? 0.2 : 0.9));
		expect(levels[1048]).toBeLessThan(0.09);
	});

	it('shuts at once behind the visitor, however quietly they were cutting', () => {
		for (const loud of [0.9, 0.2]) expect(play(1.5, (t) => (t >= 0.5 && t < 1 ? loud : 0), { led: true })[1020], `${loud}`).toBeLessThan(loud * 0.08);
	});

	it('does not stutter when a page loses the metal for a frame', () => {
		const levels = play(1.5, (t) => (Math.round(t * 60) % 3 ? 0.8 : 0));
		expect(Math.min(...levels.slice(200))).toBeGreaterThan(0.7);
	});

	it.each([0.13, 0.34])('swells and sinks without an edge when the page moves in small steps, one every %s s', (step) => {
		const feed = (t: number) => 0.6 * Math.exp((-(t % step)) * GLIDE);
		const levels = play(3, (t) => cutting({ feed: feed(t), deep: 0, size: 40, parted: 0, milling: false, quick: 0 }).loud).slice(step * 3000);
		expect(20 * Math.log10(Math.max(...levels) / Math.min(...levels))).toBeLessThan(step < 0.2 ? 4 : 14);
		expect(Math.max(...levels.slice(1).map((level, i) => Math.abs(level - levels[i]!)))).toBeLessThan(0.03);
	});

	it('waits for a busy page as long as the picture stands still, and no longer', () => {
		const stuck = (t: number) => t < 0.5 || t > 0.7;
		expect(Math.min(...play(1, cut(0.1, 9), { draws: stuck }).slice(110))).toBeGreaterThan(0.85);
		expect(play(1.2, cut(0.1, 9), { draws: (t) => t < 0.5 }).at(-1)).toBeLessThan(1e-3);
	});
});
