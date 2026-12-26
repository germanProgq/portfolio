import {
	BufferAttribute,
	BufferGeometry,
	GLSL3,
	LinearFilter,
	LinearMipmapLinearFilter,
	Mesh,
	NearestFilter,
	NoColorSpace,
	OrthographicCamera,
	RawShaderMaterial,
	RepeatWrapping,
	SRGBColorSpace,
	Texture,
	WebGLRenderTarget,
	type ColorSpace,
	type Scene,
	type WebGLRenderer
} from 'three';
import { file } from './files.ts';
import { breath } from './idle.ts';
import { RAW } from './profile.ts';

/** Millimetres of bar until its skin repeats. */
const SKIN = 377;
/** Millimetres of the bar's side that the picture of its end shows as well, folded flat around it: the paint runs over the edge. */
const OVER = 5;
/** How many millimetres that picture is wide, and how many pixels. */
const END = 2 * (RAW + OVER);
const SHARP = 1024;

/** The skin of the raw bar, as the shader reads it. */
export interface Raw {
	/** What it reflects, and how much of that is metal rather than rust. */
	skin: Texture;
	/** How it leans along and around the bar, how much it leans in all directions together, and how rough it is. */
	form: Texture;
	/** The sawn end: lean across the saw marks, how much in all, paint, how clean it is. */
	end: Texture;
	dispose: () => void;
}

/** How the shader of the bars draws raw steel. It leans on their `noise`, `grain` and `burr`. */
export const crust = /* glsl */ `
	/** What the raw bar is like at one spot. */
	struct Crust {
		vec3 color;
		float metal;
		float rough;
		/** How the skin leans along the bar and around it. */
		vec2 lean;
	};

	/** Relief too fine for a pixel no longer bends its reflection, it blurs it. */
	float blurred(float rough, vec2 lean, float squares) {
		return sqrt(sqrt(pow4(rough) + 2.0 * max(0.0, squares - dot(lean, lean))));
	}

	/** Steel dealers tell their grades apart by a dash of paint, sprayed over the end and a little beyond its edge. */
	void daub(inout Crust crust, float paint) {
		crust.color = mix(crust.color, vec3(0.022, 0.075, 0.17), 0.92 * paint);
		crust.metal *= 1.0 - paint;
		crust.rough = mix(crust.rough, 0.55, paint);
		crust.lean *= 1.0 - 0.3 * paint;
	}

	/** Hot-rolled skin. The last two are what one pixel covers to the side and upwards: along the bar and around it, in millimetres. */
	Crust rolled(float s, float angle, vec2 across, vec2 down) {
		vec2 whole = vec2(${SKIN.toFixed(1)}, TAU * ${RAW.toFixed(1)});
		vec2 at = vec2(s + uFrom, angle * ${RAW.toFixed(1)}) / whole;
		vec4 skin = textureGrad(uSkin, at, across / whole, down / whole);
		vec4 form = textureGrad(uForm, at, across / whole, down / whole);
		vec2 lean = form.xy - 0.5;
		Crust crust = Crust(skin.rgb, skin.a, blurred(form.w, lean, form.z * 0.25), lean);
		if (s + uFrom < ${OVER.toFixed(1)}) {
			vec2 round = vec2(cos(angle), sin(angle));
			// Where the saw came out it rolled up a lip, bright and torn.
			float lip = burr(s, angle, 0.0) / 0.22;
			float torn = grain(vec3(round * 60.0, s * 2.0), length(down) * 2.0);
			crust.color = mix(crust.color, vec3(0.42, 0.42, 0.41), smoothstep(0.25, 0.4, lip - 0.5 * torn));
			crust.lean.x -= 0.3 * lip;
			daub(crust, textureLod(uSawn, round * (s + ${RAW.toFixed(1)}) / ${END.toFixed(1)} + 0.5, log2(length(down) * ${(SHARP / END).toFixed(1)})).b);
		}
		return crust;
	}

	/** Scale is brittle. Along a fresh cut it has chipped off, here hardly at all and there almost half a millimetre wide. */
	void chip(inout Crust crust, float edge, float s, float angle, float pixel) {
		float teeth = 0.6 * grain(vec3(angle * 40.0, s * 2.0, 5.5), pixel) + 0.4 * grain(vec3(angle * 110.0, s * 5.0, 8.5), pixel * 3.0);
		float off = 1.0 - smoothstep(-0.6 * pixel, 0.6 * pixel, edge - 0.55 * teeth * teeth);
		crust.color = mix(crust.color, vec3(0.42, 0.42, 0.41), off);
		crust.metal = mix(crust.metal, 1.0, off);
		crust.rough = mix(crust.rough, 0.3, off);
	}

	/** The end as the band saw left it. Here the pixel is measured outwards and around. */
	Crust sawn(float inward, float angle, vec2 across, vec2 down) {
		mat2 turned = mat2(cos(angle), sin(angle), -sin(angle), cos(angle));
		const float whole = ${END.toFixed(1)};
		vec4 end = textureGrad(uSawn, turned * vec2(inward * ${RAW.toFixed(1)} / whole, 0.0) + 0.5, turned * across / whole, turned * down / whole);
		vec2 lean = vec2(0.0, end.r - 0.5) * turned;
		Crust crust = Crust(vec3(0.62, 0.622, 0.625) * end.a, 1.0, blurred(0.34, lean, end.g * 0.25), lean * vec2(-1.0, 1.0));
		// The edge is never quite sharp.
		crust.lean.x += 0.5 * smoothstep(0.982, 1.0, inward);
		daub(crust, end.b);
		return crust;
	}
`;

