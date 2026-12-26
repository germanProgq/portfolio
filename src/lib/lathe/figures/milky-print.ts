import { Color } from 'three';
import { INKS, LINES, PARTS, RANGE, SCALE, SIZE } from './milky-atlas.ts';

type Part = keyof typeof PARTS;
type Line = keyof typeof LINES;

/** Centres in the drawing, which is 1024 units across: an eye, its iris, a brow, the lips, a cheek. */
const EYE = [236, 568];
const IRIS = [276, 563] as const;
const BROW = [224, 280];
const LIPS = [512, 748];
const CHEEK = [233, 734];

const glsl = (n: number) => (Number.isInteger(n) ? `${n}.` : String(n));
const vec = (...n: number[]) => `vec${n.length}(${n.map(glsl).join()})`;

/** The signed distance to the edge of a layer at a place, in drawing units, positive inside. */
function shape(id: Part, at: string) {
	const [ox, oy, x, y, w, h] = PARTS[id] as [number, number, number, number, number, number];
	return `field(${at}, ${vec(ox, oy, x, y)}, ${vec(w, h)})`;
}

const rgb = (hex: string) => {
	const { r, g, b } = new Color(hex);
	return vec(...[r, g, b].map((v) => Number(v.toFixed(5))));
};

/** The ink of a layer at height y. */
const ink = (id: Part, y: string) => {
	const [a, b, y0, y1] = INKS[id] as [string, string, number, number];
	return a === b ? rgb(a) : `mix(${rgb(a)}, ${rgb(b)}, clamp((${y} - ${glsl(y0)}) / ${glsl(y1 - y0)}, 0., 1.))`;
};
const line = (id: Line, x: string) => `curve(${vec(...LINES[id].slice(0, 3))}, ${vec(...LINES[id].slice(3))}, ${x})`;

export const head = /* glsl */ `
	uniform sampler2D uAtlas;
	uniform vec4 uLid[2];
	uniform vec3 uEye, uLash, uLidA, uLidB, uIris, uBend[4];
	uniform vec2 uLook, uShine, uSquash, uLidSize[2];
	uniform float uBrow, uLow, uCrease, uFold, uBlush, uTurn;
	uniform vec4 uMouth[6];
	uniform vec2 uMouthSize[6], uJaw[2];
	uniform vec3 uTop[4], uBottom[4];

	float field(vec2 p, vec4 at, vec2 size) {
		vec2 q = (p - at.xy) * ${glsl(SCALE)}, c = clamp(q, vec2(0.), size);
		return size.x > 0. ? (textureLod(uAtlas, (at.zw + c) / ${vec(...SIZE)}, 0.).r - .5) * ${glsl(2 * RANGE)} - distance(q, c) / ${glsl(SCALE)} : ${glsl(-RANGE)};
	}
	float curve(vec3 a, vec3 b, float x) { vec3 q = vec3(1., x, x * x); return dot(a, q) + x * q.z * dot(b, q); }
	/** The footprint of a pixel on the plate in drawing units, shortest and longest way across. */
	vec2 grain;
	float cover(float d) { return clamp(d / clamp(length(vec2(dFdx(d), dFdy(d))), grain.x, grain.y) * .8 + .5, 0., 1.); }
	/** How far an iris slides: less towards the nose, where the white ends, and it turns away there instead. */
	vec2 slide(vec2 gaze, float side) { return vec2(gaze.x * (gaze.x * side < 0. ? 36. : 23.), gaze.y); }
	void lay(inout vec4 under, vec3 col, float a) { under = vec4(col * a + under.rgb * (1. - a), a + under.a * (1. - a)); }
`;

const cheeks = /* glsl */ `
	// Both cheeks carry the strokes the same way round.
	vec2 cheek = vec2(p.x - (side > 0. ? 0. : 558.), p.y);
	vec2 away = (cheek - ${vec(...CHEEK)}) / vec2(92., 50.);
	lay(print, ${rgb('#ff9fa8')}, exp(-dot(away, away)) * .62 * uBlush);
	lay(print, ${ink('strokes', 'p.y')}, cover(${shape('strokes', 'cheek')}) * smoothstep(0., .45, uBlush) * .94);
	lay(print, ${ink('nose', 'p.y')}, cover(${shape('nose', 'p')}));
`;

