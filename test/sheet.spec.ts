import { expect, test, type Page } from '@playwright/test';
import { en } from '../src/lib/text/en.ts';
import { ru } from '../src/lib/text/ru.ts';
import { go, open, shown } from './steps.ts';

/** The sheet fills the screen from its upper edge on. */
const opened = (page: Page) => expect.poll(() => page.locator('#sheet').evaluate((sheet) => Math.abs(sheet.getBoundingClientRect().top))).toBeLessThan(2);

for (const [path, words, newest] of [
	['/', en, 'G'],
	['/ru/', ru, '7']
] as const)
	test(`one press on the first screen leads to the drawing, with every job on it: ${path}`, async ({ page }) => {
		await open(page, path);
		await page.locator('.story a').click();
		await expect(page).toHaveURL(/#sheet$/);
		await opened(page);
		const lines = page.getByRole('table', { name: words.revisions.name }).getByRole('row');
		await expect(lines).toHaveCount(1 + words.work.jobs.length);
		const { when, company, role } = words.work.jobs.at(-1)!;
		await expect(lines.nth(1).locator('td, th')).toHaveText([newest, when, company, role]);
	});

test('the drawing has an address of its own, and each of its changes leads to the cut', async ({ page }) => {
	await open(page, '/#sheet');
	await opened(page);
	// The whole line is the link, not only the name in it.
	await page.getByRole('row', { name: 'Levare' }).click({ position: { x: 8, y: 8 } });
	await shown(page, 'levare');
	await expect(page.locator('[data-stop=levare] .words')).toBeInViewport();
});

for (const path of ['/', '/ru/'])
	test(`the whole drawing fits on a laptop, and a line of its fields runs on through the table: ${path}`, async ({ page, isMobile }) => {
		test.skip(isMobile, 'A phone shows it piece by piece.');
		await open(page, `${path}#sheet`);
		await opened(page);
		const { over, aside } = await page.locator('#sheet').evaluate((sheet) => {
			const left = (selector: string) => sheet.querySelector(selector)!.getBoundingClientRect().left;
			return { over: sheet.getBoundingClientRect().height - innerHeight, aside: left('td ~ .company') - left('.awards') };
		});
		expect(over).toBeLessThan(1);
		expect(Math.abs(aside)).toBeLessThan(2);
	});

// In these windows the workshop above the paper does not end on a whole pixel.
for (const [width, height] of [
	[1280, 720],
	[1512, 861],
	[1512, 945]
] as const)
	test(`the paper reaches the very edge of the window: ${width}x${height}`, async ({ page, isMobile }) => {
		test.skip(isMobile, 'It has only one size.');
		await page.setViewportSize({ width, height });
		await open(page);
		await go(page, 'part');
		await shown(page, 'part');
		await go(page, 'sheet');
		await opened(page);
		const row = (y: number) => page.screenshot({ clip: { x: 0, y, width, height: 1 } });
		expect((await row(0)).equals(await row(1))).toBe(true);
	});

for (const [path, words] of [
	['/', en],
	['/ru/', ru]
] as const)
	test(`a low laptop shows every job as soon as the drawing is there: ${path}`, async ({ page, isMobile }) => {
		test.skip(isMobile, 'A phone shows it piece by piece.');
		await page.setViewportSize({ width: 1280, height: 720 });
		await open(page, `${path}#sheet`);
		await opened(page);
		await expect(page.getByRole('table', { name: words.revisions.name }).getByRole('row').last()).toBeInViewport({ ratio: 1 });
	});

test('every word on the paper stands out from it', async ({ page }) => {
	await open(page, '/#sheet');
	const faint = await page.locator('.sheet').evaluate((sheet) => {
		const light = (color: string) => {
			const [r, g, b] = color.match(/[\d.]+/g)!.map((part) => Number(part) / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
			return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! + 0.05;
		};
		const paper = light(getComputedStyle(sheet).backgroundColor);
		return [...sheet.querySelectorAll<HTMLElement>('dt, dd, h2, h3, small, th, td, label, .head p, a:not(.steel)')]
			.map((word) => [word.innerText, paper / light(getComputedStyle(word).color)] as const)
			.filter(([, contrast]) => contrast < 4.5);
	});
	expect(faint).toEqual([]);
});

test('the last empty field of the form signs the mail', async ({ page }) => {
	await open(page);
	const field = page.getByLabel('Approved by');
	const mail = page.locator('#contact').getByRole('link', { name: 'Email me' });
	await expect(mail).toHaveAttribute('href', 'mailto:gvinok@duck.com');
	await field.fill('Anna Petrova & Co');
	await expect(mail).toHaveAttribute('href', 'mailto:gvinok@duck.com?subject=Approved%20by%3A%20Anna%20Petrova%20%26%20Co');
	await field.fill('  ');
	await expect(mail).toHaveAttribute('href', 'mailto:gvinok@duck.com');
	// Some tools send half an emoji. It must not take the page down.
	await field.evaluate((input: HTMLInputElement) => {
		input.value = 'Anna \ud83d';
		input.dispatchEvent(new Event('input', { bubbles: true }));
	});
	await expect(mail).toHaveAttribute('href', 'mailto:gvinok@duck.com?subject=Approved%20by%3A%20Anna');
});

test('from the bar, the link to the form scrolls on, for both lie on the same paper', async ({ page }) => {
	await open(page);
	await go(page, 'drawing');
	await shown(page, 'drawing');
	// The first is the header itself. While the paper passes over it, there is another one printed on that.
	await expect(page.locator('header').first()).toHaveClass(/ink/);
	const places = await page.evaluate(async () => {
		document.querySelector<HTMLAnchorElement>('header a[href="#contact"]')!.click();
		const seen = new Set<number>();
		for (let frame = 0; frame < 45; frame++) {
			await new Promise(requestAnimationFrame);
			seen.add(Math.round(scrollY));
		}
		return seen.size;
	});
	// A jump would only know its two ends.
	expect(places).toBeGreaterThan(3);
	await expect(page).toHaveURL(/#contact$/);
	await expect(page.getByLabel('Approved by')).toBeInViewport();
});

test('the back button leads from the form to where the visitor was, and forward again', async ({ page }) => {
	await open(page);
	await go(page, 'veltos');
	const before = page.locator('[data-stop=veltos] .words');
	const field = page.getByLabel('Approved by');
	await expect(before).toBeInViewport();
	await page.locator('header').first().getByRole('link', { name: 'Contact' }).click();
	await expect(field).toBeInViewport();
	await expect(before).not.toBeInViewport();
	await page.goBack();
	await expect(before).toBeInViewport();
	await page.goForward();
	await expect(field).toBeInViewport();
});
