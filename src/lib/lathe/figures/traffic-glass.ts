import { MeshPhysicalMaterial, ShaderChunk, type Vector3 } from 'three';
import { tints } from './traffic-coat.ts';

/** The same numbers as in model/traffic/build.py: radius and height of the dome, and the hood around it. */
const pars = /* glsl */ `
	uniform vec3 uLamps;
	varying vec3 vLook;
	varying vec3 vRight;
	varying vec3 vUp;
	varying vec3 vFront;
	${tints}
	const float R = 8.7;
	const float BALL = 17.945;
	const float HOOD = 9.45;
	/** Width of one of the small lenses, and how a honeycomb of them repeats. */
	const float CELL = 1.27;
	const vec2 COMB = vec2(1.0, 1.7320508);
	/** No glass sits quite straight in its seal, so each of them catches the light a little differently. */
	const vec2 TILT[3] = vec2[3](vec2(0.022, -0.012), vec2(-0.018, 0.014), vec2(0.004, 0.026));

	/** How far the hood, or below it the collar, reaches in front of the glass, by the height at which it is hit. The real step between them would cut a notch into the reflection. */
	float reach(float c) {
		float front = 15.2 - 1.9 * pow(max(0.0, 1.0 - c) / 0.75, 1.6);
		return mix(1.0, mix(1.9, front, smoothstep(-0.72, 0.25, c)), smoothstep(-0.8, -0.66, c));
	}

	/** Where in its cell a spot lies. */
	vec2 cellAt(vec2 at) {
		vec2 a = mod(at, COMB) - COMB * 0.5;
		vec2 b = mod(at - COMB * 0.5, COMB) - COMB * 0.5;
		return dot(a, a) < dot(b, b) ? a : b;
	}

	/** Whether a ray leaving the glass gets out, or ends on the inside of the hood. */
	float escapes(vec3 from, vec3 to, float soft) {
		float a = max(1e-5, dot(to.xy, to.xy));
		float b = dot(from.xy, to.xy);
		float t = (sqrt(max(0.0, b * b - a * (dot(from.xy, from.xy) - HOOD * HOOD))) - b) / a;
		vec2 hit = from.xy + to.xy * t;
		return smoothstep(-soft, soft, from.z + t * to.z - reach(hit.y / HOOD)) * step(0.0, to.z);
	}
`;

/** Behind the smooth dome lies a honeycomb of small lenses, and behind each of them an LED. */
const optics = /* glsl */ `
	int lamp = 2 - int(vUv.x);
	vec2 p = vec2(fract(vUv.x) - 0.5, 0.5 - vUv.y) / 0.48 * R;
	vec3 look = normalize(vLook);
	vec3 dome = normalize(vec3(p + TILT[lamp] * BALL, sqrt(BALL * BALL - dot(p, p))));
	vec3 inside = refract(-look, dome, 1.0 / 1.5);
	vec2 q = p + inside.xy / max(0.3, -inside.z) * 1.6;
	vec2 cell = cellAt(q / CELL);
	vec3 prism = normalize(vec3(cell * 1.5, 1.0));
	normal = normalize(vRight * prism.x + vUp * prism.y + vFront * prism.z);
	vec3 from = vec3(p, dome.z * BALL - BALL + 2.25);
	// The fewer pixels a small lens has, the wider it throws its light: else the glints flicker as single white dots.
	vec2 turn = vec2(length(dFdx(q)), length(dFdy(q))) / CELL * 1.5;
	roughnessFactor = pow(pow4(roughnessFactor) + min(0.18, 0.3 * dot(turn, turn)), 0.25);
`;

/** The mesh of the dome is too coarse for a clean reflection. */
const polished = /* glsl */ `
	clearcoatNormal = normalize(vRight * dome.x + vUp * dome.y + vFront * dome.z);
`;

const light = /* glsl */ `
	vec3 tint = TINTS[lamp];
	float level = uLamps[lamp];
	float middle = exp(-dot(q, q) / 26.0);
	// Seen through its lens, an LED away from the middle moves outwards in its cell.
	vec2 off = cell - q / R * 0.2;
	float spot = exp(-dot(off, off) / 0.03);
	float halo = exp(-dot(off, off) / 0.14);
	float rim = smoothstep(R, R - 1.4, length(p));
	totalEmissiveRadiance = tint * level * (spot * mix(1.5, 7.0, middle) + halo * mix(0.7, 1.9, middle) + mix(0.2, 0.75, middle)) * mix(0.35, 1.0, rim);
	diffuseColor.rgb = tint * 0.13 + 0.004;
`;

const mirrored = ShaderChunk.lights_fragment_maps
	.replace('getIBLRadiance( geometryViewDir, geometryNormal, material.roughness )', 'getIBLRadiance( geometryViewDir, geometryNormal, material.roughness ) * escapes(from, reflect(-look, prism), 1.6)')
	.replace('getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness )', 'getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness ) * escapes(from, reflect(-look, dome), 0.5) * 2.0');

/** Tinted glass over prisms over LEDs. The UVs say where on it, and in their whole numbers on which lamp, from the bottom up: green, amber, red. */
export function glass(lamps: { value: Vector3 }): MeshPhysicalMaterial {
	const material = new MeshPhysicalMaterial({ roughness: 0.16, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.03 });
	material.defines = { ...material.defines, USE_UV: '' };
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, { uLamps: lamps });
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec3 vLook; varying vec3 vRight; varying vec3 vUp; varying vec3 vFront;')
			.replace(
				'#include <project_vertex>',
				`#include <project_vertex>
				vLook = transpose(mat3(modelViewMatrix)) * -mvPosition.xyz;
				vRight = normalize(normalMatrix[0]); vUp = normalize(normalMatrix[1]); vFront = normalize(normalMatrix[2]);`
			);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${pars}`)
			.replace('#include <normal_fragment_maps>', optics)
			.replace('#include <clearcoat_normal_fragment_maps>', polished)
			.replace('#include <emissivemap_fragment>', light)
			.replace('#include <lights_fragment_maps>', mirrored);
	};
	return material;
}
