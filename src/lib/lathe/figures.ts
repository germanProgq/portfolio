import { Group, Mesh, NormalBlending, Plane, ShaderChunk, Vector3, type Material } from 'three';
import type { Figure, Make } from './figures/figure.ts';
import { patiently, piece } from './files.ts';
import { model } from './loaders.ts';
import { wayAround } from './mill.ts';

export interface Cast {
	/** Stands on the bar: put it where the foot of the piece is, and turn it with the spindle. */
	stand: Group;
	play: NonNullable<Figure['play']>;
	busy: () => number;
	sway: number | undefined;
	/** Shows only what lies further out than this place on the bar, in the world. */
	free: (x: number) => void;
	/** How far from the axis the tip of the mill has to stay, with the steel cut down to `up` mm above the foot and the spindle at `turn`. */
	reach: (up: number, turn: number) => number;
	dispose: () => void;
}

const makers = import.meta.glob<{ make: Make }>(['./figures/*.ts', '!./figures/*.test.ts']);

// The fourth value at the corners of the models says what the metal is like there, not how solid it is.
ShaderChunk.color_fragment = ShaderChunk.color_fragment.replace('diffuseColor *= vColor', 'diffuseColor.rgb *= vColor.rgb');

/** Loads one figure, or nothing when the piece is simply turned. */
export async function figure(id: string): Promise<Cast | undefined> {
	const maker = makers[`./figures/${id}.ts`];
	if (!maker) return undefined;
	// Beside its code, not after it.
	piece(id);
	const { group, sway, play, busy } = await (await patiently(maker)).make(model);
	// The way of the mill is measured with every part where it is while the mill is at work.
	play?.(0, 0, false, false, 0);
	const reach = wayAround(group);
	const plane = new Plane(new Vector3(1, 0, 0), 0);
	const materials = new Set<Material>();
	group.traverse((node) => {
		if (!(node instanceof Mesh)) return;
		node.castShadow = node.receiveShadow = true;
		for (const material of [node.material].flat() as Material[]) materials.add(material);
	});
	// Without the last one the edge where the steel begins would be a staircase. What is blended over its ground has none.
	for (const material of materials) Object.assign(material, { clippingPlanes: [plane], clipShadows: true, alphaToCoverage: material.blending === NormalBlending });

	// Models stand upright and look at the reader. The bar lies along x, with its free end on the right.
	const upright = new Group();
	upright.rotation.z = -Math.PI / 2;
	upright.add(group);
	const stand = new Group();
	stand.add(upright);
	return {
		stand,
		play: (...moment) => play?.(...moment),
		busy: () => busy?.() ?? 0,
		sway,
		free: (x) => (plane.constant = -x),
		reach: (up, turn) => reach(up, Math.PI / 2 + turn),
		dispose() {
			group.traverse((node) => node instanceof Mesh && node.geometry.dispose());
			materials.forEach((material) => material.dispose());
		}
	};
}
