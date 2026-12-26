import { Mesh, Vector3, type BufferGeometry, type Group } from 'three';
import { BALL } from './finish.ts';

/** How far it stays off the model. */
const CLEAR = 0.4;
/** The model is felt at points no further apart than this. */
const FINE = 2.5;
/** One ring for every 2 mm of height, each with this many directions. */
const LEVEL = 2;
const SIDES = 48;
const TAU = Math.PI * 2;
/** The outline of the model has twice as many of both. */
const FINER = 2;
/** How many millimetres its way may give from one direction to the next, and from one ring to the next. Steeper, and it would jump from frame to frame. */
const ACROSS = 1.5;
const ALONG = 4;
/** Rounds in which a high spot spreads to its neighbours. The deepest place is this many steps away from the highest. */
const ROUNDS = Math.ceil(30 / ACROSS);

const around = (side: number) => ((side % SIDES) + SIDES) % SIDES;
/** A value stands for everything up to halfway to the next one, on both sides. */
const nearer = (way: number, step: number) => Math.max(0, Math.abs(way) - (step + step / FINER) / 2);

/** Touches a triangle all over, until no place on it is far from a point that has been touched. */
function fill(a: Vector3, b: Vector3, c: Vector3, touch: (spot: Vector3) => void): void {
	const ab = a.distanceToSquared(b);
	const bc = b.distanceToSquared(c);
	const ca = c.distanceToSquared(a);
	if (ab < FINE ** 2 && bc < FINE ** 2 && ca < FINE ** 2) return;
	if (bc > ab && bc >= ca) return fill(b, c, a, touch);
	if (ca > ab) return fill(c, a, b, touch);
	const middle = a.clone().lerp(b, 0.5);
	touch(middle);
	fill(a, middle, c, touch);
	fill(middle, b, c, touch);
}

/** Touches a model all over: its corners, and the flat places between them. */
function feel(group: Group, touch: (spot: Vector3) => void): void {
	group.updateWorldMatrix(true, true);
	group.traverse((node) => {
		if (!(node instanceof Mesh)) return;
		const { attributes, index } = node.geometry as BufferGeometry;
		const spots = Array.from({ length: attributes['position']!.count }, (_, i) => new Vector3().fromBufferAttribute(attributes['position']!, i).applyMatrix4(node.matrixWorld));
		spots.forEach(touch);
		const corner = (i: number) => spots[index ? index.getX(i) : i]!;
		for (let i = 0; i < (index?.count ?? spots.length); i += 3) fill(corner(i), corner(i + 1), corner(i + 2), touch);
	});
}

/** How far the model reaches in every direction, for every millimetre of its height. Working from this, and not from every point, takes a sixth of the time. */
function outline(group: Group): Float32Array[] {
	const rows: Float32Array[] = [];
	const all = SIDES * FINER;
	feel(group, ({ x, y, z }) => {
		const row = (rows[Math.max(0, Math.round((y / LEVEL) * FINER))] ??= new Float32Array(all));
		const side = (Math.round((Math.atan2(x, z) / TAU) * all) + all) % all;
		row[side] = Math.max(row[side]!, Math.hypot(x, z));
	});
	return rows;
}

/** How far out the tip has to be, for every ring and direction, so that the ball just touches the furthest point near it. */
function touching(group: Group): Float32Array[] {
	const rings: Float32Array[] = [];
	const meet = (out: number, y: number, angle: number) => {
		const wide = (out > BALL ? Math.asin(BALL / out) : Math.PI / 2) + (TAU / SIDES) * 2;
		for (let ring = Math.max(0, Math.floor((y - 2 * BALL) / LEVEL) - 1); ring <= y / LEVEL + 1; ring++) {
			const high = nearer(y - ring * LEVEL - BALL, LEVEL);
			const row = (rings[ring] ??= new Float32Array(SIDES));
			for (let side = Math.ceil(((angle - wide) / TAU) * SIDES); side <= ((angle + wide) / TAU) * SIDES; side++) {
				const aside = nearer((side / SIDES) * TAU - angle, TAU / SIDES);
				const depth = BALL ** 2 - (out * Math.sin(aside)) ** 2 - high ** 2;
				if (depth > 0) row[around(side)] = Math.max(row[around(side)]!, out * Math.cos(aside) - BALL + Math.sqrt(depth) + CLEAR);
			}
		}
	};
	outline(group).forEach((row, up) => row.forEach((out, side) => out > 0 && meet(out, (up / FINER) * LEVEL, (side / SIDES / FINER) * TAU)));
	// Room above the top, so that it does not jump there either.
	return Array.from({ length: rings.length + ROUNDS }, (_, ring) => rings[ring] ?? new Float32Array(SIDES));
}

/** One round of spreading: nothing is ever lowered, so the way stays outside the model. */
const spread = (rings: Float32Array[]): Float32Array[] =>
	rings.map((row, ring) =>
		row.map((out, side) =>
			Math.max(out, row[around(side - 1)]! - ACROSS, row[around(side + 1)]! - ACROSS, (rings[ring - 1]?.[side] ?? 0) - ALONG, (rings[ring + 1]?.[side] ?? 0) - ALONG)
		)
	);

/** The way of the mill around a model: how far from the axis its tip is, with the steel cut down to `up` mm above the foot, in this direction. It never enters the model, and never jumps. */
export function wayAround(group: Group): (up: number, angle: number) => number {
	let rings = touching(group);
	for (let round = 0; round < ROUNDS; round++) rings = spread(rings);
	const at = (ring: number, side: number) => rings[Math.max(0, ring)]?.[around(side)] ?? 0;
	return (up, angle) => {
		const [ring, side] = [up / LEVEL, (angle / TAU) * SIDES];
		const [r, s] = [Math.floor(ring), Math.floor(side)];
		const across = (row: number) => at(row, s) + (at(row, s + 1) - at(row, s)) * (side - s);
		return across(r) + (across(r + 1) - across(r)) * (ring - r);
	};
}
