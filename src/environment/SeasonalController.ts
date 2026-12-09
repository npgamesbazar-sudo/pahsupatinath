import type { SeasonType, WeatherType } from '../types/explorer';

export interface SeasonProfile {
  id: SeasonType;
  label: string;
  nepaliLabel: string;
  solarElevationBoostDeg: number;
  daylightHalfSpanHours: number;
  foliageTint: [number, number, number];
  grassTint: [number, number, number];
  baseHumidity: number;
  baseMistFloor: number;
  baseCloudFloor: number;
  warmthOffset: number;
  weatherWeights: Record<WeatherType, number>;
}

export const SEASON_PROFILES: Record<SeasonType, SeasonProfile> = {
  spring: {
    id: 'spring',
    label: 'Spring',
    nepaliLabel: 'Basanta',
    solarElevationBoostDeg: 3,
    daylightHalfSpanHours: 6.25,
    foliageTint: [1.03, 1.08, 0.94],
    grassTint: [1.02, 1.07, 0.92],
    baseHumidity: 0.45,
    baseMistFloor: 0.16,
    baseCloudFloor: 0.24,
    warmthOffset: 0.04,
    weatherWeights: {
      clear: 0.44,
      cloudy: 0.24,
      mist: 0.14,
      rain: 0.11,
      fog: 0.03,
      storm: 0.04,
    },
  },
  summer: {
    id: 'summer',
    label: 'Summer',
    nepaliLabel: 'Grishma',
    solarElevationBoostDeg: 10,
    daylightHalfSpanHours: 6.85,
    foliageTint: [0.96, 1.03, 0.91],
    grassTint: [0.98, 1.01, 0.86],
    baseHumidity: 0.62,
    baseMistFloor: 0.18,
    baseCloudFloor: 0.34,
    warmthOffset: 0.07,
    weatherWeights: {
      clear: 0.34,
      cloudy: 0.28,
      rain: 0.16,
      mist: 0.08,
      fog: 0.02,
      storm: 0.12,
    },
  },
  monsoon: {
    id: 'monsoon',
    label: 'Monsoon',
    nepaliLabel: 'Barsha',
    solarElevationBoostDeg: 6,
    daylightHalfSpanHours: 6.55,
    foliageTint: [0.89, 1.12, 0.9],
    grassTint: [0.87, 1.13, 0.85],
    baseHumidity: 0.9,
    baseMistFloor: 0.44,
    baseCloudFloor: 0.68,
    warmthOffset: -0.02,
    weatherWeights: {
      clear: 0.12,
      cloudy: 0.25,
      rain: 0.34,
      mist: 0.12,
      fog: 0.04,
      storm: 0.13,
    },
  },
  autumn: {
    id: 'autumn',
    label: 'Autumn',
    nepaliLabel: 'Sharad',
    solarElevationBoostDeg: 0,
    daylightHalfSpanHours: 5.95,
    foliageTint: [1.08, 0.98, 0.84],
    grassTint: [1.1, 0.97, 0.78],
    baseHumidity: 0.42,
    baseMistFloor: 0.2,
    baseCloudFloor: 0.18,
    warmthOffset: 0.05,
    weatherWeights: {
      clear: 0.58,
      cloudy: 0.18,
      mist: 0.16,
      rain: 0.04,
      fog: 0.03,
      storm: 0.01,
    },
  },
  winter: {
    id: 'winter',
    label: 'Winter',
    nepaliLabel: 'Hemanta',
    solarElevationBoostDeg: -10,
    daylightHalfSpanHours: 5.3,
    foliageTint: [0.94, 0.91, 0.82],
    grassTint: [0.98, 0.9, 0.74],
    baseHumidity: 0.65,
    baseMistFloor: 0.48,
    baseCloudFloor: 0.28,
    warmthOffset: -0.08,
    weatherWeights: {
      clear: 0.36,
      cloudy: 0.18,
      mist: 0.27,
      fog: 0.16,
      rain: 0.03,
      storm: 0.0,
    },
  },
};

export function getSeasonProfile(season: SeasonType): SeasonProfile {
  return SEASON_PROFILES[season] ?? SEASON_PROFILES.autumn;
}

export function getDefaultKathmanduSeason(date: Date = new Date()): SeasonType {
  const utcMs = date.getTime() + 345 * 60 * 1000;
  const ktmDate = new Date(utcMs);
  const month = ktmDate.getUTCMonth() + 1; // 1..12
  if (month >= 3 && month <= 4) return 'spring';
  if (month === 5) return 'summer';
  if (month >= 6 && month <= 9) return 'monsoon';
  if (month >= 10 && month <= 11) return 'autumn';
  return 'winter';
}

export function pickWeightedWeatherForSeason(
  season: SeasonType,
  random01: number,
  avoidWeather?: WeatherType,
): WeatherType {
  const weights = getSeasonProfile(season).weatherWeights;
  const entries = (Object.keys(weights) as WeatherType[]).map((w) => ({
    weather: w,
    weight: avoidWeather === w ? weights[w] * 0.25 : weights[w],
  }));

  const total = entries.reduce((acc, item) => acc + item.weight, 0);
  if (total <= 0) return 'clear';

  let threshold = Math.max(0, Math.min(0.999999, random01)) * total;
  for (const item of entries) {
    threshold -= item.weight;
    if (threshold <= 0) {
      return item.weather;
    }
  }
  return entries[0].weather;
}

export class SeasonalController {
  private currentSeason: SeasonType;

  constructor(initialSeason: SeasonType = 'autumn') {
    this.currentSeason = initialSeason;
  }

  public setSeason(season: SeasonType): void {
    this.currentSeason = season;
  }

  public getSeason(): SeasonType {
    return this.currentSeason;
  }

  public getProfile(): SeasonProfile {
    return getSeasonProfile(this.currentSeason);
  }
}
