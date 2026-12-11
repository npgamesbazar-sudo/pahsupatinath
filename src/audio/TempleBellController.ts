import * as THREE from 'three';
import type { DayNightState } from '../environment/DayNightController';
import type { WeatherState } from '../environment/WeatherManager';
import { COURTYARD_Y, pagodaLocalToWorld } from '../world/terrainMath';
import type { AudioManager } from './AudioManager';
import { computeBellActivity } from './audioSettings';
import type { SpatialAudioSource } from './SpatialAudioSource';

interface BellEmitterDef {
  id: string;
  x: number;
  y: number;
  z: number;
  bufferKey: 'temple-bell-near' | 'temple-bell-deep' | 'temple-bell-distant';
  pitch: number;
  baseGain: number;
  refDistance: number;
  maxDistance: number;
}

const NORTH_BELL = pagodaLocalToWorld(-10.4, 6.9);
const SOUTH_BELL = pagodaLocalToWorld(-10.4, -6.9);
const SANCTUM_BELL = pagodaLocalToWorld(-5.5, 0);

const TEMPLE_BELL_EMITTERS: BellEmitterDef[] = [
  {
    id: 'courtyard-north-bell',
    x: NORTH_BELL.x,
    y: COURTYARD_Y + 2.1,
    z: NORTH_BELL.z,
    bufferKey: 'temple-bell-near',
    pitch: 1.0,
    baseGain: 0.36,
    refDistance: 7,
    maxDistance: 120,
  },
  {
    id: 'courtyard-south-bell',
    x: SOUTH_BELL.x,
    y: COURTYARD_Y + 2.1,
    z: SOUTH_BELL.z,
    bufferKey: 'temple-bell-deep',
    pitch: 0.96,
    baseGain: 0.36,
    refDistance: 7,
    maxDistance: 120,
  },
  {
    id: 'sanctum-chime',
    x: SANCTUM_BELL.x,
    y: COURTYARD_Y + 3.2,
    z: SANCTUM_BELL.z,
    bufferKey: 'temple-bell-near',
    pitch: 1.12,
    baseGain: 0.32,
    refDistance: 9,
    maxDistance: 145,
  },
  {
    id: 'bhuwaneshwari-bell',
    x: -12.2,
    y: COURTYARD_Y + 2.4,
    z: 29.8,
    bufferKey: 'temple-bell-distant',
    pitch: 1.06,
    baseGain: 0.3,
    refDistance: 6,
    maxDistance: 110,
  },
  {
    id: 'ram-mandir-bell',
    x: 63.5,
    y: 3.2,
    z: 65.0,
    bufferKey: 'temple-bell-distant',
    pitch: 0.92,
    baseGain: 0.34,
    refDistance: 8,
    maxDistance: 150,
  },
  {
    id: 'guhyeshwari-bell',
    x: 508.0,
    y: 12.6,
    z: -110.0,
    bufferKey: 'temple-bell-deep',
    pitch: 0.89,
    baseGain: 0.38,
    refDistance: 9,
    maxDistance: 165,
  },
  {
    id: 'goraknath-bell',
    x: 280.0,
    y: 42.6,
    z: -34.0,
    bufferKey: 'temple-bell-distant',
    pitch: 1.04,
    baseGain: 0.3,
    refDistance: 8,
    maxDistance: 135,
  },
];

const _listenerPos = new THREE.Vector3();

/**
 * Spatial temple bell, sanctuary chime, and timber gate foley controller.
 * Positions authentic multi-partial bronze bells across verified Pashupatinath shrines
 * and schedules non-overlapping rings based on Kathmandu ritual hours.
 */
export class TempleBellController {
  private emitters: Array<{ def: BellEmitterDef; source: SpatialAudioSource }> = [];
  private gateSource: SpatialAudioSource | null = null;
  private initialized = false;
  private nextBellCooldown = 5.5;
  private lastBellActivity = 0.4;

