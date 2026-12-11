import * as THREE from 'three';
import { COURTYARD_Y, PAGODA_CENTER, PAGODA_DECK_Y } from '../world/terrainMath';
import type { PashupatiMaterials } from './materials';

/**
 * Documented and reconstructed dimensional benchmarks for the Main Pashupatinath Temple
 * (OSM Way 913170315 footprint + Nepal Tourism Board ~23.6m pinnacle height).
 */
export const MAIN_PAGODA_VERIFIED_METRICS = {
  plinthWidthM: 19.48,
  plinthDepthM: 19.2,
  plinthHeightM: 1.2,
  lowerStoryHeightM: 6.3,
  upperStoryHeightM: 4.65,
  gajurBaseYM: 18.2,
  reconstructedHeightM: 23.53,
  documentedHeightM: 23.6,
} as const;

/**
 * Creates a sloped four-sided Nepalese pagoda roof with concave pitch and flared corner eaves
 * using a custom indexed BufferGeometry with high subdivision for smooth silhouettes and seam UVs.
 */
export function createPagodaRoofGeometry(
  innerHalf: number,
  outerHalf: number,
  height: number,
  eaveDrop: number,
  cornerLift: number,
  rows = 7,
  cols = 12,
): THREE.BufferGeometry {
  const geom = new THREE.BufferGeometry();
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const sides = [
    { nx: 0, nz: 1, tx: 1, tz: 0 },
    { nx: 1, nz: 0, tx: 0, tz: -1 },
    { nx: 0, nz: -1, tx: -1, tz: 0 },
    { nx: -1, nz: 0, tx: 0, tz: 1 },
  ];

  let vertexOffset = 0;

  for (const side of sides) {
    for (let r = 0; r <= rows; r++) {
      const vr = r / rows;
      const curveFactor = Math.pow(vr, 1.38);
      const halfSpan = THREE.MathUtils.lerp(innerHalf, outerHalf, vr);
      const baseY = THREE.MathUtils.lerp(height, -eaveDrop, curveFactor);

      for (let c = 0; c <= cols; c++) {
        const uc = (c / cols) * 2 - 1;
        const cornerFactor = Math.pow(Math.abs(uc), 2.35) * Math.pow(vr, 1.15);
        const y = baseY + cornerFactor * cornerLift;

        const px = side.nx * halfSpan + side.tx * (uc * halfSpan);
        const pz = side.nz * halfSpan + side.tz * (uc * halfSpan);

        positions.push(px, y, pz);
        uvs.push((c / cols) * 3.0, vr * 1.6);
      }
    }

    const stride = cols + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = vertexOffset + r * stride + c;
        const b = vertexOffset + (r + 1) * stride + c;
        const d = vertexOffset + (r + 1) * stride + (c + 1);
        const e = vertexOffset + r * stride + (c + 1);

        indices.push(a, b, e);
        indices.push(b, d, e);
      }
    }

    vertexOffset += (rows + 1) * (cols + 1);
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export function flipGeometryWinding(geom: THREE.BufferGeometry): THREE.BufferGeometry {
  const idx = geom.getIndex();
  if (idx) {
    const arr = idx.array;
    for (let i = 0; i < arr.length; i += 3) {
      const tmp = arr[i + 1];
      arr[i + 1] = arr[i + 2];
      arr[i + 2] = tmp;
    }
    idx.needsUpdate = true;
    geom.computeVertexNormals();
  }
  return geom;
}

/**
 * Adds solid timber/copper fascia trims, standing-seam copper ribs, corner hip crests (kulpu),
 * upturned corner bird/makara finials, and hanging perimeter wind bells around a pagoda roof tier.
 */
export function createRoofOrnamentSet(
  innerHalf: number,
  outerHalf: number,
  height: number,
  eaveDrop: number,
  cornerLift: number,
  mats: PashupatiMaterials,
  roofMat: THREE.Material,
  withHangingBells: boolean,
  ribCountPerSide = 7,
): THREE.Group {
  const orn = new THREE.Group();

  const fasciaSpan = outerHalf * 2 + 0.08;
  const fasciaGeoX = new THREE.BoxGeometry(fasciaSpan, 0.14, 0.14);
  const fasciaGeoZ = new THREE.BoxGeometry(0.14, 0.14, fasciaSpan);
  const fasciaY = -eaveDrop - 0.02;

  for (const s of [-1, 1]) {
    const fZ = new THREE.Mesh(fasciaGeoX, mats.darkTimber);
    fZ.position.set(0, fasciaY, s * outerHalf);
    fZ.castShadow = true;
    const fX = new THREE.Mesh(fasciaGeoZ, mats.darkTimber);
    fX.position.set(s * outerHalf, fasciaY, 0);
    fX.castShadow = true;
    orn.add(fZ, fX);
  }

  const cornerSigns: Array<[number, number]> = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  const finialStemGeo = new THREE.ConeGeometry(0.12, 0.44, 8);
  const finialTipGeo = new THREE.SphereGeometry(0.085, 8, 8);

  for (const [sx, sz] of cornerSigns) {
    const hipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * innerHalf * 0.98, height + 0.05, sz * innerHalf * 0.98),
      new THREE.Vector3(
        sx * THREE.MathUtils.lerp(innerHalf, outerHalf, 0.45),
        THREE.MathUtils.lerp(height, -eaveDrop, Math.pow(0.45, 1.38)) +
          0.45 * cornerLift * 0.42 +
          0.07,
        sz * THREE.MathUtils.lerp(innerHalf, outerHalf, 0.45),
      ),
      new THREE.Vector3(
        sx * (outerHalf + 0.04),
        -eaveDrop + cornerLift + 0.08,
        sz * (outerHalf + 0.04),
      ),
      new THREE.Vector3(
        sx * (outerHalf + 0.22),
        -eaveDrop + cornerLift + 0.26,
        sz * (outerHalf + 0.22),
      ),
    ]);
    const hipGeo = new THREE.TubeGeometry(hipCurve, 12, 0.075, 6, false);
    const hipMesh = new THREE.Mesh(hipGeo, roofMat);
    hipMesh.castShadow = true;
    orn.add(hipMesh);

    const finial = new THREE.Mesh(finialStemGeo, mats.gildedCopper);
    finial.position.set(
      sx * (outerHalf + 0.24),
      -eaveDrop + cornerLift + 0.44,
      sz * (outerHalf + 0.24),
    );
    finial.rotation.z = -sx * 0.24;
    finial.rotation.x = sz * 0.24;
    finial.castShadow = true;

    const orb = new THREE.Mesh(finialTipGeo, mats.gildedCopper);
    orb.position.set(
      sx * (outerHalf + 0.29),
      -eaveDrop + cornerLift + 0.66,
      sz * (outerHalf + 0.29),
    );
    orn.add(finial, orb);
  }

  const ribSides = [
    { nx: 0, nz: 1, tx: 1, tz: 0 },
    { nx: 1, nz: 0, tx: 0, tz: -1 },
    { nx: 0, nz: -1, tx: -1, tz: 0 },
    { nx: -1, nz: 0, tx: 0, tz: 1 },
  ];
  const ribPositions: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  for (const side of ribSides) {
    for (let k = 1; k < ribCountPerSide; k++) {
      const uc = (k / ribCountPerSide) * 2 - 1;
      const cf = Math.pow(Math.abs(uc), 2.35);
      const pTop = new THREE.Vector3(
        side.nx * innerHalf + side.tx * (uc * innerHalf),
        height + 0.04,
        side.nz * innerHalf + side.tz * (uc * innerHalf),
      );
      const pBot = new THREE.Vector3(
        side.nx * outerHalf + side.tx * (uc * outerHalf),
        -eaveDrop + cf * cornerLift + 0.05,
        side.nz * outerHalf + side.tz * (uc * outerHalf),
      );
      const mid = pTop.clone().lerp(pBot, 0.5);
      const len = pTop.distanceTo(pBot);
      dummy.position.copy(mid);
      dummy.lookAt(pBot);
      dummy.scale.set(1, 1, len);
      dummy.updateMatrix();
      ribPositions.push(dummy.matrix.clone());
    }
  }

  if (ribPositions.length > 0) {
    const ribGeo = new THREE.BoxGeometry(0.055, 0.05, 1.0);
    const ribInst = new THREE.InstancedMesh(ribGeo, roofMat, ribPositions.length);
    ribInst.castShadow = true;
    ribPositions.forEach((m, idx) => ribInst.setMatrixAt(idx, m));
    ribInst.instanceMatrix.needsUpdate = true;
    ribInst.computeBoundingSphere();
    orn.add(ribInst);
  }

  if (withHangingBells) {
    const bellGeo = new THREE.CylinderGeometry(0.035, 0.078, 0.16, 8);
    const bellMatrices: THREE.Matrix4[] = [];
    const perSide = Math.max(6, Math.round(outerHalf * 1.4));

    for (const side of ribSides) {
      for (let b = 0; b <= perSide; b++) {
        const uc = (b / perSide) * 2 - 1;
        const cf = Math.pow(Math.abs(uc), 2.35);
        const y = -eaveDrop + cf * cornerLift - 0.16;
        const px = side.nx * (outerHalf - 0.05) + side.tx * (uc * (outerHalf - 0.35));
        const pz = side.nz * (outerHalf - 0.05) + side.tz * (uc * (outerHalf - 0.35));
        dummy.position.set(px, y, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bellMatrices.push(dummy.matrix.clone());
      }
    }

    const bellInst = new THREE.InstancedMesh(bellGeo, mats.agedBronze, bellMatrices.length);
    bellInst.castShadow = false;
    bellMatrices.forEach((m, idx) => bellInst.setMatrixAt(idx, m));
    bellInst.instanceMatrix.needsUpdate = true;
    bellInst.computeBoundingSphere();
    orn.add(bellInst);
  }

  return orn;
}

