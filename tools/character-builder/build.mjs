// Rhythm & Rage character builder.
//
// Builds realistic ORIGINAL fighter models from CC0 sources:
//   * MakeHuman / MPFB2 base mesh, macro + shape targets, "game_engine" skeleton weights, region layers
//   * MakeHuman high-poly eyes
//   * Mesh2Motion human skeleton + animation clips
// and writes:
//   public/assets/characters/<id>.glb        skinned, textured body + outfit + hair (T-pose bind)
//   public/assets/characters/<id>_skin.jpg   (embedded; also written for inspection when --debug)
//   public/assets/animations/fighter-anims.glb  shared animation clips on the common skeleton
//   src/data/characterModels.generated.json  clip timing metadata used by the renderer
//
// Run: tools/character-builder/fetch-sources.sh && node tools/character-builder/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';
import { v3, quat, matFromRT, invRigid } from './math.mjs';
import { CHARACTERS, CLIPS } from './characters.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const CACHE = path.join(HERE, '.cache');
const MPFB = path.join(CACHE, 'mpfb2/src/mpfb/data');
const MH = path.join(CACHE, 'makehuman/makehuman/data');
const M2M = path.join(CACHE, 'mesh2motion/static/assets/human');
const OUT_CHAR = path.join(ROOT, 'public/assets/characters');
const OUT_ANIM = path.join(ROOT, 'public/assets/animations');
const DEBUG = process.argv.includes('--debug');
const ONLY = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const TEX = 2048;

await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });

// ------------------------------------------------------------------ loaders

function loadObj(file) {
  const V = [], VT = [], F = [];
  let g = '';
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (line.startsWith('v ')) V.push(line.split(/\s+/).slice(1, 4).map(Number));
    else if (line.startsWith('vt ')) VT.push(line.split(/\s+/).slice(1, 3).map(Number));
    else if (line.startsWith('g ')) g = line.slice(2).trim();
    else if (line.startsWith('f ')) {
      const parts = line.trim().split(/\s+/).slice(1).map((p) => p.split('/'));
      F.push({ v: parts.map((p) => +p[0] - 1), t: parts.map((p) => (p[1] ? +p[1] - 1 : -1)), g });
    }
  }
  return { V, VT, F };
}

const targetCache = new Map();
function loadTarget(rel) {
  if (targetCache.has(rel)) return targetCache.get(rel);
  const file = path.join(MPFB, 'targets', rel + '.target.gz');
  if (!fs.existsSync(file)) {
    targetCache.set(rel, null);
    return null;
  }
  const out = [];
  for (const line of zlib.gunzipSync(fs.readFileSync(file)).toString('utf8').split('\n')) {
    const p = line.trim().split(/\s+/);
    if (p.length === 4 && !line.startsWith('#')) out.push([+p[0], +p[1], +p[2], +p[3]]);
  }
  targetCache.set(rel, out);
  return out;
}

function groupVerts(groups, name) {
  const out = [];
  for (const it of groups[name]) {
    if (Array.isArray(it)) for (let i = it[0]; i <= it[1]; i++) out.push(i);
    else out.push(it);
  }
  return out;
}

function uvLayerFaces(name) {
  const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(MPFB, 'uv_layers', name + '.json.gz'))).toString('utf8'));
  return new Set(Object.keys(d).map(Number));
}

// ------------------------------------------------------------------ macro targets (MakeHuman rules)

function split(v, lo, avg, hi) {
  if (v < 0.5) return [[lo, 1 - v / 0.5], [avg, v / 0.5]];
  return [[avg, 1 - (v - 0.5) / 0.5], [hi, (v - 0.5) / 0.5]];
}

function macroTargets(m) {
  const out = [];
  const genders = [['female', 1 - m.gender], ['male', m.gender]].filter((g) => g[1] > 1e-4);
  const muscles = split(m.muscle, 'minmuscle', 'averagemuscle', 'maxmuscle').filter((x) => x[1] > 1e-4);
  const weights = split(m.weight, 'minweight', 'averageweight', 'maxweight').filter((x) => x[1] > 1e-4);
  for (const [g, gw] of genders) {
    for (const race of ['african', 'asian', 'caucasian']) if (m[race] > 0) out.push([`macrodetails/${race}-${g}-young`, gw * m[race]]);
    for (const [mu, mw] of muscles) {
      for (const [we, ww] of weights) {
        const base = gw * mw * ww;
        out.push([`macrodetails/universal-${g}-young-${mu}-${we}`, base]);
        if (m.height !== undefined && Math.abs(m.height - 0.5) > 1e-3) {
          const h = m.height > 0.5 ? 'maxheight' : 'minheight';
          out.push([`macrodetails/height/${g}-young-${mu}-${we}-${h}`, base * Math.abs(m.height - 0.5) * 2]);
        }
        if (m.proportions !== undefined && m.proportions > 0.5) {
          out.push([`macrodetails/proportions/${g}-young-${mu}-${we}-idealproportions`, base * (m.proportions - 0.5) * 2]);
        }
        if (g === 'female' && (m.cupsize !== undefined || m.firmness !== undefined)) {
          for (const [cup, cw] of split(m.cupsize ?? 0.5, 'mincup', 'averagecup', 'maxcup')) {
            for (const [fi, fw] of split(m.firmness ?? 0.5, 'minfirmness', 'averagefirmness', 'maxfirmness')) {
              if (cup === 'averagecup' && fi === 'averagefirmness') continue;
              if (cw * fw < 1e-4) continue;
              out.push([`breast/${g}-young-${mu}-${we}-${cup}-${fi}`, base * cw * fw]);
            }
          }
        }
      }
    }
  }
  return out;
}

function applyTargets(V, list) {
  const P = V.map((p) => p.slice());
  for (const [rel, w] of list) {
    const t = loadTarget(rel);
    if (!t) {
      console.warn('  (missing target, skipped)', rel);
      continue;
    }
    for (const [i, dx, dy, dz] of t) {
      P[i][0] += dx * w;
      P[i][1] += dy * w;
      P[i][2] += dz * w;
    }
  }
  return P;
}

// ------------------------------------------------------------------ source skeleton + clips (Mesh2Motion)

async function loadSourceSkeleton() {
  const doc = await io.read(path.join(M2M, 'model.glb'));
  const bones = {};
  for (const n of doc.getRoot().listNodes()) {
    const name = n.getName();
    const parent = n.getParentNode()?.getName() ?? null;
    const w = n.getWorldMatrix();
    bones[name] = {
      name, parent,
      localR: n.getRotation().slice(), localT: n.getTranslation().slice(),
      worldR: quat.fromMat(w), worldP: [w[12], w[13], w[14]],
    };
  }
  return bones;
}

function sampleChannel(times, values, comps, t) {
  const n = times.length;
  if (t <= times[0]) return values.slice(0, comps);
  if (t >= times[n - 1]) return values.slice((n - 1) * comps, n * comps);
  let i = 1;
  while (times[i] < t) i++;
  const a = (t - times[i - 1]) / (times[i] - times[i - 1]);
  const A = values.slice((i - 1) * comps, i * comps);
  const B = values.slice(i * comps, (i + 1) * comps);
  return comps === 4 ? quat.slerp(A, B, a) : v3.lerp(A, B, a);
}

async function loadSourceClip(file) {
  const doc = await io.read(path.join(M2M, 'animations', file + '.glb'));
  const anim = doc.getRoot().listAnimations()[0];
  const ch = {};
  let dur = 0;
  for (const c of anim.listChannels()) {
    const name = c.getTargetNode().getName();
    const s = c.getSampler();
    const times = Array.from(s.getInput().getArray());
    const vals = Array.from(s.getOutput().getArray());
    dur = Math.max(dur, times[times.length - 1]);
    ch[name] ??= {};
    ch[name][c.getTargetPath()] = { times, vals };
  }
  return { ch, dur };
}

const LOWER = new Set(['pelvis', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']);

// ------------------------------------------------------------------ geometry helpers

function triangulate(faces) {
  const tris = [];
  for (const f of faces) {
    for (let k = 1; k + 1 < f.v.length; k++) tris.push([[f.v[0], f.v[k], f.v[k + 1]], [f.t[0], f.t[k], f.t[k + 1]]]);
  }
  return tris;
}

function vertexNormals(P, tris, count) {
  const N = Array.from({ length: count }, () => [0, 0, 0]);
  for (const [[a, b, c]] of tris) {
    const n = v3.cross(v3.sub(P[b], P[a]), v3.sub(P[c], P[a]));
    for (const i of [a, b, c]) {
      N[i][0] += n[0];
      N[i][1] += n[1];
      N[i][2] += n[2];
    }
  }
  return N.map((n) => v3.norm(n));
}

// ------------------------------------------------------------------ texture painting

function hexNoise(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 982451653) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h ^= h >>> 16;
  return ((h >>> 0) % 10000) / 10000;
}
function valueNoise(x, y, cell, seed) {
  const gx = Math.floor(x / cell), gy = Math.floor(y / cell);
  const fx = x / cell - gx, fy = y / cell - gy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hexNoise(gx, gy, seed), b = hexNoise(gx + 1, gy, seed), c = hexNoise(gx, gy + 1, seed), d = hexNoise(gx + 1, gy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

/** Rasterises per-vertex colours into UV space and adds subtle skin mottling. */
function paintSkin(tris, UV, vcol, base) {
  const W = TEX, H = TEX;
  const buf = new Float32Array(W * H * 3);
  const filled = new Uint8Array(W * H);
  for (const [, [ta, tb, tc], [ca, cb, cc]] of tris) {
    const A = UV[ta], B = UV[tb], C = UV[tc];
    const ax = A[0] * W, ay = (1 - A[1]) * H, bx = B[0] * W, by = (1 - B[1]) * H, cx = C[0] * W, cy = (1 - C[1]) * H;
    const minx = Math.max(0, Math.floor(Math.min(ax, bx, cx)) - 1), maxx = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)) + 1);
    const miny = Math.max(0, Math.floor(Math.min(ay, by, cy)) - 1), maxy = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)) + 1);
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-9) continue;
    for (let y = miny; y <= maxy; y++) {
      for (let x = minx; x <= maxx; x++) {
        const px = x + 0.5, py = y + 0.5;
        let w1 = ((by - cy) * (px - cx) + (cx - bx) * (py - cy)) / den;
        let w2 = ((cy - ay) * (px - cx) + (ax - cx) * (py - cy)) / den;
        let w3 = 1 - w1 - w2;
        const e = -0.02; // slight overdraw to close seams
        if (w1 < e || w2 < e || w3 < e) continue;
        w1 = Math.max(0, w1); w2 = Math.max(0, w2); w3 = Math.max(0, w3);
        const s = w1 + w2 + w3;
        const o = (y * W + x) * 3;
        for (let k = 0; k < 3; k++) buf[o + k] = (vcol[ca][k] * w1 + vcol[cb][k] * w2 + vcol[cc][k] * w3) / s;
        filled[y * W + x] = 1;
      }
    }
  }
  const img = Buffer.alloc(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const c = filled[i] ? [buf[i * 3], buf[i * 3 + 1], buf[i * 3 + 2]] : base;
      // mottling: broad blotches + fine pores, mostly in value, a touch of red
      const broad = valueNoise(x, y, 48, 7) - 0.5;
      const mid = valueNoise(x, y, 9, 3) - 0.5;
      const fine = hexNoise(x, y, 11) - 0.5;
      const m = 1 + broad * 0.07 + mid * 0.05 + fine * 0.03;
      const red = 1 + broad * 0.03;
      const lin = [c[0] * m * red, c[1] * m, c[2] * m];
      for (let k = 0; k < 3; k++) img[i * 4 + k] = Math.max(0, Math.min(255, Math.round(Math.pow(Math.max(0, lin[k]), 1 / 2.2) * 255)));
      img[i * 4 + 3] = 255;
    }
  }
  return jpeg.encode({ data: img, width: W, height: H }, 86).data;
}