const iris = /* glsl */ `
	vec2 i = vec2(side > 0. ? e.x : ${glsl(2 * IRIS[0])} - e.x, e.y) - ${vec(...IRIS)};
	vec2 turned = vec2(1. - abs(uLook.x) * (uLook.x * side < 0. ? .05 : .13), 1.) * uIris.xy;
	vec2 r = (i - slide(uLook, side)) / turned + ${vec(...IRIS)}, hole = r - uLook * vec2(8., .3);
	vec3 iris = ${ink('iris', 'r.y')};
	float outer = ${shape('iris', 'r')}, inner = ${shape('iris-in', 'r')};
	iris = mix(iris, ${ink('iris-in', 'r.y')}, cover(inner));
	iris = mix(iris, ${ink('light', 'r.y')}, cover(min(inner, ${shape('light', 'r')})));
	iris = mix(iris, ${ink('glow', 'r.y')}, cover(min(inner, ${shape('glow', 'r')})));
	iris = mix(iris, ${ink('pupil', 'r.y')}, cover(${shape('pupil', 'hole')}));
	iris = mix(iris, ${ink('pupil-in', 'r.y')}, cover(${shape('pupil-in', 'hole')}));
	ball = mix(ball, iris, cover(outer));
	vec2 s = (i - slide(uShine, side) * vec2(.9, 1.)) / uIris.z + ${vec(...IRIS)};
	float glint = cover(min(${shape('glint', 's')}, outer - 4.)), shine = cover(${shape('shine', 's')});
	ball = mix(mix(ball, ${ink('glint', 's.y')}, glint), ${ink('shine', 's.y')}, shine);
`;

const eyes = /* glsl */ `
	if (p.y < 720. && abs(p.x - 512.) > 96.) {
		// One eye is drawn, the other is its mirror image. The pose stretches it.
		vec2 m = vec2(512. - abs(p.x - 512.), p.y);
		vec2 e = (m - ${vec(...EYE)} + vec2(0., uEye.z)) / uEye.xy + ${vec(...EYE)};

		// The lid line now. Every lash drawing is bent onto it, so drawings blend without a double edge.
		float x = clamp((e.x - 222.) / 164., -1., 1.), now = curve(uLidA, uLidB, x), open = ${line('lid-open', 'x')};
		float lash = 0.;
		if (uLash.z < 1.) {
			lash += uLash.x * field(e - vec2(0., now - curve(uBend[0], uBend[1], x)), uLid[0], uLidSize[0]);
			lash += uLash.y * field(e - vec2(0., now - curve(uBend[2], uBend[3], x)), uLid[1], uLidSize[1]);
		}
		if (uLash.z > 0.) lash += uLash.z * ${shape('lash-joy', `e - vec2(0., now - ${line('lid-joy', 'x')})`)};

		// The opening: under the upper lid, above the lower one, which rises to meet it.
		float white = ${shape('eye', 'e')}, low = mix(${line('lid-low', 'x')} + 6., now + 2., uLow) - e.y;
		// Where the rising lower lid meets the side of the eye the corner stays round.
		float soft = 1. + 60. * min(1., uLow * 4.), near = max(0., soft - abs(white - low));
		float gap = min(min(white, low) - near * near / (4. * soft), e.y - now + 4.);
		if (gap > -grain.y) {
			vec3 ball = mix(${ink('eye', 'e.y')}, ${ink('shade', 'e.y')}, cover(${shape('shade', 'e - vec2(0., now - open)')}));
			${iris}
			wet = cover(gap);
			spark = max(glint * .5, shine) * wet;
			lay(print, ball, wet);
		}
		float line = cover(lash);
		lay(print, ${ink('lash-0', 'e.y')}, line);
		wet *= 1. - line; spark *= 1. - line;
		// The highlights in her eyes are drawn: a lamp of the room would only veil them, and the lashes stay dark.
		dry = 1. - .85 * wet - .6 * line;
		lay(print, ${ink('crease', 'e.y')}, cover(${shape('crease', 'e - vec2(0., uCrease)')} - uFold) * clamp(1. - uFold / 6., 0., 1.));
		float brow = cover(${shape('brow', 'm + vec2(0., uBrow)')} + grain.x * .15);
		lay(print, ${ink('brow', 'p.y')}, brow);
		dry -= .6 * brow * dry;
	}
`;

