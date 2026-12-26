import { Mesh, MeshBasicMaterial, PlaneGeometry, Texture, type Material, type Object3D, type PerspectiveCamera, type Scene, type WebGLRenderer, type WebGLRenderTarget } from 'three';

/** Far above the workshop, where neither the camera nor the lamp looks. */
const AWAY = 1e5;

const frame = () => new Promise(requestAnimationFrame);

/**
 * Shows a new model to the graphics card bit by bit, out of the picture. Otherwise it would build the
 * shaders and copy the textures in the one frame in which a reader first sees the piece, and the ride would stumble.
 */
export async function meet(renderer: WebGLRenderer, { scene, camera, target }: { scene: Scene; camera: PerspectiveCamera; target: WebGLRenderTarget }, stand: Object3D) {
	const meshes: Mesh[] = [];
	stand.traverse((node) => node instanceof Mesh && meshes.push(node));
	const materials = new Set(meshes.flatMap(({ material }) => material as Material | Material[]));
	const textures = new Set([...materials].flatMap((material) => Object.values(material).filter((value) => value instanceof Texture)));

	// A shader is built for the target, and for the number of clipping planes of whatever was drawn last. So something small that has both goes first.
	const sample = new Mesh(new PlaneGeometry(), new MeshBasicMaterial({ clippingPlanes: [...materials][0]?.clippingPlanes ?? null }));
	sample.frustumCulled = false;
	renderer.setRenderTarget(target);
	renderer.render(sample, camera);
	const built = renderer.compileAsync(stand, camera, scene);
	renderer.setRenderTarget(null);
	await built;
	sample.geometry.dispose();
	sample.material.dispose();

	for (const texture of textures) {
		renderer.initTexture(texture);
		await frame();
	}

	const looks = meshes.map(({ visible, frustumCulled }) => ({ visible, frustumCulled }));
	for (const mesh of meshes) mesh.visible = false;
	stand.position.y = AWAY;
	scene.add(stand);
	for (const [i, mesh] of meshes.entries()) {
		Object.assign(mesh, { visible: true, frustumCulled: false });
		await frame();
		Object.assign(mesh, looks[i]);
	}
	stand.position.y = 0;
}
