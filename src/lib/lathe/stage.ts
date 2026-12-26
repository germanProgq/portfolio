import { Color, DirectionalLight, Mesh, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { loadBackdrop } from './backdrop.ts';
import { FULL } from './ahead.ts';
import { fedFor, lift } from './bar.ts';
import { aim } from './camera.ts';
import { chips } from './chips.ts';
import { mix, type Act } from './director.ts';
import { SEATED, TOOLS } from './finish.ts';
import type { Hand } from './hand.ts';
import { breath, idle } from './idle.ts';
import { lamps } from './lamps.ts';
import { lens } from './lens.ts';
import { loadMachine } from './machine.ts';
import { meet } from './meet.ts';
import { paper as lit } from './metal.ts';
import { parts } from './parts.ts';
import { CORNERS, row, tieOf, type Contact } from './pieces.ts';
import { RAW } from './profile.ts';
import { sides } from './quality.ts';
import { boxes } from './shadow.ts';
import { loadRaw } from './raw.ts';
import { follow, spin, type Spin } from './spin.ts';
import { studio } from './studio.ts';

export interface Grade {
	rows: number;
	taps: number;
	samples: number;
	shadow: number;
	soft: boolean;
	chips: number;
}

export const high: Grade = { rows: 128, taps: 9, samples: 4, shadow: 2048, soft: true, chips: 260 };
export const light: Grade = { rows: 64, taps: 6, samples: 4, shadow: 1024, soft: true, chips: 140 };
/** For office laptops: no lens blur, which is most of the work. */
export const low: Grade = { rows: 48, taps: 4, samples: 4, shadow: 1024, soft: false, chips: 70 };

/** What the visitor sees and hears in one frame. */
export interface Moment extends Act {
	/** How hard the tool bites in this very frame, 0 to 1, and the diameter under it. */
	feed: number;
	size: number;
	/** Where its tip is on screen: -1 to 1, right and up. */
	x: number;
	y: number;
	/** What is in the chuck: 0 the shaft, then the projects in their order, last the visitor's bar. */
	piece: number;
	/** How much of it is done, and how deep it is being parted off, 0 to 1. */
	done: number;
	parted: number;
	/** Millimetres a second at which the bar runs out of the chuck. Negative on the way back. */
	run: number;
	/** The mill is at work, not the turning tool. */
	milling: boolean;
	/** Seconds for which the finished piece will still move by itself. */
	busy?: number;
}

export interface Stage {
	/** `spread` is how many times as tall as the screen the drawing is, `ratio` how many pixels are drawn per CSS pixel, `screen` how many the screen shows. */
	size: (width: number, height: number, spread: number, ratio: number, screen: number) => void;
	/** `chosen` names the cuts that stand in the light while everything else lies in the dark. */
	frame: (act: Act, now: number, delta: number, hand: Hand, chosen?: readonly string[]) => Moment;
	/** Screen position, in CSS pixels, of the outline of the shaft `s` mm from its free end: its upper edge for 1, its lower for -1. */
	edge: (s: number, r: number, side: 1 | -1) => [x: number, y: number];
	/** From the screen back to the visitor's bar, for their tool. */
	pick: (x: number, y: number) => { s: number; r: number };
	/** Where the upper edge of the paper is on screen: -1 at the bottom, 1 at the top. */
	paper: () => number;
	/** Fetches the models of the pieces that are milled. */
	fill: (arrived: () => void) => Promise<void>;
	ready: () => Promise<void>;
	/** When the graphics card has really finished drawing. */
	idle: () => Promise<number>;
	dispose: () => void;
}

/** Milliseconds of building shaders after which the page may answer. */
const SHARE = 8;
/** Seconds the shutter stays open. */
const SHUTTER = 0.014;
/** How far a parked tool stands off, and how quickly the tools change places: with every second, and with every millimetre of the cut, or the next one would be late when the page is scrolled fast. */
const PARKED = 210;
const SWAP = 9;
const HASTE = 1.5;
/** How fast the mill turns. */
const MILL = 41;
/** The spindle turns at least as if the tool bit this hard while a piece is being taken off, however slowly the page scrolls. */
const CREEP = 0.1;

/** The strength of the one lamp that throws shadows. */
const KEY = 2.6;

function lamp(shadow: number): DirectionalLight {
	const key = new DirectionalLight(new Color(1, 0.95, 0.86), KEY);
	key.position.set(310, 420, 190);
	key.target.position.set(170, 0, 0);
	key.castShadow = true;
	key.shadow.mapSize.set(shadow, shadow);
	Object.assign(key.shadow.camera, { left: -290, right: 290, top: 130, bottom: -130, near: 50, far: 900 });
	key.shadow.bias = -0.002;
	key.shadow.normalBias = 1.3;
	return key;
}

/** The workshop. The face of the chuck is at x = 0, and the bar comes out of it along x. */
export async function createStage(canvas: HTMLCanvasElement, grade: Grade): Promise<Stage> {
	const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = PCFShadowMap;
	renderer.localClippingEnabled = true;
	// Asking for error messages makes the page wait for every shader.
	renderer.debug.checkShaderErrors = import.meta.env.DEV;

	const scene = new Scene();
	const room = studio(renderer);
	scene.environment = room.texture;

	const [machine, backdrop, raw] = await Promise.all([loadMachine(grade.taps, grade === high), loadBackdrop(), loadRaw(renderer, grade === high)]);
	await breath();
	const film = lens(renderer, grade.soft, grade.samples);
	const pixel = { value: 0 };
	const gl = renderer.getContext() as WebGL2RenderingContext;
	const lights = lamps();
	const bars = row(sides(grade.rows, CORNERS, gl.getParameter(gl.MAX_ELEMENT_INDEX)), grade.taps, pixel, film.paper, lights.cuts, raw);
	const swarf = chips(grade.chips);
	const key = lamp(grade.shadow);
	scene.add(backdrop.mesh, machine.chuck, machine.housing, ...TOOLS.map((name) => machine[name]), machine.centre, ...bars.objects(), swarf.group, key, key.target);

	const camera = new PerspectiveCamera(20, 1, 20, 6000);
	const view = { width: 1, height: 1, spread: 1, ratio: 1 };
	const point = new Vector3();
	const tip = new Vector3();
	const down = new Vector3();
	let spindle: Spin = { turn: 0, rate: 0 };
	let turned = 0;
	let before = { cut: 0, fed: 0, skip: 0 };
	/** How hard the tool has been biting lately. Chips and spindle are slower than the edge itself. */
	let pushed = 0;
	/** Free end of the bar in the chuck. */
	let end = 0;
	let paper = -1;

	/** How far each tool stands off, to make room for the one at work, and where it cut last. It withdraws from there: the cut of the next one has another shape. */
	const tools = TOOLS.map((name) => ({ name, parked: 1, cut: new Vector3(), along: false }));

	/** The tools follow the programme, or the visitor, or are on their way from one to the other. */
	const guide = (act: Act, hand: Hand, { x, r, by, along = false }: Contact, speed: number, delta: number) => {
		// While both are away the next one is picked at once, or the last one would dip in with it.
		const swap = delta > 0 && act.rest < 1 ? 1 - Math.exp(-delta * (SWAP + Math.abs(speed) * HASTE)) : 1;
		tip.set(mix(x, end - hand.s, act.hand), mix(r, hand.r, act.hand) * act.side, 0);
		for (const tool of tools) {
			tool.parked += (Number(by !== tool.name) - tool.parked) * swap;
			if (by === tool.name) Object.assign(tool, { cut: tip.clone(), along });
			const { position, rotation, scale } = machine[tool.name];
			const off = Math.max(act.rest, tool.parked) * PARKED;
			position.copy(tool.cut);
			if (tool.along) position.x += off;
			else position.y += off * act.side;
			// Upright, or in line with the bar.
			rotation.z = tool.along ? -Math.PI / 2 : 0;
			scale.y = tool.along ? 1 : act.side;
			machine[tool.name].visible = tool.parked < 0.99;
		}
	};

	return {
		size(width, height, spread, ratio, screen) {
			Object.assign(view, { width, height, spread, ratio });
			const tall = height * spread;
			renderer.setPixelRatio(screen);
			renderer.setSize(width, tall, false);
			film.size(Math.round(width * ratio), Math.round(tall * ratio), ratio / screen);
		},

		frame(act, now, delta, hand, chosen) {
			lights.turn(chosen, delta);
			scene.environmentIntensity = lights.room();
			key.intensity = KEY * lights.room();
			const tie = tieOf(act);
			if (tie) spindle = follow(spindle, tie, delta);
			const at = bars.show(act, hand, spindle, now, delta);
			end = at.end;
			// The same angle as the bar, before the spindle turns on: a chuck that is a frame ahead lets the bar slip.
			machine.chuck.rotation.x = machine.centre.rotation.x = -spindle.turn;
			const speed = delta > 0 ? (act.cut - before.cut) / delta : 0;
			// A bar that is only counted anew has not moved.
			const run = delta > 0 && act.skip === before.skip ? (act.fed - before.fed) / delta : 0;
			before = { cut: act.cut, fed: act.fed, skip: act.skip };
			const feed = act.hand === 1 ? Number(hand.bite) : at.bite * Math.min(1, Math.max(0, speed) / FULL);
			pushed += (feed - pushed) * (delta > 0 ? 1 - Math.exp(-delta * 10) : 1);

			const { milling, facing, through, sway, piece, done, parted, busy } = at;
			// On a ride every piece flies past with its face to the visitor.
			const past = act.quick > 0 && (act.side < 0 || act.open > 0);
			// A piece with a face turns only for as long as something cuts it, and the blade that takes it off is slow.
			const parting = parted > 0 && parted < 1 && speed > 0;
			const drive = parting ? Math.max(CREEP, pushed) : facing ? Math.min(pushed, feed) : pushed;
			if (!tie) spindle = spin(spindle, { side: act.side, feed: past ? 0 : drive, milling, facing: facing || past, open: !past && (through || act.open > 0), sway }, now, delta);
			machine.centre.position.x = act.fed + lift(act.fed - fedFor(0)) - SEATED + act.away * 600;

			const r = act.hand === 1 ? hand.r : at.r;
			guide(act, hand, at, speed, delta);
			if (at.by === 'knurl' && at.bite) machine.roll(spindle.turn - turned);
			turned = spindle.turn;
			machine.grip(act.open);
			machine.spinMill(now * MILL);

			const tall = aim(camera, act.pose, view.width / view.height, view.spread);
			pixel.value = 2 / (camera.projectionMatrix.elements[5]! * view.height * view.spread * view.ratio);
			point.copy(tip).project(camera);
			const [x, y] = [point.x, point.y * view.spread];
			down.copy(camera.up).negate();
			// What is cut inside a bowl comes out of its mouth.
			const from = at.along ? point.set(end, tip.y, 0) : tip;
			// Chips need an edge that is there already, and the wheel makes none: it only presses.
			const cuts = tools.some(({ name, parked }) => name === at.by && name !== 'knurl' && parked < 0.02);
			swarf.step(now, delta, { flow: cuts ? pushed * Math.sign(feed) : 0, tip: from, down, side: act.side, milling, look: parts[piece - 1]?.look });

			paper = backdrop.follow(camera, act.pose, { width: (tall * view.width) / view.height, height: tall, spread: view.spread, light: 0.5 + 0.5 * lights.room(), sheet: act.sheet, pieces: at.shown, boxes: boxes(machine.tool.position, act.side, -machine.chuck.rotation.x) });
			film.exposure.value = act.pose.light;
			film.paper.value = lit.value = act.pose.paper;
			const focus = point.set(act.pose.focus, 0, 0).applyMatrix4(camera.matrixWorldInverse).z;
			film.draw(scene, camera, Math.max(60, -focus), act.pose.stop * view.spread, now, run * SHUTTER);
			return { ...act, feed, size: Math.min(RAW, r) * 2, x, y, piece, done, parted, run, milling, busy };
		},

		edge(s, r, side) {
			// Square to both the bar and the line of sight, which is where a cylinder ends for the eye.
			const across = Math.hypot(camera.position.y, camera.position.z);
			point.set(fedFor(0) - s, (camera.position.z / across) * r * side, (-camera.position.y / across) * r * side).project(camera);
			return [(point.x * 0.5 + 0.5) * view.width, (0.5 - point.y * view.spread * 0.5) * view.height];
		},

		pick(x, y) {
			point.set((x / view.width) * 2 - 1, (1 - (y / view.height) * 2) / view.spread, 0.5).unproject(camera).sub(camera.position);
			const reach = -camera.position.z / point.z;
			return { s: end - (camera.position.x + point.x * reach), r: camera.position.y + point.y * reach };
		},

		paper: () => paper,

		fill: (arrived) => bars.load((stand) => meet(renderer, { scene, camera, target: film.target }, stand), arrived),

		ready: async () => {
			for (const mesh of bars.objects()) mesh.visible = true;
			await breath();
			const meshes: Mesh[] = [];
			scene.traverse((node) => node instanceof Mesh && meshes.push(node));
			const build = (mesh: Mesh) => () => {
				// Shaders differ with the target they draw to.
				renderer.setRenderTarget(film.target);
				renderer.compile(mesh, camera, scene);
				renderer.setRenderTarget(null);
			};
			const shaders = renderer.info.programs as unknown as { isReady: () => boolean; getUniforms: () => unknown }[];
			const beside = renderer.extensions.has('KHR_parallel_shader_compile');
			let since = performance.now();
			for (const job of [...film.build(), ...meshes.map(build)]) {
				job();
				// Such a browser stands still for every shader, so it gets one at a time.
				if (!beside) for (const shader of shaders) shader.getUniforms();
				if (performance.now() - since < SHARE) continue;
				await breath();
				since = performance.now();
			}
			while (!shaders.every((shader) => shader.isReady())) await breath();
		},

		idle: () => idle(gl),

		dispose() {
			bars.dispose();
			swarf.dispose();
			machine.dispose();
			raw.dispose();
			room.dispose();
			film.dispose();
			renderer.dispose();
		}
	};
}
