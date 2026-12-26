export type Asked = [packed: Blob, how: ImageBitmapOptions];

/** Safari unpacks pictures on the page's own thread, and the first ones together take it 130 ms. A worker keeps that away from the page. */
function hire() {
	const worker = new Worker(new URL('./unpack.ts', import.meta.url), { type: 'module' });
	const gone = new Promise<undefined>((done) => worker.addEventListener('error', () => done(undefined), { once: true }));
	return (...asked: Asked) =>
		Promise.race([
			gone,
			new Promise<ImageBitmap | undefined>((done) => {
				const { port1, port2 } = new MessageChannel();
				port1.onmessage = ({ data }) => {
					done(data);
					port1.close();
				};
				worker.postMessage(asked, [port2]);
			})
		]);
}
let helper: ReturnType<typeof hire> | undefined;

/** Ready for the graphics card. An ordinary picture is unpacked when the card first asks for it, and until then the page stands still. */
export async function unpacked(coming: Promise<Blob>): Promise<ImageBitmap> {
	// It starts while the picture is on its way.
	helper ??= hire();
	const asked: Asked = [await coming, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }];
	return (await helper(...asked)) ?? createImageBitmap(...asked);
}
