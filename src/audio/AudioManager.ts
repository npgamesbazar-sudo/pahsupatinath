import * as THREE from 'three';
import {
  DEFAULT_AUDIO_SETTINGS,
  normalizeAudioSettings,
  type AudioSettings,
} from './audioSettings';
import { SpatialAudioSource, type SpatialSourceOptions } from './SpatialAudioSource';

export type AudioBusName =
  | 'environment'
  | 'river'
  | 'bells'
  | 'wildlife'
  | 'weather'
  | 'footsteps'
  | 'music';

/**
 * Central 3D spatial audio coordinator managing the Three.js AudioListener,
 * Web Audio master compressor/bus hierarchy, AudioBuffer asset caching,
 * autoplay-safe user gesture unlock, and clean teardown.
 */
export class AudioManager {
  public readonly audioRoot = new THREE.Group();

  private listener: THREE.AudioListener | null = null;
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;

  private buses: Record<AudioBusName, GainNode | null> = {
    environment: null,
    river: null,
    bells: null,
    wildlife: null,
    weather: null,
    footsteps: null,
    music: null,
  };

  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly pendingLoads = new Map<string, Promise<AudioBuffer | null>>();
  private readonly spatialSources: SpatialAudioSource[] = [];

  private settings: AudioSettings = { ...DEFAULT_AUDIO_SETTINGS };
  private attachedCamera: THREE.Camera | null = null;
  private attachedScene: THREE.Scene | null = null;
  private unlocked = false;
  private disposed = false;

  constructor(initialSettings?: Partial<AudioSettings>) {
    this.audioRoot.name = 'pashupati-spatial-audio-root';
    if (initialSettings) {
      this.settings = normalizeAudioSettings(initialSettings);
    }
  }

  public mountToScene(scene: THREE.Scene, camera: THREE.Camera): void {
    this.attachedScene = scene;
    this.attachedCamera = camera;
    if (!this.audioRoot.parent) {
      scene.add(this.audioRoot);
    }
  }

  public isUnlocked(): boolean {
    return this.unlocked && Boolean(this.ctx) && this.ctx?.state === 'running';
  }

  public getContext(): AudioContext | null {
    return this.ctx;
  }

  public getContextState(): 'uninitialized' | 'suspended' | 'running' | 'closed' | 'interrupted' {
    if (!this.ctx) return 'uninitialized';
    return this.ctx.state;
  }

  public getListener(): THREE.AudioListener | null {
    return this.listener;
  }

