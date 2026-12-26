import {
	BufferAttribute,
	BufferGeometry,
	DynamicDrawUsage,
	Group,
	InstancedBufferGeometry,
	InstancedInterleavedBuffer,
	InterleavedBufferAttribute,
	Matrix4,
	Mesh,
	MeshPhysicalMaterial,
	Quaternion,
	Vector3
} from 'three';
import { bend, color, fly, fragmentPars, grain, vertexPars } from './chips.glsl.ts';
import { paper } from './metal.ts';
import type { Look } from './parts.ts';
import { sheet } from './skin.ts';

/** Seconds a chip is in the air. */
export const LIFE = 2.6;
/** Millimetres from one ridge on the rough side to the next. */
const RIDGE = 0.24;
/** Four numbers each, one chip after the other. */
const NAMES = ['aStart', 'aSpeed', 'aAxis', 'aShape', 'aPose', 'aMetal'] as const;
const STRIDE = NAMES.length * 4;

/** Around the cross-section of a chip, each side from one corner to the next: across it, and out of its curl. */
const CORNERS = [
	[-1, 1],
	[1, 1],
	[1, -1],
	[-1, -1]
] as const;
const FACES = [
	[0, 1],
	[1, 0],
	[0, -1],
	[-1, 0]
] as const;

/** A straight ribbon with four sides and sharp edges. The shader curls it, and closes its ends. */
export function ribbon(segments: number): BufferGeometry {
	const rings = Array.from({ length: segments + 1 }, (_, i) => i / segments);
	const sides = rings.flatMap((q) => FACES.flatMap((face, k) => [CORNERS[k]!, CORNERS[(k + 1) % 4]!].map((corner) => ({ corner, face, q }))));
	const index = rings.slice(1).flatMap((_, i) =>
		FACES.flatMap((_, k) => {
			const [a, b] = [i * 8 + k * 2, i * 8 + k * 2 + 8];
			return [a, a + 1, b, b, a + 1, b + 1];
		})
	);
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(sides.flatMap(({ q, corner }) => [q, ...corner])), 3));
	geometry.setAttribute('normal', new BufferAttribute(new Float32Array(sides.flatMap(({ face }) => [...face, 0])), 3));
	geometry.setIndex(index);
	return geometry;
}

interface Chip {
	at: Vector3;
	born: number;
	/** Millimetres a second, and how hot it got: 0 stays bare, 1 is light blue. */
	speed: [x: number, y: number, z: number];
	heat: number;
	/** Radians a second around a line of length 1. */
	axis: Vector3;
	spin: number;
	radius: number;
	turns: number;
	width: number;
	pitch: number;
	/** How much tighter its end is than its root. */
	tighter: number;
	pose: Quaternion;
	metal: Look['color'];
}

/** Chips with equally many corners, drawn at once. */
function flock(segments: number, count: number, material: MeshPhysicalMaterial) {
	const { index, attributes } = ribbon(segments);
	const rows = new InstancedInterleavedBuffer(new Float32Array(count * STRIDE).fill(-99), STRIDE).setUsage(DynamicDrawUsage);
	const geometry = new InstancedBufferGeometry().setIndex(index) as InstancedBufferGeometry;
	for (const [name, attribute] of Object.entries(attributes)) geometry.setAttribute(name, attribute);
	NAMES.forEach((name, i) => geometry.setAttribute(name, new InterleavedBufferAttribute(rows, 4, i * 4)));
	geometry.instanceCount = count;
	const mesh = new Mesh(geometry, material);
	mesh.frustumCulled = false;
	let last = -Infinity;
	return {
		mesh,
		put(i: number, { at, born, speed, heat, axis, spin, radius, turns, width, pitch, tighter, pose, metal }: Chip) {
			rows.array.set([...at, born, ...speed, heat, ...axis, spin, radius, turns, width, pitch, ...pose, ...metal, tighter], i * STRIDE);
			rows.needsUpdate = true;
			last = Math.max(last, born);
		},
		show: (now: number) => (mesh.visible = now - last < LIFE)
	};
}

function look(now: { value: number }, down: { value: Vector3 }): MeshPhysicalMaterial {
	const material = new MeshPhysicalMaterial({ metalness: 1, roughness: 0.2 });
	material.defines = { ...material.defines, LIFE: LIFE.toFixed(2), RIDGE: RIDGE.toFixed(2) };
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, { uNow: now, uDown: down, uPaper: paper });
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${vertexPars}`)
			.replace('#include <beginnormal_vertex>', bend)
			.replace('#include <begin_vertex>', fly);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${fragmentPars}\n${sheet}`)
			.replace('#include <color_fragment>', color)
			.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = inner ? 0.46 : roughness;')
			.replace('#include <normal_fragment_maps>', grain)
			.replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nif (uPaper > 0.0) radiance = overPaper(radiance, vec3(0.75), normal, geometryViewDir);');
	};
	return material;
}

