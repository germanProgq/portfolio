import { BufferAttribute, BufferGeometry, Mesh, NoColorSpace, SRGBColorSpace, Vector3 } from 'three';
import { texture as fetchTexture } from '../loaders.ts';
import type { Make } from './figure.ts';
import { awaken, fade, signal, type Lamps } from './signal.ts';
import { coat } from './traffic-coat.ts';
import { glass } from './traffic-glass.ts';

const off: Lamps = [0, 0, 0];
const go: Lamps = [0, 0, 1];
/** Cosine of the angle within which it looks at the visitor. */
const AHEAD = 0.96;

const picture = async (name: 'masks' | 'light', colorSpace: string) => {
	const texture = await fetchTexture(`traffic-${name}`);
	return Object.assign(texture, { colorSpace, anisotropy: 4 });
};

/** The same shape with its UVs moved. The three segments share one mesh, but not their light, dirt and grain. */
function moved({ index, attributes }: BufferGeometry, u: number, v: number): BufferGeometry {
	const shift = (uv: BufferGeometry['attributes'][string]) =>
		new BufferAttribute(Float32Array.from({ length: uv.count * 2 }, (_, i) => (i % 2 ? uv.getY(i >> 1) + v : uv.getX(i >> 1) + u)), 2);
	const { uv, uv1 } = attributes;
	return Object.assign(new BufferGeometry(), { index, attributes: { ...attributes, uv: shift(uv!), ...(uv1 && { uv1: shift(uv1) }) } });
}

/** A traffic light, 1:10. It tests its lamps once it has been cut free and stands still, then runs its round. */
export const make: Make = async (load) => {
	const [group, masks, light] = await Promise.all([load('traffic'), picture('masks', NoColorSpace), picture('light', SRGBColorSpace)]);
	const lamps = { value: new Vector3() };
	const [coated, lit] = [coat(masks, light, lamps), glass(lamps)];
	group.traverse((node) => {
		if (!(node instanceof Mesh)) return;
		// segment0, lens0 and so on, from the bottom up; whatever has no number is there once.
		const k = Number(/\d$/.exec(node.name)?.[0] ?? 0);
		const lens = node.name.startsWith('lens');
		node.material = lens ? lit : coated;
		node.geometry = lens ? moved(node.geometry, k, 0) : moved(node.geometry, (k & 1) / 2, -(k >> 1) / 2);
	});

	const faces = new Vector3();
	const faced = new Vector3();
	let awake: number | undefined;
	let last = 0;
	return {
		group,
		play(now, done, still) {
			const since = still ? Infinity : Math.max(1e-3, now - last);
			last = now;
			group.getWorldDirection(faces);
			awake = awaken(awake, now, done === 1 && !still, faces.z > AHEAD, faces.distanceTo(faced) / since);
			faced.copy(faces);
			const wanted = still ? go : awake === undefined ? off : signal(now - awake);
			lamps.value.fromArray(lamps.value.toArray().map((level, i) => fade(level, wanted[i]!, since)));
		}
	};
};