/** Tight-coil hair albedo + normal map over the whole UV atlas (only the scalp island is used). */
function paintHair(color, seed) {
  const W = 1024, H = 1024;
  const h = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const coil = valueNoise(x, y, 2.2, seed) * 0.55 + valueNoise(x, y, 4.5, seed + 1) * 0.3 + valueNoise(x, y, 14, seed + 2) * 0.15;
    h[y * W + x] = coil;
  }
  const alb = Buffer.alloc(W * H * 4);
  const nrm = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    const v = h[i];
    const sheen = Math.pow(Math.max(0, v - 0.55) / 0.45, 2) * 0.6;
    const k = 0.55 + v * 0.7;
    for (let c = 0; c < 3; c++) alb[i * 4 + c] = Math.max(0, Math.min(255, Math.round(Math.pow(color[c] * k + sheen * 0.03, 1 / 2.2) * 255)));
    alb[i * 4 + 3] = 255;
    const hx = h[y * W + ((x + 1) % W)] - h[y * W + ((x + W - 1) % W)];
    const hy = h[((y + 1) % H) * W + x] - h[((y + H - 1) % H) * W + x];
    const n = v3.norm([-hx * 3.5, -hy * 3.5, 1]);
    nrm.data[i * 4] = Math.round((n[0] * 0.5 + 0.5) * 255);
    nrm.data[i * 4 + 1] = Math.round((n[1] * 0.5 + 0.5) * 255);
    nrm.data[i * 4 + 2] = Math.round((n[2] * 0.5 + 0.5) * 255);
    nrm.data[i * 4 + 3] = 255;
  }
  return { albedo: jpeg.encode({ data: alb, width: W, height: H }, 85).data, normal: jpeg.encode({ data: nrm.data, width: W, height: H }, 90).data };
}

// ------------------------------------------------------------------ the builder

const BONE_DIR_CHILD = {
  pelvis: 'spine_01', spine_01: 'spine_02', spine_02: 'spine_03', spine_03: 'neck_01', neck_01: 'head',
  clavicle_l: 'upperarm_l', upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', hand_l: 'middle_01_l',
  clavicle_r: 'upperarm_r', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r', hand_r: 'middle_01_r',
  thigh_l: 'calf_l', calf_l: 'foot_l', foot_l: 'ball_l', thigh_r: 'calf_r', calf_r: 'foot_r', foot_r: 'ball_r',
};

