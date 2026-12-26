import { BufferAttribute, BufferGeometry } from 'three';
import { parts } from '../parts.ts';
import { place } from '../profile.ts';

/** Where the milk runs over the edge of the foot, in radians from her front, how far the middle of its drop comes, and half the width of the drop, in millimetres. */
const runs = [
	{ at: -0.28, far: 2.7, drop: 1.25 },
	{ at: 2.6, far: 2.2, drop: 1.1 }
];
/** Half the width of the track behind a drop. */
const TRACK = 0.75;
/** The dish of milk she stands in, as model/milky/milk.py makes it: how wide and how high. */
const DISH = { wide: 14.6, high: 1.3 };
/** Where a drop waits in the dish until it is poured. */
const WAITS = -4;
/** The running milk begins inside the dish and just under its surface, so nothing shows where the two meet. */
const INSIDE = [-1.6, -1, -0.6, -0.3, -0.1];
const BESIDE = 3;
const UNDER = 0.03;
/** Points along a run and across it. */
const ALONG = 26;
const ACROSS = 9;

type Point = [r: number, y: number];

/** What the milk runs over: the top of the foot, its edge and the slope below. `y` counts from the bottom of the piece. */
export function bed(): Point[] {
	const { milled, length, program } = parts.find(({ id }) => id === 'milky')!;
	const top = length - milled - 0.1;
	const steel = Array.from(program().radii, (r, i): Point => [r, length - place(i)]).filter(([r, y]) => y < top && y > top - 3 && r > DISH.wide);
	return [[0, top], [DISH.wide, top], ...steel];
}

/** Thick milk does not follow every corner under it: it evens out this much of its way before and behind. */
const EVEN = 0.6;

/** Follows a line of points: where it is `d` millimetres after its second one, and which way is out, with its corners evened out by `even`. */
function follow(line: Point[]): (d: number, even: number) => { r: number; y: number; out: Point } {
	const long = line.map(([r, y], i) => (i ? Math.hypot(r - line[i - 1]![0], y - line[i - 1]![1]) : 0));
	const far = long.map((_, i) => long.slice(2, i + 1).reduce((sum, l) => sum + l, i ? 0 : -long[1]!));
	const at = (d: number): Point => {
		const beyond = far.findIndex((f, i) => i > 0 && f >= d);
		const i = beyond < 0 ? far.length - 1 : beyond;
		const k = (d - far[i - 1]!) / long[i]!;
		const [a, b] = [line[i - 1]!, line[i]!];
		return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
	};
	return (d, even) => {
		const near = [-1, -0.5, 0, 0.5, 1].map((by) => at(d + by * even));
		const [a, b] = [near[0]!, near.at(-1)!];
		const wide = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const mean = (k: 0 | 1) => near.reduce((sum, p) => sum + p[k], 0) / near.length;
		return { r: mean(0), y: mean(1), out: [(a[1] - b[1]) / wide, (b[0] - a[0]) / wide] };
	};
}

/** How shallow the milk is `d` millimetres outside the dish and `s` beside a run: 1 on its shore, 0 where it cannot be deeper. Dish, track and drop flow into one another as liquids do. */
function shallow(d: number, s: number, middle: number, drop: number): number {
	const track = Math.cosh(TRACK) / Math.cosh(Math.hypot(s, Math.max(0, d - middle)));
	const ball = Math.cosh(drop) / Math.cosh(Math.hypot(s, d - middle));
	const run = Math.hypot(track, ball) * Math.sqrt(Math.max(0, 1 - (s / BESIDE) ** 2));
	return 1 / Math.hypot(Math.exp(-d), run);
}

/** How far it is from 0 to the shore, or `most` if that is nearer. */
function shore(depth: (x: number) => number, most: number): number {
	let [wet, dry] = [0, most];
	for (let i = 0; i < 16; i++) {
		const x = (wet + dry) / 2;
		if (depth(x) < 1) wet = x;
		else dry = x;
	}
	return dry;
}

/** The running milk as one shape. `pour` lets it run: 0 while it still stands in the dish, 1 when it has come to rest. `spot` is the place of milk in the atlas. */
export function spill(spot: [number, number]): { shape: BufferGeometry; pour: (share: number) => void } {
	const rows = INSIDE.length + ALONG;
	const count = runs.length * rows * ACROSS;
	const points = new Float32Array(count * 3);
	const way = follow(bed());
	const corner = (k: number, i: number, j: number) => (k * rows + i) * ACROSS + j;
	const faces = runs.flatMap((_, k) =>
		Array.from({ length: (rows - 1) * (ACROSS - 1) }, (_, n) => {
			const [i, j] = [Math.floor(n / (ACROSS - 1)), n % (ACROSS - 1)];
			const [a, b, c, d] = [corner(k, i, j), corner(k, i, j + 1), corner(k, i + 1, j), corner(k, i + 1, j + 1)];
			return [a, c, b, b, c, d];
		}).flat()
	);
	const shape = new BufferGeometry();
	shape.setAttribute('position', new BufferAttribute(points, 3));
	shape.setAttribute('uv', new BufferAttribute(Float32Array.from({ length: count * 2 }, (_, i) => spot[i % 2]!), 2));
	shape.setIndex(faces);

	const pour = (share: number) => {
		runs.forEach(({ at, far, drop }, k) => {
			const middle = WAITS + (far - WAITS) * (1 - (1 - share) ** 2.4);
			const tip = shore((d) => shallow(d, 0, middle, drop), far + 2 * drop);
			for (let i = 0; i < rows; i++) {
				const u = (i - INSIDE.length + 1) / ALONG;
				const d = INSIDE[i] ?? tip * u * u * (3 - 2 * u);
				const half = shore((s) => shallow(d, s, middle, drop), BESIDE);
				for (let j = 0; j < ACROSS; j++) {
					const s = half * Math.sin(Math.PI * (j / (ACROSS - 1) - 0.5));
					const above = shallow(d, s, middle, drop);
					// Beside the run there is nothing but the dish, and that lies flat up to its edge.
					const { r, y, out } = way(d, EVEN * Math.max(0.01, 1 - (Math.exp(-d) * above) ** 2));
					const lift = DISH.high * Math.sqrt(Math.max(0, 1 - above)) - UNDER;
					const [away, angle] = [r + out[0] * lift, at + s / r];
					points.set([away * Math.sin(angle), y + out[1] * lift, away * Math.cos(angle)], corner(k, i, j) * 3);
				}
			}
		});
		shape.getAttribute('position').needsUpdate = true;
		shape.computeVertexNormals();
		shape.computeBoundingSphere();
	};
	pour(0);
	return { shape, pour };
}