export function createCarvedColumn(
  height: number,
  mats: PashupatiMaterials,
  sharedGeos: THREE.BufferGeometry[],
): THREE.Group {
  const col = new THREE.Group();

  const baseGeo = new THREE.BoxGeometry(0.52, 0.24, 0.52);
  const plinthChamferGeo = new THREE.CylinderGeometry(0.22, 0.28, 0.14, 8);
  const lotusGeo = new THREE.CylinderGeometry(0.17, 0.23, 0.18, 8);
  const shaftGeo = new THREE.CylinderGeometry(0.148, 0.172, Math.max(0.8, height - 0.94), 8);
  const neckGeo = new THREE.CylinderGeometry(0.195, 0.145, 0.18, 8);
  const collarGeo = new THREE.BoxGeometry(0.4, 0.12, 0.4);
  const capitalGeo = new THREE.BoxGeometry(0.82, 0.22, 0.36);

  sharedGeos.push(baseGeo, plinthChamferGeo, lotusGeo, shaftGeo, neckGeo, collarGeo, capitalGeo);

  const base = new THREE.Mesh(baseGeo, mats.ghatGranite);
  base.position.y = 0.12;
  base.castShadow = true;
  base.receiveShadow = true;

  const chamfer = new THREE.Mesh(plinthChamferGeo, mats.ghatGranite);
  chamfer.position.y = 0.31;
  chamfer.castShadow = true;

  const lotus = new THREE.Mesh(lotusGeo, mats.carvedWood);
  lotus.position.y = 0.47;
  lotus.castShadow = true;

  const shaftH = Math.max(0.8, height - 0.94);
  const shaft = new THREE.Mesh(shaftGeo, mats.carvedWood);
  shaft.position.y = 0.56 + shaftH / 2;
  shaft.castShadow = true;
  shaft.receiveShadow = true;

  const neck = new THREE.Mesh(neckGeo, mats.darkTimber);
  neck.position.y = height - 0.32;

  const collar = new THREE.Mesh(collarGeo, mats.carvedWood);
  collar.position.y = height - 0.19;

  const capital = new THREE.Mesh(capitalGeo, mats.carvedWood);
  capital.position.y = height - 0.08;
  capital.castShadow = true;

  col.add(base, chamfer, lotus, shaft, neck, collar, capital);
  return col;
}

/**
 * Articulated Newari carved Tundal roof strut: molded base corbel, carved deity-relief shaft,
 * shoulder collar, and upper gilded bracket supporting the overhanging rafter beam.
 */
export function createCarvedTundalStrut(
  length: number,
  mats: PashupatiMaterials,
  sharedGeos: THREE.BufferGeometry[],
): THREE.Group {
  const strut = new THREE.Group();

  const footGeo = new THREE.BoxGeometry(0.24, 0.28, 0.24);
  const torsoGeo = new THREE.BoxGeometry(0.21, length * 0.58, 0.25);
  const figureGeo = new THREE.CylinderGeometry(0.095, 0.115, length * 0.42, 8);
  const crownGeo = new THREE.BoxGeometry(0.26, 0.24, 0.3);
  const capGeo = new THREE.BoxGeometry(0.28, 0.22, 0.36);

  sharedGeos.push(footGeo, torsoGeo, figureGeo, crownGeo, capGeo);

  const foot = new THREE.Mesh(footGeo, mats.darkTimber);
  foot.position.y = -length * 0.44;
  foot.castShadow = true;

  const torso = new THREE.Mesh(torsoGeo, mats.carvedWood);
  torso.position.y = -length * 0.02;
  torso.castShadow = true;

  const figure = new THREE.Mesh(figureGeo, mats.carvedWood);
  figure.position.set(0, 0.05, 0.09);
  figure.castShadow = true;

  const crown = new THREE.Mesh(crownGeo, mats.darkTimber);
  crown.position.y = length * 0.34;

  const cap = new THREE.Mesh(capGeo, mats.gildedCopper);
  cap.position.set(0, length * 0.46, 0.03);
  cap.castShadow = true;

  strut.add(foot, torso, figure, crown, cap);
  return strut;
}

