import {
	BufferAttribute,
	Color,
	Group,
	InstancedMesh,
	Matrix4,
	Mesh,
	MeshPhysicalMaterial,
	NoColorSpace,
	RepeatWrapping,
	Vector3,
	type BufferGeometry,
	type Material,
	type Object3D
} from 'three';
import { pointed } from './insert.ts';
import { model as fetchModel, texture as fetchTexture } from './loaders.ts';
import { looks, metal, type Maps } from './metal.ts';
import { knurler } from './wheel.ts';

export interface Machine {
	/** Its front face is at x = 0. It turns around x. */
	chuck: Group;
	/** 0: the jaws hold a bar of 60 mm. 1: they stand 3 mm off it. */
	grip: (open: number) => void;
	/** The painted spindle housing the chuck sits on. Wide screens see it. */
	housing: Group;
	tool: Group;
	/** The same holder with the insert that cuts the thread. */
	thread: Group;
	/** The wheel for the knurls, and how to roll it along on the bar. */
	knurl: Group;
	roll: (turn: number) => void;
	/** A ball-nose cutter in its spindle, for the milled part. The tip is at the origin, like that of the turning tool. */
	mill: Group;
	spinMill: (angle: number) => void;
	centre: Group;
	dispose: () => void;
}

/** Lettering: burnt dark into bright steel, burnt light into black steel, or struck with a punch. */
const inks = { ink: { shade: 0.018, depth: 0.4 }, laser: { shade: 0.3, depth: 0.2 }, stamp: { shade: 0.018, depth: 1.6 } };

const OPEN = 3;
/** Turns of the key for those 3 mm. */
const KEY = 0.55;

/** Every shadow is drawn a second time: only the parts whose shadow falls on something in the picture throw one. */
const THROWING = ['jaw', 'tool', 'cutter', 'spindle'];

/** A part that stands in the machine many times, and the empty nodes that say where. */
type Copies = [meshes: InstancedMesh[], places: Object3D[]];
type Parts = ReturnType<typeof partsOf>;

function meshesIn(root: Object3D): Mesh[] {
	const found: Mesh[] = [];
	root.traverse((child) => child instanceof Mesh && found.push(child));
	return found;
}

function under(root: Object3D, kind: string): Object3D[] {
	const found: Object3D[] = [];
	root.traverse((child) => child.name.startsWith(`${kind}_`) && found.push(child));
	return found;
}

/** In the model the spindle stands upright. Here it lies along x. */
function lay(...parts: Object3D[]): Group {
	const bed = new Group().add(...parts);
	bed.rotation.z = -Math.PI / 2;
	return bed;
}

/** The file keeps small whole numbers with a scale on the node. The shader needs millimetres. */
function inMillimetres({ geometry, matrixWorld }: Mesh): void {
	const small = geometry.getAttribute('position');
	const spots = new BufferAttribute(new Float32Array(small.count * 3), 3);
	const point = new Vector3();
	for (let i = 0; i < small.count; i++) spots.setXYZ(i, ...point.fromBufferAttribute(small, i).applyMatrix4(matrixWorld).toArray());
	geometry.setAttribute('position', spots);
	geometry.computeBoundingSphere();
}

/** Puts the copies where their nodes are now. */
function settle(root: Object3D, sets: Copies[]): void {
	root.updateMatrixWorld(true);
	const back = new Matrix4().copy(root.matrixWorld).invert();
	const spot = new Matrix4();
	for (const [meshes, places] of sets) {
		places.forEach((place, i) => meshes.forEach((mesh) => mesh.setMatrixAt(i, spot.multiplyMatrices(back, place.matrixWorld))));
		for (const mesh of meshes) {
			mesh.instanceMatrix.needsUpdate = true;
			mesh.computeBoundingSphere();
		}
	}
}

/** The stage flips a tool with scale.y = -1 to bring it in from below. A real one is turned over: its letters and its helix stay as they are. */
function eitherSide(...parts: Object3D[]): Group {
	const outside = new Group();
	const inside = new Group().add(...parts);
	inside.updateMatrixWorld = function (force) {
		this.scale.x = outside.scale.y;
		Group.prototype.updateMatrixWorld.call(this, force);
	};
	return outside.add(inside);
}

async function loadMaps(sharp: number, fine: boolean): Promise<Maps> {
	const load = async (name: 'atlas' | 'atlas-small' | 'grind' | 'hands' | 'peel' | 'letters') => {
		const texture = await fetchTexture(name);
		texture.colorSpace = NoColorSpace;
		texture.wrapS = texture.wrapT = RepeatWrapping;
		texture.anisotropy = sharp;
		return texture;
	};
	const [atlas, grind, hands, peel, letters] = await Promise.all([load(fine ? 'atlas' : 'atlas-small'), load('grind'), load('hands'), load('peel'), load('letters')]);
	return { atlas, grind, hands, peel, letters };
}

