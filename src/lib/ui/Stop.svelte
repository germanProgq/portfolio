<script lang="ts">
	import type { Snippet } from 'svelte';
	import { lands, stops } from '#lib/lathe/director.ts';
	import { page } from './page.svelte.ts';

	let {
		id,
		travel,
		kind = 'job',
		children,
		element = $bindable()
	}: { id: string; travel: number; kind?: string; children: Snippet; element?: HTMLElement } = $props();

	const index = $derived(stops.indexOf(id));
	const on = $derived(page.stop === index && !page.riding);
	/** Words leave the way the page moves, and the next ones follow once these have gone. */
	const side = $derived(on ? 0 : Math.sign(index - (page.stop === index ? page.from : page.stop)));
	/** A link moves the page at once. The words it leaves behind stay where they are while they fade. */
	const left = $derived(page.riding && page.from === index && page.stop !== index);
	let anchor: HTMLElement;
	let tall = $state(0);

	/** Tabbing into words that are not on screen brings them on. */
	const reach = ({ target }: FocusEvent) => {
		if ((!on || (target as Element).closest('.off')) && document.documentElement.classList.contains('live')) anchor.scrollIntoView();
	};
</script>

<section class={['stop', kind, { on, left, 'needs-3d': kind === 'turn' || kind === 'part' }]} style:--travel={travel} style:--lands={lands(index)} style:--side={side} data-stop={id} bind:this={element} onfocusin={reach}>
	<!-- Links land on the finished work, not on the untouched bar. -->
	<div class="anchor" {id} bind:this={anchor}></div>
	<div class="panel" bind:offsetHeight={tall} style:--tall="{tall}px">
		{@render children()}
	</div>
</section>

<style>
	.stop {
		position: relative;
	}

	.anchor {
		position: absolute;
		top: 0;
	}

	.panel {
		display: grid;
		align-content: end;
		padding: 4.75rem var(--edge) max(var(--edge), env(safe-area-inset-bottom));
	}

	@media (min-width: 60.01rem) and (min-height: 36rem) {
		/* Room for the little part that stands at the right edge. */
		:global(.live) .panel {
			padding-right: calc(var(--edge) + 3.25rem);
		}
	}

	@media (max-width: 26rem) and (max-height: 44rem) {
		.panel {
			padding-bottom: 1.25rem;
			font-size: 0.875rem;
			line-height: 1.42;
		}
	}

	@media (max-width: 22rem) and (max-height: 40rem) {
		.panel {
			padding-block: 4rem 0.9rem;
			font-size: 0.8125rem;
			line-height: 1.34;
		}
	}

	@media (max-height: 34rem) and (orientation: landscape) {
		.panel {
			padding: 3.25rem var(--edge) 0.8rem;
			font-size: 0.8125rem;
			line-height: 1.36;
		}
	}

	/* The stage: panels stick, overlap and fade into each other. */
	@media screen {
		:global(.live) .stop {
			height: calc(var(--travel) * 1svh + 100svh);
			pointer-events: none;
		}

		:global(.live .stop ~ .stop) {
			margin-top: -100svh;
		}

		/* One pixel further, or rounding could leave it in the stop before. */
		:global(.live) .anchor {
			top: calc(var(--travel) * var(--lands) * 1svh + 1px);
		}

		/* A panel taller than the screen scrolls up to its last line first, and only then sticks. */
		:global(.live) .panel {
			position: sticky;
			top: min(0px, 100svh + 2 * var(--rim) - var(--tall));
			min-height: calc(100svh + 2 * var(--rim));
			margin-bottom: calc(-2 * var(--rim));
			overflow: clip;
			opacity: 0;
			translate: 0 calc(var(--side) * 2.25rem);
			transition:
				opacity 0.18s,
				translate 0.3s cubic-bezier(0.5, 0, 0.9, 0.6);
		}

		/* Where a panel ends exactly at the edge of the screen, an iPhone paints a plain strip over the scene. */
		:global(.live) .panel::after {
			content: '';
			height: calc(2 * var(--rim));
		}

		:global(.live) .on .panel {
			opacity: 1;
			transition:
				opacity 0.4s 0.16s,
				translate 0.6s 0.16s cubic-bezier(0.15, 0.75, 0.25, 1);
		}

		:global(.live) .left:not(.turn) .panel {
			position: fixed;
			left: 0;
			right: 0;
		}

		/* The last words are printed on the paper: its edge uncovers them, and nothing of them moves or fades. */
		:global(.live) .turn .panel {
			opacity: 1;
			translate: none;
			transition: none;
			clip-path: inset(calc(var(--free, 1) * var(--sight, 100lvh)) 0 0);
		}

		:global(.live) :is(.on, .turn) :global(:is(a, button, input, .hold, h1, h2, h3, p, li, dd)) {
			pointer-events: auto;
		}
	}
</style>
