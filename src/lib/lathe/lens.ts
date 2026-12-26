import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	DepthTexture,
	GLSL3,
	HalfFloatType,
	LinearFilter,
	Mesh,
	NearestFilter,
	OrthographicCamera,
	RawShaderMaterial,
	RGBAFormat,
	UnsignedIntType,
	Vector2,
	WebGLRenderTarget,
	type PerspectiveCamera,
	type Scene,
	type WebGLRenderer
} from 'three';
import { OPEN } from './squeeze.ts';
import { aimSweep, SLOW, sweep, sweeping } from './sweep.ts';

const vertex = /* glsl */ `
	in vec3 position;
	out vec2 uv;
	void main() {
		uv = position.xy * 0.5 + 0.5;
		gl_Position = vec4(position.xy, 0.0, 1.0);
	}
`;

/** Without a word about it, a card may read pictures with so few bits that only -2 to 2 fits. */
const head = /* glsl */ `
	precision highp float;
	precision mediump sampler2D;
	in vec2 uv;
	out vec4 color;
`;

/** Halves the picture and keeps how blurred each spot should be, in pixels, in alpha. */
const halve = /* glsl */ `
	${head}
	uniform sampler2D tScene;
	uniform highp sampler2D tDepth;
	uniform vec2 uTexel;
	uniform vec2 uRange;
	uniform float uFocus;
	uniform float uBlur;
	uniform float uMost;

	/** The workshop behind is already out of focus in the photograph: it is marked as further than any real blur. */
	float blurAt(vec2 at) {
		float depth = texture(tDepth, at).x;
		if (depth > 0.9999) return uMost + 2.0;
		float z = uRange.x * uRange.y / (uRange.y - depth * (uRange.y - uRange.x));
		return clamp(uBlur * (z - uFocus) / z, -uMost, uMost);
	}

	void main() {
		vec3 total = vec3(0.0);
		float weight = 0.0;
		float nearest = 1e3;
		for (int i = 0; i < 4; i++) {
			vec2 at = uv + uTexel * (vec2(i & 1, i >> 1) - 0.5);
			// Still squeezed, so that a single bright spot does not win over its neighbours.
			vec3 c = min(texture(tScene, at).rgb, vec3(60.0 / 61.0));
			total += c;
			weight += 1.0 - max(c.r, max(c.g, c.b));
			#ifdef SOFT
				nearest = min(nearest, blurAt(at));
			#endif
		}
		color = vec4(total / weight, nearest);
	}
`;

/** The widest blur in each tile, so the gather never looks further than it has to. */
const widest = /* glsl */ `
	${head}
	uniform sampler2D tHalf;
	uniform float uMost;
	void main() {
		ivec2 corner = ivec2(gl_FragCoord.xy) * TILE;
		ivec2 last = textureSize(tHalf, 0) - 1;
		float most = 0.0;
		for (int y = 0; y < TILE; y += 2) {
			for (int x = 0; x < TILE; x += 2) {
				float size = texelFetch(tHalf, min(corner + ivec2(x, y), last), 0).a;
				if (size <= uMost + 1.0) most = max(most, abs(size));
			}
		}
		color = vec4(most);
	}
`;

/** A blurred spot reaches into the tiles around it. */
const spread = /* glsl */ `
	${head}
	uniform sampler2D tInput;
	void main() {
		ivec2 last = textureSize(tInput, 0) - 1;
		float most = 0.0;
		for (int y = -2; y <= 2; y++) {
			for (int x = -2; x <= 2; x++) most = max(most, texelFetch(tInput, clamp(ivec2(gl_FragCoord.xy) + ivec2(x, y), ivec2(0), last), 0).r);
		}
		color = vec4(most);
	}
`;

/** One disc gather, after Dennis Gustafsson: cheap, and bright chips turn into real bokeh discs. */
const gather = /* glsl */ `
	${head}
	uniform sampler2D tHalf;
	uniform sampler2D tWidest;

	void main() {
		ivec2 last = textureSize(tHalf, 0) - 1;
		vec4 centre = texelFetch(tHalf, ivec2(gl_FragCoord.xy), 0);
		float reach = texelFetch(tWidest, ivec2(gl_FragCoord.xy) / TILE, 0).r + 1.0;
		// Never more than about 150 samples, however wide the blur, and close steps for a narrow one: an edge must not turn into a comb.
		float grow = max(min(1.15, reach * reach / 48.0), reach * reach / 300.0);
		float own = abs(centre.a);
		vec3 total = centre.rgb;
		float count = 1.0;
		float front = 0.0;
		float radius = grow;
		for (float turn = 0.0; radius < reach; turn += 2.39996323) {
			// Read smoothed, a sharp edge in front of the far room would count as half as blurred as the room, and glow over it.
			vec4 near = texelFetch(tHalf, clamp(ivec2(gl_FragCoord.xy + vec2(cos(turn), sin(turn)) * radius * 0.5), ivec2(0), last), 0);
			float size = abs(near.a);
			if (near.a > centre.a) size = clamp(size, 0.0, own * 2.0);
			float hit = smoothstep(radius - 0.75, radius + 0.75, size);
			total += mix(total / count, near.rgb, hit);
			front += near.a < centre.a - 1.0 ? hit : 0.0;
			count += 1.0;
			radius += grow / radius;
		}
		color = vec4(total / count, clamp(front / count * 2.4, 0.0, 1.0));
	}
`;

