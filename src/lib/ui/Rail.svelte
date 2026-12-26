<script lang="ts">
	import { career, careerProgram, SHAFT, STEP } from '#lib/lathe/profile.ts';
	import { clamp, firstJob, firstPart } from '#lib/lathe/director.ts';
	import { silhouette } from '#lib/lathe/outline.ts';
	import { parts } from '#lib/lathe/parts.ts';
	import type { Words } from '#lib/text/words.ts';
	import { icons } from './icons.ts';
	import { page } from './page.svelte.ts';

	/** `free` is how much of the screen, from the top, the paper of the last scene has not covered yet. `lit` names what stands in the light, if not everything. */
	let { words, free, lit }: { words: Words; free: number; lit: string[] | undefined } = $props();

	const { radii } = careerProgram();
	const shape = silhouette(radii, SHAFT);
	/** Each cut on its own, and a little of the next one, or a seam would show between them. */
	const cuts = career.map(({ id, from, to }) => ({ id, from, shape: silhouette(radii.slice(Math.round(from / STEP)), Math.min(to + 1, SHAFT) - from) }));
	/** Standing up, the free end on top. What is milled has an outline of its own. */
	const objects = parts.map((part) => ({ ...part, shape: icons[part.id] }));
	const names = $derived(Object.fromEntries([...words.work.jobs.map((job) => [job.id, job.company]), ...words.made.projects.map((project) => [project.id, project.name])]));

	let done: SVGRectElement;
	/** The paper is on its way. */
	const split = $derived(free < 1 && !page.paper);

	/** Fills the little shaft in as the big one gets cut. */
	export const draw = (cut: number) => done.setAttribute('width', String(clamp(cut, 0, SHAFT)));
</script>

{#snippet picture({ shape, program, length }: (typeof objects)[number])}
	<svg viewBox="-32 0 64 {length}" aria-hidden="true">
		{#if shape}<path d={shape} fill-rule="evenodd" />{:else}<path d={silhouette(program().radii, length)} transform="matrix(0 1 1 0 0 0)" />{/if}
	</svg>
{/snippet}

<nav class={['rail', { ink: page.paper, split, off: page.stop === 0 }]} aria-label={words.nav.rail}>
	<div class="career">
		<!-- Standing up, free end on top, so it reads in the direction of the scroll. -->
		<svg viewBox="-32 0 64 {SHAFT}" aria-hidden="true">
			<defs>
				<clipPath id="done"><rect bind:this={done} x="0" y="-32" width="0" height="64" /></clipPath>
			</defs>
			<g transform="matrix(0 1 1 0 0 0)">
				<path class="raw" d={shape} />
				<g clip-path="url(#done)">
					{#each cuts as { id, from, shape } (id)}<path class={{ dark: lit?.includes(id) === false }} d={shape} transform="translate({from} 0)" />{/each}
				</g>
			</g>
		</svg>
		{#each career as job, i (job.id)}
			<a href="#{job.id}" style:top="{(job.from / SHAFT) * 100}%" style:height="{((job.to - job.from) / SHAFT) * 100}%" aria-current={page.stop === firstJob + i ? 'step' : undefined}>
				<span>{names[job.id]}</span>
			</a>
		{/each}
	</div>
	{#each objects as object, i (object.id)}
		<a class={['object', { made: page.stop >= firstPart + i || lit?.includes(object.id) }]} href="#{object.id}" aria-current={page.stop === firstPart + i ? 'step' : undefined}>
			{@render picture(object)}
			<span>{names[object.id]}</span>
		</a>
	{/each}
</nav>

{#if split}
	<!-- Written in chalk on the workshop. The paper covers that, and has the same printed on it in ink. -->
	<div class="rail ink print">
		<div class="career">
			<svg viewBox="-32 0 64 {SHAFT}" aria-hidden="true"><path d={shape} transform="matrix(0 1 1 0 0 0)" /></svg>
		</div>
		{#each objects as object, i (object.id)}
			<div class={['object', { made: page.stop >= firstPart + i }]}>{@render picture(object)}</div>
		{/each}
	</div>
{/if}

<style>
	.rail {
		display: none;
	}

	@media (min-width: 60.01rem) and (min-height: 36rem) {
		:global(.live) .rail {
			position: sticky;
			z-index: 5;
			top: 0;
			justify-self: end;
			display: grid;
			align-content: center;
			justify-items: center;
			width: 2.75rem;
			height: 100svh;
			margin-right: calc(var(--edge) * 0.4);
			color: var(--chalk);
			transition:
				opacity 0.4s,
				visibility 0.4s;
		}
	}

	/* Chalk needs something dark behind it, also where bright metal passes. */
	.rail:not(.ink)::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(var(--edge) * -0.4) 0 auto;
		width: 8rem;
		background: linear-gradient(to left, rgb(14 21 18 / 0.6), rgb(14 21 18 / 0.42) 45%, rgb(14 21 18 / 0));
		pointer-events: none;
	}

	.rail.ink {
		color: var(--ink) !important;
	}

	.rail.split {
		clip-path: inset(0 0 calc(100% - var(--free) * 100%) -20rem);
	}

	.rail.print {
		pointer-events: none;
		clip-path: inset(calc(var(--free) * 100%) 0 0);
	}

	.rail.off {
		opacity: 0;
		visibility: hidden;
	}

	.career {
		position: relative;
		height: min(36vh, 21rem);
		margin-bottom: 0.4rem;
	}

	.career svg {
		display: block;
		height: 100%;
	}

	path {
		fill: currentColor;
		transition: opacity 0.3s;
	}

	.dark {
		opacity: 0;
	}

	.raw {
		opacity: 0.28;
	}

	a {
		position: relative;
		display: block;
		width: 2.75rem;
	}

	.career a {
		position: absolute;
		left: 50%;
		translate: -50% 0;
	}

	.object {
		display: grid;
		place-items: center;
		height: min(4vh, 2.3rem);
	}

	.object svg {
		height: 66%;
		max-width: 1.6rem;
		opacity: 0.32;
		transition: opacity 0.3s;
	}

	.object.made svg {
		opacity: 1;
	}

	span {
		position: absolute;
		right: 100%;
		top: 50%;
		translate: 0 -50%;
		padding: 0.2rem 0.75rem;
		border-radius: 3px;
		font-size: 0.875rem;
		font-weight: 500;
		white-space: nowrap;
		color: var(--ink);
		background: var(--chalk);
		opacity: 0;
		pointer-events: none;
	}

	a:focus-visible span {
		opacity: 1;
	}

	a[aria-current] svg {
		opacity: 1;
		color: var(--straw);
	}

	@media (hover: hover) {
		a:hover :is(span, svg) {
			opacity: 1;
		}

		a:hover svg {
			color: var(--straw);
		}

		.ink a:hover svg {
			color: var(--violet);
		}
	}
</style>
