import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bench } from './hand.ts';
import { perform } from './loop.ts';
import type { Sound } from './sound.ts';

const sizes = vi.hoisted((): number[][] => []);
const clock = vi.hoisted((): number[] => []);
const card = vi.hoisted(() => ({ idle: async () => performance.now() }));
const cuts = vi.hoisted((): number[] => []);
const shone = vi.hoisted((): unknown[] => []);
const built = vi.hoisted((): string[] => []);
const suits = vi.hoisted(() => ({ card: 'light' }));
vi.mock('./card.ts', async (original) => ({ ...(await original<typeof import('./card.ts')>()), cardOf: async () => suits.card }));
vi.mock('./stage.ts', () => ({
	high: 'high',
	light: 'light',
	low: 'low',
	createStage: async (_: unknown, grade: string) => (built.push(grade), { size: (...size: number[]) => void sizes.push(size), frame: ({ cut }: { cut: number }, now: number, ...[, , lit]: unknown[]) => (clock.push(now), cuts.push(cut), shone.push(lit), {}), idle: () => card.idle(), ready: async () => {}, fill: async () => {}, dispose() {} })
}));

let frames: FrameRequestCallback[];
let notice: Record<'watcher' | 'window', () => void>;
let press: (event: Partial<KeyboardEvent>) => void;
let heard: string[];
let tops: number[];
let shape: { clientWidth: number; clientHeight: number; offsetTop: number };
let end = () => {};

const start = async (sound?: Partial<Sound>, more: Partial<Parameters<typeof perform>[0]> = {}) => {
	const sections = tops.map((_, i) => ({ getBoundingClientRect: () => ({ top: tops[i]! - scrollY, bottom: tops[i]! + 1000 - scrollY }), querySelector: () => ({ offsetTop: 300 }) }));
	const canvas = Object.defineProperties({ getBoundingClientRect: () => ({ bottom: 500 }) }, Object.fromEntries((['clientWidth', 'clientHeight', 'offsetTop'] as const).map((key) => [key, { get: () => shape[key] }])));
	end = await perform({ canvas, sections, hand: bench(), sound: () => sound, still: () => false, lit: () => undefined, onplace() {}, onframe() {}, ...more } as unknown as Parameters<typeof perform>[0]);
};
const draw = (time: number) => {
	for (const step of frames.splice(0)) step(time);
};

beforeEach(() => {
	frames = [];
	heard = [];
	notice = { watcher() {}, window() {} };
	sizes.length = clock.length = built.length = 0;
	suits.card = 'light';
	card.idle = async () => performance.now();
	tops = [0, 1000, 2000];
	shape = { clientWidth: 1200, clientHeight: 800, offsetTop: 0 };
	for (const [name, value] of Object.entries({ innerWidth: 1200, innerHeight: 800, devicePixelRatio: 1, scrollY: 0, document: { body: {}, hasFocus: () => true } })) vi.stubGlobal(name, value);
	vi.stubGlobal('scrollTo', ({ top }: { top: number }) => vi.stubGlobal('scrollY', top));
	vi.stubGlobal('matchMedia', () => ({ matches: true }));
	vi.stubGlobal('requestAnimationFrame', (step: FrameRequestCallback) => frames.push(step));
	vi.stubGlobal('cancelAnimationFrame', () => {});
	vi.stubGlobal('addEventListener', (name: string, hear: () => void) => {
		heard.push(name);
		if (name === 'resize') notice.window = hear;
		if (name === 'keydown') press = hear;
	});
	vi.stubGlobal('removeEventListener', () => {});
	vi.stubGlobal(
		'ResizeObserver',
		class {
			constructor(see: () => void) {
				notice.watcher = see;
			}
			observe() {}
			disconnect() {}
		}
	);
});

afterEach(() => {
	vi.useRealTimers();
	end();
	vi.unstubAllGlobals();
});

it('draws further than the screen where the page reaches under the bars of a browser', async () => {
	shape = { clientWidth: 852, clientHeight: 647, offsetTop: -182 };
	await start();
	expect(sizes[0]!.slice(0, 3)).toEqual([852, 283, 647 / 283]);
});

it('goes on where it was when the visitor comes back from another window', async () => {
	await start();
	for (const time of [100, 116, 132, 90_000, 90_016]) draw(time);
	const [before, back, next] = clock.slice(-3);
	expect(back! - before!).toBeCloseTo(0.05, 5);
	expect(next! - back!).toBeCloseTo(0.016, 5);
});

it.each([['low', false, 'low'], ['light', false, 'light'], ['high', false, 'high'], ['high', true, 'light']])('builds the workshop that suits the card at once, and only that one: %s, on a phone %s', async (card, phone, grade) => {
	vi.stubGlobal('matchMedia', () => ({ matches: phone }));
	suits.card = card;
	await start();
	expect(built).toEqual([grade]);
});

