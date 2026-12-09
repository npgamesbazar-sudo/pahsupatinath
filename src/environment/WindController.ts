export interface WindState {
  directionDeg: number;
  directionRad: number;
  dirX: number;
  dirZ: number;
  baseSpeedMps: number;
  gustMultiplier: number;
  effectiveSpeedMps: number;
  swayStrength: number;
  cloudDriftX: number;
  cloudDriftZ: number;
  rainSlantX: number;
  rainSlantZ: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function wrapDeg(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

function shortestAngleDiffDeg(from: number, to: number): number {
  const diff = ((to - from + 540) % 360) - 180;
  return diff;
}

export class WindController {
  private currentDeg = 225;
  private currentStrength = 0.28;
  private elapsed = 0;
  private state: WindState;

  constructor(initialDeg = 225, initialStrength = 0.28) {
    this.currentDeg = wrapDeg(initialDeg);
    this.currentStrength = clamp(initialStrength, 0, 1);
    this.state = this.computeState(0);
  }

  public update(
    dt: number,
    targetDeg: number,
    targetStrength: number,
    weatherWindBoost = 0,
  ): WindState {
    this.elapsed += dt;
    const smoothRate = 1 - Math.exp(-Math.max(0.001, dt) * 1.4);

    const diff = shortestAngleDiffDeg(this.currentDeg, wrapDeg(targetDeg));
    this.currentDeg = wrapDeg(this.currentDeg + diff * smoothRate);

    const goalStrength = clamp(targetStrength + weatherWindBoost, 0, 1.35);
    this.currentStrength += (goalStrength - this.currentStrength) * smoothRate;

    this.state = this.computeState(weatherWindBoost);
    return this.state;
  }

  private computeState(weatherWindBoost: number): WindState {
    const dirRad = (this.currentDeg * Math.PI) / 180;
    const dirX = Math.sin(dirRad);
    const dirZ = Math.cos(dirRad);

    // Organic Bagmati valley breeze gusts
    const gustRaw =
      Math.sin(this.elapsed * 0.41) * 0.48 +
      Math.sin(this.elapsed * 1.07 + 1.3) * 0.34 +
      Math.cos(this.elapsed * 2.13 + 0.5) * 0.18;
    const gustAmp = 0.14 + weatherWindBoost * 0.28;
    const gustMultiplier = clamp(1.0 + gustRaw * gustAmp, 0.72, 1.65);

    const baseSpeedMps = 1.2 + this.currentStrength * 11.5;
    const effectiveSpeedMps = baseSpeedMps * gustMultiplier;
    const swayStrength = clamp(0.14 + this.currentStrength * 0.78, 0.08, 1.25) * gustMultiplier;

    const cloudSpeed = 1.4 + effectiveSpeedMps * 0.45;
    const slantScale = clamp(effectiveSpeedMps * 0.24, 0.25, 4.4);

    return {
      directionDeg: this.currentDeg,
      directionRad: dirRad,
      dirX,
      dirZ,
      baseSpeedMps,
      gustMultiplier,
      effectiveSpeedMps,
      swayStrength,
      cloudDriftX: dirX * cloudSpeed,
      cloudDriftZ: dirZ * cloudSpeed,
      rainSlantX: dirX * slantScale,
      rainSlantZ: dirZ * slantScale,
    };
  }

  public getState(): WindState {
    return this.state;
  }
}
