import type { DayNightState } from '../environment/DayNightController';
import type { WeatherState } from '../environment/WeatherManager';
import type { MovementGait, SurfaceKind } from '../types/explorer';

export interface AudioSettings {
  masterVolume: number;
  environmentalVolume: number;
  footstepVolume: number;
  templeBellVolume: number;
  riverVolume: number;
  wildlifeVolume: number;
  weatherVolume: number;
  spatialAudioEnabled: boolean;
  audioMuted: boolean;
}

export interface AudioTelemetry {
  unlocked: boolean;
  contextState: 'uninitialized' | 'suspended' | 'running' | 'closed' | 'interrupted';
  muted: boolean;
  spatialEnabled: boolean;
  activeSpatialSources: number;
  totalSpatialSources: number;
  riverGain: number;
  rainGain: number;
  windGain: number;
  birdActivity: number;
  cricketActivity: number;
  bellActivity: number;
  lastFootstepSurface: SurfaceKind | null;
  lastFootstepAtMs: number;
}

export const AUDIO_SETTINGS_STORAGE_KEY = 'pashupati_audio_settings_v1';

export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  masterVolume: 0.78,
  environmentalVolume: 0.82,
  footstepVolume: 0.76,
  templeBellVolume: 0.82,
  riverVolume: 0.86,
  wildlifeVolume: 0.76,
  weatherVolume: 0.84,
  spatialAudioEnabled: true,
  audioMuted: false,
};

export function clampAudioVolume(value: number, fallback = 0.8): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.max(0, Math.min(1, value));
}

export function normalizeAudioSettings(partial?: Partial<AudioSettings> | null): AudioSettings {
  const src = partial ?? {};
  return {
    masterVolume: clampAudioVolume(src.masterVolume ?? DEFAULT_AUDIO_SETTINGS.masterVolume, DEFAULT_AUDIO_SETTINGS.masterVolume),
    environmentalVolume: clampAudioVolume(
      src.environmentalVolume ?? DEFAULT_AUDIO_SETTINGS.environmentalVolume,
      DEFAULT_AUDIO_SETTINGS.environmentalVolume,
    ),
    footstepVolume: clampAudioVolume(
      src.footstepVolume ?? DEFAULT_AUDIO_SETTINGS.footstepVolume,
      DEFAULT_AUDIO_SETTINGS.footstepVolume,
    ),
    templeBellVolume: clampAudioVolume(
      src.templeBellVolume ?? DEFAULT_AUDIO_SETTINGS.templeBellVolume,
      DEFAULT_AUDIO_SETTINGS.templeBellVolume,
    ),
    riverVolume: clampAudioVolume(src.riverVolume ?? DEFAULT_AUDIO_SETTINGS.riverVolume, DEFAULT_AUDIO_SETTINGS.riverVolume),
    wildlifeVolume: clampAudioVolume(
      src.wildlifeVolume ?? DEFAULT_AUDIO_SETTINGS.wildlifeVolume,
      DEFAULT_AUDIO_SETTINGS.wildlifeVolume,
    ),
    weatherVolume: clampAudioVolume(
      src.weatherVolume ?? DEFAULT_AUDIO_SETTINGS.weatherVolume,
      DEFAULT_AUDIO_SETTINGS.weatherVolume,
    ),
    spatialAudioEnabled:
      typeof src.spatialAudioEnabled === 'boolean'
        ? src.spatialAudioEnabled
        : DEFAULT_AUDIO_SETTINGS.spatialAudioEnabled,
    audioMuted:
      typeof src.audioMuted === 'boolean'
        ? src.audioMuted
        : DEFAULT_AUDIO_SETTINGS.audioMuted,
  };
}

export function loadStoredAudioSettings(): AudioSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_AUDIO_SETTINGS };
    }
    const raw = window.localStorage.getItem(AUDIO_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    return normalizeAudioSettings(parsed);
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

export function saveAudioSettings(settings: AudioSettings): AudioSettings {
  const normalized = normalizeAudioSettings(settings);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(AUDIO_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    }
  } catch {
    // Ignore restricted storage quotas
  }
  return normalized;
}

export function resetStoredAudioSettings(): AudioSettings {
  const defaults = { ...DEFAULT_AUDIO_SETTINGS };
  return saveAudioSettings(defaults);
}

/**
 * Pure inverse-distance acoustic rolloff curve matching Three.js PositionalAudio bounds.
 */
export function computeDistanceGain(
  distance: number,
  refDistance: number,
  maxDistance: number,
  rolloffFactor = 1.1,
): number {
  if (!Number.isFinite(distance) || distance < 0) return 1;
  if (distance >= maxDistance) return 0;
  const clampedDist = Math.max(refDistance, distance);
  const raw = refDistance / (refDistance + rolloffFactor * (clampedDist - refDistance));
  const edgeFade =
    distance > maxDistance * 0.78
      ? Math.max(0, 1 - (distance - maxDistance * 0.78) / Math.max(1, maxDistance * 0.22))
      : 1;
  return Math.max(0, Math.min(1, raw * edgeFade));
}

