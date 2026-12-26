import { expect, test } from '@playwright/test';
import { go, open } from './steps.ts';

/** The header is this much taller than its letters, so words may reach into it a little. */
const HEADER_AIR = 20;
/** Nearer than this, two texts read as one. */
const APART = 12;

const SIZES = [
	[320, 568],
	[344, 760],
	[360, 640],
	[360, 740],
	[360, 800],
	[390, 844],
	[430, 932],
	[667, 375],
	[844, 390],
	[932, 430],
	[768, 1024],
	[820, 1180],
	[768, 729],
	[841, 620],
	[960, 600],
	[960, 950],
	[1024, 700],
	[1024, 768],
	[1200, 633],
	[1280, 585],
	[1366, 633],
	[1440, 720],
	[1536, 729],
	[1280, 720],
	[1366, 768],
	[1440, 900],
	[1920, 1080],
	[2560, 1440]
] as const;

for (const path of ['/', '/ru/'])
	test(`words fit on every screen: ${path}`, async ({ page, browserName, isMobile }) => {
		test.skip(isMobile || browserName !== 'chromium', 'layout is the same in every engine, one is enough');
		await open(page, path);
		const wrong: string[] = [];
		for (const [width, height] of SIZES) {
			await page.setViewportSize({ width, height });
			await page.waitForTimeout(120);
			const found = await page.evaluate((HEADER_AIR) => {
				const header = document.querySelector('header')!.getBoundingClientRect().height;
				const stops = [...document.querySelectorAll<HTMLElement>('.stop')].flatMap((stop) => {
					const words = stop.querySelector<HTMLElement>('.words')!;
					// A panel taller than the screen rests on its last line, so its first one stands higher.
					const lifted = parseFloat(getComputedStyle(stop.querySelector('.panel')!).top) || 0;
					const over = Math.round(header - HEADER_AIR - words.offsetTop - lifted);
					const under = Math.round(words.offsetTop + words.offsetHeight - innerHeight);
					return over > 0 || under > 0 ? [`${stop.dataset['stop']} ${over > 0 ? `${over}px behind the header` : `${under}px below the screen`}`] : [];
				});
				const field = document.querySelector<HTMLInputElement>('.sheet input')!;
				field.value = field.placeholder;
				const cut = [field, ...document.querySelectorAll<HTMLElement>('.sheet :is(dl > div, tbody > tr > *, .row)')].filter((box) => box.scrollWidth > box.clientWidth).map((box) => `${box.id || box.className} is cut off`);
				field.value = '';
				const wide = document.documentElement.scrollWidth - innerWidth;
				return [...stops, ...cut, ...(wide > 0 ? [`page ${wide}px too wide`] : [])];
			}, HEADER_AIR);
			wrong.push(...found.map((text) => `${width}x${height}: ${text}`));
		}
		expect(wrong).toEqual([]);
	});

for (const path of ['/', '/ru/'])
	test(`the words around the finished shaft keep away from each other: ${path}`, async ({ page, browserName, isMobile }) => {
		test.skip(isMobile || browserName !== 'chromium', 'layout is the same in every engine, one is enough');
		test.slow();
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await open(page, path);
		const near: string[] = [];
		for (const [width, height] of [...SIZES, [568, 320], [667, 265], [960, 680]] as const) {
			await page.setViewportSize({ width, height });
			await page.waitForTimeout(150);
			await go(page, 'part');
			await page.waitForTimeout(350);
			const [words, title, labels, edge, line] = await page.locator('[data-stop=part]').evaluate((stop) => {
				/** Every line of text in an element. A line is taller than its letters by `air` at both ends. */
				const lines = (element: Element, air = 0) => {
					const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
					const found: DOMRect[] = [];
					while (walker.nextNode()) {
						const range = document.createRange();
						range.selectNodeContents(walker.currentNode);
						found.push(...[...range.getClientRects()].filter((box) => box.width && box.height).map((box) => new DOMRect(box.x, box.y + box.height * air, box.width, box.height * (1 - 2 * air))));
					}
					return found;
				};
				const gap = (some: DOMRect[], others: DOMRect[]) => Math.min(...some.flatMap((a) => others.map((b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom))));
				const labels = [...stop.querySelectorAll('li a')].map((label) => lines(label, 0.1));
				const all = labels.flat();
				return [
					gap([...stop.querySelectorAll('.words :is(p, a, button)')].flatMap((words) => lines(words)), all),
					gap(lines(stop.querySelector('h2')!, 0.2), all),
					Math.min(...labels.flatMap((one, i) => labels.slice(i + 1).map((other) => gap(one, other)))),
					Math.min(...all.flatMap(({ left, right }) => [left, innerWidth - right])),
					Math.min(...[...stop.querySelectorAll('svg path')].map((path, i) => gap(labels[i]!, [path.getBoundingClientRect()])))
				].map(Math.round) as [number, number, number, number, number];
			});
			if (words < APART || title < 8 || labels < 8 || edge < 8 || line < 2) near.push(`${width}x${height}: text ${words}px, title ${title}px, each other ${labels}px, edge ${edge}px, own line ${line}px`);
		}
		expect(near).toEqual([]);
	});
