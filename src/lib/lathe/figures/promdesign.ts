import { Mesh, NoColorSpace, type Material } from 'three';
import { drawing } from './drawing.ts';
import type { Make } from './figure.ts';
import { picture, worked } from './worked.ts';

const TAU = Math.PI * 2;
/** Where the lead waits, in radians from the right towards the viewer, and how much of the circle is drawn by then. */
const START = -0.55;
const BEGUN = 2.5;
/** How far it has gone in a picture that stands still: there its legs are seen side by side. */
const REST = 0.95;
/** Seconds for one circle, and seconds the hand takes to begin. */
const ROUND = 16;
const WAIT = 0.7;
const GATHER = 1.8;

/** How far the lead has travelled, in radians, `t` seconds after the compass has been set free. */
export function drew(t: number): number {
	const on = Math.max(0, t - WAIT);
	const gathered = Math.min(on, GATHER);
	return (TAU / ROUND) * (gathered ** 2 / (2 * GATHER) + on - gathered);
}

/** A bow compass that stands on a plate of blued steel and draws. */
export const make: Make = async (load) => {
	const [group, open] = await Promise.all([load('promdesign'), picture('promdesign-open', NoColorSpace)]);
	const steel = { smear: 0.25, scratch: 0.04, wave: 0.012, dim: 2, hold: 0.5, mixed: true };
	const plate = worked({}, { smear: 0.5, scratch: 0.05, wave: 0, taps: 13 });
	const looks: Record<string, Material> = { metal: worked({ open }, steel), knurl: worked({ open }, steel, { flatShading: true }), plate };
	const drawn = drawing(plate);
	group.traverse((node) => {
		if (!(node instanceof Mesh)) return;
		const { name } = node.material as Material;
		node.material = Object.assign(looks[name]!, { name });
	});
	const compass = group.getObjectByName('compass')!;
	let free: number | undefined;

	return {
		group,
		play(now, done, still) {
			free = done < 1 ? undefined : (free ?? now);
			const way = still ? REST : free === undefined ? 0 : drew(now - free);
			drawn.value = [(START + way) % TAU, still ? TAU : Math.min(TAU, BEGUN + way)];
			compass.rotation.y = -START - way;
		}
	};
};
