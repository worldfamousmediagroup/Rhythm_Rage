import { BPM } from '../combat/constants';

/**
 * Procedural audio: every sound effect and the soundtrack are synthesised at
 * runtime with the Web Audio API. No recorded samples, no copyrighted music.
 * Music is an original neo-soul / R&B groove at the same BPM as the sim beat clock.
 */

export type Sfx =
  | 'hitLight' | 'hitHeavy' | 'counter' | 'block' | 'perfect' | 'whiff' | 'jump' | 'land' | 'dash' | 'throw' | 'tech'
  | 'ko' | 'super' | 'special' | 'projectile' | 'guardBreak' | 'menuMove' | 'menuConfirm' | 'menuBack' | 'rage' | 'meter' | 'impact';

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
  volumes = { master: 0.8, music: 0.6, sfx: 0.9, announcer: 0.9, crowd: 0.6 };
  announcerVoice = true;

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
      this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.startCrowd();
      this.applyVolumes();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  applyVolumes(): void {
    if (!this.ctx) return;
    const v = this.volumes;
    this.master.gain.value = v.master;
    this.musicBus.gain.value = v.music * 0.55;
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

  play(s: Sfx, intensity = 1): void {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.005;
    const out = this.sfxBus;
    const k = intensity;
    switch (s) {
      case 'hitLight':
        this.tone(t, 180, 0.09, out, { endFreq: 60, gain: 0.6 * k });
        this.noise(t, 0.07, out, { freq: 2500, q: 0.8, gain: 0.35 * k });
        break;
      case 'hitHeavy':
      case 'impact':
        this.tone(t, 140, 0.22, out, { endFreq: 40, gain: 0.9 * k });
        this.noise(t, 0.16, out, { freq: 1200, q: 0.6, gain: 0.5 * k });
        this.noise(t, 0.3, this.reverbSend, { freq: 800, gain: 0.3 * k });
        break;
      case 'counter':
        this.tone(t, 880, 0.18, out, { type: 'triangle', gain: 0.25 });
        this.tone(t + 0.05, 1320, 0.2, out, { type: 'triangle', gain: 0.2 });
        break;
      case 'block':
        this.noise(t, 0.08, out, { freq: 4500, q: 4, gain: 0.35 });
        this.tone(t, 620, 0.06, out, { type: 'square', gain: 0.08 });
        break;
      case 'perfect':
        this.tone(t, 1567, 0.25, out, { type: 'triangle', gain: 0.25 });
        this.tone(t, 2093, 0.35, this.reverbSend, { type: 'sine', gain: 0.25 });
        break;
      case 'whiff':
        this.noise(t, 0.12, out, { type: 'bandpass', freq: 900, q: 2, gain: 0.12, attack: 0.04 });
        break;
      case 'jump':
        this.noise(t, 0.08, out, { freq: 400, gain: 0.12 });
        break;
      case 'land':
        this.tone(t, 90, 0.08, out, { endFreq: 50, gain: 0.3 });
        break;
      case 'dash':
        this.noise(t, 0.18, out, { type: 'highpass', freq: 1500, gain: 0.12, attack: 0.03 });
        break;
      case 'throw':
        this.noise(t, 0.12, out, { freq: 600, gain: 0.3 });
        this.tone(t + 0.25, 100, 0.3, out, { endFreq: 35, gain: 0.8 });
        break;
      case 'tech':
        this.noise(t, 0.1, out, { freq: 3000, q: 3, gain: 0.3 });
        break;
      case 'ko':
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
    if (this.announcerVoice && 'speechSynthesis' in window && this.volumes.announcer > 0) {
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
  }

  // --------------------------------------------------------------- music

  setMood(m: MusicMood): void {
    if (m === this.mood) return;
    this.mood = m;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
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
