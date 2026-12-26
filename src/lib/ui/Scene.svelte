<script lang="ts">
	import { onMount, tick, type Snippet } from 'svelte';
	import { asset } from '$app/paths';
	import { firstPart } from '#lib/lathe/director.ts';
	import type { Bench } from '#lib/lathe/hand.ts';
	import { perform } from '#lib/lathe/loop.ts';
	import { lathe, type Sound } from '#lib/lathe/sound.ts';
	import type { Moment, Stage } from '#lib/lathe/stage.ts';
	import { page } from './page.svelte.ts';
	import { isPast, measure, placeAt, wordsAt } from './scroll.ts';

	let {
		sections,
		hand,
		lit,
		onframe,
		children
	}: { sections: () => HTMLElement[]; hand: Bench; lit: string[] | undefined; onframe: (stage: Stage, moment: Moment, now: number, delta: number) => void; children: Snippet } = $props();

	/** Projects have their words beside the object, everything else has them underneath. */
	const beside = $derived(page.stop >= firstPart);

	let canvas: HTMLCanvasElement;
	let sound: Sound | undefined;

	/** For single sounds: the receipt printer at work, the receipt being torn off, and the switch of the lamps. */
	export const play: Sound['play'] = (name) => sound?.play(name);

	/** Milliseconds a graphics card may stay away before the page goes on without it, counted while somebody looks: phones take it from a page in the background. */
	const AWAY = 5000;
	const onplace = (place: Partial<typeof page>) => Object.assign(page, place, place.stop !== page.stop && { from: page.stop, tool: '' });

	onMount(() => {
		document.documentElement.dataset.started = 'yes';
		if (!document.documentElement.classList.contains('live')) return;
		const calm = matchMedia('(prefers-reduced-motion: reduce)');
		const roomy = matchMedia('(min-height: 240px)');
		const adapt = () => document.documentElement.classList.toggle('live', roomy.matches);
		roomy.addEventListener('change', adapt);
		let end = () => {};
		/** Which start counts. A graphics card can drop out and come back while the last one is still loading. */
		let run = 0;
		let late: ReturnType<typeof setTimeout> | undefined;

		/** Until the 3D has drawn its first frame nobody else says where the page is, and on a slow line that takes seconds. */
		const early = () => {
			if (page.ready) return;
			const track = measure(sections(), innerHeight);
			const stop = Math.floor(placeAt(scrollY, track));
			onplace({ stop, floor: wordsAt(sections())[stop] ?? 0, past: isPast(scrollY, track, innerHeight) });
		};
		addEventListener('scroll', early);
		// The stops are further down the page than this, and there only once everything is.
		void tick().then(early);

		const wait = () => {
			clearTimeout(late);
			if (!document.hidden) late = setTimeout(giveUp, AWAY);
		};
		const retire = () => {
			run += 1;
			clearTimeout(late);
			document.removeEventListener('visibilitychange', wait);
			end();
			end = () => {};
		};
		/** From here on nothing brings the 3D back, not even a bigger window. */
		const giveUp = () => {
			retire();
			roomy.removeEventListener('change', adapt);
			canvas.removeEventListener('webglcontextrestored', begin);
			canvas.removeEventListener('webglcontextlost', lost);
			canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
			removeEventListener('scroll', early);
			page.sound = page.ready = page.past = page.paper = false;
			// Without the 3D the page is still complete: text over a still picture. It is much shorter, so whoever is reading is taken along.
			const track = measure(sections(), innerHeight);
			const read = scrollY > track.end ? [] : sections().slice(0, Math.floor(placeAt(scrollY, track)) + 1);
			document.documentElement.classList.remove('live');
			read.findLast((stop) => stop.offsetHeight)?.scrollIntoView({ behavior: 'instant' });
		};
		const fail = (error: unknown) => {
			console.error('The 3D workshop does not run here, showing the plain page instead.', error);
			giveUp();
		};
		const begin = async () => {
			retire();
			const mine = run;
			try {
				const stop = await perform({
					canvas,
					sections: sections(),
					hand,
					sound: () => sound,
					still: () => calm.matches,
					lit: () => lit,
					onplace,
					onframe(stage, moment, now, delta) {
						page.ready = true;
						onframe(stage, moment, now, delta);
					},
					onfail: fail
				});
				if (mine === run) end = stop;
				else stop();
			} catch (error) {
				if (mine === run) fail(error);
			}
		};
		const lost = (event: Event) => {
			event.preventDefault();
			retire();
			page.ready = false;
			wait();
			document.addEventListener('visibilitychange', wait);
		};
		canvas.addEventListener('webglcontextlost', lost);
		canvas.addEventListener('webglcontextrestored', begin);
		void begin();

		return () => {
			retire();
			removeEventListener('scroll', early);
			roomy.removeEventListener('change', adapt);
			sound?.stop();
			page.sound = page.ready = false;
		};
	});

	$effect(() => {
		if (page.sound) sound = lathe(() => (page.sound = false));
		return () => {
			sound?.stop();
			sound = undefined;
		};
	});
