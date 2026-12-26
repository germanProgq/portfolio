import { RAW, STEP } from '../lathe/profile.ts';

/** In mm: a groove is no wider than this, and deeper than that. */
export const NARROW = 6;
const DEEP = 1;
/** It begins where the metal is this far below its surroundings, in mm. */
const RIM = 0.3;

/** Where it begins and ends, in mm from the free end, and the radius of its floor. */
export interface Groove {
	from: number;
	to: number;
	radius: number;
}

/** The outline as a ruler of this length feels it: whatever is narrower is filled up. Nothing is in front of the free end, and raw bar behind the last millimetre. */
function ruled(radii: Float32Array, long: number): Float32Array {
	const half = Math.round(long / 2 / STEP);
	const at = (i: number) => (i < 0 ? 0 : (radii[i] ?? RAW));
	const tops = Array.from({ length: radii.length + half * 2 }, (_, i) => {
		let top = 0;
		for (let d = 0; d <= half * 2; d++) top = Math.max(top, at(i - d));
		return top;
	});
	return radii.map((_, i) => Math.min(...tops.slice(i, i + half * 2 + 1)));
}

/** Every groove, from the free end on, and the outline without them. */
export function groovesOf(radii: Float32Array): { grooves: Groove[]; plain: Float32Array } {
	const near = ruled(radii, NARROW);
	const far = ruled(radii, NARROW * 2);
	const plain = radii.slice();
	const grooves: Groove[] = [];
	for (let from = 0; from < radii.length; from++) {
		let to = from;
		while (to < radii.length && near[to]! - radii[to]! > RIM) to++;
		if (to === from) continue;
		const radius = Math.min(...radii.subarray(from, to));
		const top = near[(from + to) >> 1]!;
		// Whatever goes on widening above the short ruler is a valley.
		if (top - radius > DEEP && far[(from + to) >> 1]! - top < (top - radius) / 2) {
			grooves.push({ from: from * STEP, to: to * STEP, radius });
			plain.set(near.subarray(from, to), from);
		}
		from = to;
	}
	return { grooves, plain };
}
