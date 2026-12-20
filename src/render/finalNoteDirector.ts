import { Color3, SpotLight, Vector3, type Light, type Scene } from '@babylonjs/core';
import type { FinaleState } from '../game-modes/matchSession';
import type { ActorCue, CameraCue, FinisherScript, FxCue, LightCue, RGB, Vec3 } from '../finishers/types';
import { buildProp, disposeProp, type BuiltProp } from './finisherProps';

/** What the director wants for one fighter this frame. */
export interface FinaleActor {
  override?: { clip: string; t: number; fade?: number };
  /** World position override (x, y, z) and facing yaw (radians, 0 = facing +X). */
  pos?: Vector3;
  yaw?: number;
  visible: boolean;
}

export interface FinaleFrame {
  actors: [FinaleActor, FinaleActor];
  camPos: Vector3;
  camTarget: Vector3;
  /** 0..1 how far the arena lights are dimmed. */
  dark: number;
  /** One-shot effects that fire this frame (already in world space). */
  fx: (FxCue & { world?: Vector3 })[];
  /** Continuous crackle this frame. */
  crackle: { world: Vector3; color: RGB }[];
}

export interface DirectorOptions {
  reducedMotion: boolean;
  reducedFlashing: boolean;
  /** 0..1 multiplier for particle counts. */
  particles: number;
  base: string;
}

const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const seg = (f: number, a: number, b: number) => (b <= a ? (f >= a ? 1 : 0) : ease((f - a) / (b - a)));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** Clip time after slow motion: frames inside a slow window count at that window's rate. */
export function warpedFrames(script: FinisherScript, t: number): number {
  let w = t;
  for (const s of script.slow ?? []) {
    const overlap = Math.max(0, Math.min(t, s.until) - s.at);
    w -= overlap * (1 - s.rate);
  }
  return w;
}

interface ActorTrack {
  cues: ActorCue[];
  /** Position each cue starts from and moves to (stage space). */
  from: Vec3[];
  to: Vec3[];
  face: ('other' | 'away' | 'camera')[];
  visible: boolean[];
}

function track(cues: ActorCue[], start: Vec3, face: 'other' | 'away' | 'camera'): ActorTrack {
  const sorted = [...cues].sort((a, b) => a.at - b.at);
  const tr: ActorTrack = { cues: sorted, from: [], to: [], face: [], visible: [] };
  let cur = start;
  let f = face;
  let vis = true;
  for (const c of sorted) {
    tr.from.push(cur);
    cur = c.pos ?? cur;
    tr.to.push(cur);
    f = c.face ?? f;
    vis = c.visible ?? vis;
    tr.face.push(f);
    tr.visible.push(vis);
  }
  return tr;
}

/**
 * FINAL JUDGMENT engine: plays any FinisherScript. Pure presentation; the simulation is frozen
 * while it runs and nothing it does can change the result. Lights, props and the spotlight are
 * restored in end(), which also runs when a cinematic is skipped or the match is left.
 */
export class FinalNoteDirector {
  private spot: SpotLight;
  private saved: Map<Light, { i: number; d: Color3 }> | null = null;
  private start = { x: [0, 0] as number[] };
  private script: FinisherScript | null = null;
  private props: { cue: FinisherScript['props'][number]; built: BuiltProp }[] = [];
  private tracks: [ActorTrack, ActorTrack] | null = null;
  private lastFrame = -1;
  private flash = 0;
  active = false;

  constructor(private scene: Scene) {
    this.spot = new SpotLight('fnSpot', new Vector3(0, 6, -1), new Vector3(0, -1, 0.15), Math.PI / 7, 6, scene);
    this.spot.specular = new Color3(1, 1, 1);
    this.spot.intensity = 0;
    this.spot.setEnabled(false);
  }

  /** Call once when the cinematic starts. Builds this finisher's props (lazy: nothing is built before). */
  begin(x: [number, number], script: FinisherScript, base: string): void {
    this.end();
    this.active = true;
    this.script = script;
    this.start = { x: [...x] };
    this.lastFrame = -1;
    this.flash = 0;
    this.saved = new Map();
    for (const l of this.scene.lights) if (l !== this.spot) this.saved.set(l, { i: l.intensity, d: l.diffuse.clone() });
    this.spot.setEnabled(true);
    this.props = script.props.map((cue) => {
      const built = buildProp(this.scene, cue.prop, cue.color, cue.count, cue.image ? base + cue.image : undefined);
      built.root.setEnabled(false);
      return { cue, built };
    });
    this.tracks = [track(script.winner, [-1.2, 0, 0], 'other'), track(script.loser, [0, 0, 0], 'other')];
  }

  end(): void {
    if (!this.active) return;
    this.active = false;
    if (this.saved) for (const [l, v] of this.saved) {
      l.intensity = v.i;
      l.diffuse.copyFrom(v.d);
    }
    this.saved = null;
    this.spot.setEnabled(false);
    this.spot.intensity = 0;
    for (const p of this.props) disposeProp(p.built);
    this.props = [];
    this.script = null;
    this.tracks = null;
  }

