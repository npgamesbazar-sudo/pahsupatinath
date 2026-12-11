import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PASHUPATI_BOUNDS, PASHUPATI_LANDMARKS, pointInPolygon } from '../geo/pashupatiData';
import { PASHUPATI_OSM_SRTM } from '../geo/pashupatiOsmSrtm';
import {
  COURTYARD_Y,
  GHAT_PROMENADE_Y,
  PAGODA_CENTER,
  VERIFIED_BRIDGES,
  bridgeDeckHeightAt,
  groundHeightAt,
  naturalTerrainHeightAt,
  pagodaLocalToWorld,
  queryBagmatiRiver,
  riverWaterSurfaceY,
} from '../world/terrainMath';
import { GRAPHICS_PRESET_CONFIGS, type GraphicsPresetConfig } from './graphicsPresets';
import {
  buildHeritageBuilding,
  createNewarSingleTierShrine,
  createVasukiNagaShrine,
} from './heritageArchitecture';
import type { PashupatiMaterials } from './materials';

export interface PashupatiEnvironmentHandle {
  group: THREE.Group;
  updateQuality: (quality: GraphicsPresetConfig) => void;
}

function hashSeed(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Builds the 840m x 670m Pashupati valley terrain mesh synthesized from real NASA SRTM 30m
 * elevation samples and verified OSM river/courtyard/ghat geometry, with wet shoreline vertex color transition.
 */
function buildTerrainMesh(mats: PashupatiMaterials): THREE.Mesh {
  const width = PASHUPATI_BOUNDS.maxX - PASHUPATI_BOUNDS.minX + 80;
  const depth = PASHUPATI_BOUNDS.maxZ - PASHUPATI_BOUNDS.minZ + 80;
  const cx = (PASHUPATI_BOUNDS.minX + PASHUPATI_BOUNDS.maxX) / 2;
  const cz = (PASHUPATI_BOUNDS.minZ + PASHUPATI_BOUNDS.maxZ) / 2;

  const segsX = 200;
  const segsZ = 160;
  const geo = new THREE.PlaneGeometry(width, depth, segsX, segsZ);
  geo.rotateX(-Math.PI / 2);
  geo.translate(cx, 0, cz);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const grassCol = new THREE.Color(0x5b703d);
  const forestCol = new THREE.Color(0x3f542d);
  const courtyardEarthy = new THREE.Color(0x887c6a);
  const bankCol = new THREE.Color(0x766c5b);
  const wetShoreCol = new THREE.Color(0x3b3d31);
  const wetBedCol = new THREE.Color(0x2d2b24);
  const tempCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = naturalTerrainHeightAt(x, z);
    pos.setY(i, y);

    const river = queryBagmatiRiver(x, z);
    if (y < river.waterY + 0.08) {
      tempCol.copy(wetBedCol);
    } else if (y < river.waterY + 0.55 || river.dist < river.halfWidth + 1.8) {
      const wt = THREE.MathUtils.clamp((y - river.waterY) / 0.55, 0, 1);
      tempCol.copy(wetShoreCol).lerp(bankCol, wt);
    } else if (river.dist < river.halfWidth + 4.5) {
      const t = THREE.MathUtils.clamp((river.dist - river.halfWidth - 1.2) / 3.3, 0, 1);
      tempCol.copy(bankCol).lerp(forestCol, t);
    } else if (Math.abs(x) < 46 && Math.abs(z) < 40) {
      tempCol.copy(courtyardEarthy);
    } else if (pointInPolygon(x, z, PASHUPATI_OSM_SRTM.polygons.mirgasthali)) {
      const noise = 0.5 + 0.5 * Math.sin(x * 0.08 + z * 0.09);
      tempCol.copy(forestCol).lerp(grassCol, noise * 0.52);
    } else {
      const noise = 0.5 + 0.5 * Math.sin(x * 0.07 + z * 0.06);
      tempCol.copy(forestCol).lerp(grassCol, noise);
    }

    colors[i * 3] = tempCol.r;
    colors[i * 3 + 1] = tempCol.g;
    colors[i * 3 + 2] = tempCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrain = new THREE.Mesh(geo, mats.terrainGrass);
  terrain.receiveShadow = true;
  return terrain;
}

/**
 * Builds distant Kathmandu basin hills and valley horizon terrain ring outside the core 840m zone.
 */
function buildDistantValleyTerrain(mats: PashupatiMaterials): THREE.Mesh {
  const cx = (PASHUPATI_BOUNDS.minX + PASHUPATI_BOUNDS.maxX) / 2;
  const cz = (PASHUPATI_BOUNDS.minZ + PASHUPATI_BOUNDS.maxZ) / 2;

  const ringGeo = new THREE.RingGeometry(430, 1180, 96, 10);
  ringGeo.rotateX(-Math.PI / 2);
  ringGeo.translate(cx, 0, cz);

  const pos = ringGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const nearHill = new THREE.Color(0x4c6038);
  const farHill = new THREE.Color(0x5d6e56);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x - cx, z - cz);
    const distNorm = THREE.MathUtils.clamp((r - 430) / 750, 0, 1);

    const ridge =
      Math.sin(x * 0.0055 + 0.6) * Math.cos(z * 0.0048 - 0.3) * 26 +
      Math.sin((x + z) * 0.011) * 9;
    const baseRise = Math.pow(distNorm, 1.45) * 48;
    const edgeGround = naturalTerrainHeightAt(
      THREE.MathUtils.clamp(x, PASHUPATI_BOUNDS.minX, PASHUPATI_BOUNDS.maxX),
      THREE.MathUtils.clamp(z, PASHUPATI_BOUNDS.minZ, PASHUPATI_BOUNDS.maxZ),
    );
    const y = edgeGround * (1 - distNorm * 0.6) + baseRise + ridge * distNorm - 1.2;
    pos.setY(i, y);

    tmp.copy(nearHill).lerp(farHill, distNorm);
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  ringGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  ringGeo.computeVertexNormals();

  const mesh = new THREE.Mesh(ringGeo, mats.terrainGrass);
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Builds the continuous Bagmati River ribbon directly from the 62-point OSM river centerline
 * and measured riverbank half-widths, sloping smoothly downstream.
 * Winding order uses (a, e, b) and (b, e, d) so normals face +Y upward.
 */
function buildBagmatiRiver(mats: PashupatiMaterials): THREE.Group {
  const group = new THREE.Group();
  const profile = PASHUPATI_OSM_SRTM.riverCenterProfile;

  const samples: Array<{ x: number; z: number; hw: number; wy: number }> = [];
  const totalSegs = profile.length - 1;
  for (let i = 0; i < totalSegs; i++) {
    const [ax, az, ahw] = profile[i];
    const [bx, bz, bhw] = profile[i + 1];
    const dist = Math.hypot(bx - ax, bz - az);
    const sub = Math.max(2, Math.ceil(dist / 5));
    for (let s = 0; s < sub; s++) {
      const t = s / sub;
      const tAlong = (i + t) / totalSegs;
      samples.push({
        x: THREE.MathUtils.lerp(ax, bx, t),
        z: THREE.MathUtils.lerp(az, bz, t),
        hw: THREE.MathUtils.lerp(ahw, bhw, t) + 1.85,
        wy: riverWaterSurfaceY(tAlong),
      });
    }
  }
  const last = profile[profile.length - 1];
  samples.push({ x: last[0], z: last[1], hw: last[2] + 1.85, wy: riverWaterSurfaceY(1) });

  const widthSegs = 8;
  const rows = samples.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let accumDist = 0;
  for (let r = 0; r < rows; r++) {
    const cur = samples[r];
    const prev = samples[Math.max(0, r - 1)];
    const next = samples[Math.min(rows - 1, r + 1)];
    if (r > 0) accumDist += Math.hypot(cur.x - prev.x, cur.z - prev.z);

    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    const nx = -tz / len;
    const nz = tx / len;

    for (let c = 0; c <= widthSegs; c++) {
      const u = c / widthSegs;
      const offset = (u * 2 - 1) * cur.hw;
      positions.push(cur.x + nx * offset, cur.wy, cur.z + nz * offset);
      uvs.push(u * 2, accumDist * 0.08);
    }
  }

  const stride = widthSegs + 1;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < widthSegs; c++) {
      const a = r * stride + c;
      const b = (r + 1) * stride + c;
      const d = (r + 1) * stride + (c + 1);
      const e = r * stride + (c + 1);
      indices.push(a, e, b);
      indices.push(b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const riverMesh = new THREE.Mesh(geo, mats.riverWater);
  riverMesh.receiveShadow = false;
  group.add(riverMesh);

  // Rajarajeshwari Pokhari pond water surface (OSM Way 951468052)
  const pondShape = new THREE.Shape();
  const pondPts = PASHUPATI_OSM_SRTM.polygons.rajrajeshwariPond;
  if (pondPts.length >= 3) {
    pondShape.moveTo(pondPts[0][0], -pondPts[0][1]);
    for (let i = 1; i < pondPts.length; i++) {
      pondShape.lineTo(pondPts[i][0], -pondPts[i][1]);
    }
    const pondGeo = new THREE.ShapeGeometry(pondShape);
    pondGeo.rotateX(-Math.PI / 2);
    const pondMesh = new THREE.Mesh(pondGeo, mats.riverWater);
    pondMesh.position.y = -2.35;
    group.add(pondMesh);
  }

  return group;
}

/**
 * Builds a small carved stone votive chaitya for courtyard and ghat detailing.
 */
function createVotiveChaitya(mats: PashupatiMaterials, scale = 1): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(scale);

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.35, 1.1), mats.ghatGranite);
  base.position.y = 0.175;
  base.castShadow = true;
  base.receiveShadow = true;

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.3, 0.84), mats.mossStone);
  plinth.position.y = 0.5;
  plinth.castShadow = true;

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.36, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
    mats.ghatGranite,
  );
  dome.position.y = 0.65;
  dome.castShadow = true;

  const harmika = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.26), mats.agedBronze);
  harmika.position.y = 1.05;

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 8), mats.gildedCopper);
  spire.position.y = 1.34;
  spire.castShadow = true;

  g.add(base, plinth, dome, harmika, spire);
  return g;
}

