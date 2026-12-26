import { Color, MeshPhysicalMaterial, NoColorSpace, ShaderChunk, SRGBColorSpace, type ColorSpace, type MeshPhysicalMaterialParameters, type Texture, type Vector3 } from 'three';
import { texture as fetchTexture } from '../loaders.ts';

export interface Marks {
	/** How far the tool marks smear a reflection, sideways to their run. */
	smear: number;
	/** How deep the finest scratches are. */
	scratch: number;
	/** Slow unevenness of the surface, as if polished by hand. */
	wave: number;
	/** How far the brightest lamps are held back, as a photographer does with a cloth: broad flat metal would turn white in them. */
	dim?: number;
	/** How: at 1 all bright lamps end up nearly equal, at 0.5 a lamp that fades to its edge still does so in the metal. */
	hold?: number;
	/** Times per frame that a pixel looks around. */
	taps?: number;
	/** Polished, milled and cast places in one material: the corners' own roughness says which. */
	mixed?: boolean;
	/** One lamp in the model: `value` is its light now, `glow` the baked picture of what it reaches. */
	lamp?: { glow: Texture; value: Color };
	/** Lamps in the model, and tool marks that follow its walls. Every corner knows its lamp; `value` is the light of each one now, `glow` the baked picture of what they reach. */
	lamps?: { glow: Texture; value: Vector3[] };
	/** Woven, not cut: threads along the ribbon and a hem at 5 units to both sides of its middle. */
	satin?: boolean;
}

const pars = /* glsl */ `
	#ifdef LAMPS
		varying vec3 vSpot;
		varying vec3 vSide;
		centroid varying float vStand;
		centroid varying float vJoint;
		varying mat3 vFrame;
	#else
		varying vec2 vMarks;
	#endif
	uniform vec4 uMarks;
	vec3 acrossMarks;
	#ifdef LAMPS
		centroid varying vec3 vLamp;
	#endif
	#ifdef LAMP
		uniform vec3 uLamp;
	#endif
	#if defined(LAMPS) || defined(LAMP)
		uniform sampler2D uGlow;
	#endif
	float milled = 1.0;

	float hash21(vec2 p) {
		vec3 q = fract(vec3(p.xyx) * 0.1031);
		q += dot(q, q.yzx + 33.33);
		return fract((q.x + q.y) * q.z);
	}

	float noise2(vec2 p) {
		vec2 i = floor(p);
		vec2 f = p - i;
		f = f * f * (3.0 - 2.0 * f);
		return mix(mix(hash21(i), hash21(i + vec2(1, 0)), f.x), mix(hash21(i + vec2(0, 1)), hash21(i + vec2(1, 1)), f.x), f.y);
	}

	/** How much of a pixel a line covers that runs \`off\` its middle. \`reach\` is half a pixel in the same measure: fine lines grow faint, they never break up. */
	float covers(float off, float half_, float reach) {
		return (clamp(off + reach, -half_, half_) - clamp(off - reach, -half_, half_)) / (2.0 * reach);
	}

	/** Lines along the marks. What is finer than a pixel is left to the smear. */
	float lines(vec2 at, float perMm, float gap) {
		return (noise2(vec2(at.x * perMm * 0.035, at.y * perMm)) - 0.5) * (1.0 - smoothstep(0.25, 0.7, gap * perMm));
	}
`;

/** Corners bring their own roughness. Joints between plates are dark and dull. */
const rough = /* glsl */ `
	roughnessFactor *= vColor.a;
	#ifdef LAMPS
		diffuseColor.rgb *= mix(1.0, 0.3, vJoint);
		roughnessFactor *= mix(1.0, 1.7, vJoint);
	#endif
`;

