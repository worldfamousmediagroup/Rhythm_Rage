import {
  Color3, LoadAssetContainerAsync, Quaternion, TransformNode, Vector3, PBRMaterial,
  type AbstractMesh, type Animation, type AssetContainer, type Mesh, type Scene,
} from '@babylonjs/core';
import '@babylonjs/loaders/glTF';
import { selectClip, type ClipConfig } from '../animations/clipSelect';
import type { AnimInput } from '../animations/poses';
import type { FighterDef } from '../combat/types';
import type { CharacterView } from './characterView';
import { ANIMATION_LIBRARY, MODEL_REGISTRY, type ModelEntry } from './modelRegistry';

interface Track {
  node: TransformNode;
  rot?: Animation;
  pos?: Animation;
}
interface Clip {
  tracks: Track[];
  fps: number;
}

/** Library clips are loaded once per scene and shared by every fighter. */
const libraries = new WeakMap<Scene, Promise<AssetContainer>>();
function loadLibrary(scene: Scene, base: string): Promise<AssetContainer> {
  let p = libraries.get(scene);
  if (!p) {
    p = loadModel(base + ANIMATION_LIBRARY.url, scene);
    libraries.set(scene, p);
    p.catch(() => libraries.delete(scene));
  }
  return p;
}

/**
 * Loads a model. Builds made with VITE_MODEL_FORMAT=gltf-json ship each .glb as an
 * equivalent self-contained JSON glTF (`.gltf.json`, see tools/artifact/embed-gltf.mjs)
 * for hosts that do not serve .glb files.
 */
function loadModel(url: string, scene: Scene): Promise<AssetContainer> {
  const env = (import.meta as { env?: { VITE_MODEL_FORMAT?: string } }).env;
  if (env?.VITE_MODEL_FORMAT === 'gltf-json') return LoadAssetContainerAsync(url.replace(/\.glb$/, '.gltf.json'), scene, { pluginExtension: '.gltf' });
  return LoadAssetContainerAsync(url, scene);
}

const assetBase = (): string => {
  // Assets are served next to index.html (Vite base './').
  const b = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './';
  return b.endsWith('/') ? b : b + '/';
};

/**
 * Realistic skinned fighter: a glTF model on the shared humanoid skeleton,
 * animated by the shared clip library (retargeted by bone name) and driven
 * frame-by-frame from the simulation via selectClip().
 */
export class SkinnedCharacter implements CharacterView {
  readonly kind = 'skinned' as const;
  readonly root: TransformNode;
  readonly meshes: AbstractMesh[];
  readonly glowMeshes: Mesh[] = [];
  private container: AssetContainer;
  private clips = new Map<string, Clip>();
  private nodes: TransformNode[] = [];
  private rest = new Map<TransformNode, Quaternion>();
  private pelvis: TransformNode | null = null;
  private pelvisRest = Vector3.Zero();
  private cur = '';
  private fadeT = 1;
  private fadeDur = 0.1;
  private from = new Map<TransformNode, Quaternion>();
  private fromPelvis = Vector3.Zero();
  private tmpQ = new Quaternion();
  private cfg: ClipConfig;

