/** A hand on the wheel or the trackpad gets at most this many screens ahead of the page. The rest of a fling is forgotten. */
const AHEAD = 0.8;
/** Most screens the page moves in a second. A stop takes 0.6 seconds then, so its cut is seen however wild the hand is. */
const TOP = 1.9;
/** How softly the page follows: two thirds of the way in 1 / SOFT seconds. */
const SOFT = 20;
/** Closer than this many pixels is there. */
const NEAR = 0.4;

export interface Hand {
	/** Where the page is, and where the hand wants it. */
	at: number;
	to: number;
}

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export const push = ({ at, to }: Hand, by: number, tall: number, end: number): Hand => ({ at, to: between(between(to + by, at - AHEAD * tall, at + AHEAD * tall), 0, end) });

export function follow({ at, to }: Hand, delta: number, tall: number): Hand {
	const most = TOP * tall * delta;
	const next = at + between((to - at) * (1 - Math.exp(-delta * SOFT)), -most, most);
	return { at: Math.abs(to - next) < NEAR ? to : next, to };
}

/** Takes wheel and trackpad over while the workshop is open. Zooming, scrolling sideways and everything else stay with the browser. */
export function wheel(free: () => boolean) {
	let hand: Hand = { at: scrollY, to: scrollY };
	let shown = scrollY;
	const turn = (event: WheelEvent) => {
		// The pixels first: a browser that counts in lines gives them as pixels only to somebody who asks in this order.
		const { deltaX, deltaY, deltaMode, ctrlKey, shiftKey, altKey, metaKey, cancelable } = event;
		if (deltaMode || ctrlKey || shiftKey || altKey || metaKey || !cancelable || event.defaultPrevented || Math.abs(deltaX) > Math.abs(deltaY) || (globalThis.visualViewport?.scale ?? 1) > 1.01 || !free()) return;
		event.preventDefault();
		hand = push(hand, deltaY, innerHeight, document.documentElement.scrollHeight - innerHeight);
	};
	addEventListener('wheel', turn, { passive: false });
	return {
		step(delta: number) {
			// Somebody else moved the page: a link, a key, the scrollbar, a finger.
			if (Math.abs(scrollY - shown) > 1.5) hand = { at: (shown = scrollY), to: scrollY };
			const { at } = hand;
			hand = follow(hand, delta, innerHeight);
			if (hand.at === at) return;
			scrollTo({ top: hand.at, behavior: 'instant' });
			shown = scrollY;
		},
		stop: () => removeEventListener('wheel', turn)
	};
}
