<script lang="ts">
	import { overview } from '#lib/lathe/director.ts';
	import { page } from './page.svelte.ts';

	/** `made` names the jobs that stand in the light, for those who cannot see it. */
	let { name, tools, made, onswitch }: { name: string; tools: string[]; made: string; onswitch: () => void } = $props();

	const press = (event: MouseEvent & { currentTarget: HTMLButtonElement }, tool: string) => {
		// Or the space bar, meant to scroll on, would switch the light back. Whoever came here by keyboard stays here.
		if (event.detail) event.currentTarget.blur();
		page.tool = page.tool === tool ? '' : tool;
		onswitch();
	};

	/** Once the shaft is gone, these keys are for the page again, not for a button nobody can see. And a key held down presses once. */
	const key = (event: KeyboardEvent & { currentTarget: HTMLButtonElement }) => {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		if (page.stop !== overview) event.currentTarget.blur();
		else if (event.repeat && event.key === 'Enter') event.preventDefault();
	};
</script>

<div class="with" role="group" aria-labelledby="with">
	<p id="with">{name}</p>
	<div class={{ chosen: page.tool }}>
		{#each tools as tool (tool)}
			<button type="button" aria-pressed={page.tool === tool} onclick={(event) => press(event, tool)} onkeydown={key}>{tool}</button>
		{/each}
	</div>
	<p class="unseen" role="status">{made}</p>
</div>

<style>
	.with,
	div {
		display: flex;
		align-items: baseline;
	}

	/* Where the words do not fit beside the heading, they go under it, all together. */
	.with {
		position: relative;
		--air: 0.55rem;
		flex-wrap: wrap;
		column-gap: calc(0.5rem + var(--air));
	}

	.with > div {
		margin-inline: calc(-1 * var(--air));
	}

	#with {
		color: var(--chalk-soft);
		font-size: max(0.8125rem, 0.875em);
	}

	/* As tall as a fingertip, without pushing the lines around it apart. */
	button {
		min-width: 2.75rem;
		min-height: 2.75rem;
		margin-block: -0.55rem;
		padding-inline: var(--air);
		font-size: 1.125em;
		font-weight: 600;
		text-decoration: underline 1px rgb(238 241 230 / 0.5);
		text-underline-offset: 0.3em;
		transition:
			color 0.3s,
			text-decoration 0.3s;
	}

	button:focus-visible {
		outline-offset: -0.3rem;
	}

	.chosen button {
		color: var(--chalk-soft);
	}

	button[aria-pressed='true'] {
		color: var(--chalk);
		text-decoration: underline 4px var(--straw);
	}

	@media (hover: hover) {
		button:hover {
			color: var(--straw);
		}
	}
</style>
