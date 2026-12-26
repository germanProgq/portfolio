<script lang="ts">
	import { asset } from '$app/paths';
	import { overview } from '#lib/lathe/director.ts';
	import { marks } from '#lib/lathe/marks.ts';
	import { SHAFT } from '#lib/lathe/profile.ts';
	import type { Moment, Stage } from '#lib/lathe/stage.ts';
	import { links, type Job, type Words } from '#lib/text/words.ts';
	import { page } from './page.svelte.ts';
	import Tools from './Tools.svelte';

	/** `lit` names the jobs that stand in the light, if not all of them do. */
	let { words, jobs, cv, tools, lit, onswitch }: { words: Words['part']; jobs: Job[]; cv: string; tools: string[]; lit: string[] | undefined; onswitch: () => void } = $props();
	/** How far the tool must have pulled back before labels may hang where it was, from 0 to 1. */
	const CLEAR = 0.9;
	const lines: SVGPathElement[] = $state([]);
	const labels: HTMLElement[] = $state([]);
	let title: HTMLElement;
	const dark = ({ id }: Job) => lit?.includes(id) === false;

	/** Labels hang above and below a lying shaft, and left and right of a standing one. */
	export function draw(stage: Stage, moment: Moment, width: number, height: number) {
		if (page.stop !== overview) return;
		const standing = height > width;
		// Once the shaft is on its way out there is nothing left to point at, or to talk about.
		const gone = moment.cut > SHAFT || moment.quick > 0;
		title.classList.toggle('off', gone);
		// A key pressed on the way back to the shaft counts.
		if (gone && !moment.quick) page.tool = '';
		marks.forEach(({ s, r }, i) => {
			const side = i % 2 ? -1 : 1;
			const [line, label] = [lines[i]!, labels[i]!];
			for (const element of [line, label]) element.classList.toggle('off', gone || moment.rest < CLEAR || dark(jobs[i]!));
			const [x, y] = stage.edge(s, r, side);
			const away = standing ? Math.min(34, width * 0.05) : Math.min(76, height * 0.09);
			const to = standing ? [x - away * side, y] : [x, y - away * side];
			line.setAttribute('d', `M${x} ${y}L${to[0]} ${to[1]}`);
			const shift = standing ? `${side === 1 ? '-100%' : '0'}, -50%` : `-50%, ${side === 1 ? '-100%' : '0'}`;
			label.style.transform = `translate(${to[0]}px, ${to[1]}px) translate(${shift})`;
			label.dataset['side'] = String(side);
		});
	}
</script>

