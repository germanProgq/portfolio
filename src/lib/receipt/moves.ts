/** How the slip moves. Every move is one animation, so it can be waited for, held and cut short. */

const LINES = 15;
/** Share of the slip that stays in the slot until it is torn off: its lower edge and the shadow under it. */
const HELD = 2.4;
/** Milliseconds: the slip comes out, stands there to be read, and falls once it is torn off. */
const TIME = { feed: 1200, stand: 8000, fall: 900 };

/** Line by line, as till printers do: a jerk, a breath, a jerk. */
export const feed = (slip: HTMLElement) =>
	slip.animate(
		Array.from({ length: LINES }, (_, i) => [
			{ offset: i / LINES, translate: `0 ${100 - ((100 - HELD) * i) / LINES}%` },
			{ offset: (i + 0.45) / LINES, translate: `0 ${100 - ((100 - HELD) * (i + 1)) / LINES}%` }
		])
			.flat()
			.concat({ offset: 1, translate: `0 ${HELD}%` }),
		{ duration: TIME.feed }
	);

/** Stands in the slot. The last jerk still makes it tremble, unless the visitor asked for less motion. */
export const stand = (slip: HTMLElement, calm: boolean) =>
	slip.animate(calm ? null : { rotate: ['0deg', '0.5deg', '-0.3deg', '0.15deg', '0deg', '0deg'], offset: [0, 0.02, 0.045, 0.07, 0.1, 1], easing: 'ease-in-out' }, { duration: TIME.stand });

/**
 * Pulled off over the teeth of the slot, towards the middle of the window, and dropped. From here on the slip belongs to
 * the window and not to the page, so nothing that the page does next can hide it or fade it.
 */
export async function drop(slip: HTMLElement, slot: DOMRect, calm: boolean) {
	const { translate, rotate } = getComputedStyle(slip);
	const inside = Math.max(0, slip.getBoundingClientRect().bottom - slot.bottom);
	const place = { left: slot.left + slip.offsetLeft, top: slot.bottom - slip.offsetHeight };
	for (const move of slip.getAnimations()) move.finish();
	Object.assign(slip.style, { position: 'fixed', zIndex: 9, left: `${place.left}px`, top: `${place.top}px`, translate, rotate, transformOrigin: '0 100%', pointerEvents: 'none' });
	// What the printer has not printed yet is not there.
	if (inside > slip.offsetHeight * 0.05) slip.style.clipPath = `inset(0 0 ${inside}px)`;
	document.body.append(slip);
	const side = slot.left * 2 > innerWidth ? -1 : 1;
	const moves: Keyframe[] = [
		{ translate: '0 0', rotate: '0deg', easing: 'ease-out' },
		{ offset: 0.16, translate: `${side}% -4%`, rotate: `${side * 3}deg`, easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
		{ translate: `${side * 30}% 130vh`, rotate: `${side * 24}deg` }
	];
	if (!calm) await slip.animate(moves, { duration: TIME.fall, composite: 'add' }).finished;
	slip.remove();
}
