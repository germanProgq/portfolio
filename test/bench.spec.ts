import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { go, open, shown } from './steps.ts';

type Place = [across: number, down: number];

const pad = (page: Page) => page.locator('.pad');
const told = (page: Page) => page.locator('.printer [role="status"]');
const button = (page: Page) => page.locator('.printer button');
/** The slip in the slot, and one that has been torn off and is falling. */
const slip = (page: Page) => page.locator('.way canvas');
const falling = (page: Page) => page.locator('body > canvas');
/** The middle of the slip. The mouse is sent there by itself: Playwright would first scroll the page, and that tears the slip off. */
const onSlip = async (page: Page) => {
	const box = (await slip(page).boundingBox())!;
	return [box.x + box.width / 2, box.y + box.height / 2] as const;
};
/** The pad begins this many pixels above the bar. */
const AROUND = 28;

/** Goes to the bench and waits for the bar to be clamped: only then does the pad lie on it. */
const begin = async (page: Page, path = '/') => {
	await open(page, path);
	await go(page, 'drawing');
	await shown(page, 'drawing');
	await expect.poll(async () => (await pad(page).boundingBox())?.width ?? 0).toBeGreaterThan(100);
};

/** Places on the bar are shares of the pad, from its left and upper edge. */
const onBar = async (page: Page, ...places: Place[]) => {
	const box = (await pad(page).boundingBox())!;
	return places.map(([across, down]) => ({ x: box.x + box.width * across, y: box.y + box.height * down }));
};

const lead = async (page: Page, held: boolean, ...places: Place[]) => {
	const [first, ...rest] = await onBar(page, ...places);
	await page.mouse.move(first!.x, first!.y);
	if (held) await page.mouse.down();
	for (const { x, y } of rest) {
		await page.mouse.move(x, y, { steps: 8 });
		await page.waitForTimeout(700);
	}
	if (held) await page.mouse.up();
};

/** Presses the button, tears the slip off, and returns what it said. */
const receipt = async (page: Page) => {
	await button(page).click();
	await expect(told(page)).toContainText('Total', { timeout: 15_000 });
	const text = (await told(page).textContent())!;
	await page.keyboard.press('Escape');
	await expect(slip(page)).toHaveCount(0);
	return text;
};

/** How far down the screen the metal begins in this column, from `top` on. Above it one sees the paper through the groove. The edge of the cut mirrors the paper, but never as bright as that is. */
const metalAt = async (page: Page, x: number, top: number) => {
	const picture = await page.screenshot({ clip: { x: Math.round(x), y: Math.round(top), width: 1, height: 140 }, scale: 'css' });
	const down = await page.evaluate(async (data) => {
		const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (letter) => letter.charCodeAt(0))]));
		const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
		ctx.drawImage(image, 0, 0);
		const { data: pixels } = ctx.getImageData(0, 0, 1, image.height);
		return Array.from({ length: image.height }, (_, y) => pixels[y * 4 + 1]!).findIndex((green) => green < 225);
	}, picture.toString('base64'));
	return Math.round(top) + down;
};

test('the paper that comes up behind the bar has the last words on it, the menu in ink, and then the header', async ({ page, isMobile }) => {
	test.skip(isMobile, 'phones have no menu at the side');
	await open(page);
	/** Goes to a share of the last stop. */
	const to = (share: number) =>
		page.locator('[data-stop="drawing"]').evaluate((stop, share) => {
			const { top, height } = stop.getBoundingClientRect();
			scrollBy({ top: top + (height - innerHeight) * share, behavior: 'instant' });
		}, share);
	/** What the paper has not uncovered yet can neither be seen nor pressed. */
	const title = () =>
		page.locator('.turn h2').evaluate((title) => {
			const { left, top, height } = title.getBoundingClientRect();
			return document.elementFromPoint(left + 20, top + height / 2) === title;
		});
	await to(0.15);
	await expect(page.locator('.stop.turn .panel')).toHaveCSS('opacity', '1');
	expect(await title()).toBe(false);
	await to(0.3);
	await expect.poll(title).toBe(true);
	await expect(page.locator('.rail.print')).toBeVisible();
	await expect(page.locator('.shade.side')).toHaveCSS('opacity', '0');
	await to(0.335);
	await expect(page.locator('header.ink')).toHaveCount(0);
	await to(0.37);
	await expect(page.locator('header.ink')).toBeVisible();
	await expect(page.locator('.rail.print')).toBeVisible();
	await go(page, 'drawing');
	await expect(page.locator('.print')).toHaveCount(0);
	await expect(page.locator('nav.rail.ink')).toBeVisible();
	await expect(page.locator('header.ink')).toHaveCount(1);
});

