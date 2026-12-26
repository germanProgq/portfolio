import { expect, test, type Page } from '@playwright/test';
import { parts } from '../src/lib/lathe/parts.ts';
import { takes } from '../src/lib/lathe/takes.ts';
import { go, open, shown } from './steps.ts';

/** Puts a meter where the speakers would be. What reaches it is what a visitor hears, and the tests stay quiet. */
const listen = (page: Page) =>
	page.addInitScript(() => {
		const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;
		AudioNode.prototype.connect = function (this: AudioNode, to: AudioNode) {
			if (!(to instanceof AudioDestinationNode)) return connect.call(this, to);
			const meter = new AnalyserNode(this.context, { fftSize: 32768 });
			Object.assign(window, { meter });
			connect.call(connect.call(meter, new GainNode(this.context, { gain: 0 })), to);
			return connect.call(this, meter);
		} as typeof AudioNode.prototype.connect;
		const begun: number[] = [];
		const start = AudioBufferSourceNode.prototype.start;
		AudioBufferSourceNode.prototype.start = function (when, offset = 0, length) {
			begun.push(offset);
			start.call(this, when, offset, length);
		};
		Object.assign(window, { begun });
	});

/** The pieces that have answered with their note so far, 0 is the shaft. */
const rung = async (page: Page) => {
	const begun = await page.evaluate(() => (window as unknown as { begun: number[] }).begun);
	return begun.flatMap((at) => takes.ring.findIndex(([from]) => Math.abs(at - from) < 0.2)).filter((piece) => piece >= 0);
};

const meter = (page: Page) =>
	page.evaluate(() => {
		const { meter } = window as unknown as { meter?: AnalyserNode };
		if (!meter) return { state: 'none', peak: 0 };
		const wave = new Float32Array(meter.fftSize);
		meter.getFloatTimeDomainData(wave);
		return { state: meter.context.state, peak: wave.reduce((most, value) => Math.max(most, Math.abs(value)), 0) };
	});

/** How much is heard of the bright end of the spectrum, in decibels. Only the edge of the tool is loud there. */
const bright = (page: Page) =>
	page.evaluate(() => {
		const { meter } = window as unknown as { meter: AnalyserNode };
		const levels = new Float32Array(meter.frequencyBinCount);
		meter.smoothingTimeConstant = 0;
		meter.getFloatFrequencyData(levels);
		const at = (hertz: number) => Math.round((hertz / meter.context.sampleRate) * meter.fftSize);
		const part = levels.slice(at(6000), at(11000));
		return part.reduce((sum, level) => sum + level, 0) / part.length;
	});

/** The edge is silent again soon. Not at once, because a busy machine draws the end of the cut late as well. Below -100 dB only the measuring itself rustles. */
const silent = (page: Page, before: number) => expect.poll(() => bright(page), { timeout: 5000 }).toBeLessThan(Math.max(before + 4, -100));

/** Scrolls evenly through a stretch of a stop. */
const scroll = (page: Page, id: string, from: number, to: number, seconds: number) =>
	page.evaluate(
		async ({ id, from, to, seconds }) => {
			const { top, height } = document.querySelector(`[data-stop="${id}"]`)!.getBoundingClientRect();
			const start = top + scrollY;
			const begin = performance.now();
			for (let share = 0; share < 1; await new Promise(requestAnimationFrame)) {
				share = Math.min(1, (performance.now() - begin) / (seconds * 1000));
				scrollTo({ top: start + height * (from + (to - from) * share), behavior: 'instant' });
			}
		},
		{ id, from, to, seconds }
	);

test('the workshop is heard once it is asked for, runs down again, and loads nothing before that', async ({ page }) => {
	const errors: string[] = [];
	const loaded: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
	page.on('request', (request) => request.url().endsWith('.mp3') && loaded.push(request.url().match(/([a-z]+)\.[^/]+$/)![1]!));
	await listen(page);
	await open(page);
	await go(page, 'market');
	await shown(page, 'market');
	expect(loaded).toEqual([]);

	const sound = page.locator('header button');
	await sound.click();
	await expect.poll(async () => (await meter(page)).peak).toBeGreaterThan(0.02);
	expect((await meter(page)).state).toBe('running');
	expect(loaded.toSorted()).toEqual(['calm', 'effects', 'lively']);
	await go(page, 'milky');
	await shown(page, 'milky');
	expect((await meter(page)).peak).toBeLessThan(1);

	await sound.click();
	await expect.poll(async () => (await meter(page)).state, { timeout: 9000 }).toBe('closed');
	expect(errors).toEqual([]);
});

