import {
	BackSide,
	Color,
	DoubleSide,
	Mesh,
	PMREMGenerator,
	PlaneGeometry,
	Scene,
	ShaderMaterial,
	SphereGeometry,
	Vector3,
	type Texture,
	type WebGLRenderer
} from 'three';

interface Panel {
	/** Angle around the bar in degrees: 0 faces the viewer, 90 is straight up, 180 is behind. */
	angle: number;
	width: number;
	height: number;
	x?: number;
	color: Color;
	power: number;
	soft: number;
}

const warm = new Color(1, 0.955, 0.87);
const cool = new Color(0.78, 0.89, 1);
const enamel = new Color(0.5, 0.6, 0.44);
const straw = new Color(0.86, 0.8, 0.7);

/** Softboxes hung around the bar. Bare metal is only ever a picture of its surroundings, so this is the lighting. */
const panels: Panel[] = [
	{ angle: 66, width: 26, height: 3.6, color: warm, power: 13, soft: 0.42 },
	{ angle: 108, width: 22, height: 0.9, color: warm, power: 9, soft: 0.3 },
	{ angle: 150, width: 30, height: 2.4, color: cool, power: 11, soft: 0.45 },
	{ angle: 22, width: 16, height: 1.5, color: enamel, power: 0.9, soft: 0.6 },
	{ angle: -38, width: 24, height: 1.1, color: cool, power: 2.1, soft: 0.5 },
	{ angle: -98, width: 26, height: 5, color: enamel, power: 0.75, soft: 0.6 },
	{ angle: -152, width: 26, height: 1.6, color: straw, power: 1.5, soft: 0.5 }
];

const panelShader = (color: Color, power: number, soft: number) =>
	new ShaderMaterial({
		side: DoubleSide,
		transparent: true,
		uniforms: { color: { value: color.clone().multiplyScalar(power) }, soft: { value: soft } },
		vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
		fragmentShader: `
			uniform vec3 color; uniform float soft; varying vec2 vUv;
			void main() {
				vec2 e = smoothstep(vec2(0.0), vec2(soft * 0.35, soft), 0.5 - abs(vUv - 0.5));
				gl_FragColor = vec4(color, e.x * e.y);
			}`
	});

export function studio(renderer: WebGLRenderer): { texture: Texture; dispose: () => void } {
	const scene = new Scene();
	const dome = new Mesh(
		new SphereGeometry(50, 32, 24),
		new ShaderMaterial({
			side: BackSide,
			vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
			fragmentShader: `
				varying vec3 vDir;
				void main() {
					vec3 d = normalize(vDir);
					vec3 low = vec3(0.020, 0.026, 0.018);
					vec3 mid = vec3(0.085, 0.104, 0.074);
					vec3 high = vec3(0.040, 0.048, 0.040);
					vec3 c = mix(low, mid, smoothstep(-0.55, 0.12, d.y));
					c = mix(c, high, smoothstep(0.1, 0.8, d.y));
					c += vec3(0.30, 0.33, 0.27) * pow(max(0.0, -d.x), 5.0);
					c += vec3(0.56, 0.555, 0.53) * pow(max(0.0, d.x), 7.0);
					gl_FragColor = vec4(c, 1.0);
				}`
		})
	);
	scene.add(dome);

	for (const panel of panels) {
		const mesh = new Mesh(new PlaneGeometry(panel.width, panel.height), panelShader(panel.color, panel.power, panel.soft));
		const angle = (panel.angle * Math.PI) / 180;
		mesh.position.set(panel.x ?? 0, Math.sin(angle) * 9, Math.cos(angle) * 9);
		mesh.lookAt(new Vector3(panel.x ?? 0, 0, 0));
		scene.add(mesh);
	}

	const generator = new PMREMGenerator(renderer);
	const target = generator.fromScene(scene, 0, 0.1, 100, { size: 512 });
	generator.dispose();
	scene.traverse((node) => {
		if (node instanceof Mesh) {
			node.geometry.dispose();
			node.material.dispose();
		}
	});
	return { texture: target.texture, dispose: () => target.dispose() };
}
