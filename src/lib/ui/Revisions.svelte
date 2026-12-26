<script lang="ts">
	import type { Job, Words } from '#lib/text/words.ts';

	let { words, jobs }: { words: Words['revisions']; jobs: Job[] } = $props();
	/** Changes are entered from the bottom line up, so the latest one stands on top. */
	const changes = $derived(jobs.map((job, i) => ({ ...job, mark: words.marks[i] })).reverse());
</script>

<!-- Every drawing carries a table of its changes, with the heads at its foot because it grows upwards. Here each job is a change to the man. -->
<div class="revisions">
	<h3 id="revisions">{words.name} <small>{words.office}</small></h3>
	<!-- svelte-ignore a11y_no_redundant_roles (laid out as a grid, not every browser would still call it a table) -->
	<table role="table" aria-labelledby="revisions">
		<thead role="rowgroup">
			<tr role="row">
				{#each Object.entries(words.heads) as [column, head] (column)}<th role="columnheader" scope="col" class={column}>{head}</th>{/each}
			</tr>
		</thead>
		<tbody role="rowgroup">
			{#each changes as { id, mark, when, company, role } (id)}
				<tr role="row">
					<td role="cell" class="mark">{mark}</td>
					<td role="cell" class="when">{when}</td>
					<th role="rowheader" scope="row" class="company"><a href="#{id}">{company}</a></th>
					<td role="cell" class="role">{role}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	.revisions {
		--widest: 1.06vw;
		--mark: calc(var(--pad) + 2.6em);
		position: relative;
		display: flex;
		flex-direction: column;
		background: var(--paper);
	}

	/* Russian words are longer. */
	.revisions:lang(ru) {
		--widest: 0.9vw;
		--mark: calc(var(--pad) + 2.9em);
	}

	h3 {
		padding: 0.69em var(--pad) 0.65em;
		font-weight: 400;
		line-height: 1.5;
		letter-spacing: normal;
	}

	/* The columns are as wide as their words, in either language. The role gets what is left. In a tall field the lines spread out, and the letters grow. */
	table {
		display: grid;
		flex: 1;
		grid-template-columns: repeat(3, auto) minmax(0, 1fr);
		font-size: clamp(0.75em, min(1.7vh, var(--widest)), 0.95em);
		line-height: 1.35;
	}

	/* Where there is room, the third column stands under the line between the fields above. */
	@media screen and (min-width: 73.75rem) {
		table {
			grid-template-columns: var(--mark) calc((100% + 1px) * 3 / 7 - 1px - var(--mark)) auto minmax(0, 1fr);
		}
	}

	@media screen and (min-width: 73.75rem) and (max-width: 88rem) {
		.revisions:lang(ru) table {
			grid-template-columns: repeat(3, auto) minmax(0, 1fr);
		}
	}

	/* On a low laptop it is as wide as the sheet. Where there is room, two of its lines stand under the ones between the fields. */
	@media screen and (min-width: 73.75rem) and (max-height: 50rem) {
		.revisions:lang(en) table,
		.revisions:lang(ru) table {
			grid-template-columns: repeat(3, auto) minmax(0, 1fr);
		}
	}

	@media screen and (min-width: 78rem) and (max-height: 50rem) {
		.revisions:lang(en) table,
		.revisions:lang(ru) table {
			--mark: calc(var(--pad) + 2.9em);
			grid-template-columns: var(--mark) calc((100% + 1px) / 4 - 1px - var(--mark)) calc((100% + 1px) / 4) minmax(0, 1fr);
			font-size: min(0.82em, 1.07vw);
		}
	}

	thead,
	tbody {
		display: contents;
	}

	/* The widths in figures are for browsers that cannot take over the ones of the table. */
	tr {
		position: relative;
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: 5em 17em 13.6em minmax(0, 1fr);
		grid-template-columns: subgrid;
		border-top: 1px solid rgb(28 38 34 / 0.32);
	}

	tr:first-child {
		border-color: var(--ink);
	}

	thead tr {
		order: 1;
		color: var(--ink-faint);
	}

	td,
	th {
		display: grid;
		align-content: center;
		padding: 0.33em 0.65em;
		border-left: 1px solid var(--ink);
		font-weight: 400;
		text-align: left;
		white-space: nowrap;
	}

	.mark {
		padding-left: var(--pad);
		border-left: 0;
	}

	.role {
		white-space: normal;
	}

	td:is(.mark, .when) {
		color: var(--ink-soft);
	}

	a {
		font-weight: 600;
		scroll-margin-top: 6rem;
	}

	/* The whole line is the link. */
	a::after {
		content: '';
		position: absolute;
		inset: 0;
	}

	@media (hover: hover) {
		tr:hover a {
			text-decoration-color: var(--violet);
			text-decoration-thickness: 3px;
		}
	}

	a:focus-visible {
		outline: none;
	}

	a:focus-visible::after {
		outline: 3px solid var(--blue);
		outline-offset: -2px;
	}

	@media (max-width: 70rem) {
		table {
			font-size: clamp(0.75em, 1.75vw, 0.9em);
		}
	}

	/* A finger needs taller lines. */
	@media screen and (pointer: coarse) {
		td,
		th {
			padding-block: 0.8em;
		}
	}

	/* On a phone the role stands under the company, and a date takes two lines. There the heads are only read aloud. */
	@media screen and (max-width: 40rem) {
		table {
			grid-template-columns: auto minmax(0, 1fr) min-content;
			font-size: 0.8em;
		}

		thead tr {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		tr {
			grid-template-columns: 3em minmax(0, 1fr) 10em;
			grid-template-columns: subgrid;
			grid-template-rows: auto 1fr;
		}

		td,
		th {
			align-content: start;
			padding-block: 0.45em;
			white-space: normal;
		}

		.mark,
		.when {
			grid-row: 1 / span 2;
		}

		.when {
			grid-column: 3;
		}

		.company {
			grid-area: 1 / 2;
			padding-bottom: 0;
		}

		.role {
			grid-area: 2 / 2;
			padding-top: 0;
		}
	}

	/* On paper the fields stand two in a line, and the role begins under the line between them. */
	@media print {
		table {
			grid-template-columns: repeat(3, auto) minmax(0, 50%);
			font-size: 0.82em;
		}

		td,
		th {
			padding-inline: 0.5em;
		}

		a {
			text-decoration: none;
		}
	}
</style>
