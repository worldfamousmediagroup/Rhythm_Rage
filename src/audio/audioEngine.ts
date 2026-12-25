import { BPM, STAGE_HALF_WIDTH } from '../combat/constants';
import { IMPACT_VARIANTS, renderImpact, type ImpactKind } from './impactSynth';
import fightMusic from '../data/fightMusic.json';
import announcerLines from '../data/announcerLines.json';

/** Pre-recorded announcer lines (text -> file). Made offline with the Kokoro TTS model (Apache-2.0), voice am_michael. */
const ANNOUNCER_LINES = announcerLines as Record<string, string>;

export interface FightTrack { id: string; title: string; file: string }
/** The owner's private fight beat (git-ignored src/private/theme.ts), looped through every fight when present. */
const fightThemeFound = import.meta.glob<FightTrack>('../private/theme.ts', { eager: true, import: 'FIGHT_THEME' });
const PRIVATE_FIGHT = Object.values(fightThemeFound).filter((t): t is FightTrack => !!t?.file);
export const FIGHT_TRACKS: readonly FightTrack[] = [...PRIVATE_FIGHT, ...(fightMusic as FightTrack[])];

/** Pick a random track index, never repeating the previous one when there is a choice. */
export function pickTrack(count: number, last: number, rand: () => number = Math.random): number {
  if (count <= 0) return -1;
  if (count === 1) return 0;
  let i = Math.floor(rand() * (count - 1));
  if (last >= 0 && last < count && i >= last) i++;
  return Math.min(i, count - 1);
}

/** The old R&B-style synth groove no longer plays anywhere. */
const RETIRED_GROOVE = true;
const isFightMood = (m: MusicMood) => m === 'fight' || m === 'intense' || m === 'rage';
const isThemeMood = (m: MusicMood) => m === 'menu' || m === 'select';

/**
 * Optional main theme looped through the menus: the owner's own track, configured in the git-ignored
 * src/private/theme.ts (absent in a public clone, where the synth groove plays instead).
 */
const themeFound = import.meta.glob<{ file: string; title: string }>('../private/theme.ts', { eager: true, import: 'MAIN_THEME' });
export const MAIN_THEME: { file: string; title: string } | null = Object.values(themeFound)[0] ?? null;

/**
 * Procedural audio: every sound effect and the soundtrack are synthesised at
 * runtime with the Web Audio API. No recorded samples, no copyrighted music.
 * Menu music is an original neo-soul / R&B groove at the same BPM as the sim beat clock.
 * During fights a random beat from the project owner's own catalogue
 * (src/data/fightMusic.json) plays instead; the synth groove is the fallback.
 */

export type Sfx =
  | 'hitLight' | 'hitHeavy' | 'counter' | 'block' | 'perfect' | 'whiff' | 'jump' | 'land' | 'dash' | 'throw' | 'tech'
  | 'ko' | 'super' | 'special' | 'projectile' | 'guardBreak' | 'menuMove' | 'menuConfirm' | 'menuBack' | 'rage' | 'meter' | 'impact'
  // Final Judgment cinematic sounds (all synthesised, original)
  | 'boom' | 'bass' | 'whoosh' | 'chime' | 'zap' | 'snap' | 'slash' | 'choir' | 'finaleSting'
  // companion assist (synthesised; the bark is a placeholder until a real recording is supplied)
  | 'whistle' | 'bark' | 'paws' | 'lightning' | 'blast' | 'fistBump'
  | 'thunder' | 'portal' | 'charge' | 'absorb' | 'shatter';

