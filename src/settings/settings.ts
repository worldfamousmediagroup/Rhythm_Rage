export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';

export interface Settings {
  graphics: GraphicsQuality;
  renderScale: number; // 0.5 - 1.0 (hardware scaling)
  preferWebGPU: boolean;
  bloom: boolean;
  particles: boolean;
  showFps: boolean;
  cameraShake: boolean;
  reducedMotion: boolean;
  cinematicCamera: boolean;
  beatIndicator: boolean;
  volume: { master: number; music: number; sfx: number; announcer: number; crowd: number };
  announcerVoice: boolean;
  difficulty: number; // index into DIFFICULTIES
  roundsToWin: number;
  roundSeconds: number;
  deadzone: number;
  /** Realistic skinned fighter models (off = lightweight stylised models). */
  realisticModels: boolean;
  /** Final Judgment: seconds to enter the command after the match-deciding K.O. */
  finalNoteWindow: number;
  /** Final Judgment: any Super press performs it (accessibility / casual). */
  simpleFinishers: boolean;
  /** Every winner performs a Final Judgment (it plays on its own if no command is entered). */
  autoFinishers: boolean;
  /** Final Judgment: particle density 0.2..1. */
  finisherParticles: number;
  /** No bright flashes or strobes. */
  reducedFlashing: boolean;
  /** Show cinematic subtitles. */
  subtitles: boolean;
  /** Controller vibration (where the browser and pad support it). */
  vibration: boolean;
  /** Custom bindings saved from the remap screen (null = defaults). Validated on load by the input layer. */
  controls: { keys: [unknown, unknown]; pad: unknown } | null;
}

export const DEFAULT_SETTINGS: Settings = {
  graphics: 'high',
  renderScale: 1,
  preferWebGPU: true,
  bloom: true,
  particles: true,
  showFps: false,
  cameraShake: true,
  reducedMotion: false,
  cinematicCamera: true,
  beatIndicator: true,
  volume: { master: 0.8, music: 0.6, sfx: 0.9, announcer: 0.9, crowd: 0.6 },
  announcerVoice: true,
  difficulty: 2,
  roundsToWin: 2,
  roundSeconds: 99,
  deadzone: 0.35,
  realisticModels: true,
  finalNoteWindow: 10,
  simpleFinishers: false,
  autoFinishers: true,
  finisherParticles: 1,
  reducedFlashing: false,
  subtitles: true,
  vibration: true,
  controls: null,
};

const KEY = 'rr.settings.v1';

export interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

function storage(): KV | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

/** Load settings, merging unknown/missing fields with defaults (safe across versions). */
export function loadSettings(kv: KV | null = storage()): Settings {
  const base = structuredClone(DEFAULT_SETTINGS);
  if (!kv) return base;
  try {
    const raw = kv.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return { ...base, ...parsed, volume: { ...base.volume, ...(parsed.volume ?? {}) } };
  } catch {
    return base;
  }
}

export function saveSettings(s: Settings, kv: KV | null = storage()): void {
  try {
    kv?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage full or disabled: settings stay in memory */
  }
}
