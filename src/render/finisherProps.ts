import { Color3, DynamicTexture, Mesh, MeshBuilder, StandardMaterial, Texture, TransformNode, type Scene } from '@babylonjs/core';
import type { PropKind, RGB } from '../finishers/types';

/**
 * Procedural props for Final Judgments. Everything is built from primitives at the start of a
 * cinematic (lazy, so nothing loads until a finisher actually plays) and disposed after it.
 */
export interface BuiltProp {
  root: TransformNode;
  /** Child parts animated individually (orbiting ghosts, notes, contracts...). */
  parts: TransformNode[];
  mats: StandardMaterial[];
  /** Per-frame hook for props with their own motion. */
  update?: (p: number, t: number) => void;
}

const c3 = (c: RGB) => new Color3(c[0], c[1], c[2]);

function glow(scene: Scene, name: string, c: RGB, alpha = 1): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.emissiveColor = c3(c);
  m.diffuseColor = Color3.Black();
  m.specularColor = Color3.Black();
  m.disableLighting = true;
  m.alpha = alpha;
  m.backFaceCulling = false;
  return m;
}

function solid(scene: Scene, name: string, c: RGB, spec = 0.3): StandardMaterial {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = c3(c);
  m.specularColor = new Color3(spec, spec, spec);
  m.emissiveColor = c3(c).scale(0.12);
  return m;
}

function crackTexture(scene: Scene, color: RGB): DynamicTexture {
  const size = 256;
  const t = new DynamicTexture('fnCracks', { width: size, height: size }, scene, false);
  const ctx = t.getContext() as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = `rgba(${Math.round(color[0] * 255)},${Math.round(color[1] * 255)},${Math.round(color[2] * 255)},1)`;
  ctx.lineCap = 'round';
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 11; k++) {
    let x = size / 2, y = size / 2;
    const a0 = (k / 11) * Math.PI * 2;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      const a = a0 + (rnd() - 0.5) * 0.9;
      x += Math.cos(a) * size * 0.07;
      y += Math.sin(a) * size * 0.07;
      ctx.lineTo(x, y);
      ctx.lineWidth = Math.max(1, 4 - s * 0.5);
    }
    ctx.stroke();
  }
  t.hasAlpha = true;
  t.update();
  return t;
}

/** A simple standing silhouette (capsule body + head): shadow duplicates, choir, clones. */
function silhouette(scene: Scene, mat: StandardMaterial, parent: TransformNode, i: number): TransformNode {
  const n = new TransformNode('fnGhost' + i, scene);
  n.parent = parent;
  const body = MeshBuilder.CreateCapsule('fnGhostB', { height: 1.25, radius: 0.2, tessellation: 10 }, scene);
  body.position.y = 0.75;
  body.scaling.set(1, 1, 0.7);
  const head = MeshBuilder.CreateSphere('fnGhostH', { diameter: 0.26, segments: 8 }, scene);
  head.position.y = 1.55;
  for (const m of [body, head]) {
    m.material = mat;
    m.parent = n;
    m.isPickable = false;
  }
  return n;
}

