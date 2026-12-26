import type { Asked } from './unpacked.ts';

/** Runs in a worker. What it cannot unpack goes back empty. */
self.addEventListener('message', async ({ data, ports: [back] }: MessageEvent<Asked>) => {
	const image = await createImageBitmap(...data).catch(() => undefined);
	back!.postMessage(image, image ? [image] : []);
});