const vertex = /* glsl */ `
	in vec3 position;
	void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const head = /* glsl */ `
	precision highp float;
	precision highp int;
	uniform sampler2D tSkin;
	uniform sampler2D tForm;
	uniform float uTexel;
	out vec4 color;

	/** Closes around the bar and along it. */
	ivec2 wrap(ivec2 at) {
		ivec2 size = textureSize(tForm, 0);
		return ivec2((at.x + size.x) % size.x, (at.y + size.y) % size.y);
	}

	float hash(ivec2 at) {
		uvec2 q = uvec2(at + 7) * uvec2(1597334677u, 3812015801u);
		uint n = (q.x ^ q.y) * 1597334677u;
		return float((n ^ (n >> 15)) >> 8) / 16777216.0;
	}

	/** Smooth noise with this many cells along the skin and around it. */
	float noise(vec2 at, ivec2 cells) {
		vec2 p = at * vec2(cells);
		ivec2 i = ivec2(floor(p));
		vec2 f = p - floor(p);
		f = f * f * (3.0 - 2.0 * f);
		ivec2 low = (i % cells + cells) % cells;
		ivec2 high = (low + 1) % cells;
		int seed = cells.x * 31;
		return mix(
			mix(hash(low + seed), hash(ivec2(high.x, low.y) + seed), f.x),
			mix(hash(ivec2(low.x, high.y) + seed), hash(high + seed), f.x),
			f.y
		) - 0.5;
	}

	float bareAt(float height) { return 1.0 - smoothstep(0.47, 0.55, height); }
	float rustAt(vec3 c) { return smoothstep(0.06, 0.28, (c.r - c.b) / (c.r + c.g + c.b)); }

	/** Where the lines from the rolls show: they come and go, here the rolls were worn, there the scale has covered them. */
	float lined(vec2 uv) { return smoothstep(-0.4, 0.35, noise(uv, ivec2(9, 23)) + 0.6 * noise(uv, ivec2(21, 70))); }

	/** Four numbers from 0 to 1 that belong to one knock or scratch. */
	vec4 chance(int i) { return vec4(hash(ivec2(i, 11)), hash(ivec2(i, 23)), hash(ivec2(i, 37)), hash(ivec2(i, 53))); }

	/** Millimetres from a spot on the skin, the short way round. */
	vec2 from(vec2 uv, vec2 spot) { return (uv - spot - round(uv - spot)) * vec2(${SKIN.toFixed(1)}, ${(2 * Math.PI * RAW).toFixed(1)}); }

	/** How deep something hard has scratched the scale here, 0 to 1: long, thin, mostly along the bar but never quite, and never straight. */
	float scratched(vec2 uv) {
		float deep = 0.0;
		for (int i = 0; i < 26; i++) {
			vec4 dice = chance(i);
			vec2 off = from(uv, dice.xy);
			float size = mix(7.0, 62.0, dice.z * dice.z);
			float steep = (dice.w - 0.5) * abs(dice.w - 0.5) * 2.2 + 0.05 * sign(dice.w - 0.5);
			vec2 way = vec2(cos(steep), sin(steep));
			float along = dot(off, way) / size;
			if (abs(along) > 0.5) continue;
			vec2 at = vec2(along * size, dice.x * 90.0) / 40.0;
			float aside = dot(off, vec2(-way.y, way.x)) + (dice.y - 0.5) * 0.3 * size * along * along + 0.4 * noise(at, ivec2(6, 40));
			// Narrower than the map can hold, a line would break up into dots.
			float thin = max(0.06, 0.9 * uTexel) * (1.1 + noise(at + 0.5, ivec2(11, 40)));
			float press = (1.0 - pow(abs(along) * 2.0, 3.0)) * smoothstep(-0.35, 0.3, noise(at, ivec2(23, 40)) + 0.25 * dice.z);
			float twin = aside - 0.24 - 0.2 * dice.x;
			deep = max(deep, press * max(exp(-aside * aside / (thin * thin)), 0.55 * exp(-twin * twin / (0.6 * thin * thin))));
		}
		return deep * min(1.0, 0.08 / uTexel);
	}

	/** Knocks from the crane and the rack, in millimetres: oval, askew, and with a low rim of steel pushed aside. */
	float dents(vec2 uv) {
		float height = 0.0;
		for (int i = 0; i < 9; i++) {
			vec4 dice = chance(i + 40);
			float askew = dice.x * 80.0;
			vec2 off = mat2(cos(askew), sin(askew), -sin(askew), cos(askew)) * from(uv, dice.xy) * vec2(0.6, 1.1) / mix(0.8, 2.2, dice.z);
			float r = dot(off, off) * (1.0 + 0.35 * noise(uv, ivec2(290, 145)));
			height -= mix(0.17, 0.36, dice.w) * (1.0 - 0.55 * r) * exp(-r);
		}
		return height;
	}
