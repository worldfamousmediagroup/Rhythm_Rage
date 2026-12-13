// Imports an outside character model (e.g. a Meshy image-to-3D export) onto the game skeleton.
//
//   node tools/character-builder/import-model.mjs <fighter-id> <model.glb> [--height=1.82] [--yaw=0] [--source="..."] [--like=<id>]
//
// For a fighter with no build of its own (a stand-in), first copy a build: cp <like>.builder.glb <id>.builder.glb, then pass --like=<like>.
//
// The input must be a single humanoid standing in a T-pose (or close to it), facing +Z, Y up.
// Any skeleton or animation it carries is ignored. The script:
//   1. bakes every mesh in the input into one world-space mesh and keeps its textures,
//   2. scales and places it on top of the game's own build of that fighter (public/assets/characters/<id>.glb),
//   3. transfers skin weights from that build (nearest surface points), so the shared animation
//      library plays on it unchanged,
//   4. writes public/assets/characters/<id>.glb and updates src/data/characterModels.generated.json.
// The original procedural build is kept as public/assets/characters/<id>.builder.glb (git-ignored) for re-imports.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const [id, input] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
if (!id || !input) {
  console.error('usage: import-model.mjs <fighter-id> <model.glb> [--height=m] [--yaw=deg] [--source=text]');
  process.exit(1);
}
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

const OUT = opt('out', path.join(ROOT, 'public/assets/characters', `${id}.glb`));
const BASE = path.join(ROOT, 'public/assets/characters', `${id}.builder.glb`);
if (!fs.existsSync(BASE)) fs.copyFileSync(path.join(ROOT, 'public/assets/characters', `${id}.glb`), BASE);
const DRY = process.argv.includes('--no-manifest');

// ---------------------------------------------------------------- matrices
const mul = (a, b) => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
const xf = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const xfN = (m, n) => {
  const v = [m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]];
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};
const worldOf = (node) => {
  let m = node.getMatrix();
  for (let p = node.getParentNode(); p; p = p.getParentNode()) m = mul(p.getMatrix(), m);
  return m;
};

// ---------------------------------------------------------------- read the input mesh (static, world space)
const src = await io.read(input);
const parts = [];
for (const node of src.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const M = worldOf(node);
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute('POSITION');
    if (!pos) continue;
    const nrm = prim.getAttribute('NORMAL');
    const uv = prim.getAttribute('TEXCOORD_0');
    const idx = prim.getIndices();
    const n = pos.getCount();
    const P = [], N = [], UV = [];
    for (let i = 0; i < n; i++) {
      P.push(xf(M, pos.getElement(i, [])));
      N.push(nrm ? xfN(M, nrm.getElement(i, [])) : [0, 1, 0]);
      UV.push(uv ? uv.getElement(i, []) : [0, 0]);
    }
    const tris = idx ? Array.from(idx.getArray()) : Array.from({ length: n }, (_, i) => i);
    parts.push({ P, N, UV, tris, material: prim.getMaterial() });
  }
}
if (!parts.length) throw new Error('no meshes in ' + input);

// ---------------------------------------------------------------- simplify (Meshy exports ~1M triangles; a fighter needs ~40k)
const TRIS = +opt('tris', 40000);
const totalTris = parts.reduce((a, p) => a + p.tris.length / 3, 0);
if (totalTris > TRIS) {
  await MeshoptSimplifier.ready;
  for (const p of parts) {
    const share = Math.min(p.tris.length / 3, Math.max(300, Math.round((TRIS * (p.tris.length / 3)) / totalTris)));
    const pos = new Float32Array(p.P.flat());
    const attr = new Float32Array(p.P.length * 5);
    p.P.forEach((_, i) => attr.set([...p.N[i], ...p.UV[i]], i * 5));
    const [idx] = MeshoptSimplifier.simplifyWithAttributes(
      new Uint32Array(p.tris), pos, 3, attr, 5, [0.3, 0.3, 0.3, 2, 2], null, share * 3, 0.05, ['Permissive'],
    );
    const remap = new Map();
    const P = [], N = [], UV = [];
    p.tris = Array.from(idx, (v) => {
      if (!remap.has(v)) { remap.set(v, P.length); P.push(p.P[v]); N.push(p.N[v]); UV.push(p.UV[v]); }
      return remap.get(v);
    });
    Object.assign(p, { P, N, UV });
  }
  console.log(`simplified ${totalTris} -> ${parts.reduce((a, p) => a + p.tris.length / 3, 0)} triangles`);
}

