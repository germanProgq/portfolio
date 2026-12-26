import { DataTexture, FloatType, Matrix3, Mesh, PlaneGeometry, RGFormat, SRGBColorSpace, ShaderMaterial, Vector3, type PerspectiveCamera } from 'three';
import { texture } from './loaders.ts';
import type { Pose } from './poses.ts';
import { BOXES, COUNT, FROM, outline, type Box, type Shown } from './shadow.ts';

const PLATE = 1672 / 941;

export interface Extent {
	/** Millimetres across the picture at the bar. */
	width: number;
	height: number;
	/** How many times as tall as the screen the drawing is. */
	spread: number;
	/** How bright the shop is, 1 as usual. */
	light: number;
	/** What throws a shadow on the paper. */
	pieces: Shown[];
	boxes: Box[];
	/** How far the paper has come up. */
	sheet: number;
}

export interface Backdrop {
	mesh: Mesh;
	/** Returns where the upper edge of the paper is on screen: -1 at the bottom, 1 at the top. */
	follow: (camera: PerspectiveCamera, pose: Pose, extent: Extent) => number;
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * A photograph of a workshop, far out of focus, that pans and rolls with the camera.
 * For the last scene a sheet of drawing paper slides over it, and the bar throws a soft shadow on that.
 */
export async function loadBackdrop(): Promise<Backdrop> {
	const plate = await texture('shop');
	plate.colorSpace = SRGBColorSpace;
	const pairs = new Float32Array(COUNT * 2);
	const shadow = new DataTexture(pairs, COUNT, 1, RGFormat, FloatType);
	const uniforms = {
		plate: { value: plate },
		frame: { value: new Matrix3() },
		bright: { value: 1.7 },
		edge: { value: -1.2 },
		spread: { value: 1 },
		under: { value: new Matrix3() },
		shadow: { value: shadow },
		boxes: { value: new Float32Array(BOXES * 4) }
	};
	const material = new ShaderMaterial({
		depthWrite: false,
		uniforms,
		vertexShader: `
			uniform mat3 frame; uniform float spread; varying vec2 vAt; varying vec2 vScreen;
			void main() { vScreen = position.xy * vec2(1.0, spread); vAt = (frame * vec3(vScreen, 1.0)).xy; gl_Position = vec4(position.xy, 0.99999, 1.0); }`,
		fragmentShader: `
			uniform sampler2D plate; uniform highp sampler2D shadow;
			uniform float bright; uniform float edge; uniform mat3 under; uniform vec4 boxes[${BOXES}];
			varying vec2 vAt; varying vec2 vScreen;

			/** Joins the picture's few pixels with curves (a cubic B-spline). Straight lines would show as patches in the dark. */
			vec3 plateAt(vec2 at) {
				vec2 size = vec2(textureSize(plate, 0));
				vec2 spot = at * size - 0.5;
				vec2 f = fract(spot);
				vec2 first = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0;
				vec2 last = f * f * f / 6.0;
				vec2 right = (1.0 + 3.0 * f + 3.0 * f * f) / 6.0 - 2.0 * last;
				vec2 from = (floor(spot) - 0.5 + (1.0 - right - first) / (1.0 - right)) / size;
				vec2 to = (floor(spot) + 1.5 + last / right) / size;
				return mix(
					mix(texture2D(plate, from).rgb, texture2D(plate, vec2(to.x, from.y)).rgb, right.x),
					mix(texture2D(plate, vec2(from.x, to.y)).rgb, texture2D(plate, to).rgb, right.x),
					right.y
				);
			}

			/** How dark the paper is under this place of the bar, in mm along it and beside its axis. The shadow has no sharp edge anywhere. */
			float shade(vec2 at) {
				float spot = clamp(at.x - ${FROM.toFixed(1)} - 0.5, 0.0, ${(COUNT - 1.01).toFixed(2)});
				ivec2 mm = ivec2(int(spot), 0);
				vec2 thing = mix(texelFetch(shadow, mm, 0).xy, texelFetch(shadow, mm + ivec2(1, 0), 0).xy, fract(spot));
				float light = 1.0 - thing.x * (1.0 - smoothstep(-13.0, 15.0, abs(at.y) - thing.y));
				for (int i = 0; i < ${BOXES}; i++) {
					vec2 off = at - boxes[i].xy;
					vec2 held = smoothstep(-14.0, 14.0, off + boxes[i].zw) - smoothstep(-14.0, 14.0, off - boxes[i].zw);
					light *= 1.0 - held.x * held.y;
				}
				return 1.0 - light;
			}

			void main() {
				vec3 c = plateAt(vec2(vAt.x, -vAt.y) * 0.5 + 0.5);
				c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 0.86) * bright;

				float over = edge - vScreen.y;
				c *= 1.0 - 0.5 * exp(-max(0.0, -over) * 9.0) * step(over, 0.0) * step(-1.05, edge);
				if (over > 0.0) c = mix(c, vec3(2.32, 2.42, 2.12) * (1.0 - 0.68 * shade((under * vec3(vScreen, 1.0)).xy)), smoothstep(0.0, 0.004, over));
				gl_FragColor = vec4(c, 1.0);
				#include <colorspace_fragment>
			}`
	});
	const mesh = new Mesh(new PlaneGeometry(2, 2), material);
	mesh.frustumCulled = false;
	mesh.renderOrder = -10;

	const right = new Vector3();
	const up = new Vector3();
	const ahead = new Vector3();
	return {
		mesh,
		follow(camera, pose, extent) {
			camera.matrixWorld.extractBasis(right, up, ahead);
			const roll = Math.atan2(right.y, up.y);
			const wide = camera.aspect;
			const cos = Math.cos(roll);
			const sin = Math.sin(roll);
			const spanX = Math.abs(cos) * wide + Math.abs(sin);
			const spanY = Math.abs(sin) * wide + Math.abs(cos);
			const zoom = 0.8 / Math.max(spanX / PLATE, spanY);
			const panX = clamp(-ahead.x * 0.3 + (camera.position.x - 218) * 0.00035, -0.19, 0.19);
			const panY = clamp(-ahead.y * 0.22 + 0.05, -0.19, 0.19);
			uniforms.frame.value.set((cos * wide * zoom) / PLATE, (-sin * zoom) / PLATE, panX, sin * wide * zoom, cos * zoom, panY, 0, 0, 1);

			uniforms.bright.value = 1.7 * pose.plate * extent.light;
			uniforms.edge.value = extent.sheet > 0 ? (-1.06 + extent.sheet * 2.3) * extent.spread : -2;
			uniforms.spread.value = extent.spread;
			const [halfWide, halfTall] = [extent.width / 2, extent.height / 2];
			// From the screen to the bar, however that lies there. The shadow falls a little to the right and down.
			const [x, y] = [-pose.x * halfWide - 9, -pose.y * halfTall + 25];
			uniforms.under.value.set(
				right.x * halfWide, up.x * halfTall, pose.out + right.x * x + up.x * y,
				right.y * halfWide, up.y * halfTall, pose.rise + right.y * x + up.y * y,
				0, 0, 1
			);
			if (extent.sheet > 0) {
				outline(pairs, extent.pieces);
				uniforms.boxes.value.set(extent.boxes.flat());
			}
			shadow.needsUpdate = extent.sheet > 0;
			return uniforms.edge.value;
		}
	};
}