async function main() {
  console.log('Loading CC0 sources from', CACHE);
  const obj = loadObj(path.join(MPFB, '3dobjs/base.obj'));
  const groups = JSON.parse(fs.readFileSync(path.join(MPFB, 'mesh_metadata/basemesh_vertex_groups.json'), 'utf8'));
  const rig = JSON.parse(fs.readFileSync(path.join(MPFB, 'rigs/standard/rig.game_engine.json'), 'utf8'));
  const wjson = JSON.parse(fs.readFileSync(path.join(MPFB, 'rigs/standard/weights.game_engine.json'), 'utf8')).weights;
  const src = await loadSourceSkeleton();

  const boneNames = Object.keys(rig).map((b) => (b === 'Root' ? 'root' : b));
  const rigOf = (b) => rig[b === 'root' ? 'Root' : b];
  // parents before children
  const order = [];
  const visit = (b) => {
    if (order.includes(b)) return;
    const p = rigOf(b).parent;
    if (p) visit(p === 'Root' ? 'root' : p);
    order.push(b);
  };
  boneNames.forEach(visit);
  const parentOf = (b) => {
    const p = rigOf(b).parent;
    return p ? (p === 'Root' ? 'root' : p) : null;
  };
  for (const b of order) if (!src[b]) throw new Error('source skeleton lacks bone ' + b);

  // per-vertex skin weights (top 4)
  const nV = obj.V.length;
  const vw = Array.from({ length: nV }, () => []);
  for (const [bn, list] of Object.entries(wjson)) {
    const bi = order.indexOf(bn === 'Root' ? 'root' : bn);
    if (bi < 0) continue;
    for (const [vi, w] of list) vw[vi].push([bi, w]);
  }
  for (const l of vw) {
    l.sort((a, b) => b[1] - a[1]);
    l.length = Math.min(l.length, 4);
    const s = l.reduce((a, x) => a + x[1], 0) || 1;
    for (const x of l) x[1] /= s;
  }
  const wOf = (vi, names) => {
    let s = 0;
    for (const [bi, w] of vw[vi]) if (names.includes(order[bi])) s += w;
    return s;
  };

  const bodyFaces = obj.F.map((f, i) => ({ ...f, idx: i })).filter((f) => f.g === 'body');
  const lipsFaces = uvLayerFaces('lips_solid');
  const lidFaces = uvLayerFaces('eyelids_solid');
  const scalpFaces = uvLayerFaces('scalp_solid');

  const manifest = { generatedBy: 'tools/character-builder/build.mjs', characters: {}, clips: {} };

  for (const [id, spec] of Object.entries(CHARACTERS)) {
    if (ONLY && ONLY !== id) continue;
    console.log(`\n== ${spec.label}`);
    const tlist = [...macroTargets(spec.macro), ...Object.entries(spec.shape)];
    const P0 = applyTargets(obj.V, tlist);

    // joints from cube centres
    const cube = (name) => {
      const vs = groupVerts(groups, name);
      const s = [0, 0, 0];
      for (const i of vs) {
        s[0] += P0[i][0]; s[1] += P0[i][1]; s[2] += P0[i][2];
      }
      return v3.scale(s, 1 / vs.length);
    };
    const J = {};
    for (const b of order) {
      const r = rigOf(b);
      const head = r.head.strategy === 'CUBE' ? cube(r.head.cube_name) : [0, 0, 0];
      const tail = r.tail.strategy === 'CUBE' ? cube(r.tail.cube_name) : v3.add(head, [0, 1, 0]);
      J[b] = { head, tail };
    }
    J.root.head = cube('joint-ground');
    J.root.tail = v3.add(J.root.head, [0, 1, 0]);

    // ---------------- outfit regions (rest pose, decimetres)
    const y = (b, which = 'head') => J[b][which][1];
    const waistY = y('spine_01') + 0.35;
    const hipY = y('thigh_l') - 0.55;
    const kneeY = y('calf_l');
    const ankleY = y('foot_l');
    const neckY = y('neck_01') - 0.15;
    const chestFrontZ = J.spine_03.head[2];
    // half-width of the open jacket front at height y (null = closed there)
    const openHalf = (L, yy) => {
      const from = L.openFrom === 'waist' ? waistY + 0.3 : hipY - 0.5;
      if (yy < from) return null;
      return L.openFront * 0.35 + Math.max(0, yy - from) * (L.openFrom === 'waist' ? 0.16 : 0.07);
    };
    const ARM = ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'clavicle_l', 'clavicle_r'];
    const FORE = ['lowerarm_l', 'lowerarm_r'];
    const HAND = order.filter((b) => /^(hand|thumb|index|middle|ring|pinky)_/.test(b));
    const HEADN = ['neck_01', 'head'];
    const LEG = ['thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'pelvis'];
    const FOOT = ['foot_l', 'foot_r', 'ball_l', 'ball_r'];

    const region = {
      torso: (vi, L) => {
        const p = P0[vi];
        if (wOf(vi, HEADN) > 0.35 || p[1] > neckY) return false;
        if (wOf(vi, HAND) > 0.15) return false;
        const armW = wOf(vi, ['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r']);
        if (L.sleeves === 'none' && armW > 0.45) return false;
        if (L.sleeves === 'short' && wOf(vi, FORE) > 0.3) return false;
        const bottom = L.bottom === 'hip' ? hipY : typeof L.bottom === 'number' ? waistY + L.bottom : waistY - 0.6;
        if (p[1] < bottom && armW < 0.5) return false;
        if (L.openFront && armW < 0.3) {
          const half = openHalf(L, p[1]);
          if (half !== null && p[2] > chestFrontZ - 0.2 && Math.abs(p[0]) < half) return false;
        }
        return true;
      },
      legs: (vi) => {
        const p = P0[vi];
        if (p[1] > waistY || p[1] < ankleY + 0.15) return false;
        if (wOf(vi, ARM) + wOf(vi, HAND) > 0.2) return false;
        return wOf(vi, [...LEG, 'spine_01']) > 0.5;
      },
      belt: (vi) => {
        const p = P0[vi];
        return p[1] < waistY && p[1] > waistY - 0.45 && wOf(vi, ARM) + wOf(vi, HAND) < 0.1;
      },
      feet: () => false,
      boots: (vi, L) => {
        const p = P0[vi];
        if (L.high) return p[1] < kneeY + L.high && p[1] > ankleY - 0.1 && wOf(vi, ['thigh_l', 'thigh_r', 'calf_l', 'calf_r', ...FOOT]) > 0.5 && wOf(vi, ['pelvis', 'spine_01']) < 0.3;
        return p[1] < kneeY - 0.3 && p[1] > ankleY - 0.1 && wOf(vi, ['calf_l', 'calf_r', ...FOOT]) > 0.5;
      },
      // gloves; `fingerless` leaves the outer finger joints bare
      hands: (vi, L) => {
        if (wOf(vi, HAND) < 0.45) return false;
        if (L.fingerless && wOf(vi, HAND.filter((b) => /_0[23]_/.test(b))) > 0.25) return false;
        return true;
      },
    };

    // ---------------- build vertex/face lists of every part
    const parts = []; // {name, P:[], N?, UV:[], W:[], tris:[[a,b,c]]}
    const covered = new Uint8Array(nV);
    const layerOf = [];
    for (const L of spec.outfit) {
      if (L.region === 'coatTail') continue;
      const test = region[L.region];
      const inL = new Uint8Array(nV);
      for (const f of bodyFaces) for (const vi of f.v) if (!inL[vi] && test(vi, L)) inL[vi] = 1;
      // a face belongs to the layer if every vertex is inside
      const faces = bodyFaces.filter((f) => f.v.every((vi) => inL[vi]));
      layerOf.push({ L, inL, faces });
      for (const f of faces) for (const vi of f.v) covered[vi] = 1;
    }
    // body normals (rest)
    const bodyTris = triangulate(bodyFaces);
    const N0 = vertexNormals(P0, bodyTris, nV);

    // neighbour map for "deep covered"
    const nbr = Array.from({ length: nV }, () => new Set());
    for (const f of bodyFaces) for (let k = 0; k < f.v.length; k++) {
      const a = f.v[k], b = f.v[(k + 1) % f.v.length];
      nbr[a].add(b); nbr[b].add(a);
    }
    const deep = new Uint8Array(nV);
    for (let i = 0; i < nV; i++) if (covered[i] && [...nbr[i]].every((j) => covered[j])) deep[i] = 1;

    // ---- skin (body) part with painted texture
    if (spec.outfit.some((l) => l.region === 'feet' || l.region === 'boots')) {
      // bare feet are hidden inside the lofted shoes built further down
      for (let i = 0; i < 13380; i++) {
        if (P0[i][1] < ankleY + 0.05 && wOf(i, ['foot_l', 'ball_l', 'foot_r', 'ball_r', 'calf_l', 'calf_r']) > 0.5) deep[i] = 1;
      }
    }
    const visibleBody = bodyFaces.filter((f) => !f.v.every((vi) => deep[vi]));
    const skin = spec.skin;
    const lin = (c) => c; // tones are given in linear space
    const vcol = Array.from({ length: nV }, () => lin(skin.tone).slice());
    const lipV = new Set(), lidV = new Set();
    for (const f of bodyFaces) {
      if (lipsFaces.has(f.idx)) f.v.forEach((v) => lipV.add(v));
      if (lidFaces.has(f.idx)) f.v.forEach((v) => lidV.add(v));
    }
    const eyeL = cube('joint-l-eye'), eyeR = cube('joint-r-eye');
    const mouth = cube('joint-mouth');
    for (let i = 0; i < 13380; i++) {
      const p = P0[i];
      let c = vcol[i];
      if (lipV.has(i)) c = v3.lerp(c, skin.lips, 0.75);
      if (lidV.has(i)) c = v3.scale(c, 0.9);
      // eyebrows: an arch above each eye on the front of the face
      for (const e of [eyeL, eyeR]) {
        const dx = Math.abs(p[0]) - Math.abs(e[0]) + 0.05;
        const arch = 0.28 - 0.05 * dx * dx;
        const dy = p[1] - (e[1] + arch);
        if (p[2] > e[2] - 0.35 && Math.abs(dx) < 0.48 && Math.sign(p[0]) === Math.sign(e[0])) {
          const thick = 0.075 * (1 - Math.max(0, dx) * 1.1);
          const s = Math.max(0, 1 - Math.abs(dy) / Math.max(0.02, thick)) * skin.browStrength;
          if (s > 0) c = v3.lerp(c, skin.brow, Math.min(1, s * 1.4));
        }
      }
      // short trimmed beard / moustache (Phantom only)
      if (skin.beard > 0 && wOf(i, ['head']) > 0.5 && p[2] > 0.0) {
        const below = mouth[1] + 0.32 - p[1]; // from just under the nose downward
        const jaw = p[1] > mouth[1] - 0.9;
        const nearMouth = Math.hypot(p[0] - mouth[0], p[1] - mouth[1]) < 0.17 && p[2] > mouth[2] - 0.15;
        if (below > 0 && jaw && !lipV.has(i) && !nearMouth) {
          const side = Math.abs(p[0]) > 0.62 ? Math.max(0, 1 - (Math.abs(p[0]) - 0.62) / 0.12) : 1;
          const up = p[1] > mouth[1] + 0.05 && Math.abs(p[0]) > 0.3 ? 0 : 1; // keep cheeks clean above the moustache line
          c = v3.lerp(c, skin.brow, skin.beard * side * up * 0.85);
        }
      }
      vcol[i] = c;
    }
    const skinTris = triangulate(visibleBody).map(([v, t]) => [v, t, t.map((_, k) => v[k])]);
    const skinTex = paintSkin(skinTris.map(([v, t]) => [v, t, v]), obj.VT, vcol, skin.tone);
    if (DEBUG) fs.writeFileSync(path.join(HERE, `.cache/${id}_skin.jpg`), skinTex);

    const mkPart = (name) => {
      const p = { name, P: [], N: [], UV: [], W: [], tris: [], key: new Map() };
      parts.push(p);
      return p;
    };
    const pushVert = (part, key, pos, nrm, uv, w) => {
      if (key !== null && part.key.has(key)) return part.key.get(key);
      const i = part.P.length;
      part.P.push(pos); part.N.push(nrm); part.UV.push(uv); part.W.push(w);
      if (key !== null) part.key.set(key, i);
      return i;
    };
    const skinPart = mkPart('skin');
    for (const f of visibleBody) {
      const ids = f.v.map((vi, k) => pushVert(skinPart, vi + ':' + f.t[k], P0[vi], N0[vi], obj.VT[f.t[k]], vw[vi]));
      for (let k = 1; k + 1 < ids.length; k++) skinPart.tris.push([ids[0], ids[k], ids[k + 1]]);
    }

    // ---- clothing shells
    const shell = (L, faces) => {
      const name = L.name, offset = L.offset;
      const part = parts.find((p) => p.name === name) ?? mkPart(name);
      const base = part.P.length;
      const local = new Map();
      const vtx = (vi, t) => {
        if (local.has(vi)) return local.get(vi);
        const i = pushVert(part, null, v3.add(P0[vi], v3.scale(N0[vi], offset)), N0[vi], obj.VT[t] ?? [0, 0], vw[vi]);
        local.set(vi, i);
        return i;
      };
      const edgeCount = new Map();
      const adj = new Map();
      for (const f of faces) {
        const ids = f.v.map((vi, k) => vtx(vi, f.t[k]));
        for (let k = 1; k + 1 < ids.length; k++) part.tris.push([ids[0], ids[k], ids[k + 1]]);
        for (let k = 0; k < f.v.length; k++) {
          const a = f.v[k], b = f.v[(k + 1) % f.v.length];
          const ek = a < b ? a + '_' + b : b + '_' + a;
          edgeCount.set(ek, (edgeCount.get(ek) ?? 0) + 1);
          const ia = local.get(a), ib = local.get(b);
          if (!adj.has(ia)) adj.set(ia, new Set());
          if (!adj.has(ib)) adj.set(ib, new Set());
          adj.get(ia).add(ib); adj.get(ib).add(ia);
        }
      }
      const boundary = new Set();
      for (const [ek, n] of edgeCount) if (n === 1) for (const v of ek.split('_')) boundary.add(local.get(+v));
      // cloth drapes over the body: Taubin smoothing hides anatomy (and toes inside shoes)
      const iters = L.smooth ?? 0;
      for (let it = 0; it < iters * 2; it++) {
        const lam = it % 2 === 0 ? 0.5 : -0.53;
        const next = new Map();
        for (const [i, ns] of adj) {
          if (boundary.has(i) && !L.smoothEdges) continue;
          const avg = [0, 0, 0];
          for (const j of ns) {
            avg[0] += part.P[j][0]; avg[1] += part.P[j][1]; avg[2] += part.P[j][2];
          }
          const c = v3.scale(avg, 1 / ns.size);
          next.set(i, v3.add(part.P[i], v3.scale(v3.sub(c, part.P[i]), lam)));
        }
        for (const [i, p] of next) part.P[i] = p;
      }
      if (L.sole) {
        const groundY = J.root.head[1];
        for (const i of adj.keys()) if (part.P[i][1] < groundY + 0.25) part.P[i][1] = Math.min(part.P[i][1], groundY - 0.06 + (part.P[i][1] - groundY) * 0.2);
      }
      if (L.openFront) {
        // straighten the lapel edges
        for (const i of boundary) {
          const p = part.P[i];
          if (p[2] < chestFrontZ - 0.2) continue;
          const half = openHalf(L, p[1]);
          if (half === null) continue;
          if (Math.abs(Math.abs(p[0]) - half) < 0.35) p[0] = Math.sign(p[0] || 1) * half;
        }
      }
      // hems: fold every open edge back toward the body so the cloth has visible thickness
      for (const f of faces) {
        for (let k = 0; k < f.v.length; k++) {
          const a = f.v[k], b = f.v[(k + 1) % f.v.length];
          const ek = a < b ? a + '_' + b : b + '_' + a;
          if (edgeCount.get(ek) !== 1) continue;
          const oa = local.get(a), ob = local.get(b);
          const inA = v3.sub(part.P[oa], v3.scale(N0[a], offset * 0.85));
          const inB = v3.sub(part.P[ob], v3.scale(N0[b], offset * 0.85));
          const ia = pushVert(part, null, inA, v3.scale(N0[a], -1), part.UV[oa], vw[a]);
          const ib = pushVert(part, null, inB, v3.scale(N0[b], -1), part.UV[ob], vw[b]);
          part.tris.push([ob, oa, ia], [ob, ia, ib]);
        }
      }
      part.computeNormals = true;
      return part;
    };
    for (const { L, faces } of layerOf) shell(L, faces);

    // ---- footwear: a lofted shoe around each foot (clean shape, no toes), weighted from the foot
    for (const L of spec.outfit.filter((l) => l.region === 'feet' || l.region === 'boots')) {
      const part = parts.find((p) => p.name === L.name) ?? mkPart(L.name);
      for (const side of ['l', 'r']) {
        const FV = [];
        for (let i = 0; i < 13380; i++) {
          if (P0[i][1] > ankleY + 0.25) continue;
          if (wOf(i, ['foot_' + side, 'ball_' + side, 'calf_' + side]) < 0.5) continue;
          FV.push(i);
        }
        const zs = FV.map((i) => P0[i][2]);
        const z0 = Math.min(...zs) - 0.06, z1 = Math.max(...zs) + 0.1;
        const groundY = J.root.head[1];
        const SL = 16, K = 18;
        const rings = [];
        for (let si = 0; si <= SL; si++) {
          const t = si / SL;
          const z = z0 + (z1 - z0) * t;
          const band = FV.filter((i) => Math.abs(P0[i][2] - z) < (z1 - z0) / SL * 1.2);
          const src = band.length ? band : FV;
          const xs = src.map((i) => P0[i][0]);
          const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
          const hw = (Math.max(...xs) - Math.min(...xs)) / 2 + 0.07;
          const top = Math.max(...src.map((i) => P0[i][1])) + 0.05;
          const yTop = Math.max(Math.min(top, ankleY + 0.35), ankleY + 0.3 - t * 0.6) * (1 - 0.15 * t * t) + groundY * 0.15 * t * t;
          const bottom = groundY - 0.07 + (si === 0 ? 0.08 : 0) + Math.max(0, t - 0.85) * 0.5;
          const ring = [];
          for (let k = 0; k < K; k++) {
            const a = (k / K) * Math.PI * 2;
            const c = Math.cos(a), sn = Math.sin(a);
            const yy = sn >= 0 ? bottom + (yTop - bottom) * (0.5 + 0.5 * Math.pow(sn, 0.7)) : bottom + (yTop - bottom) * 0.5 * (1 + Math.max(-1, sn * 3));
            const w = hw * (si === SL ? 0.55 : 1) * (1 - 0.35 * Math.max(0, t - 0.75) / 0.25);
            const pos = [cx + c * w, Math.max(bottom, yy), z];
            // copy skin weights from the nearest body foot vertex
            let best = FV[0], bd = 1e9;
            for (const i of src) {
              const d = (P0[i][0] - pos[0]) ** 2 + (P0[i][1] - pos[1]) ** 2 + (P0[i][2] - pos[2]) ** 2;
              if (d < bd) { bd = d; best = i; }
            }
            ring.push(pushVert(part, null, pos, [c, sn, 0], [0.5 + c * 0.25, t], vw[best]));
          }
          rings.push(ring);
        }
        for (let si = 0; si < SL; si++) for (let k = 0; k < K; k++) {
          const a = rings[si][k], b = rings[si][(k + 1) % K], c = rings[si + 1][k], d = rings[si + 1][(k + 1) % K];
          part.tris.push([a, c, b], [b, c, d]);
        }
        // toe cap + heel cap
        for (const [ring, flip] of [[rings[SL], false], [rings[0], true]]) {
          const ctr = ring.reduce((acc, i) => v3.add(acc, part.P[i]), [0, 0, 0]).map((x) => x / K);
          const ci = pushVert(part, null, ctr, [0, 0, flip ? -1 : 1], [0.5, flip ? 0 : 1], part.W[ring[0]]);
          for (let k = 0; k < K; k++) part.tris.push(flip ? [ci, ring[(k + 1) % K], ring[k]] : [ci, ring[k], ring[(k + 1) % K]]);
        }
      }
      part.computeNormals = true;
    }

    // coat tails from the skirt helper (cut below the knee, open at the front)
    for (const L of spec.outfit.filter((l) => l.region === 'coatTail')) {
      const sk = obj.F.filter((f) => f.g === 'helper-skirt');
      const keep = sk.filter((f) => f.v.every((vi) => P0[vi][1] > kneeY - 1.1 && !(P0[vi][2] > 0.2 && Math.abs(P0[vi][0]) < 0.55)));
      const part = parts.find((p) => p.name === L.name) ?? mkPart(L.name);
      const skP = new Map();
      const skN = vertexNormals(P0, triangulate(keep), nV);
      for (const f of keep) {
        const ids = f.v.map((vi, k) => {
          if (!skP.has(vi)) skP.set(vi, pushVert(part, null, v3.add(P0[vi], v3.scale(skN[vi], L.offset * 0.5)), skN[vi], obj.VT[f.t[k]] ?? [0, 0], vw[vi]));
          return skP.get(vi);
        });
        for (let k = 1; k + 1 < ids.length; k++) part.tris.push([ids[0], ids[k], ids[k + 1]]);
      }
      part.doubleSided = true;
    }

    // ---- hair
    const hairFaces = bodyFaces.filter((f) => scalpFaces.has(f.idx));
    const hairPart = mkPart('hair');
    {
      const headC = J.head.head;
      const offsetFor = (vi) => {
        const p = P0[vi];
        const n = N0[vi];
        if (spec.hair.style === 'crop' || spec.hair.style === 'bunBack' || spec.hair.style === 'locs') {
          // close crop with a slightly fuller top
          return spec.hair.thickness + Math.max(0, n[1]) * 0.05;
        }
        if (spec.hair.style === 'curls' || spec.hair.style === 'long' || spec.hair.style === 'bob' || spec.hair.style === 'ponytail') {
          // volume over the crown; curls get soft clumps
          const up = Math.max(0, n[1]);
          const clump = spec.hair.style === 'curls' || spec.hair.curly ? 0.08 * valueNoise(p[0] * 40 + 500, p[2] * 40 + p[1] * 25 + 500, 7, 3) : 0;
          const vol = spec.hair.volume ?? 0.2;
          return spec.hair.thickness + vol * (0.6 + up * 0.6) + clump;
        }
        // updo: volume swept up and back
        const up = Math.max(0, n[1]);
        const back = Math.max(0, -n[2]);
        return 0.16 + up * 0.62 + back * 0.42;
      };
      const tmp = { P: [], idx: new Map() };
      // distance (in edges) from the hairline, so the hair thins out at the edge instead of ending in a step
      const hv = new Set(hairFaces.flatMap((f) => f.v));
      const he = new Map();
      for (const f of hairFaces) for (let k = 0; k < f.v.length; k++) {
        const a = f.v[k], b = f.v[(k + 1) % f.v.length];
        const ek = a < b ? a + '_' + b : b + '_' + a;
        he.set(ek, (he.get(ek) ?? 0) + 1);
      }
      const dist = new Map();
      let frontier = [];
      for (const [ek, n] of he) if (n === 1) for (const v of ek.split('_').map(Number)) if (!dist.has(v)) { dist.set(v, 0); frontier.push(v); }
      while (frontier.length) {
        const nx = [];
        for (const v of frontier) for (const u of nbr[v]) if (hv.has(u) && !dist.has(u)) { dist.set(u, dist.get(v) + 1); nx.push(u); }
        frontier = nx;
      }
      const vtx = (vi, t) => {
        if (tmp.idx.has(vi)) return tmp.idx.get(vi);
        const o = offsetFor(vi) * Math.min(1, 0.25 + (dist.get(vi) ?? 4) * 0.25);
        let pos = v3.add(P0[vi], v3.scale(N0[vi], o));
        if (spec.hair.style === 'updo') {
          // lift the crown a little so the shape reads as gathered hair
          const lift = Math.max(0, pos[1] - (headC[1] + 0.9));
          pos = v3.add(pos, [0, lift * 0.12, -lift * 0.1]);
        }
        const i = pushVert(hairPart, null, pos, N0[vi], obj.VT[t] ?? [0, 0], vw[vi]);
        tmp.idx.set(vi, i);
        return i;
      };
      const edgeCount = new Map();
      for (const f of hairFaces) {
        const ids = f.v.map((vi, k) => vtx(vi, f.t[k]));
        for (let k = 1; k + 1 < ids.length; k++) hairPart.tris.push([ids[0], ids[k], ids[k + 1]]);
        for (let k = 0; k < f.v.length; k++) {
          const a = f.v[k], b = f.v[(k + 1) % f.v.length];
          const ek = a < b ? a + '_' + b : b + '_' + a;
          edgeCount.set(ek, (edgeCount.get(ek) ?? 0) + 1);
        }
      }
      for (const f of hairFaces) {
        for (let k = 0; k < f.v.length; k++) {
          const a = f.v[k], b = f.v[(k + 1) % f.v.length];
          const ek = a < b ? a + '_' + b : b + '_' + a;
          if (edgeCount.get(ek) !== 1) continue;
          const oa = vtx(a, f.t[k]), ob = vtx(b, f.t[(k + 1) % f.v.length]);
          const ia = pushVert(hairPart, null, P0[a], N0[a], [0, 0], vw[a]);
          const ib = pushVert(hairPart, null, P0[b], N0[b], [0, 0], vw[b]);
          hairPart.tris.push([ob, oa, ia], [ob, ia, ib]);
        }
      }
      if (spec.hair.style === 'updo') {
        // a gathered bun at the crown (rigid on the head bone)
        const hb = order.indexOf('head');
        const c = v3.add(headC, [0, 1.75, -0.85]);
        addEllipsoid(hairPart, c, [0.62, 0.5, 0.58], 20, 14, [[hb, 1]]);
      }
      hairExtras(spec.hair, hairPart, {
        headC, order, J, neckY, P0, vw, wOf, ARM,
        bodyVerts: visibleBody.flatMap((f) => f.v),
      });
    }

    // ---- eyes (MakeHuman high-poly eye proxy, fitted to this body)
    {
      const eyeObj = loadObj(path.join(MH, 'eyes/high-poly/high-poly.obj'));
      const fit = fitMhclo(path.join(MH, 'eyes/high-poly/high-poly.mhclo'), P0);
      const part = mkPart('eyes');
      const uvOf = new Map();
      // skip the cornea shell (mapped to the blue swatch in the texture corner); we render the iris directly
      const isCornea = (f) => f.t.every((t) => eyeObj.VT[t][0] > 0.8 && eyeObj.VT[t][1] < 0.2);
      for (const f of eyeObj.F) {
        if (isCornea(f)) continue;
        const vv = f.v.map((vi, k) => {
          const key = vi + ':' + f.t[k];
          if (!uvOf.has(key)) {
            const i = pushVert(part, null, fit[vi].pos, [0, 0, 1], eyeObj.VT[f.t[k]], vw[fit[vi].ref]);
            uvOf.set(key, i);
          }
          return uvOf.get(key);
        });
        for (let k = 1; k + 1 < vv.length; k++) part.tris.push([vv[0], vv[k], vv[k + 1]]);
      }
      part.computeNormals = true;
    }
    // ---- eyelashes (helper geometry)
    {
      const part = mkPart('lashes');
      for (const f of obj.F.filter((f) => f.g.includes('eyelashes'))) {
        const ids = f.v.map((vi) => pushVert(part, 'l' + vi, P0[vi], N0[vi] ?? [0, 0, 1], [0, 0], vw[vi]));
        for (let k = 1; k + 1 < ids.length; k++) part.tris.push([ids[0], ids[k], ids[k + 1]]);
      }
      part.computeNormals = true;
      part.doubleSided = true;
    }
    // ---- accessories
    if (spec.accessories.includes('circlet')) {
      const part = mkPart('crown');
      const hb = order.indexOf('head');
      // fit the ring around the hair at brow height
      const hp = parts.find((p) => p.name === 'hair').P;
      const yb = J.head.head[1] + 1.2;
      const band = hp.filter((q) => Math.abs(q[1] - yb) < 0.12);
      const xs = band.map((q) => q[0]), zs = band.map((q) => q[2]);
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cz = (Math.max(...zs) + Math.min(...zs)) / 2;
      const rx = (Math.max(...xs) - Math.min(...xs)) / 2 + 0.03, rz = (Math.max(...zs) - Math.min(...zs)) / 2 + 0.03;
      const c = [cx, yb, cz];
      addTorus(part, c, rx, rz, 0.05, 0.25, 56, 8, [[hb, 1]]);
      // a small raised centre piece
      addEllipsoid(part, v3.add(c, [0, 0.16, rz + 0.02]), [0.1, 0.19, 0.05], 10, 8, [[hb, 1]]);
    }

    for (const acc of spec.accessories) {
      if (acc === 'circlet') continue;
      addAccessory(acc, { mkPart, parts, order, J, cube, neckY, P0 });
    }

    // ---------------- T-pose bake against the Mesh2Motion skeleton
    const Delta = {}; // world rotation (rest -> T)
    const Jp = {}; // posed head positions
    for (const b of order) {
      const p = parentOf(b);
      const dp = p ? Delta[p] : quat.identity();
      Jp[b] = p ? v3.add(Jp[p], quat.rotate(dp, v3.sub(J[b].head, J[p].head))) : J[b].head.slice();
      if (b === 'root') {
        Delta[b] = quat.identity();
        continue;
      }
      const child = BONE_DIR_CHILD[b];
      const ourDir = v3.norm(child ? v3.sub(J[child].head, J[b].head) : v3.sub(J[b].tail, J[b].head));
      const srcDir = v3.norm(quat.rotate(src[b].worldR, [0, 1, 0]));
      const cur = quat.rotate(dp, ourDir);
      let d = quat.mul(quat.fromTo(cur, srcDir), dp);
      if (b === 'hand_l' || b === 'hand_r') {
        // also match the palm's roll: index knuckle -> pinky knuckle direction
        const s = b.slice(-1);
        const ourAcross = v3.norm(v3.sub(J['pinky_01_' + s].head, J['index_01_' + s].head));
        const srcAcross = v3.norm(v3.sub(src['pinky_01_' + s].worldP, src['index_01_' + s].worldP));
        const axis = srcDir;
        const a1 = quat.rotate(d, ourAcross);
        const proj = (v) => v3.norm(v3.sub(v, v3.scale(axis, v3.dot(v, axis))));
        const from = proj(a1), to = proj(srcAcross);
        const ang = Math.atan2(v3.dot(v3.cross(from, to), axis), v3.dot(from, to));
        d = quat.mul(quat.axisAngle(axis, ang), d);
      }
      Delta[b] = quat.norm(d);
    }
    // vertex skinning matrices M_b = T(Jp_b) R(Delta_b) T(-J_b)
    const skinPoint = (pos, w) => {
      const out = [0, 0, 0];
      for (const [bi, wt] of w) {
        const b = order[bi];
        const r = quat.rotate(Delta[b], v3.sub(pos, J[b].head));
        out[0] += (Jp[b][0] + r[0]) * wt;
        out[1] += (Jp[b][1] + r[1]) * wt;
        out[2] += (Jp[b][2] + r[2]) * wt;
      }
      return out;
    };
    const skinNormal = (n, w) => {
      const out = [0, 0, 0];
      for (const [bi, wt] of w) {
        const r = quat.rotate(Delta[order[bi]], n);
        out[0] += r[0] * wt; out[1] += r[1] * wt; out[2] += r[2] * wt;
      }
      return v3.norm(out);
    };
    const ground = Jp.root.slice();
    const S = 0.1; // decimetres -> metres
    const toM = (p) => [(p[0] - ground[0]) * S, (p[1] - ground[1]) * S, (p[2] - ground[2]) * S];
    for (const part of parts) {
      part.P = part.P.map((p, i) => toM(skinPoint(p, part.W[i])));
      part.N = part.N.map((n, i) => skinNormal(n, part.W[i]));
      if (part.computeNormals) part.N = vertexNormals(part.P, part.tris.map((t) => [t]), part.P.length);
    }
    const bindPos = Object.fromEntries(order.map((b) => [b, toM(Jp[b])]));

    // ---------------- write GLB
    const doc = new Document();
    const buffer = doc.createBuffer();
    const scene = doc.createScene('scene');
    const nodes = {};
    const worldR = (b) => src[b].worldR;
    for (const b of order) {
      const p = parentOf(b);
      const n = doc.createNode(b);
      if (!p) {
        n.setTranslation(bindPos[b]).setRotation(worldR(b));
      } else {
        const inv = quat.conj(worldR(p));
        n.setRotation(quat.norm(quat.mul(inv, worldR(b))));
        n.setTranslation(quat.rotate(inv, v3.sub(bindPos[b], bindPos[p])));
        nodes[p].addChild(n);
      }
      nodes[b] = n;
    }
    const armature = doc.createNode(id).addChild(nodes.root);
    scene.addChild(armature);
    const skinObj = doc.createSkin('skin').setSkeleton(nodes.root);
    const ibm = [];
    for (const b of order) {
      skinObj.addJoint(nodes[b]);
      ibm.push(...invRigid(matFromRT(worldR(b), bindPos[b])));
    }
    skinObj.setInverseBindMatrices(doc.createAccessor().setType('MAT4').setArray(new Float32Array(ibm)).setBuffer(buffer));

    const skinImg = doc.createTexture('skin').setImage(skinTex).setMimeType('image/jpeg').setURI('skin.jpg');
    const eyeImg = fs.readFileSync(path.join(MH, 'eyes/materials/brown_eye.png'));
    const eyeTex = doc.createTexture('eye').setImage(shrinkPng(eyeImg)).setMimeType('image/png').setURI('eye.png');
    const hairTex = paintHair(spec.hair.color ?? [0.012, 0.008, 0.006], id.length);
    const hairAlb = doc.createTexture('hair').setImage(hairTex.albedo).setMimeType('image/jpeg').setURI('hair.jpg');
    const hairNrm = doc.createTexture('hairNormal').setImage(hairTex.normal).setMimeType('image/jpeg').setURI('hair_n.jpg');
    const mesh = doc.createMesh(id + '_mesh');
    for (const part of parts) {
      if (!part.tris.length) continue;
      const nv = part.P.length;
      const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
      const jnt = new Uint8Array(nv * 4), wgt = new Float32Array(nv * 4);
      for (let i = 0; i < nv; i++) {
        pos.set(part.P[i], i * 3);
        nrm.set(part.N[i], i * 3);
        uv[i * 2] = part.UV[i][0];
        uv[i * 2 + 1] = part.keepV ? part.UV[i][1] : 1 - part.UV[i][1];
        part.W[i].forEach(([bi, w], k) => {
          jnt[i * 4 + k] = bi;
          wgt[i * 4 + k] = w;
        });
      }
      const idx = nv > 65535 ? new Uint32Array(part.tris.flat()) : new Uint16Array(part.tris.flat());
      const mat = doc.createMaterial(part.name).setRoughnessFactor(0.6).setMetallicFactor(0);
      if (part.name === 'skin') mat.setBaseColorTexture(skinImg).setRoughnessFactor(0.55);
      if (part.name === 'eyes') mat.setBaseColorTexture(eyeTex).setRoughnessFactor(0.08);
      if (part.name === 'hair') mat.setBaseColorTexture(hairAlb).setNormalTexture(hairNrm).setRoughnessFactor(0.75);
      if (part.doubleSided) mat.setDoubleSided(true);
      const prim = doc.createPrimitive()
        .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buffer))
        .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nrm).setBuffer(buffer))
        .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uv).setBuffer(buffer))
        .setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(jnt).setBuffer(buffer))
        .setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(wgt).setBuffer(buffer))
        .setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buffer))
        .setMaterial(mat);
      mesh.addPrimitive(prim);
    }
    const meshNode = doc.createNode(id + '_body').setMesh(mesh).setSkin(skinObj);
    armature.addChild(meshNode);
    const height = Math.max(...parts.flatMap((p) => p.P.map((q) => q[1])));
    const hipHeight = bindPos.pelvis[1];
    armature.setExtras({ rhythmRage: { height, hipHeight, skeleton: 'rr-humanoid-v1' } });
    fs.mkdirSync(OUT_CHAR, { recursive: true });
    const glb = await io.writeBinary(doc);
    fs.writeFileSync(path.join(OUT_CHAR, id + '.glb'), glb);
    manifest.characters[id] = {
      url: `assets/characters/${id}.glb`, height: +height.toFixed(3), hipHeight: +hipHeight.toFixed(4),
      pelvisRest: (() => {
        const n = nodes.pelvis;
        return n.getTranslation().map((x) => +x.toFixed(5));
      })(),
      materials: parts.map((p) => p.name).filter((v, i, a) => a.indexOf(v) === i),
      bytes: glb.byteLength,
    };
    console.log(`  wrote ${id}.glb  ${(glb.byteLength / 1024).toFixed(0)} KB  height ${height.toFixed(2)} m  parts: ${parts.map((p) => p.name + '(' + p.tris.length + ')').join(' ')}`);
    if (!manifest.reference) manifest.reference = { id, order, bindPos, worldR: Object.fromEntries(order.map((b) => [b, worldR(b)])), parent: Object.fromEntries(order.map((b) => [b, parentOf(b)])) };
  }

  if (!ONLY || ONLY === 'anims') await buildAnimations(manifest, src);
  const ref = manifest.reference;
  delete manifest.reference;
  if (ONLY === 'anims') {
    // clips only: keep every character entry, replace the clip table
    const file = path.join(ROOT, 'src/data/characterModels.generated.json');
    const cur = JSON.parse(fs.readFileSync(file, 'utf8'));
    Object.assign(cur, { clips: manifest.clips, animSkeleton: manifest.animSkeleton, animations: manifest.animations });
    fs.writeFileSync(file, JSON.stringify(cur, null, 1) + '\n');
    console.log('\nupdated clips in src/data/characterModels.generated.json');
  }
  if (!ONLY) {
    fs.writeFileSync(path.join(ROOT, 'src/data/characterModels.generated.json'), JSON.stringify(manifest, null, 1) + '\n');
    console.log('\nwrote src/data/characterModels.generated.json');
  }
  void ref;
}

