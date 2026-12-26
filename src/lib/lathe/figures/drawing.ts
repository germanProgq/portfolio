import type { MeshPhysicalMaterial } from 'three';

/** The compass in its own place, lead towards +x, as the plate mirrors it: rods from one point to another, with their radius. */
const rods = [
	'vec3(0.6, 1.0, 0.0), vec3(11.5, 55.0, 0.0), 1.7',
	'vec3(22.4, 1.0, 0.0), vec3(11.5, 55.0, 0.0), 1.9',
	'vec3(11.5, 53.0, 0.0), vec3(11.5, 78.0, 0.0), 3.4',
	'vec3(11.5, 19.0, 0.0), vec3(11.5, 28.0, 0.0), 4.4'
];

const pars = /* glsl */ `
	varying vec3 vPlace;
	varying mat3 vAxes;
	uniform vec2 uDrawn;

	/** A cut line: how much of the pixel it covers, and how its sides lean. A pixel reaches further where the plate runs away from the eye. */
	vec2 groove(float off, float half_, vec2 across) {
		float reach = 0.75 * length(vec2(dot(dFdx(vPlace.xz), across), dot(dFdy(vPlace.xz), across))) + 1e-4;
		return vec2(covers(off, half_, reach), clamp(off / half_, -1.0, 1.0));
	}

	/** How much of a rod a mirrored ray meets. The further away it is, the softer. */
	float rod(vec3 from, vec3 ray, vec3 a, vec3 b, float thick) {
		vec3 u = b - a;
		vec3 w = from - a;
		float uu = dot(u, u);
		float ur = dot(u, ray);
		float t = clamp((dot(u, w) - ur * dot(ray, w)) / max(uu - ur * ur, 1e-3), 0.0, 1.0);
		float s = max(dot(a + u * t - from, ray), 0.0);
		return 1.0 - smoothstep(thick - 0.4 - 0.06 * s, thick + 0.4 + 0.12 * s, length(from + ray * s - a - u * t));
	}
`;

const lines = /* glsl */ `
	float shade = 1.0;
	float cutIn = 0.0;
	{
		vec2 p = vPlace.xz;
		float far = length(p);
		vec2 out2 = p / max(far, 1e-3);
		float angle = atan(p.y, p.x);
		vec2 circle = groove(far - 22.0, 0.15, out2);
		float behind = mod(uDrawn.x - angle, 6.2831853);
		circle.x *= max(step(6.2831, uDrawn.y), step(behind, uDrawn.y));
		// The plate is divided at its rim like a rotary table: a line every five degrees, a longer one every thirty.
		float step5 = angle * 11.4591559;
		float big = step(abs(angle * 1.9098593 - floor(angle * 1.9098593 + 0.5)), 0.08);
		vec2 mark = groove((step5 - floor(step5 + 0.5)) * far / 11.4591559, 0.07, vec2(-out2.y, out2.x));
		mark.x *= smoothstep(25.0 - 0.9 * big, 25.05 - 0.9 * big, far) * (1.0 - smoothstep(26.3, 26.35, far));
		vec2 axis = abs(p.x) < abs(p.y) ? vec2(p.x, p.y) : vec2(p.y, p.x);
		vec2 centre = groove(axis.x, 0.05, abs(p.x) < abs(p.y) ? vec2(1, 0) : vec2(0, 1));
		float dash = fract(abs(axis.y) / 5.0);
		centre.x *= (step(dash, 0.62) + step(0.76, dash) * step(dash, 0.86)) * step(abs(axis.y), 23.6) * step(0.9, abs(axis.y));
		vec3 radial = normalize(vAxes * vec3(out2.x, 0.0, out2.y));
		vec3 around = normalize(vAxes * vec3(-out2.y, 0.0, out2.x));
		normal = normalize(normal + radial * circle.y * circle.x * 0.8 + around * mark.y * mark.x * 0.6);
		cutIn = max(circle.x, max(mark.x, centre.x * 0.7));
		diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.85, 0.82), cutIn);
		roughnessFactor = mix(roughnessFactor, 0.42, cutIn);
		// The needle and the lead stand in their own small shadows.
		vec2 tip = 22.4 * vec2(cos(uDrawn.x), sin(uDrawn.x));
		shade = (1.0 - 0.75 * exp(-far * far / 0.9)) * (1.0 - 0.75 * exp(-dot(p - tip, p - tip) / 1.6));
	}
	#include <lights_physical_fragment>
`;

const mirror = /* glsl */ `
	{
		vec3 gone = reflect(-normalize(vViewPosition), normalize(vNormal)) * vAxes;
		vec2 turn = vec2(cos(uDrawn.x), sin(uDrawn.x));
		mat3 home = mat3(turn.x, 0.0, -turn.y, 0.0, 1.0, 0.0, turn.y, 0.0, turn.x);
		vec3 ray = normalize(home * gone);
		vec3 from = home * vec3(vPlace.x, 0.0, vPlace.z);
		float hidden = 0.0;
		${rods.map((rod) => `hidden = max(hidden, rod(from, ray, ${rod}));`).join('\n		')}
		shade *= 1.0 - 0.72 * hidden * (1.0 - cutIn);
		reflectedLight.indirectSpecular *= shade;
		reflectedLight.directSpecular *= shade;
	}
	vec3 totalDiffuse =`;

/** Puts a drawing on a turned plate: engraved lines, the circle as far as it is drawn, and the mirror image of the compass that stands on it.
 * Gives back where the lead stands, in radians from +x towards the viewer, and how much of the circle lies behind it. */
export function drawing(plate: MeshPhysicalMaterial): { value: [lead: number, length: number] } {
	const drawn: { value: [number, number] } = { value: [0, 0] };
	const worked = plate.onBeforeCompile;
	plate.onBeforeCompile = (shader, renderer) => {
		worked.call(plate, shader, renderer);
		shader.uniforms['uDrawn'] = drawn;
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;\nvarying mat3 vAxes;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position / 128.0;\nvAxes = normalMatrix;');
		shader.fragmentShader = shader.fragmentShader
			.replace('void main() {', `${pars}\nvoid main() {`)
			.replace('#include <lights_physical_fragment>', lines)
			.replace('vec3 totalDiffuse =', mirror);
	};
	return drawn;
}
