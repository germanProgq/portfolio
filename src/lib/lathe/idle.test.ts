import { expect, it } from 'vitest';
import { idle } from './idle.ts';

const card = () => {
	const state = { done: false, lost: false, asked: 0, freed: 0 };
	const gl = {
		SIGNALED: 1,
		fenceSync: () => ({}),
		flush() {},
		isContextLost: () => state.lost,
		getSyncParameter: () => (state.asked++, state.done ? 1 : 0),
		deleteSync: () => void state.freed++
	};
	return { state, gl: gl as unknown as WebGL2RenderingContext };
};
const soon = (ms: number) => new Promise((done) => setTimeout(done, ms));

it('answers when the card has nothing left to do, and leaves the page free until then', async () => {
	const { state, gl } = card();
	let at = 0;
	const answer = idle(gl).then((time) => (at = time));
	await soon(20);
	expect([at, state.asked > 1]).toEqual([0, true]);
	const before = performance.now();
	state.done = true;
	await answer;
	expect(at).toBeGreaterThanOrEqual(before);
	expect(state.freed).toBe(1);
});

it('answers at once when the card is gone', async () => {
	const { state, gl } = card();
	state.lost = true;
	expect(await idle(gl)).toBeGreaterThan(0);
	expect(state.asked).toBe(0);
});

it('does not wait for ever for a card that never answers', async () => {
	const { state, gl } = card();
	const before = performance.now();
	expect((await idle(gl)) - before).toBeGreaterThan(900);
	expect(state.freed).toBe(1);
});