/**
 * Builds the Western Courtyard paving (OSM Way 1328797215), irregular beveled instanced flagstone pavers,
 * Aryaghat wet/stepped stone embankments, votive chaityas, and Pandra Shivalaya east-bank retaining walls.
 */
function buildCourtyardAndGhats(
  mats: PashupatiMaterials,
  maxPaverCount: number,
): { group: THREE.Group; paverInst: THREE.InstancedMesh } {
  const group = new THREE.Group();

  // Base Flagstone Courtyard polygon based on OSM Way 1328797215
  const cShape = new THREE.Shape();
  const cPts = PASHUPATI_OSM_SRTM.polygons.complex;
  if (cPts.length >= 3) {
    cShape.moveTo(cPts[0][0], -cPts[0][1]);
    for (let i = 1; i < cPts.length; i++) {
      cShape.lineTo(cPts[i][0], -cPts[i][1]);
    }
    const slabGeo = new THREE.ShapeGeometry(cShape);
    slabGeo.rotateX(-Math.PI / 2);
    const slab = new THREE.Mesh(slabGeo, mats.courtyardStone);
    slab.position.y = COURTYARD_Y + 0.028;
    slab.receiveShadow = true;
    group.add(slab);
  }

  // Instanced flush inlaid flagstone pavers arranged along the Western Courtyard grid
  const paverGeo = new THREE.BoxGeometry(1.18, 0.016, 0.94);
  const paverInst = new THREE.InstancedMesh(paverGeo, mats.ghatGranite, maxPaverCount);
  paverInst.castShadow = false;
  paverInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0;

  for (let i = 0; i < maxPaverCount * 3 && placed < maxPaverCount; i++) {
    const rx = -24 + hashSeed(i * 1.9 + 7) * 44;
    const rz = -22 + hashSeed(i * 2.7 + 19) * 44;
    // Keep clear of Main Pagoda core & Nandi plinth
    if (Math.hypot(rx - 3.5, rz - 0.7) < 11.4) continue;
    if (Math.hypot(rx + 8.1, rz + 8.1) < 2.8) continue;
    if (!pointInPolygon(rx, rz, cPts)) continue;

    dummy.position.set(rx, COURTYARD_Y + 0.030 + hashSeed(i + 41) * 0.004, rz);
    dummy.rotation.set(0, -0.65 + (hashSeed(i + 88) - 0.5) * 0.04, 0);
    dummy.scale.set(
      0.85 + hashSeed(i + 12) * 0.35,
      1,
      0.85 + hashSeed(i + 25) * 0.35,
    );
    dummy.updateMatrix();
    paverInst.setMatrixAt(placed, dummy.matrix);

    const shade = 0.84 + hashSeed(i + 99) * 0.14;
    tint.setRGB(shade, shade * 0.96, shade * 0.89);
    paverInst.setColorAt(placed, tint);
    placed++;
  }
  paverInst.count = placed;
  paverInst.instanceMatrix.needsUpdate = true;
  if (paverInst.instanceColor) paverInst.instanceColor.needsUpdate = true;
  paverInst.computeBoundingSphere();
  group.add(paverInst);

  // Votive Chaitya stone shrines framing the courtyard & Aryaghat approaches
  const chaityaCoords: Array<[number, number, number]> = [
    [-19.5, -14.8, 0.92],
    [-19.2, -5.2, 0.85],
    [18.8, -12.5, 0.9],
    [-16.2, 16.2, 0.88],
    [-22.5, 96.0, 0.95],
    [-18.8, 126.0, 0.92],
  ];
  for (const [cx, cz, sc] of chaityaCoords) {
    const ch = createVotiveChaitya(mats, sc);
    ch.position.set(cx, groundHeightAt(cx, cz), cz);
    group.add(ch);
  }

  // Aryaghat West Bank Stone Cremation Promenade & Multi-Tier Wet River Steps (OSM Way 80913711)
  const aryaPts = PASHUPATI_OSM_SRTM.polygons.aryaGhat;
  if (aryaPts.length >= 4) {
    const ghatStrip = new THREE.Mesh(new THREE.BoxGeometry(8.6, 1.35, 92), mats.ghatGranite);
    ghatStrip.position.set(-20.5, GHAT_PROMENADE_Y - 1.35, 134);
    ghatStrip.rotation.y = 0.24;
    ghatStrip.receiveShadow = true;
    ghatStrip.castShadow = true;
    group.add(ghatStrip);

    // Individual Aryaghat cremation stone platforms with multi-tier mossy granite water steps & dignified plinth aprons
    for (let i = 0; i < 6; i++) {
      const gz = 86 + i * 16;
      const rQ = queryBagmatiRiver(-10, gz);
      const px = rQ.closestX - rQ.halfWidth - 2.6;
      const py = naturalTerrainHeightAt(px, gz);

      const platform = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.38, 6.2), mats.ghatGranite);
      platform.position.set(px, py - 0.06, gz);
      platform.rotation.y = 0.22;
      platform.receiveShadow = true;
      platform.castShadow = true;

      const stoneApron = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 3.2), mats.carvedSandstone);
      stoneApron.position.set(px - 0.15, py + 0.16, gz);
      stoneApron.rotation.y = 0.22;
      stoneApron.receiveShadow = true;

      const upperStep = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.34, 6.0), mats.ghatGranite);
      upperStep.position.set(px + 1.3, rQ.waterY + 0.68, gz);
      upperStep.rotation.y = 0.22;
      upperStep.receiveShadow = true;

      const midStep = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.32, 5.8), mats.ghatGranite);
      midStep.position.set(px + 2.0, rQ.waterY + 0.36, gz);
      midStep.rotation.y = 0.22;
      midStep.receiveShadow = true;

      const wetStep = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, 5.6), mats.mossStone);
      wetStep.position.set(px + 2.68, rQ.waterY + 0.08, gz);
      wetStep.rotation.y = 0.22;
      wetStep.receiveShadow = true;

      group.add(platform, stoneApron, upperStep, midStep, wetStep);
    }

    // Traditional Newari carved stone Hiti water spouts along the public upper ghat retaining wall
    for (const hz of [46.5, 55.5]) {
      const hQ = queryBagmatiRiver(-10, hz);
      const hx = hQ.closestX - hQ.halfWidth - 6.8;
      const hy = naturalTerrainHeightAt(hx, hz);
      const hitiGroup = new THREE.Group();
      hitiGroup.position.set(hx, hy, hz);
      hitiGroup.rotation.y = 0.22;

      const basin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 2.2), mats.ghatGranite);
      basin.position.y = 0.11;
      basin.receiveShadow = true;
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.55, 2.2), mats.carvedSandstone);
      backWall.position.set(-0.98, 0.78, 0);
      backWall.castShadow = true;
      const makaraSpout = new THREE.Mesh(
        new THREE.BoxGeometry(0.85, 0.22, 0.26),
        mats.polishedBrass,
      );
      makaraSpout.position.set(-0.42, 0.64, 0);
      hitiGroup.add(basin, backWall, makaraSpout);
      group.add(hitiGroup);
    }
  }

  // Courtyard Nala perimeter stone border trim & instanced granite Diyo oil lamp pedestals
  const diyoCoords: Array<[number, number]> = [
    [-13.5, -9.2],
    [-13.5, 9.2],
    [13.8, -10.5],
    [13.8, 10.5],
    [-19.2, 68.5],
    [-18.8, 76.5],
    [44.2, 48.2],
    [46.8, 42.4],
  ];
  const diyoGeo = new THREE.CylinderGeometry(0.16, 0.26, 0.92, 8);
  diyoGeo.translate(0, 0.46, 0);
  const diyoInst = new THREE.InstancedMesh(diyoGeo, mats.carvedSandstone, diyoCoords.length);
  diyoInst.castShadow = true;
  diyoInst.receiveShadow = true;
  diyoCoords.forEach(([dx, dz], idx) => {
    dummy.position.set(dx, groundHeightAt(dx, dz), dz);
    dummy.rotation.set(0, idx * 0.7, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    diyoInst.setMatrixAt(idx, dummy.matrix);
  });
  diyoInst.instanceMatrix.needsUpdate = true;
  diyoInst.computeBoundingSphere();
  group.add(diyoInst);

  // East Bank Pandra Shivalaya retaining terrace wall with mossy lower water band
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.2, 76), mats.ghatGranite);
  eastWall.position.set(52.5, -0.9, 24);
  eastWall.rotation.y = 0.44;
  eastWall.receiveShadow = true;
  eastWall.castShadow = true;

  const eastWetBase = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.85, 76.2), mats.mossStone);
  eastWetBase.position.set(51.8, -2.0, 24);
  eastWetBase.rotation.y = 0.44;
  eastWetBase.receiveShadow = true;
  group.add(eastWall, eastWetBase);

  return { group, paverInst };
}

