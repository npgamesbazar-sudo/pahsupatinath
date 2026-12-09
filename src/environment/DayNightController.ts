import type { DayPhaseId, SeasonType } from '../types/explorer';
import { getSeasonProfile } from './SeasonalController';

export interface DayNightState {
  hours: number;
  formattedTime: string;
  phase: DayPhaseId;
  phaseLabel: string;
  sunriseHour: number;
  sunsetHour: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  moonElevationDeg: number;
  moonAzimuthDeg: number;
  daylightFactor: number;
  solarDirectFactor: number;
  twilightWarmth: number;
  goldenHourFactor: number;
  blueHourFactor: number;
  nightFactor: number;
  starVisibility: number;
  lampFactor: number;
  isNight: boolean;
}

const DAY_PHASE_LABELS: Record<DayPhaseId, string> = {
  'pre-dawn': 'Pre-dawn',
  'early-morning': 'Early morning',
  sunrise: 'Sunrise',
  morning: 'Morning',
  midday: 'Midday',
  afternoon: 'Afternoon',
  'golden-hour': 'Golden hour',
  sunset: 'Sunset',
  'blue-hour': 'Blue hour',
  night: 'Night',
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function normalizeHours(hours: number): number {
  const wrapped = hours % 24;
  return wrapped < 0 ? wrapped + 24 : wrapped;
}

/**
 * Returns local decimal hours [0..24) in Asia/Kathmandu (UTC+05:45).
 */
export function getKathmanduLocalHours(date: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kathmandu',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const getNum = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
    const h = getNum('hour') % 24;
    const m = getNum('minute');
    const s = getNum('second');
    if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s)) {
      return normalizeHours(h + m / 60 + s / 3600);
    }
  } catch {
    // Fallback below
  }
  // Exact UTC+05:45 offset
  const ktmMs = date.getTime() + 345 * 60 * 1000;
  const d = new Date(ktmMs);
  return normalizeHours(
    d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600,
  );
}

