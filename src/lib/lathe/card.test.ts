import { afterEach, expect, it, vi } from 'vitest';
import { cardOf } from './card.ts';

const rounds = vi.hoisted((): number[] => []);
let time = 0;
vi.mock('./idle.ts', () => ({ idle: async () => (time += rounds.shift() ?? 60) }));

const card = (lost = false) => new Proxy({}, { get: (_, name) => (name === 'isContextLost' ? () => lost : () => ({ loseContext() {} })) });
const look = (gl: unknown, ...costs: number[]) => {
	rounds.splice(0, Infinity, ...costs);
	vi.stubGlobal('document', { createElement: () => ({ getContext: () => gl }) });
	return cardOf();
};

afterEach(() => vi.unstubAllGlobals());

it('goes by the quickest picture, whatever else the computer is doing', async () => {
	expect(await look(card(), 60, 30, 25, 4, 40)).toBe('high');
	expect(await look(card(), 60, 30, 25, 20, 40, 60, 30, 25, 20, 40)).toBe('light');
	expect(await look(card(), 90, 70, 60, 90, 50, 60)).toBe('low');
});

it('stops looking as soon as one picture was quick enough', async () => {
	expect(await look(card(), 60, 4, 3)).toBe('high');
	expect(rounds).toEqual([3]);
});

it('looks a second time before it calls a card slower than it may be', async () => {
	expect(await look(card(), 60, 30, 50, 60, 30, 4, 50)).toBe('high');
	expect(await look(card(), 60, 90, 60, 20, 70)).toBe('light');
});

it('does not count the first picture, which has to get ready', async () => {
	expect(await look(card(), 3, 50, 50, 3, 50, 50)).toBe('low');
});

it('takes the middle way when it cannot tell', async () => {
	expect(await look(null)).toBe('light');
	expect(await look(card(true), 60, 3, 3)).toBe('light');
	expect(await look({ createProgram: () => { throw new Error('The driver is gone.'); } })).toBe('light');
});
