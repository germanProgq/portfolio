// node low.mjs FOLDER : the light skin. Every piece gives way by the same error, times how closely one looks at it, and the tips by far less.
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer/simplifier';

const dir = process.argv[2] + '/mesh/';
// 45,000 less the plate of the printed face (526) and the drops of milk that figures/milky-spill.ts makes (960)
const wanted = 43500;
const TIPS = 0.3;
const loose = { hood: 1, hair: 0.75, face: 1.2, body: 0.7, stringL: 1.2, stringR: 1.2, sleeveL: 0.8, sleeveR: 0.9, handL: 0.8, handR: 0.8, legL: 1, legR: 1, tail: 1.3, milk: 0.8 };
const read = (T, f) => {
  const b = readFileSync(dir + f);
  return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
};
await S.ready;

const pieces = Object.entries(loose).map(([name, k]) => ({ name, k, P: read(Float32Array, name + '.p'), N: read(Float32Array, name + '.n'), F: read(Uint32Array, name + '.f'), T: read(Uint8Array, name + '.t') }));

/** First everything a little, then all but the tips. meshoptimizer moves the points it keeps, so it always gets copies. */
const reduce = ({ P, N, F, T }, error) => {
  const p = P.slice(), n = N.slice();
  const once = (from, error, locked) => {
    const f = from.slice();
    const [count] = S.simplifyWithUpdate(f, p, 3, n, 3, [0.012, 0.012, 0.012], locked, 0, error, ['ErrorAbsolute', 'RegularizeLight']);
    return f.slice(0, count);
  };
  return { p, n, f: once(once(F, error * TIPS, null), error, T) };
};

let low = 0, high = 0.02, best = null;
for (let i = 0; i < 14; i++) {
  const error = (low + high) / 2, all = pieces.map((q) => reduce(q, error * q.k)), sum = all.reduce((s, q) => s + q.f.length / 3, 0);
  if (sum > wanted) low = error;
  else { high = error; best = { error, all, sum }; }
  if (best && wanted - best.sum < wanted * 0.004) break;
}
best.all.forEach(({ p, n, f }, i) => {
  const { name } = pieces[i], [map, used] = S.compactMesh(f), q = new Float32Array(used * 3), m = new Float32Array(used * 3);
  map.forEach((to, from) => {
    if (to === 0xffffffff) return;
    const long = Math.hypot(n[from * 3], n[from * 3 + 1], n[from * 3 + 2]) || 1;
    for (let k = 0; k < 3; k++) { q[to * 3 + k] = p[from * 3 + k]; m[to * 3 + k] = n[from * 3 + k] / long; }
  });
  writeFileSync(dir + name + '.lp', q); writeFileSync(dir + name + '.ln', m); writeFileSync(dir + name + '.lf', f);
  process.stdout.write(`${name} ${f.length / 3} triangles, ${used} points\n`);
});
process.stdout.write(`all ${best.sum}, error ${best.error.toFixed(5)}\n`);
