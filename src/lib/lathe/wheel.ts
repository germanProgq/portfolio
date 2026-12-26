import { BufferAttribute, BufferGeometry, ExtrudeGeometry, Group, LatheGeometry, Mesh, Shape, Vector2, Vector3, type Material } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { KNURL, REELS, WHEEL } from './finish.ts';

/** The knurling tool: a wheel in a fork, on the shank and in the post of the turning tool. Like every tool it has its tip at the origin. */

const TAU = Math.PI * 2;
const TEETH = Math.floor((TAU * WHEEL.radius) / KNURL);
/** Turns of the wheel for one of the bar. Counted in teeth, or the two would not fit into each other. */
export const ROLLS = Math.floor((TAU * REELS[0]!.radius) / KNURL) / TEETH;
const DEEP = 0.62;

/** The fork: half its width and depth, half the slot, and its heights. Then how much its edges are broken, and how round its foot is. */
const FORK = { wide: 10.5, slot: 4.4, foot: 2.6, roof: 21.4, top: 44, broken: 0.6, round: 12 };
/** The shank stands beside the tip of the turning tool, and the wheel right below it. Its lower end comes down to the fork. */
const SHANK = { x: -4, z: 10, top: 176, longer: 1.21 };
/** The post of the turning tool begins above this height. */
const POST = 80;

/** Two places in the atlas of the machine: open to the room, and deep in a slot. */
const OPEN = [0.0902, 0.0283];
const CLOSED = [0.471, 0.6501];

/** Adds what the metal of the machine is told besides its shape: how open it is to the room, and how sharp an edge. */
function dressed(geometry: BufferGeometry, tell: (corner: number, spots: BufferAttribute) => { open: boolean; edge: boolean }): BufferGeometry {
	const spots = geometry.getAttribute('position') as BufferAttribute;
	const told = Array.from({ length: spots.count }, (_, i) => tell(i, spots));
	geometry.setAttribute('uv', new BufferAttribute(new Float32Array(told.flatMap(({ open }) => (open ? OPEN : CLOSED))), 2));
	geometry.setAttribute('color', new BufferAttribute(new Float32Array(told.flatMap(({ edge }) => [Number(edge), 0, 0, 1])), 4));
	return geometry;
}

/** Ridges cross each other all around the wheel, with a pit between them: the opposite of what it leaves on the bar. It stands upright here. */
export function tread(): BufferGeometry {
	const [rows, all] = [7, TEETH * 2];
	const ridge = (i: number, j: number) => (i + j) % 2 === 1;
	const corner = (i: number, j: number, out = WHEEL.radius - (ridge(i, j) ? 0 : DEEP)) => ({
		spot: new Vector3(out * Math.cos((j / all) * TAU), (i / rows - 0.5) * 2 * WHEEL.half, out * Math.sin((j / all) * TAU)),
		edge: ridge(i, j)
	});
	const around = Array.from({ length: all }, (_, j) => j);
	const teeth = around.flatMap((j) =>
		Array.from({ length: rows }, (_, i) => {
			const [a, b, c, d] = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)];
			// The fold of each square runs along the ridge.
			return ridge(i, j) ? [a, b, c, a, c, d] : [a, b, d, b, c, d];
		}).flat()
	);
	const flanks = around.flatMap((j) => {
		const flank = (i: number) => [corner(i, j), corner(i, j + 1), corner(i, j + 1, 2), corner(i, j), corner(i, j + 1, 2), corner(i, j, 2)].map(({ spot }) => ({ spot, edge: false }));
		return [...flank(rows).reverse(), ...flank(0)];
	});
	const corners = [...teeth, ...flanks];
	const geometry = dressed(new BufferGeometry().setFromPoints(corners.map(({ spot }) => spot)), (i) => ({ open: true, edge: corners[i]!.edge }));
	geometry.computeVertexNormals();
	return geometry;
}

function fork(): BufferGeometry {
	const { wide, slot, foot, roof, top, broken, round } = FORK;
	const outline = [
		[-slot, foot], [-slot, roof], [slot, roof], [slot, foot], [wide - broken, foot], [wide, foot + broken],
		[wide, top - broken], [wide - broken, top], [broken - wide, top], [-wide, top - broken], [-wide, foot + broken], [broken - wide, foot]
	].map(([x, y]) => new Vector2(x, y));
	const made = new ExtrudeGeometry(new Shape(outline), { depth: 2 * (wide - broken), steps: 14, bevelThickness: broken, bevelSize: broken, bevelOffset: -broken, bevelSegments: 1 });
	made.translate(0, 0, broken - wide);
	const spots = made.getAttribute('position') as BufferAttribute;
	for (let i = 0; i < spots.count; i++) if (spots.getY(i) < foot + 2 * broken) spots.setY(i, spots.getY(i) + round - Math.sqrt(round ** 2 - spots.getZ(i) ** 2));
	const [a, b, c] = [new Vector3(), new Vector3(), new Vector3()];
	return dressed(toCreasedNormals(made, 0.4), (i, spots) => {
		[a, b, c].forEach((corner, k) => corner.fromBufferAttribute(spots, i - (i % 3) + k));
		const longest = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
		const area = b.clone().sub(a).cross(c.clone().sub(a)).length();
		const inside = [a, b, c].every(({ x, y }) => Math.abs(x) < slot + 0.01 && y < roof + 0.01);
		return { open: !inside, edge: area / longest < 2 * broken };
	});
}

/** A round pin with broken edges, standing upright. */
function pin(radius: number, half: number): BufferGeometry {
	const side = [[0, -half], [radius - 0.4, -half], [radius, 0.4 - half], [radius, half - 0.4], [radius - 0.4, half], [0, half]].map(([x, y]) => new Vector2(x, y));
	return dressed(toCreasedNormals(new LatheGeometry(side, 40), 0.4), () => ({ open: true, edge: false }));
}

/** What of a mesh lies higher than `y`. */
export function above({ geometry, material }: Mesh, y: number): Mesh {
	const spots = geometry.getAttribute('position')!;
	const corners = geometry.index ? [...geometry.index.array] : Array.from({ length: spots.count }, (_, i) => i);
	const made = new BufferGeometry();
	for (const [name, attribute] of Object.entries(geometry.attributes)) made.setAttribute(name, attribute);
	made.setIndex(corners.filter((_, i) => [0, 1, 2].every((k) => spots.getY(corners[i - (i % 3) + k]!) > y)));
	return new Mesh(made, material);
}

/** `tool` are the meshes of the turning tool, `made` the metals of the machine. */
export function knurler(tool: Mesh[], made: Record<string, Material>): { knurl: Group; roll: (angle: number) => void } {
	const wheel = new Mesh(tread(), made['nut']);
	const axle = new Group().add(wheel, new Mesh(pin(3, FORK.wide + 0.3), made['bright']));
	axle.rotation.z = -Math.PI / 2;
	axle.position.y = WHEEL.radius;
	const stand = new Group().add(
		...tool.map((mesh) => {
			if (mesh.material !== made['shank']) return above(mesh, POST);
			const shank = new Mesh(mesh.geometry, mesh.material);
			shank.scale.y = SHANK.longer;
			shank.position.y = SHANK.top * (1 - SHANK.longer);
			return shank;
		})
	);
	stand.position.set(SHANK.x, 0, SHANK.z);
	const knurl = new Group().add(axle, new Mesh(fork(), made['holder']), stand);
	knurl.traverse((part) => (part.castShadow = part.receiveShadow = true));
	return { knurl, roll: (angle) => void (wheel.rotation.y += angle * ROLLS) };
}
