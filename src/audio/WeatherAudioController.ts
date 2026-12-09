import * as THREE from 'three';
import type { WeatherState } from '../environment/WeatherManager';
import type { WindState } from '../environment/WindController';
import { COURTYARD_Y, PAGODA_CENTER, queryBagmatiRiver } from '../world/terrainMath';
import type { AudioManager } from './AudioManager';
import type { SpatialAudioSource } from './SpatialAudioSource';

const WIND_CANOPY_EMITTERS: ReadonlyArray<{ id: string; x: number; y: number; z: number }> = [
  { id: 'mrigasthali-wind', x: 135, y: 18, z: 12 },
  { id: 'kailash-wind', x: 16, y: 20, z: -158 },
  { id: 'pancha-wind', x: -34, y: 3, z: 145 },
  { id: 'guhyeshwari-wind', x: 482, y: 14, z: -115 },
];

const _listenerPos = new THREE.Vector3();

/**
 * Dynamic weather, wind-through-trees, rain-on-surfaces, and directional 3D thunder controller.
 */
export class WeatherAudioController {
  private rainOverheadSrc: AudioBufferSourceNode | null = null;
  private rainOverheadFilter: BiquadFilterNode | null = null;
  private rainOverheadGain: GainNode | null = null;

  private windValleySrc: AudioBufferSourceNode | null = null;
  private windValleyFilter: BiquadFilterNode | null = null;
  private windValleyGain: GainNode | null = null;

  private pagodaRoofRain: SpatialAudioSource | null = null;
  private riverRainSurface: SpatialAudioSource | null = null;
  private windTreeSources: SpatialAudioSource[] = [];
  private thunderSource: SpatialAudioSource | null = null;

  private initialized = false;
  private lastRainGain = 0;
  private lastWindGain = 0;

  public ensureInitialized(manager: AudioManager): void {
    if (this.initialized) return;
    const ctx = manager.getContext();
    const weatherBus = manager.getBus('weather');
    if (!ctx || !weatherBus || !manager.getListener()) return;

    const rainStoneBuffer = manager.getBuffer('rain-stone-loop');
    const pinkNoiseBuffer = manager.getBuffer('pink-noise-loop');

    if (rainStoneBuffer) {
      const rSrc = ctx.createBufferSource();
      rSrc.buffer = rainStoneBuffer;
      rSrc.loop = true;

      const rFilter = ctx.createBiquadFilter();
      rFilter.type = 'bandpass';
      rFilter.frequency.value = 1750;
      rFilter.Q.value = 0.55;

      const rGain = ctx.createGain();
      rGain.gain.value = 0;

      rSrc.connect(rFilter);
      rFilter.connect(rGain);
      rGain.connect(weatherBus);
      rSrc.start();

      this.rainOverheadSrc = rSrc;
      this.rainOverheadFilter = rFilter;
      this.rainOverheadGain = rGain;
    }

    if (pinkNoiseBuffer) {
      const wSrc = ctx.createBufferSource();
      wSrc.buffer = pinkNoiseBuffer;
      wSrc.loop = true;

      const wFilter = ctx.createBiquadFilter();
      wFilter.type = 'lowpass';
      wFilter.frequency.value = 260;
      wFilter.Q.value = 1.05;

      const wGain = ctx.createGain();
      wGain.gain.value = 0;

      wSrc.connect(wFilter);
      wFilter.connect(wGain);
      wGain.connect(weatherBus);
      wSrc.start();

      this.windValleySrc = wSrc;
      this.windValleyFilter = wFilter;
      this.windValleyGain = wGain;
    }

    this.pagodaRoofRain = manager.createSpatialSource('weather', {
      id: 'rain-pagoda-roof',
      position: new THREE.Vector3(PAGODA_CENTER.x, COURTYARD_Y + 8.5, PAGODA_CENTER.z),
      refDistance: 14,
      maxDistance: 85,
      rolloffFactor: 1.05,
      loop: true,
    });

    this.riverRainSurface = manager.createSpatialSource('weather', {
      id: 'rain-bagmati-surface',
      position: new THREE.Vector3(24, -1.2, 12),
      refDistance: 10,
      maxDistance: 90,
      rolloffFactor: 1.05,
      loop: true,
    });

    this.windTreeSources = [];
    for (let i = 0; i < WIND_CANOPY_EMITTERS.length; i++) {
      const site = WIND_CANOPY_EMITTERS[i];
      const src = manager.createSpatialSource('weather', {
        id: site.id,
        position: new THREE.Vector3(site.x, site.y, site.z),
        refDistance: 18,
        maxDistance: 135,
        rolloffFactor: 0.95,
        loop: true,
      });
      if (src) {
        this.windTreeSources.push(src);
      }
    }

    this.thunderSource = manager.createSpatialSource('weather', {
      id: 'thunder-directional',
      position: new THREE.Vector3(0, 70, 0),
      refDistance: 85,
      maxDistance: 420,
      rolloffFactor: 0.7,
      loop: false,
      cooldownSec: 1.2,
    });

    manager.getOrSynthesizeBuffer('thunder-roll', buildThunderRollBuffer);

    this.initialized = true;
  }

