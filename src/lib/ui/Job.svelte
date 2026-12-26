<script lang="ts">
	import type { Job } from '#lib/text/words.ts';
	let { job }: { job: Job } = $props();
</script>

<div class="job words">
	<header>
		<h3>{job.company}</h3>
		<p class="role">{job.role}</p>
		<p class="when"><span>{job.when}</span> <span>{job.where}</span></p>
	</header>
	<ul role="list">
		{#each job.points as point (point)}
			<li>{point}</li>
		{/each}
	</ul>
</div>

<style>
	.job {
		display: grid;
		grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
		gap: 1.25rem clamp(2rem, 6vw, 7rem);
		align-items: end;
	}

	h3 {
		font-size: clamp(2.5rem, 5.6vw, 6.5rem);
		/* The letters get their sharp corners as the metal does. */
		font-variation-settings: 'SHRP' calc(var(--cut, 1) * 100);
		margin-left: -0.04em;
	}

	.role {
		margin-top: 0.9rem;
		font-weight: 600;
	}

	.when {
		display: flex;
		flex-wrap: wrap;
		gap: 0 1.25rem;
		color: var(--chalk-soft);
	}

	ul {
		display: grid;
		gap: 0.7rem;
		max-width: 44rem;
	}

	@media (max-width: 60rem) {
		.job {
			grid-template-columns: 1fr;
		}

		ul {
			gap: 0.55rem;
		}
	}

	@media (max-width: 60rem) and (orientation: portrait) {
		.job {
			gap: 0.9rem;
		}

		.role {
			margin-top: 0.4rem;
		}
	}

	@media (max-height: 34rem) and (orientation: landscape) {
		.job {
			grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
		}

		h3 {
			font-size: 1.9rem;
		}

		ul {
			gap: 0.3rem;
		}
	}

	@media (max-width: 22rem) {
		h3 {
			font-size: 1.7rem;
		}
	}
</style>
