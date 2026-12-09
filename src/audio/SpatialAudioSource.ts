import * as THREE from 'three';
import { shouldSourceBeActive } from './audioSettings';

export interface SpatialSourceOptions {
  id: string;
  position: THREE.Vector3;
  refDistance?: number;
  maxDistance?: number;
  rolloffFactor?: number;
  coneInnerAngle?: number;
  coneOuterAngle?: number;
  coneOuterGain?: number;
  loop?: boolean;
  cooldownSec?: number;
}

/**
 * Reusable 3D spatial emitter anchored in Three.js world coordinates.
 * Handles distance activation/culling, smooth gain ramping, HRTF vs stereo fallback,
 * duplicate playback guards, and clean GPU/WebAudio disposal.
 */
export class SpatialAudioSource {
  public readonly id: string;
  public readonly anchor: THREE.Object3D;
  public readonly positional: THREE.PositionalAudio;

  private readonly refDistance: number;
  private readonly maxDistance: number;
  private readonly rolloffFactor: number;
  private readonly loop: boolean;
  private readonly cooldownSec: number;

  private attachedBus: AudioNode | null = null;
  private active = false;
  private spatialEnabled = true;
  private currentGain = 0;
  private lastPlayedSec = -999;

  constructor(listener: THREE.AudioListener, options: SpatialSourceOptions) {
    this.id = options.id;
    this.refDistance = options.refDistance ?? 8;
    this.maxDistance = options.maxDistance ?? 110;
    this.rolloffFactor = options.rolloffFactor ?? 1.15;
    this.loop = options.loop ?? false;
    this.cooldownSec = options.cooldownSec ?? 0.05;

    this.anchor = new THREE.Object3D();
    this.anchor.name = `spatial-audio-${options.id}`;
    this.anchor.position.copy(options.position);

    this.positional = new THREE.PositionalAudio(listener);
    this.positional.setRefDistance(this.refDistance);
    this.positional.setMaxDistance(this.maxDistance);
    this.positional.setRolloffFactor(this.rolloffFactor);
    this.positional.setDistanceModel('inverse');
    this.positional.setLoop(this.loop);
    this.positional.setVolume(0);

    if (options.coneInnerAngle !== undefined) {
      this.positional.setDirectionalCone(
        options.coneInnerAngle,
        options.coneOuterAngle ?? 230,
        options.coneOuterGain ?? 0.35,
      );
    }

    try {
      this.positional.panner.panningModel = 'HRTF';
    } catch {
      this.positional.panner.panningModel = 'equalpower';
    }

    this.anchor.add(this.positional);
  }

  public connectToBus(bus: AudioNode): void {
    if (this.attachedBus === bus) return;
    try {
      const output = this.positional.getOutput();
      output.disconnect();
      output.connect(bus);
      this.attachedBus = bus;
    } catch {
      // Fallback to listener input if disconnect fails
    }
  }

  public setPosition(x: number, y: number, z: number): void {
    this.anchor.position.set(x, y, z);
  }

  public setSpatialMode(enabled: boolean): void {
    if (this.spatialEnabled === enabled) return;
    this.spatialEnabled = enabled;
    this.positional.setRolloffFactor(enabled ? this.rolloffFactor : 0.18);
    try {
      this.positional.panner.panningModel = enabled ? 'HRTF' : 'equalpower';
    } catch {
      this.positional.panner.panningModel = 'equalpower';
    }
  }

  public isActive(): boolean {
    return this.active;
  }

  public getMaxDistance(): number {
    return this.maxDistance;
  }

  /**
   * Updates distance-based activation/culling for looping beds and prevents playing
   * out-of-range emitters.
   */
  public updateLoopState(
    listenerPos: THREE.Vector3,
    buffer: AudioBuffer | null,
    targetGain: number,
    smoothingSec = 0.2,
  ): boolean {
    const dist = this.anchor.position.distanceTo(listenerPos);
    const shouldActivate = shouldSourceBeActive(dist, this.maxDistance, this.active, 8);
    this.active = shouldActivate;

    const ctx = this.positional.context;
    if (!ctx || ctx.state !== 'running') {
      return false;
    }

    if (shouldActivate && targetGain > 0.002 && buffer) {
      if (this.positional.buffer !== buffer) {
        this.positional.setBuffer(buffer);
      }
      if (!this.positional.isPlaying) {
        try {
          this.positional.setLoop(true);
          this.positional.offset = Math.random() * Math.max(0.1, buffer.duration * 0.8);
          this.positional.play();
        } catch {
          // Ignore edge cases during context transitions
        }
      }
      this.setTargetGain(targetGain, smoothingSec);
      return true;
    }

    this.setTargetGain(0, 0.14);
    if (!shouldActivate && this.positional.isPlaying && this.currentGain < 0.003) {
      try {
        this.positional.stop();
      } catch {
        // Ignore stop errors
      }
    }
    return false;
  }

  /**
   * Triggers a non-overlapping 3D one-shot effect (bird chirp, temple bell, thunder, gate latch).
   */
  public triggerOneShot(
    listenerPos: THREE.Vector3,
    buffer: AudioBuffer,
    volume: number,
    playbackRate = 1.0,
  ): boolean {
    const ctx = this.positional.context;
    if (!ctx || ctx.state !== 'running') return false;

    const dist = this.anchor.position.distanceTo(listenerPos);
    if (dist > this.maxDistance) return false;

    const now = ctx.currentTime;
    if (now - this.lastPlayedSec < this.cooldownSec) {
      return false;
    }
    this.lastPlayedSec = now;
    this.active = true;

    // Prevent overlapping on the same PositionalAudio source
    if (this.positional.isPlaying) {
      try {
        this.positional.stop();
      } catch {
        // Ignore
      }
    }

    this.positional.setBuffer(buffer);
    this.positional.setLoop(false);
    this.positional.setPlaybackRate(playbackRate);
    this.positional.gain.gain.cancelScheduledValues(now);
    this.positional.gain.gain.setValueAtTime(Math.max(0.001, volume), now);
    this.currentGain = volume;

    try {
      this.positional.play();
      return true;
    } catch {
      return false;
    }
  }

  public setTargetGain(target: number, timeConstant = 0.18): void {
    const clamped = Math.max(0, Math.min(1.5, target));
    this.currentGain = clamped;
    const ctx = this.positional.context;
    if (!ctx) return;
    const param = this.positional.gain.gain;
    param.setTargetAtTime(clamped, ctx.currentTime, Math.max(0.02, timeConstant));
  }

  public getCurrentGain(): number {
    return this.currentGain;
  }

  public dispose(): void {
    try {
      if (this.positional.isPlaying) {
        this.positional.stop();
      }
      this.positional.disconnect();
    } catch {
      // Ignore cleanup warnings
    }
    this.anchor.remove(this.positional);
    this.anchor.parent?.remove(this.anchor);
    this.attachedBus = null;
  }
}