/** How a long chip hangs on the tool: up along the rake face, over towards the viewer, and off along the finished side of the bar. */
const HUNG = (() => {
	const along = new Vector3(0.84, -0.3, 0.45).normalize();
	const rise = new Vector3(0, 0.94, 0.34);
	rise.addScaledVector(along, -rise.dot(along)).normalize();
	return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(rise.clone().cross(along), rise, along));
})();

const steel: Look['color'] = [0.56, 0.55, 0.53];

/** What is being cut, and how. */
export interface Work {
	/** How fast metal is coming off, 0 to 1. */
	flow: number;
	tip: Vector3;
	/** Towards the floor of the workshop. */
	down: Vector3;
	side: 1 | -1;
	/** A mill only leaves short chips. */
	milling: boolean;
	/** The look of the piece. Without one it is steel. */
	look?: Look | undefined;
}

export interface Chips {
	group: Group;
	/** Call every frame. */
	step: (now: number, delta: number, work: Work) => void;
	dispose: () => void;
}

/** Millimetres of a long chip that come off in a second at full feed, and how many of them go once around. */
const RUN = 180;
const ROUND = 27;
/** Short chips that come off in a second at full feed. */
const MANY = 46;
/** Long chips at once. The first one is still on the tool. */
const LONG = 8;
/** Less than this is no cut. */
const LEAST = 0.02;

export function chips(count: number, random: () => number = Math.random): Chips {
	const now = { value: 0 };
	const down = { value: new Vector3(0, -1, 0) };
	const material = look(now, down);
	const short = flock(40, count, material);
	const long = flock(110, LONG, material);

	const range = (low: number, high: number) => low + (high - low) * random();
	const anywhere = () => new Vector3(range(-1, 1), range(-1, 1), range(-1, 1)).normalize();
	/** Most chips stay bare or turn straw, some brown, and only a few blue. */
	const hot = () => random() ** 3;
	const next = { short: 0, long: 1 };
	let owed = 0;
	/** The chip on the tool: how long it is, how long it will get, and how hot. */
	let grown = { length: 0, most: 60, heat: 0.4 };

	const made = ({ look }: Work, heat: number): Pick<Chip, 'born' | 'metal' | 'heat'> => ({ born: now.value, metal: look?.chips ? look.color : steel, heat: look?.chips ? 0 : heat });
	const thrown = (side: number, fast: number): Pick<Chip, 'speed' | 'axis' | 'spin'> => ({
		speed: [range(-70, 130) * fast, range(130, 330) * fast * side, range(60, 330) * fast],
		axis: anywhere(),
		spin: range(-13, 13)
	});

	const crumb = (work: Work): Chip => ({
		...made(work, hot()),
		...thrown(work.side, 1),
		at: new Vector3(0, 2 * work.side, 2).add(work.tip),
		radius: range(1.1, 3.4),
		turns: work.milling || work.look?.chips === 'short' ? range(0.22, 0.6) : range(0.4, 1.25),
		width: range(1.1, 2.2),
		pitch: range(1.6, 4.2),
		tighter: range(0.1, 0.55),
		pose: new Quaternion().setFromAxisAngle(anywhere(), range(0, 2 * Math.PI))
	});

	const hanging = (work: Work): Chip => {
		const { side, tip } = work;
		const { x, y, z, w } = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.05 * Math.sin(now.value * 9)).multiply(HUNG);
		return {
			...made(work, grown.heat),
			at: tip,
			speed: [0, 0, 0],
			axis: new Vector3(1, 0, 0),
			spin: 0,
			radius: ROUND / (2 * Math.PI),
			turns: (side * grown.length) / ROUND,
			width: 2.7,
			pitch: 3.6,
			tighter: 0.28,
			// Seen in a mirror when the tool comes from the other side.
			pose: new Quaternion(x * side, y, z * side, w)
		};
	};

	/** A long chip grows until it breaks, or until the tool stops cutting. */
	const grow = (work: Work, fed: number) => {
		const breaks = fed === 0 || work.milling || work.look?.chips === 'short' || grown.length > grown.most;
		if (grown.length > 0 && breaks) {
			const chip = hanging(work);
			long.put(next.long, { ...chip, ...thrown(work.side, 0.45) });
			long.put(0, { ...chip, born: -LIFE });
			next.long = (next.long % (LONG - 1)) + 1;
			grown = { length: 0, most: range(45, 100), heat: hot() };
		} else if (!breaks) {
			grown = { ...grown, length: grown.length + fed * RUN };
			long.put(0, hanging(work));
		}
	};

	return {
		group: new Group().add(short.mesh, long.mesh),
		step(time, delta, work) {
			now.value = time;
			down.value.copy(work.down);
			const fed = work.flow < LEAST ? 0 : work.flow * delta;
			grow(work, fed);
			for (owed += fed * MANY; owed >= 1; owed--) {
				short.put(next.short, crumb(work));
				next.short = (next.short + 1) % count;
			}
			short.show(time);
			long.show(time);
		},
		dispose() {
			short.mesh.geometry.dispose();
			long.mesh.geometry.dispose();
			material.dispose();
		}
	};
}
