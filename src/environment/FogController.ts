import * as THREE from 'three';
import type { SeasonType } from '../types/explorer';
import type { DayNightState } from './DayNightController';
import { getSeasonProfile } from './SeasonalController';
import type { SkyOutputColors } from './SkyController';
import type { WeatherState } from './WeatherManager';

export interface FogSimulationParams {
  distanceDensity: number;
  heightFogDensity: number;
  heightFogBaseY: number;
  fogHex: number;
  heightFogHex: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function computeFogParameters(
  baseFogDensity: number,
  dayNight: DayNightState,
  weather: WeatherState,
  season: SeasonType,
): {
  distanceDensity: number;
  heightFogDensity: number;
  heightFogBaseY: number;
  mistWeight: number;
} {
  const seasonProfile = getSeasonProfile(season);

  // Dawn/early-morning valley mist settles along Bagmati River and rises as sun warms
  const morningMistBoost =
    Math.exp(-Math.pow((dayNight.sunElevationDeg - 3) / 9, 2)) * 0.55 +
    dayNight.nightFactor * 0.18;

  const combinedMist = clamp(
    Math.max(weather.mistBoost, seasonProfile.baseMistFloor * (0.45 + 0.55 * morningMistBoost)),
    0,
    1.15,
  );

  // Keep nearby temple landmarks sharp in normal weather; thicken naturally for mist & dense fog
  const distanceDensity = clamp(
    baseFogDensity * weather.fogMultiplier * (1 + combinedMist * 0.35),
    0.0006,
    0.024,
  );

  const heightFogDensity = clamp(
    0.0045 + combinedMist * 0.032 + (weather.activeWeather === 'fog' ? 0.025 : 0),
    0.002,
    0.075,
  );

  const heightFogBaseY = 2.6 + combinedMist * 5.4;

  return {
    distanceDensity,
    heightFogDensity,
    heightFogBaseY,
    mistWeight: combinedMist,
  };
}

export class FogController {
  private readonly tmpFogColor = new THREE.Color();
  private readonly tmpHeightMistColor = new THREE.Color();
  private readonly dayMistColor = new THREE.Color(0xd5e0e6);
  private readonly warmMistColor = new THREE.Color(0xdfb89a);
  private readonly nightMistColor = new THREE.Color(0x162238);

  public update(
    scene: THREE.Scene,
    fog: THREE.FogExp2,
    baseFogDensity: number,
    dayNight: DayNightState,
    weather: WeatherState,
    skyColors: SkyOutputColors,
    season: SeasonType,
    heightFogUniforms?: {
      uHeightFogColor: { value: THREE.Color };
      uHeightFogDensity: { value: number };
      uHeightFogBaseY: { value: number };
    },
  ): void {
    const params = computeFogParameters(baseFogDensity, dayNight, weather, season);

    this.tmpFogColor.copy(skyColors.horizonColor);
    fog.color.copy(this.tmpFogColor);
    fog.density = params.distanceDensity;

    if (scene.background instanceof THREE.Color) {
      scene.background.copy(this.tmpFogColor);
    }

    if (heightFogUniforms) {
      this.tmpHeightMistColor
        .copy(this.nightMistColor)
        .lerp(this.dayMistColor, dayNight.daylightFactor)
        .lerp(this.warmMistColor, dayNight.twilightWarmth * (1 - weather.cloudDarkness * 0.7) * 0.45);
      this.tmpHeightMistColor.lerp(this.tmpFogColor, 0.35);

      heightFogUniforms.uHeightFogColor.value.copy(this.tmpHeightMistColor);
      heightFogUniforms.uHeightFogDensity.value = params.heightFogDensity;
      heightFogUniforms.uHeightFogBaseY.value = params.heightFogBaseY;
    }
  }
}