// ------------------------------------------------------------------ animation clips

async function buildAnimations(manifest, src) {
  const FPS = 30;
  const names = Object.keys(src).filter((n) => src[n].parent !== null || n === 'root');
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene('anims');
  // bones mirror the source rest pose; target characters share the same local rest rotations
  const nodes = {};
  const used = Object.keys(src).filter((n) => !n.includes('leaf') && !['Armature', 'Mannequin', '__root__'].includes(n));
  for (const n of used) nodes[n] = doc.createNode(n).setRotation(src[n].localR).setTranslation(src[n].localT);
  for (const n of used) {
    const p = src[n].parent;
    if (p && nodes[p]) nodes[p].addChild(nodes[n]);
    else scene.addChild(nodes[n]);
  }
  const cache = new Map();
  const getClip = async (f) => {
    if (!cache.has(f)) cache.set(f, await loadSourceClip(f));
    return cache.get(f);
  };
  // forward kinematics for contact detection
  const fk = (localR, pelvisT) => {
    const W = {};
    const order = [];
    const visit = (n) => {
      if (W[n] || !nodes[n]) return;
      const p = src[n].parent;
      if (p && nodes[p]) visit(p);
      const pr = p && W[p] ? W[p] : { r: quat.identity(), p: [0, 0, 0] };
      const t = n === 'pelvis' && pelvisT ? pelvisT : src[n].localT;
      W[n] = { r: quat.mul(pr.r, localR[n] ?? src[n].localR), p: v3.add(pr.p, quat.rotate(pr.r, t)) };
      order.push(n);
    };
    used.forEach(visit);
    return W;
  };

  for (const spec of CLIPS) {
    const lowerSrc = await getClip(spec.lower ?? spec.src);
    const upperSrc = await getClip(spec.upper ?? spec.src);
    // `overlay` replaces a few bones (e.g. one kicking leg) with another clip, blended by `scale`
    // over the base pose; that clip then sets the timing.
    const overSrc = spec.overlay ? await getClip(spec.overlay.src) : null;
    const overBones = new Set(spec.overlay?.bones ?? []);
    const drive = overSrc ?? (spec.drive === 'upper' || (spec.effector?.startsWith('hand') && spec.upper) ? upperSrc : lowerSrc);
    const [t0, t1] = spec.range ?? [0, drive.dur];
    const dur = Math.max(1 / FPS, t1 - t0);
    const frames = Math.max(2, Math.round(dur * FPS) + 1);
    const times = new Float32Array(frames);
    const rot = Object.fromEntries(used.map((n) => [n, new Float32Array(frames * 4)]));
    const pelT = new Float32Array(frames * 3);
    let best = -1, bestT = 0;
    for (let f = 0; f < frames; f++) {
      const t = t0 + (f / (frames - 1)) * dur;
      times[f] = (f / (frames - 1)) * dur;
      const local = {};
      for (const n of used) {
        const lower = LOWER.has(n);
        const c = lower ? lowerSrc : upperSrc;
        const tt = c === drive ? t : spec.overlay ? Math.min(t, c.dur) : (t / Math.max(1e-6, drive.dur)) * c.dur * (spec.loop ? 1 : 1);
        const ch = c.ch[n]?.rotation;
        let q = ch ? sampleChannel(ch.times, ch.vals, 4, Math.min(tt, c.dur)) : src[n].localR;
        if (spec.lowerScale && lower && n !== 'pelvis' && c === lowerSrc && spec.lower !== spec.upper) {
          // blend the borrowed kick leg partly back toward a crouch so it reads as a low sweep
          const crouch = upperSrc.ch[n]?.rotation;
          const cq = crouch ? sampleChannel(crouch.times, crouch.vals, 4, 0) : src[n].localR;
          q = quat.slerp(cq, q, spec.lowerScale);
        }
        if (overSrc && overBones.has(n)) {
          const oc = overSrc.ch[n]?.rotation;
          const oq = oc ? sampleChannel(oc.times, oc.vals, 4, Math.min(t, overSrc.dur)) : src[n].localR;
          // envelope: ease in to the overlay's peak, then back out to the base pose by 80% of the clip
          const pk = spec.overlay.peak ?? dur * 0.4;
          const sm = (x) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
          const env = t <= pk ? sm(t / pk) : 1 - sm((t - pk - 0.12) / Math.max(0.05, dur * 0.8 - pk - 0.12));
          q = quat.slerp(quat.norm(q), quat.norm(oq), (spec.overlay.scale ?? 1) * env);
        }
        local[n] = quat.norm(q);
        rot[n].set(local[n], f * 4);
      }
      for (const b of spec.blend ?? []) {
        // hold some bones part of the way toward another clip's first pose (e.g. keep a forearm folded for an elbow)
        const bs = await getClip(b.src);
        for (const n of b.bones) {
          const bc = bs.ch[n]?.rotation;
          const bq = bc ? quat.norm(sampleChannel(bc.times, bc.vals, 4, 0)) : src[n].localR;
          local[n] = quat.norm(quat.slerp(local[n], bq, b.amount));
          rot[n].set(local[n], f * 4);
        }
      }
      if (spec.lowerBlend) {
        // pull the hips and legs part of the way back toward a planted stance (frame 0 of lowerBlend.src)
        const bs = await getClip(spec.lowerBlend.src);
        for (const n of LOWER) {
          if (!local[n]) continue;
          const bc = bs.ch[n]?.rotation;
          const bq = bc ? quat.norm(sampleChannel(bc.times, bc.vals, 4, 0)) : src[n].localR;
          local[n] = quat.norm(quat.slerp(local[n], bq, spec.lowerBlend.amount));
          rot[n].set(local[n], f * 4);
        }
      }
      // pelvis translation from the lower-body source
      const pc = lowerSrc.ch.pelvis?.translation;
      let pt = pc ? sampleChannel(pc.times, pc.vals, 3, Math.min(t, lowerSrc.dur)) : src.pelvis.localT;
      if (spec.lowerScale) {
        const cpc = upperSrc.ch.pelvis?.translation;
        const cp = cpc ? sampleChannel(cpc.times, cpc.vals, 3, 0) : src.pelvis.localT;
        pt = v3.lerp(cp, pt, spec.lowerScale);
      }
      if (spec.lowerBlend) {
        const bs = await getClip(spec.lowerBlend.src);
        const bc = bs.ch.pelvis?.translation;
        pt = v3.lerp(pt, bc ? sampleChannel(bc.times, bc.vals, 3, 0) : src.pelvis.localT, spec.lowerBlend.amount);
      }
      pelT.set(pt, f * 3);
      if (spec.effector) {
        const W = fk(local, pt);
        const e = W[spec.effector].p, h = W.pelvis.p;
        const reach = Math.hypot(e[0] - h[0], e[2] - h[2]) + Math.max(0, e[1] - h[1]) * 0.3;
        if (reach > best) {
          best = reach;
          bestT = times[f];
        }
      }
    }
    const anim = doc.createAnimation(spec.id);
    const input = doc.createAccessor().setType('SCALAR').setArray(times).setBuffer(buffer);
    for (const n of used) {
      const arr = rot[n];
      // drop constant channels
      let constant = true;
      for (let f = 1; f < frames && constant; f++) for (let k = 0; k < 4; k++) if (Math.abs(arr[f * 4 + k] - arr[k]) > 1e-5) constant = false;
      const restQ = src[n].localR;
      const atRest = Math.abs(arr[0] * restQ[0] + arr[1] * restQ[1] + arr[2] * restQ[2] + arr[3] * restQ[3]) > 0.99999;
      if (constant && atRest && n !== 'pelvis') continue;
      const s = doc.createAnimationSampler().setInput(input).setOutput(doc.createAccessor().setType('VEC4').setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR');
      anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(nodes[n]).setTargetPath('rotation').setSampler(s));
    }
    const s = doc.createAnimationSampler().setInput(input).setOutput(doc.createAccessor().setType('VEC3').setArray(pelT).setBuffer(buffer)).setInterpolation('LINEAR');
    anim.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(nodes.pelvis).setTargetPath('translation').setSampler(s));
    manifest.clips[spec.id] = { duration: +dur.toFixed(4), loop: !!spec.loop, hold: !!spec.hold, ...(spec.effector ? { contact: +bestT.toFixed(4), effector: spec.effector } : {}) };
  }
  manifest.animSkeleton = { pelvisRest: src.pelvis.localT.map((x) => +x.toFixed(5)), hipHeight: +src.pelvis.worldP[1].toFixed(4) };
  fs.mkdirSync(OUT_ANIM, { recursive: true });
  const glb = await io.writeBinary(doc);
  fs.writeFileSync(path.join(OUT_ANIM, 'fighter-anims.glb'), glb);
  manifest.animations = { url: 'assets/animations/fighter-anims.glb', bytes: glb.byteLength };
  console.log(`\nwrote fighter-anims.glb ${(glb.byteLength / 1024).toFixed(0)} KB, ${CLIPS.length} clips`);
}

