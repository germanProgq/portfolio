// node press.mjs WORKFOLDER name OUTFOLDER : packs the meshes from atlas.py into name.glb and puts the baked pictures next to it.
// (They stay outside it: a glTF material has no place for the light that the lamps of the house throw.)
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
const need = createRequire(process.env.GLTF ?? import.meta.url);
const { Document, NodeIO } = need('@gltf-transform/core');
const { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } = need('@gltf-transform/extensions');
const { reorder } = need('@gltf-transform/functions');
const { MeshoptEncoder } = need('meshoptimizer');
const sharp = need('sharp');

const [folder, name, out] = process.argv.slice(2);
const read = (tag, Kind) => { const b = readFileSync(`${folder}/${name}.${tag}`); return new Kind(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const index = read('f', Uint32Array);
const lamps = read('l', Uint16Array);
/** Only a model with lamps says which one lights each corner. */
const lamplit = lamps.some((lamp) => lamp % 128 < 127);
/** Everything is kept in short whole numbers: steps in a millimetre for places and tool marks, steps across the baked picture (two for a pixel). Small numbers pack best. */
const [STEPS, FLAT] = [lamplit ? 64 : 128, 2048];
const whole = (scale) => (data) => Int16Array.from(data, (x) => Math.round(x * scale));
const coarse = (mat) => lamplit || ['satin', 'light'].includes(mat);
const share = (Kind, top) => (data) => Kind.from(data, (x) => Math.round(Math.min(1, Math.max(-1, x)) * top));
const kinds = {
	p: ['POSITION', 'VEC3', 3, () => whole(STEPS)],
	// Cloth, lamps and the flat plates of the house can live with coarse normals. Polished metal that bends shows every error,
	// but steps of a twentieth of a degree are enough for it. (Shorter than one on purpose: the shaders make them whole again.)
	n: ['NORMAL', 'VEC3', 3, (mat) => (coarse(mat) ? share(Int8Array, 127) : share(Int16Array, 1023))],
	uv: ['TEXCOORD_0', 'VEC2', 2, () => whole(FLAT)],
	g: ['TEXCOORD_1', 'VEC2', 2, () => whole(STEPS)],
	c: ['COLOR_0', 'VEC4', 4, () => share(Uint8Array, 255)]
};
const data = Object.fromEntries(Object.keys(kinds).map((tag) => [tag, read(tag, Float32Array)]));

const pictures = async () => {
	const sizes = [];
	for (const [what, quality, side] of lamplit ? [['open', 41, 1024], ['near', 48, 512], ['glow', 42, 768]] : [['open', 66, 1024], ['near', 74, 1024], ['glow', 50, 512]]) {
		const file = `${folder}/${name}-${what}.png`;
		// Brass lights brass: in the house all light has one colour. residents.ts knows it, and no stains can come from packing it.
		if (existsSync(file)) sizes.push((await sharp(file).greyscale(lamplit).resize(side, side).webp({ quality, effort: 6, smartSubsample: true }).toFile(`${out}/${name}-${what}.webp`)).size);
	}
	return sizes;
};

const doc = new Document(); const buffer = doc.createBuffer(); const scene = doc.createScene();
const mats = new Map(); const nodes = new Map();
const once = (map, id, make) => map.get(id) ?? map.set(id, make()).get(id);
const matOf = (id) => once(mats, id, () => doc.createMaterial(id));
const nodeOf = (id, turn) => once(nodes, id, () => {
	const half = (turn * Math.PI) / 360;
	const node = doc.createNode(id).setMesh(doc.createMesh(id)).setScale(Array(3).fill(1 / STEPS)).setRotation([0, Math.sin(half), 0, Math.cos(half)]);
	scene.addChild(node);
	return node;
});
const accessor = (type, array, normalized = false) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
for (const { node, mat, verts, tris, turn } of JSON.parse(readFileSync(`${folder}/${name}.json`, 'utf8'))) {
	const part = doc.createPrimitive().setMaterial(matOf(mat)).setIndices(accessor('SCALAR', index.slice(tris[0] * 3, (tris[0] + tris[1]) * 3)));
	for (const [tag, [semantic, type, size, shorten]] of Object.entries(kinds)) {
		// The metal of the house finds the run of its tool marks by itself.
		if (lamplit && tag === 'g' && mat === 'metal') continue;
		part.setAttribute(semantic, accessor(type, shorten(mat)(data[tag].slice(verts[0] * size, (verts[0] + verts[1]) * size)), tag === 'c' || (tag === 'n' && coarse(mat))));
	}
	if (lamplit) part.setAttribute('_LAMP', accessor('SCALAR', lamps.slice(verts[0], verts[0] + verts[1])));
	nodeOf(node, turn).getMesh().addPrimitive(part);
}
await doc.transform(reorder({ encoder: MeshoptEncoder, target: 'size' }));
doc.createExtension(KHRMeshQuantization).setRequired(true);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod[lamplit ? 'FILTER' : 'QUANTIZE'] });
const model = `${out}/${name}.glb`;
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(model, doc);
const sizes = [statSync(model).size, ...(await pictures())];
const total = sizes.reduce((a, b) => a + b);
console.log(name, sizes.map((size) => `${(size / 1024).toFixed(0)} KB`).join(' + '), '=', `${(total / 1024).toFixed(0)} KB`);
if (total > 250 * 1024) console.log('HEAVIER THAN 250 KB');
