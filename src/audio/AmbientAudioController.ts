import * as THREE from 'three';
import type { DayNightState } from '../environment/DayNightController';
import type { WeatherState } from '../environment/WeatherManager';
import { COURTYARD_Y, PAGODA_CENTER } from '../world/terrainMath';
import type { AudioManager } from './AudioManager';
import type { SpatialAudioSource } from './SpatialAudioSource';

const _listenerPos = new THREE.Vector3();

/**
 * Spatial courtyard air, stone shrine acoustics, and gentle daytime courtyard atmosphere.
 */
export class AmbientAudioController {
  private courtyardSource: SpatialAudioSource | null = null;
  private guhyeshwariSource: SpatialAudioSource | null = null;
  private initialized = false;

  public ensureInitialized(manager: AudioManager): void {
    if (this.initialized || !manager.getListener()) return;

    this.courtyardSource = manager.createSpatialSource('environment', {
      id: 'courtyard-air-bed',
      position: new THREE.Vector3(PAGODA_CENTER.x - 8, COURTYARD_Y + 1.8, PAGODA_CENTER.z),
      refDistance: 24,
      maxDistance: 160,
      rolloffFactor: 0.9,
      loop: true,
    });

    this.guhyeshwariSource = manager.createSpatialSource('environment', {
      id: 'guhyeshwari-courtyard-bed',
      position: new THREE.Vector3(506, 12.2, -110),
      refDistance: 18,
      maxDistance: 120,
      rolloffFactor: 1.0,
      loop: true,
    });

    this.initialized = true;
  }

  public update(
    manager: AudioManager,
    playerX: number,
    playerY: number,
    playerZ: number,
    dayNight: Pick<DayNightState, 'daylightFactor' | 'nightFactor'>,
    weather: Pick<WeatherState, 'rainRate'>,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);

    const airBuffer = manager.getBuffer('courtyard-air-loop');
    _listenerPos.set(playerX, playerY + 1.4, playerZ);

    const rainSuppression = 1 - weather.rainRate * 0.45;
    const dayScale = 0.08 + dayNight.daylightFactor * 0.09;
    const targetGain = Math.max(0.03, dayScale * rainSuppression);

    this.courtyardSource?.updateLoopState(_listenerPos, airBuffer, targetGain, 0.35);
    this.guhyeshwariSource?.updateLoopState(_listenerPos, airBuffer, targetGain * 0.85, 0.35);
  }

  public dispose(): void {
    this.courtyardSource = null;
    this.guhyeshwariSource = null;
    this.initialized = false;
  }
}
