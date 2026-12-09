import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DayNightController,
  classifyDayPhase,
  evaluateDayNightState,
  formatClockHours,
  getKathmanduLocalHours,
  normalizeHours,
} from './DayNightController';
import { computeFogParameters } from './FogController';
import {
  getDefaultKathmanduSeason,
  getSeasonProfile,
  pickWeightedWeatherForSeason,
} from './SeasonalController';
import { WeatherManager } from './WeatherManager';
import { WindController } from './WindController';
import { getGraphicsPresetConfig } from '../three/graphicsPresets';
import type { DayPhaseId, SeasonType, WeatherType } from '../types/explorer';

test('Kathmandu local time helper applies UTC+05:45 offset accurately', () => {
  // 00:00 UTC -> 05:45 NPT (5.75 hours)
  const utcMidnight = new Date(Date.UTC(2026, 9, 15, 0, 0, 0));
  const ktmHours = getKathmanduLocalHours(utcMidnight);
  assert.ok(Math.abs(ktmHours - 5.75) < 0.02, `expected ~5.75, got ${ktmHours}`);
  assert.equal(formatClockHours(5.75), '05:45 NPT');
  assert.equal(normalizeHours(-2), 22);
  assert.equal(normalizeHours(26.5), 2.5);
});

test('DayNightController classifies all 10 phases across 24-hour cycle continuously', () => {
  const seen = new Set<DayPhaseId>();
  const sampleTimes: number[] = [];
  for (let h = 0; h < 24; h += 0.25) {
    sampleTimes.push(h);
  }

  let prevElev = evaluateDayNightState(0, 'autumn').sunElevationDeg;
  for (const h of sampleTimes) {
    const state = evaluateDayNightState(h, 'autumn');
    seen.add(state.phase);
    // Continuous elevation delta per 15-min step must stay smooth (< 6.5 deg jump)
    assert.ok(
      Math.abs(state.sunElevationDeg - prevElev) < 6.5,
      `jump too large at ${h}h: ${prevElev} -> ${state.sunElevationDeg}`,
    );
    prevElev = state.sunElevationDeg;
  }

  const expectedPhases: DayPhaseId[] = [
    'pre-dawn',
    'early-morning',
    'sunrise',
    'morning',
    'midday',
    'afternoon',
    'golden-hour',
    'sunset',
    'blue-hour',
    'night',
  ];
  for (const phase of expectedPhases) {
    assert.ok(seen.has(phase), `missing day phase ${phase}`);
  }

  const noon = evaluateDayNightState(12.2, 'autumn');
  const midnight = evaluateDayNightState(0.0, 'autumn');
  assert.ok(noon.sunElevationDeg > 55);
  assert.ok(noon.daylightFactor > 0.95);
  assert.equal(noon.isNight, false);
  assert.ok(midnight.sunElevationDeg < -40);
  assert.ok(midnight.starVisibility > 0.85);
  assert.ok(midnight.lampFactor > 0.9);
  assert.equal(midnight.isNight, true);
  assert.ok(midnight.moonElevationDeg > 30);

  // Explicit phase check helper
  assert.equal(classifyDayPhase(6.2, 6.18, 18.08), 'sunrise');
});

test('DayNightController advances time smoothly with speed multiplier and wraps 24h', () => {
  const dn = new DayNightController(23.95, 'spring');
  const next = dn.step(3.6, {
    dayNightEnabled: true,
    timePaused: false,
    useKathmanduTime: false,
    timeSpeed: 100, // 3.6s * 100 / 3600 = +0.1h -> wraps to 0.05h
    manualHours: 12,
  });
  assert.ok(next.hours >= 0 && next.hours < 0.2);
});

test('WeatherManager blends transitions gradually, builds wetness & puddles, and fires thunder after lightning', () => {
  const wm = new WeatherManager('clear');
  const step1 = wm.update(0.5, {
    requestedWeather: 'storm',
    autoWeather: false,
    weatherIntensity: 0.9,
    cloudDensity: 0.7,
    season: 'monsoon',
    randomFn: () => 0.99,
  });

  // Gradual transition: rainRate should not jump straight to 0.9 in 0.5s
  assert.ok(step1.state.rainRate > 0.05 && step1.state.rainRate < 0.6);

  // Advance 8 seconds in rain -> wetness & puddles rise significantly
  for (let i = 0; i < 16; i++) {
    wm.update(0.5, {
      requestedWeather: 'storm',
      autoWeather: false,
      weatherIntensity: 0.9,
      cloudDensity: 0.7,
      season: 'monsoon',
      randomFn: () => 0.99,
    });
  }
  const wetState = wm.getState();
  assert.ok(wetState.rainRate > 0.8);
  assert.ok(wetState.wetness > 0.75);
  assert.ok(wetState.puddleLevel > 0.45);

  // Lightning triggers delayed thunder roll
  wm.triggerLightning(0.9);
  assert.ok(wm.getState().lightningFlash > 0.8);
  let heardThunder = false;
  for (let i = 0; i < 20; i++) {
    const res = wm.update(0.15, {
      requestedWeather: 'storm',
      autoWeather: false,
      weatherIntensity: 0.9,
      cloudDensity: 0.7,
      season: 'monsoon',
      randomFn: () => 0.99,
    });
    if (res.thunderNowStrength > 0) {
      heardThunder = true;
      break;
    }
  }
  assert.equal(heardThunder, true);

  // Switching back to clear dries slowly over time
  const wetBeforeDry = wm.getState().wetness;
  wm.update(1.0, {
    requestedWeather: 'clear',
    autoWeather: false,
    weatherIntensity: 0.7,
    cloudDensity: 0.4,
    season: 'autumn',
    randomFn: () => 0.99,
  });
  assert.ok(wm.getState().wetness <= wetBeforeDry);
});

