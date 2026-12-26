import { expect, test, type Page } from '@playwright/test';
import { career } from '../src/lib/lathe/profile.ts';
import { go, open, shown } from './steps.ts';

const row = (page: Page) => page.locator('.with');
const tool = (page: Page, name: RegExp) => row(page).getByRole('button', { name });
const labels = (page: Page) => page.locator('[data-stop="part"] li');
/** The jobs whose labels can be seen. */
const seen = (page: Page) => labels(page).evaluateAll((all) => all.filter((label) => getComputedStyle(label).opacity === '1').map((label) => label.querySelector('b')!.textContent));

const begin = async (page: Page, path = '/') => {
	await open(page, path);
	await go(page, 'part');
	await shown(page, 'part');
	await expect.poll(async () => (await seen(page)).length).toBe(career.length);
};

/** The line of a label: where it ends on the metal, and where it begins. */
const line = async (page: Page, job: string) =>
	(await page.locator('[data-stop="part"] svg path').nth(career.findIndex(({ id }) => id === job)).getAttribute('d'))!.match(/-?[\d.]+/g)!.map(Number) as [number, number, number, number];

/** How bright a piece of the picture is, 0 to 255, column by column. */
const columns = async (page: Page, clip: { x: number; y: number; width: number; height: number }) => {
	const picture = await page.screenshot({ clip, scale: 'css' });
	return page.evaluate(async (data) => {
		const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))]));
		const { width, height } = image;
		const ctx = new OffscreenCanvas(width, height).getContext('2d')!;
		ctx.drawImage(image, 0, 0);
		const { data: pixels } = ctx.getImageData(0, 0, width, height);
		return Array.from({ length: width }, (_, x) => Array.from({ length: height }, (_, y) => pixels[(y * width + x) * 4 + 1]!).reduce((sum, value) => sum + value) / height);
	}, picture.toString('base64'));
};

/** How bright a cut is: a small piece of its metal, well inside of where the line of its label ends. At the edge the workshop shows between the rings. */
const light = async (page: Page, job: string) => {
	const [x, y, toX, toY] = await line(page, job);
	const [right, down] = [Math.sign(x - toX) * 30, Math.sign(y - toY) * 30];
	const levels = await columns(page, { x: x + right - 6, y: y + down - 6, width: 12, height: 12 });
	return levels.reduce((sum, level) => sum + level) / levels.length;
};