// ------------------------------------------------------------------ small mesh generators

function addEllipsoid(part, c, r, seg, rings, w) {
  const base = part.P.length;
  for (let i = 0; i <= rings; i++) {
    const th = (i / rings) * Math.PI;
    for (let j = 0; j <= seg; j++) {
      const ph = (j / seg) * Math.PI * 2;
      const n = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      part.P.push([c[0] + n[0] * r[0], c[1] + n[1] * r[1], c[2] + n[2] * r[2]]);
      part.N.push(n);
      part.UV.push([j / seg, i / rings]);
      part.W.push(w);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
    const a = base + i * (seg + 1) + j, b = a + seg + 1;
    part.tris.push([a, a + 1, b], [b, a + 1, b + 1]);
  }
}

/** Elliptical ring around the head (rx, rz radii), tilted forward-down by `tilt` radians. */
function addTorus(part, c, rx, rz, tube, tilt, seg, sides, w) {
  const base = part.P.length;
  const q = quat.axisAngle([1, 0, 0], tilt * 0.35);
  for (let i = 0; i <= seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    const ctr = [Math.cos(a) * rx, 0, Math.sin(a) * rz];
    const out = v3.norm([Math.cos(a) / rx, 0, Math.sin(a) / rz]);
    for (let j = 0; j <= sides; j++) {
      const b = (j / sides) * Math.PI * 2;
      const n = v3.add(v3.scale(out, Math.cos(b)), [0, Math.sin(b), 0]);
      const p = v3.add(ctr, v3.scale(n, tube));
      part.P.push(v3.add(c, quat.rotate(q, p)));
      part.N.push(quat.rotate(q, v3.norm(n)));
      part.UV.push([i / seg, j / sides]);
      part.W.push(w);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * (sides + 1) + j, b = a + sides + 1;
    part.tris.push([a, b, a + 1], [b, b + 1, a + 1]);
  }
}

/** MakeHuman .mhclo proxy fitting: each proxy vertex = barycentric combo of 3 base verts + scaled offset. */
function fitMhclo(file, P) {
  const lines = fs.readFileSync(file, 'utf8').split('\n');
  const scale = { x: 1, y: 1, z: 1 };
  const out = [];
  let inVerts = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const p = line.split(/\s+/);
    if (/^[xyz]_scale$/.test(p[0])) {
      const ax = 'xyz'.indexOf(p[0][0]);
      scale[p[0][0]] = Math.abs(P[+p[1]][ax] - P[+p[2]][ax]) / +p[3];
      continue;
    }
    if (p[0] === 'verts') {
      inVerts = true;
      continue;
    }
    if (inVerts) {
      if (p.length < 9 || isNaN(+p[0])) {
        if (p.length < 3) inVerts = false;
        if (isNaN(+p[0])) inVerts = false;
        if (!inVerts) continue;
      }
      const [a, b, c] = [+p[0], +p[1], +p[2]];
      const [wa, wb, wc] = [+p[3], +p[4], +p[5]];
      const off = [+p[6] * scale.x, +p[7] * scale.y, +p[8] * scale.z];
      const pos = [0, 1, 2].map((k) => P[a][k] * wa + P[b][k] * wb + P[c][k] * wc + off[k]);
      out.push({ pos, ref: a });
    }
  }
  return out;
}

function shrinkPng(buf) {
  // keep the eye texture small: 1024 -> 256 box filter
  const png = PNG.sync.read(buf);
  const f = 4, W = png.width / f, H = png.height / f;
  const out = new PNG({ width: W, height: H });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const acc = [0, 0, 0, 0];
    for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) {
      const i = ((y * f + dy) * png.width + (x * f + dx)) * 4;
      for (let k = 0; k < 4; k++) acc[k] += png.data[i + k];
    }
    const o = (y * W + x) * 4;
    for (let k = 0; k < 4; k++) out.data[o + k] = Math.round(acc[k] / (f * f));
  }
  return PNG.sync.write(out);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// ------------------------------------------------------------------ hair extras and accessories