export function formatClockHours(hours: number): string {
  const norm = normalizeHours(hours);
  const totalMinutes = Math.floor(norm * 60 + 0.0001) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} NPT`;
}

export function classifyDayPhase(
  hours: number,
  sunriseHour: number,
  sunsetHour: number,
): DayPhaseId {
  const h = normalizeHours(hours);

  if (h >= sunriseHour - 1.35 && h < sunriseHour - 0.55) {
    return 'pre-dawn';
  }
  if (h >= sunriseHour - 0.55 && h < sunriseHour - 0.05) {
    return 'early-morning';
  }
  if (h >= sunriseHour - 0.05 && h < sunriseHour + 0.85) {
    return 'sunrise';
  }
  if (h >= sunriseHour + 0.85 && h < 11.25) {
    return 'morning';
  }
  if (h >= 11.25 && h < 14.5) {
    return 'midday';
  }
  if (h >= 14.5 && h < sunsetHour - 1.35) {
    return 'afternoon';
  }
  if (h >= sunsetHour - 1.35 && h < sunsetHour - 0.2) {
    return 'golden-hour';
  }
  if (h >= sunsetHour - 0.2 && h < sunsetHour + 0.55) {
    return 'sunset';
  }
  if (h >= sunsetHour + 0.55 && h < sunsetHour + 1.25) {
    return 'blue-hour';
  }
  return 'night';
}

export function evaluateDayNightState(hours: number, season: SeasonType): DayNightState {
  const normHours = normalizeHours(hours);
  const seasonProfile = getSeasonProfile(season);

  // Solar noon at ~12:08 in Kathmandu
  const solarNoon = 12.13;
  const halfSpan = seasonProfile.daylightHalfSpanHours;
  const sunriseHour = solarNoon - halfSpan;
  const sunsetHour = solarNoon + halfSpan;

  // Smooth continuous sun elevation curve across 24h
  // Maps sunrise -> 0°, solarNoon -> ~60°..78°, solarMidnight -> ~-52°
  const phaseRad = ((normHours - solarNoon) / 24) * Math.PI * 2;
  const baseSin = Math.cos(phaseRad); // +1 at noon, -1 at midnight
  const sunriseOffset = Math.cos(((halfSpan) / 24) * Math.PI * 2);
  const shifted = (baseSin - sunriseOffset) / (1 - sunriseOffset);

  const maxNoonElev = clamp(62 + seasonProfile.solarElevationBoostDeg, 48, 79);
  const minNightElev = -54;
  const sunElevationDeg =
    shifted >= 0 ? shifted * maxNoonElev : shifted * Math.abs(minNightElev);

  // Continuous solar azimuth: East (~88°) -> South (~180°) -> West (~272°) -> North (~360°/0°)
  const dayProgress = ((normHours - solarNoon + 12) % 24) / 24; // 0 at midnight, 0.5 at noon
  const sunAzimuthDeg = (dayProgress * 360) % 360;

  // Moon travels an offset nocturnal arc opposite the sun so moonlight illuminates night courtyards
  const moonPhaseRad = phaseRad + Math.PI * 0.92;
  const moonElevRaw = Math.cos(moonPhaseRad);
  const moonElevationDeg = moonElevRaw * 54;
  const moonAzimuthDeg = (sunAzimuthDeg + 168) % 360;

  const daylightFactor = smoothstep(-5.5, 11.5, sunElevationDeg);
  const solarDirectFactor = smoothstep(-1.5, 9.0, sunElevationDeg);
  const nightFactor = 1 - smoothstep(-11.0, 2.5, sunElevationDeg);

  // Sunrise & sunset warmth envelope peaks near -2°..+14°
  const horizonBand = Math.exp(-Math.pow((sunElevationDeg - 4.5) / 8.5, 2));
  const goldenBand = Math.exp(-Math.pow((sunElevationDeg - 10.5) / 9.5, 2));
  const blueBand = Math.exp(-Math.pow((sunElevationDeg + 5.2) / 4.2, 2));

  const twilightWarmth = clamp(horizonBand, 0, 1);
  const goldenHourFactor = clamp(goldenBand * (1 - nightFactor * 0.6), 0, 1);
  const blueHourFactor = clamp(blueBand, 0, 1);
  const starVisibility = smoothstep(-3.0, -14.5, sunElevationDeg);
  const lampFactor = smoothstep(5.5, -4.5, sunElevationDeg);

  const phase = classifyDayPhase(normHours, sunriseHour, sunsetHour);

  return {
    hours: normHours,
    formattedTime: formatClockHours(normHours),
    phase,
    phaseLabel: DAY_PHASE_LABELS[phase],
    sunriseHour,
    sunsetHour,
    sunElevationDeg,
    sunAzimuthDeg,
    moonElevationDeg,
    moonAzimuthDeg,
    daylightFactor,
    solarDirectFactor,
    twilightWarmth,
    goldenHourFactor,
    blueHourFactor,
    nightFactor,
    starVisibility,
    lampFactor,
    isNight: nightFactor > 0.55,
  };
}

export class DayNightController {
  private hours: number;
  private season: SeasonType;

  constructor(initialHours: number, season: SeasonType = 'autumn') {
    this.hours = normalizeHours(initialHours);
    this.season = season;
  }

  public setHours(hours: number): void {
    this.hours = normalizeHours(hours);
  }

  public getHours(): number {
    return this.hours;
  }

  public setSeason(season: SeasonType): void {
    this.season = season;
  }

  public step(
    dt: number,
    options: {
      dayNightEnabled: boolean;
      timePaused: boolean;
      useKathmanduTime: boolean;
      timeSpeed: number;
      manualHours: number;
    },
  ): DayNightState {
    if (!options.dayNightEnabled) {
      this.hours = normalizeHours(options.manualHours);
    } else if (options.useKathmanduTime) {
      this.hours = getKathmanduLocalHours();
    } else if (!options.timePaused) {
      // Base rate: 1x = real-time (1/3600 hr/sec), scaled smoothly by timeSpeed
      const deltaHours = (dt * Math.max(0, options.timeSpeed)) / 3600;
      this.hours = normalizeHours(this.hours + deltaHours);
    } else {
      this.hours = normalizeHours(options.manualHours);
    }

    return evaluateDayNightState(this.hours, this.season);
  }
}