/**
 * Builds all 4 OSM-verified Bagmati bridges with arched granite decks, parapets, and mossy piers.
 */
function buildVerifiedBridges(mats: PashupatiMaterials): THREE.Group {
  const group = new THREE.Group();

  for (const br of VERIFIED_BRIDGES) {
    const bridgeGroup = new THREE.Group();
    bridgeGroup.name = `Bridge-${br.id}`;
    const segments = Math.max(10, Math.round(br.length / 1.5));
    const segLen = br.length / segments;
    const yaw = -Math.atan2(br.dirZ, br.dirX);
    const deckW = br.halfWidth * 2;

    for (let i = 0; i < segments; i++) {
      const t = (i + 0.5) / segments;
      const px = THREE.MathUtils.lerp(br.ax, br.bx, t);
      const pz = THREE.MathUtils.lerp(br.az, br.bz, t);
      const hit = bridgeDeckHeightAt(px, pz);
      const py = hit ? hit.y : THREE.MathUtils.lerp(br.endYA, br.endYB, t);

      const segMesh = new THREE.Mesh(
        new THREE.BoxGeometry(segLen + 0.14, 0.52, deckW),
        mats.ghatGranite,
      );
      segMesh.position.set(px, py - 0.26, pz);
      segMesh.rotation.y = yaw;
      segMesh.castShadow = true;
      segMesh.receiveShadow = true;
      bridgeGroup.add(segMesh);

      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(segLen + 0.1, 0.78, 0.36),
          mats.ghatGranite,
        );
        rail.position.set(
          px + br.perpX * side * (br.halfWidth - 0.18),
          py + 0.39,
          pz + br.perpZ * side * (br.halfWidth - 0.18),
        );
        rail.rotation.y = yaw;
        rail.castShadow = true;
        bridgeGroup.add(rail);
      }
    }

    // River piers under each bridge + wet mossy water-line collars
    for (const ptT of [0.28, 0.72]) {
      const px = THREE.MathUtils.lerp(br.ax, br.bx, ptT);
      const pz = THREE.MathUtils.lerp(br.az, br.bz, ptT);
      const rQ = queryBagmatiRiver(px, pz);
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.5, 4.4, deckW + 0.3), mats.ghatGranite);
      pier.position.set(px, rQ.waterY + 0.1, pz);
      pier.rotation.y = yaw;
      pier.castShadow = true;
      pier.receiveShadow = true;

      const pierWet = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.9, deckW + 0.45), mats.mossStone);
      pierWet.position.set(px, rQ.waterY - 0.12, pz);
      pierWet.rotation.y = yaw;
      bridgeGroup.add(pier, pierWet);
    }

    group.add(bridgeGroup);
  }

  return group;
}