export function buildProp(scene: Scene, kind: PropKind, color: RGB = [1, 0.8, 0.3], count = 6, image?: string): BuiltProp {
  const root = new TransformNode('fnProp_' + kind, scene);
  const parts: TransformNode[] = [];
  const mats: StandardMaterial[] = [];
  const add = <T extends Mesh>(m: T, mat: StandardMaterial, parent: TransformNode = root): T => {
    m.material = mat;
    m.parent = parent;
    m.isPickable = false;
    return m;
  };
  const G = (a = 1) => {
    const m = glow(scene, 'fnG_' + kind, color, a);
    mats.push(m);
    return m;
  };
  const S = (c: RGB, spec = 0.3) => {
    const m = solid(scene, 'fnS_' + kind, c, spec);
    mats.push(m);
    return m;
  };
  let update: BuiltProp['update'];

  switch (kind) {
    case 'eclipse': {
      add(MeshBuilder.CreateSphere('fnEcl', { diameter: 2, segments: 24 }, scene), S([0.01, 0.01, 0.02], 0));
      const rim = add(MeshBuilder.CreateTorus('fnEclRim', { diameter: 2.1, thickness: 0.12, tessellation: 48 }, scene), G(0.95));
      rim.rotation.x = Math.PI / 2;
      update = (_p, t) => (rim.scaling.x = rim.scaling.z = 1 + Math.sin(t * 0.2) * 0.04);
      break;
    }
    case 'sun': {
      add(MeshBuilder.CreateSphere('fnSun', { diameter: 1.6, segments: 24 }, scene), G(1));
      const halo = add(MeshBuilder.CreateSphere('fnSunHalo', { diameter: 2.3, segments: 16 }, scene), G(0.25));
      update = (_p, t) => halo.scaling.setAll(1 + Math.sin(t * 0.15) * 0.08);
      break;
    }
    case 'throne': {
      const gold = S([0.42, 0.31, 0.09], 0.9);
      const velvet = S(color, 0.1);
      const dais = add(MeshBuilder.CreateCylinder('fnDais', { height: 0.5, diameterTop: 1.5, diameterBottom: 1.8, tessellation: 40 }, scene), gold);
      dais.position.y = 0.25 - 0.5;
      add(MeshBuilder.CreateBox('fnSeat', { width: 0.62, height: 0.46, depth: 0.58 }, scene), velvet).position.set(-0.08, 0.23, 0);
      add(MeshBuilder.CreateBox('fnBack', { width: 0.12, height: 1.35, depth: 0.7 }, scene), gold).position.set(-0.4, 0.68, 0);
      break;
    }
    case 'rose': {
      const stem = S([0.08, 0.3, 0.1]);
      const petal = S(color, 0.3);
      const s = add(MeshBuilder.CreateCylinder('fnStem', { height: 0.42, diameter: 0.012, tessellation: 6 }, scene), stem);
      s.rotation.z = Math.PI / 2;
      for (let i = 0; i < 7; i++) {
        const p = add(MeshBuilder.CreateSphere('fnPetal', { diameter: 0.07, segments: 6 }, scene), petal);
        const a = (i / 7) * Math.PI * 2;
        p.position.set(0.22, Math.cos(a) * 0.018, Math.sin(a) * 0.018);
        p.scaling.set(0.6, 1, 0.55);
      }
      break;
    }
    case 'speakers': {
      const cab = S([0.05, 0.05, 0.06], 0.4);
      const cone = G(0.9);
      for (const side of [-1, 1]) {
        const box = add(MeshBuilder.CreateBox('fnSpk', { width: 0.9, height: 1.6, depth: 0.7 }, scene), cab);
        box.position.set(0, 0.8, side * 1.1);
        for (const y of [0.45, 1.15]) {
          const r = add(MeshBuilder.CreateTorus('fnCone', { diameter: y > 1 ? 0.38 : 0.6, thickness: 0.05, tessellation: 32 }, scene), cone, box);
          r.position.set(0.46, y - 0.8, 0);
          r.rotation.z = Math.PI / 2;
          parts.push(r);
        }
      }
      update = (_p, t) => parts.forEach((r, i) => r.scaling.setAll(1 + Math.max(0, Math.sin(t * 0.5 + i)) * 0.12));
      break;
    }
    case 'mic': {
      add(MeshBuilder.CreateCylinder('fnMicH', { height: 0.22, diameterTop: 0.05, diameterBottom: 0.035, tessellation: 12 }, scene), S([0.1, 0.1, 0.12], 0.8)).position.y = -0.11;
      add(MeshBuilder.CreateSphere('fnMicG', { diameter: 0.08, segments: 10 }, scene), S(color, 1));
      break;
    }
    case 'piano': {
      const body = S([0.95, 0.95, 0.97], 0.8);
      const black = S([0.02, 0.02, 0.03], 0.8);
      add(MeshBuilder.CreateBox('fnPiano', { width: 1.5, height: 0.32, depth: 1.0 }, scene), body).position.y = 0.85;
      const lid = add(MeshBuilder.CreateBox('fnLid', { width: 1.45, height: 0.03, depth: 0.95 }, scene), body);
      lid.position.set(0.15, 1.25, 0.2);
      lid.rotation.x = -0.55;
      for (const x of [-0.6, 0.6]) add(MeshBuilder.CreateCylinder('fnLeg', { height: 0.7, diameter: 0.07 }, scene), black).position.set(x, 0.35, 0);
      add(MeshBuilder.CreateBox('fnKeys', { width: 1.3, height: 0.03, depth: 0.16 }, scene), G(1)).position.set(0, 0.86, -0.56);
      break;
    }
    case 'wings': {
      const m = G(0.8);
      for (const side of [-1, 1]) {
        const w = add(MeshBuilder.CreateSphere('fnWing', { diameter: 1, segments: 12 }, scene), m);
        w.scaling.set(0.12, 1.6, 0.6);
        w.position.set(0, 0.2, side * 0.6);
        w.rotation.x = side * 0.45;
        parts.push(w);
      }
      update = (_p, t) => parts.forEach((w, i) => (w.rotation.x = (i ? 1 : -1) * (0.45 + Math.sin(t * 0.12) * 0.15)));
      break;
    }
    case 'halo':
    case 'crown': {
      const h = add(MeshBuilder.CreateTorus('fnHalo', { diameter: kind === 'crown' ? 0.42 : 0.5, thickness: 0.035, tessellation: 40 }, scene), G(1));
      if (kind === 'crown') {
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const sp = add(MeshBuilder.CreateCylinder('fnSpike', { height: 0.16, diameterTop: 0, diameterBottom: 0.06, tessellation: 4 }, scene), G(1));
          sp.position.set(Math.cos(a) * 0.21, 0.08, Math.sin(a) * 0.21);
        }
      }
      void h;
      break;
    }
    case 'hat': {
      // A fitted cap: crown, brim and a small gold emblem.
      const cap = S([0.06, 0.06, 0.07], 0.4);
      const crown = add(MeshBuilder.CreateSphere('fnCap', { diameter: 0.3, segments: 14, slice: 0.5 }, scene), cap);
      crown.scaling.set(1, 0.8, 1);
      const brim = add(MeshBuilder.CreateCylinder('fnBrim', { height: 0.015, diameter: 0.26, tessellation: 24 }, scene), cap);
      brim.position.set(0.14, 0.01, 0);
      brim.scaling.set(1, 1, 0.8);
      add(MeshBuilder.CreateSphere('fnBadge', { diameter: 0.07, segments: 8 }, scene), G(1)).position.set(0.13, 0.08, 0);
      const trail = add(MeshBuilder.CreateTorus('fnTrail', { diameter: 0.5, thickness: 0.02, tessellation: 32 }, scene), G(0.55));
      parts.push(trail);
      update = (_p, t) => (root.rotation.y = t * 0.6);
      break;
    }
    case 'web': {
      // A glowing net of strands around the opponent.
      const m = G(0.85);
      m.wireframe = true;
      add(MeshBuilder.CreateSphere('fnWeb', { diameter: 1.1, segments: 6 }, scene), m).scaling.set(0.9, 1.7, 0.9);
      const m2 = G(0.6);
      for (let i = 0; i < 5; i++) {
        const r = add(MeshBuilder.CreateTorus('fnStrand', { diameter: 1.0, thickness: 0.015, tessellation: 24 }, scene), m2);
        r.position.y = -0.6 + i * 0.3;
        r.rotation.x = 0.2 * (i % 2 ? 1 : -1);
      }
      break;
    }
    case 'lasso': {
      // A strand from the winner's hand to the opponent: unit length along +X, scaled by the engine.
      const s = add(MeshBuilder.CreateCylinder('fnLasso', { height: 1, diameter: 0.035, tessellation: 8 }, scene), G(1));
      s.rotation.z = Math.PI / 2;
      s.position.x = 0.5;
      const loop = add(MeshBuilder.CreateTorus('fnLoop', { diameter: 0.6, thickness: 0.03, tessellation: 24 }, scene), G(1));
      loop.position.x = 1;
      parts.push(loop);
      break;
    }
    case 'contracts': {
      const paper = glow(scene, 'fnPaper', [0.95, 0.93, 0.85], 0.95);
      const edge = G(1);
      mats.push(paper);
      for (let i = 0; i < count; i++) {
        const n = new TransformNode('fnDoc', scene);
        n.parent = root;
        add(MeshBuilder.CreatePlane('fnDocP', { width: 0.22, height: 0.3 }, scene), paper, n);
        add(MeshBuilder.CreatePlane('fnDocL', { width: 0.16, height: 0.012 }, scene), edge, n).position.set(0, -0.1, -0.001);
        parts.push(n);
      }
      break;
    }
    case 'chains': {
      const m = S(color, 1);
      m.emissiveColor = c3(color).scale(0.45);
      for (let ring = 0; ring < 3; ring++)
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const l = add(MeshBuilder.CreateTorus('fnLink', { diameter: 0.12, thickness: 0.025, tessellation: 10 }, scene), m);
          l.position.set(Math.cos(a) * 0.55, -0.5 + ring * 0.45, Math.sin(a) * 0.55);
          l.rotation.set(i % 2 ? Math.PI / 2 : 0, -a, 0);
        }
      update = (_p, t) => (root.rotation.y = t * 0.03);
      break;
    }
    case 'tornado':
    case 'vortex': {
      const m = G(0.6);
      const n = kind === 'tornado' ? 9 : 6;
      for (let i = 0; i < n; i++) {
        const r = add(MeshBuilder.CreateTorus('fnTw', { diameter: kind === 'tornado' ? 0.8 + i * 0.22 : 0.6 + i * 0.35, thickness: 0.04, tessellation: 36 }, scene), m);
        r.position.y = kind === 'tornado' ? i * 0.3 : 0;
        if (kind === 'vortex') r.rotation.z = Math.PI / 2;
        parts.push(r);
      }
      update = (_p, t) => parts.forEach((r, i) => (kind === 'tornado' ? (r.rotation.y = t * 0.3 + i) : (r.rotation.x = t * 0.25 * (i % 2 ? 1 : -1))));
      break;
    }
    case 'portal': {
      const ring = add(MeshBuilder.CreateTorus('fnPortal', { diameter: 2.4, thickness: 0.12, tessellation: 64 }, scene), G(1));
      ring.rotation.x = Math.PI / 2;
      const disc = add(MeshBuilder.CreateDisc('fnPortalD', { radius: 1.15, tessellation: 48 }, scene), G(0.35));
      parts.push(disc);
      update = (_p, t) => (disc.rotation.z = t * 0.05);
      break;
    }
    case 'disco': {
      add(MeshBuilder.CreateSphere('fnDisco', { diameter: 0.6, segments: 10 }, scene), S([0.8, 0.8, 0.85], 1));
      const facets = G(0.9);
      facets.wireframe = true;
      add(MeshBuilder.CreateSphere('fnDiscoF', { diameter: 0.62, segments: 10 }, scene), facets);
      break;
    }
    case 'ghosts':
    case 'pillars': {
      const m = G(kind === 'ghosts' ? 0.3 : 0.55);
      for (let i = 0; i < count; i++) {
        if (kind === 'ghosts') parts.push(silhouette(scene, m, root, i));
        else {
          const c = add(MeshBuilder.CreateCylinder('fnPillar', { height: 3.2, diameter: 0.28, tessellation: 12 }, scene), m);
          c.position.y = 1.6;
          parts.push(c);
        }
      }
      break;
    }
    case 'fireRing': {
      add(MeshBuilder.CreateTorus('fnFire', { diameter: 2, thickness: 0.18, tessellation: 48 }, scene), G(0.9));
      const inner = add(MeshBuilder.CreateTorus('fnFire2', { diameter: 1.7, thickness: 0.08, tessellation: 48 }, scene), glow(scene, 'fnFireY', [1, 0.85, 0.3], 0.8));
      update = (_p, t) => inner.scaling.setAll(1 + Math.sin(t * 0.4) * 0.05);
      break;
    }
    case 'notes': {
      const m = G(1);
      for (let i = 0; i < count; i++) {
        const n = new TransformNode('fnNote', scene);
        n.parent = root;
        const head = add(MeshBuilder.CreateSphere('fnNoteH', { diameter: 0.09, segments: 8 }, scene), m, n);
        head.scaling.set(1.3, 1, 0.6);
        add(MeshBuilder.CreateCylinder('fnNoteS', { height: 0.22, diameter: 0.014 }, scene), m, n).position.set(0.05, 0.11, 0);
        parts.push(n);
      }
      break;
    }
    case 'emblem': {
      const mat = new StandardMaterial('fnEmblemMat', scene);
      if (image) {
        const tex = new Texture(image, scene, true, true);
        tex.hasAlpha = true;
        mat.diffuseTexture = tex;
        mat.emissiveTexture = tex;
        mat.useAlphaFromDiffuseTexture = true;
      } else mat.emissiveColor = c3(color);
      mat.disableLighting = true;
      mat.backFaceCulling = false;
      mats.push(mat);
      add(MeshBuilder.CreatePlane('fnEmblem', { width: 3.8, height: 3.8 }, scene), mat);
      break;
    }
    case 'boardroom': {
      // A long dark table, two rows of empty chairs and gold trim: the supernatural boardroom.
      const wood = S([0.06, 0.04, 0.03], 0.6);
      add(MeshBuilder.CreateBox('fnTable', { width: 3.4, height: 0.08, depth: 1.0 }, scene), wood).position.y = 0.78;
      add(MeshBuilder.CreateBox('fnTrim', { width: 3.42, height: 0.02, depth: 1.02 }, scene), G(1)).position.y = 0.83;
      for (const x of [-1.5, 1.5]) add(MeshBuilder.CreateBox('fnTLeg', { width: 0.1, height: 0.78, depth: 0.8 }, scene), wood).position.set(x, 0.39, 0);
      const chair = S([0.02, 0.02, 0.025], 0.5);
      for (let i = 0; i < 4; i++)
        for (const z of [-0.75, 0.75]) {
          const c = add(MeshBuilder.CreateBox('fnChair', { width: 0.45, height: 1.2, depth: 0.1 }, scene), chair);
          c.position.set(-1.2 + i * 0.8, 0.6, z + Math.sign(z) * 0.1);
        }
      break;
    }
    case 'meteor': {
      add(MeshBuilder.CreateSphere('fnMeteor', { diameter: 0.6, segments: 12 }, scene), G(1));
      break;
    }
    case 'cracks': {
      const tex = crackTexture(scene, color);
      const mat = new StandardMaterial('fnCrackMat', scene);
      mat.diffuseTexture = tex;
      mat.emissiveTexture = tex;
      mat.useAlphaFromDiffuseTexture = true;
      mat.disableLighting = true;
      mat.backFaceCulling = false;
      mats.push(mat);
      const g = add(MeshBuilder.CreateGround('fnCrack', { width: 3, height: 3 }, scene), mat);
      g.position.y = 0.015;
      break;
    }
  }
  return { root, parts, mats, update };
}

export function disposeProp(p: BuiltProp): void {
  p.root.dispose(false, true);
  for (const m of p.mats) m.dispose(true, true);
}
