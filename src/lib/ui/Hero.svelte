<script lang="ts">
	import { asset } from '$app/paths';
	import { links, type Linked, type Words } from '#lib/text/words.ts';
	let { words, name }: { words: Words['hero']; name: string } = $props();
</script>

{#snippet sentence([before, link, after]: Linked, href: string)}{before}<a class="inline" {href}>{link}</a>{after}{/snippet}

<h1 class="words"><span class="unseen">{name}. </span>{words.title}</h1>
<div class="row">
	<p class="lead">{@render sentence(words.lead, '#positron')}</p>
	<p class="story needs-3d">{@render sentence(words.story, '#sheet')}</p>
	<div class="ways">
		<a class="steel" href={links.mail}>{words.mail}</a>
		<a class="plain" href={asset(links.cv)} download>{words.cv}</a>
		<a class="plain drawing" href="#sheet">{words.sheet}</a>
	</div>
</div>

<style>
	h1 {
		font-size: clamp(3.1rem, 9.3vw, 11rem);
		font-variation-settings: 'SHRP' 100;
		margin-left: -0.05em;
	}

	.row {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 4fr) auto;
		gap: 1.25rem clamp(1.5rem, 4vw, 5rem);
		align-items: end;
		margin-top: clamp(1rem, 2.4svh, 2rem);
	}

	.lead {
		max-width: 34rem;
	}

	.story {
		max-width: 22rem;
	}

	.ways {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem 1.75rem;
	}

	:global(.live) .drawing {
		display: none;
	}

	/* Without the story there are only two columns. */
	@media (min-width: 60.01rem) {
		:global(html:not(.live)) .row {
			grid-template-columns: minmax(0, 1fr) auto;
		}
	}

	@media (max-width: 60rem) {
		.row {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 60rem) and (orientation: landscape) {
		h1 {
			font-size: clamp(2.4rem, 7vw, 4rem);
		}

		.row {
			grid-template-columns: 1fr auto;
		}

		.story {
			grid-column: 1;
		}

		.ways {
			grid-area: 1 / 2 / span 2;
			flex-direction: column;
		}
	}
</style>
