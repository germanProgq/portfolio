import { unpacked } from './unpacked.ts';

/** Where the models, pictures and sounds lie. The build gives them names that change with what is in them, so a new page never meets an old model. */
const places = import.meta.glob<string>('../files/*/*.{glb,webp,mp3}', { eager: true, query: '?url&no-inline', import: 'default' });
const named = new Map(Object.entries(places).map(([path, place]) => [path.slice(path.lastIndexOf('/') + 1), place]));
/** What has been asked for before anybody could use it. */
const early = new Map<string, Promise<Blob | ImageBitmap>>();

/** A line may be gone for a few seconds, on a train for example. */
const TRIES = 5;
const PAUSE = 3000;

const later = () => new Promise((done) => setTimeout(done, PAUSE));

/** Asks again after a pause, a few times. */
export async function patiently<T>(load: () => Promise<T>, tries = TRIES): Promise<T> {
	try {
		return await load();
	} catch (error) {
		if (tries <= 1) throw error;
		await later();
		return patiently(load, tries - 1);
	}
}

/** One file, asked for once. The build packs those that get smaller by it, because hardly any host packs a model. */
export async function fetched(name: string): Promise<Blob> {
	const place = named.get(name);
	if (!place) throw new Error(`There is no file ${name}`);
	const answer = await fetch(place);
	if (!answer.ok) throw new Error(`${answer.url} answered ${answer.status}`);
	const file = await answer.blob();
	const [one, two] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
	return one === 0x1f && two === 0x8b ? new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).blob() : file;
}

const get = (name: string): Promise<Blob | ImageBitmap> => {
	const coming = patiently(() => fetched(name));
	return name.endsWith('.webp') ? unpacked(coming) : coming;
};

/** A picture comes unpacked, everything else as it is. */
export function file(name: `${string}.webp`): Promise<ImageBitmap>;
export function file(name: string): Promise<Blob>;
export function file(name: string): Promise<Blob | ImageBitmap> {
	const coming = early.get(name) ?? get(name);
	early.delete(name);
	return coming;
}

/** Fetches what will be needed in a moment. Whoever asks for it hears of a failure, nobody else. */
function soon(names: string[]): void {
	for (const name of names) {
		if (early.has(name)) continue;
		const coming = get(name);
		coming.catch(() => {});
		early.set(name, coming);
	}
}

/** What the first picture is made of. `fine` is for large screens. */
export const first = (fine: boolean) => soon(['machine.glb', 'grind.webp', 'hands.webp', 'letters.webp', 'peel.webp', 'shop.webp', ...['atlas', 'raw-skin', 'raw-form'].map((name) => `${name}${fine ? '' : '-small'}.webp`)]);

/** Everything that belongs to one piece. */
export const piece = (id: string) => soon([...named.keys()].filter((name) => name.startsWith(id)));