/**
 * Renders verified OSM steps (`highway=steps`), footways (`footway`/`path`), and outer roads
 * draped directly over the terrain surface.
 */
function buildPathwaysAndSteps(mats: PashupatiMaterials): THREE.Group {
  const group = new THREE.Group();

  const addRibbonPath = (pts: [number, number][], width: number, mat: THREE.Material, yBias: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.8) continue;
      const subs = Math.max(1, Math.min(18, Math.ceil(len / 4.5)));
      for (let s = 0; s < subs; s++) {
        const t0 = s / subs;
        const t1 = (s + 1) / subs;
        const x0 = THREE.MathUtils.lerp(ax, bx, t0);
        const z0 = THREE.MathUtils.lerp(az, bz, t0);
        const x1 = THREE.MathUtils.lerp(ax, bx, t1);
        const z1 = THREE.MathUtils.lerp(az, bz, t1);
        const mx = (x0 + x1) / 2;
        const mz = (z0 + z1) / 2;
        const y0 = groundHeightAt(x0, z0);
        const y1 = groundHeightAt(x1, z1);
        const my = (y0 + y1) / 2 + yBias;
        const segLen = Math.hypot(x1 - x0, z1 - z0);
        const pitch = Math.atan2(y1 - y0, segLen);
        const yaw = -Math.atan2(z1 - z0, x1 - x0);

        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(Math.hypot(segLen, y1 - y0) + 0.3, 0.14, width),
          mat,
        );
        slab.position.set(mx, my, mz);
        slab.rotation.order = 'YXZ';
        slab.rotation.y = yaw;
        slab.rotation.z = pitch;
        slab.receiveShadow = true;
        group.add(slab);
      }
    }
  };

  for (const fw of PASHUPATI_OSM_SRTM.footways) {
    addRibbonPath(fw.pts, 1.7, mats.ghatGranite, 0.015);
  }

  for (const rd of PASHUPATI_OSM_SRTM.roads) {
    const w = rd.hw === 'secondary' ? 5.0 : 3.4;
    addRibbonPath(rd.pts, w, mats.ghatGranite, 0.02);
  }

  for (const st of PASHUPATI_OSM_SRTM.steps) {
    for (let i = 0; i < st.pts.length - 1; i++) {
      const [ax, az] = st.pts[i];
      const [bx, bz] = st.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 1) continue;
      const stepCount = Math.min(48, Math.max(4, Math.round(len / 1.1)));
      const yaw = -Math.atan2(bz - az, bx - ax);
      for (let k = 0; k < stepCount; k++) {
        const t = (k + 0.5) / stepCount;
        const sx = THREE.MathUtils.lerp(ax, bx, t);
        const sz = THREE.MathUtils.lerp(az, bz, t);
        const sy = groundHeightAt(sx, sz);
        const tread = new THREE.Mesh(
          new THREE.BoxGeometry(len / stepCount + 0.25, 0.45, 2.6),
          mats.ghatGranite,
        );
        tread.position.set(sx, sy - 0.12, sz);
        tread.rotation.y = yaw;
        tread.receiveShadow = true;
        tread.castShadow = true;
        group.add(tread);
      }
    }
  }

  return group;
}

/**
 * Places all OSM-verified temples, shrines, Pandra Shivalaya row, Ram Mandir Rekha-Shikharas,
 * Panchadewal 5-domed complex, Sattals, Mukti Mandal, Bhairav Mandir, Vasuki Naga Shrine,
 * and Mrigasthali/Guhyeshwari monuments at their real geographic coordinates & orientations.
 */
