import { Matrix4, Vector3, type PerspectiveCamera } from 'three';
import { OPEN, SQUEEZE } from './squeeze.ts';

/** Millimetres of travel in one picture below which nobody sees a smear. */
export const SLOW = 0.6;

/**
 * Smears whatever slides along the bar, the way an open shutter does: without it a fast journey is a row of stills.
 * The chuck, the tools and the room stay sharp.
 */
export const sweep = /* glsl */ `
	uniform sampler2D tScene;
	uniform highp sampler2D tDepth;
	uniform mat4 uWorld;
	uniform mat4 uScreen;
	uniform vec3 uEye;
	uniform float uTravel;
	${OPEN}
	${SQUEEZE}

	const int LOOKS = 14;
	const float AROUND = 31.0;

	vec3 placeOf(vec2 at) {
		vec4 p = uWorld * vec4(vec3(at, textureLod(tDepth, at, 0.0).x) * 2.0 - 1.0, 1.0);
		return p.xyz / p.w;
	}

	bool slides(vec3 p) {
		return p.x > 0.5 && length(p.yz) < AROUND;
	}

	void main() {
		vec3 own = open(texture(tScene, uv).rgb);
		vec3 here = placeOf(uv);
		bool on = slides(here);
		color = vec4(squeeze(own), 1.0);
		if (!on) {
			// Where the bar would be if it passed here: on the plane through its axis that faces the camera.
			vec3 ray = here - uEye;
			vec2 front = normalize(uEye.yz);
			float reach = -dot(front, uEye.yz) / dot(front, ray.yz);
			if (reach < 0.0 || reach > 1.0) return;
			here = uEye + ray * reach;
			if (length(here.yz) > AROUND || here.x < 0.5) return;
		}
		float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
		vec3 total = vec3(0.0);
		for (int i = 0; i < LOOKS; i++) {
			float along = ((float(i) + grain) / float(LOOKS) - 0.5) * uTravel;
			vec4 seen = uScreen * vec4(here.x + along, here.yz, 1.0);
			vec2 at = seen.xy / seen.w * 0.5 + 0.5;
			total += slides(placeOf(at)) ? min(open(textureLod(tScene, at, 0.0).rgb), vec3(30.0)) : own;
		}
		color = vec4(squeeze(total / float(LOOKS)), 1.0);
	}
`;

export const sweeping = () => ({ uWorld: { value: new Matrix4() }, uScreen: { value: new Matrix4() }, uEye: { value: new Vector3() }, uTravel: { value: 0 } });

/** Tells the smear where the camera is, and how far the bar slides while the shutter is open. */
export function aimSweep(uniforms: ReturnType<typeof sweeping>, camera: PerspectiveCamera, travel: number): void {
	uniforms.uScreen.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
	uniforms.uWorld.value.copy(uniforms.uScreen.value).invert();
	uniforms.uEye.value.copy(camera.position);
	uniforms.uTravel.value = travel;
}