/**
 * Embossed Newari silver-and-gilt cardinal doorway with repoussé leaf plates,
 * brass astragal bosses, ring knockers, gilded Torana tympanum arch & stone threshold.
 */
export function createCardinalDoorway(
  mats: PashupatiMaterials,
  scale = 1,
  silverSanctum = true,
): THREE.Group {
  const door = new THREE.Group();
  door.scale.setScalar(scale);

  const leafMat = silverSanctum ? mats.silverPlated : mats.carvedWood;
  const trimMat = silverSanctum ? mats.polishedBrass : mats.gildedCopper;

  const doorLeafL = new THREE.Mesh(new THREE.BoxGeometry(0.94, 2.82, 0.12), leafMat);
  doorLeafL.position.set(-0.49, 1.49, 0.06);
  doorLeafL.castShadow = true;
  doorLeafL.receiveShadow = true;
  const doorLeafR = doorLeafL.clone();
  doorLeafR.position.x = 0.49;

  // Molded vertical astragal meeting stile
  const centerStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.86, 0.18), trimMat);
  centerStrip.position.set(0, 1.49, 0.08);

  // Decorative hammered brass lotus bosses & twin door knockers
  const bossGeo = new THREE.SphereGeometry(0.052, 8, 6);
  for (const bx of [-0.66, -0.32, 0.32, 0.66]) {
    for (const by of [0.78, 1.48, 2.18]) {
      const boss = new THREE.Mesh(bossGeo, trimMat);
      boss.position.set(bx, by, 0.13);
      door.add(boss);
    }
  }

  const ringGeo = new THREE.TorusGeometry(0.085, 0.02, 8, 14);
  for (const kx of [-0.3, 0.3]) {
    const knocker = new THREE.Mesh(ringGeo, trimMat);
    knocker.position.set(kx, 1.32, 0.16);
    door.add(knocker);
  }

  // Carved sal-wood flanking jambs & gilt outer molding
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.36, 3.12, 0.34), mats.carvedWood);
  jambL.position.set(-1.16, 1.56, 0.12);
  jambL.castShadow = true;
  const jambR = jambL.clone();
  jambR.position.x = 1.16;

  const giltTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.13, 3.0, 0.38), mats.gildedCopper);
  giltTrimL.position.set(-0.98, 1.54, 0.14);
  const giltTrimR = giltTrimL.clone();
  giltTrimR.position.x = 0.98;

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.38, 0.44, 0.44), mats.carvedWood);
  lintel.position.set(0, 3.2, 0.14);
  lintel.castShadow = true;

  const upperLintel = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.2, 0.48), mats.gildedCopper);
  upperLintel.position.set(0, 3.44, 0.16);

  // Sculpted Torana arch (repoussé gilt over bronze shadow recess)
  const toranaGeo = new THREE.CylinderGeometry(1.22, 1.22, 0.16, 20, 1, false, 0, Math.PI);
  const torana = new THREE.Mesh(toranaGeo, mats.gildedCopper);
  torana.rotation.z = Math.PI / 2;
  torana.rotation.y = Math.PI / 2;
  torana.position.set(0, 3.48, 0.18);
  torana.castShadow = true;

  const toranaInner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.84, 0.84, 0.2, 16, 1, false, 0, Math.PI),
    mats.agedBronze,
  );
  toranaInner.rotation.z = Math.PI / 2;
  toranaInner.rotation.y = Math.PI / 2;
  toranaInner.position.set(0, 3.48, 0.19);

  // Chepu / Kirtimukha guardian medallion at Torana apex
  const keystone = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), trimMat);
  keystone.scale.set(1.15, 0.9, 0.55);
  keystone.position.set(0, 4.46, 0.24);

  const toranaCrown = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 10), mats.gildedCopper);
  toranaCrown.position.set(0, 4.82, 0.18);

  const step = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.18, 0.74), mats.ghatGranite);
  step.position.set(0, 0.09, 0.3);
  step.receiveShadow = true;

  const sillPad = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.19, 0.42), mats.herringboneBrick);
  sillPad.position.set(0, 0.095, 0.12);

  door.add(
    doorLeafL,
    doorLeafR,
    centerStrip,
    jambL,
    jambR,
    giltTrimL,
    giltTrimR,
    lintel,
    upperLintel,
    torana,
    toranaInner,
    keystone,
    toranaCrown,
    step,
    sillPad,
  );
  return door;
}

/**
 * Traditional Newari triple-bay Sanjhya lattice window with 3D Aankhijhya crossed
 * mullions, projecting carved sill, side pilasters, and sloped gilded copper hood.
 */
export function createSanjhyaWindow(mats: PashupatiMaterials): THREE.Group {
  const win = new THREE.Group();

  const sill = new THREE.Mesh(new THREE.BoxGeometry(2.68, 0.2, 0.48), mats.carvedWood);
  sill.position.set(0, -0.72, 0.16);
  sill.castShadow = true;

  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.42, 1.38, 0.28), mats.carvedWood);
  frame.position.set(0, 0, 0.08);
  frame.castShadow = true;

  const backing = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.0, 0.14), mats.sanctumDarkness);
  backing.position.set(0, 0, 0.14);

  // Primary vertical bay mullions + secondary Aankhijhya latticework bars
  for (const mx of [-0.36, 0.36]) {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.06, 0.26), mats.darkTimber);
    mullion.position.set(mx, 0, 0.17);
    win.add(mullion);
  }

  const barVGeo = new THREE.BoxGeometry(0.038, 0.96, 0.04);
  const barHGeo = new THREE.BoxGeometry(1.98, 0.038, 0.04);
  for (const bx of [-0.82, -0.58, -0.14, 0.14, 0.58, 0.82]) {
    const bv = new THREE.Mesh(barVGeo, mats.carvedWood);
    bv.position.set(bx, 0, 0.23);
    win.add(bv);
  }
  for (const by of [-0.3, 0, 0.3]) {
    const bh = new THREE.Mesh(barHGeo, mats.carvedWood);
    bh.position.set(0, by, 0.23);
    win.add(bh);
  }

  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.14, 0.54), mats.gildedCopper);
  hood.position.set(0, 0.76, 0.2);
  hood.rotation.x = 0.24;
  hood.castShadow = true;

  win.add(sill, frame, backing, hood);
  return win;
}