test('the tool cuts while the button is held, and only then', async ({ page }) => {
	// It waits for three receipts, and none of them hurries.
	test.slow();
	await begin(page);
	await lead(page, false, [0.9, 0.4], [0.7, 0.5], [0.85, 0.5]);
	expect(await receipt(page)).toMatch(/very expensive stick.*Thinnest place: Ø60\.0 mm.*0%, 0 kg/);

	await lead(page, true, [0.88, 0.05], [0.88, 0.4], [0.7, 0.4]);
	const cut = await receipt(page);
	expect(cut).toContain('one-off steel part');
	expect(Number(cut.match(/Thinnest place: Ø([\d.]+) mm/)![1])).toBeLessThan(45);

	await page.getByRole('button', { name: 'New bar' }).click();
	await expect.poll(() => receipt(page), { timeout: 20_000 }).toContain('very expensive stick');
});

test('the edge stays under the hand, also when the page stands past the last stop', async ({ page }) => {
	await begin(page);
	const end = await page.evaluate(() => document.querySelector('.reel')!.getBoundingClientRect().bottom + scrollY - innerHeight);
	for (const [i, past] of [0, 60, 120].entries()) {
		await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), end + past);
		await page.waitForTimeout(700);
		const box = (await pad(page).boundingBox())!;
		// Three grooves side by side, in the middle, where one looks straight into them.
		const [x, edge] = [Math.round(box.x + (box.width - AROUND) * (0.44 + i * 0.06)), box.y + AROUND];
		const y = Math.round(edge + 30);
		await page.mouse.move(x, y - 45);
		await page.mouse.down();
		await page.mouse.move(x, y, { steps: 12 });
		await page.waitForTimeout(900);
		await page.mouse.up();
		await page.mouse.move(x, y + 400);
		await page.waitForTimeout(500);
		expect(Math.abs((await metalAt(page, x, edge + 4)) - y), `${past} pixels past the end`).toBeLessThanOrEqual(2);
	}
});

test('the slip hangs until the visitor does something else, and then it falls', async ({ page }) => {
	test.slow();
	await begin(page);
	const [bar] = await onBar(page, [0.6, 0.5]);
	const reasons: Record<string, () => Promise<unknown>> = {
		'a hand on the bar': () => page.mouse.move(bar!.x, bar!.y).then(() => page.mouse.down()),
		'a press on the slip': async () => page.mouse.click(...(await onSlip(page))),
		'a new bar, with the keyboard': () => page.getByRole('button', { name: 'New bar' }).press('Enter'),
		Escape: () => page.keyboard.press('Escape'),
		scrolling: () => page.evaluate(() => scrollBy(0, 200))
	};
	for (const [reason, act] of Object.entries(reasons)) {
		await button(page).press('Enter');
		await expect(told(page)).toContainText('Total');
		await page.waitForTimeout(2000);
		await expect(slip(page), `before ${reason}`).toBeVisible();
		await act();
		await expect(slip(page), reason).toHaveCount(0, { timeout: 500 });
		await expect(falling(page), reason).toHaveCount(0, { timeout: 3000 });
		await page.mouse.up();
		await go(page, 'drawing');
		await page.waitForTimeout(300);
	}
});

test('nobody tears off what somebody is reading', async ({ page, isMobile }) => {
	test.skip(isMobile, 'fingers do not hover');
	await begin(page);
	await button(page).click();
	await expect(told(page)).toContainText('Total');
	const state = () => slip(page).evaluate((canvas) => canvas.getAnimations()[0]!.playState);
	await page.mouse.move(...(await onSlip(page)));
	await expect.poll(state).toBe('paused');
	await page.mouse.move(5, 300);
	await expect.poll(state).toBe('running');
});

test('quick fingers get one slip, and another press gets another', async ({ page }) => {
	await begin(page);
	let files = 0;
	page.on('download', () => (files += 1));
	// Playwright itself would wait after each press until the printer is ready again.
	await button(page).evaluate((press: HTMLButtonElement) => Array.from({ length: 5 }, () => press.click()));
	await expect(told(page)).toContainText('Total');
	await expect.poll(() => files).toBe(1);
	await button(page).click();
	await expect.poll(() => files).toBe(2);
	await expect(slip(page)).toHaveCount(1);
});