const down = /* glsl */ `
	${head}
	uniform sampler2D tInput;
	uniform vec2 uTexel;
	void main() {
		vec3 c = texture(tInput, uv).rgb * 0.125;
		for (int i = 0; i < 4; i++) {
			vec2 q = vec2(i & 1, i >> 1) * 2.0 - 1.0;
			c += texture(tInput, uv + q * uTexel).rgb * 0.125;
			c += texture(tInput, uv + q * uTexel * 2.0).rgb * 0.03125;
			c += texture(tInput, uv + (i < 2 ? vec2(q.x, 0.0) : vec2(0.0, q.x)) * uTexel * 2.0).rgb * 0.0625;
		}
		color = vec4(c, 1.0);
	}
`;

const up = /* glsl */ `
	${head}
	uniform sampler2D tInput;
	uniform vec2 uTexel;
	void main() {
		vec3 c = texture(tInput, uv).rgb * 4.0;
		for (int i = 0; i < 4; i++) {
			vec2 q = vec2(i & 1, i >> 1) * 2.0 - 1.0;
			c += texture(tInput, uv + q * uTexel).rgb;
			c += texture(tInput, uv + (i < 2 ? vec2(q.x, 0.0) : vec2(0.0, q.x)) * uTexel).rgb * 2.0;
		}
		color = vec4(c / 16.0, 1.0);
	}
`;

const develop = /* glsl */ `
	${head}
	uniform sampler2D tScene;
	uniform sampler2D tSoft;
	uniform sampler2D tGlow;
	uniform highp sampler2D tDepth;
	uniform vec2 uRange;
	uniform float uFocus;
	uniform float uBlur;
	uniform float uGlow;
	uniform float uExposure;
	uniform float uPaper;
	uniform vec2 uTexel;
	${OPEN}

	vec3 film(vec3 c) {
		c = mat3(0.59719, 0.076, 0.0284, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
		vec3 a = c * (c + 0.0245786) - 0.000090537;
		vec3 b = c * (0.983729 * c + 0.432951) + 0.238081;
		return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b), 0.0, 1.0);
	}

	void main() {
		vec3 c = open(texture(tScene, uv).rgb);
		#ifdef SOFT
			// Whatever is nearest around here decides. An edge pixel knows only one of the two depths that meet in it.
			float depth = texture(tDepth, uv).x;
			for (int i = 0; i < 4; i++) depth = min(depth, texture(tDepth, uv + uTexel * (vec2(i & 1, i >> 1) * 4.0 - 2.0)).x);
			float z = uRange.x * uRange.y / (uRange.y - depth * (uRange.y - uRange.x));
			vec4 soft = texture(tSoft, uv);
			// The far room is a photograph and out of focus already.
			c = mix(c, soft.rgb, max(depth > 0.9999 ? 0.0 : smoothstep(0.7, 2.4, abs(uBlur * (z - uFocus) / z)), soft.a));
		#endif
		c += texture(tGlow, uv).rgb * uGlow * (1.0 - uPaper);
		vec2 off = uv - 0.5;
		c *= 1.0 - dot(off, off) * 0.62 * (1.0 - uPaper);
		c = film(c * uExposure);
		color = vec4(mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
	}
`;

