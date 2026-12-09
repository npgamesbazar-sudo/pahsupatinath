import * as THREE from 'three';
import type { GraphicsPresetConfig } from '../three/graphicsPresets';
import { COURTYARD_Y, GHAT_PROMENADE_Y, PAGODA_CENTER, groundHeightAt } from '../world/terrainMath';
import type { DayNightState } from './DayNightController';
import type { SkyOutputColors } from './SkyController';
import type { SunMoonLightParams } from './SunController';
import type { WeatherState } from './WeatherManager';

function createLampGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0.0, 'rgba(255, 240, 190, 0.95)');
  grad.addColorStop(0.28, 'rgba(255, 175, 72, 0.55)');
  grad.addColorStop(0.7, 'rgba(255, 130, 35, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 110, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface LampNode {
  light: THREE.PointLight;
  flameMesh: THREE.Mesh;
  haloSprite: THREE.Sprite;
  baseIntensity: number;
  seed: number;
}

function templeLocalToWorld(lx: number, ly: number, lz: number): THREE.Vector3 {
  const rotY = -(PAGODA_CENTER.rotRad - Math.PI / 2);
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return new THREE.Vector3(
    PAGODA_CENTER.x + lx * c + lz * s,
    COURTYARD_Y + ly,
    PAGODA_CENTER.z - lx * s + lz * c,
  );
}

export class LightingController {
  public readonly lampGroup = new THREE.Group();
  private readonly sceneRef: THREE.Scene;
  private readonly ambientLight: THREE.AmbientLight;
  private readonly lamps: LampNode[] = [];
  private readonly flameMat: THREE.MeshBasicMaterial;
  private readonly haloMat: THREE.SpriteMaterial;
  private readonly haloTex: THREE.CanvasTexture;
  private readonly lampPostMat: THREE.MeshStandardMaterial;
  private readonly flameGeo: THREE.SphereGeometry;
  private activeLampLimit = 5;

  private readonly tmpHemiSky = new THREE.Color();
  private readonly tmpHemiGround = new THREE.Color();
  private readonly nightSkyCol = new THREE.Color(0x162442);
  private readonly daySkyCol = new THREE.Color(0x9bc8eb);
  private readonly warmSkyCol = new THREE.Color(0xeaa472);
  private readonly stormSkyCol = new THREE.Color(0x434d57);

  private readonly nightGroundCol = new THREE.Color(0x11141c);
  private readonly dayGroundCol = new THREE.Color(0x63513d);
  private readonly wetGroundCol = new THREE.Color(0x32363c);