// optional yaw fix (degrees, about +Y)
const yaw = (+opt('yaw', 0) * Math.PI) / 180;
if (yaw) for (const p of parts) for (const arr of [p.P, p.N]) for (const v of arr) {
  const x = v[0], z = v[2];
  v[0] = x * Math.cos(yaw) + z * Math.sin(yaw);
  v[2] = -x * Math.sin(yaw) + z * Math.cos(yaw);
}

// ---------------------------------------------------------------- reference: the game's own build of this fighter
const ref = await io.read(BASE);
const refSkinNode = ref.getRoot().listNodes().find((n) => n.getSkin() && n.getMesh());
const RP = [], RW = [];
for (const prim of refSkinNode.getMesh().listPrimitives()) {
  const name = prim.getMaterial()?.getName();
  if (name === 'eyes' || name === 'lashes') continue;
  const pos = prim.getAttribute('POSITION'), j = prim.getAttribute('JOINTS_0'), w = prim.getAttribute('WEIGHTS_0');
  for (let i = 0; i < pos.getCount(); i++) {
    RP.push(pos.getElement(i, []));
    const jj = j.getElement(i, []), ww = w.getElement(i, []);
    RW.push(jj.map((b, k) => [b, ww[k]]).filter(([, x]) => x > 0));
  }
}
const bounds = (P) => {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of P) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  return { lo, hi };
};
const rb = bounds(RP);
const all = parts.flatMap((p) => p.P);
const ib = bounds(all);
const targetH = +opt('height', rb.hi[1] - rb.lo[1]);
const s = targetH / (ib.hi[1] - ib.lo[1]);
const icx = (ib.lo[0] + ib.hi[0]) / 2, icz = (ib.lo[2] + ib.hi[2]) / 2;
const rcx = (rb.lo[0] + rb.hi[0]) / 2, rcz = (rb.lo[2] + rb.hi[2]) / 2;
for (const p of parts) for (const v of p.P) {
  v[0] = (v[0] - icx) * s + rcx;
  v[1] = (v[1] - ib.lo[1]) * s;
  v[2] = (v[2] - icz) * s + rcz;
}
// match arm span: T-pose arms of different length are stretched along X onto the reference
const span = (P) => {
  const b = bounds(P);
  return [b.lo[0], b.hi[0]];
};
const [ilx, ihx] = span(all), [rlx, rhx] = span(RP);
const sx = (rhx - rlx) / (ihx - ilx);
console.log(`scale ${s.toFixed(4)}  arm-span ratio ${sx.toFixed(3)}  height ${targetH.toFixed(3)} m`);

