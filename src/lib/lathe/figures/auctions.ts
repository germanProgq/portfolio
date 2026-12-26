import { Color, Group, Mesh, MeshBasicMaterial, NoColorSpace, Vector3, type Material, type Object3D } from 'three';
import type { Make } from './figure.ts';
import { baked, picture, worked } from './worked.ts';

/** Upper edge of the box, in mm above the bottom of the piece. */
const RIM = 50.6;
/** The front of the box looks 25.6 degrees to the left: this is the line along it. */
const ALONG = new Vector3(Math.cos(0.447), 0, Math.sin(0.447));
/** Millimetres the lid rises, how often, and how long it falls when it has to be shut at once, in seconds. */
const LIFT = 5.4;
const EVERY = 15;
const FALL = 0.25;
const LAMP = new Color(3.4, 1.4, 0.32);

const ease = (t: number) => t * t * (3 - 2 * t);
const span = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)));
/** Copper on copper: the lid hops once, `t` seconds after it has come down. */
const knock = (t: number) => 0.2 * span(t, 0, 0.2) * (1 - span(t, 0, 0.2));

/** How far the lid is up, 0 to 1, `t` seconds after the box has come to rest: up on a breath, down on its own weight, and one small knock. */
export function lift(t: number): number {
	const up = 1 - (1 - span(t, 0.8, 2.1)) ** 3;
	const down = span(t, 3.9, 4.35) ** 2;
	const breath = 0.05 * Math.sin((t - 2.1) * 3.4) * ease(span(t, 2.1, 2.6)) * (1 - down);
	return up * (1 - down) + knock(t - 4.35) + breath;
}

/** The lid from one frame to the next: it only rises while the box rests, and when the rest ends it drops from wherever it is. */
export function lid(): (now: number, resting: boolean) => number {
	let since: number | undefined;
	let [up, high, dropped] = [0, 0, 0];
	return (now, resting) => {
		if (resting && up === 0) since ??= now;
		if (!resting && since !== undefined) [since, high, dropped] = [undefined, up, now];
		const fallen = now - dropped;
		return (up = since === undefined ? high * (1 - span(fallen, 0, FALL) ** 2 + knock(fallen - FALL)) : lift((now - since) % EVERY));
	};
}

/** A parent for one part of the model: the packed part itself keeps its scale and place. */
function hinge(part: Object3D, height: number): Group {
	const group = new Group();
	const parent = part.parent!;
	group.position.y = height;
	part.position.y -= height;
	return parent.add(group.add(part)) && group;
}

/** The gift box: polished copper, a brushed lid, red satin. While it rests in front of the visitor the lid lifts a little, and it is lit inside. */
export const make: Make = async (load) => {
	const [group, pictures, glow] = await Promise.all([load('auctions'), baked('auctions'), picture('auctions-glow', NoColorSpace)]);
	const light = new Color(0, 0, 0);
	const lamp = { glow, value: light };
	const looks: Record<string, Material> = {
		metal: worked(pictures, { smear: 0.35, scratch: 0.06, wave: 0.08, dim: 20, hold: 0.5, mixed: true, lamp }),
		satin: worked(pictures, { smear: 0.3, scratch: 0.03, wave: 0.08, dim: 1.5, hold: 0.5, satin: true, lamp }, { metalness: 0.9, ior: 1.8 }),
		light: Object.assign(new MeshBasicMaterial({ vertexColors: true }), { color: light })
	};
	group.traverse((node) => {
		if (!(node instanceof Mesh)) return;
		const { name } = node.material as Material;
		node.material = Object.assign(looks[name]!, { name });
	});
	const [top, bow] = ['lid', 'bow'].map((name) => hinge(group.getObjectByName(name)!, RIM)) as [Group, Group];
	const height = lid();
	let [before, up, pace] = [0, 0, 0];

	return {
		group,
		play(now, _, still, resting) {
			const was = up;
			up = still ? 0 : height(now, resting);
			const delta = now - before;
			before = now;
			if (delta > 0) pace += ((up - was) / delta - pace) * (1 - Math.exp(-delta * 25));
			for (const part of [top, bow]) {
				part.position.y = RIM + up * LIFT;
				part.quaternion.setFromAxisAngle(ALONG, -0.045 * up);
			}
			// Satin is slower than copper: it sinks when the lid rises and flies up when it drops.
			bow.scale.y = 1 - 0.02 * pace;
			light.copy(LAMP).multiplyScalar(Math.max(0, up) ** 0.6);
		}
	};
};