test('a tool leaves its cuts in the light, and the lamps over the others go out', async ({ page, isMobile }) => {
	await begin(page);
	const [levare, ayuniqa] = [await light(page, 'levare'), await light(page, 'ayuniqa')];

	await tool(page, /Rust/).click();
	await expect(tool(page, /Rust/)).toHaveAttribute('aria-pressed', 'true');
	await expect(row(page).getByRole('status')).toHaveText('Ayuniqa, Crypto market maker, Positron');
	await expect.poll(() => seen(page)).toEqual(['Ayuniqa', 'Crypto market maker', 'Positron']);
	await expect.poll(() => light(page, 'levare')).toBeLessThan(levare * 0.75);
	expect(await light(page, 'ayuniqa')).toBeGreaterThan(ayuniqa * 0.95);
	if (!isMobile) {
		const [made, other] = ['moex', 'milky'].map((id) => page.locator(`nav.rail a[href="#${id}"] svg`));
		await expect(made!).toHaveCSS('opacity', '1');
		await expect(other!).toHaveCSS('opacity', '0.32');
	}

	// It moves over to another one, and goes back to all of them.
	await tool(page, /C#/).click();
	await expect(tool(page, /Rust/)).toHaveAttribute('aria-pressed', 'false');
	await expect.poll(() => seen(page)).toEqual(['Levare']);
	await expect.poll(() => light(page, 'levare')).toBeGreaterThan(levare * 0.95);
	await tool(page, /C#/).click();
	await expect(row(page).locator('[aria-pressed="true"]')).toHaveCount(0);
	await expect(row(page).getByRole('status')).toBeEmpty();
	await expect.poll(async () => (await seen(page)).length).toBe(career.length);
	await expect.poll(() => light(page, 'ayuniqa')).toBeGreaterThan(ayuniqa * 0.95);
});

test('the light of a lamp ends softly on the cut beside it', async ({ page, isMobile }) => {
	test.skip(isMobile, 'The shaft stands upright there, under the same lamps.');
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await begin(page);
	const [[from, low], [to, high]] = [await line(page, 'ctr'), await line(page, 'aztpa')];
	const clip = { x: from, y: high + (low - high) * 0.35, width: to - from, height: 8 };
	const before = await columns(page, clip);
	await tool(page, /Python/).click();
	await page.waitForTimeout(300);
	const share = (await columns(page, clip)).map((level, x) => level / before[x]!);
	expect(share[0]!).toBeGreaterThan(0.95);
	expect(share.at(-1)!).toBeLessThan(0.75);
	expect(Math.max(...share.slice(1).map((level, x) => Math.abs(level - share[x]!)))).toBeLessThan(0.08);
});

test('the choice ends when the shaft is taken off, and when the visitor leaves', async ({ page }) => {
	await begin(page);
	const none = () => expect(row(page).locator('[aria-pressed="true"]')).toHaveCount(0);
	await tool(page, /Python/).click();
	await expect(tool(page, /Python/)).toHaveAttribute('aria-pressed', 'true');
	await page.locator('[data-stop="part"]').evaluate((stop) => scrollTo({ top: stop.getBoundingClientRect().top + scrollY + (stop.getBoundingClientRect().height - innerHeight) * 0.75, behavior: 'instant' }));
	await none();

	// What cannot be seen cannot be pressed, and whoever gets there by keyboard sees it again.
	const pressable = () => page.locator('[data-stop="part"] :is(a, button)').evaluateAll((all) => all.filter((each) => {
		const { x, y, width, height } = each.getBoundingClientRect();
		return each.contains(document.elementFromPoint(x + width / 2, y + height / 2));
	}).length);
	await expect(page.locator('[data-stop="part"] .words')).toHaveCSS('opacity', '0');
	expect(await pressable()).toBe(0);
	await tool(page, /Python/).focus();
	await expect.poll(async () => (await seen(page)).length).toBe(career.length);
	expect(await pressable()).toBeGreaterThan(career.length);
	await none();

	await tool(page, /Python/).click();
	await go(page, 'positron');
	await shown(page, 'positron');
	await none();
	await go(page, 'part');
	await expect.poll(async () => (await seen(page)).length).toBe(career.length);
});

test('works with the keyboard, and what lies in the dark cannot be reached', async ({ page, isMobile, browserName }) => {
	test.skip(isMobile, 'It has no keyboard.');
	await begin(page);
	await tool(page, /Python/).focus();
	await page.keyboard.press('Enter');
	await expect(tool(page, /Python/)).toHaveAttribute('aria-pressed', 'true');
	await expect(tool(page, /Python/)).toBeFocused();
	await expect(page.locator('[data-stop="part"] li:not([inert]) b')).toHaveText(['CTR Strategy', 'Pando Electric']);
	await page.keyboard.press('Space');
	await expect(tool(page, /Python/)).toHaveAttribute('aria-pressed', 'false');
	await expect(page.locator('[data-stop="part"] [inert]')).toHaveCount(0);
	await page.keyboard.press('Tab');
	await expect(tool(page, /C#/)).toBeFocused();

	// A key pressed on the way back to the shaft counts.
	await go(page, 'milky');
	await shown(page, 'milky');
	await tool(page, /Python/).focus();
	await expect(page.locator('[data-stop="milky"]')).not.toHaveClass(/\bon\b/);
	await page.keyboard.press('Enter');
	await expect.poll(() => seen(page)).toEqual(['CTR Strategy', 'Pando Electric']);
	await expect(tool(page, /Python/)).toHaveAttribute('aria-pressed', 'true');

	// Whoever pressed it with the mouse scrolls on with the space bar.
	test.skip(browserName === 'firefox', 'It scrolls slower, and the page is the same.');
	await shown(page, 'part');
	await expect(page.locator('[data-stop="part"] .words')).not.toHaveClass(/\boff\b/);
	const before = await page.evaluate(() => scrollY);
	await tool(page, /Rust/).click();
	await page.keyboard.press('Space');
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before + 200);
});

test('with less motion the light changes at once, and then nothing moves', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await begin(page);
	await page.waitForTimeout(500);
	const whole = { x: 0, y: 0, ...page.viewportSize()! };
	const before = await columns(page, whole);
	const all = await page.screenshot();
	await tool(page, /Python/).click();
	await page.mouse.move(0, 0);
	await page.waitForTimeout(150);
	const chosen = await page.screenshot();
	expect(chosen.equals(all)).toBe(false);
	await page.waitForTimeout(700);
	expect(chosen.equals(await page.screenshot())).toBe(true);
	await tool(page, /Python/).click();
	await page.mouse.move(0, 0);
	await page.waitForTimeout(150);
	const again = await columns(page, whole);
	expect(Math.max(...again.map((level, x) => Math.abs(level - before[x]!)))).toBeLessThan(0.1);
});

test('is big enough for a finger', async ({ page, isMobile }) => {
	test.skip(!isMobile, 'A mouse is finer.');
	for (const path of ['/', '/ru/']) {
		await begin(page, path);
		for (const button of await row(page).getByRole('button').all()) {
			const box = (await button.boundingBox())!;
			expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
			expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
			await expect(button).toBeInViewport({ ratio: 0.99 });
		}
	}
});
