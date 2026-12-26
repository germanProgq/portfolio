import {
	CustomBlending,
	LinearFilter,
	MeshPhysicalMaterial,
	NoColorSpace,
	OneFactor,
	OneMinusSrcAlphaFactor,
	RedFormat,
	SrcAlphaFactor,
	Vector2,
	Vector3,
	Vector4,
	type Texture
} from 'three';
import { JAWS, LIDS, LINES, PARTS } from './milky-atlas.ts';
import { body, head, matte } from './milky-print.ts';

export type Expression = 'open' | 'joy' | 'wow' | 'sleep';

export interface Face {
	eyes: Expression;
	mouth: Expression;
	/** Where she looks, -1 to 1: x to the right of the picture, y up. */
	look: { x: number; y: number };
	/** 0 none, 1 glowing cheeks. */
	blush: number;
	/** Blinks and tiny eye movements on her own. */
	blinking: boolean;
	/** Seconds since the last frame. */
	update: (delta: number) => void;
}

const CHANGE = 0.09;
const BLINK = { close: 0.07, hold: 0.035, open: 0.15 };
const BLINKED = BLINK.close + BLINK.hold + BLINK.open;

/** What eyes and brows do in each expression, in drawing units: 1024 is the whole plate. */
const open = { lid: 0, joy: 0, wide: 1, tall: 1, up: 0, iris: 1, brow: 0 };
type Pose = typeof open;
const poses: Record<Expression, Pose> = {
	open,
	joy: { ...open, lid: 1, joy: 1, brow: 15 },
	wow: { ...open, wide: 1.03, tall: 1.07, up: 4, iris: 0.74, brow: 26 },
	sleep: { ...open, lid: 1, brow: -8 }
};

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v));
const ease = (k: number) => clamp(k) ** 2 * (3 - 2 * clamp(k));
const blend = (a: Pose, b: Pose, k: number): Pose => Object.fromEntries(Object.entries(b).map(([key, v]) => [key, mix(a[key as keyof Pose], v, k)])) as Pose;
/** Squashed while the drawing changes, a small stretch after it, then at rest. */
const jelly = (t: number) => (t > 0.6 ? 0 : -Math.sin((t / CHANGE) * Math.PI) * Math.exp(-t / 0.085));
/** How far the lids are down, `t` seconds after a blink began. */
const blinkAt = (t: number) => (t < BLINK.close ? ease(t / BLINK.close) : (1 - clamp((t - BLINK.close - BLINK.hold) / BLINK.open)) ** 2.2);

/** The lid line at t, on the parabola through the open, half and closed one, like the drawings in the atlas. */
const lidLine = (t: number) => {
	const [up, half, down] = [2 * (t - 0.5) * (t - 1), 4 * t * (1 - t), 2 * t * (t - 0.5)];
	return LINES['lid-open'].map((v, i) => v * up + LINES['lid-half'][i]! * half + LINES['lid-closed'][i]! * down);
};

/** Where a layer lies in the atlas. One that is not drawn, like the inside of a closed mouth, has no size and prints nothing. */
const tile = (id: string) => {
	const [ox, oy, x, y, w, h] = (PARTS as Record<string, number[]>)[id] ?? [0, 0, 0, 0, 0, 0];
	return { at: new Vector4(ox, oy, x, y), size: new Vector2(w, h) };
};

const many = <T>(n: number, make: () => T) => ({ value: Array.from({ length: n }, make) });
const v2 = () => new Vector2();
const v3 = () => new Vector3();
const v4 = () => new Vector4();
const createUniforms = (atlas: Texture) => ({
	uAtlas: { value: atlas },
	uLid: many(2, v4),
	uLidSize: many(2, v2),
	uBend: many(4, v3),
	uLash: { value: v3() },
	uLidA: { value: v3() },
	uLidB: { value: v3() },
	uLow: { value: 0 },
	uCrease: { value: 0 },
	uFold: { value: 0 },
	uEye: { value: v3() },
	uBrow: { value: 0 },
	uIris: { value: v3() },
	uLook: { value: v2() },
	uShine: { value: v2() },
	uMouth: many(6, v4),
	uMouthSize: many(6, v2),
	uJaw: many(2, v2),
	uTop: many(4, v3),
	uBottom: many(4, v3),
	uTurn: { value: 1 },
	uSquash: { value: v2() },
	uBlush: { value: 0 }
});
type Uniforms = ReturnType<typeof createUniforms>;

