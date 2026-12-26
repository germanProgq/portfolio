import { Color, MathUtils, MeshPhysicalMaterial, ShaderChunk, Vector2, Vector3, type IUniform, type Object3D } from 'three';

/** Millimetres in one unit of the texture coordinates, which hold the place across and along the tool marks. */
const SPAN = 400;
/** Reflections looked at for every pixel, side by side across the tool marks. */
const TAPS = 8;
/** How far away the softboxes of the studio are, in millimetres. */
const LAMPS = 450;

export interface Metal {
	color: readonly [number, number, number];
	/** Roughness of the polished and of the satin places. */
	rough: readonly [polished: number, satin: number];
	/** How far tool marks smear a reflection across themselves, as a slope. */
	smear: readonly [polished: number, satin: number];
	/** Depth of the marks the eye can tell apart. */
	marks: readonly [polished: number, satin: number];
	/** What the metal reflects where its own walls hide the room. */
	inside: readonly [number, number, number];
	metalness?: number;
	/** How much of the lamps' own colour the polished and the satin places give back: 1 is all of it. */
	tint?: readonly [polished: number, satin: number];
	/** One pass of a fly cutter over the whole face. Its path runs through `at`, `way` degrees up from the horizontal. */
	fly?: { radius: number; at: readonly [x: number, y: number]; way: number };
	/** On satin places the cutter comes round every so many millimetres and leaves a shallow trough each time. */
	step?: readonly [every: number, depth: number];
	/** The brightest reflection of the polished and of the satin places. Satin spreads a lamp, so bright metal stays short of white there. */
	most?: readonly [polished: number, satin: number];
	/** How uneven the polished places are, as a slope. */
	wave?: number;
	/** The colour a coat of oxide takes on where one looks along it. */
	film?: readonly [number, number, number];
	/** How bright the pale cards are that stand on the right and beside the camera, for sides that would see nothing but the dark workshop. */
	card?: number;
}

const vertexPars = /* glsl */ `
	attribute vec4 _grain;
	attribute vec4 _sees;
	centroid varying vec3 vFace;
	centroid varying vec3 vAcross;
	centroid varying float vFinish;
	centroid varying vec3 vMiddle;
	centroid varying float vOpen;
	varying vec2 vLine;
	varying vec3 vRound;
`;

const vertexMain = /* glsl */ `
	#include <begin_vertex>
	vRound = vFace = normalMatrix * normal;
	vAcross = normalMatrix * _grain.xyz;
	vFinish = _grain.w;
	vMiddle = normalMatrix * _sees.xyz;
	vOpen = _sees.w;
	vLine = (uv - 0.5) * ${SPAN.toFixed(1)};
`;

const fragmentPars = /* glsl */ `
	centroid varying vec3 vFace;
	centroid varying vec3 vAcross;
	centroid varying float vFinish;
	centroid varying vec3 vMiddle;
	centroid varying float vOpen;
	varying vec2 vLine;
	varying vec3 vRound;
	uniform vec2 uRough;
	uniform vec2 uSmear;
	uniform vec2 uMarks;
	uniform vec3 uInside;
	uniform vec3 uFly;
	uniform vec2 uWay;
	uniform vec2 uStep;
	uniform vec2 uTint;
	uniform vec2 uMost;
	uniform float uWave;
	uniform vec3 uFilm;
	uniform float uCard;
	/** Where in the world the foot of the piece ends. */
	uniform float uFoot;
	uniform mat3 normalMatrix;

	float scatter(vec2 p) {
		vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
		q += dot(q, q.yzx + 33.33);
		return fract((q.x + q.y) * q.z);
	}

	float cloud(vec2 p) {
		vec2 i = floor(p);
		vec2 f = p - i;
		f = f * f * (3.0 - 2.0 * f);
		return mix(mix(scatter(i), scatter(i + vec2(1, 0)), f.x), mix(scatter(i + vec2(0, 1)), scatter(i + vec2(1, 1)), f.x), f.y) * 2.0 - 1.0;
	}

	/**
	 * How shallow troughs, side by side, lean on average over a stretch \`wide\` troughs long. Each leans by x (0.35 + 0.65 x^2)
	 * from -1 to 1, no two are equally deep. Looking at one spot in every pixel instead would break the fine lines into dots.
	 */
	float troughs(float turns, float wide) {
		vec2 ends = turns + vec2(-0.5, 0.5) * wide;
		vec2 which = floor(ends);
		vec2 x = (ends - which) * 2.0 - 1.0;
		x *= x;
		vec2 sum = x * (0.0875 + 0.08125 * x) - 0.16875;
		vec2 deep = 0.6 + 0.8 * vec2(scatter(vec2(which.x, 3.0)), scatter(vec2(which.y, 3.0)));
		return (deep.y * sum.y - deep.x * sum.x) / wide;
	}

	/** Leaves the lower half alone and bends the rest over, towards \`most\`, the way film does. */
	float roll(float light, float most) {
		float knee = max(1e-3, 0.5 * most);
		return light < knee ? light : most - knee * exp(1.0 - light / knee);
	}

	/** The area under a smooth step, from 0 to x. */
	vec2 under(vec2 x) {
		return x * x * x * (1.0 - 0.5 * x);
	}

	/**
	 * Lines \`often\` per millimetre, each about \`far\` long, averaged over the width of the pixel. Finer than the pixels,
	 * they fade away. Looking at one spot in every pixel instead would let them flicker while the piece turns.
	 */
	float scratches(vec2 at, float often, float far, float pixel) {
		float wide = clamp(pixel * often, 1e-3, 1.0);
		vec2 p = vec2(at.x * often - 0.5 * wide, at.y / far);
		vec2 i = floor(p);
		float f = p.y - i.y;
		f = f * f * (3.0 - 2.0 * f);
		vec3 here = vec3(scatter(i), scatter(i + vec2(1, 0)), scatter(i + vec2(2, 0)));
		vec3 next = vec3(scatter(i + vec2(0, 1)), scatter(i + vec2(1, 1)), scatter(i + vec2(2, 1)));
		vec3 high = mix(here, next, f);
		vec2 ends = p.x - i.x + vec2(0.0, wide);
		vec2 a = min(ends, 1.0);
		vec2 b = max(ends - 1.0, 0.0);
		vec2 area = high.x * a + (high.y - high.x) * under(a) + high.y * b + (high.z - high.y) * under(b);
		return ((area.y - area.x) / wide * 2.0 - 1.0) * (1.0 - smoothstep(0.8, 1.6, pixel * often));
	}
`;

