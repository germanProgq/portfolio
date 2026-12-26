<script lang="ts">
	import { asset } from '$app/paths';
	import { links, type Words } from '#lib/text/words.ts';

	let { words }: { words: Words['block'] } = $props();

	let name = $state('');
	let send: HTMLAnchorElement;
	/** Half an emoji, as some tools send it, cannot be written into a link. */
	const signed = $derived(name.replace(/\p{Cs}/gu, '').trim());
	const mail = $derived(signed ? `${links.mail}?subject=${encodeURIComponent(`${words.approved}: ${signed}`)}` : links.mail);
</script>

<!-- Every field of the form is filled in, except this one. -->
<div class="block" id="contact">
	<h2 class="unseen">{words.title}</h2>
	<div class="head">
		<label for="approved">{words.approved}</label>
		<p>{signed ? words.after : words.before}</p>
	</div>
	<input
		id="approved"
		class="lettering"
		placeholder={words.empty}
		autocomplete="name"
		enterkeyhint="send"
		maxlength="60"
		style:--letters={(name || words.empty).length}
		bind:value={name}
		onkeydown={(event) => event.key === 'Enter' && !event.isComposing && send.click()}
	/>
	<div class="row">
		<a class="steel black" href={mail} bind:this={send}>{words.mail}</a>
		<a class="plain" href={asset(links.cv)} download>{words.cv}</a>
		<ul role="list" aria-label={words.elsewhere}>
			<li><a class="plain" href={mail}>{links.address}</a></li>
			<li><a class="plain" href={links.linkedin} rel="me noopener">LinkedIn</a></li>
			<li><a class="plain" href={links.github} rel="me noopener">GitHub</a></li>
		</ul>
	</div>
</div>

<style>
	/* So many letters fit at full size. More of them are written smaller. */
	.block {
		--large: min(6.9vw, 17svh);
		--room: 9;
		display: grid;
		grid-template-rows: auto 1fr auto;
		padding: 0.55em var(--pad) 0.85em;
		scroll-margin-top: 5rem;
		background: var(--paper);
	}

	@media (max-width: 70rem), print {
		.block {
			--large: min(max(9vw, min(11.2vw, 3rem)), 17svh);
			--room: 13;
		}
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: 0 1.75em;
		font-size: 0.8em;
		color: var(--ink-soft);
	}

	/* Forms are signed in blue. A long name is written smaller, on the same line. Slanted letters reach out of their box on the left, so it begins further out than they do. */
	input {
		--fit: min(1, var(--room) / var(--letters));
		align-self: end;
		width: calc(100% + 0.25em);
		height: calc(var(--large) * 1.2);
		margin-left: -0.25em;
		padding: calc(var(--large) * 0.7 * (1 - var(--fit))) 0 0;
		border: 0;
		background: none;
		font-size: calc(var(--large) * var(--fit));
		letter-spacing: -0.03em;
		text-indent: 0.18em;
		color: var(--blue);
	}

	input::placeholder {
		color: inherit;
		opacity: 1;
	}

	input:focus {
		outline: none;
	}

	.row {
		--between: clamp(0.75em, 3.9vw, 1.75em);
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.5em var(--between);
		padding-top: 1em;
		border-top: 2px solid var(--ink);
	}

	input:focus + .row {
		border-color: var(--blue);
		box-shadow: 0 -2px var(--blue);
	}

	.steel {
		padding-inline: clamp(1rem, 5vw, 1.6rem);
	}

	/* Its letters keep the margin at the foot, not the taller boxes around them that a finger needs. */
	ul {
		display: flex;
		flex: 1 0 100%;
		flex-wrap: wrap;
		gap: 0 var(--between);
		margin-bottom: -0.6em;
	}

	@media (hover: hover) {
		.plain:hover {
			text-decoration-color: var(--violet);
		}
	}

	.block :focus-visible {
		outline-color: var(--blue);
	}

	/* Paper has no buttons and no links, and there the field is really empty: it can be signed with a pen. */
	@media print {
		.block {
			--large: 32pt;
		}

		.row > a {
			display: none;
		}

		.plain {
			display: inline;
			text-decoration: none;
		}

		ul {
			margin: 0;
		}

		[rel]::after {
			content: ': ' attr(href);
		}

		input::placeholder {
			color: transparent;
		}
	}
</style>