// ---------------------------------------------------------------- weight transfer (k nearest reference points)
const CELL = 0.04;
const grid = new Map();
const key = (x, y, z) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
RP.forEach((p, i) => {
  const k = key(...p);
  if (!grid.has(k)) grid.set(k, []);
  grid.get(k).push(i);
});
function nearest(p, k = 6) {
  // the search happens in "reference space": stretch X so arm lengths line up
  const q = [rcx + (p[0] - rcx) * sx, p[1], p[2]];
  for (let r = 1; r < 12; r++) {
    const found = [];
    const [gx, gy, gz] = q.map((x) => Math.floor(x / CELL));
    for (let x = gx - r; x <= gx + r; x++) for (let y = gy - r; y <= gy + r; y++) for (let z = gz - r; z <= gz + r; z++) {
      const l = grid.get(`${x},${y},${z}`);
      if (l) for (const i of l) found.push([i, (RP[i][0] - q[0]) ** 2 + (RP[i][1] - q[1]) ** 2 + (RP[i][2] - q[2]) ** 2]);
    }
    if (found.length >= k) return found.sort((a, b) => a[1] - b[1]).slice(0, k);
  }
  return [[0, 1]];
}
// --cloth: long coats and skirts should not be dragged around by a kicking leg. Leg-weighted vertices that sit
// well away from the leg's own centre line hand part of their weight to the pelvis.
const CLOTH = process.argv.includes('--cloth');
const joints = refSkinNode.getSkin().listJoints();
const jIdx = (n) => joints.findIndex((j) => j.getName() === n);
const jPos = (n) => { const m = worldOf(joints[jIdx(n)]); return [m[12], m[13], m[14]]; };
const LEGS = ['l', 'r'].map((side) => ({
  bones: new Set(['thigh', 'calf', 'foot', 'ball'].map((b) => jIdx(`${b}_${side}`))),
  line: ['thigh', 'calf', 'foot'].map((b) => jPos(`${b}_${side}`)),
}));
const PELVIS = jIdx('pelvis');
function legAxisAt(leg, y) {
  const [a, b, c] = leg.line;
  const [p, q] = y > b[1] ? [a, b] : [b, c];
  const t = Math.min(1, Math.max(0, (y - p[1]) / ((q[1] - p[1]) || 1e-6)));
  return [p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t, p === a ? 0.085 - 0.02 * t : 0.065 - 0.015 * t];
}
function clothify(p, top) {
  if (!CLOTH || PELVIS < 0) return top;
  const q = [rcx + (p[0] - rcx) * sx, p[1], p[2]];
  let legW = 0, over = 0;
  for (const [b, w] of top) for (const leg of LEGS) if (leg.bones.has(b)) {
    const [ax, az, rad] = legAxisAt(leg, q[1]);
    const r = Math.hypot(q[0] - ax, q[2] - az);
    legW += w;
    over = Math.max(over, Math.min(0.85, Math.max(0, (r - rad - 0.02) / 0.15)));
  }
  if (!legW || !over) return top;
  const move = legW * over;
  const res = top.map(([b, w]) => [b, LEGS.some((l) => l.bones.has(b)) ? w * (1 - over) : w]);
  const pe = res.find(([b]) => b === PELVIS);
  if (pe) pe[1] += move;
  else res.push([PELVIS, move]);
  return res.sort((a, b) => b[1] - a[1]).slice(0, 4);
}
function weightsFor(p) {
  const acc = new Map();
  for (const [i, d2] of nearest(p)) {
    const w = 1 / (Math.sqrt(d2) + 0.005);
    for (const [b, x] of RW[i]) acc.set(b, (acc.get(b) ?? 0) + x * w);
  }
  if (CLOTH) {
    const t0 = [...acc].reduce((a, x) => a + x[1], 0) || 1;
    const top = clothify(p, [...acc].map(([b, x]) => [b, x / t0]).sort((a, b) => b[1] - a[1]).slice(0, 6));
    const t = top.reduce((a, x) => a + x[1], 0) || 1;
    return top.map(([b, x]) => [b, x / t]);
  }
  const top = [...acc].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const t = top.reduce((a, x) => a + x[1], 0) || 1;
  return top.map(([b, x]) => [b, x / t]);
}

// ---------------------------------------------------------------- write: reference skeleton + imported mesh
const out = ref; // reuse the skeleton, skin and inverse bind matrices
const buffer = out.getRoot().listBuffers()[0];
const mesh = refSkinNode.getMesh();
for (const prim of mesh.listPrimitives()) {
  const keep = prim.getMaterial()?.getName() === 'eyes' && process.argv.includes('--keep-eyes');
  if (!keep) prim.dispose();
}
for (const m of out.getRoot().listMaterials()) if (!mesh.listPrimitives().some((p) => p.getMaterial() === m)) m.dispose();
for (const t of out.getRoot().listTextures()) if (!t.listParents().some((p) => p.propertyType === 'Material')) t.dispose();