/** The way across the marks, and the small tilts they give the surface. */
const surface = /* glsl */ `
	#include <normal_fragment_maps>
	{
		vec3 px = dFdx(vViewPosition);
		vec3 py = dFdy(vViewPosition);
		float pixel = max(length(px), length(py));
		#ifdef LAMPS
			// The cutter went level along walls, or up and down where the corners say so, and along the house on flat ground.
			bool lying = abs(vSide.y) > 0.72;
			vec2 vMarks = lying ? vSpot.xz : vStand > 0.5 ? vec2(vSpot.y, vSpot.x + vSpot.z) : vec2(vSpot.x + vSpot.z, vSpot.y);
			vec3 upward = normalize(vFrame[1]);
			acrossMarks = lying ? normalize(vFrame[2]) : vStand > 0.5 ? normalize(cross(upward, normal)) : upward;
			acrossMarks = normalize(acrossMarks - normal * dot(acrossMarks, normal));
		#else
			vec3 r1 = cross(py, normal);
			vec3 r2 = cross(normal, px);
			acrossMarks = normalize(sign(dot(px, r1)) * (dFdx(vMarks.y) * r1 + dFdy(vMarks.y) * r2) + 1e-9);
		#endif
		vec3 alongMarks = cross(normal, acrossMarks);
		#ifdef MIXED
			float casting = smoothstep(0.48, 0.6, vColor.a);
			milled = mix(0.1, 1.0, smoothstep(0.13, 0.3, vColor.a)) * (1.0 - casting);
			float rough = casting * (1.0 - smoothstep(0.12, 0.4, pixel));
			vec2 skin = vec2(noise2(vMarks * 4.1), noise2(vMarks * 4.3 + 17.0)) + 0.7 * vec2(noise2(vMarks * 9.1 + 3.0), noise2(vMarks * 8.7 + 29.0)) - 0.85;
			normal = normalize(normal + (acrossMarks * skin.x + alongMarks * skin.y) * 0.32 * rough);
		#endif
		// Millimetres across the marks from one pixel to the next.
		float gap = length(vec2(dFdx(vMarks.y), dFdy(vMarks.y)));
		float line = lines(vMarks, 2.2, gap) + 0.8 * lines(vMarks + 31.7, 5.5, gap) + 0.6 * lines(vMarks + 77.1, 13.0, gap);
		#ifdef SATIN
			float hem = covers(abs(vMarks.y) - 4.35, 0.12, 0.7 * gap + 1e-4);
			float twill = dot(vMarks, vec2(19.2, 13.2));
			line += 0.5 * sin(twill) * (1.0 - smoothstep(0.8, 2.0, fwidth(twill))) + 2.4 * hem * sign(vMarks.y);
			diffuseColor.rgb *= 1.0 - 0.45 * hem;
		#endif
		vec2 slow = vec2(noise2(vMarks * 0.11 + 5.0), noise2(vMarks * 0.13 + 41.0)) + 0.5 * vec2(noise2(vMarks * 0.31 + 15.0), noise2(vMarks * 0.29 + 61.0)) - 0.75;
		normal = normalize(normal + milled * (acrossMarks * (line * uMarks.y + slow.x * uMarks.z) + alongMarks * slow.y * uMarks.z));
		roughnessFactor = clamp(roughnessFactor * (1.0 + 0.3 * slow.x + 9.0 * milled * uMarks.y * line), 0.045, 1.0);
	}
`;

const gather = /* glsl */ `
	vec3 iblRadiance = vec3(0.0);
	{
		float shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
		vec3 lamp = vec3(0.0);
		float weight = 0.0;
		for (int i = 0; i < TAPS; i++) {
			float t = (float(i) + 0.5 + shift * 0.9) / float(TAPS) * 2.0 - 1.0;
			float w = exp(-2.6 * t * t);
			vec3 facing = normalize(geometryNormal + acrossMarks * t * uMarks.x * milled);
			iblRadiance += getIBLRadiance(geometryViewDir, facing, material.roughness) * w;
			lamp += BRDF_GGX(directLight.direction, geometryViewDir, facing, material) * saturate(dot(facing, directLight.direction)) * w;
			weight += w;
		}
		iblRadiance /= weight;
		iblRadiance *= pow(1.0 + uMarks.w * max(iblRadiance.r, max(iblRadiance.g, iblRadiance.b)), -HOLD);
		reflectedLight.directSpecular = lamp / weight * directLight.color;
	}
`;

/** What the baked picture says about how much of the room each place can see. */
const shade = /* glsl */ `
	#ifdef USE_AOMAP
		float seen = texture2D(aoMap, vAoMapUv).r;
		reflectedLight.indirectDiffuse *= seen;
		reflectedLight.indirectSpecular *= seen;
	#endif
	#if defined(LAMPS) || defined(LAMP)
		float reached = texture2D(uGlow, vAoMapUv).r;
		#ifdef LAMP
			vec3 vLamp = uLamp;
		#endif
		totalEmissiveRadiance += vLamp * diffuseColor.rgb * reached * reached;
	#endif
`;

/** Which lamp a corner belongs to, and how that lamp burns now. 128 more says that the tool marks there run up and down, 256 more that it lies in a joint between plates. */
export const lampPars = 'attribute float _lamp;\nuniform vec3 uLamps[LAMPS];\ncentroid varying vec3 vLamp;';
export const lampHere = 'float own = mod(_lamp, 128.0);\nvLamp = own < float(LAMPS) ? uLamps[int(own + 0.5)] : vec3(0.0);';

