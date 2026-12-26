import { career } from './profile.ts';

/** Shares of the usual light: over the cuts that were chosen, and over everything else meanwhile. */
const LIT = 1.35;
const DARK = 0.22;
/** How quickly the lamps follow. This way they are there after about 0.4 seconds. */
const HASTE = 13;

/**
 * The light over a place of the whole bar: a pool under every lamp, brightest in its middle. Beyond the shaft there is only
 * the light of the workshop. `up` is how far the surface looks up to the lamp, -1 to 1.
 */
export const overhead = /* glsl */ `
	uniform float uLamps[${career.length}];
	/** The middle of every cut, and how far it reaches from there. */
	const vec2 CUTS[${career.length}] = vec2[](${career.map(({ from, to }) => `vec2(${((from + to) / 2).toFixed(1)}, ${((to - from) / 2).toFixed(1)})`).join(', ')});
	float lampAt(float s, float up) {
		float most = 0.0;
		for (int i = 0; i < ${career.length}; i++) {
			float off = abs(s - CUTS[i].x);
			float inside = min(1.0, off / CUTS[i].y);
			float pool = (1.0 - 0.3 * inside * inside) * (1.0 - smoothstep(0.0, 5.5 + 2.5 * up, off - CUTS[i].y));
			most = max(most, (uLamps[i] - 1.0) * pool);
		}
		return 1.0 + most * (0.95 + 0.17 * up);
	}
`;

/** `glow` is the root of the light: equal steps of that look equal to the eye. */
interface Lamp {
	glow: number;
	speed: number;
}

/** A lamp `delta` seconds later, or at once if that is 0. A spring that does not swing: whatever it is told on its way, its light and its speed never jump. */
function follow({ glow, speed }: Lamp, light: number, delta: number): Lamp {
	const goal = Math.sqrt(light);
	if (delta === 0) return { glow: goal, speed: 0 };
	const off = glow - goal;
	const pull = speed + HASTE * off;
	const left = Math.exp(-HASTE * delta);
	return { glow: goal + (off + pull * delta) * left, speed: (speed - HASTE * pull * delta) * left };
}

/** One lamp over every cut of the shaft, and the light of the workshop around it. */
export function lamps() {
	let room: Lamp = { glow: 1, speed: 0 };
	let over = career.map(() => room);
	const cuts = { value: over.map(() => 1) };
	return {
		/** What the lamp over a cut gives, for one part of light from the workshop. */
		cuts,
		room: () => room.glow ** 2,
		/** `lit` names what stands in the light. Without it everything does. */
		turn(lit: readonly string[] | undefined, delta: number) {
			room = follow(room, lit ? DARK : 1, delta);
			over = over.map((lamp, i) => follow(lamp, lit ? (lit.includes(career[i]!.id) ? LIT : DARK) : 1, delta));
			cuts.value = over.map(({ glow }) => (glow / room.glow) ** 2);
		}
	};
}