`;

/**
 * Grain and streaks finer than the scans can hold: they were pressed hard to travel fast, and the smallest things cost the
 * most. Scale is a skin of oxide, half mirror and half stone, so it also shows some colour of its own where no lamp stands.
 */
const skinning = /* glsl */ `
	${head}
	void main() {
		ivec2 at = ivec2(gl_FragCoord.xy);
		vec2 uv = gl_FragCoord.xy / vec2(textureSize(tForm, 0));
		vec3 c = texelFetch(tSkin, at, 0).rgb;
		float bare = bareAt(texelFetch(tForm, at, 0).r);
		float rust = rustAt(c);
		float speck = hash(at) - 0.5 + noise(uv, ivec2(1900, 1100));
		float streak = noise(uv, ivec2(7, 310)) * 0.16 + noise(uv, ivec2(29, 870)) * 0.22 + noise(uv, ivec2(83, 1390)) * 0.2;
		c *= 1.0 + speck * mix(0.1, 0.2, max(bare, rust)) + streak * (0.3 + 0.7 * lined(uv)) * (1.0 - rust) * mix(1.0, 0.5, bare);
		// A knock breaks the scale, too: a little steel shows in the middle.
		c = mix(c, vec3(0.27, 0.28, 0.29), 0.5 * smoothstep(0.1, 0.24, -dents(uv) + 0.12 * noise(uv, ivec2(610, 300))));
		float scratch = scratched(uv);
		c = mix(c, vec3(0.4, 0.41, 0.42), 0.8 * scratch);
		color = vec4(c, mix(mix(0.8, 0.9, max(bare, scratch)), 0.06, rust * (1.0 - scratch)));
	}
