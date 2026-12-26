import { MathUtils, Mesh, type Group, type MeshPhysicalMaterial } from 'three';
import type { Make } from './figure.ts';
import { milled } from './milled.ts';

const aluminium = [0.91, 0.92, 0.92] as const;
/** What the hollows between the cells reflect: their own dark floor. */
const hollow = [0.05, 0.055, 0.055] as const;

const looks = (group: Group): Record<string, MeshPhysicalMaterial> => ({
	face: milled(group, {
		color: aluminium,
		rough: [0.14, 0.14],
		smear: [0.16, 0.16],
		marks: [0.17, 0.17],
		inside: hollow,
		tint: [0.7, 0.7],
		fly: { radius: 34, at: [0, 29.5], way: 160 },
		step: [0.6, 0.1],
		card: 0.3
	}),
	cut: milled(group, { color: aluminium, rough: [0.08, 0.2], smear: [0.03, 0.17], marks: [0.006, 0.09], inside: hollow, tint: [0.5, 0.15], card: 0.5 }),
	dark: milled(group, { color: [0.02, 0.021, 0.024], metalness: 0.4, rough: [0.36, 0.36], smear: [0.1, 0.1], marks: [0.05, 0.05], inside: [0.15, 0.155, 0.155], step: [1.7, 0.024] })
});

/** The Veltos mark, milled from one block of aluminium. A dark plate between the cells holds them together. */
export const make: Make = async (load) => {
	const group = await load('veltos');
	const metal = looks(group);
	group.traverse((node) => {
		if (node instanceof Mesh) node.material = metal[(node.material as MeshPhysicalMaterial).name]!;
	});
	group.rotation.y = MathUtils.degToRad(-22.5);
	// Turned any further, the flat face mirrors nothing but one lamp, or none at all.
	return { group, sway: MathUtils.degToRad(3.5) };
};
