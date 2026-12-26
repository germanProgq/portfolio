import { clock } from './clock.ts';
import { idle } from './idle.ts';

/** Which workshop suits a graphics card. The names are those in stage.ts. */
export type Card = 'high' | 'light' | 'low';

const SIDE = 1024;
/** Milliseconds for the picture below. An M4 Pro needs 3, an M1 about 8, an iPhone 12 about 20, Intel graphics in an office laptop about 50: these are worked out from their power, only the first is measured. */
const STRONG = 7.5;
const WEAK = 36;
/** The computer may be busy with something else, so a card that seems slow is looked at again. */
const LOOKS = 2;

const corners = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }`;

/** Nothing but arithmetic, because that is what the shader of the bar is made of. */
const work = `#version 300 es
precision highp float;
out vec4 p;
void main() {
	p = vec4(gl_FragCoord.xy / 700.0, 0.3, 0.7);
	for (int i = 0; i < 500; i++) p = fract(p.yzwx * 3.7 + p * p + 0.1);
}`;

/** Times the graphics card on a small picture of its own, or gives Infinity where that is not possible. */
async function look(): Promise<number> {
	const canvas = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE });
	const gl = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
	if (!gl) return Infinity;
	const program = gl.createProgram();
	for (const [kind, text] of [[gl.VERTEX_SHADER, corners], [gl.FRAGMENT_SHADER, work]] as const) {
		const shader = gl.createShader(kind)!;
		gl.shaderSource(shader, text);
		gl.compileShader(shader);
		gl.attachShader(program, shader);
	}
	gl.linkProgram(program);
	gl.useProgram(program);
	const draw = () => {
		gl.drawArrays(gl.TRIANGLES, 0, 3);
		return idle(gl);
	};
	let spent = Infinity;
	for (let i = 0; i < LOOKS && spent > STRONG; i++) spent = Math.min(spent, await clock(draw, STRONG));
	const lost = gl.isContextLost();
	gl.getExtension('WEBGL_lose_context')?.loseContext();
	return lost ? Infinity : spent;
}

/** What this visitor's card can draw, known before the workshop is built: building the wrong one first costs a slow computer seconds. A look that fails says nothing. */
export async function cardOf(): Promise<Card> {
	const spent = await look().catch(() => Infinity);
	if (spent === Infinity) return 'light';
	return spent <= STRONG ? 'high' : spent < WEAK ? 'light' : 'low';
}

/** Phones and small windows. The picture is small there, and so are the graphics card and its memory. */
export const small = () => matchMedia('(pointer: coarse)').matches || innerWidth < 820 || ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