export function createGajurPinnacle(mats: PashupatiMaterials, scale = 1): THREE.Group {
  const gajur = new THREE.Group();
  gajur.scale.setScalar(scale);

  const harmika = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.5, 1.48), mats.gildedCopper);
  harmika.position.y = 0.25;
  harmika.castShadow = true;
  gajur.add(harmika);

  const harmikaRim = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 1.62), mats.agedBronze);
  harmikaRim.position.y = 0.5;
  gajur.add(harmikaRim);

  const miniConeGeo = new THREE.ConeGeometry(0.1, 0.3, 8);
  for (const [cx, cz] of [
    [-0.66, -0.66],
    [0.66, -0.66],
    [-0.66, 0.66],
    [0.66, 0.66],
  ]) {
    const mc = new THREE.Mesh(miniConeGeo, mats.gildedCopper);
    mc.position.set(cx, 0.67, cz);
    gajur.add(mc);
  }

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.76, 0.0),
    new THREE.Vector2(0.88, 0.24),
    new THREE.Vector2(0.5, 0.48),
    new THREE.Vector2(0.74, 0.82),
    new THREE.Vector2(0.64, 1.18),
    new THREE.Vector2(0.28, 1.44),
    new THREE.Vector2(0.6, 1.62),
    new THREE.Vector2(0.19, 1.82),
    new THREE.Vector2(0.11, 2.55),
    new THREE.Vector2(0.015, 3.32),
  ];
  const spireGeo = new THREE.LatheGeometry(pts, 24);
  const spire = new THREE.Mesh(spireGeo, mats.gildedCopper);
  spire.position.y = 0.54;
  spire.castShadow = true;
  gajur.add(spire);

  return gajur;
}

/**
 * Detailed sculpted Gilded Nandi Bull Monument on a stepped granite & carved brick pedestal.
 */
function createNandiMonument(mats: PashupatiMaterials): THREE.Group {
  const group = new THREE.Group();

  const shadowDisc = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 3.6), mats.contactShadow);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  group.add(shadowDisc);

  const base1 = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.28, 2.55), mats.ghatGranite);
  base1.position.y = 0.14;
  base1.castShadow = true;
  base1.receiveShadow = true;

  const base2 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.36, 2.05), mats.terracottaBrick);
  base2.position.y = 0.46;
  base2.castShadow = true;
  base2.receiveShadow = true;

  const cap = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.16, 2.2), mats.ghatGranite);
  cap.position.y = 0.72;
  cap.castShadow = true;
  cap.receiveShadow = true;

  const bull = new THREE.Group();
  bull.position.y = 0.8;

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.41, 0.78, 8, 14), mats.agedBronze);
  torso.rotation.z = Math.PI / 2;
  torso.scale.set(0.92, 1.0, 0.96);
  torso.position.set(-0.08, 0.44, 0);
  torso.castShadow = true;

  const saddle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.435, 0.445, 0.86, 14, 1, false, -Math.PI * 0.58, Math.PI * 1.16),
    mats.polishedBrass,
  );
  saddle.rotation.z = Math.PI / 2;
  saddle.position.set(-0.14, 0.46, 0);
  saddle.castShadow = true;

  const haunchL = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.16), mats.agedBronze);
  haunchL.position.set(-0.42, 0.16, -0.36);
  const haunchR = haunchL.clone();
  haunchR.position.z = 0.36;

  const forelegL = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.22, 0.15), mats.agedBronze);
  forelegL.position.set(0.36, 0.14, -0.34);
  const forelegR = forelegL.clone();
  forelegR.position.z = 0.34;

  const hump = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), mats.agedBronze);
  hump.scale.set(1.05, 1.25, 0.9);
  hump.position.set(0.28, 0.78, 0);
  hump.castShadow = true;

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.33, 0.56, 12), mats.agedBronze);
  neck.rotation.z = -0.52;
  neck.position.set(0.56, 0.68, 0);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.048, 8, 18), mats.polishedBrass);
  collar.rotation.y = Math.PI / 2;
  collar.rotation.x = 0.45;
  collar.position.set(0.59, 0.66, 0);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), mats.agedBronze);
  cranium.scale.set(1.18, 0.92, 0.88);
  cranium.position.set(0.82, 0.9, 0);
  cranium.castShadow = true;

  const snout = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.2, 6, 10), mats.agedBronze);
  snout.rotation.z = Math.PI / 2 - 0.34;
  snout.position.set(1.04, 0.81, 0);

  const earGeo = new THREE.ConeGeometry(0.06, 0.2, 6);
  const earL = new THREE.Mesh(earGeo, mats.agedBronze);
  earL.position.set(0.75, 0.92, -0.22);
  earL.rotation.x = -1.25;
  const earR = earL.clone();
  earR.position.z = 0.22;
  earR.rotation.x = 1.25;

  const hornGeo = new THREE.ConeGeometry(0.048, 0.38, 10);
  const hornL = new THREE.Mesh(hornGeo, mats.polishedBrass);
  hornL.position.set(0.78, 1.12, -0.14);
  hornL.rotation.set(-0.34, 0, 0.35);
  const hornR = hornL.clone();
  hornR.position.z = 0.14;
  hornR.rotation.x = 0.34;

  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 0.5, 8), mats.agedBronze);
  tail.position.set(-0.82, 0.28, 0);
  tail.rotation.z = 0.35;

  bull.add(
    torso,
    saddle,
    haunchL,
    haunchR,
    forelegL,
    forelegR,
    hump,
    neck,
    collar,
    cranium,
    snout,
    earL,
    earR,
    hornL,
    hornR,
    tail,
  );
  group.add(base1, base2, cap, bull);
  return group;
}

/**
 * Sculpted stone guardian lion (Simha) mounted on plinth stair cheeks.
 */
export function createGuardianLion(
  mats: PashupatiMaterials,
  stoneMat?: THREE.Material,
): THREE.Group {
  const mat = stoneMat ?? mats.carvedSandstone;
  const lion = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.72), mats.ghatGranite);
  base.position.y = 0.09;
  const haunch = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.44, 0.46), mat);
  haunch.position.set(0, 0.38, -0.06);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.56, 8), mat);
  chest.position.set(0, 0.56, 0.12);
  chest.rotation.x = -0.22;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), mat);
  head.position.set(0, 0.86, 0.2);
  lion.add(base, haunch, chest, head);
  return lion;
}

/**
 * Reusable secondary Nepalese pagoda shrine template.
 */