/** Slot 0 is the mouth she comes from, slot 1 the one she goes to. */
function setMouth(u: Uniforms, slot: 0 | 1, mouth: Expression) {
	['line', 'in', 'tongue'].forEach((layer, i) => {
		const { at, size } = tile(`mouth-${mouth}-${layer}`);
		u.uMouth.value[slot * 3 + i]!.copy(at);
		u.uMouthSize.value[slot * 3 + i]!.copy(size);
	});
	const { mid, half, top, low } = JAWS[mouth];
	u.uJaw.value[slot]!.set(mid, half);
	for (const i of [0, 1]) {
		u.uTop.value[slot * 2 + i]!.fromArray(top, i * 3);
		u.uBottom.value[slot * 2 + i]!.fromArray(low, i * 3);
	}
}

/** The two lid drawings nearest to `shut`, how much of each, and the line both are bent onto. */
function setLids(u: Uniforms, shut: number, joy: number) {
	const step = Math.min(LIDS - 1, Math.floor(shut * LIDS));
	const part = shut * LIDS - step;
	const awake = 1 - joy;
	const [upper, lower] = [step, step + 1].map((n, i) => {
		const { at, size } = tile(`lash-${n}`);
		const own = lidLine(n / LIDS);
		u.uLid.value[i]!.copy(at);
		u.uLidSize.value[i]!.copy(size);
		u.uBend.value[i * 2]!.fromArray(own);
		u.uBend.value[i * 2 + 1]!.fromArray(own, 3);
		return own;
	}) as [number[], number[]];
	const now = LINES['lid-joy'].map((v, i) => mix(mix(upper[i]!, lower[i]!, part), v, joy));
	u.uLidA.value.fromArray(now);
	u.uLidB.value.fromArray(now, 3);
	u.uLash.value.set(awake * (1 - part), awake * part, joy);
	u.uLow.value = ease((shut - 0.5) / 0.5);
	u.uCrease.value = mix(shut * 78, 96, joy);
	u.uFold.value = awake * Math.max(0, shut * 14 - 8);
}

