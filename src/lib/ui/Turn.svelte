<script lang="ts">
	import { REACH, type Bench } from '#lib/lathe/hand.ts';
	import { RAW, SAMPLES } from '#lib/lathe/profile.ts';
	import type { Moment, Stage } from '#lib/lathe/stage.ts';
	import type { Lang, Words } from '#lib/text/words.ts';
	import Printer from './Printer.svelte';
	import { steer } from './steer.ts';

	let { words, lang, own, onsound }: { words: Words['turn']; lang: Lang; own: Bench; onsound: (name: 'print' | 'tear') => void } = $props();

	/** Keeps the cutting edge in sight above a fingertip, in pixels. */
	const FINGER = 46;
	/** The hand may start a little beside the bar, in pixels. Further out, a finger scrolls the page. */
	const AROUND = 28;

	let pad: HTMLElement;
	let point: { x: number; y: number; touch: boolean } | null = null;
	let pressed = false;
	let placed = '';

	const follow = (event: PointerEvent) => {
		const box = pad.getBoundingClientRect();
		point = { x: event.clientX - box.left, y: event.clientY - box.top, touch: event.pointerType === 'touch' };
	};

	const press = (event: PointerEvent) => {
		if (event.button || !event.isPrimary) return;
		pad.setPointerCapture(event.pointerId);
		pressed = true;
		follow(event);
	};

	const fresh = () => {
		if (own.changing) return;
		own.fresh();
		point = null;
	};

	const radii = () => {
		const all = new Float32Array(SAMPLES * 4);
		own.draw(all, own.used);
		return all.filter((_, i) => i % 4 === 0);
	};

	/** Lays the pad over the bar, wherever this screen shows it, so that a finger beside the bar scrolls the page. */
	const cover = (stage: Stage) => {
		const [a, b] = [stage.pick(0, 0), stage.pick(100, 100)];
		const x = (s: number) => ((s - a.s) / (b.s - a.s)) * 100;
		const y = (r: number) => ((r - a.r) / (b.r - a.r)) * 100;
		const box = [x(REACH), y(RAW) - AROUND, x(0) - x(REACH) + AROUND, y(-RAW) - y(RAW) + AROUND * 2].map((value) => `${Math.round(value)}px`);
		if (placed === String(box)) return;
		placed = String(box);
		[pad.style.left, pad.style.top, pad.style.width, pad.style.height] = box as [string, string, string, string];
	};

	/** Moves the tool towards the hand, and leaves it where it is when there is none. */
	export function draw(stage: Stage, moment: Moment, delta: number) {
		if (moment.hand < 1 || own.changing) {
			own.bite = false;
			return;
		}
		cover(stage);
		const hand = point ? stage.pick(point.x + pad.offsetLeft, point.y + pad.offsetTop - (point.touch ? FINGER : 0)) : own;
		const { s, r } = steer(own, hand, pressed, delta);
		own.move(s, r);
	}
</script>

<div
	class="pad hold"
	role="img"
	aria-label={words.pad}
	bind:this={pad}
	onpointerdown={press}
	onpointermove={follow}
	onlostpointercapture={() => (pressed = false)}
	onpointerleave={() => {
		if (!pressed) point = null;
	}}
></div>

<div class="turn words">
	<div>
		<h2>{words.title}</h2>
		<p>{words.text}</p>
	</div>
	<div class="ways">
		<button class="plain" onclick={fresh}>{words.fresh}</button>
		<Printer {words} {lang} {radii} {onsound} />
	</div>
</div>

<style>
	.pad {
		position: absolute;
		touch-action: none;
		cursor: grab;
	}

	.pad:active {
		cursor: grabbing;
	}

	.turn {
		display: flex;
		flex-wrap: wrap;
		align-items: end;
		justify-content: space-between;
		gap: 1.25rem clamp(1.5rem, 5vw, 6rem);
		color: var(--ink);
	}

	.turn > :first-child {
		flex: 1 1 16rem;
	}

	h2 {
		font-size: clamp(2.5rem, min(6vw, 10.5svh), 7rem);
		font-variation-settings: 'SHRP' 100;
		margin-left: -0.04em;
	}

	h2 + p {
		margin-top: 0.75rem;
	}

	.ways {
		display: flex;
		align-items: center;
		gap: 1.75rem;
	}

	/* The slip comes up beside the free end of the bar, or on an upright screen over the end in the chuck: never over the work. */
	@media (orientation: portrait) {
		.turn > :first-child {
			flex-basis: 100%;
		}

		.ways {
			flex-direction: row-reverse;
		}
	}

	.plain {
		flex: none;
		text-decoration: underline;
		text-underline-offset: 0.22em;
	}

	@media (hover: hover) {
		.plain:hover {
			text-decoration-color: var(--violet);
		}
	}

	.turn :global(:focus-visible) {
		outline-color: var(--blue);
	}

	@media (max-width: 60rem) {
		.turn {
			gap: 1.3rem 0.9rem;
		}
	}

	@media (max-width: 60rem) and (orientation: landscape) {
		h2 {
			font-size: 1.6rem;
		}
	}
</style>