</script>

<div class="screen" style:--floor={page.floor ? `${page.floor}px` : undefined}>
	<picture>
		<source media="(orientation: portrait)" srcset={asset('poster-tall.webp')} />
		<img src={asset('poster.webp')} alt="" fetchpriority="high" />
	</picture>
	<canvas bind:this={canvas} class={{ ready: page.ready }} aria-hidden="true"></canvas>
	<div class={['shade top', { off: page.paper }]}></div>
	<div class={['shade low', { off: page.paper || beside }]}></div>
	<div class={['shade side', { off: page.paper || !beside }]}></div>
	{@render children()}
</div>

<style>
	.screen {
		position: sticky;
		top: 0;
		height: 100vh;
		height: calc(var(--sight) + var(--rim));
		margin-bottom: -100vh;
		margin-bottom: calc(-1 * var(--sight) - var(--rim));
		clip-path: inset(calc(-1 * var(--rim)) 0 0);
		background: var(--enamel);
	}

	picture,
	canvas,
	.shade {
		position: absolute;
		inset: calc(-1 * var(--rim)) 0 0;
		width: 100%;
		height: calc(100% + var(--rim));
	}

	/* The still picture shows more than any screen. Its size and its place follow the camera's rule for the opening (poses.ts), so the live one lies exactly on it. */
	picture {
		overflow: hidden;
	}

	img {
		position: absolute;
		inset: calc(var(--rim) + 0.4 * var(--sight)) auto auto 48.5%;
		width: min(640 / 480 * 100%, 640 / 262 * var(--sight));
		height: auto;
		translate: -50% -50%;
	}

	canvas {
		opacity: 0;
		transition: opacity 0.18s;
	}

	canvas.ready {
		opacity: 1;
	}

	.shade {
		transition: opacity 0.5s;
	}

	.top {
		background: linear-gradient(rgb(14 21 18 / 0.7) var(--rim), transparent calc(7rem + var(--rim))) no-repeat;
	}

	/* The dark rises to just above the first line of the words, wherever that is on this screen. */
	@property --floor {
		syntax: '<length>';
		inherits: true;
		initial-value: 500px;
	}

	/* Until the page has been measured: about where the first words begin on most screens. */
	.screen {
		--floor: 66svh;
		transition: --floor 0.45s;
	}

	.low {
		background: linear-gradient(rgb(14 21 18 / 0) calc(var(--rim) + var(--floor) - 11rem), rgb(14 21 18 / 0.64) calc(var(--rim) + var(--floor) + 1rem), rgb(14 21 18 / 0.9));
	}

	.side {
		background: linear-gradient(to right, rgb(14 21 18 / 0.8), rgb(14 21 18 / 0.5) 38%, transparent 62%) no-repeat;
	}

	.shade.off {
		opacity: 0;
	}

	@media (orientation: portrait) {
		img {
			inset: calc(var(--rim) + 0.35 * var(--sight)) auto auto 55%;
			width: calc(264 / 320 * var(--sight));
		}

		.low,
		.side {
			background: linear-gradient(rgb(14 21 18 / 0) calc(var(--rim) + var(--floor) - 3.5rem), rgb(14 21 18 / 0.8) calc(var(--rim) + var(--floor) + 1rem), rgb(14 21 18 / 0.94));
		}
	}

	/* Every stop scrolls over the picture then, the projects too. */
	:global(html:not(.live)) .low {
		background: rgb(14 21 18 / 0.78);
		opacity: 1;
	}

	:global(html:not(.live)) canvas {
		display: none;
	}

	@media (max-width: 40rem) and (orientation: portrait) {
		.screen {
			--floor: 52svh;
		}
	}

	@media (max-height: 43.7rem) and (orientation: portrait) {
		img {
			top: calc(var(--rim) + 0.27 * var(--sight));
		}
	}

	@media (max-height: 34rem) and (orientation: landscape) {
		.screen {
			--floor: 46svh;
		}

		img {
			top: calc(var(--rim) + 0.35 * var(--sight));
			width: min(640 / 480 * 100%, 640 / 280 * var(--sight));
		}

		.low {
			background: linear-gradient(rgb(14 21 18 / 0) calc(var(--rim) + var(--floor) - 5rem), rgb(14 21 18 / 0.78) calc(var(--rim) + var(--floor) + 1rem), rgb(14 21 18 / 0.92));
		}
	}
</style>
