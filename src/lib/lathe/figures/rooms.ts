import { MeshPhysicalMaterial, type Texture, type Vector3 } from 'three';
import { calm, lampHere, lampPars } from './worked.ts';

const pars = /* glsl */ `
	varying vec2 vSpot;
	centroid varying vec4 vRoom;
	centroid varying float vSeed;
	varying vec3 vUpward;
	centroid varying vec3 vLamp;
	const float CEILING = 8.9;
	const float STOREY = 9.6;

	float hash1(float n) {
		return fract(sin(n * 78.233 + 1.7) * 43758.5453);
	}

	/** 1 inside a rectangle, with an edge as soft as a pixel. */
	float slab(vec2 p, vec2 middle, vec2 size) {
		vec2 d = abs(p - middle) - size;
		return 1.0 - smoothstep(-0.05, 0.05, max(d.x, d.y));
	}

	/** A box behind the window: walls, floor, ceiling, one lamp, something on the wall and something along it. */
	vec3 room(vec2 at, vec3 ray, float wide, float deep, float seed) {
		float a = hash1(seed);
		float b = hash1(seed + 0.31);
		float c = hash1(seed + 0.57);
		float side = wide + 0.8 + 2.4 * a;
		vec3 from = vec3(at.x - (b - 0.5) * 1.8, at.y, 0.0);
		vec3 far = vec3((sign(ray.x) * side - from.x) / ray.x, ((ray.y > 0.0 ? CEILING : 0.0) - from.y) / ray.y, -deep / ray.z);
		float t = min(far.x, min(far.y, far.z));
		vec3 hit = from + ray * t;
		vec3 paper = mix(mix(vec3(0.86, 0.76, 0.6), vec3(0.8, 0.6, 0.42), step(0.35, c)), mix(vec3(0.62, 0.66, 0.5), vec3(0.88, 0.82, 0.74), step(0.8, c)), step(0.62, c));
		vec3 facing = vec3(0.0, 0.0, 1.0);
		vec3 color = paper;
		if (t == far.z) {
			color = mix(color, color * vec3(0.4, 0.31, 0.24), slab(hit.xy, vec2((c - 0.5) * side * 1.4, 1.5 + 2.4 * step(0.6, a)), vec2(1.0 + b, 1.5 + 2.4 * step(0.6, a))));
			color = mix(color, vec3(0.35, 0.3, 0.26) + 0.5 * b, slab(hit.xy, vec2((a - 0.5) * side, 5.6), vec2(0.55 + 0.5 * c, 0.5)) * step(0.3, b));
		} else if (t == far.x) facing = vec3(-sign(ray.x), 0.0, 0.0);
		else {
			facing = vec3(0.0, -sign(ray.y), 0.0);
			color = ray.y > 0.0 ? vec3(0.9, 0.87, 0.82) : vec3(0.36, 0.2, 0.1);
		}
		vec3 lamp = vec3((a - 0.5) * side * 0.9, CEILING - 1.2 - 1.6 * b, -deep * (0.4 + 0.2 * c));
		vec3 way = lamp - hit;
		float gap = dot(way, way);
		color *= 0.3 + 15.0 * max(dot(facing, way), 0.0) / (gap * sqrt(gap) + 2.0);
		vec3 there = lamp - from;
		float along = dot(there, ray);
		return along < t ? mix(vec3(4.2, 3.5, 2.6), color, smoothstep(0.42, 0.55, length(there - ray * along))) : color;
	}

	/** Cloth close behind the glass, lit from the room: two halves drawn to the sides, one half drawn across, or a thin veil. */
	vec3 curtain(vec3 behind, vec2 at, vec3 ray, float wide, float seed) {
		float habit = hash1(seed + 0.77);
		vec2 q = at - ray.xy * (0.35 / ray.z);
		float wave = q.x * 7.0 + 1.6 * sin(q.x * 1.9 + seed * 5.0) + 0.3 * sin(q.y * 1.1 + seed * 9.0);
		float fold = 0.5 + 0.5 * sin(wave);
		vec3 cloth = mix(vec3(0.95, 0.72, 0.42), mix(vec3(0.78, 0.46, 0.27), vec3(0.95, 0.86, 0.7), step(0.5, hash1(seed + 0.93))), step(0.4, hash1(seed + 0.13)));
		vec3 drawn = cloth * (0.24 + 0.62 * fold * fold) * (0.72 + 0.05 * q.y);
		float left = habit < 0.3 ? 0.0 : habit < 0.62 ? 0.26 : habit < 0.8 ? 0.62 : 0.0;
		float right = habit < 0.3 ? 0.0 : habit < 0.62 ? 0.22 : 0.0;
		float x = q.x / wide * 0.5 + 0.5;
		float edge = 0.02 * sin(q.y * 0.9 + seed * 7.0);
		behind = mix(behind, vec3(0.92, 0.84, 0.7) * (0.5 + 0.3 * fold), habit > 0.8 ? 0.7 : 0.0);
		return mix(behind, drawn, max(1.0 - smoothstep(left - 0.015, left + 0.015, x + edge), smoothstep(1.0 - right - 0.015, 1.0 - right + 0.015, x + edge)));
	}

	/** Two flights to every storey, one behind the other, and a lamp on every landing: only their glow comes through the bricks. */
	vec3 stairs(vec2 at) {
		float x = clamp(at.x / 1.8, -1.0, 1.0) * 0.5 + 0.5;
		float near = mod(at.y - STOREY * 0.5 * x + 0.9, STOREY);
		float back = mod(at.y - STOREY * 0.5 * (2.0 - x) + 0.9, STOREY);
		float glow = exp(-0.5 * abs(mod(at.y, STOREY) - 6.6));
		float light = (0.34 + 1.2 * glow) * (1.0 - 0.62 * (1.0 - smoothstep(1.3, 2.1, near))) * (1.0 - 0.4 * (1.0 - smoothstep(1.2, 2.2, back)));
		return light * mix(vec3(0.95, 0.7, 0.42), vec3(1.0, 0.86, 0.66), glow);
	}

	/** A wall of glass bricks. Each of them is hollow: it turns the picture behind it over, and its rim is darker. */
	vec3 bricks(vec2 at, vec3 ray) {
		vec2 size = vec2(0.72, 0.8);
		vec2 q = at / size + vec2(0.5, 0.0);
		vec2 which = floor(q);
		vec2 off = q - which - 0.5;
		float pixel = length(fwidth(at)) * 0.7;
		float own = hash1(which.x * 7.0 + which.y);
		vec3 color = stairs((which + 0.5 - vec2(0.5, 0.0) - off * 0.6) * size - ray.xy * (2.0 / ray.z)) * (0.86 + 0.28 * own);
		vec2 rim = (0.5 - abs(off)) * size;
		float edge = min(rim.x, rim.y);
		color *= mix(0.55, 1.0, smoothstep(0.05, 0.24, edge)) + 0.5 * exp(-pow2((edge - 0.17) * 16.0)) * step(0.0, off.y + off.x);
		return color * smoothstep(0.035 - 0.5 * pixel, 0.035 + 0.5 * pixel, edge);
	}

	/** Behind the one door: white walls, a lift, letter boxes, a stone floor that mirrors it all. */
	vec3 lobby(vec2 at, vec3 ray) {
		float t = min((ray.y > 0.0 ? 8.6 - at.y : -at.y) / ray.y, -9.0 / ray.z);
		vec3 hit = vec3(at, 0.0) + ray * t;
		bool wall = hit.z < -8.99;
		vec3 color = vec3(1.0, 0.95, 0.86);
		vec2 q = wall ? hit.xy : vec2(hit.x, 2.0);
		if (!wall && ray.y < 0.0) color = vec3(0.62, 0.52, 0.4);
		if (wall) {
			color *= 0.8 + 0.05 * q.y;
			color = mix(color, vec3(0.52, 0.5, 0.46) * (0.75 + 0.1 * q.y), slab(q, vec2(1.2, 3.1), vec2(1.35, 3.1)));
			color = mix(color, vec3(0.12), slab(q, vec2(1.2, 3.1), vec2(0.05, 3.1)));
			vec2 box = fract(vec2(q.x * 1.6, q.y * 2.2));
			color = mix(color, vec3(0.5, 0.34, 0.18) * (0.6 + 0.5 * step(0.14, box.x) * step(0.16, box.y)), slab(q, vec2(-2.6, 4.2), vec2(1.1, 1.2)));
		} else if (ray.y > 0.0) color = mix(color, vec3(3.2), slab(vec2(hit.x, hit.z), vec2(0.0, -4.0), vec2(2.2, 0.7)));
		return color * 1.25;
	}

	vec3 inside(vec2 at, vec3 ray, float wide, int kind, float seed) {
		if (kind == 1) return bricks(at, ray);
		if (kind == 2) return lobby(at, ray);
		if (kind == 3) return vec3(6.0);
		if (kind == 5) {
			// Nobody stands behind the house: there the frame is only drawn.
			vec3 behind = curtain(room(at, ray, wide, 8.5, seed), at, ray, wide, seed);
			return behind * smoothstep(0.1, 0.2, abs(at.x)) * (1.0 - smoothstep(wide - 0.45, wide - 0.35, abs(at.x)));
		}
		return curtain(room(at, ray, wide, kind == 4 ? 4.2 : 8.5, seed), at, ray, wide, seed);
	}
`;

