import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { follow, push, wheel } from './wheel.ts';

let turn: (event: Partial<WheelEvent>) => void;
let free: boolean;
const notch = (more: Partial<WheelEvent> = {}) => {
	const event = { deltaX: 0, deltaY: 100, deltaMode: 0, ctrlKey: false, shiftKey: false, cancelable: true, defaultPrevented: false, preventDefault: vi.fn(), ...more };
	turn(event);
	return event.preventDefault;
};

beforeEach(() => {
	free = true;
	vi.stubGlobal('scrollY', 300);
	vi.stubGlobal('innerHeight', 1000);
	vi.stubGlobal('scrollTo', ({ top }: { top: number }) => vi.stubGlobal('scrollY', Math.round(top)));
	vi.stubGlobal('document', { documentElement: { scrollHeight: 10_000 } });
	vi.stubGlobal('addEventListener', (_: string, hear: typeof turn) => (turn = hear));
	vi.stubGlobal('removeEventListener', () => {});
});
afterEach(() => vi.unstubAllGlobals());

const wait = (own: ReturnType<typeof wheel>, seconds: number) => {
	for (let i = 0; i < seconds * 60; i++) own.step(1 / 60);
};

it('forgets the rest of a fling and ends with the page', () => {
	expect(push({ at: 0, to: 0 }, 6000, 1000, 9000).to).toBe(800);
	expect(push({ at: 8900, to: 8900 }, 6000, 1000, 9000).to).toBe(9000);
	expect(push({ at: 100, to: 100 }, -6000, 1000, 9000).to).toBe(0);
});

it('never hurries the page past a stop, and arrives', () => {
	expect(follow({ at: 0, to: 800 }, 1 / 60, 1000).at).toBeCloseTo(1900 / 60, 5);
	expect(follow({ at: 799.7, to: 800 }, 1 / 60, 1000).at).toBe(800);
});

it('brings the page where the wheel wants it, softly', () => {
	const own = wheel(() => free);
	expect(notch()).toHaveBeenCalled();
	own.step(1 / 60);
	expect(scrollY).toBeGreaterThan(300);
	expect(scrollY).toBeLessThan(350);
	wait(own, 1);
	expect(scrollY).toBe(400);
});

it('leaves zooming, scrolling sideways and a page that stands still to the browser', () => {
	wheel(() => free);
	for (const more of [{ ctrlKey: true }, { shiftKey: true }, { altKey: true }, { metaKey: true }, { deltaX: 200 }, { cancelable: false }, { deltaMode: 1 }]) expect(notch(more)).not.toHaveBeenCalled();
	vi.stubGlobal('visualViewport', { scale: 2 });
	expect(notch()).not.toHaveBeenCalled();
	vi.stubGlobal('visualViewport', { scale: 1 });
	free = false;
	expect(notch()).not.toHaveBeenCalled();
});

it('gives way when a key, a link or a finger moves the page', () => {
	const own = wheel(() => free);
	notch();
	own.step(1 / 60);
	vi.stubGlobal('scrollY', 5000);
	wait(own, 1);
	expect(scrollY).toBe(5000);
});