  public ensureInitialized(manager: AudioManager): void {
    if (this.initialized || !manager.getListener()) return;

    this.emitters = [];
    for (let i = 0; i < TEMPLE_BELL_EMITTERS.length; i++) {
      const def = TEMPLE_BELL_EMITTERS[i];
      const source = manager.createSpatialSource('bells', {
        id: `bell-${def.id}`,
        position: new THREE.Vector3(def.x, def.y, def.z),
        refDistance: def.refDistance,
        maxDistance: def.maxDistance,
        rolloffFactor: 1.0,
        loop: false,
        cooldownSec: 2.2,
      });
      if (source) {
        this.emitters.push({ def, source });
      }
    }

    this.gateSource = manager.createSpatialSource('environment', {
      id: 'temple-gate-foley',
      position: new THREE.Vector3(-32.8, 1.6, -25.0),
      refDistance: 4,
      maxDistance: 48,
      rolloffFactor: 1.2,
      loop: false,
      cooldownSec: 0.25,
    });

    this.initialized = true;
  }

  public update(
    dt: number,
    manager: AudioManager,
    playerX: number,
    playerY: number,
    playerZ: number,
    dayNight: Pick<DayNightState, 'hours'>,
    weather: Pick<WeatherState, 'rainRate'>,
  ): void {
    const activity = computeBellActivity(dayNight.hours, weather.rainRate);
    this.lastBellActivity = Number(activity.toFixed(3));

    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);