/** Places in millimetres and the model's own directions, for metal that finds the run of its marks by itself. */
const framePars = 'varying vec3 vSpot;\nvarying vec3 vSide;\ncentroid varying float vStand;\ncentroid varying float vJoint;\nvarying mat3 vFrame;';
const frameHere = 'vSpot = position * length(modelMatrix[0].xyz);\nvSide = normal;\nvStand = step(127.5, mod(_lamp, 256.0));\nvJoint = step(255.5, _lamp);\nvFrame = normalMatrix;';

/** Edges a pixel wide can catch the lamp hundreds of times too bright: the lens would turn each into coloured specks, and outlines into rows of dots. */
export const calm = 'outgoingLight = clamp(outgoingLight, 0.0, mix(0.12, 12.0, smoothstep(0.12, 0.4, dot(normal, normalize(vViewPosition)))));\n#include <opaque_fragment>';

/** Pixels at the rim of a thin bevel have their middle outside it. Without this they would guess beyond its corners, and turn green. */
const inside = (chunk: string) => chunk.replace(/varying (vec3 vNormal|vec4 vColor);/, 'centroid varying $1;');

/** Baked in Blender: how much of the room each place sees, and the light that its neighbours throw at it, at half strength. */
export interface Baked {
	open?: Texture;
	near?: Texture;
}

export async function baked(id: string): Promise<Required<Baked>> {
	const [open, near] = await Promise.all([picture(`${id}-open`, NoColorSpace), picture(`${id}-near`, SRGBColorSpace)]);
	return { open, near };
}

export async function picture(name: string, colorSpace: ColorSpace): Promise<Texture> {
	const texture = await fetchTexture(name);
	// The models count in whole steps across the picture.
	texture.repeat.setScalar(1 / 2048);
	return Object.assign(texture, { anisotropy: 4, colorSpace });
}

/** Metal (or satin) with tool marks. The model brings its colour and roughness at the corners and the run of the marks as a second set of coordinates. */
export function worked({ open, near }: Baked, { smear, scratch, wave, dim = 0, hold = 1, taps = 9, satin = false, mixed = false, lamp, lamps }: Marks, own: MeshPhysicalMaterialParameters = {}): MeshPhysicalMaterial {
	const material = new MeshPhysicalMaterial({
		vertexColors: true,
		metalness: 1,
		roughness: 1,
		...(open && { aoMap: open }),
		// Twice would be right on paper, but the pictures are small, and strong reflections in them look like stains.
		...(near && { emissiveMap: near, emissive: new Color(1.5, 1.5, 1.5) }),
		...own
	});
	material.defines = { ...material.defines, TAPS: taps, HOLD: hold.toFixed(2), USE_UV1: '', ...(satin && { SATIN: '' }), ...(mixed && { MIXED: '' }), ...(lamps && { LAMPS: lamps.value.length }), ...(lamp && { LAMP: '' }) };
	const marks = (material.userData['marks'] = { value: [smear, scratch, wave, dim] });
	material.onBeforeCompile = (shader) => {
		shader.uniforms['uMarks'] = marks;
		if (lamp) Object.assign(shader.uniforms, { uGlow: { value: lamp.glow }, uLamp: lamp });
		if (lamps) Object.assign(shader.uniforms, { uGlow: { value: lamps.glow }, uLamps: { value: lamps.value } });
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${lamps ? framePars : 'varying vec2 vMarks;'}\n${lamps ? lampPars : ''}`)
			.replace('#include <color_pars_vertex>', inside(ShaderChunk.color_pars_vertex))
			.replace('#include <normal_pars_vertex>', inside(ShaderChunk.normal_pars_vertex))
			.replace('#include <begin_vertex>', `#include <begin_vertex>\n${lamps ? frameHere : 'vMarks = uv1 / 128.0;'}\n${lamps ? lampHere : ''}`);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${pars}`)
			.replace('#include <color_pars_fragment>', inside(ShaderChunk.color_pars_fragment))
			.replace('#include <normal_pars_fragment>', inside(ShaderChunk.normal_pars_fragment))
			.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
			.replace('#include <normal_fragment_maps>', surface)
			.replace(
				'#include <lights_fragment_maps>',
				ShaderChunk.lights_fragment_maps.replace('vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', gather)
			)
			.replace('#include <aomap_fragment>', shade)
			.replace('#include <opaque_fragment>', calm);
	};
	return material;
}
