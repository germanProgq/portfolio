<script lang="ts">
	import { firstJob } from '#lib/lathe/director.ts';
	import { marks } from '#lib/lathe/marks.ts';
	import type { Moment, Stage } from '#lib/lathe/stage.ts';
	import type { Job } from '#lib/text/words.ts';
	import { page } from './page.svelte.ts';

	let { jobs }: { jobs: Job[] } = $props();

	const lines: SVGPathElement[] = $state([]);
	const labels: HTMLElement[] = $state([]);
	/** Closest a label may come to the side of the screen and to the words, and to the header: where there is little room it comes closer. */
	const MARGIN = 14;
	const HEADER = 70;
	const TIGHT = 58;
	/** Between the text and its line. */
	const GAP = 3;
	/** The tool is this many millimetres past the place before its label comes. */
	const CLEAR = 8;
	/** How close it comes to the metal before it moves up to the header, and at most. */
	const NEAR = 20;
	const LEAST = 8;
	/** Labels that hang on the other side of the bar, because there is no room for them on their own. They change sides only out of sight. */
	const turned: boolean[] = [];

	/** Pins the fact of a job to its metal. Called after each frame, so it writes to the elements directly. */
	export function draw(stage: Stage, moment: Moment, width: number, floor: number) {
		marks.forEach(({ s, r, reach: [along, down] }, i) => {
			const label = labels[i]!;
			const near = !page.riding && page.stop === firstJob + i;
			const hang = (above: boolean) => {
				const [x, y] = near ? stage.edge(s, r, above ? 1 : -1) : [0, 0];
				const room = (above ? y : floor - MARGIN - y) - label.offsetHeight - GAP;
				return { above, x, y, space: above ? room - Math.max(TIGHT, Math.min(HEADER, room - NEAR)) : room };
			};
			const own = down < 0;
			if (near && getComputedStyle(label).opacity === '0') turned[i] = hang(own).space < LEAST;
			const { above, x, y, space } = hang(turned[i] ? !own : own);
			const on = near && moment.cut > s + CLEAR && moment.away === 0 && space >= LEAST;
			for (const element of [lines[i]!, label]) element.classList.toggle('on', on);
			if (!on) return;
			const shelf = y + Math.min(space, Math.abs(down)) * (above ? -1 : 1);
			const top = above ? shelf - label.offsetHeight - GAP : shelf + GAP;
			const room = label.offsetWidth;
			const left = Math.max(MARGIN, Math.min(width - room - MARGIN, along > 0 ? x + along : x + along - room));
			// The line meets the shelf where it was heading, even when the shelf had to move over to stay on screen.
			const foot = Math.max(left, Math.min(left + room, x + along));
			lines[i]!.setAttribute('d', `M${x} ${y}L${foot} ${shelf}M${left} ${shelf}h${room}`);
			label.style.transform = `translate(${left}px, ${top}px)`;
		});
	}
</script>

<div class="marks" aria-hidden="true">
	<svg>
		<defs>
			<marker id="dot" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="6" markerHeight="6"><circle cx="3" cy="3" r="2.6" /></marker>
		</defs>
		{#each marks as mark, i (mark.s)}<path bind:this={lines[i]} pathLength="1" marker-start="url(#dot)" />{/each}
	</svg>
	{#each jobs as job, i (job.id)}<p bind:this={labels[i]}>{job.fact}</p>{/each}
</div>

<style>
	.marks,
	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		pointer-events: none;
		overflow: hidden;
	}

	svg path {
		fill: none;
		stroke: var(--chalk);
		stroke-width: 1.25;
		filter: drop-shadow(0 0 2px rgb(14 21 18 / 0.9));
	}

	svg circle {
		fill: var(--chalk);
	}

	svg > path {
		stroke-dasharray: 1;
		stroke-dashoffset: 1;
		opacity: 0;
		transition:
			opacity 0.15s,
			stroke-dashoffset 0.15s;
	}

	svg > :global(path.on) {
		opacity: 1;
		stroke-dashoffset: 0;
		transition:
			opacity 0.1s,
			stroke-dashoffset 0.35s cubic-bezier(0.3, 0.6, 0.2, 1);
	}

	p {
		position: absolute;
		top: 0;
		left: 0;
		padding: 0 0.3rem;
		font-size: clamp(1.05rem, 0.9rem + 0.55vw, 1.5rem);
		font-weight: 500;
		line-height: 1.2;
		white-space: nowrap;
		text-shadow:
			0 0 0.4rem rgb(14 21 18 / 0.9),
			0 0 1rem rgb(14 21 18 / 0.7);
		opacity: 0;
		transition: opacity 0.12s;
	}

	p:global(.on) {
		opacity: 1;
		transition: opacity 0.2s 0.08s;
	}
</style>