    this.nextBellCooldown -= dt * (0.45 + activity * 1.45);
    if (this.nextBellCooldown <= 0) {
      this.nextBellCooldown = 7.5 + Math.random() * 11.0;
      _listenerPos.set(playerX, playerY + 1.4, playerZ);
      this.ringScheduledBell(manager, _listenerPos, activity);
    }
  }

  private ringScheduledBell(
    manager: AudioManager,
    listenerPos: THREE.Vector3,
    activity: number,
  ): void {
    if (this.emitters.length === 0) return;

    // Collect in-range bells to pick a natural courtyard or distant shrine emitter
    const candidates: Array<{ def: BellEmitterDef; source: SpatialAudioSource }> = [];
    for (let i = 0; i < this.emitters.length; i++) {
      const e = this.emitters[i];
      if (e.source.anchor.position.distanceTo(listenerPos) <= e.def.maxDistance) {
        candidates.push(e);
      }
    }
    if (candidates.length === 0) return;

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    const buffer = manager.getBuffer(chosen.def.bufferKey);
    if (!buffer) return;

    const vol = chosen.def.baseGain * (0.55 + activity * 0.45);
    const rate = chosen.def.pitch * (0.985 + Math.random() * 0.03);
    chosen.source.triggerOneShot(listenerPos, buffer, vol, rate);
  }

  public playZoneArrivalChime(
    manager: AudioManager,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);
    if (this.emitters.length === 0) return;

    _listenerPos.set(playerX, playerY + 1.4, playerZ);

    // Find closest bell to the player so zone transitions chime from the actual nearby shrine
    let best = this.emitters[0];
    let bestDist = best.source.anchor.position.distanceTo(_listenerPos);
    for (let i = 1; i < this.emitters.length; i++) {
      const d = this.emitters[i].source.anchor.position.distanceTo(_listenerPos);
      if (d < bestDist) {
        bestDist = d;
        best = this.emitters[i];
      }
    }

    const buffer = manager.getBuffer('temple-bell-near');
    if (buffer) {
      best.source.triggerOneShot(_listenerPos, buffer, 0.24, 1.06);
    }
  }

  public ringInteractiveBell(
    manager: AudioManager,
    bellId: string,
    bellX: number,
    bellY: number,
    bellZ: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    pitch = 1.0,
    deepTone = false,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);

    _listenerPos.set(playerX, playerY + 1.4, playerZ);

    let entry = this.emitters.find((e) => e.def.id === bellId);
    if (!entry) {
      const source = manager.createSpatialSource('bells', {
        id: `bell-${bellId}`,
        position: new THREE.Vector3(bellX, bellY, bellZ),
        refDistance: 7,
        maxDistance: 135,
        rolloffFactor: 1.0,
        loop: false,
        cooldownSec: 0.45,
      });
      if (source) {
        entry = {
          def: {
            id: bellId,
            x: bellX,
            y: bellY,
            z: bellZ,
            bufferKey: deepTone ? 'temple-bell-deep' : 'temple-bell-near',
            pitch,
            baseGain: 0.62,
            refDistance: 7,
            maxDistance: 135,
          },
          source,
        };
        this.emitters.push(entry);
      }
    }

    const bufKey = deepTone ? 'temple-bell-deep' : 'temple-bell-near';
    const buffer = manager.getBuffer(bufKey);
    if (entry && buffer) {
      entry.source.setPosition(bellX, bellY, bellZ);
      entry.source.triggerOneShot(
        _listenerPos,
        buffer,
        0.64,
        pitch * (0.985 + Math.random() * 0.03),
      );
    }
  }

  public playPrayerWheelSpin(
    manager: AudioManager,
    wheelX: number,
    wheelY: number,
    wheelZ: number,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);
    const ctx = manager.getContext();
    if (!ctx || ctx.state !== 'running') return;

    if (this.gateSource) {
      this.gateSource.setPosition(wheelX, wheelY + 1.1, wheelZ);
      _listenerPos.set(playerX, playerY + 1.4, playerZ);
    }

    const buffer = manager.getOrSynthesizeBuffer('prayer-wheel-spin', buildPrayerWheelBuffer);
    if (buffer && this.gateSource) {
      this.gateSource.triggerOneShot(_listenerPos, buffer, 0.42, 0.96 + Math.random() * 0.08);
    }
  }

  public playLockedDoorRattle(
    manager: AudioManager,
    doorX: number,
    doorY: number,
    doorZ: number,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);
    const ctx = manager.getContext();
    if (!ctx || ctx.state !== 'running') return;

    if (this.gateSource) {
      this.gateSource.setPosition(doorX, doorY + 1.2, doorZ);
      _listenerPos.set(playerX, playerY + 1.4, playerZ);
    }

    const buffer = manager.getOrSynthesizeBuffer('locked-door-rattle', buildLockedDoorBuffer);
    if (buffer && this.gateSource) {
      this.gateSource.triggerOneShot(_listenerPos, buffer, 0.48, 1.0);
    }
  }

  public playLampKindle(
    manager: AudioManager,
    lampX: number,
    lampY: number,
    lampZ: number,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);
    const ctx = manager.getContext();
    if (!ctx || ctx.state !== 'running') return;

    if (this.gateSource) {
      this.gateSource.setPosition(lampX, lampY + 1.2, lampZ);
      _listenerPos.set(playerX, playerY + 1.4, playerZ);
    }

    const buffer = manager.getOrSynthesizeBuffer('lamp-kindle-soft', buildLampKindleBuffer);
    if (buffer && this.gateSource) {
      this.gateSource.triggerOneShot(_listenerPos, buffer, 0.36, 1.0);
    }
  }

  public playJournalDiscovery(
    manager: AudioManager,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);
    const ctx = manager.getContext();
    if (!ctx || ctx.state !== 'running') return;

    if (this.gateSource) {
      this.gateSource.setPosition(playerX, playerY + 1.5, playerZ);
      _listenerPos.set(playerX, playerY + 1.4, playerZ);
    }

    const buffer = manager.getOrSynthesizeBuffer('journal-discovery-note', buildJournalNoteBuffer);
    if (buffer && this.gateSource) {
      this.gateSource.triggerOneShot(_listenerPos, buffer, 0.24, 1.0);
    }
  }

  public playGateSound(
    manager: AudioManager,
    gateX: number,
    gateY: number,
    gateZ: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    opening: boolean,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);
    const ctx = manager.getContext();
    const bus = manager.getBus('environment');
    if (!ctx || !bus || ctx.state !== 'running') return;

    if (this.gateSource) {
      this.gateSource.setPosition(gateX, gateY + 1.2, gateZ);
      _listenerPos.set(playerX, playerY + 1.4, playerZ);
    }

    // Short procedural timber creak & latch buffer triggered spatially at gate coordinates
    const buffer = manager.getOrSynthesizeBuffer(
      opening ? 'gate-open-wood' : 'gate-close-wood',
      (audioCtx) => buildWoodenGateBuffer(audioCtx, opening),
    );
    if (buffer && this.gateSource) {
      this.gateSource.triggerOneShot(_listenerPos, buffer, 0.55, 1.0);
    }
  }

  public getLastBellActivity(): number {
    return this.lastBellActivity;
  }

  public dispose(): void {
    this.emitters = [];
    this.gateSource = null;
    this.initialized = false;
  }
}

