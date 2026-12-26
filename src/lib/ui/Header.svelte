<script lang="ts">
	import { resolve } from '$app/paths';
	import { firstJob, firstPart, overview, stops } from '#lib/lathe/director.ts';
	import type { Words } from '#lib/text/words.ts';
	import { page } from './page.svelte.ts';

	/** `free` is how much of the screen, from the top, the paper of the last scene has not covered yet. */
	let { words, free, onsound }: { words: Words; free: number; onsound: () => void } = $props();
	const nav = $derived(words.nav);

	const press = (event: MouseEvent & { currentTarget: HTMLButtonElement }) => {
		// Or the space bar, meant to scroll on, would switch the sound off again. Whoever came here by keyboard stays here.
		if (event.detail) event.currentTarget.blur();
		onsound();
	};
	/** The strip of paper behind the links ends this far from the top, in pixels. */
	const STRIP = 80;
	/** The paper is passing over the header. */
	const split = $derived(free < 1 && free * innerHeight < STRIP && !page.paper);
</script>

{#snippet links()}
	<a class="name" href="#top">{nav.top}</a>
	<nav aria-label={nav.label}>
		<a class="wide" href="#{stops[page.ready ? overview : firstJob]}">{nav.work}</a>
		<a class="wide" href="#{stops[firstPart]}">{nav.projects}</a>
		<a class="last" href="#contact">{nav.contact}</a>
		<a href={resolve('/[[lang=lang]]', words.lang === 'en' ? { lang: 'ru' } : {})} hreflang={words.lang === 'en' ? 'ru' : 'en'} lang={words.lang === 'en' ? 'ru' : 'en'} aria-label={nav.other.label} data-sveltekit-reset="false">
			{nav.other.name}
		</a>
		<button class="needs-3d" aria-pressed={page.sound} aria-label={nav.sound} onclick={press}>
			<svg viewBox="0 0 24 24" aria-hidden="true">
				<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
				{#if page.sound}<path class="line" d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.6a7.6 7.6 0 0 1 0 10.8" />{:else}<path class="line" d="M15.5 9.5l5 5M20.5 9.5l-5 5" />{/if}
			</svg>
		</button>
	</nav>
{/snippet}

<a class="skip" href="#hero">{nav.skip}</a>
<header class={{ ink: page.paper || page.past, strip: page.past, split }} style:--free={free}>{@render links()}</header>
{#if split}
	<!-- Chalk on the workshop, as in the rail. The paper covers that, and has the same printed on it in ink. -->
	<div class="print" style:--free={free} inert>
		<header class="ink">{@render links()}</header>
	</div>
{/if}

<style>
	header {
		position: fixed;
		z-index: 10;
		inset: 0.5rem 0 auto;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: max(0.25rem, env(safe-area-inset-top) - 0.5rem) var(--edge) 0.75rem;
		pointer-events: none;
	}

	header.ink {
		color: var(--ink);
	}

	/* Black steel may lie under them in the last scene, so the letters bring a rim of paper along. Each shadow is cast by all the ones before it: that makes the rim solid. */
	header.ink :is(a, button) {
		--halo: drop-shadow(0 0 1px var(--paper));
		filter: var(--halo) var(--halo) var(--halo) var(--halo) var(--halo) var(--halo);
	}

	/* On the plain page nothing tells the header when it is on paper, so it stays at the top. */
	:global(html:not(.live)) header {
		position: absolute;
	}

	/* Paper behind the links, once words scroll away under them. It ends softly, or those would look sliced, but it ends above the frame of the last sheet. */
	header::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: calc(-0.5rem - var(--rim)) 0 -0.7rem;
		background: linear-gradient(
			var(--paper) calc(100% - 1.6rem),
			rgb(235 236 233 / 0.86) calc(100% - 1.2rem),
			rgb(235 236 233 / 0.5) calc(100% - 0.8rem),
			rgb(235 236 233 / 0.14) calc(100% - 0.4rem),
			transparent
		) no-repeat;
		opacity: 0;
	}

	/* The chuck and the tool pass behind the links while a visitor cuts. */
	header.ink::before {
		opacity: 0.88;
		transition: opacity 0.4s;
	}

	header.strip::before {
		opacity: 1;
	}

	header.split {
		clip-path: inset(0 0 calc(100% - var(--free) * var(--sight, 100lvh)));
	}

	/* It has no height of its own: a box that stays in place at the very top gives an iPhone a plain strip under its clock. */
	.print {
		position: sticky;
		z-index: 10;
		top: 0;
		height: 0;
		clip-path: inset(calc(var(--free) * var(--sight, 100lvh)) 0 -6rem);
	}

	.print header {
		position: absolute;
	}

	nav {
		display: flex;
		align-items: center;
		gap: clamp(0.5rem, 2vw, 2rem);
	}

	a,
	button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		font-weight: 500;
		text-decoration: none;
		pointer-events: auto;
	}

	.name {
		font-weight: 700;
		letter-spacing: -0.01em;
	}

	@media (hover: hover) {
		a:hover {
			text-decoration: underline;
			text-decoration-color: var(--straw);
			text-decoration-thickness: 3px;
		}

		button:hover {
			color: var(--straw);
		}

		.ink button:hover {
			color: var(--violet);
		}
	}

	svg {
		width: 1.6rem;
		fill: currentColor;
	}

	.line {
		fill: none;
		stroke: currentColor;
		stroke-width: 1.8;
		stroke-linecap: round;
	}

	.skip {
		position: fixed;
		z-index: 20;
		top: 0.5rem;
		left: 0.5rem;
		padding: 0 1rem;
		color: var(--ink);
		background: var(--straw);
		opacity: 0;
		translate: 0 -200%;
	}

	.skip:focus {
		opacity: 1;
		translate: 0 0;
	}

	@media (max-width: 40rem) {
		.wide {
			display: none;
		}
	}

	/* Every link is 44 pixels wide or more, so on a small phone they need no gap between them. */
	@media (max-width: 24.2rem) {
		nav {
			gap: 0;
		}
	}

	@media (max-width: 22.4rem) {
		.last {
			display: none;
		}
	}

	/* The Russian name and link are longer. */
	@media (max-width: 23.4rem) {
		:global(:lang(ru)) .last {
			display: none;
		}
	}

	/* So low that long texts scroll: they pass behind a solid header, which ends softly. */
	@media (max-height: 23rem) and (orientation: landscape) {
		header {
			top: 0;
			padding-block: 0.2rem 0.9rem;
		}

		header::before {
			bottom: 0;
		}

		:global(.live) header:not(.ink) {
			background: linear-gradient(var(--enamel) calc(100% - 0.9rem), transparent) no-repeat;
		}
	}

	@supports (-webkit-touch-callout: none) {
		/* Under its clock an iPhone shows what is sticky, but not what is fixed. */
		header {
			position: sticky;
			top: 0.5rem;
			margin-bottom: -3.75rem;
			padding: 0.25rem var(--edge) 0.75rem;
		}

		@media (max-height: 23rem) and (orientation: landscape) {
			header {
				top: 0;
				margin-bottom: -3.85rem;
				padding-block: 0.2rem 0.9rem;
			}
		}

		/*
		 * It also looks at one point, four pixels below the middle of its upper edge. If something that stays in place is there,
		 * a plain strip appears under the clock and never goes away again. So the paper has a hole of two pixels.
		 */
		header::before {
			--x: calc(50% - 1px);
			--y: calc(var(--rim) + 3px);
			clip-path: polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, var(--x) var(--y), calc(50% + 1px) var(--y), calc(50% + 1px) calc(var(--rim) + 6px), var(--x) calc(var(--rim) + 6px), var(--x) var(--y));
		}
	}

	@media print {
		header,
		.skip {
			display: none;
		}
	}
</style>