test('SeasonalController reflects Kathmandu seasonal photoperiods and weather likelihoods', () => {
  const summer = getSeasonProfile('summer');
  const winter = getSeasonProfile('winter');
  const monsoon = getSeasonProfile('monsoon');
  const autumn = getSeasonProfile('autumn');

  assert.ok(summer.daylightHalfSpanHours > winter.daylightHalfSpanHours);
  assert.ok(summer.solarElevationBoostDeg > winter.solarElevationBoostDeg);
  assert.ok(monsoon.weatherWeights.rain + monsoon.weatherWeights.storm > autumn.weatherWeights.rain + autumn.weatherWeights.storm);
  assert.ok(winter.baseMistFloor > autumn.baseMistFloor);

  const seasons: SeasonType[] = ['spring', 'summer', 'monsoon', 'autumn', 'winter'];
  for (const s of seasons) {
    const picked = pickWeightedWeatherForSeason(s, 0.5);
    const validWeathers: WeatherType[] = ['clear', 'cloudy', 'rain', 'mist', 'fog', 'storm'];
    assert.ok(validWeathers.includes(picked));
  }

  assert.equal(getDefaultKathmanduSeason(new Date(Date.UTC(2026, 6, 15))), 'monsoon');
  assert.equal(getDefaultKathmanduSeason(new Date(Date.UTC(2026, 9, 15))), 'autumn');
});

test('WindController interpolates across 0/360 seam and drives gust & slant vectors', () => {
  const wind = new WindController(350, 0.5);
  const w1 = wind.update(0.4, 10, 0.8, 0.25);
  // Should wrap forward across 360 -> ~0..10 rather than spinning 340 degrees backwards
  assert.ok(w1.directionDeg > 345 || w1.directionDeg < 20);
  const len = Math.hypot(w1.dirX, w1.dirZ);
  assert.ok(Math.abs(len - 1) < 0.001);
  assert.ok(w1.effectiveSpeedMps > 2);
  assert.ok(Math.hypot(w1.rainSlantX, w1.rainSlantZ) > 0.2);
});

test('FogController scales distance and valley height fog coherently across weather', () => {
  const dawn = evaluateDayNightState(6.1, 'winter');
  const noon = evaluateDayNightState(12.2, 'autumn');

  const clearWm = new WeatherManager('clear');
  const clearFog = computeFogParameters(0.0019, noon, clearWm.getState(), 'autumn');

  const denseWm = new WeatherManager('fog');
  const denseFog = computeFogParameters(0.0019, dawn, denseWm.getState(), 'winter');

  assert.ok(denseFog.distanceDensity > clearFog.distanceDensity * 4);
  assert.ok(denseFog.heightFogDensity > clearFog.heightFogDensity * 3);
  assert.ok(denseFog.heightFogBaseY > clearFog.heightFogBaseY);
});

test('Graphics presets scale atmospheric budgets across quality tiers and software WebGL', () => {
  const low = getGraphicsPresetConfig('low', false);
  const medium = getGraphicsPresetConfig('medium', false);
  const high = getGraphicsPresetConfig('high', false);
  const ultra = getGraphicsPresetConfig('ultra', false);
  const ultraSoft = getGraphicsPresetConfig('ultra', true);

  assert.ok(low.cloudCount < medium.cloudCount);
  assert.ok(medium.rainParticleCount < high.rainParticleCount);
  assert.ok(high.rainParticleCount < ultra.rainParticleCount);
  assert.equal(low.enableWetSurfaces, false);
  assert.equal(ultra.enableWetSurfaces, true);
  assert.equal(ultraSoft.useCsm, false);
  assert.ok(ultraSoft.rainParticleCount <= 1200);
});
