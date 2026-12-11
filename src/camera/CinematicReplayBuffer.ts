import type { MovementGait } from '../types/explorer';
import { clamp, lerp } from '../world/terrainMath';

export interface ReplayFrame {
  timeSec: number;
  x: number;
  y: number;
  z: number;
  visualY: number;
  yaw: number;
  characterYaw: number;
  gait: MovementGait;
  planarSpeed: number;
  camX: number;
  camY: number;
  camZ: number;
  camPitch: number;
  fov: number;
}

export const REPLAY_SAMPLE_HZ = 15;
export const REPLAY_SAMPLE_INTERVAL_SEC = 1 / REPLAY_SAMPLE_HZ;

function lerpAngle(a: number, b: number, t: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Bounded-memory rolling buffer recording only local player kinematics and camera pose.
 * Automatically trims old frames beyond `maxDurationSec` so memory stays strictly bounded.
 */
export class CinematicReplayBuffer {
  private frames: ReplayFrame[] = [];
  private maxDurationSec: number;
  private lastSampleTimeSec = -Infinity;

  constructor(maxDurationSec = 30) {
    this.maxDurationSec = clamp(maxDurationSec, 10, 90);
  }

  public setMaxDurationSec(seconds: number): void {
    this.maxDurationSec = clamp(seconds, 10, 90);
    this.pruneOldFrames();
  }

  public getMaxDurationSec(): number {
    return this.maxDurationSec;
  }

  public clear(): void {
    this.frames = [];
    this.lastSampleTimeSec = -Infinity;
  }

  public getFrameCount(): number {
    return this.frames.length;
  }

  public getRecordedDurationSec(): number {
    if (this.frames.length < 2) return 0;
    return Math.max(0, this.frames[this.frames.length - 1].timeSec - this.frames[0].timeSec);
  }

  public getTimeRange(): { startSec: number; endSec: number; durationSec: number } {
    if (this.frames.length === 0) {
      return { startSec: 0, endSec: 0, durationSec: 0 };
    }
    const startSec = this.frames[0].timeSec;
    const endSec = this.frames[this.frames.length - 1].timeSec;
    return {
      startSec,
      endSec,
      durationSec: Math.max(0, endSec - startSec),
    };
  }

  public recordSample(frame: ReplayFrame, force = false): boolean {
    if (!force && frame.timeSec - this.lastSampleTimeSec < REPLAY_SAMPLE_INTERVAL_SEC) {
      return false;
    }
    this.lastSampleTimeSec = frame.timeSec;
    this.frames.push({ ...frame });
    this.pruneOldFrames();
    return true;
  }

  public getFrames(): ReadonlyArray<ReplayFrame> {
    return this.frames;
  }

  public sampleNormalized(progress01: number): ReplayFrame | null {
    if (this.frames.length === 0) return null;
    if (this.frames.length === 1) return this.frames[0];
    const range = this.getTimeRange();
    const targetTime = range.startSec + clamp(progress01, 0, 1) * range.durationSec;
    return sampleReplayFramesAt(this.frames, targetTime);
  }

  private pruneOldFrames(): void {
    if (this.frames.length < 2) return;
    const newest = this.frames[this.frames.length - 1].timeSec;
    const cutoff = newest - this.maxDurationSec;
    const hardMaxFrames = Math.ceil(this.maxDurationSec * REPLAY_SAMPLE_HZ) + 16;

    let trimIdx = 0;
    while (trimIdx < this.frames.length - 2 && this.frames[trimIdx].timeSec < cutoff) {
      trimIdx++;
    }
    if (this.frames.length - trimIdx > hardMaxFrames) {
      trimIdx = this.frames.length - hardMaxFrames;
    }
    if (trimIdx > 0) {
      this.frames.splice(0, trimIdx);
    }
  }
}

export function sampleReplayFramesAt(
  frames: ReadonlyArray<ReplayFrame>,
  targetTimeSec: number,
): ReplayFrame | null {
  if (frames.length === 0) return null;
  if (frames.length === 1) return frames[0];
  if (targetTimeSec <= frames[0].timeSec) return frames[0];
  if (targetTimeSec >= frames[frames.length - 1].timeSec) {
    return frames[frames.length - 1];
  }

  // Binary search for bracketing frames
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].timeSec <= targetTimeSec) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const a = frames[lo];
  const b = frames[hi];
  const span = Math.max(1e-5, b.timeSec - a.timeSec);
  const t = clamp((targetTimeSec - a.timeSec) / span, 0, 1);

  return {
    timeSec: lerp(a.timeSec, b.timeSec, t),
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    visualY: lerp(a.visualY, b.visualY, t),
    yaw: lerpAngle(a.yaw, b.yaw, t),
    characterYaw: lerpAngle(a.characterYaw, b.characterYaw, t),
    gait: t < 0.5 ? a.gait : b.gait,
    planarSpeed: lerp(a.planarSpeed, b.planarSpeed, t),
    camX: lerp(a.camX, b.camX, t),
    camY: lerp(a.camY, b.camY, t),
    camZ: lerp(a.camZ, b.camZ, t),
    camPitch: lerp(a.camPitch, b.camPitch, t),
    fov: lerp(a.fov, b.fov, t),
  };
}