/** Tube along a polyline (Catmull-Rom smoothed). radius(t) and weights(t, pos) per sample. */
function addTube(part, pts, radius, w, sides = 7, samples = 10) {
  const cr = (p0, p1, p2, p3, t) => {
    const t2 = t * t, t3 = t2 * t;
    return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3));
  };
  const ext = [pts[0], ...pts, pts[pts.length - 1]];
  const C = [];
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < samples; s++) C.push(cr(ext[i], ext[i + 1], ext[i + 2], ext[i + 3], s / samples));
  C.push(pts[pts.length - 1]);
  const base = part.P.length;
  let ref = [1, 0, 0];
  for (let i = 0; i < C.length; i++) {
    const t = i / (C.length - 1);
    const d = v3.norm(v3.sub(C[Math.min(i + 1, C.length - 1)], C[Math.max(i - 1, 0)]));
    let u = v3.cross(d, ref);
    if (v3.len(u) < 1e-4) u = v3.cross(d, [0, 0, 1]);
    u = v3.norm(u);
    const vv = v3.norm(v3.cross(u, d));
    ref = vv;
    const r = radius(t);
    const wt = typeof w === 'function' ? w(t, C[i]) : w;
    for (let j = 0; j <= sides; j++) {
      const a = (j / sides) * Math.PI * 2;
      const n = v3.add(v3.scale(u, Math.cos(a)), v3.scale(vv, Math.sin(a)));
      part.P.push(v3.add(C[i], v3.scale(n, r)));
      part.N.push(n);
      part.UV.push([j / sides, t]);
      part.W.push(wt);
    }
  }
  for (let i = 0; i < C.length - 1; i++) for (let j = 0; j < sides; j++) {
    const a = base + i * (sides + 1) + j, b = a + sides + 1;
    part.tris.push([a, b, a + 1], [b, b + 1, a + 1]);
  }
  // end caps
  for (const [ring, flip] of [[0, true], [C.length - 1, false]]) {
    const c = part.P.length;
    part.P.push(C[ring]); part.N.push([0, flip ? 1 : -1, 0]); part.UV.push([0.5, ring ? 1 : 0]);
    part.W.push(typeof w === 'function' ? w(ring ? 1 : 0, C[ring]) : w);
    for (let j = 0; j < sides; j++) {
      const a = base + ring * (sides + 1) + j;
      part.tris.push(flip ? [c, a + 1, a] : [c, a, a + 1]);
    }
  }
}

