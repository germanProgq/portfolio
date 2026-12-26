/** A stretch of `src/lib/files/sound/effects.mp3`, in seconds. */
export type Take = readonly [start: number, length: number];

/** Every loop, and both layers of the music, run on for this long on either side, so that no seam lies at the edge of a file. */
export const ROLL = 0.08;
/** One round of each layer of the music: 24 bars and 8. They stay together because one is exactly three times the other. */
export const ROUND = { calm: 80, lively: 80 / 3 };
/** One beat of the music, 72 a minute. */
export const BEAT = 60 / 72;

/** Where each recording lies. Finished pieces ring in the order in which they are cut: the shaft, then the parts in `parts.ts`. */
export const takes = {
	idle: [[0.18, 7]],
	fine: [[7.43, 5.6]],
	heavy: [[13.28, 5.8]],
	part: [[19.33, 3.6]],
	mill: [[23.18, 5.6]],
	slide: [[29.03, 3.2]],
	rush: [[32.48, 4.4]],
	room: [[37.13, 12.5]],
	echo: [[49.8, 1.5], [51.39, 1.5]],
	on: [[52.98, 1.1]],
	off: [[54.17, 0.95]],
	open: [[55.21, 0.25934], [55.5593, 0.25934]],
	shut: [[55.9087, 0.56], [56.5587, 0.56]],
	bite: [[57.2087, 0.19646], [57.4952, 0.2], [57.7852, 0.19868], [58.0738, 0.2], [58.3638, 0.2]],
	free: [[58.6538, 0.48], [59.2238, 0.48]],
	chips: [[59.7938, 1.07], [60.9538, 0.7183]],
	ring: [
		[61.7621, 2.6], [64.4521, 2.6], [67.1421, 1.4], [68.6321, 2.6], [71.3221, 2.6],
		[74.0121, 2.4], [76.5021, 1.76714], [78.3593, 2.6], [81.0493, 2.6], [83.7393, 2.6]
	],
	paper: [[86.4293, 1.78], [88.2993, 1.42168]],
	print: [[89.811, 1.25]],
	tear: [[91.1509, 0.4]]
} as const satisfies Record<string, readonly Take[]>;