// Textures: box-downsample to <= max px and store as JPEG (alpha kept as PNG) so the browser download stays small.
function shrinkImage(bytes, mime, max) {
  let d;
  try {
    if (mime === 'image/png') { const p = PNG.sync.read(Buffer.from(bytes)); d = { width: p.width, height: p.height, data: p.data }; }
    else if (mime === 'image/jpeg') d = jpeg.decode(Buffer.from(bytes), { useTArray: true, maxMemoryUsageInMB: 2048 });
  } catch { d = null; }
  if (!d) return [bytes, mime];
  let f = 1;
  while (Math.max(d.width, d.height) / f > max) f *= 2;
  const w = Math.floor(d.width / f), h = Math.floor(d.height / f);
  const o = Buffer.alloc(w * h * 4);
  let alpha = false;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 4; c++) {
    let sum = 0;
    for (let yy = 0; yy < f; yy++) for (let xx = 0; xx < f; xx++) sum += d.data[((y * f + yy) * d.width + x * f + xx) * 4 + c];
    const v = Math.round(sum / (f * f));
    o[(y * w + x) * 4 + c] = v;
    if (c === 3 && v < 250) alpha = true;
  }
  if (alpha) { const p = new PNG({ width: w, height: h }); o.copy(p.data); return [new Uint8Array(PNG.sync.write(p)), 'image/png']; }
  return [new Uint8Array(jpeg.encode({ width: w, height: h, data: o }, 88).data), 'image/jpeg'];
}
const texCache = new Map();
const copyTex = (t) => {
  if (!t) return null;
  if (texCache.has(t)) return texCache.get(t);
  const [img, mime] = shrinkImage(t.getImage(), t.getMimeType(), +opt('tex', 1024));
  const c = out.createTexture(t.getName() || 'tex').setImage(img).setMimeType(mime);
  texCache.set(t, c);
  return c;
};
const matCache = new Map();
const materials = [];
parts.forEach((p, k) => {
  let mat = matCache.get(p.material);
  if (!mat) {
    const m = p.material;
    const name = parts.length > 1 && matCache.size ? `model${matCache.size + 1}` : 'model';
    mat = out.createMaterial(name);
    if (m) {
      mat.setBaseColorFactor(m.getBaseColorFactor()).setRoughnessFactor(m.getRoughnessFactor()).setMetallicFactor(m.getMetallicFactor());
      mat.setBaseColorTexture(copyTex(m.getBaseColorTexture()));
      mat.setNormalTexture(copyTex(m.getNormalTexture()));
      mat.setMetallicRoughnessTexture(copyTex(m.getMetallicRoughnessTexture()));
      mat.setEmissiveTexture(copyTex(m.getEmissiveTexture()));
      mat.setDoubleSided(m.getDoubleSided());
    }
    matCache.set(p.material, mat);
    materials.push(name);
  }
  const n = p.P.length;
  const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const jnt = new Uint8Array(n * 4), wgt = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    pos.set(p.P[i], i * 3);
    nrm.set(p.N[i], i * 3);
    uv.set(p.UV[i], i * 2);
    weightsFor(p.P[i]).forEach(([b, w], j) => {
      jnt[i * 4 + j] = b;
      wgt[i * 4 + j] = w;
    });
  }
  const idx = n > 65535 ? new Uint32Array(p.tris) : new Uint16Array(p.tris);
  const prim = out.createPrimitive()
    .setAttribute('POSITION', out.createAccessor().setType('VEC3').setArray(pos).setBuffer(buffer))
    .setAttribute('NORMAL', out.createAccessor().setType('VEC3').setArray(nrm).setBuffer(buffer))
    .setAttribute('TEXCOORD_0', out.createAccessor().setType('VEC2').setArray(uv).setBuffer(buffer))
    .setAttribute('JOINTS_0', out.createAccessor().setType('VEC4').setArray(jnt).setBuffer(buffer))
    .setAttribute('WEIGHTS_0', out.createAccessor().setType('VEC4').setArray(wgt).setBuffer(buffer))
    .setIndices(out.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buffer))
    .setMaterial(mat);
  mesh.addPrimitive(prim);
  console.log(`  part ${k}: ${n} verts, ${p.tris.length / 3} tris`);
});
for (const a of out.getRoot().listAccessors()) if (!a.listParents().some((p) => p.propertyType !== 'Root')) a.dispose();

const glb = await io.writeBinary(out);
fs.writeFileSync(OUT, glb);
if (DRY) process.exit(0);
const manPath = path.join(ROOT, 'src/data/characterModels.generated.json');
const man = JSON.parse(fs.readFileSync(manPath, 'utf8'));
// A brand-new id (a stand-in getting its own body) takes its rig data from the fighter whose build it was fitted on: --like=<id>.
const like = opt('like', '');
const e = man.characters[id] ?? (like && man.characters[like] ? { ...man.characters[like], url: `assets/characters/${id}.glb` } : {});
if (!e.url) console.warn(`warning: ${id} has no manifest entry; pass --like=<fighter id> to copy one`);
man.characters[id] = { ...e, height: +targetH.toFixed(3), materials: [...materials, ...(process.argv.includes('--keep-eyes') ? ['eyes'] : [])], bytes: glb.byteLength,
  imported: { source: opt('source', path.basename(input)), file: path.basename(input) } };
fs.writeFileSync(manPath, JSON.stringify(man, null, 1) + '\n');
console.log(`wrote ${path.relative(ROOT, OUT)} (${(glb.byteLength / 1048576).toFixed(1)} MB)`);