export function createSecondaryPagoda(
  sizeM: number,
  mats: PashupatiMaterials,
  gildedRoof: boolean,
  assetRef: string,
): THREE.Group {
  const g = new THREE.Group();
  g.userData.assetRef = assetRef;
  const scale = sizeM / 7.5;
  const sharedStrutGeos: THREE.BufferGeometry[] = [];

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.7, 2.4, 7.7), mats.ghatGranite);
  plinth.position.y = -0.4;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const coping = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.14, 7.9), mats.herringboneBrick);
  coping.position.y = 0.82;
  coping.receiveShadow = true;

  const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 5.2), mats.terracottaBrick);
  body.position.y = 2.4;
  body.castShadow = true;
  body.receiveShadow = true;

  const bodyPlinthTrim = new THREE.Mesh(new THREE.BoxGeometry(5.42, 0.26, 5.42), mats.ghatGranite);
  bodyPlinthTrim.position.y = 0.94;
  g.add(bodyPlinthTrim);

  const secFaces = [
    { x: 0, z: 2.61, rot: 0 },
    { x: 0, z: -2.61, rot: Math.PI },
    { x: -2.61, z: 0, rot: -Math.PI / 2 },
    { x: 2.61, z: 0, rot: Math.PI / 2 },
  ];
  for (const sf of secFaces) {
    const dw = createCardinalDoorway(mats, 0.7, false);
    dw.position.set(sf.x, 0.85, sf.z);
    dw.rotation.y = sf.rot;
    g.add(dw);
  }

  for (const offset of [-1.6, -0.55, 0.55, 1.6]) {
    const ss = createCarvedTundalStrut(1.5, mats, sharedStrutGeos);
    ss.position.set(offset, 3.28, 3.3);
    ss.rotation.x = 0.64;

    const sn = createCarvedTundalStrut(1.5, mats, sharedStrutGeos);
    sn.position.set(offset, 3.28, -3.3);
    sn.rotation.y = Math.PI;
    sn.rotation.x = 0.64;

    const se = createCarvedTundalStrut(1.5, mats, sharedStrutGeos);
    se.position.set(3.3, 3.28, offset);
    se.rotation.y = Math.PI / 2;
    se.rotation.x = 0.64;

    const sw = createCarvedTundalStrut(1.5, mats, sharedStrutGeos);
    sw.position.set(-3.3, 3.28, offset);
    sw.rotation.y = -Math.PI / 2;
    sw.rotation.x = 0.64;

    g.add(ss, sn, se, sw);
  }

  const roofMat = gildedRoof ? mats.gildedCopper : mats.terracottaTile;
  const lowerRoof = new THREE.Mesh(
    createPagodaRoofGeometry(1.55, 5.1, 1.75, 0.42, 0.22, 5, 8),
    roofMat,
  );
  lowerRoof.position.y = 3.95;
  lowerRoof.castShadow = true;
  lowerRoof.receiveShadow = true;

  const lowerUnderside = new THREE.Mesh(
    flipGeometryWinding(createPagodaRoofGeometry(1.52, 5.07, 1.66, 0.44, 0.21, 5, 8)),
    mats.darkTimber,
  );
  lowerUnderside.position.y = 3.88;

  const lowerOrn = createRoofOrnamentSet(1.55, 5.1, 1.75, 0.42, 0.22, mats, roofMat, gildedRoof, 5);
  lowerOrn.position.y = 3.95;

  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.1, 3.4), mats.terracottaBrick);
  upperBody.position.y = 5.65;
  upperBody.castShadow = true;

  for (const sf of secFaces) {
    const win = createSanjhyaWindow(mats);
    win.scale.setScalar(0.58);
    win.position.set(Math.sign(sf.x) * 1.72, 5.75, Math.sign(sf.z) * 1.72);
    win.rotation.y = sf.rot;
    g.add(win);
  }

  const upperRoof = new THREE.Mesh(
    createPagodaRoofGeometry(0.35, 3.58, 1.65, 0.34, 0.2, 5, 8),
    roofMat,
  );
  upperRoof.position.y = 6.5;
  upperRoof.castShadow = true;

  const upperUnderside = new THREE.Mesh(
    flipGeometryWinding(createPagodaRoofGeometry(0.34, 3.55, 1.56, 0.36, 0.19, 5, 8)),
    mats.darkTimber,
  );
  upperUnderside.position.y = 6.43;

  const upperOrn = createRoofOrnamentSet(0.35, 3.58, 1.65, 0.34, 0.2, mats, roofMat, false, 4);
  upperOrn.position.y = 6.5;

  const gajur = createGajurPinnacle(mats, 0.62);
  gajur.position.y = 8.05;

  g.add(
    plinth,
    coping,
    body,
    lowerRoof,
    lowerUnderside,
    lowerOrn,
    upperBody,
    upperRoof,
    upperUnderside,
    upperOrn,
    gajur,
  );
  g.scale.setScalar(scale);
  return g;
}

/**
 * Reusable courtyard pavilion / brick hall helper (preserved for backwards compatibility).
 */
export function createCourtyardHall(
  widthM: number,
  depthM: number,
  heightM: number,
  mats: PashupatiMaterials,
  whiteWash: boolean,
  pyramidalRoof: boolean,
  assetRef: string,
): THREE.Group {
  const g = new THREE.Group();
  g.userData.assetRef = assetRef;

  const plinthAbove = 0.52;
  const plinthDepth = 2.35;
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(widthM + 0.45, plinthDepth, depthM + 0.45),
    mats.ghatGranite,
  );
  plinth.position.y = plinthAbove - plinthDepth / 2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const plinthCoping = new THREE.Mesh(
    new THREE.BoxGeometry(widthM + 0.58, 0.12, depthM + 0.58),
    mats.courtyardStone,
  );
  plinthCoping.position.y = plinthAbove + 0.03;
  plinthCoping.receiveShadow = true;

  const wallMat = whiteWash ? mats.whitePlaster : mats.terracottaBrick;
  const wallH = Math.max(2.6, heightM - plinthAbove - 1.2);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(widthM, wallH, depthM), wallMat);
  wall.position.y = plinthAbove + wallH / 2;
  wall.castShadow = true;
  wall.receiveShadow = true;

  const eave = new THREE.Mesh(
    new THREE.BoxGeometry(widthM + 0.78, 0.24, depthM + 0.78),
    mats.darkTimber,
  );
  eave.position.y = plinthAbove + wallH;
  eave.castShadow = true;

  const doorW = Math.min(1.3, widthM * 0.34);
  const doorH = Math.min(1.9, wallH * 0.62);
  const frontDoor = new THREE.Mesh(
    new THREE.BoxGeometry(doorW, doorH, 0.14),
    mats.sanctumDarkness,
  );
  frontDoor.position.set(0, plinthAbove + doorH / 2 + 0.08, depthM / 2 + 0.02);

  const doorFrame = new THREE.Mesh(
    new THREE.BoxGeometry(doorW + 0.26, doorH + 0.22, 0.12),
    mats.carvedWood,
  );
  doorFrame.position.set(0, plinthAbove + doorH / 2 + 0.08, depthM / 2 - 0.01);

  g.add(plinth, plinthCoping, wall, eave, doorFrame, frontDoor);

  if (pyramidalRoof) {
    const rad = Math.max(widthM, depthM) * 0.74;
    const roofH = Math.min(3.5, Math.max(1.85, widthM * 0.4));
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(rad, roofH, 4),
      whiteWash ? mats.whitePlaster : mats.terracottaTile,
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = plinthAbove + wallH + roofH * 0.48;
    roof.castShadow = true;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.65, 8), mats.gildedCopper);
    finial.position.y = plinthAbove + wallH + roofH + 0.22;
    g.add(roof, finial);
  } else {
    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(widthM + 0.92, 0.52, depthM + 0.92),
      mats.terracottaTile,
    );
    cap.position.y = plinthAbove + wallH + 0.34;
    cap.castShadow = true;
    const ridge = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.4, widthM - 0.8), 0.26, 0.42),
      mats.terracottaTile,
    );
    ridge.position.y = plinthAbove + wallH + 0.68;
    g.add(cap, ridge);
  }

  return g;
}

