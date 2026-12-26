// node pack.mjs FOLDER OUT.glb : the figure as one small file
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, EXTTextureWebP } from '@gltf-transform/extensions';
import { quantize, reorder } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

const [folder, target] = process.argv.slice(2);
const print = `${folder}/face.webp`;
const read = (T, f) => {
  const b = readFileSync(`${folder}/out/${f}`);
  return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const webp = (name, ...how) => {
  const out = `${folder}/tex/${name}.webp`;
  execFileSync('cwebp', ['-quiet', '-mt', '-m', '6', ...how, `${folder}/tex/${name}.png`, '-o', out]);
  return readFileSync(out);
};
await MeshoptEncoder.ready;

const doc = new Document();
doc.createExtension(EXTTextureWebP).setRequired(true);
const buffer = doc.createBuffer();
const picture = (name, bytes) => doc.createTexture(name).setImage(new Uint8Array(bytes)).setMimeType('image/webp');
const color = picture('color', webp('color', '-q', '80', '-sharp_yuv'));
const normal = picture('normal', webp('normal', '-q', '80', '-sharp_yuv', '-sns', '0', '-f', '0'));
const ways = picture('ways', webp('ways', '-q', '80', '-sharp_yuv'));
const vinyl = doc.createMaterial('vinyl').setBaseColorTexture(color).setNormalTexture(normal).setOcclusionTexture(ways).setMetallicRoughnessTexture(ways).setMetallicFactor(0);
const ink = doc.createMaterial('print').setEmissiveTexture(picture('face', readFileSync(print))).setMetallicFactor(0);

const mesh = (name, material, extra) => {
  const at = (f, type) => doc.createAccessor().setType(type).setArray(read(Float32Array, `${name}.${f}`)).setBuffer(buffer);
  const part = doc.createPrimitive().setMaterial(material)
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(read(Uint32Array, name + '.f')).setBuffer(buffer))
    .setAttribute('POSITION', at('p', 'VEC3')).setAttribute('NORMAL', at('n', 'VEC3')).setAttribute('TEXCOORD_0', at('uv', 'VEC2'));
  if (extra) part.setAttribute('TEXCOORD_1', at('uv1', 'VEC2'));
  return doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(part));
};
doc.createScene('milky').addChild(mesh('skin', vinyl)).addChild(mesh('milk', vinyl)).addChild(mesh('face', ink, true));

await doc.transform(
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
  quantize({ quantizePosition: 13, quantizeNormal: 8, quantizeTexcoord: 12 })
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder }).write(target, doc);
const kb = (n) => (n / 1024).toFixed(0) + ' KB';
process.stdout.write(`${kb(statSync(target).size)}: colour ${kb(color.getImage().length)}, normals ${kb(normal.getImage().length)}, ways ${kb(ways.getImage().length)}, face ${kb(statSync(print).size)}\n`);
