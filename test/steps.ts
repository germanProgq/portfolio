import { expect, type Page } from '@playwright/test';

export const open = async (page: Page, path = '/') => {
	await page.goto(path);
	await page.waitForSelector('canvas.ready');
};

/** Jumps to a stop, past the point where its words have faded in. */
export const go = (page: Page, id: string) =>
	page.evaluate((id) => {
		document.getElementById(id)!.scrollIntoView();
	}, id);

export const shown = (page: Page, id: string) => expect(page.locator(`[data-stop="${id}"] .panel`)).toHaveCSS('opacity', '1');

/** What a browser without 3D graphics answers. */
export const noGraphics = (page: Page) =>
	page.addInitScript(() => {
		HTMLCanvasElement.prototype.getContext = () => null;
	});
