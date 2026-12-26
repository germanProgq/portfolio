import { Color, MeshPhysicalMaterial, ShaderChunk, type Texture } from 'three';
import { gather, occlusion, pars, surface, vertexMain, vertexPars } from './metal.glsl.ts';

type Tint = [red: number, green: number, blue: number];

export interface Look {
	color: Tint;
	/** What comes to light where the surface is rubbed off, and how easily that happens: 0 to 1. */
	bare: Tint;
	worn: number;
	roughness: number;
	/** How steep the grinding marks are, and how far they smear what the metal reflects. */
	marks: number;
	smear: number;
	/** The marks run in rings around the part's own axis, not straight along it. */
	rings?: boolean;
	/** Paint or rubber instead of metal. Its marks are the skin of the paint. */
	coat?: boolean;
	/** The bar stands in front of this part and shows in it. */
	bar?: boolean;
}

export interface Maps {
	/** Red: open to the room. Green: rubbed by hands. Blue: oil and dust. */
	atlas: Texture;
	/** The grinding marks, 40 mm of them. Red: their slope. Blue: how dull they are. */
	grind: Texture;
	/** Smudges and scratches, 120 mm of them. Lighter is duller. */
	hands: Texture;
	/** Slopes of old enamel, both ways. */
	peel: Texture;
	letters: Texture;
}

const steel: Tint = [0.66, 0.65, 0.625];

/** How far the white paper of the last scene has come up, 0 to 1. The stage sets it, and it lights all metal from below. */
export const paper = { value: 0 };

export const looks: Record<string, Look> = {
	body: { color: [0.53, 0.525, 0.51], bare: steel, worn: 0.7, roughness: 0.23, marks: 0.1, smear: 0.22, rings: true, bar: true },
	jaw: { color: [0.27, 0.267, 0.268], bare: steel, worn: 1, roughness: 0.27, marks: 0.068, smear: 0.13, bar: true },
	dark: { color: [0.115, 0.115, 0.12], bare: [0.45, 0.445, 0.43], worn: 0.7, roughness: 0.34, marks: 0.05, smear: 0.1, rings: true },
	nut: { color: [0.23, 0.226, 0.225], bare: steel, worn: 0.9, roughness: 0.3, marks: 0.07, smear: 0.13, rings: true },
	insert: { color: [1, 0.7, 0.26], bare: [0.95, 0.8, 0.5], worn: 0.35, roughness: 0.19, marks: 0.03, smear: 0.05 },
	holder: { color: [0.2, 0.202, 0.207], bare: steel, worn: 0.9, roughness: 0.32, marks: 0.06, smear: 0.1 },
	shank: { color: [0.5, 0.495, 0.48], bare: steel, worn: 0.6, roughness: 0.24, marks: 0.1, smear: 0.14 },
	carbide: { color: [0.2, 0.18, 0.225], bare: [0.5, 0.49, 0.47], worn: 0.3, roughness: 0.17, marks: 0.02, smear: 0.05 },
	bright: { color: [0.57, 0.565, 0.55], bare: steel, worn: 0.6, roughness: 0.19, marks: 0.08, smear: 0.2, rings: true },
	chip: { color: [0.5, 0.45, 0.38], bare: steel, worn: 0.5, roughness: 0.28, marks: 0.05, smear: 0.1 },
	seal: { color: [0.016, 0.016, 0.017], bare: [0.03, 0.03, 0.03], worn: 0.3, roughness: 0.55, marks: 0.03, smear: 0.05, rings: true, coat: true },
	paint: { color: [0.032, 0.062, 0.044], bare: [0.3, 0.29, 0.27], worn: 0.8, roughness: 0.3, marks: 0.05, smear: 0.03, rings: true, coat: true }
};

/** The normal of an edge thinner than a pixel is taken inside of it. Guessed from the middle of the pixel it would point anywhere. */
const inside = (chunk: string) => chunk.replace('varying vec3 vNormal;', 'centroid varying vec3 vNormal;');

/** Metal as it looks in a workshop: ground, handled, worn at the edges, dirty in the corners. */
export function metal(look: Look, maps: Maps, taps: number): MeshPhysicalMaterial {
	const material = new MeshPhysicalMaterial({ color: new Color(...look.color), roughness: look.roughness, metalness: look.coat ? 0 : 1 });
	material.defines = {
		...material.defines,
		// Marks that hardly smear need fewer looks.
		TAPS: look.coat ? 1 : Math.floor(taps * (look.smear < 0.15 ? 0.5 : 0.65)),
		...(look.rings && { RINGS: '' }),
		...(look.coat && { COAT: '' }),
		...(look.bar && { BAR: '' }),
		// The simplest picture leaves out the widest stains.
		...(taps < 5 && { PLAIN: '' })
	};
	material.onBeforeCompile = (shader) => {
		Object.assign(shader.uniforms, {
			uAtlas: { value: maps.atlas },
			uGrind: { value: look.coat ? maps.peel : maps.grind },
			uHands: { value: maps.hands },
			uBare: { value: new Color(...look.bare) },
			uWorn: { value: look.worn },
			uMarks: { value: look.marks },
			uSmear: { value: look.smear },
			uPaper: paper
		});
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${vertexPars}`)
			.replace('#include <normal_pars_vertex>', inside(ShaderChunk.normal_pars_vertex))
			.replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertexMain}`);
		const room = ShaderChunk.lights_fragment_maps.replace('vec3 iblRadiance = getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', gather);
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <normal_pars_fragment>', inside(ShaderChunk.normal_pars_fragment))
			.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${pars}`)
			.replace('#include <normal_fragment_maps>', surface)
			.replace('#include <lights_fragment_maps>', look.coat ? room : room.replace('irradiance += getIBLIrradiance( geometryNormal );', ''))
			.replace('#include <aomap_fragment>', occlusion);
	};
	return material;
}