export type MusicMood = 'off' | 'menu' | 'select' | 'fight' | 'intense' | 'rage' | 'victory';

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// Original progression in D minor: Dm9 | Gm9 | Bbmaj7 | A7(b9)
const CHORDS = [
  [50, 57, 60, 64, 65],
  [55, 62, 65, 69, 70],
  [58, 62, 65, 69, 72],
  [57, 61, 64, 67, 70],
];
const BASS = [
  [38, null, 38, null, 45, null, 48, 50, 38, null, null, 41, null, 43, 45, null],
  [43, null, 43, null, 50, null, 53, 55, 43, null, null, 46, null, 48, 50, null],
  [46, null, 46, null, 53, null, 57, 58, 46, null, null, 50, null, 53, 46, null],
  [45, null, 45, null, 52, null, 55, 57, 45, null, 49, null, 52, null, 45, 44],
] as (number | null)[][];
const KICK = [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0];
const SNARE = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const HAT = [1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 1];

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private crowdBus!: GainNode;
  private annBus!: GainNode;
  private reverb!: ConvolverNode;
  private reverbSend!: GainNode;
  private noiseBuf!: AudioBuffer;
  private crowdGain!: GainNode;
  private musicFilter!: BiquadFilterNode;
  private schedTimer: number | null = null;
  private nextStepTime = 0;
  private step = 0;
  mood: MusicMood = 'off';
  private impacts: Partial<Record<ImpactKind, AudioBuffer[]>> = {};
  private lastImpact: Partial<Record<ImpactKind, number>> = {};
  private trackGain: GainNode | null = null;
  private trackSrc: AudioBufferSourceNode | null = null;
  private trackCache = new Map<string, Promise<AudioBuffer | null>>();
  private lastTrack = -1;
  private trackToken = 0;
  /** Title of the fight beat currently playing, or null when the synth groove is playing. */
  currentTrack: string | null = null;
  /** performance.now() when the current fight track started (for the HUD's now-playing tag). */
  trackStartedAt = 0;
  /** Set when a fight beat file could not be loaded (shown in the HUD instead of failing silently). */
  trackError: string | null = null;
  volumes = { master: 0.8, music: 0.6, sfx: 0.9, announcer: 0.9, crowd: 0.6 };
  announcerVoice = true;
  private voiceSrc: AudioBufferSourceNode | null = null;
  private themeBus!: GainNode;
  private themeSrc: AudioBufferSourceNode | null = null;
  private themeGain: GainNode | null = null;
  private themeToken = 0;

  get ready(): boolean {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Must be called from a user gesture (browser autoplay policy). Safe to call repeatedly. */
  unlock(): void {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      this.ctx = ctx;
      this.master = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(ctx.destination);
      this.musicFilter = ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 18000;
      this.musicBus = ctx.createGain();
      this.musicBus.connect(this.musicFilter).connect(this.master);
      this.themeBus = ctx.createGain();
      this.themeBus.connect(this.master);
      this.sfxBus = ctx.createGain();
      this.sfxBus.connect(this.master);
      this.crowdBus = ctx.createGain();
      this.crowdBus.connect(this.master);
      this.annBus = ctx.createGain();
      this.annBus.connect(this.master);
      this.reverb = ctx.createConvolver();
      this.reverb.buffer = this.impulse(2.2);
      this.reverbSend = ctx.createGain();
      this.reverbSend.gain.value = 0.25;
      this.reverbSend.connect(this.reverb).connect(this.master);
      this.renderImpactsInBackground();
      this.preloadAnnouncer();
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.startCrowd();
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    if (isThemeMood(this.mood)) this.startTheme();
  }

  applyVolumes(): void {
    if (!this.ctx) return;
    const v = this.volumes;
    this.master.gain.value = v.master;
    this.musicBus.gain.value = v.music * 0.55;
    this.themeBus.gain.value = v.music * 0.7;
    this.sfxBus.gain.value = v.sfx;
    this.crowdBus.gain.value = v.crowd;
    this.annBus.gain.value = v.announcer;
  }

  suspend(): void {
    void this.ctx?.suspend();
  }
  resume(): void {
    void this.ctx?.resume();
  }

  private impulse(sec: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * sec);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    }
    return buf;
  }

  private noise(t: number, dur: number, out: AudioNode, opts: { type?: BiquadFilterType; freq?: number; q?: number; gain?: number; attack?: number } = {}): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.value = opts.freq ?? 1000;
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    const peak = opts.gain ?? 0.5;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + (opts.attack ?? 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  }

  private tone(t: number, freq: number, dur: number, out: AudioNode, opts: { type?: OscillatorType; gain?: number; endFreq?: number; attack?: number } = {}): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opts.endFreq) o.frequency.exponentialRampToValueAtTime(opts.endFreq, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.4, t + (opts.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** Render the contact sounds one variant per idle slice, so unlocking audio never stalls a frame (which would drop menu key taps). */
  private renderImpactsInBackground(): void {
    const ctx = this.ctx!;
    const jobs: [ImpactKind, number][] = [];
    for (let i = 0; i < IMPACT_VARIANTS; i++) for (const k of ['heavy', 'light', 'block', 'slam'] as ImpactKind[]) jobs.push([k, i + 1]);
    const next = () => {
      const job = jobs.shift();
      if (!job) return;
      const [kind, seed] = job;
      const data = renderImpact(kind, ctx.sampleRate, seed);
      const b = ctx.createBuffer(1, data.length, ctx.sampleRate);
      b.getChannelData(0).set(data);
      (this.impacts[kind] ??= []).push(b);
      setTimeout(next, 30);
    };
    setTimeout(next, 200);
  }

  /** Play a pre-rendered contact sound: a random variant (not the last one), slight pitch spread, panned to where it landed. */
  private impact(kind: ImpactKind, t: number, gain: number, pan: number, wet = 0): void {
    const ctx = this.ctx!;
    const set = this.impacts[kind];
    if (!set || set.length === 0) {
      // not rendered yet (first half second after audio unlocks): short synthesized stand-in
      this.tone(t, kind === 'block' ? 240 : 150, 0.08, this.sfxBus, { endFreq: 70, gain: 0.5 * gain });
      this.noise(t, 0.05, this.sfxBus, { freq: 1100, q: 0.9, gain: 0.4 * gain });
      return;
    }
    let i = Math.floor(Math.random() * set.length);
    if (set.length > 1 && i === this.lastImpact[kind]) i = (i + 1) % set.length;
    this.lastImpact[kind] = i;
    const src = ctx.createBufferSource();
    src.buffer = set[i];
    src.playbackRate.value = 0.93 + Math.random() * 0.14;
    const g = ctx.createGain();
    g.gain.value = gain;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.6, Math.min(0.6, pan));
    src.connect(g).connect(p).connect(this.sfxBus);
    if (wet > 0) {
      const w = ctx.createGain();
      w.gain.value = wet * gain;
      g.connect(w).connect(this.reverbSend);
    }
    src.start(t);
  }

  /** `x` is the stage position of the sound (world units), used for stereo placement. */
  play(s: Sfx, intensity = 1, x = 0): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.005;
    const out = this.sfxBus;
    const k = intensity;
    const pan = (x / STAGE_HALF_WIDTH) * 0.6;
    switch (s) {
      case 'hitLight':
        this.impact('light', t, 1.0 * k, pan, 0.2);
        break;
      case 'hitHeavy': // bone-crushing contact, a sub drop you feel and a tail that rings through the arena
        this.impact('heavy', t, 1.25 * k, pan, 0.45);
        this.tone(t, 78, 0.38, out, { endFreq: 34, gain: 0.55 * k });
        this.noise(t, 0.5, this.reverbSend, { freq: 260, gain: 0.35 * k });
        break;
      case 'impact': // super hits: heavy contact plus a deep boom underneath
        this.impact('heavy', t, 1.3 * k, pan, 0.6);
        this.impact('slam', t + 0.01, 0.9 * k, pan, 0.5);
        this.tone(t, 60, 0.8, out, { endFreq: 28, gain: 0.85 * k });
        this.noise(t, 1.0, this.reverbSend, { freq: 220, gain: 0.55 * k });
        break;
      case 'counter':
        this.impact('heavy', t, 0.9, pan, 0.4);
        this.tone(t, 880, 0.18, out, { type: 'triangle', gain: 0.25 });
        this.tone(t + 0.05, 1320, 0.2, out, { type: 'triangle', gain: 0.2 });
        break;
      case 'block':
        this.impact('block', t, 1.0, pan, 0.15);
        break;
      case 'perfect': // a clean parry still has contact under the chime
        this.impact('block', t, 0.55, pan, 0.1);
        this.tone(t, 1567, 0.25, out, { type: 'triangle', gain: 0.25 });
        this.tone(t, 2093, 0.35, this.reverbSend, { type: 'sine', gain: 0.25 });
        break;
      case 'whiff': // a sharp swoosh through the air
        this.noise(t, 0.16, out, { type: 'bandpass', freq: 1100, q: 1.6, gain: 0.3, attack: 0.05 });
        this.noise(t + 0.03, 0.12, out, { type: 'bandpass', freq: 600, q: 1.4, gain: 0.18, attack: 0.04 });
        break;
      case 'jump':
        this.noise(t, 0.08, out, { freq: 400, gain: 0.12 });
        break;
      case 'land':
        this.impact('slam', t, 0.35 * k, pan, 0.1);
        break;
      case 'dash':
        this.noise(t, 0.18, out, { type: 'highpass', freq: 1500, gain: 0.12, attack: 0.03 });
        break;
      case 'throw': // grab rustle, then the body slams into the floor
        this.noise(t, 0.12, out, { freq: 1800, q: 0.7, gain: 0.25 });
        this.impact('slam', t + 0.25, 1.0, pan, 0.35);
        break;
      case 'tech':
        this.impact('block', t, 0.7, pan, 0.1);
        this.impact('block', t + 0.05, 0.5, -pan, 0.1);
        break;
      case 'ko':
        this.impact('heavy', t, 1.4, pan, 0.8);
        this.impact('slam', t + 0.02, 1.1, pan, 0.7);
        this.tone(t, 70, 1.2, out, { endFreq: 30, gain: 1 });
        this.noise(t, 1.0, this.reverbSend, { freq: 300, gain: 0.6 });
        this.tone(t, 55, 1.6, this.reverbSend, { type: 'sawtooth', gain: 0.15, endFreq: 40 });
        break;
      case 'super':
        this.tone(t, 110, 0.9, out, { type: 'sawtooth', endFreq: 880, gain: 0.25, attack: 0.3 });
        this.noise(t, 0.9, out, { type: 'highpass', freq: 3000, gain: 0.2, attack: 0.5 });
        break;
      case 'special':
        this.tone(t, 300, 0.25, out, { type: 'triangle', endFreq: 900, gain: 0.18 });
        break;
      case 'projectile':
        this.tone(t, 220, 0.5, out, { type: 'sawtooth', endFreq: 110, gain: 0.15 });
        this.tone(t, 440, 0.4, this.reverbSend, { type: 'sine', endFreq: 220, gain: 0.25 });
        break;
      case 'guardBreak':
        this.impact('heavy', t, 1.2, pan, 0.5);
        this.impact('block', t, 1.0, pan, 0.3);
        this.noise(t, 0.4, out, { freq: 2000, q: 0.5, gain: 0.6 });
        this.tone(t, 300, 0.5, out, { type: 'square', endFreq: 80, gain: 0.2 });
        break;
      case 'rage':
        this.tone(t, 55, 1.2, out, { type: 'sawtooth', gain: 0.35, attack: 0.1 });
        this.tone(t, 82.4, 1.2, out, { type: 'sawtooth', gain: 0.25, attack: 0.1 });
        break;
      case 'meter':
        this.tone(t, 1046, 0.12, out, { type: 'triangle', gain: 0.12 });
        this.tone(t + 0.06, 1318, 0.16, out, { type: 'triangle', gain: 0.12 });
        break;
      case 'menuMove':
        this.tone(t, 900, 0.05, out, { type: 'triangle', gain: 0.12 });
        break;
      case 'menuConfirm':
        this.tone(t, 523, 0.1, out, { type: 'triangle', gain: 0.18 });
        this.tone(t + 0.06, 784, 0.2, out, { type: 'triangle', gain: 0.18 });
        this.tone(t, 60, 0.3, out, { endFreq: 40, gain: 0.5 });
        break;
      case 'menuBack':
        this.tone(t, 600, 0.1, out, { type: 'triangle', endFreq: 300, gain: 0.15 });
        break;
      case 'boom':
        this.tone(t, 48, 1.4, out, { endFreq: 26, gain: 0.9 * k });
        this.noise(t, 1.2, this.reverbSend, { freq: 220, gain: 0.5 * k });
        break;
      case 'bass': // a sub drop with a wobble on top
        this.tone(t, 41, 0.9, out, { endFreq: 30, gain: 0.9 * k });
        this.tone(t, 82, 0.6, out, { type: 'square', endFreq: 55, gain: 0.12 * k });
        this.noise(t, 0.5, this.reverbSend, { freq: 140, gain: 0.35 });
        break;
      case 'whistle': // a sharp two-note call: up, then down
        this.tone(t, 1500, 0.2, out, { endFreq: 2700, gain: 0.22, attack: 0.03 });
        this.tone(t + 0.28, 2300, 0.38, out, { endFreq: 1150, gain: 0.22, attack: 0.02 });
        this.tone(t, 1500, 0.7, this.reverbSend, { endFreq: 1900, gain: 0.08 });
        break;
      case 'bark': // small-dog bark: a harsh voiced burst with a breathy edge (synthesised stand-in)
        this.tone(t, 760, 0.13, out, { type: 'sawtooth', endFreq: 430, gain: 0.3 * k, attack: 0.008 });
        this.tone(t, 1520, 0.1, out, { type: 'square', endFreq: 900, gain: 0.07 * k, attack: 0.008 });
        this.noise(t, 0.11, out, { type: 'bandpass', freq: 1500, q: 1.6, gain: 0.35 * k, attack: 0.005 });
        this.noise(t, 0.35, this.reverbSend, { type: 'bandpass', freq: 1200, q: 1.2, gain: 0.12 * k });
        break;
      case 'lightning': // electric crackle: a fizzing snap with a fast falling zap
        this.noise(t, 0.09, out, { type: 'highpass', freq: 3800, gain: 0.32 * k, attack: 0.002 });
        this.noise(t + 0.03, 0.06, out, { type: 'bandpass', freq: 2200, q: 4, gain: 0.25 * k, attack: 0.002 });
        this.tone(t, 2400, 0.14, out, { type: 'sawtooth', endFreq: 180, gain: 0.1 * k });
        this.noise(t, 0.4, this.reverbSend, { type: 'highpass', freq: 2500, gain: 0.1 * k });
        break;
      case 'blast': // energy shockwave: rising charge, crack, deep boom and a long tail
        this.tone(t, 160, 0.22, out, { type: 'sawtooth', endFreq: 900, gain: 0.12 });
        this.noise(t + 0.18, 0.12, out, { type: 'highpass', freq: 3000, gain: 0.5 });
        this.impact('slam', t + 0.2, 1.0, 0, 0.6);
        this.tone(t + 0.2, 70, 0.9, out, { endFreq: 30, gain: 0.8 });
        this.noise(t + 0.2, 1.2, this.reverbSend, { freq: 400, gain: 0.5 });
        break;
      case 'thunder': // a crack of lightning with a rolling low rumble
        this.noise(t, 0.08, out, { type: 'highpass', freq: 3000, gain: 0.45 * k, attack: 0.002 });
        this.noise(t + 0.04, 1.6, out, { type: 'lowpass', freq: 220, gain: 0.55 * k, attack: 0.08 });
        this.tone(t + 0.03, 60, 1.3, out, { endFreq: 38, gain: 0.35 * k });
        this.noise(t, 2.2, this.reverbSend, { type: 'lowpass', freq: 500, gain: 0.3 * k });
        break;
      case 'portal': // a deep swirling hum opening up, with a shimmer on top
        this.tone(t, 55, 1.4, out, { type: 'sawtooth', endFreq: 110, gain: 0.14, attack: 0.3 });
        this.tone(t, 82, 1.4, out, { type: 'triangle', endFreq: 165, gain: 0.12, attack: 0.3 });
        this.noise(t, 1.3, out, { type: 'bandpass', freq: 900, q: 2, gain: 0.18, attack: 0.5 });
        this.tone(t + 0.4, 1760, 1.1, this.reverbSend, { type: 'sine', endFreq: 2637, gain: 0.08, attack: 0.3 });
        break;
      case 'charge': // energy gathering: a long rising tone with crackles
        this.tone(t, 110, 1.6, out, { type: 'sawtooth', endFreq: 660, gain: 0.12, attack: 0.2 });
        this.tone(t, 220, 1.6, this.reverbSend, { type: 'sine', endFreq: 1320, gain: 0.1, attack: 0.2 });
        for (let n = 0; n < 6; n++) this.noise(t + 0.25 + n * 0.22, 0.05, out, { type: 'highpass', freq: 4200, gain: 0.18, attack: 0.002 });
        break;
      case 'absorb': // the sphere rushes in and bursts into flame
        this.noise(t, 0.5, out, { type: 'bandpass', freq: 1200, q: 1.4, gain: 0.35, attack: 0.3 });
        this.impact('slam', t + 0.5, 0.7, 0, 0.4);
        this.noise(t + 0.5, 1.2, out, { type: 'lowpass', freq: 700, gain: 0.35, attack: 0.05 });
        this.tone(t + 0.5, 98, 1.0, this.reverbSend, { type: 'sawtooth', endFreq: 196, gain: 0.12 });
        break;
      case 'shatter': // ground-shattering strike: crack, huge boom, electric fizz, debris and a long tail
        this.noise(t, 0.08, out, { type: 'highpass', freq: 2600, gain: 0.7, attack: 0.001 });
        this.impact('slam', t, 1.2, 0, 0.8);
        this.tone(t, 55, 1.6, out, { endFreq: 24, gain: 1.0 });
        this.noise(t + 0.05, 0.6, out, { type: 'highpass', freq: 3500, gain: 0.25, attack: 0.01 });
        for (let n = 0; n < 8; n++) this.noise(t + 0.15 + n * 0.07, 0.04, out, { type: 'lowpass', freq: 1400, gain: 0.25, attack: 0.002 });
        this.noise(t, 2.6, this.reverbSend, { freq: 300, gain: 0.6 });
        break;
      case 'fistBump': // knuckles meet: a soft tap with a bright sparkle
        this.noise(t, 0.05, out, { type: 'lowpass', freq: 900, gain: 0.4, attack: 0.002 });
        this.tone(t + 0.02, 1568, 0.35, out, { type: 'triangle', gain: 0.1 });
        this.tone(t + 0.06, 2349, 0.45, this.reverbSend, { type: 'sine', gain: 0.12 });
        break;
      case 'paws': // quick light footsteps with a click of claws
        for (let n = 0; n < 7; n++) {
          const at = t + n * 0.105 + (n % 2) * 0.02;
          this.noise(at, 0.035, out, { type: 'lowpass', freq: 380, gain: 0.32 * k, attack: 0.002 });
          this.noise(at + 0.004, 0.012, out, { type: 'highpass', freq: 5200, gain: 0.07 * k, attack: 0.001 });
        }
        break;
      case 'whoosh':
        this.noise(t, 0.45, out, { type: 'bandpass', freq: 700, q: 1.2, gain: 0.3, attack: 0.2 });
        break;
      case 'chime':
        this.tone(t, 1318, 0.6, out, { type: 'sine', gain: 0.16 });
        this.tone(t, 1975, 0.8, this.reverbSend, { type: 'sine', gain: 0.18 });
        break;
      case 'zap':
        this.tone(t, 1800, 0.3, out, { type: 'sawtooth', endFreq: 90, gain: 0.25 });
        this.noise(t, 0.3, out, { type: 'highpass', freq: 4000, gain: 0.3 });
        break;
      case 'snap':
        this.noise(t, 0.05, out, { type: 'highpass', freq: 2500, gain: 0.6 });
        this.noise(t, 0.4, this.reverbSend, { type: 'highpass', freq: 2000, gain: 0.2 });
        break;
      case 'slash':
        this.noise(t, 0.16, out, { type: 'bandpass', freq: 3200, q: 3, gain: 0.35, attack: 0.02 });
        this.tone(t, 2400, 0.12, out, { type: 'triangle', endFreq: 900, gain: 0.08 });
        break;
      case 'choir': // stacked soft voices (sine pad) in D minor
        for (const [i, n] of [62, 65, 69, 74].entries()) this.tone(t + i * 0.02, 440 * Math.pow(2, (n - 69) / 12), 1.4, this.reverbSend, { type: 'sine', gain: 0.12, attack: 0.35 });
        break;
      case 'finaleSting':
        this.tone(t, 73.4, 1.6, out, { type: 'sawtooth', gain: 0.22, attack: 0.05 });
        this.tone(t, 110, 1.6, out, { type: 'sawtooth', gain: 0.16, attack: 0.05 });
        this.tone(t, 146.8, 1.6, this.reverbSend, { type: 'triangle', gain: 0.2, attack: 0.05 });
        this.noise(t, 1.2, this.reverbSend, { freq: 400, gain: 0.3 });
        break;
    }
  }

  // --------------------------------------------------------------- crowd

  private startCrowd(): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 700;
    f.Q.value = 0.6;
    this.crowdGain = ctx.createGain();
    this.crowdGain.gain.value = 0.0;
    src.connect(f).connect(this.crowdGain).connect(this.crowdBus);
    src.start();
  }

  /** 0..1 crowd level (ambient murmur -> roar). */
  setCrowd(level: number): void {
    if (!this.ctx) return;
    this.crowdGain.gain.setTargetAtTime(0.03 + level * 0.25, this.ctx.currentTime, 0.3);
  }

  cheer(): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.noise(t, 1.6, this.crowdBus, { freq: 900, q: 0.5, gain: 0.35, attack: 0.25 });
  }

  // --------------------------------------------------------------- announcer

  announce(text: string): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    // Stinger
    this.tone(t, 65, 0.6, this.annBus, { endFreq: 40, gain: 0.7 });
    this.noise(t, 0.5, this.reverbSend, { freq: 500, gain: 0.25 });
    if (!this.announcerVoice || this.volumes.announcer <= 0) return;
    const file = ANNOUNCER_LINES[text];
    if (file) {
      void this.loadTrack(file, true).then((buf) => {
        if (buf) this.playVoice(buf);
        else this.speak(text);
      });
      return;
    }
    this.speak(text);
  }

  /** Recorded line: one at a time, dry on the announcer bus plus a touch of arena reverb. */
  private playVoice(buf: AudioBuffer): void {
    const ctx = this.ctx!;
    try {
      this.voiceSrc?.stop();
    } catch {
      /* already stopped */
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = 1.15;
    src.connect(g);
    g.connect(this.annBus);
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    g.connect(wet).connect(this.reverbSend);
    src.start(ctx.currentTime + 0.05);
    src.onended = () => {
      g.disconnect();
      wet.disconnect();
    };
    this.voiceSrc = src;
  }

  /** A fighter's own recorded line (e.g. a special move's shout). Plays over the fight on the voice bus; silent if the file is missing. */
  fighterLine(file: string): void {
    if (!this.ready || this.volumes.announcer <= 0) return;
    void this.loadTrack(file, true).then((buf) => {
      if (!buf || !this.ctx) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      g.gain.value = 1.3;
      src.connect(g).connect(this.annBus);
      src.start();
      src.onended = () => g.disconnect();
    });
  }

  /** Fallback for any line without a recording: the browser's own speech. */
  private speak(text: string): void {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.pitch = 0.4;
      u.rate = 0.92;
      u.volume = Math.min(1, this.volumes.announcer * this.volumes.master * 1.2);
      window.speechSynthesis.speak(u);
    } catch {
      /* speech not available */
    }
  }

  private preloadAnnouncer(): void {
    for (const f of new Set(Object.values(ANNOUNCER_LINES))) void this.loadTrack(f, true);
  }

  // --------------------------------------------------------------- music

  setMood(m: MusicMood): void {
    if (m === this.mood) return;
    this.mood = m;
    if (!this.ctx) return;
    if (isThemeMood(m)) this.startTheme();
    else this.stopTheme(m === 'off' ? 0.4 : 1.2);
    const now = this.ctx.currentTime;
    if (this.trackSrc) {
      if (isFightMood(m)) {
        const rate = m === 'rage' ? 1.06 : m === 'intense' ? 1.03 : 1;
        this.trackSrc.playbackRate.setTargetAtTime(rate, now, 0.4);
      } else {
        this.stopFightTrack(1.2);
      }
    }
    const cutoff = m === 'menu' || m === 'select' ? 2400 : m === 'victory' ? 6000 : 18000;
    this.musicFilter.frequency.setTargetAtTime(cutoff, now, 0.5);
    if (m === 'off') {
      if (this.schedTimer !== null) clearInterval(this.schedTimer);
      this.schedTimer = null;
      return;
    }
    if (this.schedTimer === null) {
      this.nextStepTime = now + 0.1;
      this.step = 0;
      this.schedTimer = window.setInterval(() => this.schedule(), 25);
    }
  }

  /** Start a random fight beat (call once per match and per rematch). Falls back to the synth groove if it can't load. */
  /**
   * Starts a fight track: a fighter's own theme when one is given and its file exists (owner-supplied),
   * otherwise a random beat from the owner's fight beats (never the same one twice in a row).
   */
  startFightTrack(themeFile?: string, themeTitle?: string): void {
    const ctx = this.ctx;
    this.stopFightTrack(0.3);
    if (!ctx) return;
    const token = ++this.trackToken;
    const random = (): Promise<{ buf: AudioBuffer | null; title: string }> => {
      if (FIGHT_TRACKS.length === 0) return Promise.resolve({ buf: null, title: '' });
      const idx = pickTrack(FIGHT_TRACKS.length, this.lastTrack);
      this.lastTrack = idx;
      return this.loadTrack(FIGHT_TRACKS[idx].file).then((buf) => ({ buf, title: FIGHT_TRACKS[idx].title }));
    };
    const pick = themeFile
      ? this.loadTrack(themeFile).then((buf) => (buf ? { buf, title: themeTitle ?? 'Theme' } : random()))
      : random();
    void pick.then(({ buf, title }) => {
      if (!buf || token !== this.trackToken || !this.ctx || !isFightMood(this.mood)) return;
      const now = this.ctx.currentTime;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(1, now + 0.6);
      g.connect(this.musicBus);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = this.mood === 'rage' ? 1.06 : this.mood === 'intense' ? 1.03 : 1;
      src.connect(g);
      src.start(now);
      this.trackSrc = src;
      this.trackGain = g;
      this.currentTrack = title;
      this.trackStartedAt = performance.now();
      this.trackError = null;
    });
  }

  /** Loops the main theme (keeps playing, without restarting, while moving between menu screens). */
  private startTheme(): void {
    const ctx = this.ctx;
    if (!ctx || !MAIN_THEME || this.themeSrc) return;
    const token = ++this.themeToken;
    void this.loadTrack(MAIN_THEME.file).then((buf) => {
      if (!buf || token !== this.themeToken || !this.ctx || this.themeSrc || !isThemeMood(this.mood)) return;
      const now = this.ctx.currentTime;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(1, now + 1.5);
      g.connect(this.themeBus);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.connect(g);
      src.start(now);
      this.themeSrc = src;
      this.themeGain = g;
    });
  }

  private stopTheme(fade = 1): void {
    this.themeToken++;
    const src = this.themeSrc;
    const g = this.themeGain;
    this.themeSrc = null;
    this.themeGain = null;
    if (!src || !g || !this.ctx) return;
    const now = this.ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0, now + fade);
    try {
      src.stop(now + fade + 0.05);
    } catch {
      /* already stopped */
    }
    src.onended = () => g.disconnect();
  }

  /** True while the main theme is playing (tests / debugging). */
  get themePlaying(): boolean {
    return !!this.themeSrc;
  }

  stopFightTrack(fade = 0.5): void {
    this.trackToken++;
    const src = this.trackSrc;
    const g = this.trackGain;
    this.trackSrc = null;
    this.trackGain = null;
    this.currentTrack = null;
    if (!src || !g || !this.ctx) return;
    const now = this.ctx.currentTime;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(g.gain.value, now);
    g.gain.linearRampToValueAtTime(0, now + fade);
    try {
      src.stop(now + fade + 0.05);
    } catch {
      /* already stopped */
    }
    src.onended = () => g.disconnect();
  }

  private loadTrack(file: string, voice = false): Promise<AudioBuffer | null> {
    let p = this.trackCache.get(file);
    if (!p) {
      const ctx = this.ctx!;
      const url = import.meta.env.BASE_URL + file;
      p = fetch(url)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((ab) => ctx.decodeAudioData(ab))
        .catch((err) => {
          if (voice) {
            console.warn('[announcer] could not load', file, err);
            return null;
          }
          this.trackError = `${file.split('/').pop()}: ${err instanceof Error ? err.message : 'failed'}`;
          this.trackStartedAt = performance.now();
          console.warn('[music] could not load', file, err);
          return null;
        });
      this.trackCache.set(file, p);
    }
    return p;
  }

  /** Re-align the bar to "now" (call at round start so beats match the sim beat clock). */
  resync(): void {
    if (!this.ctx) return;
    this.nextStepTime = this.ctx.currentTime + 0.05;
    this.step = 0;
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const stepDur = 60 / BPM / 4;
    while (this.nextStepTime < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.step++;
    }
  }

  private playStep(step: number, t: number, sd: number): void {
    const s = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const m = this.mood;
    const out = this.musicBus;
    const full = m === 'fight' || m === 'intense' || m === 'rage';
    // The R&B-style groove is retired (owner, 2026-12-20): fights have no background beat; menus play the main theme.
    if (RETIRED_GROOVE) return;
    if (full && this.trackSrc) return; // a fighter's own theme is playing
    if (this.themeSrc && isThemeMood(m)) return; // the main theme is playing
    const swing = s % 2 === 1 ? sd * 0.16 : 0;
    const tt = t + swing;
    // Keys (Rhodes-like) on beats 1 and the "and" of 2
    if (s === 0 || s === 6 || (m !== 'menu' && s === 10)) {
      const chord = CHORDS[bar];
      for (const n of chord) {
        const f = midi(n);
        this.tone(tt, f, sd * 5, out, { type: 'sine', gain: 0.06, attack: 0.01 });
        this.tone(tt, f * 2, sd * 2, out, { type: 'triangle', gain: 0.012, attack: 0.005 });
      }
    }
    if (m === 'menu' && !(s % 4 === 0)) return;
    // Drums
    if (KICK[s] || (m === 'rage' && s % 4 === 0)) this.tone(t, 120, 0.3, out, { endFreq: 42, gain: full ? 0.9 : 0.5 });
    if (SNARE[s] && m !== 'menu') {
      this.noise(tt, 0.18, out, { freq: 1800, q: 0.7, gain: 0.35 });
      this.tone(tt, 190, 0.1, out, { type: 'triangle', gain: 0.15 });
      this.noise(tt, 0.3, this.reverbSend, { freq: 2000, gain: 0.12 });
    }
    if (HAT[s] && (full || m === 'victory')) this.noise(tt, s % 4 === 2 ? 0.08 : 0.03, out, { type: 'highpass', freq: 7500, gain: 0.07 });
    if ((m === 'intense' || m === 'rage') && s % 2 === 0) this.noise(tt, 0.05, out, { type: 'bandpass', freq: 5000, q: 2, gain: 0.08 });
    // Bass
    const b = BASS[bar][s];
    if (b !== null && m !== 'menu') {
      const ctx = this.ctx!;
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midi(b);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(m === 'rage' ? 900 : 500, tt);
      f.frequency.exponentialRampToValueAtTime(150, tt + sd * 1.8);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, tt);
      g.gain.exponentialRampToValueAtTime(0.22, tt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, tt + sd * 1.9);
      o.connect(f).connect(g).connect(out);
      o.start(tt);
      o.stop(tt + sd * 2);
      this.tone(tt, midi(b) / 2, sd * 1.8, out, { gain: 0.18 });
    }
    // Lead stabs when intense
    if ((m === 'intense' || m === 'rage') && (s === 3 || s === 11)) {
      const n = CHORDS[bar][4] + 12;
      this.tone(tt, midi(n), sd * 1.5, out, { type: 'square', gain: 0.03 });
    }
  }
}

export const audio = new AudioEngine();
