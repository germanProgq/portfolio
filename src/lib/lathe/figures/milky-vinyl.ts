import { ShaderChunk, type MeshPhysicalMaterial } from 'three';

/** Light that gets into vinyl comes out a little further on, furthest in the colours it swallows least. So shadows begin softly, and in colour. */
const physics = /* glsl */ `
	/** How open this place is to the room, and how thin the vinyl is here. */
	float open = 1.0;
	float thin = 0.0;
	${ShaderChunk.lights_physical_pars_fragment.replace(
		'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );\n}',
		`vec3 wander = pow( vec3( dotNL ), mix( vec3( 1.3 ), vec3( 0.72 ), sqrt( material.diffuseContribution ) ) );
		reflectedLight.directDiffuse += directLight.color * wander * diffuseBRDF * ( 1.0 - F );
	}`
	)}
`;

/** How many of its texels the shadow map is finer than one of 512. */
const FINE = '( directionalLightShadows[ i ].shadowMapSize.x / 512.0 )';
const LOOKUP =
	'getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )';
const lookup = (bias: number, radius: number) => LOOKUP.replace('.shadowBias', `.shadowBias * float( ${bias} ) / ${FINE}`).replace('.shadowRadius', `.shadowRadius * float( ${radius} ) * ${FINE}`);

/** The lamp keeps its shadows far off the things that cast them, as the machine is big. Hers begin where a lock touches her, and end softly. */
const offset = (off: number) => ShaderChunk.shadowmap_vertex.replace('.shadowNormalBias', `.shadowNormalBias * float( ${1.4 * off} ) / ${FINE}`);
const shadow = (off: number) => `mix( ${lookup(1.4 * off, 0.25)}, ${lookup(3 * off, 0.8)}, 0.55 )`;

/** The shadow map is too coarse for the deepest folds: the lamp would shine through the seams there. */
const lamps = (off: number) => ShaderChunk.lights_fragment_begin.replace(LOOKUP, shadow(off)).replaceAll('RE_Direct( directLight,', 'directLight.color *= smoothstep( 0.0, 0.3, open );\nRE_Direct( directLight,');

/** Dark vinyl is sprayed matt, or a softbox would turn it grey. */
const satin = /* glsl */ `
	open = pow2( texture2D( aoMap, vAoMapUv ).g );
	thin = texture2D( aoMap, vAoMapUv ).b;
	#include <lights_physical_fragment>
	float sheen = mix( 0.5, 1.0, smoothstep( 0.02, 0.3, max( diffuseColor.r, diffuseColor.b ) ) );
	material.specularColor *= sheen;
	material.specularColorBlended *= sheen;
	material.clearcoat *= sheen;
`;

const rough = ShaderChunk.roughnessmap_fragment.replace('texelRoughness.g', 'texelRoughness.r');
const shade = ShaderChunk.aomap_fragment.replace('( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0', 'open');

/** Her skin is the bare vinyl, all the rest is paint on it. */
const SKIN = 'smoothstep( 0.15, 0.4, diffuseColor.r - diffuseColor.b )';

/**
 * Ears, fingers and the tips of the hair let through what falls on them from behind.
 * In bare vinyl light goes so far that the shade on her face stays light and rosy, as if a white card stood beside the camera.
 */
const room = (bare: string) =>
	ShaderChunk.lights_fragment_maps.replace(
		'irradiance += getIBLIrradiance( geometryNormal );',
		`irradiance += getIBLIrradiance( geometryNormal );
		vec3 glow = thin * sqrt( diffuseColor.rgb ) * vec3( 1.0, 0.72, 0.6 );
		irradiance += getIBLIrradiance( - geometryNormal ) * glow * 0.6;
		#if NUM_DIR_LIGHTS > 0
			vec3 lamp = directionalLights[ 0 ].color * open;
			irradiance += lamp * saturate( - dot( geometryNormal, directionalLights[ 0 ].direction ) ) * glow;
			irradiance += lamp * saturate( dot( geometryNormal, normalize( vec3( 0.5, - 0.1, 1.0 ) ) ) ) * vec3( 0.44, 0.4, 0.42 ) * ${bare};
		#endif`
	);

/** Down where she comes out of the steel, that takes half of the room's light from her sides, and nothing from what looks straight up. */
const hem = /* glsl */ `
	#if NUM_CLIPPING_PLANES > 0
		vec3 up = clippingPlanes[ 0 ].xyz;
		float near = 1.0 - smoothstep( - 0.3, 4.0, clippingPlanes[ 0 ].w - dot( vClipPosition, up ) );
		outgoingLight *= 1.0 - vec3( 0.5, 0.54, 0.54 ) * near * min( 1.0, 1.0 - dot( normal, up ) );
	#endif
	#include <opaque_fragment>
`;

/**
 * Turns a material into satin vinyl. Its occlusion map says how rough, how open and how thin every place is, openness as its root.
 * `bare`: how much of it is unpainted. `off`: how far shadows keep off, 0 for a thing that cannot shade itself.
 */
export function vinyl(material: MeshPhysicalMaterial, { bare = SKIN, off = 1 } = {}): MeshPhysicalMaterial {
	const before = material.onBeforeCompile;
	const key = material.customProgramCacheKey();
	material.onBeforeCompile = (shader, renderer) => {
		before.call(material, shader, renderer);
		shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>', offset(off));
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <roughnessmap_fragment>', rough)
			.replace('#include <lights_physical_pars_fragment>', physics)
			.replace('#include <lights_physical_fragment>', satin)
			.replace('#include <lights_fragment_begin>', lamps(off))
			.replace('#include <lights_fragment_maps>', room(bare))
			.replace('#include <aomap_fragment>', shade)
			.replace('#include <opaque_fragment>', hem);
	};
	material.customProgramCacheKey = () => `${key} vinyl ${bare} ${off}`;
	return material;
}
