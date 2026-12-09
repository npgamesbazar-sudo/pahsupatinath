import * as THREE from 'three';
import type { DayNightState } from '../environment/DayNightController';
import type { WeatherState } from '../environment/WeatherManager';
import { COURTYARD_Y, PAGODA_CENTER } from '../world/terrainMath';
import type { AudioManager } from './AudioManager';
import type { SpatialAudioSource } from './SpatialAudioSource';

const _listenerPos = new THREE.Vector3();

/**
 * Subtle meditative tanpura harmonic atmosphere anchored strictly around the main
 * Pashupatinath temple precinct so it softly rises near the sanctum and fades away
 * in the forest hills and riverbanks.
 */
export class MusicController {
  private sanctumDroneSource: SpatialAudioSource | null = null;
  private initialized = false;

  public ensureInitialized(manager: AudioManager): void {
    if (this.initialized || !manager.getListener()) return;

    this.sanctumDroneSource = manager.createSpatialSource('music', {
      id: 'temple-meditative-drone',
      position: new THREE.Vector3(PAGODA_CENTER.x, COURTYARD_Y + 2.5, PAGODA_CENTER.z),
      refDistance: 14,
      maxDistance: 56,
      rolloffFactor: 1.25,
      loop: true,
    });

    this.initialized = true;
  }

  public update(
    manager: AudioManager,
    playerX: number,
    playerY: number,
    playerZ: number,
    dayNight: Pick<DayNightState, 'twilightWarmth' | 'nightFactor'>,
    weather: Pick<WeatherState, 'rainRate'>,
  ): void {
    if (!manager.isUnlocked()) return;
    this.ensureInitialized(manager);

    const buffer = manager.getBuffer('tanpura-drone-loop');
    _listenerPos.set(playerX, playerY + 1.4, playerZ);

    // Subtle sacred dawn/dusk emphasis, attenuated during loud storm downpours
    const ritualBoost = 0.8 + dayNight.twilightWarmth * 0.45 - dayNight.nightFactor * 0.15;
    const rainDuck = 1 - weather.rainRate * 0.55;
    const targetGain = Math.max(0.04, 0.18 * ritualBoost * rainDuck);

    this.sanctumDroneSource?.updateLoopState(_listenerPos, buffer, targetGain, 0.45);
  }

  public dispose(): void {
    this.sanctumDroneSource = null;
    this.initialized = false;
  }
}
