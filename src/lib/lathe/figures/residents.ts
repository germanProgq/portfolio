import { Color, Mesh, NoColorSpace, Vector3, type Material } from 'three';
import type { Make } from './figure.ts';
import { rooms } from './rooms.ts';
import { baked, picture, worked } from './worked.ts';

/** Lamp 0 is the entrance, 1 the stairs, and every window has one of its own. */
const LAMPS = 98;
/** Light that brass throws at brass. Its picture only says how much there is. */
const BRASS = new Color(1.67, 0.86, 0.375).multiplyScalar(1.5);
/** By then everybody who is at home has switched the light on. */
const EVENING = 5;

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (t: number) => t * t * (3 - 2 * t);
const chance = (seed: number) => (((Math.sin(seed * 127.1 + 3.7) * 43758.5453) % 1) + 1) % 1;

/** How brightly a lamp burns, 0 to 1, `t` seconds after the house has been set free. The entrance is first, a few windows stay dark, a few come and go. */
export function burning(lamp: number, t: number): number {
	const start = lamp === 0 ? 0.4 : lamp === 1 ? 0.9 : 1.3 + 2.6 * chance(lamp);
	const on = ease(clamp((t - start) / 0.7));
	const habit = lamp < 2 ? 1 : chance(lamp + 0.5);
	if (habit < 0.13) return 0;
	if (habit > 0.32) return on;
	const period = 18 + 90 * habit;
	const at = Math.max(0, t - start) % period;
	return on * (1 - ease(clamp((at - period * 0.5) / 1.4)) + ease(clamp((at - period * 0.9) / 1.4)));
}

/** No two households buy the same bulbs. */
function bulb(lamp: number): Vector3 {
	if (lamp === 0) return new Vector3(1, 0.74, 0.44).multiplyScalar(3.1);
	if (lamp === 1) return new Vector3(1, 0.72, 0.42).multiplyScalar(1.5);
	const warm = chance(lamp + 0.2);
	return new Vector3(1, 0.56 + 0.2 * warm, 0.22 + 0.26 * warm).multiplyScalar(1.35 + 0.9 * chance(lamp + 0.8));
}

/** The apartment house: milled brass and dark bronze, and a light in every window that somebody comes home to. */
export const make: Make = async (load) => {
	const [group, pictures, glow] = await Promise.all([load('residents'), baked('residents'), picture('residents-glow', NoColorSpace)]);
	const bulbs = Array.from({ length: LAMPS }, (_, lamp) => bulb(lamp));
	const lamps = bulbs.map(() => new Vector3());
	const looks: Record<string, Material> = {
		metal: worked(pictures, { smear: 0.12, scratch: 0.06, wave: 0.03, dim: 2.5, hold: 0.5, mixed: true, lamps: { glow, value: lamps } }, { emissive: BRASS }),
		glass: rooms(lamps, pictures.open)
	};
	group.traverse((node) => {
		if (!(node instanceof Mesh)) return;
		const { name } = node.material as Material;
		node.material = Object.assign(looks[name]!, { name });
	});
	let free: number | undefined;

	return {
		group,
		play(now, done, still) {
			free = done < 1 ? undefined : (free ?? now);
			const t = still ? EVENING : free === undefined ? 0 : now - free;
			lamps.forEach((light, lamp) => light.copy(bulbs[lamp]!).multiplyScalar(burning(lamp, t)));
		}
	};
};
