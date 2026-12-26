import { expect, test, type Page } from '@playwright/test';
import { parts } from '../src/lib/lathe/parts.ts';
import { go, open, shown } from './steps.ts';

const mistakes = (page: Page) => {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
	return errors;
};

test('a browser that knows nothing newer than Chrome 109 shows every piece', async ({ page }) => {
	test.setTimeout(120_000);
	const errors = mistakes(page);
	await page.addInitScript(() => {
		const newer: [object, string[]][] = [
			[Array.prototype, ['toSorted', 'toReversed', 'toSpliced', 'with']],
			[Array, ['fromAsync']],
			[Object, ['groupBy']],
			[Map, ['groupBy']],
			[Map.prototype, ['getOrInsert', 'getOrInsertComputed']],
			[Promise, ['withResolvers', 'try']],
			[Set.prototype, ['union', 'intersection', 'difference', 'isSubsetOf']],
			[URL, ['canParse', 'parse']],
			[AbortSignal, ['any']],
			[Document.prototype, ['startViewTransition']],
			[window, ['Iterator', 'Float16Array', 'scheduler', 'navigation']]
		];
		for (const [place, names] of newer) for (const name of names) if (name in place) Object.defineProperty(place, name, { value: undefined });
	});
	await open(page);
	await page.waitForLoadState('networkidle');
	for (const { id } of parts) {
		await go(page, id);
		await shown(page, id);
	}
	await go(page, 'drawing');
	await shown(page, 'drawing');
	await expect(page.locator('html')).toHaveClass(/live/);
	expect(errors).toEqual([]);
});

test('a browser that cannot unpack the models gets the plain page and never asks for them', async ({ page }) => {
	const errors = mistakes(page);
	const asked: string[] = [];
	page.on('request', (request) => /\.(glb|mp3)$|atlas|raw-/.test(request.url()) && asked.push(request.url()));
	await page.addInitScript(() => Reflect.deleteProperty(window, 'DecompressionStream'));
	await page.goto('/');
	await expect(page.locator('html')).not.toHaveClass(/live/);
	await expect(page.getByRole('heading', { name: 'Milky', exact: true })).toBeVisible();
	await page.waitForLoadState('networkidle');
	expect(asked).toEqual([]);
	expect(errors).toEqual([]);
});
