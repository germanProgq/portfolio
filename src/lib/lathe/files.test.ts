import { gzipSync } from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fetched, file, first, piece } from './files.ts';
import { parts } from './parts.ts';

vi.mock('./unpacked.ts', () => ({ unpacked: (coming: Promise<Blob>) => coming }));

const asked: string[] = [];
/** What the host answers, one after the other. The last one stays. */
let answers: (() => Response)[] = [];
const short = (place: string) => place.slice(place.lastIndexOf('/') + 1).split('?')[0]!;

beforeEach(() => {
	vi.useFakeTimers();
	asked.length = 0;
	answers = [() => new Response('steel')];
	vi.stubGlobal('fetch', async (place: string) => {
		asked.push(short(place));
		return (answers.length > 1 ? answers.shift()! : answers[0]!)();
	});
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

const gone = () => {
	throw new TypeError('Failed to fetch');
};

describe('a file', () => {
	it('is unpacked if the build has packed it, and left alone if not', async () => {
		answers = [() => new Response(gzipSync('steel')), () => new Response('steel')];
		expect(await (await fetched('machine.glb')).text()).toBe('steel');
		expect(await (await fetched('machine.glb')).text()).toBe('steel');
	});
	it('is asked for again when the line was gone for ten seconds', async () => {
		answers = [gone, gone, () => new Response('', { status: 503 }), gone, () => new Response('steel')];
		const coming = file('milky.glb');
		await vi.advanceTimersByTimeAsync(12_000);
		expect(await (await coming).text()).toBe('steel');
		expect(asked).toHaveLength(5);
	});
	it('is given up after that', async () => {
		answers = [gone];
		const coming = expect(file('milky.glb')).rejects.toThrow('Failed to fetch');
		await vi.advanceTimersByTimeAsync(60_000);
		await coming;
		expect(asked).toHaveLength(5);
	});
	it('that nobody has is a mistake at once', async () => {
		await expect(fetched('nothing.glb')).rejects.toThrow('There is no file nothing.glb');
		expect(asked).toEqual([]);
	});
});

describe('files that are fetched ahead', () => {
	it.each([
		[true, ['atlas.webp', 'raw-form.webp', 'raw-skin.webp']],
		[false, ['atlas-small.webp', 'raw-form-small.webp', 'raw-skin-small.webp']]
	])('are those of the first picture, each once (large screen: %s)', async (fine, own) => {
		first(fine);
		const names = ['grind.webp', 'hands.webp', 'letters.webp', 'machine.glb', 'peel.webp', 'shop.webp', ...own];
		await Promise.all(names.map((name) => file(name)));
		expect([...asked].sort()).toEqual(names.sort());
	});
	it('are those of a piece, and every piece that is milled has a model', async () => {
		for (const { id, milled } of parts) {
			asked.length = 0;
			piece(id);
			await vi.advanceTimersByTimeAsync(0);
			expect(asked.includes(`${id}.glb`), id).toBe(!!milled);
			await Promise.all(asked.map((name) => file(name)));
		}
	});
});
