import {
	BufferAttribute,
	BufferGeometry,
	Color,
	DataTexture,
	FloatType,
	Mesh,
	MeshDepthMaterial,
	MeshPhysicalMaterial,
	NearestFilter,
	RedFormat,
	RGBADepthPacking,
	RGBAFormat,
	ShaderChunk,
	Sphere,
	Vector2,
	Vector3,
	Vector4
} from 'three';
import { DONE } from './finish.ts';
import { LENGTH, RAW, SAMPLES } from './profile.ts';
import type { Raw } from './raw.ts';
import { rings } from './rings.ts';
import { FREE, fragmentPars, gather, place, shared, surface, vertexPars } from './skin.ts';

/** Millimetres to a piece that is not there. */
export const FAR = 1e4;

/** Turning leaves rings, so reflections smear across the rings and stay crisp along them. */
const radiance = /* glsl */ `
	vec3 smearedRadiance(vec3 viewDir, vec3 facing, float rough) {
		float shift = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
		vec3 total = vec3(0.0);
		float weight = 0.0;
		for (int i = 0; i < TAPS; i++) {
			float t = (float(i) + 0.5 + shift * 0.9) / float(TAPS) * 2.0 - 1.0;
			float w = exp(-2.6 * t * t);
			total += getIBLRadiance(viewDir, normalize(facing + metalAxis * t * metalSpread), rough) * w;
			weight += w;
		}
		return total / weight;
	}
`;

