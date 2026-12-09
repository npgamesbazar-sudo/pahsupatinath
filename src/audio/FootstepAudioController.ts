import type { PlayerPhysicsState } from '../physics/PlayerPhysicsController';
import type { SurfaceKind } from '../types/explorer';
import type { AudioManager } from './AudioManager';
import { computeFootstepProfile } from './audioSettings';

const SURFACES: SurfaceKind[] = ['stone', 'stairs', 'grass', 'wood', 'earth'];

/**
 * Handles physically grounded footsteps across 5 surfaces, subtle cloth rustle,
 * wet weather puddle splashes, jump takeoffs, and impact-scaled landings.
 * Strictly zero footsteps when player is idle or airborne.
 */
export class FootstepAudioController {
  private lastFootstepSurface: SurfaceKind | null = null;
  private lastFootstepAtMs = 0;
  private initialized = false;

  public ensureInitialized(manager: AudioManager): void {
    if (this.initialized) return;
    if (!manager.getContext()) return;

    for (let s = 0; s < SURFACES.length; s++) {
      const surface = SURFACES[s];
      manager.getOrSynthesizeBuffer(`footstep-${surface}-0`, (c) => buildFootstepBuffer(c, surface, 0));
      manager.getOrSynthesizeBuffer(`footstep-${surface}-1`, (c) => buildFootstepBuffer(c, surface, 1));
    }
    manager.getOrSynthesizeBuffer('footstep-puddle', buildPuddleSplashBuffer);
    manager.getOrSynthesizeBuffer('footstep-cloth', buildClothRustleBuffer);
    manager.getOrSynthesizeBuffer('player-jump', buildJumpBuffer);
    manager.getOrSynthesizeBuffer('player-land', buildLandingBuffer);

    this.initialized = true;
  }

  public update(
    manager: AudioManager,
    physics: Pick<
      PlayerPhysicsState,
      | 'stepAudioTriggered'
      | 'planarSpeed'
      | 'isGrounded'
      | 'surface'
      | 'gait'
      | 'justJumped'
      | 'justLanded'
      | 'impactSpeed'
    >,
    wetness: number,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);

    if (physics.justJumped) {
      this.playOneShotOnFootstepBus(manager, 'player-jump', 0.24, 1.0);
    }

    if (physics.justLanded) {
      const intensity = Math.min(1.0, Math.max(0.28, physics.impactSpeed / 11));
      const pitch = physics.surface === 'grass' ? 0.86 : physics.surface === 'wood' ? 0.94 : 1.04;
      this.playOneShotOnFootstepBus(manager, 'player-land', 0.36 * intensity, pitch);
      if (wetness > 0.25 && physics.surface !== 'wood') {
        this.playOneShotOnFootstepBus(manager, 'footstep-puddle', 0.16 * intensity * wetness, 1.0);
      }
      this.lastFootstepSurface = physics.surface;
      this.lastFootstepAtMs = Date.now();
      return;
    }

    if (!physics.stepAudioTriggered) return;

    const profile = computeFootstepProfile(
      physics.surface,
      physics.gait,
      physics.isGrounded,
      physics.planarSpeed,
      wetness,
    );
    if (!profile) return;

    const variant = Math.random() < 0.5 ? 0 : 1;
    const jitter = 0.94 + Math.random() * 0.12;

    this.playOneShotOnFootstepBus(
      manager,
      `footstep-${physics.surface}-${variant}`,
      0.26 * profile.gain,
      profile.pitchScale * jitter,
    );

    if (profile.clothGain > 0.05) {
      this.playOneShotOnFootstepBus(
        manager,
        'footstep-cloth',
        0.12 * profile.clothGain,
        0.95 + Math.random() * 0.1,
      );
    }

    if (profile.wetSplashGain > 0.03) {
      this.playOneShotOnFootstepBus(
        manager,
        'footstep-puddle',
        0.18 * profile.wetSplashGain,
        0.92 + Math.random() * 0.18,
      );
    }