/** Where the pixel lies among the tool marks, and which way they lean there. */
const surface = /* glsl */ `
	vec3 eye = normalize(vViewPosition);
	normal = normalize(vFace);
	// Just past the edge of the block the surface may seem to look away. It never does.
	normal = normalize(normal + eye * max(0.0, 0.04 - dot(normal, eye)));
	vec2 line = vLine;
	#ifdef FLY
		// One pass of a single-point cutter over the whole block: arcs of one radius, one turn of the spindle apart.
		vec2 path = line - uFly.xy;
		path = vec2(dot(path, uWay), uWay.x * path.y - uWay.y * path.x);
		float reach = sqrt(max(1.0, uFly.z * uFly.z - path.y * path.y));
		vec3 acrossMarks = normalMatrix * vec3(uWay * reach + vec2(-uWay.y, uWay.x) * path.y, 0.0);
		line = vec2(path.x - reach, atan(path.y, reach) * uFly.z);
	#else
		vec3 acrossMarks = vAcross;
	#endif
	acrossMarks = normalize(acrossMarks - normal * dot(acrossMarks, normal));
	float pixel = length(vec2(dFdx(line.x), dFdy(line.x)));
	float depth = mix(uMarks.x, uMarks.y, vFinish);
	#ifdef FLY
		// Belts, bearings and the feed leave slow swells between the turns.
		float slope = depth * (0.6 * cloud(vec2(line.x * 0.05, line.y * 0.012)) + 0.2 * scratches(line + 17.0, 0.55, 300.0, pixel) + 0.35 * scratches(line + 41.0, 1.4, 160.0, pixel));
	#else
		float slope = depth * (0.05 * scratches(line + 17.0, 2.6, 24.0, pixel) + 0.3 * scratches(line + 41.0, 5.0, 30.0, pixel) + 0.8 * scratches(line + 71.0, 9.0, 20.0, pixel) + scratches(line + 113.0, 15.0, 12.0, pixel));
		// Polished by hand: no lamp's edge runs quite straight in it.
		slope += uWave * (1.0 - vFinish) * cloud(line * vec2(0.45, 0.16));
	#endif
	// An oxide film turns its colour where one looks along it, and where the heat did not reach quite evenly.
	float turned = pow(1.0 - saturate(dot(normal, eye)), 1.6) + 0.2 * cloud(vLine * 0.05) + 0.08 * cloud(vLine * 0.16);
	diffuseColor.rgb = mix(diffuseColor.rgb, uFilm, saturate(turned));
	// How far the surface turns within this pixel. A thin round edge shows its whole sweep in one or two of them, so the reflection has to widen.
	float turn = length(fwidth(normalize(vFace)));
	roughnessFactor = mix(uRough.x, uRough.y, vFinish) + min(0.4, 0.45 * turn);
	float smear = mix(uSmear.x, uSmear.y, vFinish);
	vec3 middle = normalize(vMiddle);
`;