function materials(maps: Maps, taps: number): Record<string, Material> {
	const metals = Object.entries(looks).map(([name, look]) => [name, metal(look, maps, taps)]);
	const letters = Object.entries(inks).map(([name, { shade, depth }]) => {
		const ink = new MeshPhysicalMaterial({
			color: new Color(shade, shade, shade), roughness: 0.62, metalness: 0.2, transparent: true, alphaMap: maps.letters, bumpMap: maps.letters, bumpScale: -depth,
			depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
		});
		return [name, ink];
	});
	return Object.fromEntries([...metals, ...letters]);
}

/** What the file holds, by name, and every part in its own material. */
function partsOf(model: Object3D, made: Record<string, Material>) {
	model.updateMatrixWorld(true);
	meshesIn(model).forEach(inMillimetres);
	const node = (name: string) => model.getObjectByName(name) as Object3D;
	const look = (mesh: Mesh) => made[(mesh.material as Material).name];
	const dress = <T extends Mesh>(mesh: T, name: string): T => {
		mesh.castShadow = THROWING.includes(name);
		mesh.receiveShadow = true;
		return mesh;
	};
	const single = (name: string, insert?: (made: BufferGeometry) => BufferGeometry) =>
		meshesIn(node(name)).map((mesh) => dress(new Mesh(insert && (mesh.material as Material).name === 'insert' ? insert(mesh.geometry) : mesh.geometry, look(mesh)), name));
	const copies = (name: string, places: Object3D[]): Copies => [meshesIn(node(name)).map((mesh) => dress(new InstancedMesh(mesh.geometry, look(mesh), places.length), name)), places];
	return { node, single, copies };
}

/** The scroll moves all jaws together, and the key turns it. */
function chuckOf({ node, single, copies }: Parts) {
	const spots = node('chuck');
	const jaws = under(spots, 'jaw');
	const pinions = under(spots, 'pinion');
	const sets = ['jaw', 'pinion', 'bolt', 'crumb'].map((kind) => copies(kind, under(spots, kind)));
	const repeated = sets.flatMap(([meshes]) => meshes);
	jaws.forEach((jaw, i) => jaw.add(...single(`ink_jaw_${i + 1}`)));
	const shut = pinions.map((pinion) => pinion.quaternion.clone());
	let held = -1;
	const grip = (open: number) => {
		if (open === held) return;
		held = open;
		for (const jaw of jaws) jaw.position.set(OPEN * open, 0, 0).applyQuaternion(jaw.quaternion);
		pinions.forEach((pinion, i) => pinion.quaternion.copy(shut[i]!) && pinion.rotateY(open * KEY * 2 * Math.PI));
		settle(spots, sets);
	};
	grip(0);
	const chuck = new Group().add(lay(...single('body'), ...single('ink_body'), ...repeated, spots));
	return { chuck, grip, repeated };
}

function housingOf({ node, single, copies }: Parts) {
	const nose = node('nose');
	const nuts = copies('bolt', under(nose, 'bolt'));
	settle(nose, [nuts]);
	return { housing: new Group().add(lay(...single('housing'), ...nuts[0])), nuts: nuts[0] };
}

/** The stage turns the whole centre with the bar, but on a live centre only the point runs along. */
function centreOf({ single }: Parts): Group {
	const centre = new Group();
	const still = new Group().add(lay(...single('centre'), ...single('ink_centre')));
	still.updateMatrixWorld = function (force) {
		this.rotation.x = -centre.rotation.x;
		Group.prototype.updateMatrixWorld.call(this, force);
	};
	return centre.add(lay(...single('point')), still);
}

/** Chuck, tools and tailstock, modelled in Blender and turned so the bar runs along -x. `fine` is for large screens. */
export async function loadMachine(taps: number, fine: boolean): Promise<Machine> {
	const [model, maps] = await Promise.all([
		fetchModel('machine'),
		loadMaps(taps < 5 ? 4 : 8, fine)
	]);
	const made = materials(maps, taps);
	const parts = partsOf(model, made);
	const { single } = parts;
	const { chuck, grip, repeated } = chuckOf(parts);
	const { housing, nuts } = housingOf(parts);
	const cutter = new Group().add(...single('cutter'), ...single('ink_cutter'));
	const thread = eitherSide(...single('tool', pointed), ...single('ink_tool'));
	const { knurl, roll } = knurler([...single('tool'), ...single('ink_tool')], made);

	return {
		chuck,
		grip,
		housing,
		tool: eitherSide(...single('tool'), ...single('ink_tool')),
		thread,
		knurl,
		roll,
		mill: eitherSide(cutter, ...single('spindle'), ...single('ink_spindle')),
		spinMill: (angle) => void (cutter.rotation.y = -angle),
		centre: centreOf(parts),
		dispose() {
			[model, thread, knurl].flatMap(meshesIn).forEach(({ geometry }) => geometry.dispose());
			[...repeated, ...nuts, ...Object.values(made), ...Object.values(maps)].forEach((thing) => thing.dispose());
		}
	};
}