/** Fits the picture to the screen's own pixels. Left to the browser, the fine grooves would beat against them. */
const show = /* glsl */ `
	${head}
	uniform sampler2D tPrint;
	uniform float uShrink;
	uniform float uTime;
	uniform float uPaper;

	/** Looks half a screen pixel apart are blind to exactly the lines that would beat. The outer ones only keep it crisp. */
	vec3 smaller() {
		vec2 off = 0.25 * uShrink / vec2(textureSize(tPrint, 0));
		vec3 total = vec3(0.0);
		for (int i = 0; i < 4; i++) {
			vec2 at = off * (vec2(i & 1, i >> 1) * 2.0 - 1.0);
			total += 0.338 * texture(tPrint, uv + at).rgb;
			total -= 0.044 * (texture(tPrint, uv + at * vec2(3.0, 1.0)).rgb + texture(tPrint, uv + at * vec2(1.0, 3.0)).rgb);
		}
		return total;
	}

	/** A smooth curve through the pixels (Catmull-Rom), without its faint corners. */
	vec3 larger() {
		vec2 size = vec2(textureSize(tPrint, 0));
		vec2 middle = floor(uv * size - 0.5) + 0.5;
		vec2 f = uv * size - middle;
		vec2 before = f * (f * (1.0 - 0.5 * f) - 0.5);
		vec2 after = f * f * (0.5 * f - 0.5);
		vec2 next = f * (0.5 + f * (2.0 - 1.5 * f));
		vec2 between = 1.0 - before - after;
		vec2 at = (middle + next / between) / size;
		vec2 low = (middle - 1.0) / size;
		vec2 high = (middle + 2.0) / size;
		vec4 total = vec4(texture(tPrint, at).rgb, 1.0) * between.x * between.y
			+ vec4(texture(tPrint, vec2(low.x, at.y)).rgb, 1.0) * before.x * between.y
			+ vec4(texture(tPrint, vec2(high.x, at.y)).rgb, 1.0) * after.x * between.y
			+ vec4(texture(tPrint, vec2(at.x, low.y)).rgb, 1.0) * between.x * before.y
			+ vec4(texture(tPrint, vec2(at.x, high.y)).rgb, 1.0) * between.x * after.y;
		return total.rgb / total.a;
	}

	void main() {
		float grain = fract(sin(dot(gl_FragCoord.xy + fract(uTime) * 61.0, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
		color = vec4((uShrink > 1.0 ? smaller() : larger()) + grain * mix(0.015, 0.009, uPaper), 1.0);
	}
`;

type Uniforms = Record<string, { value: unknown }>;

const pass = (fragmentShader: string, uniforms: Uniforms, defines = {}) =>
	new RawShaderMaterial({ glslVersion: GLSL3, defines: { TILE, ...defines }, vertexShader: vertex, fragmentShader, uniforms, depthTest: false, depthWrite: false });

const LEVELS = 6;
/** Side of a tile, in half-size pixels. Two of them must cover the widest blur. */
const TILE = 16;
/** Widest blur in full-size pixels at 900 px of height. */
const MOST = 30;

export interface Lens {
	/** `shrink` is how many drawn pixels go into one on screen. */
	size: (width: number, height: number, shrink: number) => void;
	/** Builds the shaders of all steps, one with every call. */
	build: () => (() => void)[];
	/** `travel` is how many millimetres the bar slides while the shutter is open. */
	draw: (scene: Scene, camera: PerspectiveCamera, focus: number, stop: number, time: number, travel: number) => void;
	exposure: { value: number };
	paper: { value: number };
	/** What the scene itself is drawn into. */
	target: WebGLRenderTarget;
	dispose: () => void;
}