function buildWoodenGateBuffer(ctx: AudioContext, opening: boolean): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.34;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  let phase = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const freq = opening ? 128 + t * 140 : 185 - t * 165;
    phase += (2 * Math.PI * freq) / sr;
    const creak = Math.sin(phase + Math.sin(phase * 2.1) * 0.6) * Math.exp(-t * 6.5);
    const latchTime = opening ? 0.04 : 0.24;
    const latchDist = Math.abs(t - latchTime);
    const latch = latchDist < 0.025 ? (Math.random() * 2 - 1) * Math.exp(-latchDist * 140) * 0.5 : 0;
    data[i] = Math.max(-0.9, Math.min(0.9, creak * 0.34 + latch));
  }
  return buffer;
}

function buildPrayerWheelBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.72;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const whir = (Math.random() * 2 - 1) * 0.05 * Math.exp(-t * 2.6);
    const pulseA = Math.sin(2 * Math.PI * 660 * t) * Math.exp(-t * 6.5) * 0.22;
    const pulseB =
      t > 0.14 ? Math.sin(2 * Math.PI * 990 * (t - 0.14)) * Math.exp(-(t - 0.14) * 7.2) * 0.14 : 0;
    const tick =
      Math.abs((t % 0.14) - 0.07) < 0.005 ? Math.sin(2 * Math.PI * 240 * t) * 0.14 * Math.exp(-t * 2.8) : 0;
    data[i] = Math.max(-0.85, Math.min(0.85, whir + pulseA + pulseB + tick));
  }
  return buffer;
}

function buildLockedDoorBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.28;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const clack1 = Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 36) * 0.4;
    const clack2 = t > 0.09 ? Math.sin(2 * Math.PI * 225 * (t - 0.09)) * Math.exp(-(t - 0.09) * 42) * 0.34 : 0;
    const metallic = t > 0.08 ? Math.sin(2 * Math.PI * 520 * (t - 0.08)) * Math.exp(-(t - 0.08) * 30) * 0.15 : 0;
    data[i] = Math.max(-0.85, Math.min(0.85, clack1 + clack2 + metallic));
  }
  return buffer;
}

function buildLampKindleBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.45;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const puff = (Math.random() * 2 - 1) * 0.12 * Math.exp(-t * 14);
    const chime = Math.sin(2 * Math.PI * 740 * t) * Math.exp(-t * 8.5) * 0.18;
    const harmonic = Math.sin(2 * Math.PI * 1108.7 * t) * Math.exp(-t * 10) * 0.09;
    data[i] = Math.max(-0.8, Math.min(0.8, puff + chime + harmonic));
  }
  return buffer;
}

function buildJournalNoteBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 0.55;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const n1 = Math.sin(2 * Math.PI * 587.33 * t) * Math.exp(-t * 6.5) * 0.18;
    const n2 =
      t > 0.11 ? Math.sin(2 * Math.PI * 880 * (t - 0.11)) * Math.exp(-(t - 0.11) * 6.0) * 0.16 : 0;
    data[i] = Math.max(-0.75, Math.min(0.75, n1 + n2));
  }
  return buffer;
}