<svg aria-hidden="true">
	{#each marks as mark, i (mark.s)}<path class="off" bind:this={lines[i]} marker-start="url(#dot)" />{/each}
</svg>
<ol>
	{#each jobs as job, i (job.id)}
		<li class="off" inert={dark(job)} bind:this={labels[i]}>
			<a href="#{job.id}"><b>{job.company}</b> <span>{job.fact}</span></a>
		</li>
	{/each}
</ol>
<div class="words" bind:this={title}>
	<h2>{words.title}</h2>
	<div>
		<div class="hint">
			<p>{words.text}</p>
			<a class="inline" href={asset(links.cv)} download>{cv}</a>
		</div>
		<Tools name={words.with} {tools} made={jobs.filter(({ id }) => lit?.includes(id)).map(({ company }) => company).join(', ')} {onswitch} />
	</div>
</div>

<style>
	svg {
		display: none;
	}

	ol {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
		gap: 1rem;
		margin-bottom: 2rem;
	}

	li a {
		display: grid;
		gap: 0.15rem;
		padding: 0.4rem;
		text-decoration: none;
		line-height: 1.25;
	}

	b {
		font-size: 1.2em;
		font-weight: 600;
		line-height: 1.1;
	}

	a span {
		color: var(--chalk-soft);
		font-size: 0.875em;
	}

	@media (hover: hover) {
		a:hover b {
			color: var(--straw);
		}
	}

	.words {
		display: grid;
		grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
		gap: 1rem clamp(2rem, 6vw, 7rem);
		align-items: end;
	}

	h2 {
		font-size: clamp(2.5rem, min(6vw, 10svh), 7rem);
		font-variation-settings: 'SHRP' 100;
		margin-left: -0.04em;
	}

	.hint {
		max-width: 26rem;
		margin-bottom: 0.6rem;
		text-wrap: balance;
	}

	/* The link goes on in the last line of the text, which is seldom full. A line of its own would push the text up to the labels. */
	.words p {
		display: inline;
		margin-right: 0.6em;
	}

	@media screen {
		:global(.live) :is(li, path, .words) {
			transition: opacity 0.2s;
		}

		:global(.live) :is(li, path, .words):global(.off) {
			opacity: 0;
			pointer-events: none;
		}

		/* Every stop gives its links and buttons back to the pointer, even where they cannot be seen. */
		:global(.live) :is(li, .words):global(.off) :global(:is(a, button)) {
			pointer-events: none;
		}

		:global(.live) svg {
			display: block;
			position: absolute;
			inset: 0;
			width: 100%;
			height: 100%;
			overflow: visible;
			pointer-events: none;
		}

		svg path {
			fill: none;
			stroke: var(--chalk);
		}

		/* The label of the current job hangs in front of the bright window. */
		li a {
			text-shadow:
				0 0 0.3rem rgb(14 21 18 / 0.95),
				0 0 0.8rem rgb(14 21 18 / 0.9),
				0 0 1.4rem rgb(14 21 18 / 0.9);
		}

		a span {
			color: var(--chalk);
		}

		:global(.live) ol {
			display: contents;
		}

		:global(.live) li {
			position: absolute;
			top: 0;
			left: 0;
			width: max-content;
			max-width: clamp(6.5rem, 13.6vw, 11rem);
			display: grid;
			justify-items: center;
			text-align: center;
		}

		/* With the row under it, a low window has room for two short lines, and a very narrow phone for three. */
		@media (min-height: 34.01rem) and (max-height: 42rem) and (orientation: landscape), (min-height: 34.01rem) and (max-height: 46rem) and (max-width: 70rem) and (orientation: landscape), (max-width: 22rem) {
			:global(.live) .words {
				grid-template-columns: repeat(2, minmax(0, 1fr));
			}

			:global(.live) .hint {
				max-width: none;
				font-size: 0.875rem;
				line-height: 1.42;
			}
		}

		@media (max-height: 36rem) and (orientation: landscape), (max-height: 39rem) and (max-width: 79rem) and (orientation: landscape) {
			:global(.live) .words p {
				display: none;
			}
		}

		/* Otherwise the end of the title would touch the label above it. */
		@media (max-height: 42rem) and (orientation: landscape) {
			h2 {
				font-size: min(6vw, 8.4svh);
			}
		}

		@media (max-height: 34rem) and (orientation: landscape) {
			h2 {
				font-size: 1.7rem;
			}

			b {
				font-size: 1em;
			}

			:global(.live) a span {
				display: none;
			}
		}

		/* Lower than this the row and the link do not both fit. The first screen and the last one have the link too. */
		@media (max-height: 20rem) and (orientation: landscape) {
			:global(.live) .hint {
				display: none;
			}
		}

		@media (max-width: 34rem) and (max-height: 47rem), (max-width: 22rem) and (max-height: 50rem) {
			:global(.live) .words p {
				display: none;
			}
		}

		@media (orientation: portrait) {
			:global(.live) li {
				max-width: calc(50vw - clamp(4rem, 16.7vw, 4.5rem));
				text-align: left;
				font-size: 0.875rem;
			}

			:global(.live) b {
				font-size: 1.15em;
			}

			:global(.live li[data-side='1']) {
				text-align: right;
			}

			:global(.live) .words {
				grid-template-columns: 1fr;
				gap: 0.6rem;
			}
		}

		/* The longest name is one word, and has to fit beside the shaft. */
		@media (max-width: 22rem), (max-width: 53rem) and (orientation: landscape) {
			:global(.live) b {
				font-size: 1em;
			}
		}

		@media (max-width: 22rem) and (max-height: 40rem) {
			:global(.live) a span {
				display: none;
			}
		}
	}

	:global(html:not(.live)) li {
		transform: none !important;
	}

	@media print {
		li {
			transform: none !important;
		}
	}
</style>