test('the edge of the next slip looks out at a mouse, but not after a tap', async ({ page, isMobile }) => {
	await begin(page);
	if (isMobile) {
		await button(page).tap();
		await expect(told(page)).toContainText('Total');
		await page.keyboard.press('Escape');
	} else await button(page).hover();
	await expect(page.locator('.printer.torn')).toBeVisible();
	const edge = () => page.locator('.way').evaluate((way) => getComputedStyle(way, '::after').translate);
	if (isMobile) expect(await edge()).toBe('0px 110%');
	else await expect.poll(edge).toBe('0px');
});

test('paper is never transparent, wherever the page goes', async ({ page }) => {
	await begin(page);
	await button(page).click();
	await expect(told(page)).toContainText('Total');
	const thinnest = await page.evaluate(async () => {
		const seen: number[] = [];
		document.querySelector<HTMLAnchorElement>('header a[href="#top"]')!.click();
		for (let frame = 0; frame < 60; frame++) {
			await new Promise(requestAnimationFrame);
			for (const paper of document.querySelectorAll('.way canvas, body > canvas')) {
				let solid = 1;
				for (let node: Element | null = paper; node; node = node.parentElement) solid *= Number(getComputedStyle(node).opacity);
				seen.push(solid);
			}
		}
		return Math.min(...seen);
	});
	expect(thinnest).toBe(1);
});

for (const [path, name, total] of [
	['/', 'German-Vinokurov-receipt.png', 'Total: 1 interview'],
	['/ru/', 'Чек-Герман-Винокуров.png', 'Итого: 1 собеседование']
] as const)
	test(`hands over the receipt as a picture, also to a keyboard: ${path}`, async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
		await begin(page, path);
		const saved = page.waitForEvent('download');
		await button(page).press('Enter');
		const file = await saved;
		expect(file.suggestedFilename()).toBe(name);
		const picture = await readFile(await file.path());
		expect(picture.toString('latin1', 1, 4)).toBe('PNG');
		const [wide, long] = [picture.readUInt32BE(16), picture.readUInt32BE(20)];
		expect(wide).toBeGreaterThanOrEqual(1000);
		expect(long).toBeGreaterThan(wide * 2);
		await expect(told(page)).toContainText(total);
		expect(errors).toEqual([]);
	});

test('prints without jerks for visitors who asked for less motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await begin(page);
	await button(page).click();
	await expect(slip(page)).toBeVisible();
	const before = await slip(page).boundingBox();
	await page.waitForTimeout(400);
	expect(await slip(page).boundingBox()).toEqual(before);
	await page.keyboard.press('Escape');
	expect(await page.locator('.way canvas, body > canvas').count()).toBe(0);
});

test('saves the receipt even if the printer is hidden meanwhile', async ({ page }) => {
	await begin(page);
	const saved = page.waitForEvent('download');
	await button(page).evaluate((press: HTMLButtonElement) => {
		press.closest<HTMLElement>('.printer')!.style.display = 'none';
		press.click();
	});
	await saved;
});

test.describe('with a finger', () => {
	test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

	test('cuts on the bar, and scrolls the page beside it', async ({ page, browserName }) => {
		test.skip(browserName !== 'chromium', 'only Chrome lets a test move a finger');
		await begin(page);
		const hand = await page.context().newCDPSession(page);
		const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...touchPoints: { x: number; y: number }[]) => hand.send('Input.dispatchTouchEvent', { type, touchPoints });
		const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
			const before = await page.evaluate(() => scrollY);
			await touch('touchStart', from);
			for (let k = 1; k <= 20; k++) {
				await touch('touchMove', { x: from.x + ((to.x - from.x) * k) / 20, y: from.y + ((to.y - from.y) * k) / 20 });
				await page.waitForTimeout(30);
			}
			await page.waitForTimeout(500);
			await touch('touchEnd');
			return (await page.evaluate(() => scrollY)) - before;
		};
		const [above, inside] = await onBar(page, [0.85, 0.3], [0.85, 0.7]);
		expect(await drag(above!, inside!)).toBe(0);
		expect(await receipt(page)).toContain('one-off steel part');
		const below = (await pad(page).boundingBox())!;
		const y = below.y + below.height + 100;
		expect(await drag({ x: 200, y }, { x: 200, y: y + 60 })).toBeLessThan(-20);
	});
});