`;

/**
 * Turns height into lean. The squares of the lean are kept as well: smaller copies of the picture average both, and what
 * the average no longer shows as relief is exactly what the squares have too much. The metal shows it as a softer shine.
 */
const forming = /* glsl */ `
	${head}
	/** Millimetres from the map's 0 to its 1. */
	const float DEEP = 0.06;
	float heightAt(ivec2 at) { return texelFetch(tForm, wrap(at), 0).r * DEEP; }

	/** Millimetres the finest relief adds: lines from the rolls along the bar, the waves they leave, and grain. */
	float fine(vec2 uv, float bare, float rust) {
		float lines = noise(uv, ivec2(4, 190)) * 0.005 + noise(uv, ivec2(9, 610)) * 0.0042 + noise(uv, ivec2(14, 1500)) * 0.0026;
		lines += noise(uv, ivec2(60, 1290)) * 0.002 - max(0.0, noise(uv, ivec2(5, 470)) - 0.33) * 0.04;
		float waves = noise(uv, ivec2(22, 17)) * 0.06 + noise(uv, ivec2(75, 41)) * 0.02;
		float grain = noise(uv, ivec2(2040, 1021)) * mix(0.0025, 0.009, bare) + noise(uv, ivec2(790, 397)) * mix(0.0025, 0.007, bare);
		float crust = noise(uv, ivec2(1310, 655)) * 0.03 * rust;
		return lines * lined(uv) * (1.0 - rust) * mix(1.0, 0.6, bare) + waves + grain + crust + dents(uv) - 0.012 * scratched(uv);
	}

	void main() {
		ivec2 at = ivec2(gl_FragCoord.xy);
		vec2 size = vec2(textureSize(tForm, 0));
		vec2 uv = gl_FragCoord.xy / size;
		vec2 step = 1.0 / size;
		vec3 c = texelFetch(tSkin, at, 0).rgb;
		float bare = bareAt(texelFetch(tForm, at, 0).r);
		float rust = rustAt(c);
		vec2 lean = vec2(
			heightAt(at + ivec2(1, 0)) - heightAt(at - ivec2(1, 0)) + fine(uv + vec2(step.x, 0), bare, rust) - fine(uv - vec2(step.x, 0), bare, rust),
			heightAt(at + ivec2(0, 1)) - heightAt(at - ivec2(0, 1)) + fine(uv + vec2(0, step.y), bare, rust) - fine(uv - vec2(0, step.y), bare, rust)
		) / (2.0 * uTexel);
		lean = clamp(lean, -0.5, 0.5);
		float tone = dot(c, vec3(1.0 / 3.0));
		float patches = 0.1 * noise(uv, ivec2(13, 11)) + 0.08 * noise(uv, ivec2(60, 90)) + 0.1 * noise(uv, ivec2(5, 230));
		float scale = mix(0.38, 0.31, smoothstep(0.07, 0.18, tone)) + patches;
		float rough = mix(mix(mix(scale, 0.37 + patches, bare), 0.88, rust), 0.5, scratched(uv));
		float dither = (hash(at + 91) - 0.5) / 255.0;
		color = vec4(lean + 0.5 + dither, dot(lean, lean) * 4.0, rough);
	}
`;

/**
 * The sawn end, in millimetres from its middle. Every tooth of the band leaves a shallow groove, and where two overlap, the
 * deeper one stays. The band bends under its load, so the grooves are flat arcs, and it trembles, which shows as faint waves.
 */
const ending = /* glsl */ `
	${head}
	const float TOOTH = 0.17;

	float toothed(vec2 p, vec2 uv) {
		float y = p.y + p.x * p.x / 900.0 + 0.5 * noise(uv, ivec2(2, 3)) + 0.03 * noise(uv, ivec2(11, 60));
		float first = floor(y / TOOTH);
		float deepest = -1.0;
		float lean = 0.0;
		for (float i = -3.0; i < 4.0; i++) {
			// The same teeth come round again and again. One that sticks out leaves its line each time.
			float tooth = first + i;
			vec4 dice = chance(int(mod(tooth, 53.0)) + 100);
			float off = y - (tooth + dice.x) * TOOTH;
			float set = 0.014 * dice.y + 0.02 * smoothstep(0.86, 1.0, dice.z) + 0.006 * sin(p.x * 1.7 + tooth * 0.42 + 6.0 * noise(uv, ivec2(3, 5)));
			float deep = set - off * off;
			if (deep > deepest) {
				deepest = deep;
				lean = off * 2.4;
			}
		}
		return lean;
	}

	/**
	 * Paint from a spray can, from the edge towards the middle: a mist that only closes along its middle, and single drops
	 * around it. The can was held to the end, so little of it got past the edge.
	 */
	float sprayed(vec2 p) {
		float along = (34.0 - p.y) / 25.0;
		float aside = (p.x + 10.0 - 5.0 * along - 1.6 * sin(along * 4.0)) / mix(5.6, 3.4, along);
		float beyond = max(0.0, length(p) - ${RAW.toFixed(1)});
		float mist = exp(-aside * aside) * smoothstep(1.2, 0.75, along) * (beyond > 0.0 ? 0.5 * exp(-beyond / 2.0) : 1.0);
		float steel = 1.0 - 0.85 * smoothstep(0.45, 1.0, mist);
		for (int k = 0; k < 27; k++) {
			int kind = k / 9;
			float cell = kind == 0 ? 0.2 : kind == 1 ? 0.42 : 1.4;
			float often = kind == 0 ? mist : kind == 1 ? 0.5 * mist : 0.12 * sqrt(mist);
			ivec2 at = ivec2(floor(p / cell)) + ivec2(k % 3, (k / 3) % 3) - 1;
			vec4 dice = vec4(hash(at + 300 + kind), hash(at + 500 + kind), hash(at + 700 + kind), hash(at + 900 + kind));
			float size = cell * mix(0.2, kind == 2 ? 0.4 : 0.6, dice.z * dice.z);
			if (dice.w < often) steel *= smoothstep(size - 0.05, size + 0.05, length((vec2(at) + dice.xy) * cell - p));
		}
		return 1.0 - steel;
	}

	void main() {
		vec2 uv = gl_FragCoord.xy / ${SHARP.toFixed(1)};
		vec2 p = (uv - 0.5) * ${END.toFixed(1)};
		vec2 lean = vec2(0.0);
		for (float i = 0.125; i < 1.0; i += 0.25) {
			vec2 aside = vec2(0.0, (i - 0.5) * ${(END / SHARP).toFixed(4)});
			float one = toothed(p + aside, uv) + 0.12 * noise(uv + aside / ${END.toFixed(1)}, ivec2(9, 900));
			lean += vec2(one, one * one) / 4.0;
		}
		float waves = 0.14 * noise(uv, ivec2(3, 21)) + 0.16 * noise(uv, ivec2(2, 7));
		lean += vec2(waves, 2.0 * lean.x * waves + waves * waves);
		float clean = 1.0 + 0.16 * noise(uv, ivec2(5, 160)) + 0.12 * noise(uv, ivec2(4, 5)) + 0.1 * noise(uv, ivec2(30, 420));
		// The teeth left ridges, and on those the paint is thin.
		float paint = sprayed(p) * (1.0 - 0.3 * smoothstep(0.006, 0.05, lean.y));
		color = vec4(clamp(lean.x, -0.5, 0.5) + 0.5, lean.y * 4.0, paint, clean * 0.9);
	}
