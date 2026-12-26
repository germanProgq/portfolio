import { ShaderChunk } from 'three';

/**
 * The graphics card smooths edges by averaging the light of a few samples, and one glint among them outshines
 * the dark ones: bright edges turn into stairs. So light is squeezed below 1 for the averaging, and opened after it.
 */
export const SQUEEZE = /* glsl */ `vec3 squeeze(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }`;
export const OPEN = /* glsl */ `vec3 open(vec3 c) { return c / max(1.0 / 61.0, 1.0 - max(c.r, max(c.g, c.b))); }`;

// Every material of three.js ends with this piece, so whatever is drawn into the picture arrives squeezed.
ShaderChunk.colorspace_fragment += '\ngl_FragColor.rgb = max(gl_FragColor.rgb, 0.0); gl_FragColor.rgb /= 1.0 + max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));\n';
