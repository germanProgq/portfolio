import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshPhysicalMaterial, RepeatWrapping, ShaderChunk, type Texture, type Vector3 } from 'three';

/** Colour and strength of the lamps' light: red, amber, green. The film turns bright green pale long before it does so with red. */
export const tints = /* glsl */ `
	const mat3 TINTS = mat3(1.0, 0.008, 0.01, 1.0, 0.26, 0.0, 0.0, 0.42, 0.13);
`;

/** One tile of powder coating in millimetres and pixels, and how many millimetres the second UV set is wide (CLOTH in model/traffic/kit.py). */
const TILE = 6;
const SIDE = 256;
const CLOTH = 160;
/** Millimetres the tool moved with every turn when it faced the ring under the nuts. */
const FEED = 0.5;
/** The lightest paint there is (LOOKS in model/traffic/kit.py). */
const PAINT = 0.026;

/** Smooth, seamless noise, blurred over `size` pixels to either side and scaled so that most of it lies between -1 and 1. Plain loops: it runs while the page is already moving. */
function waves(size: number, seed: number): Float32Array {
	const wrap = SIDE - 1;
	let field = new Float32Array(SIDE * SIDE);
	for (let i = 0, state = seed; i < field.length; i++) field[i] = (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 31 - 1;
	for (let pass = 0; pass < 6; pass++) {
		const step = pass % 2 ? 1 : SIDE;
		const next = new Float32Array(field.length);
		for (let line = 0; line < SIDE; line++) {
			const first = (line * SIDE) / step;
			let sum = 0;
			for (let i = -size; i <= size; i++) sum += field[first + (i & wrap) * step]!;
			for (let i = 0; i < SIDE; i++) {
				next[first + i * step] = sum;
				sum += field[first + ((i + size + 1) & wrap) * step]! - field[first + ((i - size) & wrap) * step]!;
			}
		}
		field = next;
	}
	let power = 0;
	for (let i = 0; i < field.length; i++) power += field[i]! ** 2;
	const spread = Math.sqrt(power / field.length) * 2;
	return field.map((v) => v / spread);
}

/** Powder coating close up: its slopes in red and green, and a ragged noise in alpha for the outlines of wear and dust. */
function powder(): DataTexture {
	const grains = waves(1, 7);
	const peel = waves(3, 11);
	const rags = waves(2, 23);
	const height = grains.map((v, i) => v * 0.55 + peel[i]! * 0.3);
	const pixels = new Uint8Array(SIDE * SIDE * 4);
	for (let i = 0; i < height.length; i++) {
		const row = i & -SIDE;
		const x = (height[i]! - height[row | ((i + 1) & (SIDE - 1))]!) * 0.7;
		const y = (height[i]! - height[(i + SIDE) & (height.length - 1)]!) * 0.7;
		const long = 127.5 / Math.sqrt(x * x + y * y + 1);
		pixels[i * 4] = x * long + 127.5;
		pixels[i * 4 + 1] = y * long + 127.5;
		pixels[i * 4 + 2] = long + 127.5;
		pixels[i * 4 + 3] = rags[i]! * 90 + grains[i]! * 38 + 127.5;
	}
	const texture = new DataTexture(pixels, SIDE, SIDE);
	texture.wrapS = texture.wrapT = RepeatWrapping;
	texture.magFilter = LinearFilter;
	texture.minFilter = LinearMipmapLinearFilter;
	texture.generateMipmaps = true;
	texture.anisotropy = 4;
	texture.channel = 1;
	texture.repeat.setScalar(CLOTH / TILE);
	texture.needsUpdate = true;
	return texture;
}

/**
 * Each corner carries what it is made of: grey, roughness, metalness, powder (on bare metal: how far its marks smear). The
 * masks only say where edges wear off and dust settles; the ragged outline comes from the powder's own noise, so it stays
 * crisp however close one looks. From further away its dots would only glitter, and the edge turns into an even shine.
 * Beside the white foil the powder fades over a few tenths of a millimetre, and the middle of that fade is drawn as an edge
 * one pixel wide. A plain border between two faces shows steps, and they crawl along it while the piece sways.
 */
const made = /* glsl */ `
	vec3 mask = texture2D(aoMap, vAoMapUv).rgb;
	vec4 tile = texture2D(normalMap, vNormalMapUv);
	vec3 grain = tile.xyz * 2.0 - 1.0;
	float coated = clamp((vColor.a - 0.5) / max(fwidth(vColor.a), 1e-4) + 0.5, 0.0, 1.0);
	float grey = mix(vColor.r, min(vColor.r, PAINT), coated);
	float metal = vColor.b;
	float foil = (1.0 - coated) * (1.0 - metal);
	float patches = mix(texture2D(normalMap, vNormalMapUv * 0.0625 + 0.3).a, texture2D(normalMap, vNormalMapUv.yx * 0.19 + 0.6).a, 0.4);
	float ragged = (tile.a - 0.5) * smoothstep(0.17, 0.06, length(fwidth(vNormalMapUv)) * TILE);
	float edge = mask.g * smoothstep(0.4, 0.75, patches) * max(0.0, vColor.a * 2.0 - 1.0) + ragged * 0.4 - 0.465;
	float blur = clamp(fwidth(edge), 0.09, 0.4) * 0.5;
	float worn = smoothstep(-blur, blur, edge) * coated;
	float dust = clamp(mask.b * (0.5 + 0.6 * patches + ragged * 0.6), 0.0, 1.0) * (1.0 - worn);
	float grime = (smoothstep(0.3, 0.8, patches) * 0.6 + ragged * 0.5) * foil;
	diffuseColor.rgb = mix(vec3(grey), vec3(0.36, 0.355, 0.34), worn) * (1.0 - grime * vec3(0.12, 0.14, 0.18));
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.21, 0.19, 0.155), dust * 0.5);
	float roughnessFactor = mix(mix(vColor.g, 0.4, worn), 0.9, dust * 0.55);
	float metalnessFactor = mix(metal, 1.0, worn) * (1.0 - dust * 0.4);
`;

/**
 * Where the grains are finer than a pixel they flatten out, and what they scattered goes into the roughness instead. Bare
 * metal shows the marks of its tool, and on a faced ring the way it moved with every turn, as long as a pixel can.
 */
const grained = /* glsl */ `
	float faced = metal * vColor.a;
	{
		float bumpy = coated * (1.0 - worn);
		vec4 marks = texture2D(normalMap, vNormalMapUv * vec2(0.01, 1.2));
		float turns = vNormalMapUv.y * TILE / FEED;
		float ridge = 0.35 * (marks.y * 2.0 - 1.0) * metal + 0.4 * faced * sin(turns * PI2) * smoothstep(0.6, 0.25, fwidth(turns));
		roughnessFactor = sqrt(roughnessFactor * roughnessFactor + (1.0 - min(1.0, length(grain))) * 1.6 * bumpy) + (marks.a - 0.5) * 0.1 * metal;
		normal = normalize(tbn * vec3(grain.xy * bumpy + vec2(0.0, ridge), max(grain.z, 0.1)));
	}
`;

/** Tool marks smear what bare metal mirrors, across the marks. The fewer the looks, the wider each of them. */
const smear = /* glsl */ `
	vec3 smeared(vec3 eye, vec3 face, vec3 aside, float roughness) {
		const float SHARE[3] = float[3](0.456, 0.238, 0.034);
		float wide = sqrt(length(vec2(pow2(roughness), length(aside) / 5.0)));
		vec3 total = vec3(0.0);
		for (int i = -2; i <= 2; i++) total += getIBLRadiance(eye, normalize(face + aside * float(i) * 0.5), wide) * SHARE[abs(i)];
		return total;
	}
`;

const plain = 'getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )';
const mirrored = ShaderChunk.lights_fragment_maps.replace(
	`iblRadiance = ${plain}`,
	`iblRadiance = metal > 0.5 ? smeared(geometryViewDir, geometryNormal, normalize(tbn[1] + 1e-5) * (0.1 + faced), material.roughness) : ${plain}`
);

/** What the lamps throw on their hoods and doors, baked for each of them on its own. It comes from the side, so the grains show in it. */
const lit = /* glsl */ `
	totalEmissiveRadiance = TINTS * (texture2D(emissiveMap, vEmissiveMapUv).rgb * uLamps) * clamp(1.0 + (grain.x + grain.y) * 1.5, 0.3, 1.8);
`;

/** Powder-coated aluminium, steel, rubber and white foil in one material. Its grains shade each other, so it shines less at a glancing angle than smooth paint. */
export function coat(aoMap: Texture, emissiveMap: Texture, lamps: { value: Vector3 }): MeshPhysicalMaterial {
	const material = new MeshPhysicalMaterial({ vertexColors: true, aoMap, emissiveMap, emissive: 0xffffff, normalMap: powder(), ior: 2.333, specularIntensity: 0.2 });
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, { uLamps: lamps });
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\nuniform vec3 uLamps;\nconst float TILE = ${TILE.toFixed(1)};\nconst float FEED = ${FEED};\nconst float PAINT = ${PAINT};\n${tints}`)
			.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${smear}`)
			.replace('#include <color_fragment>', made)
			.replace('#include <roughnessmap_fragment>', '')
			.replace('#include <metalnessmap_fragment>', '')
			.replace('#include <normal_fragment_maps>', grained)
			.replace('#include <emissivemap_fragment>', lit)
			.replace('#include <lights_fragment_maps>', mirrored);
	};
	return material;
}
