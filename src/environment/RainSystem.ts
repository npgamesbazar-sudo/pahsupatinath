import * as THREE from 'three';
import type { GraphicsPresetConfig } from '../three/graphicsPresets';
import { groundHeightAt } from '../world/terrainMath';
import type { DayNightState } from './DayNightController';
import type { WeatherState } from './WeatherManager';
import type { WindState } from './WindController';

const RAIN_RADIUS = 24;
const RAIN_TOP_OFFSET = 20;
const RAIN_BOTTOM_OFFSET = -4;

function hashSeed(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function createRainStreakTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 16, 64);

  const grad = ctx.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0.0, 'rgba(225, 240, 255, 0.0)');
  grad.addColorStop(0.18, 'rgba(232, 244, 255, 0.85)');
  grad.addColorStop(0.82, 'rgba(245, 250, 255, 0.96)');
  grad.addColorStop(1.0, 'rgba(245, 250, 255, 0.0)');

  const horiz = ctx.createLinearGradient(0, 0, 16, 0);
  horiz.addColorStop(0.0, 'rgba(255, 255, 255, 0.0)');
  horiz.addColorStop(0.2, 'rgba(255, 255, 255, 1.0)');
  horiz.addColorStop(0.8, 'rgba(255, 255, 255, 1.0)');
  horiz.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 16, 64);
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = horiz;
  ctx.fillRect(0, 0, 16, 64);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCrossStreakGeometry(): THREE.BufferGeometry {
  const hw = 0.044;
  // Two crossed vertical quads (XY and ZY), anchored at base (y = 0..1)
  const positions = new Float32Array([
    -hw, 0, 0,
     hw, 0, 0,
     hw, 1, 0,
    -hw, 1, 0,
    0, 0, -hw,
    0, 0,  hw,
    0, 1,  hw,
    0, 1, -hw,
  ]);
  const uvs = new Float32Array([
    0, 0,
    1, 0,
    1, 1,
    0, 1,
    0, 0,
    1, 0,
    1, 1,
    0, 1,
  ]);
  const indices = [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7];

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createSplashTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);

  ctx.strokeStyle = 'rgba(225, 239, 252, 0.9)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(32, 32, 22, 0, Math.PI * 2);
  ctx.stroke();

  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 18);
  grad.addColorStop(0, 'rgba(235, 245, 255, 0.8)');
  grad.addColorStop(1, 'rgba(235, 245, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(32, 32, 16, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RainSystem {
  public readonly group = new THREE.Group();

  private readonly maxDrops = 3600;
  private readonly dropSpeeds: Float32Array;
  private readonly dropCoords: Float32Array; // [x, y, z] per drop
  private readonly rainGeo: THREE.BufferGeometry;
  private readonly rainTex: THREE.CanvasTexture;
  private readonly rainMat: THREE.MeshBasicMaterial;
  private readonly rainMesh: THREE.InstancedMesh;

  private readonly maxSplashes = 440;
  private readonly splashCoords: Float32Array; // [x, y, z, age]
  private readonly splashPositions: Float32Array;
  private readonly splashGeo: THREE.BufferGeometry;
  private readonly splashTex: THREE.CanvasTexture;
  private readonly splashMat: THREE.PointsMaterial;
  private readonly splashPoints: THREE.Points;

  private activeDropBudget = 2200;
  private activeSplashBudget = 280;

  // Reusable math temporaries for zero per-frame allocations
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly tmpDir = new THREE.Vector3();
  private readonly tmpPos = new THREE.Vector3();
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpScale = new THREE.Vector3(1, 1, 1);
  private readonly tmpMat = new THREE.Matrix4();

  constructor(quality: GraphicsPresetConfig) {
    this.group.name = 'RainAndSplashes';

    // 1. Pre-allocated Rain Streak Instanced Ribbons (visible across DPIs and software WebGL)
    this.dropCoords = new Float32Array(this.maxDrops * 3);
    this.dropSpeeds = new Float32Array(this.maxDrops);

    for (let i = 0; i < this.maxDrops; i++) {
      const angle = hashSeed(i * 3.7 + 1) * Math.PI * 2;
      const nearRing = i % 2 === 0;
      const rad = nearRing
        ? 1.2 + Math.sqrt(hashSeed(i * 5.3 + 2)) * 9.5
        : 4.0 + Math.sqrt(hashSeed(i * 5.3 + 2)) * (RAIN_RADIUS - 4.0);
      const x = Math.cos(angle) * rad;
      const z = Math.sin(angle) * rad;
      const y = RAIN_BOTTOM_OFFSET + hashSeed(i * 7.1 + 3) * (RAIN_TOP_OFFSET - RAIN_BOTTOM_OFFSET);

      this.dropCoords[i * 3] = x;
      this.dropCoords[i * 3 + 1] = y;
      this.dropCoords[i * 3 + 2] = z;
      this.dropSpeeds[i] = 17.5 + hashSeed(i * 11.3 + 5) * 7.5;
    }

    this.rainGeo = createCrossStreakGeometry();
    this.rainTex = createRainStreakTexture();
    this.rainMat = new THREE.MeshBasicMaterial({
      map: this.rainTex,
      color: 0xd9ecff,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    this.rainMesh = new THREE.InstancedMesh(this.rainGeo, this.rainMat, this.maxDrops);
    this.rainMesh.count = 0;
    this.rainMesh.frustumCulled = false;
    this.group.add(this.rainMesh);

    // 2. Ground & Water Rain Splash Particles
    this.splashCoords = new Float32Array(this.maxSplashes * 4);
    this.splashPositions = new Float32Array(this.maxSplashes * 3);
    for (let i = 0; i < this.maxSplashes; i++) {
      this.splashCoords[i * 4 + 3] = hashSeed(i * 4.3 + 9); // staggered phase 0..1
    }

    this.splashGeo = new THREE.BufferGeometry();
    this.splashGeo.setAttribute('position', new THREE.BufferAttribute(this.splashPositions, 3));
    this.splashGeo.setDrawRange(0, 0);

    this.splashTex = createSplashTexture();
    this.splashMat = new THREE.PointsMaterial({
      map: this.splashTex,
      color: 0xd9ecfa,
      size: 0.46,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      sizeAttenuation: true,
    });

    this.splashPoints = new THREE.Points(this.splashGeo, this.splashMat);
    this.splashPoints.frustumCulled = false;
    this.group.add(this.splashPoints);

    this.updateQuality(quality);
  }

  public updateQuality(quality: GraphicsPresetConfig): void {
    this.activeDropBudget = Math.min(this.maxDrops, quality.rainParticleCount);
    this.activeSplashBudget = Math.min(this.maxSplashes, quality.splashCount);
  }

  public update(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    weather: WeatherState,
    wind: WindState,
    dayNight: DayNightState,
  ): void {
    const rate = THREE.MathUtils.clamp(weather.rainRate, 0, 1);
    if (rate < 0.015) {
      this.group.visible = false;
      this.rainMesh.count = 0;
      return;
    }
    this.group.visible = true;

    const activeDrops = Math.max(48, Math.floor(this.activeDropBudget * rate));
    const activeSplashes = Math.max(12, Math.floor(this.activeSplashBudget * rate));

    // Adapt streak brightness to daylight vs night/moonlight/lightning
    const dayLum = THREE.MathUtils.lerp(0.45, 0.95, dayNight.daylightFactor);
    const flashBoost = weather.lightningFlash * 0.45;
    this.rainMat.color.setRGB(
      0.78 * dayLum + flashBoost,
      0.88 * dayLum + flashBoost,
      1.0 * dayLum + flashBoost,
    );
    this.rainMat.opacity = THREE.MathUtils.clamp(0.38 + rate * 0.48, 0.2, 0.86);

    this.splashMat.color.copy(this.rainMat.color);
    this.splashMat.opacity = THREE.MathUtils.clamp(0.32 + rate * 0.52, 0.2, 0.85);

    const streakScale = 0.048 + rate * 0.032;
    const minY = playerY + RAIN_BOTTOM_OFFSET;
    const maxY = playerY + RAIN_TOP_OFFSET;
    const spanY = maxY - minY;
    const vx = wind.rainSlantX;
    const vz = wind.rainSlantZ;

    for (let i = 0; i < activeDrops; i++) {
      const cIdx = i * 3;
      const spd = this.dropSpeeds[i] * (0.85 + rate * 0.35);

      let x = this.dropCoords[cIdx] + vx * dt;
      let y = this.dropCoords[cIdx + 1] - spd * dt;
      let z = this.dropCoords[cIdx + 2] + vz * dt;

      // Wrap relative to moving player seamlessly in X/Z/Y
      const dx = x - playerX;
      const dz = z - playerZ;
      if (dx > RAIN_RADIUS) x -= RAIN_RADIUS * 2;
      else if (dx < -RAIN_RADIUS) x += RAIN_RADIUS * 2;
      if (dz > RAIN_RADIUS) z -= RAIN_RADIUS * 2;
      else if (dz < -RAIN_RADIUS) z += RAIN_RADIUS * 2;

      if (y < minY) {
        y += spanY;
        const rAngle = hashSeed(i + y * 0.37 + playerX * 0.1) * Math.PI * 2;
        const rDist = Math.sqrt(hashSeed(i * 1.9 + playerZ * 0.2)) * RAIN_RADIUS;
        x = playerX + Math.cos(rAngle) * rDist;
        z = playerZ + Math.sin(rAngle) * rDist;
      } else if (y > maxY) {
        y -= spanY;
      }

      this.dropCoords[cIdx] = x;
      this.dropCoords[cIdx + 1] = y;
      this.dropCoords[cIdx + 2] = z;

      this.tmpDir.set(-vx * streakScale, spd * streakScale, -vz * streakScale);
      const streakLen = Math.max(0.45, this.tmpDir.length());
      this.tmpDir.divideScalar(streakLen);
      this.tmpQuat.setFromUnitVectors(this.upVec, this.tmpDir);
      this.tmpPos.set(x, y, z);
      this.tmpScale.set(1, streakLen, 1);
      this.tmpMat.compose(this.tmpPos, this.tmpQuat, this.tmpScale);
      this.rainMesh.setMatrixAt(i, this.tmpMat);
    }

    this.rainMesh.count = activeDrops;
    this.rainMesh.instanceMatrix.needsUpdate = true;

    // Update splash rings near terrain/courtyard/river level
    for (let i = 0; i < activeSplashes; i++) {
      const sIdx = i * 4;
      let age = this.splashCoords[sIdx + 3] + dt * (2.6 + rate * 1.8);
      if (age >= 1.0 || this.splashPositions[i * 3 + 1] === 0) {
        age = age % 1.0;
        const ang = hashSeed(i * 2.9 + playerX * 0.13 + age * 19.1) * Math.PI * 2;
        const dist = 1.4 + Math.sqrt(hashSeed(i * 6.1 + playerZ * 0.17)) * 18.5;
        const sx = playerX + Math.cos(ang) * dist;
        const sz = playerZ + Math.sin(ang) * dist;
        const sy = groundHeightAt(sx, sz) + 0.05;
        this.splashCoords[sIdx] = sx;
        this.splashCoords[sIdx + 1] = sy;
        this.splashCoords[sIdx + 2] = sz;
      }
      this.splashCoords[sIdx + 3] = age;

      const pIdx = i * 3;
      this.splashPositions[pIdx] = this.splashCoords[sIdx];
      this.splashPositions[pIdx + 1] = this.splashCoords[sIdx + 1] + Math.sin(age * Math.PI) * 0.12;
      this.splashPositions[pIdx + 2] = this.splashCoords[sIdx + 2];
    }

    this.splashGeo.setDrawRange(0, activeSplashes);
    (this.splashGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  public dispose(): void {
    this.rainGeo.dispose();
    this.rainTex.dispose();
    this.rainMat.dispose();
    this.splashGeo.dispose();
    this.splashTex.dispose();
    this.splashMat.dispose();
  }
}