export function shouldSourceBeActive(
  distance: number,
  maxDistance: number,
  currentlyActive: boolean,
  hysteresis = 8,
): boolean {
  if (!Number.isFinite(distance)) return false;
  if (currentlyActive) {
    return distance <= maxDistance + hysteresis;
  }
  return distance <= maxDistance;
}

export interface WildlifeActivityLevels {
  birdActivity: number;
  cricketActivity: number;
}

/**
 * Computes normalized bird and cricket activity strictly from Kathmandu day/night phase
 * and rain intensity (morning bird peak, evening transition, nocturnal crickets, rain suppression).
 */
export function computeWildlifeActivity(
  dayNight: Pick<DayNightState, 'hours' | 'daylightFactor' | 'nightFactor'>,
  weather: Pick<WeatherState, 'rainRate' | 'cloudDarkness'>,
): WildlifeActivityLevels {
  const h = ((dayNight.hours % 24) + 24) % 24;
  const morningDawnPeak = Math.exp(-Math.pow((h - 6.7) / 2.2, 2)) * 0.95;
  const eveningRoostPeak = Math.exp(-Math.pow((h - 17.6) / 1.4, 2)) * 0.65;
  const daylightBase = dayNight.daylightFactor * 0.48;
  const rainSuppresion = Math.max(0, 1 - weather.rainRate * 1.65);
  const cloudDamp = 1 - weather.cloudDarkness * 0.35;

  const birdRaw = Math.max(daylightBase, morningDawnPeak, eveningRoostPeak) * rainSuppresion * cloudDamp;
  const birdActivity = Math.max(0, Math.min(1, dayNight.nightFactor > 0.78 ? 0 : birdRaw));

  const duskRise = Math.exp(-Math.pow((h - 19.2) / 1.9, 2)) * 0.55;
  const cricketRainDamp = Math.max(0, 1 - weather.rainRate * 1.9);
  const cricketRaw = Math.max(dayNight.nightFactor * 0.92, duskRise) * cricketRainDamp;
  const cricketActivity = Math.max(0, Math.min(1, cricketRaw));

  return { birdActivity, cricketActivity };
}

/**
 * Computes temple bell frequency/resonance scaling across Kathmandu daily ritual windows
 * (morning Sandhya/Abhishek, calm midday, evening Bagmati Aarti, quiet night).
 */
export function computeBellActivity(hours: number, rainRate: number): number {
  const h = ((hours % 24) + 24) % 24;
  const morningPuja = Math.exp(-Math.pow((h - 6.8) / 1.8, 2)) * 0.92;
  const eveningAarti = Math.exp(-Math.pow((h - 18.7) / 1.5, 2)) * 1.0;
  const daytimeBase = h >= 8.5 && h <= 17.0 ? 0.38 : 0;
  const nightQuiet = h >= 21.8 || h < 4.5 ? 0.06 : 0.12;
  const base = Math.max(morningPuja, eveningAarti, daytimeBase, nightQuiet);
  return Math.max(0.05, Math.min(1, base * (1 - rainRate * 0.25)));
}

export interface FootstepAcousticProfile {
  gain: number;
  pitchScale: number;
  wetSplashGain: number;
  clothGain: number;
}

/**
 * Returns acoustic parameters for a footstep event or null when the player is idle/airborne.
 */
export function computeFootstepProfile(
  surface: SurfaceKind,
  gait: MovementGait,
  isGrounded: boolean,
  planarSpeed: number,
  wetness: number,
): FootstepAcousticProfile | null {
  if (!isGrounded) return null;
  if (planarSpeed < 0.25) return null;
  if (gait === 'idle' || gait === 'sit' || gait === 'jump' || gait === 'fall') {
    return null;
  }

  const gaitMul =
    gait === 'sprint'
      ? 1.18
      : gait === 'run'
        ? 0.96
        : gait === 'crouch'
          ? 0.44
          : gait === 'land'
            ? 1.05
            : 0.74;

  const surfaceBase =
    surface === 'wood'
      ? 1.04
      : surface === 'stairs'
        ? 1.02
        : surface === 'stone'
          ? 0.96
          : surface === 'earth'
            ? 0.84
            : 0.68; // grass

  const pitchBase =
    surface === 'stairs'
      ? 1.1
      : surface === 'stone'
        ? 1.02
        : surface === 'wood'
          ? 0.92
          : surface === 'earth'
            ? 0.95
            : 0.88;

  const clampedWetness = Math.max(0, Math.min(1, wetness));
  const wetSplashGain =
    clampedWetness > 0.25 && surface !== 'wood'
      ? (clampedWetness - 0.25) * 0.72 * gaitMul
      : 0;

  return {
    gain: Math.max(0.05, Math.min(1.3, gaitMul * surfaceBase)),
    pitchScale: pitchBase * (gait === 'sprint' ? 1.07 : gait === 'crouch' ? 0.92 : 1.0),
    wetSplashGain,
    clothGain: gait === 'sprint' ? 0.26 : gait === 'run' ? 0.16 : gait === 'crouch' ? 0.08 : 0.11,
  };
}