const helpers = /* glsl */ `
	#include <lights_physical_pars_fragment>

	/**
	 * How much of the room comes back from what lies below: the turned foot, the end of the bar, the chuck, the machine.
	 * The metal among it mirrors the room once more, so \`to\` turns to where that light comes from.
	 */
	float below(vec3 from, inout vec3 to, inout float rough) {
		vec2 aside = to.yz / -to.x;
		float high = from.x - uFoot;
		vec2 foot = from.yz + aside * (high - 6.0);
		vec2 bar = from.yz + aside * high;
		vec3 off = vec3(length(foot) / 20.0, length(bar) / 30.0, length(from.yz + aside * (high + 54.0)) / 100.0);
		vec3 hits = 1.0 - smoothstep(0.88, 1.12, off);
		if (hits.x + hits.y < 0.5) return mix(mix(1.0, 0.15, smoothstep(0.15, 0.65, -to.x)), 0.06, hits.z);
		// The foot sweeps up into its neck: upright there, flat at its rim. The grooves in the end of the bar lean a little as well.
		bool stands = hits.x > 0.5;
		float steep = stands ? 1.0 - clamp(1.4 * off.x - 0.4, 0.0, 1.0) : 0.35;
		to = reflect(to, vec3(sqrt(1.0 - steep * steep), normalize(stands ? foot : bar) * steep));
		rough = max(rough, stands ? 0.12 : 0.35);
		// Straight up hangs the piece itself. The rim of the bar is broken: it fades into the dark around it.
		return 0.6 * (1.0 - 0.8 * smoothstep(0.5, 0.95, to.x)) * (stands ? 1.0 : 1.0 - 0.8 * smoothstep(0.7, 1.0, off.y));
	}

	/**
	 * The room in one direction. Its lamps hang ${LAMPS} mm from the bar, so a flat face does not mirror the same spot all over.
	 * A pale sheet stands behind the piece on the left. Faces that look up mirror nothing else, and would be an even grey without it.
	 */
	vec3 room(vec3 way, float rough) {
		vec3 from = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz + cameraPosition;
		vec3 to = normalize(transformDirectionByInverseViewMatrix(way, viewMatrix) + vec3(0.0, from.yz / ${LAMPS.toFixed(1)}));
		float sheet = smoothstep(0.0, 0.15, to.x) * smoothstep(0.1, 0.5, -to.z) * smoothstep(-0.2, 0.4, to.y);
		float share = to.x < 0.0 ? below(from, to, rough) : 1.0 + 2.0 * sheet;
		float card = uCard * max(smoothstep(0.4, 0.95, -to.y), smoothstep(0.2, 0.9, to.z)) * smoothstep(-1.0, 0.2, to.x);
		return textureLod(envMap, envMapRotation * to, roughnessToMip(rough)).rgb * envMapIntensity * share + card;
	}

	/** Share of the room, not of the metal's own walls, that lies in this direction. */
	float roomAt(vec3 way, vec3 middle, float blunt) {
		float free = acos(sqrt(saturate(1.0 - vOpen))) + 0.5 * smoothstep(0.8, 1.0, vOpen);
		return 1.0 - smoothstep(free - blunt, free + blunt, acos(clamp(dot(way, middle), -1.0, 1.0)));
	}
`;