/** Puts `helpers` where three.js keeps its own lighting code, and `sum` where it looks up what the metal reflects. */
const relit = (fragment: string, helpers: string, sum: string) =>
	fragment
		.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${helpers}`)
		.replace(
			'#include <lights_fragment_maps>',
			ShaderChunk.lights_fragment_maps.replace(
				'vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
				sum
			)
		);

/** Gives an ordinary mesh the same machined sheen. `axis` is the line it was turned around, in its own space. */
export function machined(material: MeshPhysicalMaterial, axis: Vector3, spread: number, taps: number): MeshPhysicalMaterial {
	material.defines = { ...material.defines, TAPS: taps };
	material.onBeforeCompile = (shader) => {
		shader.uniforms['uAxis'] = { value: axis };
		shader.uniforms['uSmear'] = { value: spread };
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nuniform vec3 uAxis; varying vec3 vFromAxis; varying vec3 vAxis;')
			.replace(
				'#include <begin_vertex>',
				`#include <begin_vertex>
				vAxis = (modelViewMatrix * vec4(uAxis, 0.0)).xyz;
				vFromAxis = (modelViewMatrix * vec4(position, 1.0)).xyz - (viewMatrix * vec4(TURNED_AT, 1.0)).xyz;`
			)
			.replace('TURNED_AT', 'vec3(modelMatrix[3].x, 0.0, 0.0)');
		shader.fragmentShader = relit(
			shader.fragmentShader.replace(
				'#include <common>',
				'#include <common>\nuniform float uSmear; varying vec3 vFromAxis; varying vec3 vAxis; float metalSpread; vec3 metalAxis;'
			),
			radiance,
			'vec3 iblRadiance = smearedRadiance(geometryViewDir, geometryNormal, material.roughness);'
		).replace(
			'#include <normal_fragment_maps>',
			`#include <normal_fragment_maps>
			vec3 ring = cross(normalize(vAxis), vFromAxis);
			metalAxis = normalize(cross(normal, ring) + 1e-5);
			metalSpread = uSmear;`
		);
	};
	return material;
}

export interface Turned {
	mesh: Mesh;
	material: MeshPhysicalMaterial;
	/** radius, slope, finish, openness: one group of four per sample. */
	data: Float32Array;
	uniforms: Record<string, { value: unknown }>;
	touch: () => void;
	/** Leaves everything off that lies further than `end` mm from the free end. */
	trim: (end: number) => void;
	dispose: () => void;
}

/** All rings that close the two ends. */
export const CAPS = FREE.length + 2;

/** The far end is closed by the first two strips, so that they can be left off. */
const FOOT = 2;

/** The corners of a bar: the number of their ring, how far around they are, and which ring of an end that is. */
export function grid(columns: number, rows: number): BufferGeometry {
	const spots: number[] = [];
	const add = (ring: number, cap: number) => {
		for (let j = 0; j <= rows; j++) spots.push(ring, j / rows, cap);
	};
	FREE.forEach((cap) => add(0, cap));
	for (let i = 0; i <= columns; i++) add(i, 0);
	add(columns, 1);
	add(columns, 2);
	const index: number[] = [];
	const strips = columns + CAPS;
	for (let k = 0; k < strips; k++) {
		const i = (k + strips - FOOT) % strips;
		for (let j = 0; j < rows; j++) {
			const a = i * (rows + 1) + j;
			const b = a + rows + 1;
			index.push(a, a + 1, b, b, a + 1, b + 1);
		}
	}
	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3));
	geometry.setIndex(index);
	geometry.boundingSphere = new Sphere(new Vector3(-LENGTH / 2, 0, 0), LENGTH);
	return geometry;
}

/** The same corners once more, for another bar. The card keeps them only once. */
function shareOf({ index, attributes, boundingSphere }: BufferGeometry): BufferGeometry {
	const geometry = new BufferGeometry().setIndex(index);
	geometry.setAttribute('position', attributes['position']!);
	geometry.boundingSphere = boundingSphere;
	return geometry;
}

/**
 * `pixel` is how much of the bar one pixel covers, for every millimetre between it and the eye. `paper` is how much of a
 * sheet of white paper lies under the bar. `lamps` is the light over every cut of the shaft.
 */
export function turned(columns: number, corners: BufferGeometry, taps: number, pixel: { value: number }, paper: { value: number }, lamps: { value: number[] }, raw: Raw): Turned {
	const data = new Float32Array(SAMPLES * 4);
	const texture = new DataTexture(data, SAMPLES, 1, RGBAFormat, FloatType);
	const spots = new Float32Array(columns + 1);
	const places = new DataTexture(spots, columns + 1, 1, RedFormat, FloatType);
	for (const table of [texture, places]) table.minFilter = table.magFilter = NearestFilter;
	/** Corners from one ring to the next. */
	const strip = (corners.index!.count / (columns + CAPS)) | 0;

	const uniforms = {
		uProfile: { value: texture },
		uRings: { value: places },
		uPixel: pixel,
		uTurn: { value: 0 },
		uEnd: { value: LENGTH + 1 },
		/** Where on the whole bar this piece begins, so that the raw skin runs on from one piece to the next. */
		uFrom: { value: 0 },
		/** The free end: 0 is sawn, as the bar was delivered, 1 is where the tool took the last piece off. */
		uFace: { value: 0 },
		/** What stands before the free end: the radius of its foot, how far away that is, and its colour. */
		uAhead: { value: new Vector2(0, FAR) },
		uFoot: { value: new Color() },
		/** How firmly the live centre sits in the hole at the free end, 0 to 1. */
		uCentre: { value: 0 },
		...Object.fromEntries(Object.entries(DONE).map(([name, value]) => [name, { value }])),
		uSkin: { value: raw.skin },
		uForm: { value: raw.form },
		uSawn: { value: raw.end },
		uPaper: paper,
		uLamps: lamps,
		uSpread: { value: 0.3 },
		uGrain: { value: 0.085 },
		uPaint: { value: [new Vector4(), new Vector4(), new Vector4()] }
	};

	/** Millimetres from one column of the mesh to the next. */
	const column = (LENGTH / columns).toFixed(2);
	const material = new MeshPhysicalMaterial({ color: new Color(0.63, 0.62, 0.595), metalness: 1, roughness: 0.17 });
	material.defines = { ...material.defines, TAPS: taps };
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniforms);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${vertexPars}`)
			.replace(
				'#include <beginnormal_vertex>',
				`${place}
				vec3 objectNormal = position.z > 0.5 ? vec3(s < LENGTH * 0.5 ? 1.0 : -1.0, 0.0, 0.0) : normalize(outward + vec3(here.y, 0.0, 0.0));
				vS = vMiddle = s;
				vPhi = phi;
				vReach = reach;
				vLamp = lampAt(uFrom + s, outward.y);
				// Steeper than 45 degrees, and raw skin close by where it is highest. All corners of such a triangle say so.
				float rise = radiusAt(s + ${column}) - here.x;
				float rose = here.x - radiusAt(s - ${column});
				if (max(rise, rose) > ${column}) vWall = step(profileAt(s + 1.2).z, 0.5);
				else if (min(rise, rose) < -${column}) vWall = -step(profileAt(s - 1.2).z, 0.5);
				else vWall = 0.0;
				vCap = step(0.5, position.z);
				vRadial = normalMatrix * outward * ringAt(position.z, here.x);
				vAcross = outward.zy * ringAt(position.z, here.x);
				// The tool in the bowl is seen down to its tip.
				vSunk = uBowl.x > 0.0 && position.z > ${(FREE.at(-2)! + 0.05).toFixed(2)} ? min(uBowl.x, sqrt(max(0.0, uBowl.y * uBowl.y - reach * reach))) : 0.0;
				vAxis = normalMatrix * vec3(1.0, 0.0, 0.0);
				// The profile takes a little way to rise to the raw skin. Where a mill has left nothing in front of it, that would show as a cone.
				float level = s;
				if (here.x < ${(RAW - 0.05).toFixed(2)} && radiusAt(s - 1.2) < 0.01)
					for (float k = 3.0; k > 0.0; k--) if (radiusAt(s + k * ${column}) > ${(RAW - 0.05).toFixed(2)}) level = s + k * ${column};`
			)
			.replace('#include <begin_vertex>', 'vec3 transformed = vec3(-level - vSunk, 0.0, 0.0) + outward * reach;');
		shader.fragmentShader = relit(shader.fragmentShader, fragmentPars, gather)
			.replace('#include <normal_fragment_maps>', surface)
			.replace(
				'#include <aomap_fragment>',
				`reflectedLight.indirectSpecular *= seen;
				reflectedLight.indirectDiffuse *= open;`
			);
	};

	const depth = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
	depth.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, uniforms);
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${shared}`)
			.replace('#include <begin_vertex>', `${place}\nvec3 transformed = vec3(-s, 0.0, 0.0) + outward * reach;`);
	};

	const mesh = new Mesh(shareOf(corners), material);
	mesh.customDepthMaterial = depth;
	mesh.castShadow = mesh.receiveShadow = true;
	mesh.frustumCulled = false;

	return {
		mesh,
		material,
		data,
		uniforms,
		touch() {
			rings(data, spots);
			texture.needsUpdate = places.needsUpdate = true;
		},
		trim(end) {
			uniforms.uEnd.value = end;
			const whole = end >= LENGTH;
			// The first ring beyond the cut closes it.
			const last = whole ? spots.indexOf(LENGTH) : spots.findIndex((s) => s > end);
			mesh.geometry.setDrawRange(whole ? 0 : FOOT * strip, ((whole ? FOOT : 0) + FREE.length + last) * strip);
		},
		dispose: () => {
			mesh.geometry.dispose();
			material.dispose();
			depth.dispose();
			texture.dispose();
			places.dispose();
		}
	};
}