  private constructor(readonly def: FighterDef, container: AssetContainer, lib: AssetContainer, readonly entry: ModelEntry, costume: number, name: string, scene: Scene) {
    this.container = container;
    this.cfg = { ...entry.clipConfig, dashFrames: def.physics.dashFrames };
    this.root = new TransformNode(name, scene);
    const offset = new TransformNode(name + '_facing', scene);
    offset.parent = this.root;
    // glTF models face +Z; fighters face +X when facing = 1.
    offset.rotation.y = Math.PI / 2;
    container.addAllToScene();
    const gltfRoot = container.meshes.find((m) => m.name === '__root__') ?? container.meshes[0];
    gltfRoot.parent = offset;
    this.meshes = container.meshes.filter((m) => m.getTotalVertices() > 0);
    for (const m of this.meshes) {
      m.isPickable = false;
      m.alwaysSelectAsActiveMesh = true; // skinned bounds do not follow the pose
    }

    const byName = new Map<string, TransformNode>();
    for (const t of container.transformNodes) {
      const libName = entry.boneMap?.[t.name] ?? t.name;
      byName.set(libName, t);
    }
    for (const t of byName.values()) {
      if (!t.rotationQuaternion) t.rotationQuaternion = Quaternion.FromEulerVector(t.rotation);
      this.rest.set(t, t.rotationQuaternion.clone());
      this.from.set(t, t.rotationQuaternion.clone());
      this.nodes.push(t);
    }
    this.pelvis = byName.get('pelvis') ?? null;
    if (this.pelvis) this.pelvisRest = this.pelvis.position.clone();

    // Retarget the shared library onto this model by bone name.
    const libRest = Vector3.FromArray(ANIMATION_LIBRARY.pelvisRest);
    const ratio = entry.hipHeight / ANIMATION_LIBRARY.hipHeight;
    for (const g of lib.animationGroups) {
      const tracks = new Map<TransformNode, Track>();
      let fps = 60;
      for (const ta of g.targetedAnimations) {
        const node = byName.get((ta.target as { name: string }).name);
        if (!node) continue;
        const tr = tracks.get(node) ?? { node };
        fps = ta.animation.framePerSecond;
        if (ta.animation.targetProperty === 'rotationQuaternion') tr.rot = ta.animation;
        else if (ta.animation.targetProperty === 'position' && node === this.pelvis) {
          const a = ta.animation.clone();
          a.setKeys(a.getKeys().map((k) => ({ ...k, value: this.pelvisRest.add((k.value as Vector3).subtract(libRest).scale(ratio)) })));
          tr.pos = a;
        }
        tracks.set(node, tr);
      }
      this.clips.set(g.name, { tracks: [...tracks.values()], fps });
    }
    this.applyCostume(costume);
  }

  static async load(scene: Scene, def: FighterDef, costume: number, name: string): Promise<SkinnedCharacter> {
    const entry = MODEL_REGISTRY[def.model];
    if (!entry) throw new Error('no realistic model registered for ' + def.model);
    const base = assetBase();
    const [lib, container] = await Promise.all([loadLibrary(scene, base), loadModel(base + entry.url, scene)]);
    // Library groups must not play on their own.
    for (const g of lib.animationGroups) g.stop();
    for (const g of container.animationGroups) g.stop();
    return new SkinnedCharacter(def, container, lib, entry, costume, name, scene);
  }

