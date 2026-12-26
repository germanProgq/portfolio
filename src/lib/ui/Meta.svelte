<script lang="ts">
	import geologica from '@fontsource-variable/geologica/files/geologica-latin-full-normal.woff2?url';
	import cyrillic from '@fontsource-variable/geologica/files/geologica-cyrillic-full-normal.woff2?url';
	import '@fontsource-variable/geologica/full.css';
	import '#lib/theme.css';
	import type { Words } from '#lib/text/words.ts';

	let { words }: { words: Words } = $props();

	/** Links for search engines and share cards must name the domain, which is only known when the site is built for it. */
	const site = import.meta.env.VITE_SITE ?? '';
	const path = $derived(words.lang === 'ru' ? '/ru/' : '/');

	// The server writes this into the page, but switching language does not load a new page.
	$effect(() => {
		document.documentElement.lang = words.lang;
	});
</script>

<svelte:head>
	<title>{words.title}</title>
	<meta name="description" content={words.description} />
	<meta property="og:type" content="profile" />
	<meta property="og:title" content={words.title} />
	<meta property="og:description" content={words.description} />
	{#if site}
		<link rel="canonical" href="{site}{path}" />
		<link rel="alternate" hreflang="en" href="{site}/" />
		<link rel="alternate" hreflang="ru" href="{site}/ru/" />
		<meta property="og:url" content="{site}{path}" />
		<meta property="og:image" content="{site}/card.jpg" />
		<meta name="twitter:card" content="summary_large_image" />
	{/if}
	<link rel="preload" as="font" type="font/woff2" crossorigin="anonymous" href={words.lang === 'ru' ? cyrillic : geologica} />
</svelte:head>
