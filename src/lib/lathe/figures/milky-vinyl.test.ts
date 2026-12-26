import { MeshPhysicalMaterial, ShaderLib } from 'three';
import { expect, it } from 'vitest';
import { vinyl } from './milky-vinyl.ts';

it('finds every place it changes in the shaders of three.js, also after an update', () => {
	const shader = { ...ShaderLib.physical };
	vinyl(new MeshPhysicalMaterial()).onBeforeCompile(shader as never, undefined as never);
	expect(shader.vertexShader).toContain('.shadowNormalBias * float( 1.4 )');
	for (const change of ['texelRoughness.r', 'ambientOcclusion = open', '* wander *', 'mix( getShadow(', 'smoothstep( 0.0, 0.3, open )', 'specularColorBlended *= sheen', '+= lamp *', '1.0 - dot( normal, up )']) expect(shader.fragmentShader).toContain(change);
});
