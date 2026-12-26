// node build.mjs FOLDER : face.svg -> FOLDER/face.webp (one distance field per named layer) + the figure's milky-atlas.ts (where each one lies, its ink, the lid lines, the edges of the mouths)
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const at = f => fileURLToPath(new URL(f, import.meta.url));
const folder = process.argv[2];

// RANGE: units from the edge to full black or white. SCALE: atlas pixels per drawing unit.
// LIDS: steps drawn between the open and the closed lash.
const RANGE = 10, SCALE = 0.5, WIDTH = 512, LIDS = 6;

const draw = async ({ RANGE, SCALE, WIDTH, LIDS }) => {
  const NS = 'http://www.w3.org/2000/svg', FINE = 4, svg = document.querySelector('svg');
  svg.querySelectorAll('[display]').forEach(e => e.removeAttribute('display'));

  // squared distance to the nearest zero, one row or column at a time (Felzenszwalb and Huttenlocher)
  const sweep = (f, n, v, z, out) => {
    let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let q = 1; q < n; q++) {
      let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
      v[++k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    for (let q = 0, j = 0; q < n; q++) { while (z[j + 1] < q) j++; const r = v[j]; out[q] = f[r] + (q - r) ** 2; }
  };
  const spread = (grid, w, h) => {
    const n = Math.max(w, h), f = new Float64Array(n), out = new Float64Array(n), v = new Uint16Array(n), z = new Float64Array(n + 1);
    for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = grid[y * w + x]; sweep(f, h, v, z, out); for (let y = 0; y < h; y++) grid[y * w + x] = out[y]; }
    for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = grid[y * w + x]; sweep(f, w, v, z, out); for (let x = 0; x < w; x++) grid[y * w + x] = out[x]; }
  };

  // lids in between: every node runs on the parabola through its three drawings
  const keys = ['open', 'half', 'closed'].map(k => document.getElementById('lash-' + k)), nodes = keys.map(k => k.getAttribute('d').match(/-?[\d.]+/g).map(Number));
  if (new Set(nodes.map(n => n.length)).size > 1) throw new Error('lash-open, lash-half and lash-closed need the same nodes');
  for (let i = 0; i <= LIDS; i++) {
    const t = i / LIDS, a = 2 * (t - .5) * (t - 1), b = 4 * t * (1 - t), c = 2 * t * (t - .5), el = keys[0].cloneNode(); let j = 0;
    el.id = 'lash-' + i; el.setAttribute('d', keys[0].getAttribute('d').replace(/-?[\d.]+/g, () => { const n = j++; return (nodes[0][n] * a + nodes[1][n] * b + nodes[2][n] * c).toFixed(2) + ' '; }));
    keys[0].before(el);
  }
  keys.forEach(k => k.remove());

  // the two faces she never makes here
  svg.querySelectorAll('[id*=worry], [id*=sip]').forEach(e => e.remove());
  const layers = [...svg.querySelectorAll('[id][fill]')];
  const tiles = [];
  for (const el of layers) {
    const b = el.getBBox(), line = (el.getAttribute('stroke-width') ?? 0) / 2 + RANGE;
    // getBBox ignores the element's own rotation, so ask the parent for that one
    const box = el.hasAttribute('transform') ? (() => { const g = document.createElementNS(NS, 'g'); el.replaceWith(g); g.append(el); const r = g.getBBox(); g.replaceWith(el); return r; })() : b;
    const ox = Math.floor(box.x - line), oy = Math.floor(box.y - line), w = Math.ceil((box.width + 2 * line + 1) * SCALE), h = Math.ceil((box.height + 2 * line + 1) * SCALE);
    const flat = el.cloneNode(true); flat.removeAttribute('clip-path');
    for (const e of [flat, ...flat.querySelectorAll('*')]) for (const a of ['fill', 'stroke']) if (e.hasAttribute(a) && e.getAttribute(a) !== 'none') e.setAttribute(a, '#000');
    const W = w * FINE, H = h * FINE, img = new Image();
    img.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="${NS}" width="${W}" height="${H}" viewBox="${ox} ${oy} ${w / SCALE} ${h / SCALE}">${new XMLSerializer().serializeToString(flat)}</svg>`);
    await img.decode();
    const c = Object.assign(new OffscreenCanvas(W, H)), g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const a = g.getImageData(0, 0, W, H).data, inside = new Float64Array(W * H), outside = new Float64Array(W * H);
    for (let i = 0; i < W * H; i++) { const v = a[i * 4 + 3] / 255; outside[i] = v === 0 ? 1e20 : Math.max(0, .5 - v) ** 2; inside[i] = v === 1 ? 1e20 : Math.max(0, v - .5) ** 2; }
    spread(outside, W, H); spread(inside, W, H);
    const d = new Uint8ClampedArray(w * h), unit = FINE * SCALE, px = i => (Math.sqrt(inside[i]) - Math.sqrt(outside[i])) / unit;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * FINE + FINE / 2 - 1) * W + x * FINE + FINE / 2 - 1;
      d[y * w + x] = 127.5 + (px(i) + px(i + 1) + px(i + W) + px(i + W + 1)) / 4 / RANGE * 127.5;
    }
    tiles.push({ id: el.id, ox, oy, w, h, d });
  }

  // shelves, tallest first
  let x = 0, y = 0, shelf = 0;
  for (const t of [...tiles].sort((a, b) => b.h - a.h)) {
    if (x + t.w > WIDTH) { x = 0; y += shelf; shelf = 0; }
    t.x = x; t.y = y; x += t.w; shelf = Math.max(shelf, t.h);
  }
  const height = Math.ceil((y + shelf) / 4) * 4, sheet = new OffscreenCanvas(WIDTH, height), g = sheet.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, WIDTH, height);
  for (const t of tiles) { const im = g.createImageData(t.w, t.h); t.d.forEach((v, i) => im.data.set([v, v, v, 255], i * 4)); g.putImageData(im, t.x, t.y); }
  const png = new Uint8Array(await (await sheet.convertToBlob()).arrayBuffer());

  // ink of a layer: top colour, bottom colour, and the heights between which one turns into the other
  const ink = el => {
    const paint = el.getAttribute('fill') === 'none' ? el.getAttribute('stroke') : el.getAttribute('fill'), ref = paint.match(/^url\(#(.+)\)$/);
    if (!ref) return [paint, paint, 0, 1];
    const gr = document.getElementById(ref[1]), [a, b] = [...gr.children].map(s => s.getAttribute('stop-color'));
    return [a, b, +gr.getAttribute('y1'), +gr.getAttribute('y2')];
  };
  // y = polynomial of degree 5 in x, with x running from -1 to 1 between the first and the last point
  const fit = pts => {
    const n = 6, a = pts[0][0], b = pts.at(-1)[0], M = Array.from({ length: n }, () => new Float64Array(n + 1));
    for (const [x, y] of pts) { const t = (x - a) / (b - a) * 2 - 1; for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) M[i][j] += t ** (i + j); M[i][n] += y * t ** i; } }
    for (let i = 0; i < n; i++) for (let r = 0; r < n; r++) if (r !== i) { const k = M[r][i] / M[i][i]; for (let j = i; j <= n; j++) M[r][j] -= k * M[i][j]; }
    return M.map((r, i) => +(r[n] / r[i]).toFixed(2));
  };
  const line = el => { const L = el.getTotalLength(); return fit(Array.from({ length: 401 }, (_, i) => { const p = el.getPointAtLength(L * i / 400); return [p.x, p.y]; })); };
  // upper and lower edge of a mouth, column by column
  const jaw = t => {
    const top = [], low = [];
    for (let x = 0; x < t.w; x++) {
      let a = -1, b = -1; for (let y = 0; y < t.h; y++) if (t.d[y * t.w + x] > 127) { if (a < 0) a = y; b = y; }
      if (a >= 0) { top.push([t.ox + (x + .5) / SCALE, t.oy + a / SCALE]); low.push([t.ox + (x + .5) / SCALE, t.oy + (b + 1) / SCALE]); }
    }
    return { mid: (top[0][0] + top.at(-1)[0]) / 2, half: (top.at(-1)[0] - top[0][0]) / 2, top: fit(top), low: fit(low) };
  };
  return {
    png: btoa(Array.from(png, b => String.fromCharCode(b)).join('')), height,
    parts: Object.fromEntries(tiles.map(t => [t.id, [t.ox, t.oy, t.x, t.y, t.w, t.h]])),
    inks: Object.fromEntries(layers.map(l => [l.id, ink(l)])),
    lines: Object.fromEntries([...svg.querySelectorAll('path[id]:not([fill])')].map(l => [l.id, line(l)])),
    jaws: Object.fromEntries(tiles.filter(t => t.id.startsWith('mouth') && t.id.endsWith('line')).map(t => [t.id.split('-')[1], jaw(t)])),
  };
};

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.setContent(readFileSync(at('face.svg'), 'utf8'));
  const { png, height, parts, inks, lines, jaws } = await page.evaluate(draw, { RANGE, SCALE, WIDTH, LIDS });
  writeFileSync(`${folder}/face.png`, Buffer.from(png, 'base64'));
  // lossless: any noise in a distance field is a wobble in a line
  execFileSync('cwebp', ['-quiet', '-lossless', '-z', '9', '-noalpha', `${folder}/face.png`, '-o', `${folder}/face.webp`]);
  const name = k => (/^\w+$/.test(k) ? k : `'${k}'`);
  const value = v => JSON.stringify(v).replaceAll('"', "'").replaceAll(',', ', ').replace(/([{,] ?)'(\w+)':/g, '$1$2: ').replace('{', '{ ').replace('}', ' }');
  const table = o => Object.entries(o).map(([k, v]) => `\t${name(k)}: ${value(v)}`).join(',\n');
  writeFileSync(at('../../../src/lib/lathe/figures/milky-atlas.ts'), `// Written by model/milky/face/build.mjs from face.svg, do not edit.
export const SIZE = [${WIDTH}, ${height}] as const;
/** Drawing units from the edge of a shape to full black or white, atlas pixels per drawing unit, steps between an open and a closed lash. */
export const RANGE = ${RANGE};
export const SCALE = ${SCALE};
export const LIDS = ${LIDS};
/** Left and top in the drawing, left and top in the atlas, width and height in the atlas. */
export const PARTS = {\n${table(parts)}\n} satisfies Record<string, number[]>;
/** Colour above y0, colour below y1, y0, y1. */
export const INKS = {\n${table(inks)}\n} satisfies Record<string, (string | number)[]>;
/** Lids: y = polynomial in x, x from -1 to 1 over the width of an eye. */
export const LINES = {\n${table(lines)}\n};
/** Mouths: middle and half width, upper and lower edge as such polynomials. */
export const JAWS = {\n${table(jaws)}\n};\n`);
  process.stdout.write(`face.webp ${(statSync(`${folder}/face.webp`).size / 1024).toFixed(1)} KB ${WIDTH}x${height} ${Object.keys(parts).length} layers\n`);
} finally { await browser.close(); }