  constructor(scene: THREE.Scene, quality: GraphicsPresetConfig) {
    this.sceneRef = scene;
    this.lampGroup.name = 'NightHeritageLamps';

    this.ambientLight = new THREE.AmbientLight(0xcddcf4, 0.06);
    scene.add(this.ambientLight);

    this.flameGeo = new THREE.SphereGeometry(0.16, 10, 8);
    this.flameMat = new THREE.MeshBasicMaterial({
      color: 0xffc66e,
      transparent: true,
      opacity: 0,
    });
    this.haloTex = createLampGlowTexture();
    this.haloMat = new THREE.SpriteMaterial({
      map: this.haloTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0,
    });
    this.lampPostMat = new THREE.MeshStandardMaterial({
      color: 0x3b332c,
      roughness: 0.78,
      metalness: 0.35,
    });

    // Twin Dipastambha pillars: flame sits cleanly atop the gilded bowl finial (+4.08m)
    const dNorth = templeLocalToWorld(-11.8, 4.08, -4.4);
    const dSouth = templeLocalToWorld(-11.8, 4.08, 4.4);
    const westGate = templeLocalToWorld(-25.5, 2.75, 0);

    const lampPlacements: Array<{
      pos: THREE.Vector3;
      intensity: number;
      distance: number;
      addStand: boolean;
    }> = [
      { pos: dNorth, intensity: 4.6, distance: 16, addStand: false },
      { pos: dSouth, intensity: 4.6, distance: 16, addStand: false },
      { pos: westGate, intensity: 3.6, distance: 15, addStand: true },
      { pos: new THREE.Vector3(44, GHAT_PROMENADE_Y + 2.35, 58), intensity: 4.2, distance: 16, addStand: true },
      { pos: new THREE.Vector3(61, groundHeightAt(61, 52) + 2.35, 52), intensity: 3.8, distance: 15, addStand: true },
      { pos: new THREE.Vector3(28.5, groundHeightAt(28.5, -14) + 2.35, -14), intensity: 3.4, distance: 14, addStand: true },
    ];

    lampPlacements.forEach((spec, idx) => {
      if (spec.addStand) {
        const stand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.14, 2.25, 8),
          this.lampPostMat,
        );
        stand.position.set(spec.pos.x, spec.pos.y - 1.15, spec.pos.z);
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.16, 0.14, 8),
          this.lampPostMat,
        );
        cap.position.set(spec.pos.x, spec.pos.y - 0.12, spec.pos.z);
        this.lampGroup.add(stand, cap);
      }

      const flameMesh = new THREE.Mesh(this.flameGeo, this.flameMat);
      flameMesh.position.copy(spec.pos);
      this.lampGroup.add(flameMesh);

      const haloSprite = new THREE.Sprite(this.haloMat);
      haloSprite.position.copy(spec.pos);
      haloSprite.scale.set(2.3, 2.3, 1);
      this.lampGroup.add(haloSprite);

      // Unshadowed heritage PointLight with inverse-square decay for intimate diya/oil pools
      const light = new THREE.PointLight(0xff9b38, 0, spec.distance, 2.0);
      light.position.copy(spec.pos);
      this.lampGroup.add(light);

      this.lamps.push({
        light,
        flameMesh,
        haloSprite,
        baseIntensity: spec.intensity,
        seed: idx * 2.17 + 0.8,
      });
    });

    scene.add(this.lampGroup);
    this.updateQuality(quality);
  }

  public updateQuality(quality: GraphicsPresetConfig): void {
    this.activeLampLimit = Math.min(this.lamps.length, quality.nightLampCount);
    this.lamps.forEach((lamp, idx) => {
      lamp.light.visible = idx < this.activeLampLimit;
    });
  }

  public update(
    renderer: THREE.WebGLRenderer,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    csm: {
      lightDirection: THREE.Vector3;
      lights: THREE.DirectionalLight[];
    } | null,
    dayNight: DayNightState,
    weather: WeatherState,
    sunParams: SunMoonLightParams,
    skyColors: SkyOutputColors,
    elapsedSec: number,
  ): void {
    const useMoon = sunParams.isMoonPrimaryShadow;
    const primaryColor = useMoon ? sunParams.moonColor : sunParams.sunColor;
    const primaryIntensity = useMoon ? sunParams.moonIntensity : sunParams.sunIntensity;

    sunLight.color.copy(primaryColor);
    sunLight.intensity = primaryIntensity;

    if (csm) {
      csm.lightDirection
        .set(-sunParams.shadowDir.x, -sunParams.shadowDir.y, -sunParams.shadowDir.z)
        .normalize();
      for (const l of csm.lights) {
        l.color.copy(primaryColor);
        l.intensity = primaryIntensity;
      }
    }

    // Critical PBR realism: scale RoomEnvironment IBL intensity smoothly for night & storm overcast
    const envIblBase = THREE.MathUtils.lerp(0.045, 0.9, dayNight.daylightFactor);
    const envIblWeather = 1 - weather.cloudDarkness * 0.72;
    this.sceneRef.environmentIntensity = THREE.MathUtils.clamp(
      envIblBase * envIblWeather + weather.lightningFlash * 0.55,
      0.03,
      1.1,
    );

    // Hemisphere ambient sky/ground bounce
    this.tmpHemiSky
      .copy(this.nightSkyCol)
      .lerp(this.daySkyCol, dayNight.daylightFactor)
      .lerp(this.warmSkyCol, dayNight.twilightWarmth * (1 - weather.cloudDarkness * 0.7) * 0.5)
      .lerp(this.stormSkyCol, weather.cloudDarkness * 0.82)
      .lerp(skyColors.skyTintColor, 0.25);

    this.tmpHemiGround
      .copy(this.nightGroundCol)
      .lerp(this.dayGroundCol, dayNight.daylightFactor)
      .lerp(this.wetGroundCol, weather.wetness * 0.55);

    const flashBoost = weather.lightningFlash * 1.9;
    if (flashBoost > 0.01) {
      this.tmpHemiSky.lerp(new THREE.Color(0xcbdcff), Math.min(0.85, weather.lightningFlash));
    }

    hemiLight.color.copy(this.tmpHemiSky);
    hemiLight.groundColor.copy(this.tmpHemiGround);
    hemiLight.intensity =
      THREE.MathUtils.lerp(0.10, 0.82, dayNight.daylightFactor) *
        (1 - weather.cloudDarkness * 0.62) +
      flashBoost;

    this.ambientLight.intensity =
      THREE.MathUtils.lerp(0.035, 0.04, dayNight.daylightFactor) +
      weather.lightningFlash * 0.35;

    // Gentle exposure curve keeps nights rich & navigable without ACES clipping
    const targetExposure =
      THREE.MathUtils.lerp(0.78, 0.99, dayNight.daylightFactor) -
      weather.cloudDarkness * 0.18 +
      weather.lightningFlash * 0.2;
    renderer.toneMappingExposure = THREE.MathUtils.clamp(targetExposure, 0.62, 1.15);

    // Heritage courtyard & ghat oil-lamp warmth at dusk/night
    const lampEnvelope = dayNight.lampFactor;
    this.flameMat.opacity = THREE.MathUtils.clamp(lampEnvelope * 0.98, 0, 0.98);
    this.haloMat.opacity = THREE.MathUtils.clamp(lampEnvelope * 0.85, 0, 0.85);
    this.lampGroup.visible = lampEnvelope > 0.015;

    if (this.lampGroup.visible) {
      for (let i = 0; i < this.lamps.length; i++) {
        const lamp = this.lamps[i];
        const flicker =
          1.0 +
          Math.sin(elapsedSec * 6.8 + lamp.seed) * 0.07 +
          Math.cos(elapsedSec * 11.4 + lamp.seed * 1.7) * 0.04;
        lamp.flameMesh.visible = true;
        lamp.haloSprite.visible = true;
        lamp.flameMesh.scale.setScalar(0.88 + 0.28 * lampEnvelope * flicker);
        const hScale = 2.1 + 0.6 * lampEnvelope * flicker;
        lamp.haloSprite.scale.set(hScale, hScale, 1);
        if (i < this.activeLampLimit) {
          lamp.light.visible = true;
          lamp.light.intensity = lamp.baseIntensity * lampEnvelope * flicker;
        } else {
          lamp.light.visible = false;
          lamp.light.intensity = 0;
        }
      }
    }
  }

  public dispose(): void {
    this.flameGeo.dispose();
    this.flameMat.dispose();
    this.haloTex.dispose();
    this.haloMat.dispose();
    this.lampPostMat.dispose();
  }
}
