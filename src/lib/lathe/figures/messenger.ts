import { MathUtils, Mesh, type Group, type MeshPhysicalMaterial } from 'three';
import type { Make } from './figure.ts';
import { milled } from './milled.ts';
import { snap } from './snap.ts';

const looks = (group: Group): Record<string, MeshPhysicalMaterial> => ({
	blue: milled(group, { color: [0.019, 0.043, 0.14], film: [0.07, 0.025, 0.1], most: [5, 3.8], rough: [0.14, 0.2], smear: [0.03, 0.26], marks: [0.01, 0.1], inside: [0.048, 0.056, 0.08], tint: [0.7, 0.7] }),
	steel: milled(group, { color: [0.72, 0.71, 0.69], rough: [0.07, 0.2], smear: [0.02, 0.12], marks: [0.006, 0.06], inside: [0.05, 0.05, 0.05], tint: [0.45, 0.45], wave: 0.01 }),
	brass: milled(group, { color: [0.9, 0.62, 0.23], rough: [0.1, 0.1], smear: [0.03, 0.08], marks: [0.01, 0.06], inside: [0.05, 0.035, 0.015], tint: [0.9, 0.9], step: [0.8, 0.3], most: [2.4, 0.9] })
});

/** An end-to-end encrypted messenger: a padlock whose body is a speech bubble. Once it is cut free and stands still, it snaps shut. */
export const make: Make = async (load) => {
	const group = await load('messenger');
	const metal = looks(group);
	group.traverse((node) => {
		if (node instanceof Mesh) node.material = metal[(node.material as MeshPhysicalMaterial).name]!;
	});
	const shackle = group.getObjectByName('shackle')!;
	const rest = shackle.position.y;
	const lift = snap();
	let busy = 0;
	/** Which way round the bar it looks. One frame late, which does no harm. */
	const turn = () => Math.atan2(group.matrixWorld.elements[9]!, group.matrixWorld.elements[10]!);
	group.rotation.y = MathUtils.degToRad(-28);
	return {
		group,
		play(now, done, still) {
			const state = still ? { up: 0, busy: 0 } : lift(now, done >= 1, turn());
			shackle.position.y = rest + state.up;
			busy = state.busy;
		},
		busy: () => busy
	};
};