  /** Recolours costume materials and upgrades them to more physical settings. */
  private applyCostume(costume: number): void {
    const colors = this.def.costumes[costume]?.colors ?? this.def.costumes[0].colors;
    const slotOf = new Map<string, string>();
    for (const [slot, names] of Object.entries(this.entry.materialSlots)) for (const n of names) slotOf.set(n, slot);
    for (const mat of this.container.materials) {
      if (!(mat instanceof PBRMaterial)) continue;
      const slot = slotOf.get(mat.name);
      const hex = slot ? colors[slot] : undefined;
      const lin = (h: string) => Color3.FromHexString(h).toLinearSpace();
      mat.environmentIntensity = 0.5;
      // arena lights are tuned for classic (non-physical) falloff
      mat.usePhysicalLightFalloff = false;
      mat.realTimeFiltering = true;
      switch (mat.name) {
        case 'skin':
          mat.roughness = 0.48;
          mat.metallic = 0;
          mat.metallicF0Factor = 0.35;
          mat.subSurface.isTranslucencyEnabled = true;
          mat.subSurface.translucencyIntensity = 0.25;
          mat.subSurface.tintColor = new Color3(0.9, 0.25, 0.15);
          mat.sheen.isEnabled = true;
          mat.sheen.intensity = 0.12;
          mat.sheen.color = new Color3(0.9, 0.7, 0.6);
          break;
        case 'eyes':
          mat.roughness = 0.05;
          mat.clearCoat.isEnabled = true;
          mat.clearCoat.intensity = 1;
          break;
        case 'lashes':
          mat.albedoColor = new Color3(0.01, 0.008, 0.006);
          mat.roughness = 0.6;
          break;
        case 'hair':
          mat.albedoColor = new Color3(0.85, 0.85, 0.85);
          mat.roughness = 0.7;
          mat.environmentIntensity = 0.25;
          mat.sheen.isEnabled = true;
          mat.sheen.intensity = 0.15;
          mat.sheen.color = new Color3(0.5, 0.42, 0.38);
          break;
        case 'model':
        case 'model2':
        case 'model3':
          // imported, fully textured model: keep its own colours; a costume may tint it
          if (hex) mat.albedoColor = lin(hex);
          // Meshy's metal/roughness maps read as chrome under the arena lights: keep them matte-leaning
          mat.metallic = Math.min(mat.metallic ?? 1, 0.45);
          mat.roughness = 1;
          mat.environmentIntensity = 0.3;
          break;
        case 'shades':
          mat.albedoColor = hex ? lin(hex) : new Color3(0.01, 0.01, 0.01);
          mat.metallic = 0.6;
          mat.roughness = 0.08;
          mat.clearCoat.isEnabled = true;
          mat.clearCoat.intensity = 1;
          break;
        case 'headphones':
          if (hex) mat.albedoColor = lin(hex);
          mat.metallic = 0.1;
          mat.roughness = 0.3;
          mat.clearCoat.isEnabled = true;
          mat.clearCoat.intensity = 0.5;
          break;
        case 'gloves':
          if (hex) mat.albedoColor = lin(hex);
          mat.metallic = 0;
          mat.roughness = 0.35;
          mat.clearCoat.isEnabled = true;
          mat.clearCoat.intensity = 0.35;
          break;
        case 'accent':
        case 'crown':
          if (hex) mat.albedoColor = lin(hex);
          mat.metallic = 1;
          mat.roughness = 0.28;
          break;
        case 'shoes':
        case 'boots':
          if (hex) mat.albedoColor = lin(hex);
          mat.roughness = 0.22;
          mat.clearCoat.isEnabled = true;
          mat.clearCoat.intensity = 0.6;
          break;
        default: {
          // fabrics
          if (hex) mat.albedoColor = lin(hex);
          const shiny = mat.name === 'coat' || mat.name === 'top' || mat.name === 'tails';
          mat.roughness = shiny ? 0.42 : 0.72;
          mat.metallic = 0;
          mat.sheen.isEnabled = true;
          mat.sheen.intensity = shiny ? 0.18 : 0.3;
          mat.sheen.color = hex ? Color3.FromHexString(hex).scale(0.6).add(new Color3(0.15, 0.15, 0.15)) : new Color3(0.4, 0.4, 0.4);
          mat.sheen.roughness = 0.6;
          mat.environmentIntensity = shiny ? 0.45 : 0.3;
        }
      }
    }
  }

  animate(input: AnimInput, dt: number, snap: number): void {
    const choice = selectClip(input, ANIMATION_LIBRARY.clips, this.cfg);
    if (choice.clip !== this.cur || !this.clips.has(this.cur)) {
      // start a cross-fade from whatever pose we are in now
      for (const n of this.nodes) this.from.get(n)!.copyFrom(n.rotationQuaternion!);
      if (this.pelvis) this.fromPelvis.copyFrom(this.pelvis.position);
      this.cur = choice.clip;
      this.fadeT = 0;
      this.fadeDur = Math.max(0.001, choice.fade);
    }
    const clip = this.clips.get(this.cur);
    if (!clip) return;
    if (snap > 0) this.fadeT += dt;
    const w = Math.min(1, this.fadeT / this.fadeDur);
    const frame = choice.t * clip.fps;
    const animated = new Set<TransformNode>();
    for (const tr of clip.tracks) {
      animated.add(tr.node);
      if (tr.rot) {
        const q = tr.rot.evaluate(frame) as Quaternion;
        if (w >= 1) tr.node.rotationQuaternion!.copyFrom(q);
        else Quaternion.SlerpToRef(this.from.get(tr.node)!, q, w, tr.node.rotationQuaternion!);
      }
      if (tr.pos) {
        const p = tr.pos.evaluate(frame) as Vector3;
        if (w >= 1) tr.node.position.copyFrom(p);
        else Vector3.LerpToRef(this.fromPelvis, p, w, tr.node.position);
      }
    }
    // bones the clip does not animate return to rest
    for (const n of this.nodes) {
      if (animated.has(n)) continue;
      const r = this.rest.get(n)!;
      if (w >= 1) n.rotationQuaternion!.copyFrom(r);
      else Quaternion.SlerpToRef(this.from.get(n)!, r, w, this.tmpQ), n.rotationQuaternion!.copyFrom(this.tmpQ);
    }
  }

  dispose(): void {
    this.container.removeAllFromScene();
    this.container.dispose();
    this.root.dispose(false, true);
  }
}