function buildSacredStructures(
  mats: PashupatiMaterials,
  initialQuality: GraphicsPresetConfig,
): { group: THREE.Group; applyArchQuality: (q: GraphicsPresetConfig) => void } {
  const group = new THREE.Group();
  const archLods: THREE.LOD[] = [];

  for (const b of PASHUPATI_OSM_SRTM.buildings) {
    if (b.id === '913170315') continue;
    const gy = naturalTerrainHeightAt(b.cx, b.cz);
    const monument = buildHeritageBuilding(b, mats, initialQuality, archLods);
    monument.position.set(b.cx, gy, b.cz);
    monument.rotation.y = -b.rotRad;
    group.add(monument);
  }

  const nodeShrines = PASHUPATI_LANDMARKS.filter((lm) =>
    ['bhuwaneshwari', 'kirateshwar', 'bhasmeshwar-gaurighat'].includes(lm.id),
  );
  for (const lm of nodeShrines) {
    const gy = naturalTerrainHeightAt(lm.localX, lm.localZ);
    const shrine = createNewarSingleTierShrine(
      5.4,
      mats,
      lm.id === 'kirateshwar',
      lm.assetRef,
    );
    shrine.position.set(lm.localX, gy, lm.localZ);
    group.add(shrine);
  }

  // Vasuki Naga Shrine in the northeast inner courtyard behind the Main Pagoda
  const vasukiPos = pagodaLocalToWorld(8.6, 8.8);
  const vasuki = createVasukiNagaShrine(mats);
  vasuki.position.set(vasukiPos.x, COURTYARD_Y, vasukiPos.z);
  vasuki.rotation.y = -(PAGODA_CENTER.rotRad - Math.PI / 2);
  group.add(vasuki);

  // Guhyeshwari Precinct Courtyard Paving, Weathered Brick Perimeter Wall & Western Torana Gateway
  const gCenter = PASHUPATI_LANDMARKS.find((l) => l.id === 'guhyeshwari');
  if (gCenter) {
    const gy = naturalTerrainHeightAt(gCenter.localX, gCenter.localZ);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(45.5, 0.12, 43.5), mats.herringboneBrick);
    slab.position.set(gCenter.localX + 2, gy + 0.04, gCenter.localZ - 0.8);
    slab.receiveShadow = true;
    group.add(slab);

    const wallSpecs: Array<[number, number, number, number]> = [
      [2, -22, 46, 1.0],
      [2, 21, 46, 1.0],
      [25, -0.5, 1.0, 44],
      [-21, -12, 1.0, 20],
      [-21, 11, 1.0, 20],
    ];
    for (const [ox, oz, w, d] of wallSpecs) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 3.0, d), mats.terracottaBrick);
      wall.position.set(gCenter.localX + ox, gy + 1.5, gCenter.localZ + oz);
      wall.castShadow = true;
      wall.receiveShadow = true;
      const wallCap = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.25, 0.22, d + 0.25),
        mats.terracottaTile,
      );
      wallCap.position.set(gCenter.localX + ox, gy + 3.08, gCenter.localZ + oz);
      group.add(wall, wallCap);
    }

    // Ornate carved brick & terracotta gateway lintel spanning the western entrance gap
    const gateHeader = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.72, 4.6), mats.terracottaBrick);
    gateHeader.position.set(gCenter.localX - 21, gy + 3.45, gCenter.localZ - 0.5);
    gateHeader.castShadow = true;
    const gateRoof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 5.2), mats.gildedCopper);
    gateRoof.position.set(gCenter.localX - 21, gy + 3.98, gCenter.localZ - 0.5);
    gateRoof.castShadow = true;
    group.add(gateHeader, gateRoof);
  }

  // Vishwarupa Courtyard Flagstone Pad
  const vCenter = PASHUPATI_LANDMARKS.find((l) => l.id === 'vishwarupa');
  if (vCenter) {
    const vy = naturalTerrainHeightAt(vCenter.localX, vCenter.localZ);
    const vSlab = new THREE.Mesh(new THREE.BoxGeometry(34, 0.12, 34), mats.courtyardStone);
    vSlab.position.set(vCenter.localX, vy + 0.04, vCenter.localZ);
    vSlab.receiveShadow = true;
    group.add(vSlab);
  }

  const applyArchQuality = (q: GraphicsPresetConfig) => {
    const dist = Math.max(95, q.lodMidDist);
    for (const lod of archLods) {
      if (lod.levels.length >= 2) {
        lod.levels[1].distance = dist;
      }
    }
  };

  return { group, applyArchQuality };
}

/**
 * Synthesizes a single multi-branch forked tree trunk BufferGeometry (merged base + 4 angled limbs).
 */
function createMultiBranchTrunkGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  const base = new THREE.CylinderGeometry(0.24, 0.44, 4.1, 7).toNonIndexed();
  base.translate(0, 2.05, 0);
  parts.push(base);

  const limbSpecs: Array<[number, number, number, number]> = [
    [0.55, 0.4, 1.65, 2.5],
    [-0.52, 2.1, 1.48, 2.35],
    [0.48, 3.9, 1.4, 2.2],
    [-0.45, 5.4, 1.25, 2.05],
  ];
  for (const [tilt, yaw, len, startY] of limbSpecs) {
    const limb = new THREE.CylinderGeometry(0.08, 0.17, len, 6).toNonIndexed();
    limb.translate(0, len / 2, 0);
    limb.rotateZ(tilt);
    limb.rotateY(yaw);
    limb.translate(0, startY, 0);
    parts.push(limb);
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

/**
 * Synthesizes a crossed multi-plane botanical leaf-cluster crown (zero low-poly icosahedrons).
 */
function createBotanicalCanopyCardGeometry(radius: number, planePairs = 4): THREE.BufferGeometry {
  const cards: THREE.BufferGeometry[] = [];
  for (let i = 0; i < planePairs; i++) {
    const yaw = (i / planePairs) * Math.PI;
    const tilt = ((i % 2 === 0 ? 1 : -1) * 0.24);
    const p = new THREE.PlaneGeometry(radius * 2, radius * 1.68).toNonIndexed();
    p.rotateX(tilt);
    p.rotateY(yaw);
    cards.push(p);
  }
  const hor = new THREE.PlaneGeometry(radius * 1.9, radius * 1.9).toNonIndexed();
  hor.rotateX(-Math.PI / 2 + 0.14);
  hor.translate(0, radius * 0.22, 0);
  cards.push(hor);

  const merged = mergeGeometries(cards, false);
  cards.forEach((c) => c.dispose());
  merged.computeVertexNormals();
  return merged;
}

/**
 * Synthesizes a 3-blade crossed grass / reed tuft geometry for instanced foliage.
 */
function createCrossedTuftGeometry(width: number, height: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const p = new THREE.PlaneGeometry(width, height).toNonIndexed();
    p.translate(0, height * 0.45, 0);
    p.rotateY((i / 3) * Math.PI);
    parts.push(p);
  }
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  merged.computeVertexNormals();
  return merged;
}

/**
 * Places mature THREE.LOD hero trees, instanced Mirgasthali/Kailash forked-trunk trees with
 * alpha-tested botanical foliage, understory shrubs, grass tufts, riverbank reeds, and mossy boulders.
 */