/** Renders like a camera: real aperture blur, a little glow, film response, grain. */
export function lens(renderer: WebGLRenderer, soft: boolean, samples: number): Lens {
	const film = new WebGLRenderTarget(1, 1, { type: HalfFloatType, format: RGBAFormat, samples });
	// Only the blur asks how far away things are.
	if (soft) film.depthTexture = Object.assign(new DepthTexture(1, 1, UnsignedIntType), { minFilter: NearestFilter, magFilter: NearestFilter });
	else film.resolveDepthBuffer = false;
	const look = soft ? { SOFT: '' } : {};
	const plain = { type: HalfFloatType, format: RGBAFormat, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false };
	const half = new WebGLRenderTarget(1, 1, plain);
	const blurred = new WebGLRenderTarget(1, 1, plain);
	const print = new WebGLRenderTarget(1, 1, plain);
	const swept = new WebGLRenderTarget(1, 1, plain);
	const crisp = { ...plain, minFilter: NearestFilter, magFilter: NearestFilter };
	const tiles = new WebGLRenderTarget(1, 1, crisp);
	const reach = new WebGLRenderTarget(1, 1, crisp);
	const steps = Array.from({ length: LEVELS }, () => new WebGLRenderTarget(1, 1, plain));

	const range = { value: new Vector2() };
	const focusAt = { value: 1 };
	const blur = { value: 0 };
	const most = { value: MOST };
	const exposure = { value: 1 };
	const paper = { value: 0 };
	const time = { value: 0 };
	const picture = { value: film.texture };
	const motion = sweeping();
	const texel = () => ({ value: new Vector2() });

	const sliding = pass(head + sweep, { tScene: { value: film.texture }, tDepth: { value: film.depthTexture }, ...motion });
	const halving = pass(halve, { tScene: picture, tDepth: { value: film.depthTexture }, uTexel: texel(), uRange: range, uFocus: focusAt, uBlur: blur, uMost: most }, look);
	const tiling = pass(widest, { tHalf: { value: half.texture }, uMost: most });
	const spreading = pass(spread, { tInput: { value: tiles.texture } });
	const gathering = pass(gather, { tHalf: { value: half.texture }, tWidest: { value: reach.texture } });
	const lowering = pass(down, { tInput: { value: null }, uTexel: texel() });
	const raising = pass(up, { tInput: { value: null }, uTexel: texel() });
	raising.transparent = true;
	raising.blending = AdditiveBlending;
	const developing = pass(develop, {
		tScene: picture,
		tSoft: { value: blurred.texture },
		tGlow: { value: steps[0]!.texture },
		tDepth: { value: film.depthTexture },
		uRange: range,
		uFocus: focusAt,
		uBlur: blur,
		uGlow: { value: 0.022 },
		uExposure: exposure,
		uPaper: paper,
		uTexel: halving.uniforms['uTexel']!
	}, look);
	const showing = pass(show, { tPrint: { value: print.texture }, uShrink: { value: 1 }, uTime: time, uPaper: paper });

	const sheet = new BufferGeometry();
	sheet.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
	const quad = new Mesh(sheet, halving);
	quad.frustumCulled = false;
	const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

	const run = (material: RawShaderMaterial, target: WebGLRenderTarget | null) => {
		quad.material = material;
		renderer.setRenderTarget(target);
		renderer.render(quad as unknown as Scene, flat);
	};
	const feed = (material: RawShaderMaterial, source: WebGLRenderTarget, stretch = 1) => {
		material.uniforms['tInput']!.value = source.texture;
		(material.uniforms['uTexel']!.value as Vector2).set(stretch / source.width, stretch / source.height);
	};

	/** The smear is first needed in the middle of a ride, and a card only gets a shader ready when it draws with it. So the very first picture has one, too. */
	let slid = false;

	return {
		exposure,
		paper,
		target: film,
		size(width, height, shrink) {
			film.setSize(width, height);
			print.setSize(width, height);
			swept.setSize(width, height);
			showing.uniforms['uShrink']!.value = shrink;
			half.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
			blurred.setSize(half.width, half.height);
			for (const target of [tiles, reach]) target.setSize(Math.ceil(half.width / TILE), Math.ceil(half.height / TILE));
			steps.forEach((step, i) => step.setSize(Math.max(2, width >> (i + 1)), Math.max(2, height >> (i + 1))));
			(halving.uniforms['uTexel']!.value as Vector2).set(1 / width, 1 / height);
			most.value = Math.min(TILE * 4 - 2, (MOST * height) / 900);
		},
		build: () =>
			[halving, lowering, raising, developing, showing, ...(soft ? [sliding, tiling, spreading, gathering] : [])].map((material) => () => {
				quad.material = material;
				renderer.compile(quad, flat);
			}),
		draw(scene, camera, focus, stop, now, travel) {
			range.value.set(camera.near, camera.far);
			focusAt.value = focus;
			const focal = camera.getFocalLength();
			blur.value = ((focal * focal) / (stop * (focus - focal)) / camera.getFilmHeight()) * film.height * 0.5;
			time.value = now;

			renderer.autoClear = true;
			renderer.setRenderTarget(film);
			renderer.render(scene, camera);
			renderer.autoClear = false;
			const fast = soft && (Math.abs(travel) > SLOW || !slid);
			slid = true;
			picture.value = fast ? swept.texture : film.texture;
			if (fast) {
				aimSweep(motion, camera, travel);
				run(sliding, swept);
			}
			run(halving, half);
			if (soft) {
				run(tiling, tiles);
				run(spreading, reach);
				run(gathering, blurred);
			}
			feed(lowering, soft ? blurred : half);
			run(lowering, steps[0]!);
			for (let i = 1; i < LEVELS; i++) {
				feed(lowering, steps[i - 1]!);
				run(lowering, steps[i]!);
			}
			for (let i = LEVELS - 1; i > 0; i--) {
				feed(raising, steps[i]!);
				run(raising, steps[i - 1]!);
			}
			run(developing, print);
			run(showing, null);
		},
		dispose() {
			[film, half, tiles, reach, blurred, print, swept, ...steps].forEach((target) => target.dispose());
			[sliding, halving, tiling, spreading, gathering, lowering, raising, developing, showing].forEach((material) => material.dispose());
			film.depthTexture?.dispose();
			sheet.dispose();
		}
	};
}
