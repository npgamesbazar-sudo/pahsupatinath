import * as THREE from 'three';
import type { DayNightState } from '../environment/DayNightController';
import type { WeatherState } from '../environment/WeatherManager';
import { queryBagmatiRiver } from '../world/terrainMath';
import type { AudioManager } from './AudioManager';
import { computeDistanceGain } from './audioSettings';
import type { SpatialAudioSource } from './SpatialAudioSource';

const RIVER_SPLASH_SITES: ReadonlyArray<{ id: string; x: number; y: number; z: number; weight: number }> = [
  { id: 'aryaghat-steps', x: 22, y: -1.5, z: 86, weight: 0.95 },
  { id: 'north-bridge-rapids', x: 24, y: -0.5, z: 49, weight: 0.85 },
  { id: 'aryaghat-bridge-rapids', x: 12.5, y: -0.8, z: 69, weight: 0.9 },
  { id: 'gaurighat-rapids', x: 114, y: 0.2, z: -280, weight: 1.0 },
  { id: 'guhyeshwari-bend', x: 497, y: 1.4, z: -148, weight: 0.92 },
];

const _listenerPos = new THREE.Vector3();

/**
 * Spatial river audio controller positioning flowing water along the closest point of
 * the OSM Bagmati River curve plus fixed ghat & bridge splash emitters.
 */
export class RiverAudioController {
  private nearestRiverSource: SpatialAudioSource | null = null;
  private splashSources: Array<{ source: SpatialAudioSource; weight: number }> = [];
  private initialized = false;
  private lastComputedRiverGain = 0;

  public ensureInitialized(manager: AudioManager): void {
    if (this.initialized || !manager.getListener()) return;

    this.nearestRiverSource = manager.createSpatialSource('river', {
      id: 'bagmati-nearest-flow',
      position: new THREE.Vector3(24, -1.6, 12),
      refDistance: 9,
      maxDistance: 175,
      rolloffFactor: 1.05,
      loop: true,
    });

    this.splashSources = [];
    for (let i = 0; i < RIVER_SPLASH_SITES.length; i++) {
      const site = RIVER_SPLASH_SITES[i];
      const source = manager.createSpatialSource('river', {
        id: `bagmati-splash-${site.id}`,
        position: new THREE.Vector3(site.x, site.y, site.z),
        refDistance: 6,
        maxDistance: 95,
        rolloffFactor: 1.15,
        loop: true,
      });
      if (source) {
        this.splashSources.push({ source, weight: site.weight });
      }
    }

    this.initialized = true;
  }

  public update(
    manager: AudioManager,
    playerX: number,
    playerY: number,
    playerZ: number,
    dayNight: Pick<DayNightState, 'nightFactor'>,
    weather: Pick<WeatherState, 'rainRate'>,
  ): void {
    const query = queryBagmatiRiver(playerX, playerZ);
    const rainFlowBoost = 1 + weather.rainRate * 0.42;
    const nightCalm = 1 - dayNight.nightFactor * 0.12;
    const proximityGain = computeDistanceGain(query.dist, 9, 175, 1.05);
    const targetBedGain = Math.min(0.68, (0.28 + proximityGain * 0.26) * rainFlowBoost * nightCalm);
    this.lastComputedRiverGain = Number((proximityGain * targetBedGain).toFixed(3));

    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);

    const flowBuffer = manager.getBuffer('river-flow-loop');
    const splashBuffer = manager.getBuffer('river-splash-loop');
    _listenerPos.set(playerX, playerY + 1.4, playerZ);

    if (this.nearestRiverSource) {
      this.nearestRiverSource.setPosition(query.closestX, query.waterY + 0.35, query.closestZ);
      this.nearestRiverSource.updateLoopState(_listenerPos, flowBuffer, targetBedGain, 0.22);
    }

    for (let i = 0; i < this.splashSources.length; i++) {
      const entry = this.splashSources[i];
      const splashGain = 0.24 * entry.weight * rainFlowBoost * nightCalm;
      entry.source.updateLoopState(_listenerPos, splashBuffer, splashGain, 0.25);
    }
  }

  public getLastRiverGain(): number {
    return this.lastComputedRiverGain;
  }

  public dispose(): void {
    this.splashSources = [];
    this.nearestRiverSource = null;
    this.initialized = false;
  }
}
