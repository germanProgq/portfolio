import { expect, test } from '@playwright/test';
import { parts } from '../src/lib/lathe/parts.ts';
import { go, open, shown } from './steps.ts';

const [first, last] = [parts[0]!.id, parts.at(-1)!.id];

test('opens on the lathe without a single error', async ({ page }) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
	await open(page);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	for (const id of ['market', 'part', 'milky', 'drawing']) {
		await go(page, id);
		await shown(page, id);
	}
	expect(errors).toEqual([]);
});

test('header, the finished shaft and the little parts all lead to their stop', async ({ page, isMobile }) => {
	await open(page);
	await go(page, 'part');
	await shown(page, 'part');
	await page.locator('a[href="#market"]:visible').first().click();
	await shown(page, 'market');
	if (isMobile) return;
	await page.getByRole('link', { name: 'Projects', exact: true }).click();
	await shown(page, first);
	await page.locator(`.rail a[href="#${last}"]`).click();
	await shown(page, last);
	await page.getByRole('link', { name: 'Contact', exact: true }).click();
	await expect(page.locator('#contact')).toBeInViewport();
	await page.getByRole('link', { name: 'Work', exact: true }).click();
	await shown(page, 'part');
});

test('the employer in the first sentence leads to the present job', async ({ page }) => {
	await open(page);
	await page.locator('.lead a').click();
	await shown(page, 'positron');
});

test('a link makes the picture travel: it never fades, and the words come only when it is nearly there', async ({ page }) => {
	await open(page);
	await go(page, 'part');
	await shown(page, 'part');
	const seen = await page.evaluate(async () => {
		const canvas = document.querySelector('canvas')!;
		const words = (id: string) => Number(getComputedStyle(document.querySelector(`[data-stop="${id}"] .panel`)!).opacity);
		document.querySelector<HTMLAnchorElement>('a[href="#ayuniqa"]')!.click();
		const start = performance.now();
		const frames: { at: number; picture: number; before: number; after: number }[] = [];
		while (performance.now() - start < 2600) {
			const at = await new Promise<number>(requestAnimationFrame);
			frames.push({ at: at - start, picture: Number(getComputedStyle(canvas).opacity), before: words('part'), after: words('ayuniqa') });
		}
		return frames;
	});
	expect(Math.min(...seen.map(({ picture }) => picture))).toBe(1);
	expect(seen.filter(({ before, after }) => before > 0.02 && after > 0.02)).toEqual([]);
	expect(seen.find(({ after }) => after > 0.02)!.at).toBeGreaterThan(300);
	expect(seen.at(-1)).toMatchObject({ before: 0, after: 1 });
});

test('a link reached with the keyboard brings its stop on screen', async ({ page }) => {
	await open(page);
	await page.locator('[data-stop="milky"] a').focus();
	await shown(page, 'milky');
});

test('email and CV are one press away, at the top and at the end, and the CV after the last job too', async ({ page }) => {
	await open(page);
	await expect(page.locator('a[href="mailto:gvinok@duck.com"]:visible').first()).toBeInViewport();
	const cv = page.locator('a[download]:visible').first();
	const file = await page.request.get((await cv.getAttribute('href'))!);
	expect(file.headers()['content-type']).toBe('application/pdf');
	await go(page, 'part');
	await shown(page, 'part');
	await expect(page.locator('[data-stop=part] a[download]')).toBeInViewport({ ratio: 1 });
	await go(page, 'contact');
	await expect(page.locator('#contact a[href="mailto:gvinok@duck.com"]').first()).toBeInViewport();
});

test('what has faded out over the finished shaft cannot be pressed', async ({ page }) => {
	await open(page);
	const stop = page.locator('[data-stop=part]');
	// By then the shaft has been taken off and its words are gone, but the stop is still on.
	await stop.evaluate((stop) => scrollTo({ top: stop.getBoundingClientRect().top + scrollY + (stop.getBoundingClientRect().height - innerHeight) * 0.75, behavior: 'instant' }));
	await shown(page, 'part');
	await expect(stop.locator('.words')).toHaveCSS('opacity', '0');
	const pressable = await stop.locator('a').evaluateAll((links) =>
		links
			.filter((link) => {
				const { x, y, width, height } = link.getBoundingClientRect();
				return link.contains(document.elementFromPoint(x + width / 2, y + height / 2));
			})
			.map((link) => link.textContent)
	);
	expect(pressable).toEqual([]);
});

test('switches language and keeps the place', async ({ page }) => {
	await open(page);
	await go(page, 'milky');
	await shown(page, 'milky');
	await page.getByRole('link', { name: 'Русский' }).click();
	await expect(page).toHaveURL(/\/ru\/$/);
	await expect(page.locator('html')).toHaveAttribute('lang', 'ru');
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Ближе к железу');
	await page.waitForTimeout(500);
	await shown(page, 'milky');
});