const mouth = /* glsl */ `
	if (p.y > 660. && abs(p.x - 512.) < 180.) {
		vec2 q = (p - ${vec(...LIPS)}) / uSquash + ${vec(...LIPS)};
		// Both drawings are bent into one outline halfway between them, so there is never more than one mouth.
		vec2 span = mix(uJaw[0], uJaw[1], uTurn), at[2]; float near[2];
		float x = (q.x - span.x) / span.y, c = clamp(x, -1., 1.), top[2], tall[2];
		for (int i = 0; i < 2; i++) { top[i] = curve(uTop[i * 2], uTop[i * 2 + 1], c); tall[i] = max(4., curve(uBottom[i * 2], uBottom[i * 2 + 1], c) - top[i]); }
		float topNow = mix(top[0], top[1], uTurn), tallNow = mix(tall[0], tall[1], uTurn);
		for (int i = 0; i < 2; i++) {
			at[i] = vec2(uJaw[i].x + x * uJaw[i].y, top[i] + (q.y - topNow) / tallNow * tall[i]);
			near[i] = min(span.y / uJaw[i].y, tallNow / tall[i]);
		}
		vec3 d[2];
		for (int i = 0; i < 2; i++) {
			float edge = field(at[i], uMouth[i * 3], uMouthSize[i * 3]);
			// A mouth that is only a line opens inside as soon as it is thicker than its line.
			d[i] = near[i] * vec3(edge, uMouthSize[i * 3 + 1].x > 0. ? field(at[i], uMouth[i * 3 + 1], uMouthSize[i * 3 + 1]) : edge - 5., field(at[i], uMouth[i * 3 + 2], uMouthSize[i * 3 + 2]));
		}
		vec3 m = mix(d[0], d[1], uTurn);
		vec3 col = mix(${ink('mouth-open-line', 'q.y')}, ${ink('mouth-open-in', 'q.y')}, cover(m.y));
		col = mix(col, ${ink('mouth-open-tongue', 'q.y')}, cover(min(m.y, m.z)));
		// Thin lines gain a little weight when she is far away.
		lay(print, col, cover(m.x + grain.x * .22));
	}
`;

/** Takes the place of three.js' own colour lookup. */
export const body = /* glsl */ `
	vec2 p = vec2(vUv.x, 1. - vUv.y) * 1024.;
	vec2 gx = dFdx(p), gy = dFdy(p);
	float sum = dot(gx, gx) + dot(gy, gy), area = gx.x * gy.y - gx.y * gy.x, far = sqrt(.5 * (sum + sqrt(max(0., sum * sum - 4. * area * area))));
	// Wider than this and the end of the distance field would show as a box.
	grain = min(vec2(abs(area) / max(far, 1e-6), far), ${glsl(RANGE * 1.18)});
	float side = p.x < 512. ? 1. : -1., wet = 0., spark = 0., dry = 1.;
	vec4 print = vec4(0.);
	${cheeks}
	${eyes}
	${mouth}
	if (print.a < .004) discard;
	diffuseColor = vec4(print.rgb / print.a, print.a * opacity);
	// A real highlight mirrors a lamp, so it stays bright when the room is dark, and the irises never go dull.
	totalEmissiveRadiance += spark * .3 + diffuseColor.rgb * wet * .1;
`;

/** Eyes and lashes do not shine: their highlights are drawn. */
export const matte = /* glsl */ `
	#include <lights_physical_fragment>
	material.specularColor *= dry; material.specularColorBlended *= dry; material.specularF90 *= dry;
	#ifdef USE_CLEARCOAT
		material.clearcoat *= dry;
	#endif
`;
