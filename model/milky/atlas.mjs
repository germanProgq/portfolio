// node atlas.mjs FOLDER : one 2048 atlas for all pieces. What the visitor sees gets twice the room of her back, the bare skin under the printed face little.
import { readFileSync, writeFileSync } from 'node:fs';
import * as X from 'watlas';

const SIZE = 2048;
const names = ['hood', 'hair', 'face', 'body', 'stringL', 'stringR', 'sleeveL', 'sleeveR', 'handL', 'handR', 'legL', 'legR', 'tail', 'milk'];
const extra = { face: 0.5, handL: 1.15, handR: 1.15, milk: 0.6 };
const dir = process.argv[2] + '/mesh/';
const read = (T, f) => {
  const b = readFileSync(dir + f);
  return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
const say = (...all) => process.stdout.write(all.join(' ') + '\n');
await X.Initialize();

const pieces = names.map((n) => ({ P: read(Float32Array, n + '.lp'), N: read(Float32Array, n + '.ln'), F: read(Uint32Array, n + '.lf'), W: read(Float32Array, n + '.lw') }));
const flat = new X.Atlas();
for (const { P, N, F } of pieces) flat.addMesh({ vertexPositionData: P, vertexCount: P.length / 3, vertexPositionStride: 12, vertexNormalData: N, vertexNormalStride: 12, indexData: F, indexCount: F.length });
flat.generate({ maxCost: 14, normalDeviationWeight: 1, roundnessWeight: 0.05, straightnessWeight: 5, normalSeamWeight: 1, maxIterations: 6 }, { resolution: SIZE, padding: 4, bilinear: true });
say('charts', flat.chartCount, 'density', flat.texelsPerUnit);

/** how much room a chart deserves: 1 when most of it can be seen from the front, half when nobody looks there */
const worth = (piece, name, points) => {
  const seen = points.map((p) => piece.W[p]).sort((a, b) => b - a);
  return (0.46 + 0.54 * seen[Math.floor(seen.length * 0.3)]) * (extra[name] ?? 1);
};

const packed = new X.Atlas();
let area = 0;
const kept = pieces.map((piece, m) => {
  const g = flat.getMesh(m), index = new Uint32Array(g.indexCount), uv = new Float32Array(g.vertexCount * 2);
  g.getIndexArray(index);
  const verts = Array.from({ length: g.vertexCount }, (_, v) => { const { uv, xref, chartIndex } = g.getVertex(v); return { uv, xref, chartIndex }; });
  const charts = Map.groupBy(verts, (v) => v.chartIndex);
  const scale = new Map([...charts].map(([id, points]) => [id, worth(piece, names[m], points.map((v) => v.xref))]));
  verts.forEach((v, i) => { uv[i * 2] = v.uv[0] * scale.get(v.chartIndex); uv[i * 2 + 1] = v.uv[1] * scale.get(v.chartIndex); });
  const at = (i, k) => uv[index[i] * 2 + k];
  for (let i = 0; i < index.length; i += 3) area += Math.abs((at(i + 1, 0) - at(i, 0)) * (at(i + 2, 1) - at(i, 1)) - (at(i + 2, 0) - at(i, 0)) * (at(i + 1, 1) - at(i, 1))) / 2;
  const faceMaterialData = Uint32Array.from({ length: index.length / 3 }, (_, i) => verts[index[i * 3]].chartIndex);
  packed.addUvMesh({ vertexUvData: uv, vertexCount: g.vertexCount, vertexStride: 8, indexData: index, indexCount: index.length, faceMaterialData });
  return verts.map((v) => v.xref);
});
packed.computeCharts({});
// the fullest sheet that still holds everything
for (let share = 0.54; ; share -= 0.01) {
  packed.packCharts({ resolution: SIZE, texelsPerUnit: Math.sqrt((share * SIZE * SIZE) / area), padding: 5, bilinear: true, bruteForce: true, rotateCharts: true, rotateChartsToAxis: true });
  say('share', share.toFixed(2), 'sheets', packed.atlasCount);
  if (packed.atlasCount === 1) break;
}
const full = new Float32Array(packed.atlasCount);
packed.getUtilization(full);
say('packed', packed.chartCount, 'charts on', packed.atlasCount, 'sheet', packed.width, packed.height, 'density', packed.texelsPerUnit, 'full', full.join());

pieces.forEach((_, m) => {
  const g = packed.getMesh(m), index = new Uint32Array(g.indexCount), side = Math.max(packed.width, packed.height);
  g.getIndexArray(index);
  const uv = new Float32Array(g.vertexCount * 2), ref = new Uint32Array(g.vertexCount), chart = new Uint32Array(g.vertexCount);
  for (let v = 0; v < g.vertexCount; v++) {
    const q = g.getVertex(v);
    ref[v] = kept[m][q.xref];
    chart[v] = q.chartIndex;
    uv[v * 2] = q.uv[0] / side;
    uv[v * 2 + 1] = q.uv[1] / side;
  }
  writeFileSync(dir + names[m] + '.ai', index);
  writeFileSync(dir + names[m] + '.au', uv);
  writeFileSync(dir + names[m] + '.ar', ref);
  writeFileSync(dir + names[m] + '.ac', chart);
});