    this.lastFootstepSurface = physics.surface;
    this.lastFootstepAtMs = Date.now();
  }

  private playOneShotOnFootstepBus(
    manager: AudioManager,
    bufferKey: string,
    gainValue: number,
    playbackRate: number,
  ): void {
    const ctx = manager.getContext();
    const bus = manager.getBus('footsteps');
    const buffer = manager.getBuffer(bufferKey);
    if (!ctx || !bus || !buffer || ctx.state !== 'running') return;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = playbackRate;

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0.001, Math.min(1.0, gainValue));

    src.connect(gain);
    gain.connect(bus);
    src.start(ctx.currentTime);
  }

  public getLastFootstepInfo(): { surface: SurfaceKind | null; atMs: number } {
    return {
      surface: this.lastFootstepSurface,
      atMs: this.lastFootstepAtMs,
    };
  }

  public dispose(): void {
    this.initialized = false;
  }
}

function buildFootstepBuffer(ctx: AudioContext, surface: SurfaceKind, variant: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = surface === 'wood' ? 0.13 : surface === 'grass' ? 0.11 : 0.1;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  const pitchMod = variant === 0 ? 1.0 : 1.07;
  let noiseLp = 0;

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = Math.random() * 2 - 1;
    noiseLp = noiseLp * 0.72 + white * 0.28;

    let body = 0;
    let grit = 0;
    if (surface === 'stone' || surface === 'stairs') {
      const f = (surface === 'stairs' ? 165 : 138) * pitchMod * Math.exp(-t * 14);
      body = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 42) * 0.55;
      grit = (white - noiseLp * 0.5) * Math.exp(-t * 68) * 0.45;
    } else if (surface === 'wood') {
      const f = 96 * pitchMod * Math.exp(-t * 9);
      body = (Math.sin(2 * Math.PI * f * t) * 0.65 + Math.sin(2 * Math.PI * f * 2.1 * t) * 0.22) * Math.exp(-t * 28);
      grit = noiseLp * Math.exp(-t * 50) * 0.24;
    } else if (surface === 'earth') {
      const f = 82 * pitchMod * Math.exp(-t * 11);
      body = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 34) * 0.44;
      grit = noiseLp * Math.exp(-t * 38) * 0.48;
    } else {
      // grass
      body = Math.sin(2 * Math.PI * 64 * pitchMod * t) * Math.exp(-t * 44) * 0.22;
      grit = (white - noiseLp * 0.35) * Math.exp(-t * 26) * 0.42;
    }

    const attack = Math.min(1, t / 0.004);
    data[i] = Math.max(-0.92, Math.min(0.92, (body + grit) * attack));
  }
  return buffer;
}

function buildPuddleSplashBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.16;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  let prev = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = Math.random() * 2 - 1;
    const splash = (white - prev * 0.6) * Math.exp(-t * 18);
    prev = white;
    data[i] = Math.max(-0.9, Math.min(0.9, splash * 0.55));
  }
  return buffer;
}

function buildClothRustleBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.09;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  let lp = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = Math.random() * 2 - 1;
    lp = lp * 0.65 + white * 0.35;
    const env = Math.sin((t / dur) * Math.PI);
    data[i] = (white - lp) * env * 0.25;
  }
  return buffer;
}

function buildJumpBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.12;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const freq = 98 + t * 820;
    phase += (2 * Math.PI * freq) / sr;
    data[i] = Math.sin(phase) * Math.exp(-t * 22) * 0.34;
  }
  return buffer;
}

function buildLandingBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.18;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);
  let noise = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = Math.random() * 2 - 1;
    noise = noise * 0.8 + white * 0.2;
    const thump = Math.sin(2 * Math.PI * (115 * Math.exp(-t * 9)) * t) * Math.exp(-t * 20);
    data[i] = Math.max(-0.92, Math.min(0.92, thump * 0.65 + noise * Math.exp(-t * 28) * 0.38));
  }
  return buffer;
}
