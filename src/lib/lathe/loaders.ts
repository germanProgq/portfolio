import { Texture, type Group } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { file } from './files.ts';

const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export const model = async (name: string): Promise<Group> => (await models.parseAsync(await (await file(`${name}.glb`)).arrayBuffer(), '')).scene;

/** Its first row is the upper one. */
export async function texture(name: string): Promise<Texture> {
	const image = await file(`${name}.webp`);
	// The card has its own copy then.
	return Object.assign(new Texture(image), { flipY: false, needsUpdate: true, onUpdate: () => image.close() });
}
