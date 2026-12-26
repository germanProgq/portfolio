import { Finish } from './finish.ts';
import { LENGTH, SAMPLES } from './profile.ts';

/** Along a straight run every fourth place still gets a ring, because the light of the lamps changes along it. */
const SPARSE = 4;
/** A bend is known this many places away: the shader looks so far ahead for a wall. */
const NEAR = 3;
/** Millimetres by which the outline may leave the straight line from one place to the next but one. A quarter of a pixel at most, once four of them are one. */
const STRAIGHT = 0.004;

/**
 * Picks the rings of corners that the outline needs, all where it bends and few where it runs straight. The picture is the same,
 * but a card works out every pixel anew for every triangle that touches it, and most of them were thinner than two pixels.
 * `out` gets their places in millimetres. What is left over lies at the far end.
 */
export function rings(data: Float32Array, out: Float32Array): void {
	const last = out.length - 1;
	const each = (SAMPLES - 1) / last;
	const at = (i: number) => Math.min(last, Math.max(0, i)) * each * 4;
	const bends = (i: number) => {
		const radius = data[at(i)]!;
		const [before, after] = [data[at(i - 1)]! - radius, data[at(i + 1)]! - radius];
		const finish = data[at(i) + 2]!;
		// The saw left a lip at the very end, and thread and slots are cut into the mesh itself.
		return i <= NEAR || Math.abs(before + after) > STRAIGHT || Math.abs(after) > LENGTH / last || finish === Finish.Thread || finish === Finish.Slots;
	};
	let count = 0;
	let until = NEAR;
	for (let i = 0; i <= last; i++) {
		if (bends(i + NEAR)) until = i + 2 * NEAR;
		if (i <= until || i % SPARSE === 0 || i === last) out[count++] = (i * LENGTH) / last;
	}
	out.fill(LENGTH, count);
}
