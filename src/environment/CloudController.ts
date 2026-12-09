import * as THREE from 'three';
import type { GraphicsPresetConfig } from '../three/graphicsPresets';
import type { DayNightState } from './DayNightController';
import type { WeatherState } from './WeatherManager';
import type { WindState } from './WindController';

interface CloudParticle {
  x: number;
  y: number;
  z: number;
  baseScaleX: number;
  baseScaleY: number;
  speedMult: number;
  isCirrus: boolean;
  rotation: number;
  phase: number;
}

function hashSeed(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function createProceduralCloudTexture(variant: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  const lobeCount = variant === 2 ? 7 : 11;
  for (let i = 0; i < lobeCount; i++) {
    const t = i / Math.max(1, lobeCount - 1);
    const cx = 42 + t * 172 + (hashSeed(variant * 97 + i * 13) - 0.5) * 26;
    const arch = Math.sin(t * Math.PI);
    const cy = variant === 2 ? 64 + (hashSeed(i * 19 + variant) - 0.5) * 14 : 78 - arch * 26 + (hashSeed(i * 7 + variant) - 0.5) * 12;
    const rx = (variant === 2 ? 44 : 32 + arch * 22) * (0.85 + hashSeed(i * 23 + variant) * 0.4);
    const ry = (variant === 2 ? 12 : 20 + arch * 16) * (0.85 + hashSeed(i * 31 + variant) * 0.35);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const grad = ctx.createRadialGradient(0, -rx * 0.14, rx * 0.08, 0, 0, rx);
    const alpha = variant === 2 ? 0.24 : 0.42;
    grad.addColorStop(0.0, `rgba(255, 255, 255, ${alpha})`);
    grad.addColorStop(0.55, `rgba(242, 246, 252, ${alpha * 0.58})`);
    grad.addColorStop(1.0, 'rgba(235, 240, 248, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const CLOUD_FIELD_HALF = 580;

export class CloudController {
  public readonly group = new THREE.Group();
  private readonly textures: THREE.CanvasTexture[];
  private readonly materials: THREE.MeshBasicMaterial[];
  private readonly meshes: THREE.InstancedMesh[];
  private readonly particles: CloudParticle[][] = [[], [], []];

  private readonly maxPerLayer = 22;
  private activeTotalCount = 38;
  private cloudShadowFactor = 1.0;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpColor = new THREE.Color();
  private readonly tmpDayCol = new THREE.Color(0xf8f9fb);
  private readonly tmpWarmCol = new THREE.Color(0xf4b288);
  private readonly tmpNightCol = new THREE.Color(0x28354e);
  private readonly tmpStormCol = new THREE.Color(0x46505c);
  private readonly tmpStormScaled = new THREE.Color();
  private readonly tmpFlashCol = new THREE.Color(0xdde8ff);

  constructor(quality: GraphicsPresetConfig) {
    this.group.name = 'CloudLayers';
    this.textures = [
      createProceduralCloudTexture(0),
      createProceduralCloudTexture(1),
      createProceduralCloudTexture(2),
    ];

    const planeGeo = new THREE.PlaneGeometry(1, 1);
    this.materials = this.textures.map(
      (tex, idx) =>
        new THREE.MeshBasicMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          opacity: idx === 2 ? 0.42 : 0.72,
          fog: true,
        }),
    );

    this.meshes = this.materials.map((mat) => {
      const inst = new THREE.InstancedMesh(planeGeo, mat, this.maxPerLayer);
      inst.frustumCulled = false;
      this.group.add(inst);
      return inst;
    });

    for (let layer = 0; layer < 3; layer++) {
      const isCirrus = layer === 2;
      for (let i = 0; i < this.maxPerLayer; i++) {
        const seed = layer * 100 + i;
        this.particles[layer].push({
          x: (hashSeed(seed * 3.1 + 1) * 2 - 1) * CLOUD_FIELD_HALF,
          y: isCirrus
            ? 172 + hashSeed(seed * 2.3 + 5) * 44
            : 78 + hashSeed(seed * 2.7 + 9) * 52,
          z: (hashSeed(seed * 4.3 + 3) * 2 - 1) * CLOUD_FIELD_HALF,
          baseScaleX: isCirrus
            ? 210 + hashSeed(seed + 17) * 165
            : 135 + hashSeed(seed + 19) * 130,
          baseScaleY: isCirrus
            ? 66 + hashSeed(seed + 23) * 42
            : 72 + hashSeed(seed + 29) * 52,
          speedMult: isCirrus ? 0.55 : 0.92 + hashSeed(seed + 37) * 0.28,
          isCirrus,
          rotation: (hashSeed(seed + 41) - 0.5) * 0.35,
          phase: hashSeed(seed + 53) * Math.PI * 2,
        });
      }
    }

    this.updateQuality(quality);
  }

  public updateQuality(quality: GraphicsPresetConfig): void {
    this.activeTotalCount = Math.max(6, quality.cloudCount);
    const perLayer = Math.min(this.maxPerLayer, Math.ceil(this.activeTotalCount / 3));
    this.meshes.forEach((m) => {
      m.count = perLayer;
    });
  }

  public update(
    dt: number,
    dayNight: DayNightState,
    weather: WeatherState,
    wind: WindState,
    cameraPos: THREE.Vector3,
    elapsedSec: number,
  ): number {
    // Cloud color blends cleanly across midday silver, sunrise/sunset peach, storm slate, and night indigo
    this.tmpColor
      .copy(this.tmpNightCol)
      .lerp(this.tmpDayCol, dayNight.daylightFactor)
      .lerp(this.tmpWarmCol, dayNight.twilightWarmth * (1 - weather.cloudDarkness * 0.7) * 0.72);

    this.tmpStormScaled.copy(this.tmpStormCol).multiplyScalar(0.24 + 0.76 * dayNight.daylightFactor);
    this.tmpColor.lerp(this.tmpStormScaled, weather.cloudDarkness * 0.88);
    if (weather.lightningFlash > 0.01) {
      this.tmpColor.lerp(this.tmpFlashCol, weather.lightningFlash * 0.55);
    }

    const cover = THREE.MathUtils.clamp(weather.cloudCover, 0.04, 1.0);
    const scaleBoost = 0.68 + cover * 0.74;

    this.materials.forEach((mat, idx) => {
      mat.color.copy(this.tmpColor);
      const baseOp = idx === 2 ? 0.40 : 0.72;
      mat.opacity = THREE.MathUtils.clamp(baseOp * (0.28 + cover * 0.92), 0.1, 0.92);
    });

    let overheadWeight = 0;
    const perLayerCount = this.meshes[0].count;

    for (let layer = 0; layer < 3; layer++) {
      const list = this.particles[layer];
      const mesh = this.meshes[layer];

      for (let i = 0; i < perLayerCount; i++) {
        const p = list[i];
        p.x += wind.cloudDriftX * p.speedMult * dt;
        p.z += wind.cloudDriftZ * p.speedMult * dt;

        if (p.x > CLOUD_FIELD_HALF) p.x -= CLOUD_FIELD_HALF * 2;
        if (p.x < -CLOUD_FIELD_HALF) p.x += CLOUD_FIELD_HALF * 2;
        if (p.z > CLOUD_FIELD_HALF) p.z -= CLOUD_FIELD_HALF * 2;
        if (p.z < -CLOUD_FIELD_HALF) p.z += CLOUD_FIELD_HALF * 2;

        const puffBreath = 1 + Math.sin(elapsedSec * 0.22 + p.phase) * 0.035;
        this.dummy.position.set(p.x, p.y, p.z);

        // Billboard cumulus cards softly toward viewer yaw; keep high cirrus flatter
        if (p.isCirrus) {
          this.dummy.rotation.set(-Math.PI * 0.42, p.rotation, 0);
        } else {
          const dx = cameraPos.x - p.x;
          const dz = cameraPos.z - p.z;
          const yaw = Math.atan2(dx, dz);
          this.dummy.rotation.set(-0.18, yaw, p.rotation * 0.4);
        }

        // Gradually shrink spare clouds when cloud cover is low instead of abrupt pop
        const cloudSlotRatio = (i + 0.5) / perLayerCount;
        const slotVis = THREE.MathUtils.smoothstep(cover * 1.15, cloudSlotRatio - 0.18, cloudSlotRatio + 0.08);
        const sx = p.baseScaleX * scaleBoost * puffBreath * slotVis;
        const sy = p.baseScaleY * scaleBoost * puffBreath * slotVis;
        this.dummy.scale.set(sx, sy, 1);
        this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);

        if (!p.isCirrus && slotVis > 0.2) {
          const dCenter = Math.hypot(p.x, p.z);
          if (dCenter < 165) {
            overheadWeight += (1 - dCenter / 165) * slotVis;
          }
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
    }

    // Subtle ground illumination modulation from drifting clouds
    const targetShadow = 1 - THREE.MathUtils.clamp(overheadWeight * 0.16, 0, 0.34);
    this.cloudShadowFactor += (targetShadow - this.cloudShadowFactor) * (1 - Math.exp(-dt * 1.8));
    return this.cloudShadowFactor;
  }

  public getCloudShadowFactor(): number {
    return this.cloudShadowFactor;
  }

  public dispose(): void {
    this.meshes[0]?.geometry.dispose();
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
  }
}