`;

async function picture(name: `raw-${'skin' | 'form'}${'' | '-small'}`, colorSpace: ColorSpace): Promise<Texture> {
	const texture = new Texture(await file(`${name}.webp`));
	texture.colorSpace = colorSpace;
	texture.minFilter = texture.magFilter = NearestFilter;
	texture.generateMipmaps = false;
	texture.needsUpdate = true;
	return texture;
}

/** Works the maps out once, on the graphics card, from two small pictures. `fine` is for large screens. */
export async function loadRaw(renderer: WebGLRenderer, fine: boolean): Promise<Raw> {
	const size = fine && renderer.capabilities.maxTextureSize >= 4096 ? '' : '-small';
	const [tSkin, tForm] = await Promise.all([picture(`raw-skin${size}`, SRGBColorSpace), picture(`raw-form${size}`, NoColorSpace)]);

	// Safari stands still for 30 ms with each of them.
	for (const source of [tSkin, tForm]) {
		renderer.initTexture(source);
		await breath();
	}

	const sheet = new BufferGeometry();
	sheet.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
	const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

	const uniforms = { tSkin: { value: tSkin }, tForm: { value: tForm }, uTexel: { value: SKIN / (tSkin.image as ImageBitmap).width } };
	const bake = (fragmentShader: string, colorSpace: ColorSpace, width = (tSkin.image as ImageBitmap).width, height = width / 2): WebGLRenderTarget => {
		const target = new WebGLRenderTarget(width, height, {
			colorSpace,
			wrapS: RepeatWrapping,
			wrapT: RepeatWrapping,
			minFilter: LinearMipmapLinearFilter,
			magFilter: LinearFilter,
			generateMipmaps: true,
			// Small screens are for small graphics cards, and there the pixels lie closer together anyway.
			anisotropy: Math.min(size ? 4 : 8, renderer.capabilities.getMaxAnisotropy()),
			depthBuffer: false
		});
		const material = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader, uniforms, depthTest: false, depthWrite: false });
		const quad = new Mesh(sheet, material);
		quad.frustumCulled = false;
		renderer.setRenderTarget(target);
		renderer.render(quad as unknown as Scene, flat);
		renderer.setRenderTarget(null);
		material.dispose();
		return target;
	};

	const skin = bake(skinning, SRGBColorSpace);
	const form = bake(forming, NoColorSpace);
	const end = bake(ending, NoColorSpace, SHARP, SHARP);
	sheet.dispose();
	for (const source of [tSkin, tForm]) {
		source.dispose();
		(source.image as ImageBitmap).close();
	}

	return {
		skin: skin.texture,
		form: form.texture,
		end: end.texture,
		dispose: () => [skin, form, end].forEach((target) => target.dispose())
	};
}