test('sound stays off until it is asked for', async ({ page }) => {
	await open(page);
	const sound = page.locator('header button');
	await expect(sound).toHaveAttribute('aria-pressed', 'false');
	await sound.click();
	await expect(sound).toHaveAttribute('aria-pressed', 'true');
});

test('holds still for visitors who asked for less motion', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await open(page);
	await go(page, 'levare');
	await shown(page, 'levare');
	await page.waitForTimeout(500);
	const before = await page.screenshot();
	await page.waitForTimeout(500);
	expect(before.equals(await page.screenshot())).toBe(true);
});

test('shows a finished piece as soon as its model arrives, with less motion too', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	let send = () => {};
	const late = new Promise<void>((resolve) => (send = resolve));
	await page.route('**/veltos*.glb', async (route) => {
		await late;
		await route.continue();
	});
	await open(page);
	await go(page, 'veltos');
	await shown(page, 'veltos');
	await page.waitForTimeout(500);
	const raw = await page.screenshot();
	send();
	await expect.poll(async () => raw.equals(await page.screenshot())).toBe(false);
});

test('comes back after the graphics card drops out', async ({ page }) => {
	await open(page);
	const canvas = page.locator('canvas');
	await canvas.evaluate((element: HTMLCanvasElement) => {
		const card = element.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;
		element.addEventListener('webglcontextlost', () => setTimeout(() => card.restoreContext(), 100));
		card.loseContext();
	});
	await page.waitForTimeout(1500);
	await go(page, 'milky');
	await shown(page, 'milky');
	expect(await canvas.evaluate((element: HTMLCanvasElement) => element.getContext('webgl2')!.isContextLost())).toBe(false);
});

test('waits for the graphics card as long as nobody looks at the page', async ({ page }) => {
	const look = (hidden: boolean) =>
		page.evaluate((hidden) => {
			Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
			document.dispatchEvent(new Event('visibilitychange'));
		}, hidden);
	await open(page);
	await go(page, 'milky');
	await shown(page, 'milky');
	const card = await page.locator('canvas').evaluateHandle((element: HTMLCanvasElement) => element.getContext('webgl2')!.getExtension('WEBGL_lose_context')!);
	await look(true);
	await card.evaluate((card) => card.loseContext());
	await page.waitForTimeout(6500);
	await look(false);
	await page.waitForTimeout(500);
	await card.evaluate((card) => card.restoreContext());
	await expect(page.locator('canvas.ready')).toBeVisible();
	await expect(page.locator('html')).toHaveClass(/live/);
});

test('becomes the plain page when the graphics card stays away', async ({ page }) => {
	await open(page);
	await page.locator('canvas').evaluate((element: HTMLCanvasElement) => element.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
	await go(page, 'traffic');
	await shown(page, 'traffic');
	await expect(page.locator('html')).toHaveClass(/live/);
	await expect(page.locator('html')).not.toHaveClass(/live/);
	await go(page, 'milky');
	await expect(page.getByRole('heading', { name: 'Milky', exact: true })).toBeInViewport();
	await expect(page.getByRole('banner')).not.toHaveClass(/ink|strip/);
});

test('draws once when the graphics card drops out while the models load', async ({ page }) => {
	await page.addInitScript(() => {
		const get = HTMLCanvasElement.prototype.getContext as (this: HTMLCanvasElement, ...args: unknown[]) => RenderingContext | null;
		let dropped = false;
		const patched = function (this: HTMLCanvasElement, ...args: unknown[]) {
			const context = get.apply(this, args);
			if (dropped || !this.isConnected || !(context instanceof WebGL2RenderingContext)) return context;
			dropped = true;
			const card = context.getExtension('WEBGL_lose_context')!;
			setTimeout(() => card.loseContext(), 20);
			setTimeout(() => card.restoreContext(), 120);
			return context;
		};
		HTMLCanvasElement.prototype.getContext = patched as typeof HTMLCanvasElement.prototype.getContext;
	});
	await open(page);
	await page.waitForTimeout(1500);
	// A loop asks for a frame with the same function every time. Whatever else asks does so once.
	const loops = await page.evaluate(
		() =>
			new Promise<number>((done) => {
				const ask = window.requestAnimationFrame.bind(window);
				const asked = new Map<FrameRequestCallback, number>();
				let frames = 0;
				window.requestAnimationFrame = (callback) => {
					asked.set(callback, (asked.get(callback) ?? 0) + 1);
					return ask(callback);
				};
				const count = () => {
					frames += 1;
					if (frames < 40) ask(count);
					else done([...asked.values()].filter((times) => times > frames / 2).length);
				};
				ask(count);
			})
	);
	expect(loops).toBe(1);
});

test('the visitor keeps their place when the window changes its shape', async ({ page }) => {
	await open(page);
	await go(page, 'traffic');
	await shown(page, 'traffic');
	for (const [width, height] of [[900, 700], [390, 844], [844, 390], [1280, 800]] as const) {
		await page.setViewportSize({ width, height });
		await page.waitForTimeout(300);
		await shown(page, 'traffic');
	}
});
