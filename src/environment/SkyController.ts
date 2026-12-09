import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import type { GraphicsPresetConfig } from '../three/graphicsPresets';
import type { DayNightState } from './DayNightController';
import { getSeasonProfile } from './SeasonalController';
import type { SunMoonLightParams } from './SunController';
import type { WeatherState } from './WeatherManager';

export interface SkyOutputColors {
  horizonColor: THREE.Color;
  zenithColor: THREE.Color;
  skyTintColor: THREE.Color;
}

function hashStar(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export class SkyController {
  public readonly group = new THREE.Group();
  public readonly sky: Sky;
  private readonly nightDome: THREE.Mesh;
  private readonly nightDomeMat: THREE.MeshBasicMaterial;
  private readonly starPoints: THREE.Points;
  private readonly starMat: THREE.PointsMaterial;
  private readonly maxStars: number;

  private readonly output: SkyOutputColors = {
    horizonColor: new THREE.Color(0xc5d5e1),
    zenithColor: new THREE.Color(0x5288c4),
    skyTintColor: new THREE.Color(0xb8d4e8),
  };

  private readonly tmpDayHorizon = new THREE.Color();
  private readonly tmpDawnHorizon = new THREE.Color(0xeb9e6b);
  private readonly tmpBlueHorizon = new THREE.Color(0x3a527a);
  private readonly tmpNightHorizon = new THREE.Color(0x111a2e);
  private readonly tmpStormHorizon = new THREE.Color(0x4f5a66);

  private readonly tmpDayZenith = new THREE.Color(0x4b84c4);
  private readonly tmpNightZenith = new THREE.Color(0x090f1d);
  private readonly tmpStormZenith = new THREE.Color(0x36404a);

  constructor(quality: GraphicsPresetConfig) {
    this.group.name = 'SkyAndStars';

    this.sky = new Sky();
    this.sky.scale.setScalar(2000);
    this.group.add(this.sky);

    // Nocturnal indigo sky dome fading smoothly over Sky when sun drops below horizon
    const nightGeo = new THREE.SphereGeometry(1820, 24, 14);
    this.nightDomeMat = new THREE.MeshBasicMaterial({
      color: 0x0b1326,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.nightDome = new THREE.Mesh(nightGeo, this.nightDomeMat);
    this.group.add(this.nightDome);

    // Procedural nocturnal starfield dome
    this.maxStars = 1450;
    const positions = new Float32Array(this.maxStars * 3);
    const colors = new Float32Array(this.maxStars * 3);
    const tmpCol = new THREE.Color();

    for (let i = 0; i < this.maxStars; i++) {
      const u = hashStar(i * 3.1 + 11);
      const v = hashStar(i * 5.7 + 29);
      const theta = u * Math.PI * 2;
      // Keep stars cleanly above horizon (elevation >= 4°)
      const elev = Math.asin(0.07 + v * 0.93);
      const r = 1650;
      const cosE = Math.cos(elev);
      positions[i * 3] = r * cosE * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(elev);
      positions[i * 3 + 2] = r * cosE * Math.sin(theta);

      const tintPick = hashStar(i * 7.3 + 41);
      if (tintPick < 0.25) {
        tmpCol.setRGB(0.84, 0.91, 1.0); // cool blue-white star
      } else if (tintPick < 0.78) {
        tmpCol.setRGB(0.96, 0.96, 0.98); // neutral starlight
      } else {
        tmpCol.setRGB(1.0, 0.92, 0.8); // warm amber giant star
      }
      const brightness = 0.55 + hashStar(i * 11.3 + 3) * 0.45;
      colors[i * 3] = tmpCol.r * brightness;
      colors[i * 3 + 1] = tmpCol.g * brightness;
      colors[i * 3 + 2] = tmpCol.b * brightness;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    starGeo.setDrawRange(0, Math.min(this.maxStars, quality.starCount));

    this.starMat = new THREE.PointsMaterial({
      size: 4.2,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    this.starPoints = new THREE.Points(starGeo, this.starMat);
    this.group.add(this.starPoints);
  }

  public updateQuality(quality: GraphicsPresetConfig): void {
    this.starPoints.geometry.setDrawRange(0, Math.min(this.maxStars, quality.starCount));
  }

  public update(
    dayNight: DayNightState,
    weather: WeatherState,
    sunParams: SunMoonLightParams,
    elapsedSec: number,
  ): SkyOutputColors {
    const seasonProfile = getSeasonProfile(
      // keep season warm/humidity nuances crisp
      'autumn',
    );
    void seasonProfile;

    // 1. Update Three.js Sky Rayleigh / Mie uniforms continuously
    const uniforms = this.sky.material.uniforms;
    uniforms['sunPosition'].value.copy(sunParams.sunDir);

    const lowSunTurbidity = dayNight.twilightWarmth * 5.4;
    const weatherTurbidity = weather.cloudDarkness * 9.5 + weather.mistBoost * 4.2;
    uniforms['turbidity'].value = 2.6 + lowSunTurbidity + weatherTurbidity;

    const baseRayleigh = THREE.MathUtils.lerp(1.4, 2.75, dayNight.daylightFactor);
    uniforms['rayleigh'].value = Math.max(0.28, baseRayleigh * (1 - weather.cloudDarkness * 0.72));

    const mieBase = 0.005 + dayNight.twilightWarmth * 0.016 + weather.mistBoost * 0.014;
    uniforms['mieCoefficient'].value = mieBase;
    uniforms['mieDirectionalG'].value = 0.78 + dayNight.twilightWarmth * 0.09;

    // Fade physical daylight Sky smoothly into nightDome or storm overcast dome
    const overcastMask = weather.cloudDarkness * 0.72;
    this.sky.visible = dayNight.nightFactor < 0.96 && overcastMask < 0.94;
    this.nightDomeMat.opacity = THREE.MathUtils.clamp(
      Math.max(dayNight.nightFactor * 0.95, overcastMask * 0.86),
      0,
      0.98,
    );
    const stormSkyCol = this.tmpStormZenith.clone().multiplyScalar(0.24 + 0.76 * dayNight.daylightFactor);
    this.nightDomeMat.color
      .copy(this.tmpNightZenith)
      .lerp(stormSkyCol, weather.cloudDarkness * 0.92);
    if (weather.lightningFlash > 0.01) {
      this.nightDomeMat.color.lerp(new THREE.Color(0xcbdcff), weather.lightningFlash * 0.55);
    }

    // 2. Twinkling nocturnal stars dimmed smoothly by cloud cover and twilight
    const clearSkyStars = 1 - weather.cloudCover * 0.92;
    const starAlpha = dayNight.starVisibility * clearSkyStars * 0.95;
    this.starPoints.visible = starAlpha > 0.01;
    this.starMat.opacity = starAlpha;
    this.starPoints.rotation.y = elapsedSec * 0.0025;

    // 3. Derive coherent Horizon + Zenith colors used by FogExp2, scene background & Bagmati Fresnel
    this.tmpDayHorizon.setRGB(0.76, 0.84, 0.9);
    this.output.horizonColor
      .copy(this.tmpNightHorizon)
      .lerp(this.tmpBlueHorizon, dayNight.blueHourFactor * 0.85)
      .lerp(this.tmpDayHorizon, dayNight.daylightFactor)
      .lerp(this.tmpDawnHorizon, dayNight.twilightWarmth * (1 - weather.cloudDarkness * 0.65) * 0.76);

    const stormTint = this.tmpStormHorizon.clone();
    stormTint.multiplyScalar(0.22 + 0.78 * dayNight.daylightFactor);
    this.output.horizonColor.lerp(stormTint, weather.cloudDarkness * 0.84);
    if (weather.lightningFlash > 0.01) {
      this.output.horizonColor.lerp(new THREE.Color(0xcbdcff), weather.lightningFlash * 0.48);
    }

    this.output.zenithColor
      .copy(this.tmpNightZenith)
      .lerp(this.tmpDayZenith, dayNight.daylightFactor)
      .lerp(this.tmpStormZenith, weather.cloudDarkness * (0.25 + 0.55 * dayNight.daylightFactor));

    this.output.skyTintColor.copy(this.output.horizonColor).lerp(this.output.zenithColor, 0.42);
    return this.output;
  }

  public dispose(): void {
    this.nightDome.geometry.dispose();
    this.nightDomeMat.dispose();
    this.starPoints.geometry.dispose();
    this.starMat.dispose();
  }
}
