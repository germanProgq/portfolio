import { readdirSync, statSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { go, open, shown } from './steps.ts';

test('a line that is gone for ten seconds at the very start only makes the 3D come later', async ({ page }) => {
	test.setTimeout(120_000);
	let back = 0;
	await page.route(/\.(glb|webp)$/, (route) => ((back ||= Date.now() + 10_000) > Date.now() && !route.request().url().includes('poster') ? route.abort() : route.continue()));
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(page.locator('canvas.ready')).toBeVisible({ timeout: 60_000 });
	await expect(page.locator('html')).toHaveClass(/live/);
});

test('a piece whose model does not come at first is there later', async ({ page }) => {
	test.setTimeout(120_000);
	let tries = 0;
	await page.route('**/veltos.*.glb', (route) => (++tries < 7 ? route.abort() : route.continue()));
	await open(page);
	await go(page, 'veltos');
	await shown(page, 'veltos');
	await expect.poll(() => tries, { timeout: 60_000 }).toBe(7);
});

test('the largest script fails once, and the 3D still comes', async ({ page, browserName }) => {
	test.skip(browserName === 'webkit', 'Safari does not ask again for a script that failed as part of another one. There the plain page comes.');
	test.setTimeout(120_000);
	const chunks = 'build/_app/immutable/chunks';
	const [largest] = readdirSync(chunks).filter((name) => name.endsWith('.js')).toSorted((a, b) => statSync(`${chunks}/${b}`).size - statSync(`${chunks}/${a}`).size);
	let failed = false;
	await page.route(`**/${largest}`, (route) => {
		if (failed) return route.continue();
		failed = true;
		return route.abort();
	});
	await open(page);
	expect(failed).toBe(true);
	await expect(page.locator('html')).toHaveClass(/live/);
});

test('without the script that unpacks the pictures the page does it itself', async ({ page }) => {
	let asked = 0;
	await page.route('**/unpack*.js', (route) => {
		asked++;
		return route.abort();
	});
	await open(page);
	expect(asked).toBeGreaterThan(0);
	await expect(page.locator('html')).toHaveClass(/live/);
});

test('drawing that goes wrong in every picture leaves the whole plain page', async ({ page }) => {
	await open(page);
	await page.evaluate(() => {
		WebGL2RenderingContext.prototype.drawElements = () => {
			throw new Error('This card draws nothing');
		};
	});
	await expect(page.locator('html')).not.toHaveClass(/live/, { timeout: 20_000 });
	await expect(page.getByRole('heading', { name: 'Milky', exact: true })).toBeVisible();
	await expect(page.locator('header button')).toBeHidden();
});

test('models that never come leave the whole plain page', async ({ page }) => {
	test.setTimeout(120_000);
	await page.route('**/machine.*.glb', (route) => route.fulfill({ status: 404 }));
	await page.goto('/');
	await expect(page.locator('html')).not.toHaveClass(/live/, { timeout: 60_000 });
	await expect(page.getByRole('heading', { name: 'Milky', exact: true })).toBeVisible();
	await expect(page.locator('header button')).toBeHidden();
});
