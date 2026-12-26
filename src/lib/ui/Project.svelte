<script lang="ts">
	import type { Project } from '#lib/text/words.ts';
	let { project, tools }: { project: Project; tools: string } = $props();
</script>

<article class="words">
	<h3>{project.name}</h3>
	<p class="when">{project.when}</p>
	<p class="about">{project.about}</p>
	<ul role="list">
		{#each project.points as point (point)}
			<li>{point}</li>
		{/each}
	</ul>
	<p class="tools"><span>{tools}</span> {project.tools}</p>
	{#if project.link}
		<a class="plain" href={project.link.href} rel="noopener">{project.link.label}</a>
	{/if}
</article>

<style>
	article {
		max-width: 38rem;
	}

	@media (min-width: 60.01rem) {
		article {
			max-width: min(38rem, 46vw);
		}
	}

	h3 {
		font-size: clamp(2.1rem, min(4.6vw, 8svh), 5.25rem);
		font-variation-settings: 'SHRP' calc(var(--cut, 1) * 100);
		margin-left: -0.04em;
	}

	.when {
		margin-top: 0.75rem;
		color: var(--chalk-soft);
	}

	.about {
		margin-top: 1rem;
		font-size: 1.25em;
		font-weight: 500;
		line-height: 1.35;
	}

	ul {
		display: grid;
		gap: 0.6rem;
		margin-top: 1rem;
	}

	.tools {
		margin-top: 1rem;
		color: var(--chalk-soft);
	}

	.tools span {
		color: var(--chalk);
		font-weight: 600;
	}

	@media (max-width: 60rem), (max-height: 44rem) {
		.when {
			margin-top: 0.35rem;
		}

		.about,
		ul,
		.tools {
			margin-top: 0.6rem;
		}

		.about {
			font-size: 1.1em;
		}

		ul {
			gap: 0.4rem;
		}
	}

	/* Small windows that are wider than high: longer texts would run up behind the header, and in a narrow one lie on the object. */
	@media (min-height: 34.01rem) and (max-height: 44rem) and (orientation: landscape) {
		article {
			font-size: 0.9375rem;
			line-height: 1.42;
		}
	}

	@media (min-height: 34.01rem) and (max-width: 60rem) and (orientation: landscape) {
		article {
			max-width: 46vw;
			font-size: 0.875rem;
			line-height: 1.42;
		}
	}

	@media (max-height: 34rem) and (orientation: landscape) {
		article {
			max-width: 66%;
		}

		h3 {
			font-size: 1.7rem;
		}

		.when {
			margin-top: 0.2rem;
		}

		.about {
			font-size: 1.12em;
		}

		ul {
			gap: 0.2rem;
		}

		.plain {
			min-height: 2.75rem;
		}

		.about,
		ul,
		.tools {
			margin-top: 0.4rem;
		}
	}

	@media (max-width: 45rem) and (max-height: 34rem) and (orientation: landscape) {
		article {
			max-width: 72%;
			font-size: 0.75rem;
			line-height: 1.32;
		}
	}
</style>
