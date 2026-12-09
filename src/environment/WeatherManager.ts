import type { SeasonType, WeatherType } from '../types/explorer';
import { getSeasonProfile, pickWeightedWeatherForSeason } from './SeasonalController';

export interface WeatherTargets {
  cloudCover: number;
  cloudDarkness: number;
  sunAttenuation: number;
  rainRate: number;
  fogMultiplier: number;
  mistBoost: number;
  windBoost: number;
  lightningChancePerSec: number;
}

export interface WeatherState {
  activeWeather: WeatherType;
  weatherLabel: string;
  cloudCover: number;
  cloudDarkness: number;
  sunAttenuation: number;
  rainRate: number;
  wetness: number;
  puddleLevel: number;
  fogMultiplier: number;
  mistBoost: number;
  windBoost: number;
  lightningFlash: number;
  thunderPendingDelaySec: number | null;
  thunderStrength: number;
}

export const WEATHER_LABELS: Record<WeatherType, string> = {
  clear: 'Clear Sky',
  cloudy: 'Partly Cloudy',
  rain: 'Rainfall',
  mist: 'Light Mist',
  fog: 'Dense Fog',
  storm: 'Thunderstorm',
};

const WEATHER_TARGET_PROFILES: Record<WeatherType, WeatherTargets> = {
  clear: {
    cloudCover: 0.14,
    cloudDarkness: 0.0,
    sunAttenuation: 0.0,
    rainRate: 0.0,
    fogMultiplier: 0.85,
    mistBoost: 0.0,
    windBoost: 0.0,
    lightningChancePerSec: 0.0,
  },
  cloudy: {
    cloudCover: 0.68,
    cloudDarkness: 0.25,
    sunAttenuation: 0.36,
    rainRate: 0.0,
    fogMultiplier: 1.25,
    mistBoost: 0.14,
    windBoost: 0.12,
    lightningChancePerSec: 0.0,
  },
  rain: {
    cloudCover: 0.88,
    cloudDarkness: 0.54,
    sunAttenuation: 0.62,
    rainRate: 0.72,
    fogMultiplier: 2.05,
    mistBoost: 0.35,
    windBoost: 0.26,
    lightningChancePerSec: 0.0,
  },
  mist: {
    cloudCover: 0.42,
    cloudDarkness: 0.14,
    sunAttenuation: 0.24,
    rainRate: 0.0,
    fogMultiplier: 2.45,
    mistBoost: 0.78,
    windBoost: -0.05,
    lightningChancePerSec: 0.0,
  },
  fog: {
    cloudCover: 0.76,
    cloudDarkness: 0.32,
    sunAttenuation: 0.56,
    rainRate: 0.0,
    fogMultiplier: 5.2,
    mistBoost: 1.0,
    windBoost: -0.1,
    lightningChancePerSec: 0.0,
  },
  storm: {
    cloudCover: 0.98,
    cloudDarkness: 0.92,
    sunAttenuation: 0.94,
    rainRate: 1.0,
    fogMultiplier: 3.4,
    mistBoost: 0.62,
    windBoost: 0.56,
    lightningChancePerSec: 0.22,
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function getWeatherTargets(
  weather: WeatherType,
  weatherIntensity: number,
  cloudDensitySetting: number,
  season: SeasonType,
): WeatherTargets {
  const base = WEATHER_TARGET_PROFILES[weather] ?? WEATHER_TARGET_PROFILES.clear;
  const seasonProfile = getSeasonProfile(season);
  const intensity = clamp(weatherIntensity, 0.2, 1.2);
  const cloudBias = clamp(cloudDensitySetting, 0, 1);

  const cloudCover = clamp(
    Math.max(base.cloudCover * (0.65 + 0.35 * intensity), seasonProfile.baseCloudFloor * 0.65) *
      (0.55 + cloudBias * 0.65),
    0.04,
    1.0,
  );

  return {
    cloudCover,
    cloudDarkness: clamp(base.cloudDarkness * (0.7 + 0.3 * intensity), 0, 1),
    sunAttenuation: clamp(base.sunAttenuation * (0.65 + 0.35 * intensity), 0, 0.88),
    rainRate: clamp(base.rainRate * intensity, 0, 1),
    fogMultiplier: Math.max(0.6, 1 + (base.fogMultiplier - 1) * intensity),
    mistBoost: clamp(Math.max(base.mistBoost * intensity, seasonProfile.baseMistFloor * 0.65), 0, 1),
    windBoost: base.windBoost * intensity,
    lightningChancePerSec: base.lightningChancePerSec * intensity,
  };
}

export class WeatherManager {
  private targetWeather: WeatherType = 'clear';
  private state: WeatherState;
  private autoSwitchTimer = 42;
  private thunderDelayRemaining = -1;
  private pendingThunderStrength = 0;

  constructor(initialWeather: WeatherType = 'clear') {
    this.targetWeather = initialWeather;
    const init = WEATHER_TARGET_PROFILES[initialWeather] ?? WEATHER_TARGET_PROFILES.clear;
    this.state = {
      activeWeather: initialWeather,
      weatherLabel: WEATHER_LABELS[initialWeather],
      cloudCover: init.cloudCover,
      cloudDarkness: init.cloudDarkness,
      sunAttenuation: init.sunAttenuation,
      rainRate: init.rainRate,
      wetness: init.rainRate > 0 ? 0.72 : 0.0,
      puddleLevel: init.rainRate > 0 ? 0.45 : 0.0,
      fogMultiplier: init.fogMultiplier,
      mistBoost: init.mistBoost,
      windBoost: init.windBoost,
      lightningFlash: 0,
      thunderPendingDelaySec: null,
      thunderStrength: 0,
    };
  }

  public setTargetWeather(weather: WeatherType): void {
    this.targetWeather = weather;
    this.state.activeWeather = weather;
    this.state.weatherLabel = WEATHER_LABELS[weather];
  }

  public snapToWeather(
    weather: WeatherType,
    weatherIntensity: number,
    cloudDensitySetting: number,
    season: SeasonType,
  ): WeatherState {
    this.setTargetWeather(weather);
    const t = getWeatherTargets(weather, weatherIntensity, cloudDensitySetting, season);
    this.state.cloudCover = t.cloudCover;
    this.state.cloudDarkness = t.cloudDarkness;
    this.state.sunAttenuation = t.sunAttenuation;
    this.state.rainRate = t.rainRate;
    this.state.wetness = t.rainRate > 0.05 ? clamp(0.45 + t.rainRate * 0.55, 0, 1) : 0;
    this.state.puddleLevel = t.rainRate > 0.15 ? clamp(t.rainRate * 0.8, 0, 1) : 0;
    this.state.fogMultiplier = t.fogMultiplier;
    this.state.mistBoost = t.mistBoost;
    this.state.windBoost = t.windBoost;
    return this.state;
  }

  public triggerLightning(strength = 0.85): void {
    this.state.lightningFlash = clamp(strength, 0.35, 1.0);
    // Acoustic delay between distant flash and Bagmati basin thunder roll
    this.thunderDelayRemaining = 0.45 + (1 - strength) * 1.4;
    this.pendingThunderStrength = strength;
  }

  public update(
    dt: number,
    options: {
      requestedWeather: WeatherType;
      autoWeather: boolean;
      weatherIntensity: number;
      cloudDensity: number;
      season: SeasonType;
      randomFn?: () => number;
    },
  ): { state: WeatherState; autoPickedWeather: WeatherType | null; thunderNowStrength: number } {
    const rand = options.randomFn ?? Math.random;
    let autoPickedWeather: WeatherType | null = null;

    if (options.autoWeather) {
      this.autoSwitchTimer -= dt;
      if (this.autoSwitchTimer <= 0) {
        this.autoSwitchTimer = 38 + rand() * 34;
        const nextW = pickWeightedWeatherForSeason(options.season, rand(), this.targetWeather);
        this.setTargetWeather(nextW);
        autoPickedWeather = nextW;
      }
    } else if (options.requestedWeather !== this.targetWeather) {
      this.setTargetWeather(options.requestedWeather);
    }

    const targets = getWeatherTargets(
      this.targetWeather,
      options.weatherIntensity,
      options.cloudDensity,
      options.season,
    );

    // Smooth gradual transitions (never sudden jumps)
    const blend = 1 - Math.exp(-Math.max(0.001, dt) * 1.15);
    this.state.cloudCover += (targets.cloudCover - this.state.cloudCover) * blend;
    this.state.cloudDarkness += (targets.cloudDarkness - this.state.cloudDarkness) * blend;
    this.state.sunAttenuation += (targets.sunAttenuation - this.state.sunAttenuation) * blend;
    this.state.rainRate += (targets.rainRate - this.state.rainRate) * blend;
    this.state.fogMultiplier += (targets.fogMultiplier - this.state.fogMultiplier) * blend;
    this.state.mistBoost += (targets.mistBoost - this.state.mistBoost) * blend;
    this.state.windBoost += (targets.windBoost - this.state.windBoost) * blend;

    // Realistic surface wetness buildup during rain & slow evaporation afterward
    if (this.state.rainRate > 0.04) {
      const wetRate = 0.62 * this.state.rainRate;
      this.state.wetness = clamp(this.state.wetness + wetRate * dt, 0, 1);
      const puddleTarget = clamp((this.state.rainRate - 0.08) * 1.08, 0, 1);
      this.state.puddleLevel += (puddleTarget - this.state.puddleLevel) * (1 - Math.exp(-dt * 0.55));
    } else {
      const dryRate = this.state.mistBoost > 0.5 ? 0.015 : 0.035;
      this.state.wetness = clamp(this.state.wetness - dryRate * dt, 0, 1);
      this.state.puddleLevel = clamp(this.state.puddleLevel - dryRate * 0.65 * dt, 0, 1);
    }

    // Lightning & delayed thunder event
    if (targets.lightningChancePerSec > 0 && this.state.lightningFlash < 0.04) {
      if (rand() < targets.lightningChancePerSec * dt) {
        this.triggerLightning(0.6 + rand() * 0.4);
      }
    }

    if (this.state.lightningFlash > 0) {
      this.state.lightningFlash = clamp(this.state.lightningFlash - dt * 3.8, 0, 1);
    }

    let thunderNowStrength = 0;
    if (this.thunderDelayRemaining >= 0) {
      this.thunderDelayRemaining -= dt;
      if (this.thunderDelayRemaining <= 0) {
        thunderNowStrength = this.pendingThunderStrength;
        this.thunderDelayRemaining = -1;
        this.pendingThunderStrength = 0;
      }
    }

    this.state.thunderPendingDelaySec =
      this.thunderDelayRemaining >= 0 ? this.thunderDelayRemaining : null;
    this.state.thunderStrength = thunderNowStrength;

    return {
      state: this.state,
      autoPickedWeather,
      thunderNowStrength,
    };
  }

  public getState(): WeatherState {
    return this.state;
  }
}