/**
 * Builds the Main Two-Tier Pashupatinath Pagoda calibrated to OSM Way 913170315
 * (19.48m x 19.20m footprint at cx=3.48, cz=0.70, ~23.53m pinnacle height matching ~23.6m NTB benchmark).
 */
export function buildPashupatiPagodaComplex(mats: PashupatiMaterials): THREE.Group {
  const root = new THREE.Group();
  root.name = 'PashupatiPagodaComplex';
  root.position.set(PAGODA_CENTER.x, COURTYARD_Y, PAGODA_CENTER.z);
  root.rotation.y = -(PAGODA_CENTER.rotRad - Math.PI / 2);
  root.userData.assetRef = 'pagoda_main_pashupatinath';

  const temple = new THREE.Group();
  const plinthH = PAGODA_DECK_Y - COURTYARD_Y; // 1.2m

  // 1. Three-tier Stepped Stone & Carved Brick Plinth (19.48m x 19.20m footprint)
  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(19.3, 0.4, 19.1), mats.ghatGranite);
  tier1.position.y = 0.2;
  tier1.castShadow = true;
  tier1.receiveShadow = true;

  const coping1 = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.08, 19.25), mats.courtyardStone);
  coping1.position.y = 0.41;

  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(17.3, 0.4, 17.2), mats.terracottaBrick);
  tier2.position.y = 0.6;
  tier2.castShadow = true;
  tier2.receiveShadow = true;

  const tier3 = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.42, 15.2), mats.ghatGranite);
  tier3.position.y = 1.01;
  tier3.castShadow = true;
  tier3.receiveShadow = true;

  // Herringbone Newari Telia brick ambulatory paving inset within granite border apron
  const graniteApron = new THREE.Mesh(new THREE.BoxGeometry(14.9, 0.04, 14.9), mats.ghatGranite);
  graniteApron.position.y = plinthH + 0.01;
  graniteApron.receiveShadow = true;

  const deckSlab = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.055, 14.2), mats.herringboneBrick);
  deckSlab.position.y = plinthH + 0.018;
  deckSlab.receiveShadow = true;

  temple.add(tier1, coping1, tier2, tier3, graniteApron, deckSlab);

  // Cardinal Staircases with stepped balusters & guardian stone lions
  const stairDirs = [
    { x: -1, z: 0, rot: -Math.PI / 2 },
    { x: 1, z: 0, rot: Math.PI / 2 },
    { x: 0, z: 1, rot: 0 },
    { x: 0, z: -1, rot: Math.PI },
  ];
  for (const dir of stairDirs) {
    const stairGroup = new THREE.Group();
    stairGroup.position.set(dir.x * 8.4, 0, dir.z * 8.4);
    stairGroup.rotation.y = dir.rot;

    for (let s = 0; s < 6; s++) {
      const stepH = (plinthH / 6) * (s + 1);
      const step = new THREE.Mesh(new THREE.BoxGeometry(4.05, stepH, 0.42), mats.ghatGranite);
      step.position.set(0, stepH / 2, 1.02 - s * 0.36);
      step.castShadow = true;
      step.receiveShadow = true;
      stairGroup.add(step);
    }

    const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.98, 2.35), mats.ghatGranite);
    cheekL.position.set(-2.24, 0.49, 0.14);
    cheekL.castShadow = true;
    const cheekR = cheekL.clone();
    cheekR.position.x = 2.24;

    const lionL = createGuardianLion(mats);
    lionL.position.set(-2.24, 0.98, 0.85);
    const lionR = createGuardianLion(mats);
    lionR.position.set(2.24, 0.98, 0.85);

    stairGroup.add(cheekL, cheekR, lionL, lionR);
    temple.add(stairGroup);
  }

  // 2. Central Sanctum Masonry Core (Garbhagriha, 9.6m x 9.6m, taller historic proportions)
  const lowerWallH = MAIN_PAGODA_VERIFIED_METRICS.lowerStoryHeightM; // 6.3m
  const sanctumCore = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, lowerWallH, 9.6),
    mats.terracottaBrick,
  );
  sanctumCore.position.y = plinthH + lowerWallH / 2;
  sanctumCore.castShadow = true;
  sanctumCore.receiveShadow = true;
  temple.add(sanctumCore);

  const plinthBand = new THREE.Mesh(new THREE.BoxGeometry(9.92, 0.36, 9.92), mats.ghatGranite);
  plinthBand.position.y = plinthH + 0.18;
  const lowerCornice = new THREE.Mesh(new THREE.BoxGeometry(10.28, 0.46, 10.28), mats.darkTimber);
  lowerCornice.position.y = plinthH + lowerWallH - 0.15;
  temple.add(plinthBand, lowerCornice);

  // Cardinal Repoussé Silver-Plated Doorways + Gilded Toranas on all 4 faces
  const doorFaces = [
    { x: -4.82, z: 0, rot: -Math.PI / 2 },
    { x: 4.82, z: 0, rot: Math.PI / 2 },
    { x: 0, z: 4.82, rot: 0 },
    { x: 0, z: -4.82, rot: Math.PI },
  ];
  for (const face of doorFaces) {
    const doorway = createCardinalDoorway(mats, 1.04, true);
    doorway.position.set(face.x, plinthH, face.z);
    doorway.rotation.y = face.rot;
    temple.add(doorway);
  }

  // 3. Veranda Colonnade (24 Carved Sal-Wood Pillars around perimeter, matching tall lower story)
  const sharedColGeos: THREE.BufferGeometry[] = [];
  const colPositions: [number, number][] = [];
  const colRing = 6.55;
  const spacing = [-6.55, -3.9, -1.3, 1.3, 3.9, 6.55];
  for (const s of spacing) {
    colPositions.push([s, -colRing]);
    colPositions.push([s, colRing]);
  }
  for (const s of [-3.9, -1.3, 1.3, 3.9]) {
    colPositions.push([-colRing, s]);
    colPositions.push([colRing, s]);
  }

  const colHeight = 5.45;
  for (const [cx, cz] of colPositions) {
    const col = createCarvedColumn(colHeight, mats, sharedColGeos);
    col.position.set(cx, plinthH, cz);
    if (Math.abs(cx) === colRing && Math.abs(cz) !== colRing) {
      col.rotation.y = Math.PI / 2;
    }
    temple.add(col);
  }

  const beamThickness = 0.36;
  const beamSpan = colRing * 2 + 0.65;
  const beamY = plinthH + colHeight + 0.14;
  const beamN = new THREE.Mesh(new THREE.BoxGeometry(beamSpan, beamThickness, 0.4), mats.darkTimber);
  beamN.position.set(0, beamY, -colRing);
  const beamS = beamN.clone();
  beamS.position.z = colRing;
  const beamW = new THREE.Mesh(new THREE.BoxGeometry(0.4, beamThickness, beamSpan), mats.darkTimber);
  beamW.position.set(-colRing, beamY, 0);
  const beamE = beamW.clone();
  beamE.position.x = colRing;
  temple.add(beamN, beamS, beamW, beamE);

  // Carved projecting rafter ends (dhalin) along colonnade frieze
  const rafterGeo = new THREE.BoxGeometry(0.14, 0.16, 0.62);
  const rafterPositions: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  for (let i = -12; i <= 12; i++) {
    const t = i * 0.52;
    for (const sz of [-1, 1]) {
      dummy.position.set(t, beamY + 0.25, sz * (colRing + 0.12));
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      rafterPositions.push(dummy.matrix.clone());
    }
    for (const sx of [-1, 1]) {
      dummy.position.set(sx * (colRing + 0.12), beamY + 0.25, t);
      dummy.rotation.set(0, Math.PI / 2, 0);
      dummy.updateMatrix();
      rafterPositions.push(dummy.matrix.clone());
    }
  }
  const rafterInst = new THREE.InstancedMesh(rafterGeo, mats.carvedWood, rafterPositions.length);
  rafterPositions.forEach((m, idx) => rafterInst.setMatrixAt(idx, m));
  rafterInst.instanceMatrix.needsUpdate = true;
  rafterInst.computeBoundingSphere();
  temple.add(rafterInst);

  // 4. Lower Tier Burnished Gilded Pagoda Roof + Standing Seams + Hip Crests + Hanging Brass Bells
  const lowerRoofBaseY = plinthH + lowerWallH - 0.1; // 7.4m
  const lowerRoofGeo = createPagodaRoofGeometry(2.95, 9.85, 3.45, 0.78, 0.38, 8, 12);
  const lowerRoof = new THREE.Mesh(lowerRoofGeo, mats.gildedCopper);
  lowerRoof.position.y = lowerRoofBaseY;
  lowerRoof.castShadow = true;
  lowerRoof.receiveShadow = true;
  temple.add(lowerRoof);

  const lowerUnderside = new THREE.Mesh(
    flipGeometryWinding(createPagodaRoofGeometry(2.92, 9.82, 3.3, 0.81, 0.36, 8, 12)),
    mats.darkTimber,
  );
  lowerUnderside.position.y = lowerRoofBaseY - 0.08;
  temple.add(lowerUnderside);

  const lowerOrn = createRoofOrnamentSet(
    2.95,
    9.85,
    3.45,
    0.78,
    0.38,
    mats,
    mats.gildedCopper,
    true,
    8,
  );
  lowerOrn.position.y = lowerRoofBaseY;
  temple.add(lowerOrn);

  // 28 Articulated Multi-Part Carved Tundal Struts under lower eave
  const sharedStrutGeos: THREE.BufferGeometry[] = [];
  for (const offset of [-4.2, -2.8, -1.4, 0, 1.4, 2.8, 4.2]) {
    const sZ = createCarvedTundalStrut(2.75, mats, sharedStrutGeos);
    sZ.position.set(offset, plinthH + 5.18, 5.95);
    sZ.rotation.x = 0.62;

    const nZ = createCarvedTundalStrut(2.75, mats, sharedStrutGeos);
    nZ.position.set(offset, plinthH + 5.18, -5.95);
    nZ.rotation.y = Math.PI;
    nZ.rotation.x = 0.62;

    const eX = createCarvedTundalStrut(2.75, mats, sharedStrutGeos);
    eX.position.set(5.95, plinthH + 5.18, offset);
    eX.rotation.y = Math.PI / 2;
    eX.rotation.x = 0.62;

    const wX = createCarvedTundalStrut(2.75, mats, sharedStrutGeos);
    wX.position.set(-5.95, plinthH + 5.18, offset);
    wX.rotation.y = -Math.PI / 2;
    wX.rotation.x = 0.62;

    temple.add(sZ, nZ, eX, wX);
  }

  // 5. Upper Story + Triple-Bay Newari Sanjhya Windows with Aankhijhya Lattice
  const upperWallY = lowerRoofBaseY + 2.75; // 10.15m
  const upperWallH = MAIN_PAGODA_VERIFIED_METRICS.upperStoryHeightM; // 4.65m
  const upperCore = new THREE.Mesh(
    new THREE.BoxGeometry(6.35, upperWallH, 6.35),
    mats.terracottaBrick,
  );
  upperCore.position.y = upperWallY + upperWallH / 2;
  upperCore.castShadow = true;
  upperCore.receiveShadow = true;
  temple.add(upperCore);

  const upperCorniceBand = new THREE.Mesh(new THREE.BoxGeometry(6.62, 0.32, 6.62), mats.darkTimber);
  upperCorniceBand.position.y = upperWallY + upperWallH - 0.14;
  temple.add(upperCorniceBand);

  for (const face of doorFaces) {
    const win = createSanjhyaWindow(mats);
    const dist = 3.18;
    win.position.set(Math.sign(face.x) * dist, upperWallY + 2.15, Math.sign(face.z) * dist);
    win.rotation.y = face.rot;
    temple.add(win);
  }

  for (const offset of [-2.1, -0.7, 0.7, 2.1]) {
    const uS = createCarvedTundalStrut(1.98, mats, sharedStrutGeos);
    uS.position.set(offset, upperWallY + 3.62, 3.88);
    uS.rotation.x = 0.64;

    const uN = createCarvedTundalStrut(1.98, mats, sharedStrutGeos);
    uN.position.set(offset, upperWallY + 3.62, -3.88);
    uN.rotation.y = Math.PI;
    uN.rotation.x = 0.64;

    const uE = createCarvedTundalStrut(1.98, mats, sharedStrutGeos);
    uE.position.set(3.88, upperWallY + 3.62, offset);
    uE.rotation.y = Math.PI / 2;
    uE.rotation.x = 0.64;

    const uW = createCarvedTundalStrut(1.98, mats, sharedStrutGeos);
    uW.position.set(-3.88, upperWallY + 3.62, offset);
    uW.rotation.y = -Math.PI / 2;
    uW.rotation.x = 0.64;

    temple.add(uS, uN, uE, uW);
  }

  // 6. Upper Tier Gilded Pagoda Roof + Ornaments + Bells
  const upperRoofBaseY = upperWallY + upperWallH - 0.15; // 14.65m
  const upperRoof = new THREE.Mesh(
    createPagodaRoofGeometry(0.56, 7.05, 3.75, 0.66, 0.34, 8, 12),
    mats.gildedCopper,
  );
  upperRoof.position.y = upperRoofBaseY;
  upperRoof.castShadow = true;
  upperRoof.receiveShadow = true;
  temple.add(upperRoof);

  const upperUnderside = new THREE.Mesh(
    flipGeometryWinding(createPagodaRoofGeometry(0.55, 7.02, 3.62, 0.69, 0.32, 8, 12)),
    mats.darkTimber,
  );
  upperUnderside.position.y = upperRoofBaseY - 0.08;
  temple.add(upperUnderside);

  const upperOrn = createRoofOrnamentSet(
    0.56,
    7.05,
    3.75,
    0.66,
    0.34,
    mats,
    mats.gildedCopper,
    true,
    6,
  );
  upperOrn.position.y = upperRoofBaseY;
  temple.add(upperOrn);

  // 7. Gilded Pinnacle (Gajur) reaching ~23.53m + Iconic Ceremonial Golden Pataka Banner
  const gajur = createGajurPinnacle(mats, 1.38);
  gajur.position.y = MAIN_PAGODA_VERIFIED_METRICS.gajurBaseYM; // 18.2m
  temple.add(gajur);

  const patakaSegments: Array<{ x1: number; y1: number; x2: number; y2: number }> = [
    { x1: -0.78, y1: upperRoofBaseY + 3.85, x2: -7.2, y2: upperRoofBaseY - 0.5 },
    { x1: -7.2, y1: upperRoofBaseY - 0.5, x2: -4.2, y2: lowerRoofBaseY + 2.85 },
    { x1: -4.2, y1: lowerRoofBaseY + 2.85, x2: -9.95, y2: lowerRoofBaseY - 0.6 },
    { x1: -9.95, y1: lowerRoofBaseY - 0.6, x2: -9.95, y2: lowerRoofBaseY - 1.95 },
  ];
  for (const seg of patakaSegments) {
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    const len = Math.hypot(dx, dy);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(len + 0.08, 0.045, 0.64), mats.gildedCopper);
    strip.position.set((seg.x1 + seg.x2) * 0.5, (seg.y1 + seg.y2) * 0.5, 0);
    strip.rotation.z = Math.atan2(dy, dx);
    strip.castShadow = true;
    temple.add(strip);
  }
  const patakaTrim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.74), mats.agedBronze);
  patakaTrim.position.set(-9.95, lowerRoofBaseY - 2.0, 0);
  temple.add(patakaTrim);

  root.add(temple);

  // 8. Nandi Bull Monument directly west of Main Entrance along rotated approach axis
  const nandi = createNandiMonument(mats);
  nandi.position.set(-14.5, 0, 0);
  root.add(nandi);

  // 9. Twin Dipastambha Oil Pillars + Courtyard Bronze Temple Bell Frames
  for (const zPos of [-4.4, 4.4]) {
    const pillar = new THREE.Group();
    pillar.position.set(-11.8, 0, zPos);

    const pBase = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.58, 1.02), mats.ghatGranite);
    pBase.position.y = 0.29;
    pBase.castShadow = true;
    pBase.receiveShadow = true;

    const pPedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.42, 0.34, 8),
      mats.ghatGranite,
    );
    pPedestal.position.y = 0.74;

    const pShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.27, 2.45, 12),
      mats.ghatGranite,
    );
    pShaft.position.y = 2.05;
    pShaft.castShadow = true;

    const pBowlLower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.18, 0.24, 16),
      mats.agedBronze,
    );
    pBowlLower.position.y = 3.12;

    const pBowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.54, 0.22, 0.32, 16),
      mats.polishedBrass,
    );
    pBowl.position.y = 3.42;

    const pFinial = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.48, 12), mats.gildedCopper);
    pFinial.position.y = 3.82;

    pillar.add(pBase, pPedestal, pShaft, pBowlLower, pBowl, pFinial);
    root.add(pillar);
  }

  const courtyardBellPivots: Record<'north' | 'south', THREE.Group> = {
    north: new THREE.Group(),
    south: new THREE.Group(),
  };

  for (const zBell of [-6.9, 6.9]) {
    const isNorth = zBell > 0;
    const bellFrame = new THREE.Group();
    bellFrame.position.set(-10.4, 0, zBell);

    const fBase = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.24, 1.75), mats.ghatGranite);
    fBase.position.y = 0.12;
    const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.35, 8), mats.ghatGranite);
    postL.position.set(0, 1.32, -0.68);
    postL.castShadow = true;
    const postR = postL.clone();
    postR.position.z = 0.68;
    const lintelBeam = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 1.8), mats.carvedWood);
    lintelBeam.position.set(0, 2.52, 0);

    const bellPivot = isNorth ? courtyardBellPivots.north : courtyardBellPivots.south;
    bellPivot.name = isNorth ? 'courtyard-bell-north-pivot' : 'courtyard-bell-south-pivot';
    bellPivot.position.set(0, 2.42, 0);

    const bellScale = isNorth ? 0.96 : 1.12;
    const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.025, 8, 16), mats.agedBronze);
    yoke.position.y = -0.06;
    const bellBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13 * bellScale, 0.35 * bellScale, 0.64 * bellScale, 16),
      mats.agedBronze,
    );
    bellBody.position.set(0, -0.44 * bellScale, 0);
    bellBody.castShadow = true;
    const bellLip = new THREE.Mesh(
      new THREE.TorusGeometry(0.34 * bellScale, 0.032, 8, 18),
      mats.polishedBrass,
    );
    bellLip.rotation.x = Math.PI / 2;
    bellLip.position.set(0, -0.74 * bellScale, 0);
    const clapper = new THREE.Mesh(
      new THREE.SphereGeometry(0.065 * bellScale, 8, 8),
      mats.darkMetal,
    );
    clapper.position.set(0, -0.78 * bellScale, 0);

    bellPivot.add(yoke, bellBody, bellLip, clapper);
    bellFrame.add(fBase, postL, postR, lintelBeam, bellPivot);
    root.add(bellFrame);
  }

  root.userData.courtyardBellPivots = courtyardBellPivots;
  return root;
}
