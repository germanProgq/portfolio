import { Mesh, MeshPhysicalMaterial, Vector3, type BufferAttribute, type Group, type Texture } from 'three';
import type { Figure, Make } from './figure.ts';
import { createFace, type Face } from './milky-face.ts';
import { awake, contact, gaze, lazily, moodAt, rested, type Spot } from './milky-life.ts';
import { spill } from './milky-spill.ts';
import { vinyl } from './milky-vinyl.ts';

/** How much stronger the normals are stored than they are. */
const GAIN = 2;
/** Seconds a pointer has to lie still before she looks at the visitor again, and how fast her eyes follow it. */
const BORED = 3.5;
const LAZY = 4;

/** Seconds the milk runs once she has come to rest. */
const RUNS = 2.6;
/** A place in the milk before her shoes. */
const FRONT = new Vector3(0, 11.3, 11);

const ahead: Spot = { x: 0, y: 0 };
/** Where the pointer is, in screen heights from the middle, right and up. One for all, as nobody says when a figure is thrown away. */
const pointer = { x: 0, y: 0, moved: false };
let listening = false;

function listen() {
	if (listening) return;
	listening = true;
	addEventListener(
		'pointermove',
		({ clientX, clientY }) => Object.assign(pointer, { x: (clientX - innerWidth / 2) / innerHeight, y: 0.5 - clientY / innerHeight, moved: true }),
		{ passive: true }
	);
}

/** Puts vinyl on her body, a wet coat on the milk under her and a living print on her face. */
function dress(skin: Mesh, milk: Mesh, plate: Mesh): Face {
	const { map, normalMap, aoMap } = skin.material as MeshPhysicalMaterial;
	// Where she turns away from the visitor, the colour of one patch of her skin would run into the next.
	for (const texture of [map, normalMap, aoMap]) texture!.anisotropy = 4;
	const body = new MeshPhysicalMaterial({ map, normalMap, aoMap, roughnessMap: aoMap, roughness: 1, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.3 });
	body.normalScale.set(1 / GAIN, -1 / GAIN);
	const wet = body.clone();
	Object.assign(wet, { clearcoat: 1, clearcoatRoughness: 0.04 });
	skin.material = vinyl(body);
	milk.material = vinyl(wet, { off: 0 });

	const { material, face } = createFace((plate.material as MeshPhysicalMaterial).emissiveMap as Texture);
	// The print lies on the skin, so it is as dark in the shade of her hair as the skin is, and as light.
	material.aoMap = aoMap!.clone();
	material.aoMap.channel = 1;
	plate.material = vinyl(material, { bare: '1.0' });
	plate.renderOrder = 1;
	return face;
}

/** The milk that runs over the edge of her foot. It is painted with one spot from the front of the dish. */
function brim(milk: Mesh): { drops: Mesh; pour: (share: number) => void } {
	const { position, uv } = milk.geometry.attributes as { position: BufferAttribute; uv: BufferAttribute };
	const at = new Vector3();
	const near = Array.from({ length: position.count }, (_, i) => milk.localToWorld(at.fromBufferAttribute(position, i)).distanceTo(FRONT));
	const i = near.indexOf(Math.min(...near));
	const { shape, pour } = spill([uv.getX(i), uv.getY(i)]);
	return { drops: new Mesh(shape, milk.material), pour };
}

/** Follows her face across the screen, in the same measure as the pointer, and knows where the camera is for her. */
function watch(plate: Mesh): { spot: Vector3; eye: Vector3 } {
	const spot = new Vector3();
	const eye = new Vector3(0, 0, 1);
	plate.geometry.computeBoundingSphere();
	const { center } = plate.geometry.boundingSphere!;
	plate.onBeforeRender = (_renderer, _scene, camera) => {
		spot.copy(center).applyMatrix4(plate.matrixWorld).project(camera);
		spot.set((spot.x * innerWidth) / innerHeight / 2, spot.y / 2, 0);
		plate.worldToLocal(eye.setFromMatrixPosition(camera.matrixWorld)).sub(center);
	};
	return { spot, eye };
}

/** She sleeps in the steel, wakes up when the last of it has gone, and then keeps an eye on the visitor and their pointer. */
function live(face: Face, plate: Mesh, pour: (share: number) => void): NonNullable<Figure['play']> {
	const { spot, eye } = watch(plate);
	let last = 0;
	let was = Infinity;
	let free = 0;
	let rest = Infinity;
	let look = ahead;
	let poured = 0;
	const run = (share: number) => share !== poured && pour((poured = share));
	return (now, done, still, _resting, off) => {
		if (still) {
			run(Math.floor(done));
			Object.assign(face, awake, { look: ahead, blinking: false });
			// Nothing moves in a still picture, so a change of face has to be over at once.
			face.update(0.1);
			return face.update(0.1);
		}
		const delta = Math.min(0.1, Math.max(0, now - last));
		last = now;
		const aside = Math.atan2(eye.x, eye.z);
		free = rested(free, done, { aside, rate: (aside - was) / delta }, delta);
		was = aside;
		run(Math.min(1, free / RUNS));
		rest = pointer.moved ? 0 : rest + delta;
		pointer.moved = false;
		const [here, there] = [contact(eye), rest < BORED ? gaze(pointer, spot) : ahead];
		look = lazily(look, { x: here.x + there.x, y: here.y + there.y }, delta, LAZY);
		Object.assign(face, moodAt(free, off), { look, blinking: true });
		face.update(delta);
	};
}

export const make: Make = async (load) => {
	const group: Group = await load('milky');
	const [skin, milk, plate] = ['skin', 'milk', 'face'].map((name) => group.getObjectByName(name) as Mesh);
	const face = dress(skin, milk, plate);
	const { drops, pour } = brim(milk);
	group.add(drops);
	listen();
	return { group, play: live(face, plate, pour) };
};
