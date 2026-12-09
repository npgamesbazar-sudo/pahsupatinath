import * as THREE from 'three';
import type { DayNightState } from '../environment/DayNightController';
import type { WeatherState } from '../environment/WeatherManager';
import { PAGODA_CENTER } from '../world/terrainMath';
import type { AudioManager } from './AudioManager';
import { computeWildlifeActivity, type WildlifeActivityLevels } from './audioSettings';
import type { SpatialAudioSource } from './SpatialAudioSource';

interface WildlifeHabitatDef {
  id: string;
  x: number;
  y: number;
  z: number;
  hasBirds: boolean;
  hasCrickets: boolean;
}

const WILDLIFE_HABITATS: WildlifeHabitatDef[] = [
  { id: 'mrigasthali-west', x: 96, y: 15, z: 18, hasBirds: true, hasCrickets: true },
  { id: 'mrigasthali-forest', x: 210, y: 34, z: -22, hasBirds: true, hasCrickets: true },
  { id: 'kailash-trees', x: 14, y: 21, z: -162, hasBirds: true, hasCrickets: true },
  { id: 'pagoda-eaves', x: PAGODA_CENTER.x, y: 12.5, z: PAGODA_CENTER.z, hasBirds: true, hasCrickets: false },
  { id: 'riverbank-north', x: 38, y: 1.8, z: 22, hasBirds: true, hasCrickets: true },
  { id: 'riverbank-south', x: 46, y: 2.2, z: 108, hasBirds: true, hasCrickets: true },
  { id: 'pancha-deval-garden', x: -28, y: 2.2, z: 146, hasBirds: true, hasCrickets: true },
];

const _listenerPos = new THREE.Vector3();

/**
 * Spatial birdsong & nocturnal insect/cricket controller anchored to trees, bushes,
 * and temple eaves; varies smoothly by Kathmandu time of day and suppresses during rain.
 */
export class WildlifeAudioController {
  private emitters: Array<{ def: WildlifeHabitatDef; source: SpatialAudioSource }> = [];
  private initialized = false;
  private birdCooldown = 2.6;
  private cricketCooldown = 2.0;
  private lastActivity: WildlifeActivityLevels = { birdActivity: 0.4, cricketActivity: 0 };

  public ensureInitialized(manager: AudioManager): void {
    if (this.initialized || !manager.getListener()) return;

    this.emitters = [];
    for (let i = 0; i < WILDLIFE_HABITATS.length; i++) {
      const hab = WILDLIFE_HABITATS[i];
      const source = manager.createSpatialSource('wildlife', {
        id: `wildlife-${hab.id}`,
        position: new THREE.Vector3(hab.x, hab.y, hab.z),
        refDistance: 10,
        maxDistance: 135,
        rolloffFactor: 0.95,
        loop: false,
        cooldownSec: 0.65,
      });
      if (source) {
        this.emitters.push({ def: hab, source });
      }
    }

    // Pre-synthesize 3 songbird call variants & 2 cricket chorus pulses
    manager.getOrSynthesizeBuffer('bird-chirp-0', (c) => buildBirdCallBuffer(c, 2250, 2));
    manager.getOrSynthesizeBuffer('bird-chirp-1', (c) => buildBirdCallBuffer(c, 2780, 3));
    manager.getOrSynthesizeBuffer('bird-chirp-2', (c) => buildBirdCallBuffer(c, 1950, 2));
    manager.getOrSynthesizeBuffer('cricket-pulse-0', (c) => buildCricketChorusBuffer(c, 3850));
    manager.getOrSynthesizeBuffer('cricket-pulse-1', (c) => buildCricketChorusBuffer(c, 4120));

    this.initialized = true;
  }

  public update(
    dt: number,
    manager: AudioManager,
    playerX: number,
    playerY: number,
    playerZ: number,
    dayNight: Pick<DayNightState, 'hours' | 'daylightFactor' | 'nightFactor'>,
    weather: Pick<WeatherState, 'rainRate' | 'cloudDarkness'>,
  ): void {
    const activity = computeWildlifeActivity(dayNight, weather);
    this.lastActivity = {
      birdActivity: Number(activity.birdActivity.toFixed(3)),
      cricketActivity: Number(activity.cricketActivity.toFixed(3)),
    };

    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);

    _listenerPos.set(playerX, playerY + 1.4, playerZ);