function addCone(part, b, dir, r, h, sides, w) {
  const d = v3.norm(dir);
  let u = v3.norm(v3.cross(d, Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const vv = v3.cross(u, d);
  const tip = v3.add(b, v3.scale(d, h));
  const base = part.P.length;
  for (let j = 0; j <= sides; j++) {
    const a = (j / sides) * Math.PI * 2;
    const n = v3.add(v3.scale(u, Math.cos(a)), v3.scale(vv, Math.sin(a)));
    part.P.push(v3.add(b, v3.scale(n, r))); part.N.push(n); part.UV.push([j / sides, 0]); part.W.push(w);
    part.P.push(tip); part.N.push(n); part.UV.push([j / sides, 1]); part.W.push(w);
  }
  for (let j = 0; j < sides; j++) {
    const a = base + j * 2;
    part.tris.push([a, a + 1, a + 2], [a + 2, a + 1, a + 3]);
  }
}

/** Horizontal extents of a point set in a thin band at height yy. */
function bandExtents(P, yy, tol = 0.12, filter = () => true) {
  const band = P.filter((q, i) => Math.abs(q[1] - yy) < tol && filter(q, i));
  if (!band.length) return null;
  const xs = band.map((q) => q[0]), zs = band.map((q) => q[2]);
  return { cx: (Math.max(...xs) + Math.min(...xs)) / 2, cz: (Math.max(...zs) + Math.min(...zs)) / 2, rx: (Math.max(...xs) - Math.min(...xs)) / 2, rz: (Math.max(...zs) - Math.min(...zs)) / 2, zMin: Math.min(...zs) };
}

/**
 * Hair beyond the scalp shell: a draped "curtain" for long hair and bobs, a ponytail,
 * locs, or a small gathered knot at the back.
 */
function hairExtras(H, part, ctx) {
  const { headC, order, neckY, P0, ARM, wOf } = ctx;
  const hb = order.indexOf('head'), nb = order.indexOf('neck_01'), sb = order.indexOf('spine_03');
  const style = H.style;
  const shellP = part.P.slice();
  if (style === 'long' || style === 'bob') {
    const yTop = headC[1] + 1.05;
    const top = bandExtents(shellP, yTop, 0.15);
    const yBot = style === 'bob' ? headC[1] + (H.length ?? 0.15) : neckY - (H.length ?? 2.2);
    const rings = style === 'bob' ? 10 : 22, seg = 30;

    const bodyP = ctx.bodyVerts.filter((vi) => wOf(vi, ARM) < 0.25).map((vi) => P0[vi]);
    const base = part.P.length;
    for (let i = 0; i <= rings; i++) {
      const t = i / rings;
      const yy = yTop + (yBot - yTop) * t;
      let rx = top.rx * (1 + (style === 'bob' ? 0.12 : 0.35) * t);
      let rz = top.rz * (1 + 0.05 * t);
      let cz = top.cz;
      let span = style === 'bob' ? 2.25 : 2.2 - 0.75 * Math.min(1, t * 1.6);
      if (style === 'long' && yy < headC[1] + 0.2) {
        // fall over the back: stay outside the neck/upper back
        const e = bandExtents(bodyP, yy, 0.2, (q) => Math.abs(q[0]) < 1.2);
        if (e) {
          const backZ = e.zMin - 0.28;
          rz = Math.max(rz, cz - backZ);
          rx = Math.max(rx, Math.min(e.rx * 0.85, 1.6));
        }
      }
      for (let j = 0; j <= seg; j++) {
        const a = -span + (2 * span * j) / seg;
        const wav = H.curly ? 1 + 0.06 * Math.sin(a * 11 + t * 9) + 0.04 * Math.sin(a * 5 - t * 13) : 1 + 0.015 * Math.sin(a * 17);
        const pos = [top.cx + Math.sin(a) * rx * wav, yy, cz - Math.cos(a) * rz * wav];
        let w;
        if (style === 'bob' || yy > neckY + 0.9) w = [[hb, 1]];
        else if (yy > neckY - 0.5) {
          const k = (yy - (neckY - 0.5)) / 1.4;
          w = [[hb, k * 0.7], [nb, 0.3], [sb, (1 - k) * 0.7]];
        } else w = [[sb, 1]];
        part.P.push(pos);
        part.N.push(v3.norm([Math.sin(a), 0, -Math.cos(a)]));
        part.UV.push([j / seg, t]);
        part.W.push(w);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < seg; j++) {
      const a = base + i * (seg + 1) + j, b = a + seg + 1;
      part.tris.push([a, a + 1, b], [b, a + 1, b + 1]);
    }
    part.doubleSided = true;
  }
  if (style === 'ponytail') {
    const c = headC;
    // high ponytail from the crown, a braided tail hanging down the back
    const e = bandExtents(shellP, c[1] + 1.4, 0.15);
    const bz = e.cz - e.rz; // back of the hair shell
    const pts = [[0, 1.85, bz + 0.25], [0, 1.95, bz - 0.25], [0, 1.4, bz - 0.55], [0, 0.4, bz - 0.6], [0, -0.8, bz - 0.5], [0, -2.2, bz - 0.55]].map((o) => [c[0] + o[0], c[1] + o[1], o[2]]);
    addTube(part, pts, (t) => (0.3 * (1 - t) + 0.1) * (1 + (H.braid ? 0.28 * Math.abs(Math.sin(t * Math.PI * 9)) : 0)), (t) => (t < 0.45 ? [[hb, 1]] : [[hb, 0.6], [order.indexOf('neck_01'), 0.4]]), 10, 10);
    addTorus(part, [c[0], c[1] + 1.9, bz - 0.05], 0.24, 0.24, 0.06, 1.2, 16, 6, [[hb, 1]]);
  }
  if (style === 'bunBack') {
    const c = headC;
    addEllipsoid(part, v3.add(c, [0, 1.05, -1.2]), [0.34, 0.32, 0.3], 14, 10, [[hb, 1]]);
    addTube(part, [[0, 1.0, -1.3], [0, 0.5, -1.45], [0, 0.0, -1.35]].map((o) => v3.add(c, o)), (t) => 0.14 * (1 - t) + 0.05, [[hb, 1]], 8, 6);
  }
  if (style === 'locs') {
    // sample roots on the scalp shell away from the face
    const roots = [];
    const minD = 0.32;
    for (const q of shellP) {
      const rel = v3.sub(q, headC);
      if (rel[1] < 0.75) continue;
      if (rel[2] > 0.55 && rel[1] < 1.9) continue; // keep the face clear
      if (roots.every((r) => v3.len(v3.sub(r, q)) > minD)) roots.push(q);
    }
    const len = H.length ?? 2.6;
    roots.forEach((r, k) => {
      const rel = v3.sub(r, [headC[0], headC[1] + 1.2, headC[2] - 0.1]);
      const out = v3.norm([rel[0], Math.max(0.1, rel[1]) * 0.6, rel[2]]);
      const front = rel[2] > 0.3;
      const L = (front ? 0.55 : 1) * len * (0.85 + 0.3 * hexNoise(k, 7, 11));
      const p1 = v3.add(r, v3.scale(out, 0.35));
      const p2 = v3.add(p1, [out[0] * 0.35, -L * 0.45, out[2] * 0.35 - (front ? 0.2 : 0)]);
      const p3 = v3.add(p2, [out[0] * 0.15, -L * 0.55, out[2] * 0.2]);
      addTube(part, [r, p1, p2, p3], (t) => 0.085 * (1 - 0.35 * t), [[hb, 1]], 6, 5);
    });
  }
}

function addAccessory(acc, ctx) {
  const { mkPart, parts, order, J, cube, neckY } = ctx;
  const hb = order.indexOf('head');
  const headC = J.head.head;
  if (acc === 'sunCrown') {
    const part = mkPart('crown');
    const hp = parts.find((p) => p.name === 'hair').P;
    const yb = headC[1] + 1.45;
    const e = bandExtents(hp, yb, 0.12);
    const c = [e.cx, yb, e.cz];
    const rx = e.rx + 0.03, rz = e.rz + 0.03;
    addTorus(part, c, rx, rz, 0.06, 0.2, 56, 8, [[hb, 1]]);
    const n = 13;
    for (let k = 0; k < n; k++) {
      const a = -Math.PI * 0.85 + (Math.PI * 1.7 * k) / (n - 1); // front arc (a=0 is the front)
      const pos = [c[0] + Math.sin(a) * rx, yb + 0.04, c[2] + Math.cos(a) * rz];
      const h = 0.35 + 0.55 * Math.pow(Math.cos(a * 0.6), 3) * (k % 2 ? 0.55 : 1);
      const out = v3.norm([Math.sin(a) * 0.35, 1, Math.cos(a) * 0.35]);
      addCone(part, pos, out, 0.075, h, 6, [[hb, 1]]);
    }
    addEllipsoid(part, [c[0], yb + 0.05, c[2] + rz + 0.04], [0.11, 0.11, 0.05], 10, 8, [[hb, 1]]);
  }
  if (acc === 'shades') {
    const part = mkPart('shades');
    const eL = cube('joint-l-eye'), eR = cube('joint-r-eye');
    for (const e of [eL, eR]) addEllipsoid(part, v3.add(e, [Math.sign(e[0]) * 0.03, 0.02, 0.3]), [0.27, 0.17, 0.045], 16, 10, [[hb, 1]]);
    const mid = v3.scale(v3.add(eL, eR), 0.5);
    addTube(part, [v3.add(eL, [-0.22, 0.08, 0.31]), v3.add(mid, [0, 0.1, 0.36]), v3.add(eR, [0.22, 0.08, 0.31])], () => 0.025, [[hb, 1]], 5, 4);
    for (const e of [eL, eR]) {
      const s = Math.sign(e[0]);
      addTube(part, [v3.add(e, [s * 0.29, 0.06, 0.26]), v3.add(e, [s * 0.42, 0.06, -0.1]), v3.add(e, [s * 0.44, 0.0, -0.75])], () => 0.022, [[hb, 1]], 5, 4);
    }
  }
  if (acc === 'headphones') {
    // worn around the neck: band behind the neck, cups resting on the collarbones
    const part = mkPart('headphones');
    const nb = order.indexOf('neck_01'), sb = order.indexOf('spine_03');
    const n = J.neck_01.head;
    const w = [[nb, 0.5], [sb, 0.5]];
    const yy = neckY - 0.25;
    addTube(part, [[0.78, yy - 0.1, n[2] + 0.3], [0.85, yy + 0.05, n[2] - 0.3], [0, yy + 0.25, n[2] - 0.85], [-0.85, yy + 0.05, n[2] - 0.3], [-0.78, yy - 0.1, n[2] + 0.3]], () => 0.07, w, 8, 8);
    for (const s of [-1, 1]) addEllipsoid(part, [s * 0.75, yy - 0.18, n[2] + 0.42], [0.28, 0.33, 0.15], 16, 10, w);
  }
}