test('with less motion a finished piece answers with its note as well', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' });
	await listen(page);
	await open(page);
	await go(page, 'market');
	await page.locator('header button').click();
	await expect.poll(async () => (await meter(page)).peak).toBeGreaterThan(0.02);
	expect(await rung(page)).toEqual([]);
	// Every model that arrives late is a new picture. After the last one there is only one picture for each piece.
	await page.waitForLoadState('networkidle');
	await go(page, 'milky');
	await expect.poll(() => rung(page)).toEqual([parts.findIndex(({ id }) => id === 'milky') + 1]);
});

test('the space bar scrolls on for whoever switched the sound on with the mouse', async ({ page, isMobile }) => {
	test.skip(isMobile, 'It has no space bar.');
	await listen(page);
	await open(page);
	const sound = page.locator('header button');
	await sound.click();
	await page.keyboard.press('Space');
	await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200);
	await expect(sound).toHaveAttribute('aria-pressed', 'true');

	// Whoever came to the switch by keyboard stays there.
	await sound.focus();
	await page.keyboard.press('Enter');
	await expect(sound).toHaveAttribute('aria-pressed', 'false');
	await expect(sound).toBeFocused();
});

test('the edge is heard while it is in the metal, and not a second longer', async ({ page }) => {
	await listen(page);
	await open(page);
	await scroll(page, 'market', 0, 0.12, 0.1);
	await page.locator('header button').click();
	await expect.poll(async () => (await meter(page)).peak, { timeout: 15000 }).toBeGreaterThan(0.02);
	// The motor comes up to speed first.
	await page.waitForTimeout(4000);
	const before = await bright(page);
	await scroll(page, 'market', 0.15, 0.6, 2);
	expect(await bright(page)).toBeGreaterThan(before + 12);
	await silent(page, before);
});

test('the lamps over the shaft are heard when somebody switches them', async ({ page }) => {
	await listen(page);
	await open(page);
	await go(page, 'part');
	await shown(page, 'part');
	await page.locator('header button').click();
	await expect.poll(async () => (await meter(page)).peak, { timeout: 15000 }).toBeGreaterThan(0.02);
	/** How often the recording of a switch has been played: once for the machine itself. */
	const switched = () => page.evaluate(([on, off]) => (window as unknown as { begun: number[] }).begun.filter((at) => Math.min(Math.abs(at - on!), Math.abs(at - off!)) < 0.2).length, [takes.on[0][0], takes.off[0][0]]);
	expect(await switched()).toBe(1);
	await page.locator('.with button').first().click();
	await expect.poll(switched).toBe(2);
	await go(page, 'milky');
	await shown(page, 'milky');
	expect(await switched()).toBe(2);
});

test('visitors hear their own cut, and nothing while the tool rests in the metal', async ({ page, isMobile }) => {
	test.skip(isMobile, 'The same code, and a mouse keeps stiller than a finger.');
	await listen(page);
	await open(page);
	await page.locator('header button').click();
	await go(page, 'drawing');
	await shown(page, 'drawing');
	const pad = page.locator('.pad');
	await expect.poll(async () => (await pad.boundingBox())?.width ?? 0).toBeGreaterThan(100);
	await expect.poll(async () => (await meter(page)).peak, { timeout: 15000 }).toBeGreaterThan(0.02);
	await page.waitForTimeout(4000);
	const before = await bright(page);

	const box = (await pad.boundingBox())!;
	const lead = (across: number, down: number, steps = 1) => page.mouse.move(box.x + box.width * across, box.y + box.height * down, { steps });
	await lead(0.56, 0.12);
	await page.mouse.down();
	await lead(0.56, 0.47, 10);
	await lead(0.44, 0.47, 60);
	await expect.poll(() => bright(page)).toBeGreaterThan(before + 12);
	await silent(page, before);
	await page.mouse.up();
});