    if (activity.birdActivity > 0.14) {
      this.birdCooldown -= dt * (0.45 + activity.birdActivity * 1.3);
      if (this.birdCooldown <= 0) {
        this.birdCooldown = 3.2 + Math.random() * 5.2;
        this.triggerBirdCall(manager, _listenerPos, activity.birdActivity);
      }
    }

    if (activity.cricketActivity > 0.18) {
      this.cricketCooldown -= dt * (0.55 + activity.cricketActivity * 1.4);
      if (this.cricketCooldown <= 0) {
        this.cricketCooldown = 1.6 + Math.random() * 2.8;
        this.triggerCricketPulse(manager, _listenerPos, activity.cricketActivity);
      }
    }
  }

  private triggerBirdCall(
    manager: AudioManager,
    listenerPos: THREE.Vector3,
    activity: number,
  ): void {
    const eligible = this.emitters.filter(
      (e) => e.def.hasBirds && e.source.anchor.position.distanceTo(listenerPos) <= e.source.getMaxDistance(),
    );
    if (eligible.length === 0) return;

    const chosen = eligible[Math.floor(Math.random() * eligible.length)];
    const variant = Math.floor(Math.random() * 3);
    const buffer = manager.getBuffer(`bird-chirp-${variant}`);
    if (!buffer) return;

    const vol = Math.min(0.45, 0.14 + activity * 0.24);
    const rate = 0.94 + Math.random() * 0.14;
    chosen.source.triggerOneShot(listenerPos, buffer, vol, rate);
  }

  private triggerCricketPulse(
    manager: AudioManager,
    listenerPos: THREE.Vector3,
    activity: number,
  ): void {
    const eligible = this.emitters.filter(
      (e) => e.def.hasCrickets && e.source.anchor.position.distanceTo(listenerPos) <= e.source.getMaxDistance(),
    );
    if (eligible.length === 0) return;

    const chosen = eligible[Math.floor(Math.random() * eligible.length)];
    const variant = Math.floor(Math.random() * 2);
    const buffer = manager.getBuffer(`cricket-pulse-${variant}`);
    if (!buffer) return;

    const vol = Math.min(0.32, 0.08 + activity * 0.18);
    const rate = 0.96 + Math.random() * 0.08;
    chosen.source.triggerOneShot(listenerPos, buffer, vol, rate);
  }

  public getLastActivity(): WildlifeActivityLevels {
    return this.lastActivity;
  }

  public dispose(): void {
    this.emitters = [];
    this.initialized = false;
  }
}

function buildBirdCallBuffer(ctx: AudioContext, baseHz: number, notes: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.55;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  for (let n = 0; n < notes; n++) {
    const startSec = 0.03 + n * 0.15;
    const noteDur = 0.11;
    const fStart = baseHz * (n % 2 === 0 ? 1.0 : 1.14);
    const startIdx = Math.floor(startSec * sr);
    const noteLen = Math.min(len - startIdx, Math.floor(noteDur * sr));

    let phase = 0;
    for (let i = 0; i < noteLen; i++) {
      const tNorm = i / noteLen;
      const pitchSweep = 1 + 0.26 * Math.sin(tNorm * Math.PI) - 0.1 * tNorm;
      phase += (2 * Math.PI * fStart * pitchSweep) / sr;
      const env = Math.sin(tNorm * Math.PI);
      const sample = (Math.sin(phase) * 0.72 + Math.sin(phase * 2.0) * 0.18) * env * 0.42;
      data[startIdx + i] = Math.max(-0.9, Math.min(0.9, data[startIdx + i] + sample));
    }
  }
  return buffer;
}

function buildCricketChorusBuffer(ctx: AudioContext, carrierHz: number): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.42;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  for (let p = 0; p < 4; p++) {
    const startIdx = Math.floor((0.02 + p * 0.095) * sr);
    const pulseLen = Math.min(len - startIdx, Math.floor(0.062 * sr));
    let phase = 0;
    for (let i = 0; i < pulseLen; i++) {
      const tNorm = i / pulseLen;
      phase += (2 * Math.PI * (carrierHz + p * 35)) / sr;
      const flutter = 0.65 + 0.35 * Math.sin(tNorm * Math.PI * 6);
      const env = Math.sin(tNorm * Math.PI);
      data[startIdx + i] += Math.sin(phase) * env * flutter * 0.24;
    }
  }
  return buffer;
}