function buildVegetationAndBoulders(
  mats: PashupatiMaterials,
  initialQuality: GraphicsPresetConfig,
): {
  group: THREE.Group;
  applyVegetationQuality: (q: GraphicsPresetConfig) => void;
} {
  const group = new THREE.Group();
  const ultra = GRAPHICS_PRESET_CONFIGS.ultra;

  // Shared tree geometries
  const trunkGeo = createMultiBranchTrunkGeometry();
  const canopyDetailGeo = createBotanicalCanopyCardGeometry(2.3, 4);
  const canopySimpleGeo = createBotanicalCanopyCardGeometry(2.15, 2);
  const simpleTrunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 4.0, 5);
  simpleTrunkGeo.translate(0, 2.0, 0);

  // 1. Hero Courtyard / Ghat Ridge / Mrigasthali Perimeter THREE.LOD Trees (clear of sightlines)
  const heroCoords: Array<[number, number, number]> = [
    [-34, -22, 1.25],
    [-32, 24, 1.18],
    [35, 32, 1.3],
    [38, -28, 1.22],
    [-36, 98, 1.15],
    [-34, 148, 1.28],
    [66, 62, 1.32],
    [76, -12, 1.25],
    [138, 118, 1.35],
    [168, -68, 1.24],
    [248, -110, 1.3],
  ];
  const heroLods: THREE.LOD[] = [];

  for (let i = 0; i < heroCoords.length; i++) {
    const [hx, hz, hs] = heroCoords[i];
    const gy = naturalTerrainHeightAt(hx, hz);
    const lod = new THREE.LOD();
    lod.position.set(hx, gy - 0.15, hz);
    lod.rotation.y = hashSeed(i * 5 + 3) * Math.PI * 2;
    lod.scale.setScalar(hs);

    const highGrp = new THREE.Group();
    const tHigh = new THREE.Mesh(trunkGeo, mats.treeBark);
    tHigh.castShadow = true;
    tHigh.receiveShadow = true;
    highGrp.add(tHigh);
    const crownOffsets: Array<[number, number, number, number]> = [
      [0, 5.1, 0, 1.1],
      [-1.35, 4.2, 0.85, 0.84],
      [1.28, 4.35, -0.78, 0.86],
      [-0.65, 4.65, -1.1, 0.78],
    ];
    for (const [cx, cy, cz, cs] of crownOffsets) {
      const leaf = new THREE.Mesh(canopyDetailGeo, mats.treeFoliage);
      leaf.position.set(cx, cy, cz);
      leaf.scale.setScalar(cs);
      leaf.castShadow = true;
      leaf.receiveShadow = true;
      highGrp.add(leaf);
    }

    const midGrp = new THREE.Group();
    const tMid = new THREE.Mesh(simpleTrunkGeo, mats.treeBark);
    tMid.castShadow = true;
    const leafMid = new THREE.Mesh(canopyDetailGeo, mats.treeFoliage);
    leafMid.position.set(0, 4.8, 0);
    leafMid.scale.setScalar(1.35);
    midGrp.add(tMid, leafMid);

    const lowMesh = new THREE.Mesh(canopySimpleGeo, mats.treeFoliage);
    lowMesh.position.set(0, 4.6, 0);
    lowMesh.scale.setScalar(1.32);

    lod.addLevel(highGrp, 0);
    lod.addLevel(midGrp, initialQuality.lodDetailDist);
    lod.addLevel(lowMesh, initialQuality.lodMidDist);
    heroLods.push(lod);
    group.add(lod);
  }

  // 2. Instanced Mirgasthali & Kailash Forest (forked trunks + 3 botanical leaf clusters per tree)
  const treeCoords: Array<{ x: number; z: number; scale: number }> = [];
  for (let i = 0; i < 650 && treeCoords.length < ultra.treeCount; i++) {
    const rx =
      PASHUPATI_BOUNDS.minX + 20 + hashSeed(i * 1.7 + 11) * (PASHUPATI_BOUNDS.maxX - PASHUPATI_BOUNDS.minX - 40);
    const rz =
      PASHUPATI_BOUNDS.minZ + 20 + hashSeed(i * 2.3 + 47) * (PASHUPATI_BOUNDS.maxZ - PASHUPATI_BOUNDS.minZ - 40);

    const river = queryBagmatiRiver(rx, rz);
    if (river.dist < river.halfWidth + 5.8) continue;
    if (pointInPolygon(rx, rz, PASHUPATI_OSM_SRTM.polygons.complex)) continue;

    const tooCloseToTemple = PASHUPATI_LANDMARKS.some(
      (lm) => Math.hypot(rx - lm.localX, rz - lm.localZ) < 16.5,
    );
    if (tooCloseToTemple) continue;

    const inMirgasthali = pointInPolygon(rx, rz, PASHUPATI_OSM_SRTM.polygons.mirgasthali);
    const inKailash = pointInPolygon(rx, rz, PASHUPATI_OSM_SRTM.polygons.kailash);
    if (!inMirgasthali && !inKailash && hashSeed(i + 900) > 0.28) continue;

    treeCoords.push({
      x: rx,
      z: rz,
      scale: 0.92 + hashSeed(i + 300) * 0.85,
    });
  }

  const maxTrees = treeCoords.length;
  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.treeBark, maxTrees);
  trunkInst.castShadow = true;
  trunkInst.receiveShadow = true;

  const canopyInst = new THREE.InstancedMesh(canopyDetailGeo, mats.treeFoliage, maxTrees * 3);
  canopyInst.castShadow = true;
  canopyInst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  treeCoords.forEach((tc, idx) => {
    const gy = naturalTerrainHeightAt(tc.x, tc.z);
    dummy.position.set(tc.x, gy - 0.15, tc.z);
    dummy.rotation.set(0, hashSeed(idx * 3) * Math.PI * 2, 0);
    dummy.scale.set(tc.scale, tc.scale, tc.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    const offsets: [number, number, number, number][] = [
      [0, 4.95, 0, 1.05],
      [-1.18, 4.1, 0.72, 0.82],
      [1.12, 4.2, -0.74, 0.84],
    ];
    offsets.forEach(([ox, oy, oz, sc], cIdx) => {
      dummy.position.set(tc.x + ox * tc.scale, gy + oy * tc.scale, tc.z + oz * tc.scale);
      dummy.rotation.set(hashSeed(idx + cIdx) * 0.35, hashSeed(idx * 2 + cIdx) * 3.1, 0);
      dummy.scale.setScalar(tc.scale * sc);
      dummy.updateMatrix();
      const flatIdx = idx * 3 + cIdx;
      canopyInst.setMatrixAt(flatIdx, dummy.matrix);

      const hueShift = (hashSeed(flatIdx + 500) - 0.5) * 0.055;
      const lightShift = (hashSeed(flatIdx + 800) - 0.5) * 0.12;
      tint.setHSL(0.27 + hueShift, 0.34, 0.42 + lightShift);
      canopyInst.setColorAt(flatIdx, tint);
    });
  });

  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  group.add(trunkInst, canopyInst);

  // 3. Understory Shrubs (botanical leaf cards low to ground)
  const shrubGeo = createBotanicalCanopyCardGeometry(0.95, 3);
  const shrubInst = new THREE.InstancedMesh(shrubGeo, mats.treeFoliage, ultra.shrubCount);
  shrubInst.castShadow = true;
  shrubInst.receiveShadow = true;
  let sCount = 0;
  for (let i = 0; i < ultra.shrubCount * 3 && sCount < ultra.shrubCount; i++) {
    const sx = -240 + hashSeed(i * 3.1 + 51) * 520;
    const sz = -220 + hashSeed(i * 2.9 + 73) * 460;
    const river = queryBagmatiRiver(sx, sz);
    if (river.dist < river.halfWidth + 3.2) continue;
    if (pointInPolygon(sx, sz, PASHUPATI_OSM_SRTM.polygons.complex)) continue;
    if (Math.hypot(sx, sz) < 32) continue;
    const sy = naturalTerrainHeightAt(sx, sz);
    dummy.position.set(sx, sy + 0.38, sz);
    dummy.rotation.set(0, hashSeed(i + 400) * Math.PI * 2, 0);
    dummy.scale.setScalar(0.68 + hashSeed(i + 610) * 0.72);
    dummy.updateMatrix();
    shrubInst.setMatrixAt(sCount, dummy.matrix);
    tint.setHSL(0.26 + (hashSeed(i + 71) - 0.5) * 0.06, 0.38, 0.38 + hashSeed(i + 92) * 0.14);
    shrubInst.setColorAt(sCount, tint);
    sCount++;
  }
  shrubInst.instanceMatrix.needsUpdate = true;
  if (shrubInst.instanceColor) shrubInst.instanceColor.needsUpdate = true;
  shrubInst.computeBoundingSphere();
  group.add(shrubInst);

  // 4. Wild Grass Tufts around path borders & hill slopes
  const grassGeo = createCrossedTuftGeometry(0.75, 0.68);
  const grassInst = new THREE.InstancedMesh(grassGeo, mats.grassBlade, ultra.grassCount);
  grassInst.receiveShadow = true;
  let gCount = 0;
  for (let i = 0; i < ultra.grassCount * 3 && gCount < ultra.grassCount; i++) {
    const gx = -180 + hashSeed(i * 4.1 + 19) * 420;
    const gz = -180 + hashSeed(i * 3.7 + 83) * 380;
    const river = queryBagmatiRiver(gx, gz);
    if (river.dist < river.halfWidth + 2.0) continue;
    if (pointInPolygon(gx, gz, PASHUPATI_OSM_SRTM.polygons.complex)) continue;
    if (Math.hypot(gx - 3.5, gz - 0.7) < 28) continue;
    const gy = naturalTerrainHeightAt(gx, gz);
    dummy.position.set(gx, gy - 0.04, gz);
    dummy.rotation.set(0, hashSeed(i + 150) * Math.PI * 2, 0);
    dummy.scale.set(
      0.8 + hashSeed(i + 21) * 0.7,
      0.65 + hashSeed(i + 37) * 0.85,
      0.8 + hashSeed(i + 21) * 0.7,
    );
    dummy.updateMatrix();
    grassInst.setMatrixAt(gCount, dummy.matrix);
    tint.setHSL(0.24 + (hashSeed(i + 30) - 0.5) * 0.07, 0.42, 0.44 + hashSeed(i + 64) * 0.18);
    grassInst.setColorAt(gCount, tint);
    gCount++;
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  grassInst.computeBoundingSphere();
  group.add(grassInst);

  // 5. Tall Riverbank Reeds along wet Bagmati edges (outside paved Aryaghat promenade)
  const reedGeo = createCrossedTuftGeometry(0.9, 1.55);
  const reedInst = new THREE.InstancedMesh(reedGeo, mats.grassBlade, ultra.reedCount);
  const profile = PASHUPATI_OSM_SRTM.riverCenterProfile;
  let rCount = 0;
  for (let i = 0; i < ultra.reedCount; i++) {
    const idx = Math.floor((i / ultra.reedCount) * (profile.length - 1));
    const [rx, rz, hw] = profile[idx];
    if (rx < 60 && rz > 18 && rz < 192) continue;
    const [nx, nz] = profile[Math.min(profile.length - 1, idx + 1)];
    const tx = nx - rx;
    const tz = nz - rz;
    const len = Math.hypot(tx, tz) || 1;
    const side = i % 2 === 0 ? -1 : 1;
    const px = rx + (-tz / len) * side * (hw + 0.65 + hashSeed(i + 13) * 1.5);
    const pz = rz + (tx / len) * side * (hw + 0.65 + hashSeed(i + 13) * 1.5);
    const py = naturalTerrainHeightAt(px, pz);
    dummy.position.set(px, py - 0.06, pz);
    dummy.rotation.set(0, hashSeed(i + 77) * Math.PI * 2, 0);
    dummy.scale.setScalar(0.8 + hashSeed(i + 109) * 0.65);
    dummy.updateMatrix();
    reedInst.setMatrixAt(rCount, dummy.matrix);
    tint.setHSL(0.22 + (hashSeed(i + 9) - 0.5) * 0.04, 0.36, 0.4 + hashSeed(i + 19) * 0.14);
    reedInst.setColorAt(rCount, tint);
    rCount++;
  }
  reedInst.instanceMatrix.needsUpdate = true;
  if (reedInst.instanceColor) reedInst.instanceColor.needsUpdate = true;
  reedInst.computeBoundingSphere();
  group.add(reedInst);

  // 6. Mossy Riverbank Stones & Boulders along the Bagmati curve (clear of bridges & ghats)
  const boulderCount = 120;
  const boulderGeo = new THREE.DodecahedronGeometry(0.68, 1);
  const boulderInst = new THREE.InstancedMesh(boulderGeo, mats.mossStone, boulderCount);
  boulderInst.castShadow = true;
  boulderInst.receiveShadow = true;

  for (let i = 0; i < boulderCount; i++) {
    const idx = Math.floor((i / boulderCount) * (profile.length - 1));
    const [rx, rz, hw] = profile[idx];
    if (rx < 60 && rz > 20 && rz < 190) {
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      boulderInst.setMatrixAt(i, dummy.matrix);
      continue;
    }
    const [nx, nz] = profile[Math.min(profile.length - 1, idx + 1)];
    const tx = nx - rx;
    const tz = nz - rz;
    const len = Math.hypot(tx, tz) || 1;
    const side = i % 2 === 0 ? -1 : 1;
    const bx = rx + (-tz / len) * side * (hw + 1.15 + hashSeed(i + 20) * 1.9);
    const bz = rz + (tx / len) * side * (hw + 1.15 + hashSeed(i + 20) * 1.9);
    const nearBridge = VERIFIED_BRIDGES.some(
      (br) => Math.hypot(bx - (br.ax + br.bx) * 0.5, bz - (br.az + br.bz) * 0.5) < 9,
    );
    if (nearBridge) {
      dummy.scale.set(0, 0, 0);
      dummy.updateMatrix();
      boulderInst.setMatrixAt(i, dummy.matrix);
      continue;
    }

    const by = naturalTerrainHeightAt(bx, bz);
    dummy.position.set(bx, by - 0.18, bz);
    dummy.rotation.set(hashSeed(i) * 3, hashSeed(i + 1) * 3, hashSeed(i + 2) * 3);
    dummy.scale.set(
      0.7 + hashSeed(i + 4) * 1.1,
      0.45 + hashSeed(i + 5) * 0.6,
      0.7 + hashSeed(i + 6) * 1.0,
    );
    dummy.updateMatrix();
    boulderInst.setMatrixAt(i, dummy.matrix);
    const gShade = 0.72 + hashSeed(i + 7) * 0.25;
    tint.setRGB(gShade, gShade * 0.99, gShade * 0.92);
    boulderInst.setColorAt(i, tint);
  }
  boulderInst.instanceMatrix.needsUpdate = true;
  if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
  boulderInst.computeBoundingSphere();
  group.add(boulderInst);

  const applyVegetationQuality = (q: GraphicsPresetConfig) => {
    trunkInst.count = Math.min(maxTrees, q.treeCount);
    canopyInst.count = Math.min(maxTrees, q.treeCount) * 3;
    shrubInst.count = Math.min(sCount, q.shrubCount);
    grassInst.count = Math.min(gCount, q.grassCount);
    reedInst.count = Math.min(rCount, q.reedCount);

    for (const lod of heroLods) {
      if (lod.levels.length >= 3) {
        lod.levels[1].distance = q.lodDetailDist;
        lod.levels[2].distance = q.lodMidDist;
      }
    }
  };

  applyVegetationQuality(initialQuality);

  return { group, applyVegetationQuality };
}

/**
 * Instanced low-profile Kathmandu basin skyline buildings placed strictly outside
 * the 840m Pashupati heritage zone (r = 490..940m) for authentic horizon depth.
 */
function buildDistantValleySkyline(
  mats: PashupatiMaterials,
  initialCount: number,
): { group: THREE.Group; bldgInst: THREE.InstancedMesh } {
  const group = new THREE.Group();
  const maxBuildings = GRAPHICS_PRESET_CONFIGS.ultra.distantBuildingCount;
  const cx = (PASHUPATI_BOUNDS.minX + PASHUPATI_BOUNDS.maxX) / 2;
  const cz = (PASHUPATI_BOUNDS.minZ + PASHUPATI_BOUNDS.maxZ) / 2;

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  boxGeo.translate(0, 0.5, 0);
  const bldgInst = new THREE.InstancedMesh(boxGeo, mats.distantUrban, maxBuildings);
  bldgInst.castShadow = false;
  bldgInst.receiveShadow = false;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();

  for (let i = 0; i < maxBuildings; i++) {
    const angle = hashSeed(i * 3.7 + 14) * Math.PI * 2;
    const rad = 495 + hashSeed(i * 2.1 + 59) * 440;
    const bx = cx + Math.cos(angle) * rad;
    const bz = cz + Math.sin(angle) * rad;

    const distNorm = THREE.MathUtils.clamp((rad - 430) / 750, 0, 1);
    const ridge =
      Math.sin(bx * 0.0055 + 0.6) * Math.cos(bz * 0.0048 - 0.3) * 26 +
      Math.sin((bx + bz) * 0.011) * 9;
    const baseY = Math.pow(distNorm, 1.45) * 48 + ridge * distNorm - 2.0;

    const w = 11 + hashSeed(i + 21) * 18;
    const d = 10 + hashSeed(i + 44) * 16;
    const h = 7 + hashSeed(i + 67) * 16;

    dummy.position.set(bx, baseY, bz);
    dummy.rotation.set(0, hashSeed(i + 91) * Math.PI, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    bldgInst.setMatrixAt(i, dummy.matrix);

    const palettePick = hashSeed(i + 130);
    if (palettePick < 0.35) {
      tint.setHex(0xb8765c); // Aged terracotta Kathmandu brick
    } else if (palettePick < 0.72) {
      tint.setHex(0xcfc4b2); // Warm weathered plaster
    } else {
      tint.setHex(0xa89b8d); // Sandstone / concrete facade
    }
    bldgInst.setColorAt(i, tint);
  }

  bldgInst.count = Math.min(maxBuildings, initialCount);
  bldgInst.instanceMatrix.needsUpdate = true;
  if (bldgInst.instanceColor) bldgInst.instanceColor.needsUpdate = true;
  bldgInst.computeBoundingSphere();
  group.add(bldgInst);

  return { group, bldgInst };
}

/**
 * Assembles the complete geographically grounded Pashupatinath 3D world and exposes
 * dynamic quality preset controls (vegetation density, LOD thresholds, pavers, skyline).
 */
export function buildPashupatiEnvironment(
  mats: PashupatiMaterials,
  initialQuality: GraphicsPresetConfig,
): PashupatiEnvironmentHandle {
  const env = new THREE.Group();
  env.name = 'PashupatiEnvironment';

  env.add(buildTerrainMesh(mats));
  env.add(buildDistantValleyTerrain(mats));
  env.add(buildBagmatiRiver(mats));

  const courtyard = buildCourtyardAndGhats(mats, GRAPHICS_PRESET_CONFIGS.ultra.courtyardPaverCount);
  courtyard.paverInst.count = Math.min(
    courtyard.paverInst.instanceMatrix.count,
    initialQuality.courtyardPaverCount,
  );
  env.add(courtyard.group);

  env.add(buildVerifiedBridges(mats));
  env.add(buildPathwaysAndSteps(mats));
  const sacred = buildSacredStructures(mats, initialQuality);
  env.add(sacred.group);

  const veg = buildVegetationAndBoulders(mats, initialQuality);
  env.add(veg.group);

  const skyline = buildDistantValleySkyline(mats, initialQuality.distantBuildingCount);
  env.add(skyline.group);

  return {
    group: env,
    updateQuality(next: GraphicsPresetConfig) {
      veg.applyVegetationQuality(next);
      sacred.applyArchQuality(next);
      courtyard.paverInst.count = Math.min(
        courtyard.paverInst.instanceMatrix.count,
        next.courtyardPaverCount,
      );
      skyline.bldgInst.count = Math.min(
        skyline.bldgInst.instanceMatrix.count,
        next.distantBuildingCount,
      );
    },
  };
}