  frame(f: FinaleState, opts: DirectorOptions): FinaleFrame {
    const s = this.script!;
    const t = f.frame;
    const w = f.winner;
    const l = 1 - w;
    const lx = this.start.x[l];
    const dir = Math.sign(lx - this.start.x[w]) || 1;
    // stage space -> world: x measured from the loser, negative toward the winner's side
    const W = (v: Vec3) => new Vector3(lx + dir * v[0], v[1], v[2]);
    const wt = warpedFrames(s, t);

    // ---- actors
    const actors: [FinaleActor, FinaleActor] = [{ visible: true }, { visible: true }];
    const posNow: Vector3[] = [W([-1.2, 0, 0]), W([0, 0, 0])];
    const resolve = (tr: ActorTrack, idx: number) => {
      let k = -1;
      for (let i = 0; i < tr.cues.length; i++) if (tr.cues[i].at <= t) k = i;
      if (k < 0) return;
      const c = tr.cues[k];
      const mv = c.moveFrames ? seg(t, c.at, c.at + c.moveFrames) : 1;
      const a = tr.from[k], b = tr.to[k];
      posNow[idx] = W([lerp(a[0], b[0], mv), lerp(a[1], b[1], mv), lerp(a[2], b[2], mv)]);
      const clipT = c.hold ? c.from ?? 0 : (c.from ?? 0) + ((wt - warpedFrames(s, c.at)) / 60) * (c.rate ?? 1);
      const act = idx === 0 ? actors[w] : actors[l];
      act.override = { clip: c.clip, t: Math.max(0, clipT), fade: c.fade ?? 0.2 };
      act.visible = tr.visible[k];
      (act as FinaleActor & { _face: string })._face = tr.face[k];
    };
    resolve(this.tracks![0], 0);
    resolve(this.tracks![1], 1);
    const faceYaw = (from: Vector3, to: Vector3, mode: string) => {
      if (mode === 'camera') return Math.PI / 2;
      const dx = to.x - from.x, dz = to.z - from.z;
      const y = Math.atan2(-dz, dx);
      return mode === 'away' ? y + Math.PI : y;
    };
    actors[w].pos = posNow[0];
    actors[l].pos = posNow[1];
    actors[w].yaw = faceYaw(posNow[0], posNow[1], (actors[w] as FinaleActor & { _face?: string })._face ?? 'other');
    actors[l].yaw = faceYaw(posNow[1], posNow[0], (actors[l] as FinaleActor & { _face?: string })._face ?? 'other');

    // ---- camera
    let camPos = W([-0.6, 1.5, -4.8]);
    let camTarget = W([-0.6, 0.9, 0]);
    if (!opts.reducedMotion) {
      const cams = s.camera;
      let k = -1;
      for (let i = 0; i < cams.length; i++) if (cams[i].at <= t) k = i;
      if (k >= 0) {
        const c: CameraCue = cams[k];
        const prev: CameraCue = cams[k - 1] ?? c;
        const b = c.blend ? seg(t, c.at, c.at + c.blend) : 1;
        camPos = Vector3.Lerp(W(prev.pos), W(c.pos), b);
        camTarget = Vector3.Lerp(W(prev.target), W(c.target), b);
      }
    }

    // ---- lights
    let dark = 0;
    let tint: RGB | undefined;
    let tintAmount = 0;
    {
      const ls = s.light;
      let k = -1;
      for (let i = 0; i < ls.length; i++) if (ls[i].at <= t) k = i;
      const c: LightCue | undefined = ls[k];
      const prevDark = k > 0 ? ls[k - 1].dark : 0;
      if (c) {
        const b = c.blend ? seg(t, c.at, c.at + c.blend) : 1;
        dark = lerp(prevDark, c.dark, b);
        // tint and spot persist from the latest cue that set them
        for (let i = k; i >= 0; i--) if (ls[i].tint) { tint = ls[i].tint; tintAmount = (ls[i].tintAmount ?? 0.4) * (i === k ? b : 1); break; }
        let spot: LightCue['spot'] = null;
        for (let i = k; i >= 0; i--) if (ls[i].spot !== undefined) { spot = ls[i].spot ?? null; break; }
        if (spot) {
          const p = W([spot.x, 6, -0.9]);
          this.spot.position.copyFrom(p);
          this.spot.direction.set(0, -1, 0.14);
          this.spot.diffuse.set(...spot.color);
          this.spot.intensity = spot.intensity * seg(t, c.at, c.at + 20);
        } else this.spot.intensity = 0;
      }
      // the outro brings the lights back toward normal and the tint away
      const out = seg(t, s.frames - 90, s.frames - 50);
      tintAmount *= 1 - out * 0.6;
    }

    // ---- one-shot fx this frame
    const fired = [...s.fx].filter((c) => c.kind !== 'lightning' && c.at > this.lastFrame && c.at <= t);
    this.lastFrame = t;
    const fx: FinaleFrame['fx'] = [];
    for (const c of fired) {
      if (c.kind === 'flash') {
        if (!opts.reducedFlashing) this.flash = Math.max(this.flash, c.amount ?? 0.5);
        continue;
      }
      if (c.kind === 'shake' && opts.reducedMotion) continue;
      const amt = c.kind === 'burst' ? Math.round((c.amount ?? 60) * opts.particles) : c.amount;
      fx.push({ ...c, amount: amt, world: c.pos ? W(c.pos) : undefined });
    }
    this.flash = Math.max(0, this.flash - 0.06);
    const crackle = s.fx.filter((c) => c.kind === 'lightning' && c.at <= t && (c.until ?? c.at + 30) > t && c.pos).map((c) => ({ world: W(c.pos!), color: c.color ?? ([1, 0.8, 0.3] as RGB) }));

    // apply lights (dark, tint, flash)
    if (this.saved) {
      const boost = 1 + this.flash * 2.5;
      for (const [lt, v] of this.saved) {
        lt.intensity = v.i * (1 - dark) * boost;
        if (tint && tintAmount > 0) Color3.LerpToRef(v.d, new Color3(...tint), Math.min(1, tintAmount), lt.diffuse);
        else lt.diffuse.copyFrom(v.d);
      }
    }

    // ---- props
    for (const { cue, built } of this.props) {
      const on = t >= cue.at && t < cue.until;
      built.root.setEnabled(on);
      if (!on) continue;
      const p = (t - cue.at) / Math.max(1, cue.until - cue.at);
      const fade = Math.min(seg(t, cue.at, cue.at + 14), 1 - seg(t, cue.until - 14, cue.until));
      const sc = (cue.scale ?? 1) * (cue.anim === 'grow' ? ease(Math.min(1, (t - cue.at) / 40)) : 1) * (opts.reducedMotion ? 1 : 0.35 + 0.65 * fade);
      const base = W(cue.pos);
      let pos = base;
      if (cue.anim === 'rise') pos = base.add(new Vector3(0, -1.6 * (1 - seg(t, cue.at, cue.at + 40)), 0));
      if (cue.anim === 'fly' && cue.to) pos = Vector3.Lerp(base, W(cue.to), seg(t, cue.at, cue.until - 4));
      if (cue.anim === 'boomerang' && cue.to) {
        const out = p < 0.5 ? ease(p * 2) : ease((1 - p) * 2);
        pos = Vector3.Lerp(base, W(cue.to), out).add(new Vector3(0, Math.sin(p * Math.PI * 4) * 0.12, Math.sin(p * Math.PI * 2) * 0.35));
      }
      built.root.position.copyFrom(pos);
      built.root.scaling.setAll(cue.anim === 'pulse' ? sc * (1 + Math.sin(t * 0.18) * 0.06) : sc);
      if (cue.anim === 'spin') built.root.rotation.y = t * 0.08;
      if (cue.prop === 'lasso' && cue.to) {
        // stretch the strand from pos to the target
        const a = W(cue.pos), b = W(cue.to);
        const len = Math.max(0.05, Vector3.Distance(a, b) * seg(t, cue.at, cue.at + 18));
        built.root.position.copyFrom(a);
        built.root.scaling.set(len, 1, 1);
        built.root.rotation.y = Math.atan2(-(b.z - a.z), b.x - a.x);
      }
      if (cue.prop === 'emblem' || cue.prop === 'throne' || cue.prop === 'boardroom' || cue.prop === 'speakers' || cue.prop === 'piano') {
        built.root.rotation.y = dir > 0 ? 0 : Math.PI;
      }
      if (cue.anim === 'orbit' || cue.prop === 'ghosts' || cue.prop === 'pillars' || cue.prop === 'contracts' || cue.prop === 'notes') {
        const n = built.parts.length;
        built.parts.forEach((part, i) => {
          const a = (i / Math.max(1, n)) * Math.PI * 2 + (cue.anim === 'orbit' || cue.anim === 'spin' ? t * 0.03 : 0);
          const r = cue.prop === 'pillars' ? 1.1 : cue.prop === 'ghosts' && cue.anim === 'static' ? 0 : 1.05;
          if (cue.prop === 'ghosts' && cue.anim === 'static') part.position.set(0, 0, (i - (n - 1) / 2) * 0.9);
          // ghosts circle on a flattened ring that stays behind the fighters, so they never block the camera
          else if (cue.prop === 'ghosts') part.position.set(Math.cos(a) * r * 1.15, 0, 0.35 + Math.sin(a) * r * 0.4);
          else part.position.set(Math.cos(a) * r, cue.prop === 'notes' || cue.prop === 'contracts' ? Math.sin(t * 0.08 + i) * 0.35 : 0, Math.sin(a) * r);
          part.rotation.y = -a + Math.PI / 2;
        });
      }
      built.update?.(p, t);
    }

    return { actors, camPos, camTarget, dark, fx, crackle };
  }

  dispose(): void {
    this.end();
    this.spot.dispose();
  }
}