  public getBus(name: AudioBusName): GainNode | null {
    return this.buses[name];
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  public getSpatialSourceCounts(): { active: number; total: number } {
    let active = 0;
    for (let i = 0; i < this.spatialSources.length; i++) {
      if (this.spatialSources[i].isActive()) active++;
    }
    return { active, total: this.spatialSources.length };
  }

  /**
   * Unlocks and initializes Web Audio strictly in response to a user gesture
   * (Start Exploring click, canvas click, key press, or HUD audio toggle).
   */
  public unlockFromUserGesture(): boolean {
    if (this.disposed || typeof window === 'undefined') return false;

    if (!this.listener) {
      try {
        const listener = new THREE.AudioListener();
        const ctx = listener.context;
        this.listener = listener;
        this.ctx = ctx;

        if (this.attachedCamera && !listener.parent) {
          this.attachedCamera.add(listener);
        }

        const compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-14, ctx.currentTime);
        compressor.knee.setValueAtTime(12, ctx.currentTime);
        compressor.ratio.setValueAtTime(3.6, ctx.currentTime);
        compressor.attack.setValueAtTime(0.008, ctx.currentTime);
        compressor.release.setValueAtTime(0.18, ctx.currentTime);

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0, ctx.currentTime);

        try {
          listener.gain.disconnect();
          listener.gain.connect(compressor);
        } catch {
          // Listener already isolated
        }
        compressor.connect(masterGain);
        masterGain.connect(ctx.destination);

        const environmentBus = ctx.createGain();
        environmentBus.connect(compressor);

        const footstepsBus = ctx.createGain();
        footstepsBus.connect(compressor);

        const riverBus = ctx.createGain();
        const bellsBus = ctx.createGain();
        const wildlifeBus = ctx.createGain();
        const weatherBus = ctx.createGain();
        const musicBus = ctx.createGain();

        riverBus.connect(environmentBus);
        bellsBus.connect(environmentBus);
        wildlifeBus.connect(environmentBus);
        weatherBus.connect(environmentBus);
        musicBus.connect(environmentBus);

        this.compressor = compressor;
        this.masterGain = masterGain;
        this.buses = {
          environment: environmentBus,
          river: riverBus,
          bells: bellsBus,
          wildlife: wildlifeBus,
          weather: weatherBus,
          footsteps: footstepsBus,
          music: musicBus,
        };

        this.prewarmCoreBuffers();
        this.applyBusGains(0.05);
      } catch {
        return false;
      }
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        this.unlocked = this.ctx?.state === 'running';
        this.applyBusGains(0.08);
      }).catch(() => {
        // Autoplay still gated until direct interaction
      });
    }

    if (this.ctx && this.ctx.state === 'running') {
      this.unlocked = true;
      this.applyBusGains(0.08);
    }

    return true;
  }

  public setSettings(next: AudioSettings): void {
    this.settings = normalizeAudioSettings(next);
    this.applyBusGains(0.1);
    for (let i = 0; i < this.spatialSources.length; i++) {
      this.spatialSources[i].setSpatialMode(this.settings.spatialAudioEnabled);
    }
  }

  private applyBusGains(tau = 0.1): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const masterTarget = this.settings.audioMuted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(masterTarget, now, tau);

    this.buses.environment?.gain.setTargetAtTime(this.settings.environmentalVolume, now, tau);
    this.buses.footsteps?.gain.setTargetAtTime(this.settings.footstepVolume, now, tau);
    this.buses.river?.gain.setTargetAtTime(this.settings.riverVolume, now, tau);
    this.buses.bells?.gain.setTargetAtTime(this.settings.templeBellVolume, now, tau);
    this.buses.wildlife?.gain.setTargetAtTime(this.settings.wildlifeVolume, now, tau);
    this.buses.weather?.gain.setTargetAtTime(this.settings.weatherVolume, now, tau);
    this.buses.music?.gain.setTargetAtTime(0.32, now, tau);
  }

  public createSpatialSource(busName: AudioBusName, options: SpatialSourceOptions): SpatialAudioSource | null {
    if (!this.listener) return null;
    const source = new SpatialAudioSource(this.listener, options);
    source.setSpatialMode(this.settings.spatialAudioEnabled);
    const bus = this.buses[busName];
    if (bus) {
      source.connectToBus(bus);
    }
    this.audioRoot.add(source.anchor);
    this.spatialSources.push(source);
    return source;
  }

  public getBuffer(key: string): AudioBuffer | null {
    return this.bufferCache.get(key) ?? null;
  }

  /**
   * Loads an optional external audio URL (when provided) or generates & caches a procedural
   * AudioBuffer with in-flight deduplication and graceful error fallback.
   */
  public async loadBuffer(
    key: string,
    synthesizer: (ctx: AudioContext) => AudioBuffer,
    optionalUrl?: string,
  ): Promise<AudioBuffer | null> {
    const existing = this.bufferCache.get(key);
    if (existing) return existing;

    const inflight = this.pendingLoads.get(key);
    if (inflight) return inflight;

    if (!this.ctx) return null;
    const ctx = this.ctx;

    const task = (async (): Promise<AudioBuffer | null> => {
      if (optionalUrl) {
        try {
          const resp = await fetch(optionalUrl);
          if (resp.ok) {
            const arr = await resp.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            this.bufferCache.set(key, decoded);
            return decoded;
          }
        } catch {
          // Graceful fallback to synthesized procedural buffer
        }
      }

      try {
        const built = synthesizer(ctx);
        this.bufferCache.set(key, built);
        return built;
      } catch {
        return null;
      } finally {
        this.pendingLoads.delete(key);
      }
    })();

    this.pendingLoads.set(key, task);
    return task;
  }

  public getOrSynthesizeBuffer(
    key: string,
    synthesizer: (ctx: AudioContext) => AudioBuffer,
  ): AudioBuffer | null {
    const existing = this.bufferCache.get(key);
    if (existing) return existing;
    if (!this.ctx) return null;
    try {
      const built = synthesizer(this.ctx);
      this.bufferCache.set(key, built);
      return built;
    } catch {
      return null;
    }
  }

  private prewarmCoreBuffers(): void {
    this.getOrSynthesizeBuffer('pink-noise-loop', buildPinkNoiseBuffer);
    this.getOrSynthesizeBuffer('river-flow-loop', buildRiverFlowBuffer);
    this.getOrSynthesizeBuffer('river-splash-loop', buildRiverSplashBuffer);
    this.getOrSynthesizeBuffer('courtyard-air-loop', buildCourtyardAirBuffer);
    this.getOrSynthesizeBuffer('temple-bell-near', (c) => buildTempleBellBuffer(c, 392, 2.8));
    this.getOrSynthesizeBuffer('temple-bell-deep', (c) => buildTempleBellBuffer(c, 261.63, 3.4));
    this.getOrSynthesizeBuffer('temple-bell-distant', (c) => buildTempleBellBuffer(c, 329.63, 2.9));
    this.getOrSynthesizeBuffer('rain-stone-loop', buildRainStoneBuffer);
    this.getOrSynthesizeBuffer('rain-roof-loop', buildRainRoofBuffer);
    this.getOrSynthesizeBuffer('wind-canopy-loop', buildWindCanopyBuffer);
    this.getOrSynthesizeBuffer('tanpura-drone-loop', buildTanpuraPadBuffer);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    for (let i = 0; i < this.spatialSources.length; i++) {
      this.spatialSources[i].dispose();
    }
    this.spatialSources.length = 0;
    this.bufferCache.clear();
    this.pendingLoads.clear();

    if (this.listener) {
      this.listener.parent?.remove(this.listener);
      this.listener = null;
    }
    if (this.attachedScene) {
      this.attachedScene.remove(this.audioRoot);
      this.attachedScene = null;
    }
    this.attachedCamera = null;

    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {
        // Ignore close races
      });
    }
    this.ctx = null;
  }
}

function buildPinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * 3.0);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + white * 0.029;
    b1 = 0.985 * b1 + white * 0.032;
    b2 = 0.95 * b2 + white * 0.048;
    data[i] = (b0 + b1 + b2 + white * 0.016) * 1.45;
  }
  crossfadeLoopEdges(data, Math.floor(ctx.sampleRate * 0.12));
  return buffer;
}

function buildRiverFlowBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 4.0);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  let low = 0;
  let mid = 0;
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = Math.random() * 2 - 1;
    low = low * 0.992 + white * 0.036;
    mid = mid * 0.935 + white * 0.085;
    const highRipple = (white - prev) * 0.018;
    prev = white;

    // Gentle river surge undulation so looping sounds organic
    const surge = 0.78 + 0.14 * Math.sin(t * Math.PI * 0.5) + 0.08 * Math.sin(t * Math.PI * 1.5);
    data[i] = Math.max(-0.95, Math.min(0.95, (low * 1.85 + mid * 0.85 + highRipple) * surge));
  }
  crossfadeLoopEdges(data, Math.floor(sr * 0.18));
  return buffer;
}

function buildRiverSplashBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 3.5);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  let lp = 0;
  let hpState = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = Math.random() * 2 - 1;
    lp = lp * 0.88 + white * 0.12;
    const bubble = lp - hpState;
    hpState = hpState * 0.965 + lp * 0.035;
    const lap = 0.65 + 0.35 * Math.max(0, Math.sin(t * Math.PI * (2 / 3.5) * 3));
    data[i] = Math.max(-0.9, Math.min(0.9, (bubble * 2.1 + lp * 0.35) * lap));
  }
  crossfadeLoopEdges(data, Math.floor(sr * 0.16));
  return buffer;
}

function buildCourtyardAirBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 4.0);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  let air = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = Math.random() * 2 - 1;
    air = air * 0.996 + white * 0.014;
    const warmHum = Math.sin(2 * Math.PI * 110 * t) * 0.008 + Math.sin(2 * Math.PI * 165 * t) * 0.005;
    data[i] = air * 1.15 + warmHum;
  }
  crossfadeLoopEdges(data, Math.floor(sr * 0.18));
  return buffer;
}

function buildRainStoneBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 3.0);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  let prev = 0;
  let body = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    body = body * 0.91 + white * 0.09;
    const hiss = (white - prev) * 0.14;
    prev = white;
    const drop = Math.random() < 0.005 ? (Math.random() * 2 - 1) * 0.42 : 0;
    data[i] = Math.max(-0.92, Math.min(0.92, body * 0.72 + hiss + drop));
  }
  crossfadeLoopEdges(data, Math.floor(sr * 0.14));
  return buffer;
}

function buildRainRoofBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 2.5);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  let body = 0;
  let pingEnv = 0;
  let pingPhase = 0;
  let pingFreq = 980;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    body = body * 0.86 + white * 0.14;
    if (Math.random() < 0.0035) {
      pingEnv = 0.22;
      pingFreq = 720 + Math.random() * 900;
    }
    pingPhase += (2 * Math.PI * pingFreq) / sr;
    const ping = Math.sin(pingPhase) * pingEnv;
    pingEnv *= 0.9965;
    data[i] = Math.max(-0.9, Math.min(0.9, body * 0.65 + ping));
  }
  crossfadeLoopEdges(data, Math.floor(sr * 0.12));
  return buffer;
}

function buildWindCanopyBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 4.0);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  let low = 0;
  let leaf = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = Math.random() * 2 - 1;
    low = low * 0.994 + white * 0.025;
    leaf = leaf * 0.89 + white * 0.045;
    const gust = 0.7 + 0.3 * Math.sin(t * Math.PI * 0.5);
    data[i] = Math.max(-0.9, Math.min(0.9, (low * 1.45 + leaf * 0.42) * gust));
  }
  crossfadeLoopEdges(data, Math.floor(sr * 0.18));
  return buffer;
}

function buildTanpuraPadBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 6.0);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  // Pa - Sa - Sa - Sa gentle meditative fifth harmonic drone around C#2 (138.59 Hz)
  const freqs = [138.59, 207.65, 277.18, 415.3];
  const weights = [0.22, 0.16, 0.11, 0.05];
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    let sum = 0;
    for (let j = 0; j < freqs.length; j++) {
      const shimmer = 0.85 + 0.15 * Math.sin(2 * Math.PI * (0.1667 * (j + 1)) * t);
      sum += Math.sin(2 * Math.PI * freqs[j] * t) * weights[j] * shimmer;
    }
    data[i] = sum * 0.35;
  }
  crossfadeLoopEdges(data, Math.floor(sr * 0.25));
  return buffer;
}

function buildTempleBellBuffer(
  ctx: AudioContext,
  fundamentalHz: number,
  durationSec: number,
): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * durationSec);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  // Cast bronze bell inharmonic partials
  const partials = [
    { ratio: 0.5, amp: 0.28, decay: 0.85 },
    { ratio: 1.0, amp: 0.52, decay: 0.95 },
    { ratio: 1.19, amp: 0.24, decay: 1.35 },
    { ratio: 1.5, amp: 0.2, decay: 1.65 },
    { ratio: 2.0, amp: 0.32, decay: 1.45 },
    { ratio: 2.75, amp: 0.14, decay: 2.2 },
    { ratio: 3.4, amp: 0.09, decay: 2.9 },
  ];

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const attack = Math.min(1, t / 0.008);
    let sample = 0;
    for (let p = 0; p < partials.length; p++) {
      const part = partials[p];
      const freq = fundamentalHz * part.ratio;
      sample += Math.sin(2 * Math.PI * freq * t) * part.amp * Math.exp(-t * part.decay);
    }
    // Initial brass clapper transient
    const strike = t < 0.02 ? (Math.random() * 2 - 1) * 0.25 * Math.exp(-t * 140) : 0;
    const tailFade = t > durationSec - 0.15 ? Math.max(0, (durationSec - t) / 0.15) : 1;
    data[i] = Math.max(-0.95, Math.min(0.95, (sample * 0.62 + strike) * attack * tailFade));
  }
  return buffer;
}

function crossfadeLoopEdges(data: Float32Array, fadeSamples: number): void {
  const n = Math.min(fadeSamples, Math.floor(data.length / 4));
  if (n <= 1) return;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const tailIdx = data.length - n + i;
    const startSample = data[i];
    const tailSample = data[tailIdx];
    data[i] = startSample * t + tailSample * (1 - t);
    data[tailIdx] = tailSample * t + startSample * (1 - t);
  }
}
