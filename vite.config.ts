import { gzipSync } from 'node:zlib';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/** Hardly any host packs a model on its way out, so it is packed here, and the page unpacks it (files.ts). */
const pack: Plugin = {
	name: 'pack',
	generateBundle(_, bundle) {
		for (const file of Object.values(bundle)) {
			if (file.type !== 'asset' || !/\.(glb|mp3)$/.test(file.fileName)) continue;
			const packed = gzipSync(file.source, { level: 9 });
			if (packed.length < file.source.length * 0.95) file.source = packed;
		}
	}
};

/** Empty at the top of a domain, "/portfolio" when the address ends in that folder. */
const base = new URL(process.env.VITE_SITE ?? 'http://localhost').pathname.replace(/\/$/, '') as '' | `/${string}`;

export default defineConfig({
	plugins: [
		pack,
		sveltekit({
			adapter: adapter({ strict: true, precompress: true }),
			paths: { base },
			// The styles lie in the page itself: on a slow line the first words need one request less.
			inlineStyleThreshold: 80_000,
			csp: {
				directives: {
					'default-src': ['self'],
					// The 3D model is unpacked by a small WebAssembly decoder.
					'script-src': ['self', 'wasm-unsafe-eval'],
					'style-src': ['self', 'unsafe-inline'],
					// The pictures inside a model are unpacked in memory before they are used.
					'img-src': ['self', 'blob:'],
					'connect-src': ['self', 'blob:'],
					'object-src': ['none'],
					'base-uri': ['none'],
					'form-action': ['none']
				}
			}
		})
	],
	// The oldest browsers that get the whole page. The 3D needs Safari 16.4, everything else has all of it.
	build: { target: ['chrome109', 'edge109', 'firefox115', 'safari15.4', 'ios15.4'] },
	test: {
		environment: 'node',
		// Some of them walk the whole career in small steps.
		testTimeout: 180_000,
		include: ['src/**/*.test.ts'],
		coverage: {
			provider: 'v8',
			// Every file the tests touch counts. The ones that only draw or play sound are covered by the browser tests in test/.
			reporter: ['text'],
			thresholds: { lines: 80 }
		}
	}
});
