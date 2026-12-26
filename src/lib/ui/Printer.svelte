<script lang="ts">
	import { drop, feed, stand } from '#lib/receipt/moves.ts';
	import { tally } from '#lib/receipt/tally.ts';
	import type { Lang, Words } from '#lib/text/words.ts';

	let { words, lang, radii, onsound }: { words: Words['turn']; lang: Lang; radii: () => Float32Array; onsound: (name: 'print' | 'tear') => void } = $props();

	/** Room left free at the top of the screen, for the header, in pixels. */
	const HEADER = 60;
	/** Narrower than this, in pixels, nobody could read it. */
	const LEAST = 160;
	/** The page may move this far, in pixels, before the slip comes off. */
	const SLACK = 24;

	let way: HTMLElement;
	let printing = $state(false);
	/** Nothing sticks out of the slot. */
	let torn = $state(true);
	let said = $state('');
	/** Where the page stood when the slip came out. */
	let y = 0;

	const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** Whatever sticks out of the slot comes off, printed to the end or not. */
	const tear = () => {
		const slip = way.firstElementChild;
		if (slip instanceof HTMLElement) {
			torn = true;
			onsound('tear');
			void drop(slip, way.getBoundingClientRect(), calm());
		}
	};

	/** Whatever the visitor does next tears a finished slip off. */
	const next = () => {
		if (!printing) tear();
	};

	/** Gives time to read the slip, and as much of it as somebody wants who points at it. */
	const show = (slip: HTMLElement) => {
		const rest = stand(slip, calm());
		slip.onpointerenter = () => rest.pause();
		slip.onpointerleave = () => rest.play();
		if (slip.matches(':hover')) rest.pause();
		rest.onfinish = () => slip.parentElement === way && tear();
	};

	/** The whole slip fits between the slot and the header, if that does not make it too small to read. */
	const fit = (slip: HTMLCanvasElement) => {
		const slot = way.getBoundingClientRect();
		const whole = ((slot.bottom - HEADER) * slip.width) / slip.height;
		return Math.floor(Math.min(slot.width, Math.max(LEAST, whole)));
	};

	const save = (file: Blob) => {
		const link = document.createElement('a');
		link.href = URL.createObjectURL(file);
		link.download = words.slip.file;
		link.click();
		setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
	};

	const press = async () => {
		if (printing) return;
		tear();
		printing = true;
		said = '';
		try {
			const { aloud, print, smaller } = await import('#lib/receipt/print.ts');
			const sum = tally(radii());
			const whole = await print(words.slip, lang, sum, new Date());
			const file = new Promise<Blob | null>((done) => whole.toBlob(done));
			const wide = fit(whole);
			// Hidden meanwhile, the slot has no width at all, but the file is still wanted.
			const slip = smaller(whole, Math.max(1, Math.round(wide * devicePixelRatio)));
			slip.style.width = `${wide}px`;
			way.replaceChildren(slip);
			torn = false;
			y = scrollY;
			onsound('print');
			if (!calm()) await feed(slip).finished;
			const made = await file;
			if (!made) throw new Error('This browser could not turn the receipt into a picture.');
			save(made);
			said = `${words.saved} ${aloud(words.slip, lang, sum)}`;
			if (!torn) show(slip);
		} catch (error) {
			console.error('The receipt could not be printed.', error);
			tear();
		} finally {
			printing = false;
		}
	};
</script>

<svelte:window onscroll={() => Math.abs(scrollY - y) > SLACK && tear()} onkeydown={(event) => event.key === 'Escape' && next()} />
<svelte:document onpointerdown={(event) => event.button === 0 && next()} onclick={next} />

<div class={['printer', { torn }]}>
	<div class="way" aria-hidden="true" bind:this={way}></div>
	<button class="steel black" aria-disabled={printing} onclick={press}>{words.receipt}</button>
	<p class="unseen" role="status">{said}</p>
</div>

<style>
	.printer {
		position: relative;
		/* Taller screens have room for a longer slip, so the printer is wider there. */
		width: clamp(12.5rem, 26svh, 22rem);
	}

	/* The paper comes out of the slot along the upper edge of the button, and nothing of it shows below that. */
	.way {
		position: absolute;
		inset: auto 0 calc(100% - 1px);
		height: 100vh;
		overflow: clip;
		pointer-events: none;
	}

	.way > :global(canvas) {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		margin-inline: auto;
		translate: 0 2.4%;
		transform-origin: 0 100%;
		pointer-events: auto;
		cursor: pointer;
	}

	/* The edge of the next slip, still inside. */
	.way::after {
		content: '';
		position: absolute;
		inset: auto 4% 0;
		height: 14px;
		background:
			conic-gradient(from 135deg at top, #f8f9f8 90deg, transparent 0) 50% 0 / 6px 3px repeat-x,
			linear-gradient(#f8f9f8, #dfe2df) 0 100% / 100% calc(100% - 3px) no-repeat;
		filter: drop-shadow(0 1px 3px rgb(14 21 18 / 0.4));
		translate: 0 110%;
		transition: translate 0.16s;
	}

	/* It looks out when somebody is interested. A finger that has tapped is not: it would stay out for good. */
	.torn:has(:focus-visible) .way::after {
		translate: 0 0;
	}

	@media (hover: hover) {
		.torn:hover .way::after {
			translate: 0 0;
		}
	}

	.printer:not(.torn) .way::after {
		display: none;
	}

	button {
		position: relative;
		width: 100%;
		padding-inline: 0.75rem;
		border-radius: 0 0 4px 4px;
	}

	/* The bar with the teeth that every till printer has. */
	button::before {
		content: '';
		position: absolute;
		inset: -7px 0 auto;
		height: 9px;
		background:
			conic-gradient(from 135deg at top, #9aa49e 90deg, transparent 0) 50% 0 / 8px 4px repeat-x,
			linear-gradient(#9aa49e, #5f6a64 60%, #2a3430) 0 100% / 100% calc(100% - 4px) no-repeat;
	}
</style>