const gather = /* glsl */ `
	vec3 iblRadiance = vec3(0.0);
	{
		float turns = line.x / uStep.x;
		float each = clamp(1.8 * pixel / uStep.x, 1e-3, 1.0);
		// No crest between two troughs is quite sharp. The narrower the troughs, the wider each glance at them, until it takes in a whole
		// one: then they melt into even satin, which spreads the light as far as they did. A slow machine draws coarsely and scales up,
		// and would show them as scales.
		float glance = max(0.25, smoothstep(0.2, 0.55, each));
		float deep = uStep.y * vFinish;
		smear = sqrt(smear * smear + smoothstep(0.0, 1.0, glance) * pow2(1.1 * deep));
		float tint = mix(uTint.x, uTint.y, vFinish);
		float shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
		float blunt = 0.12 + 0.5 * material.roughness;
		// The metal opposite is lit by the same room, only without any sharp picture in it.
		vec3 walls = uInside * (0.5 + getIBLRadiance(eye, normal, 0.9));
		float total = 0.0;
		for (int i = 0; i < TAPS; i++) {
			float t = (float(i) + 0.5 + shift * 0.3) / float(TAPS) * 2.0 - 1.0;
			float w = exp(-2.6 * t * t);
			// Every look falls on another part of the pixel. Their order is mixed, so that no part always gets the same tilt.
			float at = turns + each * ((float((i * 5) % TAPS) + 0.5) / float(TAPS) - 0.5);
			// The cutter has two teeth, and one always stands a little lower: every other trough is the deeper one.
			float lean = slope + deep * (troughs(at, glance) + 0.55 * troughs(2.0 * at, 2.0 * glance));
			vec3 face = normalize(normal + acrossMarks * (lean + t * smear));
			vec3 way = reflect(-eye, face);
			vec3 c = mix(walls, room(way, material.roughness), roomAt(way, middle, blunt));
			c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, tint);
			// Added up the way the film will show it: otherwise one look at a lamp drowns out all the others.
			iblRadiance += c / (1.0 + max(c.r, max(c.g, c.b))) * w;
			total += w;
		}
		iblRadiance /= total;
		iblRadiance /= 1.0 - max(iblRadiance.r, max(iblRadiance.g, iblRadiance.b));
		// An edge thinner than a pixel is hit by one sample here and none there: at full strength it breaks up into dots.
		// Seen from the side it would also mirror lamps that stand behind it.
		float facing = dot(normalize(vFace), eye);
		float thin = max(smoothstep(0.3, 0.9, turn), 1.0 - smoothstep(0.02, 0.08, facing));
		float limit = mix(mix(uMost.x, uMost.y, vFinish), mix(0.2, 0.7, smoothstep(0.0, 0.5, facing)), thin);
		// The last pixels before a round edge turns away stay dark, or a lamp in them would crawl along the outline while the piece sways.
		float round = dot(normalize(vRound), eye);
		limit = mix(min(limit, 0.15), limit, pow2(smoothstep(1.5, 7.0, round / max(1e-4, fwidth(round)))));
		float peak = max(1e-4, max(iblRadiance.r, max(iblRadiance.g, iblRadiance.b)));
		iblRadiance *= roll(peak, limit) / peak;
		// Under an even sky the lean of the marks shows nothing, their torn edges still swallow some light.
		iblRadiance *= 1.0 + 1.6 * clamp(slope, -0.2, 0.2);

		// The one lamp that throws shadows: a glint drawn out across the marks.
		// The room already holds this lamp as a softbox, so only a share of it is added on top.
		vec3 face = normalize(normal + acrossMarks * slope);
		vec3 between = normalize(directLight.direction + eye);
		float along = max(0.02, pow2(material.roughness));
		float wide = sqrt(along * along + pow2(smear * 0.5));
		vec3 side = normalize(acrossMarks - face * dot(acrossMarks, face));
		float off = pow2(dot(between, side) / wide) + pow2(dot(between, cross(face, side)) / along) + pow2(dot(between, face));
		float lit = saturate(dot(face, directLight.direction));
		vec3 glint = directLight.color * lit * RECIPROCAL_PI / (along * wide * off * off)
			* V_GGX_SmithCorrelated(along, lit, max(0.1, dot(face, eye)))
			* F_Schlick(material.specularColorBlended, material.specularF90, saturate(dot(eye, between)));
		reflectedLight.directSpecular = min(vec3(0.3 * limit), 0.1 * glint) * roomAt(directLight.direction, middle, 0.2);
	}
`;

/** Milled metal for a model that stands at the origin of `group`: reflections follow the tool marks, and hollows reflect their own walls instead of the lamps. */
export function milled(group: Object3D, metal: Metal): MeshPhysicalMaterial {
	const material = new MeshPhysicalMaterial({ color: new Color(...metal.color), metalness: metal.metalness ?? 1 });
	material.defines = { ...material.defines, TAPS, ...(metal.fly && { FLY: '' }) };
	const foot = { value: 0 };
	const uniforms: Record<string, IUniform> = {
		uFoot: foot,
		uRough: { value: metal.rough },
		uSmear: { value: metal.smear },
		uMarks: { value: metal.marks },
		uInside: { value: metal.inside },
		uTint: { value: metal.tint ?? [1, 1] },
		uStep: { value: metal.step ?? [1, 0] },
		uMost: { value: metal.most ?? [5, 1.9] },
		uWave: { value: metal.wave ?? 0 },
		uFilm: { value: metal.film ?? metal.color },
		uCard: { value: metal.card ?? 0 }
	};
	if (metal.fly) {
		const { radius, at, way } = metal.fly;
		const turn = MathUtils.degToRad(way);
		Object.assign(uniforms, { uFly: { value: new Vector3(...at, radius) }, uWay: { value: new Vector2(Math.cos(turn), Math.sin(turn)) } });
	}
	material.onBeforeRender = () => {
		foot.value = group.matrixWorld.elements[12]!;
	};
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniforms);
		shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${vertexPars}`).replace('#include <begin_vertex>', vertexMain);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${fragmentPars}`)
			.replace('#include <normal_fragment_maps>', surface)
			.replace('#include <lights_physical_pars_fragment>', helpers)
			.replace(
				'#include <lights_fragment_maps>',
				ShaderChunk.lights_fragment_maps.replace('vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', gather)
			)
			.replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vOpen;');
	};
	return material;
}
