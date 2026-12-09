import * as THREE from 'three';
import type { DayNightState } from './DayNightController';
import type { WeatherState } from './WeatherManager';

export interface SunMoonLightParams {
  sunDir: THREE.Vector3;
  moonDir: THREE.Vector3;
  shadowDir: THREE.Vector3;
  sunColor: THREE.Color;
  moonColor: THREE.Color;
  sunIntensity: number;
  moonIntensity: number;
  isMoonPrimaryShadow: boolean;
}

function createGlowDiscTexture(innerRgba: string, midRgba: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0.0, innerRgba);
  grad.addColorStop(0.28, midRgba);
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createMoonDiscTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Soft outer corona
  const halo = ctx.createRadialGradient(64, 64, 20, 64, 64, 62);
  halo.addColorStop(0.0, 'rgba(225, 236, 255, 0.38)');
  halo.addColorStop(0.55, 'rgba(185, 208, 248, 0.12)');
  halo.addColorStop(1.0, 'rgba(150, 180, 230, 0.0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, 128, 128);

  // Moon disc with subtle lunar maria mottling
  ctx.save();
  ctx.beginPath();
  ctx.arc(64, 64, 24, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = '#edf3ff';
  ctx.fillRect(40, 40, 48, 48);

  const maria = [
    [56, 54, 9, 'rgba(170, 184, 206, 0.35)'],
    [71, 60, 7, 'rgba(162, 178, 202, 0.28)'],
    [60, 72, 6, 'rgba(175, 190, 210, 0.25)'],
  ] as const;
  for (const [mx, my, mr, col] of maria) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class SunController {
  public readonly group = new THREE.Group();
  private readonly moonSprite: THREE.Sprite;
  private readonly sunGlowSprite: THREE.Sprite;
  private readonly moonTex: THREE.CanvasTexture;
  private readonly sunGlowTex: THREE.CanvasTexture;

  private readonly state: SunMoonLightParams = {
    sunDir: new THREE.Vector3(0.4, 0.6, 0.4).normalize(),
    moonDir: new THREE.Vector3(-0.4, 0.5, -0.4).normalize(),
    shadowDir: new THREE.Vector3(0.4, 0.6, 0.4).normalize(),
    sunColor: new THREE.Color(0xfff0d6),
    moonColor: new THREE.Color(0x9bb8e8),
    sunIntensity: 2.3,
    moonIntensity: 0.0,
    isMoonPrimaryShadow: false,
  };

  constructor() {
    this.group.name = 'CelestialDiscs';
    this.moonTex = createMoonDiscTexture();
    this.sunGlowTex = createGlowDiscTexture(
      'rgba(255, 240, 205, 0.92)',
      'rgba(255, 198, 128, 0.35)',
    );

    const moonMat = new THREE.SpriteMaterial({
      map: this.moonTex,
      transparent: true,
      depthWrite: false,
      fog: false,
      opacity: 0,
    });
    this.moonSprite = new THREE.Sprite(moonMat);
    this.moonSprite.scale.set(95, 95, 1);

    const sunMat = new THREE.SpriteMaterial({
      map: this.sunGlowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      opacity: 0,
    });
    this.sunGlowSprite = new THREE.Sprite(sunMat);
    this.sunGlowSprite.scale.set(170, 170, 1);

    this.group.add(this.moonSprite, this.sunGlowSprite);
  }

  public update(
    dayNight: DayNightState,
    weather: WeatherState,
    cloudShadowFactor = 1.0,
  ): SunMoonLightParams {
    const sunPhi = THREE.MathUtils.degToRad(90 - dayNight.sunElevationDeg);
    const sunTheta = THREE.MathUtils.degToRad(dayNight.sunAzimuthDeg);
    this.state.sunDir.setFromSphericalCoords(1, sunPhi, sunTheta).normalize();

    const moonPhi = THREE.MathUtils.degToRad(90 - dayNight.moonElevationDeg);
    const moonTheta = THREE.MathUtils.degToRad(dayNight.moonAzimuthDeg);
    this.state.moonDir.setFromSphericalCoords(1, moonPhi, moonTheta).normalize();

    // Sun kelvin color curve: rich amber-gold near horizon -> crisp sunlit cream overhead
    const elevNorm = THREE.MathUtils.clamp((dayNight.sunElevationDeg - 0.5) / 36, 0, 1);
    const horizonWarmth = 1 - elevNorm;
    const overcastCool = weather.cloudDarkness * 0.35;
    this.state.sunColor.setRGB(
      1.0 - overcastCool * 0.25,
      THREE.MathUtils.lerp(0.56, 0.96, elevNorm) - overcastCool * 0.08,
      THREE.MathUtils.lerp(0.28, 0.89, elevNorm) + overcastCool * 0.14,
    );

    const weatherSunScale = (1 - weather.sunAttenuation) * (0.72 + 0.28 * cloudShadowFactor);
    const sunBase = 2.48 * dayNight.solarDirectFactor * (0.85 + 0.15 * (1 - horizonWarmth));
    this.state.sunIntensity = Math.max(0, sunBase * weatherSunScale);

    // Moonlight curves smoothly at night and fades under storm overcast
    const moonElevFactor = THREE.MathUtils.smoothstep(dayNight.moonElevationDeg, -2, 22);
    const nightMoonFade = dayNight.nightFactor * moonElevFactor;
    const moonWeatherFade = 1 - weather.cloudDarkness * 0.72;
    this.state.moonColor.setHex(0x8faee6);
    this.state.moonIntensity = nightMoonFade * 0.21 * moonWeatherFade;

    // Keep directional shadow caster above 9° so shadow map cascades never stretch excessively
    if (dayNight.solarDirectFactor > 0.14) {
      this.state.isMoonPrimaryShadow = false;
      const clampedPhi = THREE.MathUtils.degToRad(90 - Math.max(9.5, dayNight.sunElevationDeg));
      this.state.shadowDir.setFromSphericalCoords(1, clampedPhi, sunTheta).normalize();
    } else {
      this.state.isMoonPrimaryShadow = true;
      const clampedMoonPhi = THREE.MathUtils.degToRad(90 - Math.max(12, dayNight.moonElevationDeg));
      this.state.shadowDir.setFromSphericalCoords(1, clampedMoonPhi, moonTheta).normalize();
    }

    // Position visible Moon disc & subtle horizon Sun halo at far sky shell radius
    const skyR = 1480;
    this.moonSprite.position.copy(this.state.moonDir).multiplyScalar(skyR);
    const moonVis =
      THREE.MathUtils.smoothstep(dayNight.moonElevationDeg, 1, 14) *
      (0.18 + 0.82 * dayNight.nightFactor) *
      (1 - weather.cloudCover * 0.88);
    (this.moonSprite.material as THREE.SpriteMaterial).opacity = THREE.MathUtils.clamp(moonVis, 0, 0.95);

    this.sunGlowSprite.position.copy(this.state.sunDir).multiplyScalar(skyR * 0.96);
    const sunVis =
      THREE.MathUtils.smoothstep(dayNight.sunElevationDeg, -1.5, 8) *
      (1 - weather.sunAttenuation * 0.95) *
      (0.28 + 0.45 * dayNight.twilightWarmth);
    (this.sunGlowSprite.material as THREE.SpriteMaterial).opacity = THREE.MathUtils.clamp(sunVis, 0, 0.7);
    (this.sunGlowSprite.material as THREE.SpriteMaterial).color.copy(this.state.sunColor);

    return this.state;
  }

  public getState(): SunMoonLightParams {
    return this.state;
  }

  public dispose(): void {
    this.moonTex.dispose();
    this.sunGlowTex.dispose();
    (this.moonSprite.material as THREE.Material).dispose();
    (this.sunGlowSprite.material as THREE.Material).dispose();
  }
}