  public update(
    manager: AudioManager,
    playerX: number,
    playerY: number,
    playerZ: number,
    weather: Pick<WeatherState, 'rainRate' | 'windBoost'>,
    wind: Pick<WindState, 'effectiveSpeedMps'>,
  ): void {
    const rainTarget = weather.rainRate > 0.02 ? 0.06 + weather.rainRate * 0.34 : 0;
    const windNorm = Math.min(1, wind.effectiveSpeedMps / 15);
    const windTarget = 0.018 + windNorm * 0.17 + weather.windBoost * 0.07;

    this.lastRainGain = Number(rainTarget.toFixed(3));
    this.lastWindGain = Number(windTarget.toFixed(3));

    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);

    const ctx = manager.getContext();
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;

    if (this.rainOverheadGain && this.rainOverheadFilter) {
      this.rainOverheadGain.gain.setTargetAtTime(rainTarget, now, 0.22);
      this.rainOverheadFilter.frequency.setTargetAtTime(1350 + weather.rainRate * 1180, now, 0.25);
    }

    if (this.windValleyGain && this.windValleyFilter) {
      this.windValleyGain.gain.setTargetAtTime(windTarget, now, 0.24);
      this.windValleyFilter.frequency.setTargetAtTime(210 + windNorm * 480, now, 0.24);
    }

    _listenerPos.set(playerX, playerY + 1.4, playerZ);
    const roofRainBuf = manager.getBuffer('rain-roof-loop');
    const stoneRainBuf = manager.getBuffer('rain-stone-loop');
    const canopyWindBuf = manager.getBuffer('wind-canopy-loop');

    this.pagodaRoofRain?.updateLoopState(_listenerPos, roofRainBuf, weather.rainRate * 0.32, 0.24);

    if (this.riverRainSurface) {
      const riverHit = queryBagmatiRiver(playerX, playerZ);
      this.riverRainSurface.setPosition(riverHit.closestX, riverHit.waterY + 0.4, riverHit.closestZ);
      this.riverRainSurface.updateLoopState(_listenerPos, stoneRainBuf, weather.rainRate * 0.28, 0.24);
    }

    const treeWindTarget = Math.max(0, windNorm * 0.28 + weather.windBoost * 0.12);
    for (let i = 0; i < this.windTreeSources.length; i++) {
      this.windTreeSources[i].updateLoopState(_listenerPos, canopyWindBuf, treeWindTarget, 0.28);
    }
  }

  public playThunder(
    manager: AudioManager,
    playerX: number,
    playerY: number,
    playerZ: number,
    windDirDeg: number,
    strength = 0.85,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);
    if (!this.thunderSource) return;

    const buffer = manager.getBuffer('thunder-roll');
    if (!buffer) return;

    // Place thunder strike across the sky aligned near storm wind vector + slight azimuth spread
    const rad = ((windDirDeg + (Math.random() - 0.5) * 90) * Math.PI) / 180;
    const dist = 95 + Math.random() * 85;
    this.thunderSource.setPosition(
      playerX + Math.sin(rad) * dist,
      playerY + 55 + Math.random() * 25,
      playerZ + Math.cos(rad) * dist,
    );

    _listenerPos.set(playerX, playerY + 1.4, playerZ);
    const vol = Math.min(0.95, 0.42 + strength * 0.5);
    const rate = 0.88 + Math.random() * 0.24;
    this.thunderSource.triggerOneShot(_listenerPos, buffer, vol, rate);
  }

  public getLastLevels(): { rainGain: number; windGain: number } {
    return { rainGain: this.lastRainGain, windGain: this.lastWindGain };
  }

  public dispose(): void {
    try {
      this.rainOverheadSrc?.stop();
      this.rainOverheadSrc?.disconnect();
      this.windValleySrc?.stop();
      this.windValleySrc?.disconnect();
    } catch {
      // Ignore already stopped
    }
    this.rainOverheadSrc = null;
    this.rainOverheadFilter = null;
    this.rainOverheadGain = null;
    this.windValleySrc = null;
    this.windValleyFilter = null;
    this.windValleyGain = null;
    this.pagodaRoofRain = null;
    this.riverRainSurface = null;
    this.windTreeSources = [];
    this.thunderSource = null;
    this.initialized = false;
  }
}

function buildThunderRollBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const dur = 3.6;
  const len = Math.floor(sr * dur);
  const buffer = ctx.createBuffer(1, len, sr);
  const data = buffer.getChannelData(0);

  let rumble = 0;
  let sub = 0;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const white = Math.random() * 2 - 1;
    rumble = rumble * 0.992 + white * 0.045;
    sub = sub * 0.998 + white * 0.018;
    const crack = t < 0.22 ? Math.exp(-t * 14) * white * 0.28 : 0;
    const swell =
      Math.min(1, t / 0.12) *
      (Math.exp(-t * 0.85) * 0.72 + Math.exp(-Math.pow((t - 1.1) / 0.55, 2)) * 0.42);
    const tail = t > dur - 0.35 ? Math.max(0, (dur - t) / 0.35) : 1;
    data[i] = Math.max(-0.95, Math.min(0.95, (rumble * 1.45 + sub * 1.7 + crack) * swell * tail));
  }
  return buffer;
}
