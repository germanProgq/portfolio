<script lang="ts">
	import type { Words } from '#lib/text/words.ts';
	import Block from './Block.svelte';
	import Revisions from './Revisions.svelte';

	let { words }: { words: Words } = $props();

	/** Who, what and where come first. On a phone the jobs follow right after these. */
	const FIRST = 3;
</script>

{#snippet fields(notes: Words['notes'])}
	<dl>
		{#each notes as { id, name, office, text } (id)}
			<div class={id}>
				<dt>{name} {#if office}<small>{office}</small>{/if}</dt>
				{#each text.split('\n') as line (line)}
					<dd>{#if id === 'part'}<h2>{line}</h2>{:else}{line}{/if}</dd>
				{/each}
			</div>
		{/each}
	</dl>
{/snippet}

<!-- The form in the corner of every engineering drawing, grown to a whole page. A person is specified in it like a part. -->
<section class="sheet" id="sheet">
	<div class="frame">
		{@render fields(words.notes.slice(0, FIRST))}
		<Revisions words={words.revisions} jobs={words.work.jobs} />
		{@render fields(words.notes.slice(FIRST))}
		<Block words={words.block} />
	</div>
</section>

<style>
	/* The page ends with one whole form, as tall as the screen or taller. A drawing sheet keeps a wide margin on the left, where it is bound. */
	.sheet {
		--rim: clamp(0.6rem, 1.6vw, 1.75rem);
		position: relative;
		display: grid;
		min-height: 100svh;
		padding: 5rem var(--rim) var(--rim) var(--edge);
		/* On a very large screen all this small print grows with it. */
		font-size: max(1em, 0.94vw);
		color: var(--ink);
		background: var(--paper);
		/* The workshop seldom ends on a whole pixel, and in Firefox its last row would show above the paper. The rail in it has a 5. */
		z-index: 6;
		box-shadow: 0 -1px var(--paper);
	}

	/* The lines between the fields are the ground showing through. */
	.frame,
	dl {
		display: grid;
		grid-template-columns: repeat(12, minmax(0, 1fr));
		gap: 1px;
	}

	.frame {
		--pad: clamp(1rem, 1.95vw, 2.25rem);
		grid-template-rows: auto auto 1fr;
		background: var(--ink);
		border: 2px solid var(--ink);
	}

	dl {
		grid-column: 1 / -1;
	}

	/* The title block at the foot: the table of changes, and beside it what is still to be signed. */
	.frame > :global(.revisions) {
		grid-column: span 7;
		order: 1;
	}

	.frame > :global(.block) {
		grid-column: span 5;
		order: 1;
	}

	dl > div {
		grid-column: span 3;
		padding: 0.55em 0.75em 0.85em var(--pad);
		background: var(--paper);
	}

	/* Two words for one field stay on one line on a small laptop too: their letters shrink a little. */
	.frame :global(:is(dt, h3)) {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 0 0.55em;
		font-size: min(0.8em, 1.17vw);
		color: var(--ink-soft);
	}

	/* The office's word for what the workshop calls something else. */
	.frame :global(small) {
		font-size: 0.9em;
		color: var(--ink-faint);
	}

	dd {
		margin-top: 0.3em;
	}

	h2 {
		margin: 0.1em 0 0 -0.04em;
		font-size: clamp(2.4rem, 4.5vw, 8rem);
		font-variation-settings: 'SHRP' 100;
	}

	dl > .part {
		grid-column: span 6;
	}

	dl > .awards {
		grid-column: span 4;
	}

	dl > .licences {
		grid-column: span 2;
	}

	/* Paper is as wide as a tablet, but Safari asks the window how wide it is. */
	@media (max-width: 70rem), print {
		.frame {
			grid-template-rows: auto auto auto 1fr;
		}

		.frame > :global(:is(.revisions, .block)) {
			grid-column: 1 / -1;
			order: 0;
		}

		.frame :global(:is(dt, h3)) {
			font-size: 0.8em;
		}

		dl > div:nth-child(n) {
			grid-column: span 6;
		}

		dl > .part:nth-child(n) {
			grid-column: span 12;
		}
	}

	/* A low laptop gets the jobs right under the name, or their lines would lie below the edge. */
	@media screen and (min-width: 70.01rem) and (max-height: 50rem) {
		.frame {
			grid-template-rows: auto auto auto 1fr;
		}

		.frame > :global(:is(.revisions, .block)) {
			grid-column: 1 / -1;
		}

		.frame > :global(.revisions) {
			order: 0;
		}
	}

	@media screen and (max-width: 40rem) {
		dl > div:nth-child(n) {
			grid-column: span 12;
		}
	}

	/* The whole CV on one page. Its width is no whole number of pixels, and without a margin the page would cut into the frame. */
	@media print {
		.sheet {
			min-height: 0;
			padding: 0 1px;
			font-size: 9.5pt;
			line-height: 1.4;
			break-inside: avoid;
		}

		/* Browsers leave backgrounds out on paper, and the lines between the fields are one. */
		.frame,
		dl {
			--pad: 12pt;
			gap: 2px;
			print-color-adjust: exact;
		}

		dl > div {
			padding-block: 0.5em 0.75em;
		}

		h2 {
			font-size: 28pt;
		}
	}
</style>
