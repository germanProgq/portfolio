import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { parts } from '../src/lib/lathe/parts.ts';
import { en } from '../src/lib/text/en.ts';
import { noGraphics } from './steps.ts';

const complete = async (page: Page) => {
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Milky', exact: true })).toBeVisible();
	await expect(page.locator('#contact a[href="mailto:gvinok@duck.com"]').first()).toBeVisible();
	for (const control of await page.locator('header button, .with, .pad, .turn button, .story').all()) await expect(control).toBeHidden();
	const last = (await page.locator(`[data-stop="${parts.at(-1)!.id}"]`).boundingBox())!;
	const sheet = (await page.locator('.sheet').boundingBox())!;
	expect(sheet.y).toBeGreaterThanOrEqual(Math.floor(last.y + last.height));
	// Its light letters would be lost on the paper.
	await page.locator('#contact').scrollIntoViewIfNeeded();
	await expect(page.getByRole('banner')).not.toBeInViewport();
	// The line that offers the drawing speaks of scrolling and cutting, so here a link of its own does it.
	await page.getByRole('link', { name: en.hero.sheet }).click();
	await expect(page.getByRole('row', { name: 'Positron' })).toBeInViewport();
};

// Text inside a PDF is compressed, so a search cannot find a printed number. This is the copy that was read by eye.
const checkedCv = '1d0aebea06a16e505cd23a3886dd87910135e5a80fd767783827522710bbee8d';

test('is a complete page without 3D graphics', async ({ page }) => {
	await noGraphics(page);
	await page.goto('/');
	await complete(page);
});

test.describe('without JavaScript', () => {
	test.use({ javaScriptEnabled: false });
	test('is a complete page', async ({ page }) => {
		await page.goto('/');
		await complete(page);
	});
});

for (const [name, file] of [
	['its own script', '**/nodes/2.*.js'],
	['a script that every page shares', '**/entry/start.*.js']
] as const)
	test(`is a complete page when ${name} does not arrive`, async ({ page }) => {
		await page.route(file, (route) => route.abort());
		await page.goto('/');
		await expect(page.locator('html')).not.toHaveClass(/live/);
		await complete(page);
	});

test('is a complete page when its script breaks while the page wakes up', async ({ page }) => {
	await page.addInitScript(() => {
		const { flatMap } = Array.prototype;
		Array.prototype.flatMap = function (this: unknown[], ...asked: Parameters<typeof flatMap>) {
			if (String(asked[0]).includes('.tools')) throw new TypeError('This browser has no such function.');
			return flatMap.apply(this, asked);
		} as typeof flatMap;
	});
	await page.goto('/');
	await expect(page.locator('html')).not.toHaveClass(/live/);
	await complete(page);
});

const built = (ending: string) => readdirSync('build', { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith(ending)).map((name) => [name, readFileSync(`build/${name}`, 'utf8')] as const);

test('has no script that Safari before 16.4 cannot even read, and none that calls what Chrome 109 does not know', () => {
	const scripts = built('.js');
	expect(scripts.length).toBeGreaterThan(10);
	expect(scripts.filter(([, text]) => /\(\?<[=!]/.test(text)).map(([name]) => name)).toEqual([]);
	expect(scripts.filter(([, text]) => /\.(toSorted|toReversed|toSpliced)\(|(Object|Map)\.groupBy|withResolvers/.test(text)).map(([name]) => name)).toEqual([]);
});

test('has no style that the oldest browsers leave out', () => {
	const styles = built('.html').map(([name, text]) => [name, text.match(/<style>[^]*?<\/style>/g)?.join('') ?? ''] as const);
	const front = styles.find(([name]) => name === 'index.html')![1];
	expect(front).toContain('@media');
	expect(front).toContain('overflow-x:hidden');
	// Sizes written as (width<=40rem), mixed colours and nested rules.
	expect(styles.filter(([, text]) => /\((width|height)\s*[<>]|color-mix|[{;]\s*&/.test(text)).map(([name]) => name)).toEqual([]);
});

test('gives away no phone number', async ({ request }) => {
	for (const path of ['/', '/ru/']) {
		const html = await (await request.get(path)).text();
		expect(html).not.toMatch(/tel:|\+\d[\d\s().-]{8,}\d/);
	}
	const cv = await (await request.get('/German-Vinokurov-CV.pdf')).body();
	expect(createHash('sha256').update(cv).digest('hex'), 'New CV: check it has no phone number, then update checkedCv').toBe(checkedCv);
});