/** Window panes with a room behind each of them. The rooms are only drawn, but they move behind the glass as real ones do. */
export function rooms(lamps: Vector3[], open: Texture): MeshPhysicalMaterial {
	const material = new MeshPhysicalMaterial({ color: 0x050505, roughness: 0.05, aoMap: open });
	material.defines = { ...material.defines, USE_UV1: '', LAMPS: lamps.length };
	material.onBeforeCompile = (shader) => {
		shader.uniforms['uLamps'] = { value: lamps };
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\nattribute vec4 color;\nvarying vec2 vSpot;\ncentroid varying vec4 vRoom;\ncentroid varying float vSeed;\nvarying vec3 vUpward;\n${lampPars}`)
			.replace('#include <begin_vertex>', `#include <begin_vertex>\nvSpot = uv1 / 64.0;\nvRoom = color;\nvSeed = _lamp;\nvUpward = normalMatrix * vec3(0.0, 1.0, 0.0);\n${lampHere}`);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${pars}`)
			.replace(
				'#include <normal_fragment_maps>',
				`vec3 upward = normalize(vUpward);
				// The lamps under the canopy look straight down.
				vec3 aside = normalize(cross(upward, normal) + vec3(1e-4, 0.0, 0.0));
				vec3 sight = -normalize(vViewPosition);
				vec3 ray = vec3(dot(sight, aside), dot(sight, upward), min(dot(sight, normal), -0.05));
				float pane = vSeed + step(0.0, vSpot.x) * 0.17;
				normal = normalize(normal + aside * (hash1(pane) - 0.5) * 0.05 + upward * (hash1(pane + 0.4) - 0.5) * 0.05);`
			)
			.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance = vLamp * inside(vSpot, ray, vRoom.r * 8.0, int(vRoom.b * 8.0 + 0.5), vSeed);`)
			.replace('#include <opaque_fragment>', calm);
	};
	return material;
}
