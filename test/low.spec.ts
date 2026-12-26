import { expect, test } from '@playwright/test';
import { open } from './steps.ts';

/** Phones on their side, with the browser's own bars taking their share. */
for (const [width, height] of [
	[568, 320],
	[740, 330],
	[852, 283],
	[667, 265]
] as const)
	test(`every word can be scrolled into view on ${width}x${height}`, async ({ page, browserName, isMobile }) => {
		test.skip(isMobile || browserName !== 'chromium', 'layout is the same in every engine, one is enough');
		await page.setViewportSize({ width, height });
		// Measured at rest, not while the words slide in.
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await open(page, '/ru/');
		const cut = await page.evaluate(async () => {
			const stops = [...document.querySelectorAll<HTMLElement>('.stop')];
			const best = new Map(stops.map((stop) => [stop.dataset['stop'], Infinity]));
			const end = document.querySelector('.sheet')!.getBoundingClientRect().top + scrollY - innerHeight;
			for (let y = 0; y < end; y += 40) {
				scrollTo(0, y);
				await new Promise(requestAnimationFrame);
				// The last words wait for their paper.
				const stop = document.querySelector<HTMLElement>('.stop.on');
				if (!stop) continue;
				const name = stop.dataset['stop'];
				best.set(name, Math.min(best.get(name)!, stop.querySelector('.words')!.getBoundingClientRect().bottom - innerHeight));
			}
			return [...best].filter(([, below]) => below > 0);
		});
		expect(cut).toEqual([]);
	});

test('at 400% zoom it becomes a plain page, and comes back when there is room', async ({ page }) => {
	await open(page);
	await page.setViewportSize({ width: 360, height: 225 });
	await expect(page.locator('html')).not.toHaveClass(/live/);
	await expect(page.getByRole('heading', { name: 'Milky', exact: true })).toHaveCSS('opacity', '1');
	expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
	await page.setViewportSize({ width: 1440, height: 900 });
	await expect(page.locator('html')).toHaveClass(/live/);
	await expect(page.locator('canvas')).toBeVisible();
});

for (const path of ['/', '/ru/'])
	test(`prints as one sheet of paper: ${path}`, async ({ page, browserName, isMobile }) => {
		await open(page, path);
		await page.emulateMedia({ media: 'print' });
		await expect(page.getByRole('row', { name: 'Positron' })).toBeVisible();
		await expect(page.locator('.reel')).toBeHidden();
		// The room on A4 and on Letter paper with wide margins, in the pixels of Safari, which prints them larger than others. It also goes by the width of the window, not of the paper.
		const paper = (width: number) => page.addStyleTag({ content: `.sheet { width: ${width}px }` });
		await paper(696);
		const aside = await page.locator('.sheet').evaluate((sheet) => sheet.querySelector('td.role')!.getBoundingClientRect().left - sheet.querySelector('.awards')!.getBoundingClientRect().left);
		expect(Math.abs(aside), 'one line runs through the fields and the table').toBeLessThan(2);
		await paper(675);
		const { high, cut } = await page.locator('.sheet').evaluate((sheet) => ({
			high: sheet.scrollHeight,
			cut: [...sheet.querySelectorAll<HTMLElement>('dl > div, tr > *, .row')].filter((box) => box.scrollWidth > box.clientWidth).map((box) => box.innerText)
		}));
		expect(cut).toEqual([]);
		expect(high).toBeLessThan(900);
		if (isMobile || browserName !== 'chromium') return;
		for (const format of ['A4', 'Letter']) {
			const pdf = await page.pdf({ format, margin: { top: '1cm', right: '1cm', bottom: '1cm', left: '1cm' } });
			expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g), format).toHaveLength(1);
		}
	});
