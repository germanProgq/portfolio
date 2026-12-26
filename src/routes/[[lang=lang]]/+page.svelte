<script lang="ts">
	import { pieceAt } from '#lib/lathe/bar.ts';
	import { drawing, firstJob, firstPart, overview, span } from '#lib/lathe/director.ts';
	import { bench } from '#lib/lathe/hand.ts';
	import { parts } from '#lib/lathe/parts.ts';
	import { career } from '#lib/lathe/profile.ts';
	import type { Moment, Stage } from '#lib/lathe/stage.ts';
	import { madeWith, toolsOf } from '#lib/text/tools.ts';
	import Header from '#lib/ui/Header.svelte';
	import Hero from '#lib/ui/Hero.svelte';
	import Job from '#lib/ui/Job.svelte';
	import Marks from '#lib/ui/Marks.svelte';
	import Meta from '#lib/ui/Meta.svelte';
	import Project from '#lib/ui/Project.svelte';
	import Rail from '#lib/ui/Rail.svelte';
	import Scene from '#lib/ui/Scene.svelte';
	import Shaft from '#lib/ui/Shaft.svelte';
	import Sheet from '#lib/ui/Sheet.svelte';
	import Stop from '#lib/ui/Stop.svelte';
	import Turn from '#lib/ui/Turn.svelte';
	import { page } from '#lib/ui/page.svelte.ts';
	import { turn as turnOver } from '#lib/ui/travel.ts';

	let { data } = $props();
	const words = $derived(data.words);
	/** The bar decides the order of the projects. */
	const projects = $derived(parts.map((part) => words.made.projects.find((project) => project.id === part.id)!));
	/** The jobs and projects that were made with the chosen tool. */
	const lit = $derived(page.tool ? madeWith(words, page.tool) : undefined);

	/** How long each stop lasts, in hundredths of a screen. Where the metal gets more than one tool, it needs longer. */
	const TRAVEL: Record<string, number> = { hero: 24, job: 125, ayuniqa: 170, market: 280, positron: 170, part: 130, project: 115, moex: 150, turn: 80 };

	const own = bench();
	const sections: HTMLElement[] = $state([]);
	let scene: Scene;
	let marks: Marks;
	let shaft: Shaft;
	let turn: Turn;
	let rail: Rail;
	/** How much of the screen, from the top, the paper of the last scene has not covered yet. Below 0 it goes on under the clock of an iPhone. */
	let free = $state(1);

	/** Where the page stood before it was printed: on paper it is so short that a browser forgets it. */
	let y = 0;

	const show = (stage: Stage, moment: Moment, now: number, delta: number) => {
		marks.draw(stage, moment, innerWidth, page.floor);
		shaft.draw(stage, moment, innerWidth, innerHeight);
		turn.draw(stage, moment, delta);
		rail.draw(moment.cut);
		free = Math.min(1, (1 - stage.paper()) / 2);
		sections[drawing]!.style.setProperty('--free', String(free));
		if (page.stop < firstJob) return;
		// The letters of a name are as sharp as its metal is finished.
		const { from, to } = page.stop < overview ? career[page.stop - firstJob]! : pieceAt(page.stop - overview);
		sections[page.stop]!.style.setProperty('--cut', String(Math.round(span(moment.cut, from, to) * 20) / 20));
	};
</script>

<!-- Before the router sees the click: it would go there at once. -->
<svelte:document onclickcapture={turnOver} />
<svelte:window onbeforeprint={() => (y = scrollY)} onafterprint={() => scrollTo({ top: y, behavior: 'instant' })} />
<Meta {words} />
<Header {words} {free} onsound={() => (page.sound = !page.sound)} />

<main>
	<div class="reel" id="top">
		<div class={['stage', { light: free < 1 || page.stop === drawing }]} style:--free={free}>
			<Scene sections={() => sections} hand={own} {lit} onframe={show} bind:this={scene}>
				<Marks jobs={words.work.jobs} bind:this={marks} />
			</Scene>
			<Rail {words} {free} {lit} bind:this={rail} />
		</div>

		<Stop id="hero" travel={TRAVEL.hero} kind="hero" bind:element={sections[0]}>
			<Hero words={words.hero} name={words.nav.top} />
		</Stop>

		<h2 class="unseen">{words.work.title}</h2>
		{#each words.work.jobs as job, i (job.id)}
			<Stop id={job.id} travel={TRAVEL[job.id] ?? TRAVEL.job} bind:element={sections[1 + i]}>
				<Job {job} />
			</Stop>
		{/each}

		<Stop id="part" travel={TRAVEL.part} kind="part" bind:element={sections[overview]}>
			<Shaft words={words.part} jobs={words.work.jobs} cv={words.hero.cv} tools={toolsOf(words)} {lit} onswitch={() => scene.play('lamp')} bind:this={shaft} />
		</Stop>

		<h2 class="unseen">{words.made.title}</h2>
		{#each projects as project, i (project.id)}
			<Stop id={project.id} travel={TRAVEL[project.id] ?? TRAVEL.project} kind="project" bind:element={sections[firstPart + i]}>
				<Project {project} tools={words.made.tools} />
			</Stop>
		{/each}

		<Stop id="drawing" travel={TRAVEL.turn} kind="turn" bind:element={sections[firstPart + parts.length]}>
			<Turn words={words.turn} lang={words.lang} {own} onsound={(name) => scene.play(name)} bind:this={turn} />
		</Stop>
	</div>
	<Sheet {words} />
</main>

<style>
	.reel {
		position: relative;
	}

	/* Picture and menu stay on screen as long as there are stops, and then leave together with the last words, like one sheet of paper. */
	.stage {
		position: absolute;
		inset: 0 0 calc(100svh - 100lvh);
		display: grid;
	}

	.stage > :global(*) {
		grid-area: 1 / 1;
	}

	:global(.live) .stage > :global(.screen) {
		margin-bottom: 0;
	}

	/* Chalk needs a dark ground, but on paper that would look like smoke. The one behind the header stays until the paper covers it. */
	.light :global(.shade:not(.top)) {
		opacity: 0;
	}

	.light :global(.shade.top) {
		clip-path: inset(0 0 calc(100% - var(--rim, 0px) - var(--free) * (100% - 2 * var(--rim, 0px))));
	}

	/* The story is told by scrolling. On paper the sheet is enough. */
	@media print {
		.reel {
			display: none;
		}
	}
</style>