function createMaterial(u: Uniforms): MeshPhysicalMaterial {
	// Drawn among the solid things, but blended: the skin under it is always there.
	const material = new MeshPhysicalMaterial({
		roughness: 0.42,
		clearcoat: 0.35,
		clearcoatRoughness: 0.28,
		depthWrite: false,
		blending: CustomBlending,
		blendSrc: SrcAlphaFactor,
		blendDst: OneMinusSrcAlphaFactor,
		blendSrcAlpha: OneFactor,
		blendDstAlpha: OneMinusSrcAlphaFactor,
		polygonOffset: true,
		polygonOffsetFactor: -1,
		polygonOffsetUnits: -2
	});
	material.defines = { ...material.defines, USE_UV: '' };
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, u);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${head}`)
			.replace('#include <map_fragment>', body)
			.replace('#include <lights_physical_fragment>', matte);
	};
	material.customProgramCacheKey = () => 'milky-face';
	return material;
}

/** What her face is doing: seconds since each change, and where her eyes are on their way to. */
const createState = () => ({
	eyes: 'open' as Expression,
	mouth: 'open' as Expression,
	from: open,
	pose: open,
	eyesFor: 1,
	mouthFor: 1,
	blinkFor: 1,
	nextBlink: 2,
	nextDrift: 1,
	blush: 0.6,
	gaze: v2(),
	late: v2(),
	drift: v2()
});
type State = ReturnType<typeof createState>;

function change(s: State, u: Uniforms, { eyes, mouth }: Face, dt: number) {
	s.eyesFor += dt;
	s.mouthFor += dt;
	s.blinkFor += dt;
	if (eyes !== s.eyes) Object.assign(s, { from: s.pose, eyes, eyesFor: 0 });
	s.pose = blend(s.from, poses[s.eyes], ease(s.eyesFor / CHANGE));
	// A change that comes in the middle of another waits for its end, so the mouth never jumps.
	if (mouth === s.mouth || s.mouthFor < CHANGE) return;
	setMouth(u, 0, s.mouth);
	setMouth(u, 1, mouth);
	Object.assign(s, { mouth, mouthFor: 0 });
}

function idle(s: State, blinking: boolean, dt: number) {
	if (!blinking) return void s.drift.set(0, 0);
	s.nextBlink -= dt;
	s.nextDrift -= dt;
	if (s.nextBlink < 0) {
		if (s.blinkFor > BLINKED) s.blinkFor = 0;
		s.nextBlink = Math.random() < 0.16 ? 0.32 : 2.2 + Math.random() * 3.8;
	}
	if (s.nextDrift < 0) {
		s.drift.set(Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.09);
		s.nextDrift = 0.5 + Math.random() * 1.8;
	}
}

function follow(s: State, { look, blush }: Face, dt: number) {
	const near = (speed: number) => 1 - Math.exp(-dt * speed);
	const goal = v2().set(clamp(look.x, -1), clamp(look.y, -1)).add(s.drift);
	s.gaze.lerp(goal, near(30));
	s.late.lerp(goal, near(11));
	s.blush = mix(s.blush, clamp(blush), near(8));
}

function show({ pose, gaze, late, blush, eyesFor, mouthFor, blinkFor }: State, u: Uniforms) {
	// The lid follows the gaze a little, then the pose and the blink each close what is left.
	const shut = 1 - (1 - pose.lid) * (1 - blinkAt(blinkFor)) * (1 - 0.2 * Math.max(0, -gaze.y));
	const eye = jelly(eyesFor);
	const lips = jelly(mouthFor);
	setLids(u, shut, pose.joy);
	u.uEye.value.set(pose.wide * (1 - eye * 0.05), pose.tall * (1 + eye * 0.16), pose.up);
	u.uBrow.value = pose.brow + gaze.y * 5 - shut * 7 - eye * 6;
	u.uLook.value.set(gaze.x, -gaze.y * (gaze.y > 0 ? 22 : 13) + shut * 6);
	u.uShine.value.set(late.x, -late.y * (late.y > 0 ? 16 : 10) + shut * 60);
	u.uIris.value.set(pose.iris, pose.iris * (1 - 0.09 * Math.abs(gaze.y)), mix(1, pose.iris, 0.85));
	u.uTurn.value = ease(mouthFor / CHANGE);
	// The stretch is smaller than the squash: a wide open mouth would reach over her chin.
	u.uSquash.value.set(1 - lips * 0.12, 1 + lips * (lips > 0 ? 0.16 : 0.34));
	u.uBlush.value = blush;
}

/** The print on her face, and the life in it. `map` holds one distance field for every shape that is drawn. */
export function createFace(map: Texture): { material: MeshPhysicalMaterial; face: Face } {
	Object.assign(map, { format: RedFormat, colorSpace: NoColorSpace, flipY: false, generateMipmaps: false, minFilter: LinearFilter, needsUpdate: true });
	const u = createUniforms(map);
	const state = createState();
	setMouth(u, 0, state.mouth);
	setMouth(u, 1, state.mouth);
	const face: Face = {
		eyes: state.eyes,
		mouth: state.mouth,
		look: { x: 0, y: 0 },
		blush: state.blush,
		blinking: true,
		update(delta) {
			change(state, u, face, delta);
			idle(state, face.blinking, delta);
			follow(state, face, delta);
			show(state, u);
		}
	};
	face.update(0);
	return { material: createMaterial(u), face };
}