it('gives a busy computer another chance, and gives up on a card that stays too slow', async () => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] });
	const from = Date.now();
	let time = 0;
	card.idle = async () => (time += Date.now() - from < 5000 ? 200 : 5);
	const busy = start().catch((error: Error) => error.message);
	await vi.advanceTimersByTimeAsync(20_000);
	await busy;
	expect(frames.length).toBe(1);
	card.idle = async () => (time += 200);
	const slow = start().catch((error: Error) => error.message);
	await vi.advanceTimersByTimeAsync(20_000);
	expect(await slow).toMatch('too slow');
});

it('leaves the wheel to the browser until the picture runs, and for good where it never does', async () => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] });
	let time = 0;
	card.idle = async () => (time += 200);
	const slow = start().catch(() => {});
	await vi.advanceTimersByTimeAsync(20_000);
	await slow;
	expect(heard).not.toContain('wheel');
	vi.useRealTimers();
	card.idle = async () => performance.now();
	await start();
	expect(heard).toContain('wheel');
});

it('draws once when two pictures have the same time', async () => {
	await start();
	const before = clock.length;
	for (const time of [100, 100, 116]) draw(time);
	expect(clock.length).toBe(before + 2);
});

it('draws one more picture for every new choice where nothing moves', async () => {
	let lit: string[] | undefined;
	await start(undefined, { still: () => true, lit: () => lit });
	for (const time of [100, 116]) draw(time);
	shone.length = 0;
	const choose = (next: typeof lit, time: number) => {
		lit = next;
		for (const i of [0, 1, 2]) draw(time + i * 16);
	};
	choose(undefined, 200);
	choose(['ctr'], 300);
	choose(['levare', 'ctr'], 400);
	choose(undefined, 500);
	expect(shone).toEqual([['ctr'], ['levare', 'ctr'], undefined]);
});

it('times one picture alone when they come late, and draws softer ones if the card needs too long', async () => {
	await start();
	const answers: ((time: number) => void)[] = [];
	card.idle = () => new Promise((answer) => answers.push(answer));
	const answer = async (cost: number) => {
		answers.shift()!(performance.now() + cost);
		await new Promise((done) => setTimeout(done));
	};
	let time = 0;
	const late = () => draw((time += 50));
	const fine = sizes[0]![3]!;
	for (let round = 0; round < 3; round++) {
		for (let i = 0; i < 100 && !answers.length; i++) late();
		const drawn = clock.length;
		late();
		expect(clock.length).toBe(drawn);
		await answer(0);
		late();
		expect([clock.length, answers.length]).toEqual([drawn + 1, 1]);
		await answer(40);
	}
	late();
	expect(sizes.at(-1)![3]).toBeLessThan(fine);
});

it.each([
	['wireless headphones play a sixth of a second later', 1 / 6, 10],
	['the loudspeaker plays at once', 0.005, 0]
])('shows a cut when it is heard: %s', async (_, lead, late) => {
	vi.stubGlobal('scrollY', 1200);
	await start({ lead: () => lead, hear() {} });
	const play = (from: number, to: number) => {
		for (let i = from; i < to; i++) draw(100 + (i * 1000) / 60);
	};
	play(0, 30);
	const before = cuts.at(-1);
	cuts.length = 0;
	vi.stubGlobal('scrollY', 1300);
	play(30, 60);
	expect(cuts.findIndex((cut) => cut !== before)).toBe(late);
});

it.each(['the next picture', 'the watcher', 'the window'] as const)('keeps the place of the visitor when the page changes its shape and %s comes first', async (first) => {
	vi.stubGlobal('scrollY', 1500);
	await start();
	draw(100);
	tops = [0, 400, 800];
	shape = { clientWidth: 800, clientHeight: 400, offsetTop: 0 };
	vi.stubGlobal('scrollY', 1300);
	({ 'the next picture': () => draw(120), 'the watcher': notice.watcher, 'the window': notice.window })[first]();
	expect(scrollY).toBe(600);
});

it('goes to the next finished piece with the keys that turn a page, one after the other', async () => {
	tops = [0, 1000, 2000, 3000];
	await start();
	const key = (name: string, more: object = {}) => {
		const event = { key: name, preventDefault: vi.fn(), ...more };
		press(event);
		return event.preventDefault.mock.calls.length;
	};
	const play = (from: number, seconds: number) => {
		for (let i = 0; i < seconds * 60; i++) draw(from + (i * 1000) / 60);
	};
	play(100, 0.2);
	expect([key('ArrowDown'), key(' ', { ctrlKey: true }), key('PageUp'), scrollY]).toEqual([0, 0, 0, 0]);
	expect(key(' ')).toBe(1);
	const first = scrollY;
	expect(first).toBeGreaterThan(1000);
	expect(first).toBeLessThan(2000);
	play(400, 0.2);
	expect([key(' '), scrollY]).toEqual([1, first]);
	play(700, 3);
	expect(key('PageDown')).toBe(1);
	expect(scrollY).toBeCloseTo(first + 1000, 0);
});
