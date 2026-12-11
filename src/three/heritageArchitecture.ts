import * as THREE from 'three';
import type { OsmBuildingFootprint } from '../geo/pashupatiOsmSrtm';
import type { GraphicsPresetConfig } from './graphicsPresets';
import type { PashupatiMaterials } from './materials';
import {
  createCarvedColumn,
  createCarvedTundalStrut,
  createGajurPinnacle,
  createGuardianLion,
  createPagodaRoofGeometry,
  createRoofOrnamentSet,
  createSanjhyaWindow,
  flipGeometryWinding,
} from './pagodaBuilder';

export type HeritageArchitectureClass =
  | 'main-pagoda'
  | 'sattal-hall'
  | 'mukti-mandal'
  | 'bhairav-mandir'
  | 'newar-single-tier'
  | 'pandra-shivalaya'
  | 'ram-mandir-shikhara'
  | 'panchadewal-five-dome'
  | 'panchadewal-wing'
  | 'guhyeshwari-mandapa'
  | 'goraknath-shikhara'
  | 'vishwarupa-quadrangle'
  | 'mrigasthali-shrine'
  | 'votive-shiva-shrine';

const RAM_MANDIR_IDS = new Set([
  '258616171',
  '258616175',
  '258616178',
  '258616183',
  '258616185',
  '258616192',
]);

const PANCHADEWAL_WING_IDS = new Set([
  '913244105',
  '1094633486',
  '1094633487',
  '1094633488',
]);

const VOTIVE_SHRINE_IDS = new Set([
  '1094633491',
  '1094633492',
  '1094633493',
  '1094633496',
  '1368994740',
  '1368994741',
  '913217414',
  '913244106',
  '503537129',
]);

/**
 * Maps every verified OSM building footprint in Pashupatinath to its documented
 * architectural typology rather than cloning a single generic hall.
 */
export function classifyBuildingArchitecture(
  b: Pick<OsmBuildingFootprint, 'id' | 'colour' | 'roofShape'>,
): HeritageArchitectureClass {
  if (b.id === '913170315') return 'main-pagoda';
  if (b.id === '913217412') return 'mukti-mandal';
  if (b.id === '913170316') return 'bhairav-mandir';
  if (b.id === '112664308') return 'guhyeshwari-mandapa';
  if (b.id === '112664329') return 'goraknath-shikhara';
  if (b.id === '112664373') return 'vishwarupa-quadrangle';
  if (b.id === '111956443') return 'mrigasthali-shrine';
  if (b.id === '913244104') return 'panchadewal-five-dome';
  if (PANCHADEWAL_WING_IDS.has(b.id)) return 'panchadewal-wing';
  if (RAM_MANDIR_IDS.has(b.id)) return 'ram-mandir-shikhara';
  if (b.colour === 'brown' || b.id.startsWith('103254835') || b.id.startsWith('103254836')) {
    return 'pandra-shivalaya';
  }
  if (VOTIVE_SHRINE_IDS.has(b.id)) return 'votive-shiva-shrine';
  return 'sattal-hall';
}

function wrapArchitecturalLod(
  highDetail: THREE.Group,
  lowMass: THREE.Group,
  initialQuality: GraphicsPresetConfig,
  lodRegistry: THREE.LOD[],
): THREE.LOD {
  const lod = new THREE.LOD();
  lod.addLevel(highDetail, 0);
  lod.addLevel(lowMass, Math.max(95, initialQuality.lodMidDist));
  lodRegistry.push(lod);
  return lod;
}

/**
 * 1. Traditional Newari Courtyard Sattal (two-story pilgrim hospice / priest quarters):
 * ground-floor carved sal-wood dalan colonnade, herringbone veranda strip, upper brick or plaster
 * facade with Sanjhya windows, and sloped Jhingati terracotta roof with projecting timber eaves.
 */
export function createSattalBuilding(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
): { high: THREE.Group; low: THREE.Group } {
  const high = new THREE.Group();
  const low = new THREE.Group();
  high.userData.assetRef = `osm_building_${b.id}`;
  low.userData.assetRef = `osm_building_${b.id}`;

  const w = b.width;
  const d = b.depth;
  const plinthH = 0.56;
  const totalH = Math.max(5.2, Math.min(8.4, b.heightTag ?? (w > 16 ? 7.2 : 5.8)));
  const groundH = totalH * 0.44;
  const upperH = totalH * 0.4;
  const sharedGeos: THREE.BufferGeometry[] = [];

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.52, 2.2, d + 0.52),
    mats.ghatGranite,
  );
  plinth.position.y = plinthH - 1.1;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const verandaDeck = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.34, 0.08, d + 0.34),
    mats.herringboneBrick,
  );
  verandaDeck.position.y = plinthH + 0.03;
  verandaDeck.receiveShadow = true;

  const upperWallMat = b.colour === 'white' ? mats.whitePlaster : mats.terracottaBrick;

  // Recessed ground core + perimeter open dalan timber columns along wide faces
  const insetCore = Math.min(1.6, d * 0.28);
  const groundCore = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(1.4, w - insetCore), groundH, Math.max(1.4, d - insetCore)),
    mats.terracottaBrick,
  );
  groundCore.position.y = plinthH + groundH / 2;
  groundCore.castShadow = true;
  groundCore.receiveShadow = true;

  // Timber columns framing the dalan veranda
  const bayCountX = Math.max(2, Math.round(w / 3.1));
  for (let i = 0; i <= bayCountX; i++) {
    const cx = -w * 0.44 + (i / bayCountX) * (w * 0.88);
    for (const sz of [-1, 1]) {
      const col = createCarvedColumn(groundH - 0.1, mats, sharedGeos);
      col.scale.set(0.72, 1, 0.72);
      col.position.set(cx, plinthH, sz * (d * 0.45));
      high.add(col);
    }
  }

  // Timber floor beam (dharin) dividing lower dalan & upper story
  const midBelt = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.45, 0.24, d + 0.45),
    mats.darkTimber,
  );
  midBelt.position.y = plinthH + groundH;
  midBelt.castShadow = true;

  const upperStory = new THREE.Mesh(new THREE.BoxGeometry(w, upperH, d), upperWallMat);
  upperStory.position.y = plinthH + groundH + upperH / 2;
  upperStory.castShadow = true;
  upperStory.receiveShadow = true;

  // Sanjhya lattice windows along long faces
  const winCount = Math.max(1, Math.min(5, Math.floor(w / 4.8)));
  for (let i = 0; i < winCount; i++) {
    const wx = winCount === 1 ? 0 : -w * 0.34 + (i / (winCount - 1)) * (w * 0.68);
    for (const sz of [-1, 1]) {
      const win = createSanjhyaWindow(mats);
      win.scale.setScalar(0.56);
      win.position.set(wx, plinthH + groundH + upperH * 0.52, sz * (d / 2 + 0.02));
      win.rotation.y = sz > 0 ? 0 : Math.PI;
      high.add(win);
    }
  }

  // Sloped double-pitched Jhingati terracotta roof with projecting wooden eaves
  const roofBaseY = plinthH + groundH + upperH;
  const roofH = Math.min(2.4, Math.max(1.25, d * 0.24));
  const eavePlate = new THREE.Mesh(
    new THREE.BoxGeometry(w + 1.15, 0.16, d + 1.15),
    mats.darkTimber,
  );
  eavePlate.position.y = roofBaseY + 0.04;
  eavePlate.castShadow = true;

  const roofSlope = new THREE.Mesh(
    new THREE.ConeGeometry(Math.max(w, d) * 0.72, roofH, 4),
    mats.terracottaTile,
  );
  roofSlope.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
  roofSlope.rotation.y = Math.PI / 4;
  roofSlope.position.y = roofBaseY + roofH * 0.5 + 0.08;
  roofSlope.castShadow = true;
  roofSlope.receiveShadow = true;

  const ridgeCap = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(0.8, w - d * 0.65), 0.24, 0.36),
    mats.terracottaTile,
  );
  ridgeCap.position.y = roofBaseY + roofH + 0.08;

  high.add(plinth, verandaDeck, groundCore, midBelt, upperStory, eavePlate, roofSlope, ridgeCap);

  // Low LOD fallback massing
  const lowBody = new THREE.Mesh(
    new THREE.BoxGeometry(w, groundH + upperH, d),
    upperWallMat,
  );
  lowBody.position.y = plinthH + (groundH + upperH) / 2;
  const lowRoof = roofSlope.clone();
  low.add(plinth.clone(), lowBody, lowRoof);

  return { high, low };
}

/**
 * 2. Mukti Mandal (OSM 913217412): open 12-pillar Newar ceremonial courtyard pavilion.
 */
export function createMuktiMandalPavilion(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
): THREE.Group {
  const g = new THREE.Group();
  g.userData.assetRef = `osm_building_${b.id}`;
  const w = b.width;
  const d = b.depth;
  const plinthH = 0.72;
  const sharedGeos: THREE.BufferGeometry[] = [];

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.6, 2.2, d + 0.6),
    mats.ghatGranite,
  );
  plinth.position.y = plinthH - 1.1;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.35, 0.07, d + 0.35),
    mats.herringboneBrick,
  );
  deck.position.y = plinthH + 0.02;
  deck.receiveShadow = true;

  const colH = 3.55;
  const xs = [-w * 0.38, -w * 0.13, w * 0.13, w * 0.38];
  const zs = [-d * 0.38, -d * 0.13, d * 0.13, d * 0.38];
  for (let ix = 0; ix < xs.length; ix++) {
    for (let iz = 0; iz < zs.length; iz++) {
      if ((ix === 1 || ix === 2) && (iz === 1 || iz === 2)) continue;
      const col = createCarvedColumn(colH, mats, sharedGeos);
      col.scale.set(0.84, 1, 0.84);
      col.position.set(xs[ix], plinthH, zs[iz]);
      g.add(col);
    }
  }

  const beamPlate = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.4, 0.28, d + 0.4),
    mats.darkTimber,
  );
  beamPlate.position.y = plinthH + colH + 0.1;
  beamPlate.castShadow = true;

  const halfRoof = Math.max(w, d) * 0.56;
  const roof = new THREE.Mesh(
    createPagodaRoofGeometry(0.45, halfRoof, 2.1, 0.42, 0.22, 6, 8),
    mats.terracottaTile,
  );
  roof.position.y = plinthH + colH + 0.22;
  roof.castShadow = true;
  roof.receiveShadow = true;

  const underside = new THREE.Mesh(
    flipGeometryWinding(createPagodaRoofGeometry(0.42, halfRoof - 0.04, 1.98, 0.44, 0.2, 6, 8)),
    mats.darkTimber,
  );
  underside.position.y = plinthH + colH + 0.14;

  const orn = createRoofOrnamentSet(
    0.45,
    halfRoof,
    2.1,
    0.42,
    0.22,
    mats,
    mats.terracottaTile,
    false,
    5,
  );
  orn.position.y = plinthH + colH + 0.22;

  const gajur = createGajurPinnacle(mats, 0.48);
  gajur.position.y = plinthH + colH + 2.25;

  g.add(plinth, deck, beamPlate, roof, underside, orn, gajur);
  return g;
}

/**
 * 3. Single-tier traditional Newar Temple Shrine (Bhairav Mandir 913170316, Bhuwaneshwari,
 * Kirateshwar, Bhasmeshwar) with terracotta Jhingati or gilded roof and carved doorway.
 */
export function createNewarSingleTierShrine(
  sizeM: number,
  mats: PashupatiMaterials,
  gildedRoof: boolean,
  assetRef: string,
): THREE.Group {
  const g = new THREE.Group();
  g.userData.assetRef = assetRef;
  const scale = sizeM / 6.8;
  const sharedGeos: THREE.BufferGeometry[] = [];

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.0, 6.8), mats.ghatGranite);
  plinth.position.y = -0.4;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const brickDeck = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.1, 6.5), mats.herringboneBrick);
  brickDeck.position.y = 0.62;
  brickDeck.receiveShadow = true;

  const body = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.05, 4.4), mats.terracottaBrick);
  body.position.y = 2.15;
  body.castShadow = true;
  body.receiveShadow = true;

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.75, 2.15, 0.24), mats.carvedWood);
  doorFrame.position.set(0, 1.72, 2.22);
  const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.82, 0.16), mats.agedBronze);
  doorLeaf.position.set(0, 1.56, 2.28);
  const torana = new THREE.Mesh(
    new THREE.CylinderGeometry(0.75, 0.75, 0.14, 14, 1, false, 0, Math.PI),
    mats.gildedCopper,
  );
  torana.rotation.z = Math.PI / 2;
  torana.rotation.y = Math.PI / 2;
  torana.position.set(0, 2.86, 2.28);

  for (const offset of [-1.3, 0, 1.3]) {
    const sF = createCarvedTundalStrut(1.45, mats, sharedGeos);
    sF.position.set(offset, 3.1, 2.72);
    sF.rotation.x = 0.65;
    const sB = createCarvedTundalStrut(1.45, mats, sharedGeos);
    sB.position.set(offset, 3.1, -2.72);
    sB.rotation.y = Math.PI;
    sB.rotation.x = 0.65;
    const sE = createCarvedTundalStrut(1.45, mats, sharedGeos);
    sE.position.set(2.72, 3.1, offset);
    sE.rotation.y = Math.PI / 2;
    sE.rotation.x = 0.65;
    const sW = createCarvedTundalStrut(1.45, mats, sharedGeos);
    sW.position.set(-2.72, 3.1, offset);
    sW.rotation.y = -Math.PI / 2;
    sW.rotation.x = 0.65;
    g.add(sF, sB, sE, sW);
  }

  const roofMat = gildedRoof ? mats.gildedCopper : mats.terracottaTile;
  const roof = new THREE.Mesh(
    createPagodaRoofGeometry(0.42, 4.4, 2.05, 0.42, 0.24, 6, 10),
    roofMat,
  );
  roof.position.y = 3.58;
  roof.castShadow = true;
  roof.receiveShadow = true;

  const underside = new THREE.Mesh(
    flipGeometryWinding(createPagodaRoofGeometry(0.4, 4.37, 1.94, 0.44, 0.22, 6, 10)),
    mats.darkTimber,
  );
  underside.position.y = 3.5;

  const orn = createRoofOrnamentSet(0.42, 4.4, 2.05, 0.42, 0.24, mats, roofMat, gildedRoof, 5);
  orn.position.y = 3.58;

  const gajur = createGajurPinnacle(mats, 0.56);
  gajur.position.y = 5.55;

  g.add(plinth, brickDeck, body, doorFrame, doorLeaf, torana, roof, underside, orn, gajur);
  g.scale.setScalar(scale);
  return g;
}

/**
 * 4. Pandra Shivalaya Eastern Bank Shrine (OSM 1032548353–1032548363):
 * Stepped stone terrace base, white lime-plaster sanctuary with recessed cusped doorway niches,
 * fluted lotus dome, and gilded brass kalash finial.
 */
export function createPandraShivalayaChaitya(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
): { high: THREE.Group; low: THREE.Group } {
  const high = new THREE.Group();
  const low = new THREE.Group();
  high.userData.assetRef = 'shrine_pandra_shivalaya';
  low.userData.assetRef = 'shrine_pandra_shivalaya';

  const w = b.width;
  const d = b.depth;
  const plinthH = 0.62;

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.55, 2.35, d + 0.55),
    mats.ghatGranite,
  );
  plinth.position.y = plinthH - 1.15;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const coping = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.65, 0.14, d + 0.65),
    mats.courtyardStone,
  );
  coping.position.y = plinthH + 0.04;

  const wallH = 2.65;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), mats.whitePlaster);
  body.position.y = plinthH + wallH / 2;
  body.castShadow = true;
  body.receiveShadow = true;

  // Molded cornice & recessed cardinal doorway arch panels
  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.36, 0.24, d + 0.36),
    mats.whitePlaster,
  );
  cornice.position.y = plinthH + wallH;

  const archFaces = [
    { x: 0, z: d / 2 + 0.02, rot: 0 },
    { x: 0, z: -d / 2 - 0.02, rot: Math.PI },
    { x: w / 2 + 0.02, z: 0, rot: Math.PI / 2 },
    { x: -w / 2 - 0.02, z: 0, rot: -Math.PI / 2 },
  ];
  for (const af of archFaces) {
    const recess = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.75, 0.09), mats.sanctumDarkness);
    recess.position.set(af.x, plinthH + 0.96, af.z);
    recess.rotation.y = af.rot;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 1.92, 0.06), mats.carvedSandstone);
    frame.position.set(af.x * 0.99, plinthH + 0.98, af.z * 0.99);
    frame.rotation.y = af.rot;
    high.add(frame, recess);
  }

  const rad = Math.min(w, d) * 0.43;
  const drum = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.84, 0.38, d * 0.84),
    mats.whitePlaster,
  );
  drum.position.y = plinthH + wallH + 0.26;

  // Curved chaitya bell-dome profile
  const domeH = 2.35;
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(rad * 1.06, 0),
    new THREE.Vector2(rad * 0.98, domeH * 0.28),
    new THREE.Vector2(rad * 0.78, domeH * 0.6),
    new THREE.Vector2(rad * 0.44, domeH * 0.86),
    new THREE.Vector2(rad * 0.2, domeH),
  ];
  const dome = new THREE.Mesh(new THREE.LatheGeometry(pts, 14), mats.whitePlaster);
  dome.position.y = plinthH + wallH + 0.42;
  dome.castShadow = true;

  const amalaka = new THREE.Mesh(
    new THREE.CylinderGeometry(rad * 0.26, rad * 0.26, 0.16, 12),
    mats.agedBronze,
  );
  amalaka.position.y = plinthH + wallH + 0.46 + domeH;

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.56, 8), mats.gildedCopper);
  finial.position.y = plinthH + wallH + 0.8 + domeH;

  high.add(plinth, coping, body, cornice, drum, dome, amalaka, finial);

  const lowDome = new THREE.Mesh(new THREE.ConeGeometry(rad * 1.15, domeH, 6), mats.whitePlaster);
  lowDome.position.y = plinthH + wallH + domeH * 0.5;
  low.add(plinth.clone(), body.clone(), lowDome);

  return { high, low };
}

/**
 * 5. Ram Mandir Terrace Curvilinear Rekha-Shikhara Tower (OSM 258616171–258616192):
 * Stepped ratha pilasters, tall parabolic Shikhara tower, corner urushringas,
 * ribbed bhumi-amalaka moldings, large crowing amalaka disc, and gilded kalash.
 */
export function createRamMandirShikhara(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
): { high: THREE.Group; low: THREE.Group } {
  const high = new THREE.Group();
  const low = new THREE.Group();
  high.userData.assetRef = 'shrine_ram_mandir_terrace';
  low.userData.assetRef = 'shrine_ram_mandir_terrace';

  const w = b.width;
  const d = b.depth;
  const plinthH = 0.72;

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.55, 2.4, d + 0.55),
    mats.ghatGranite,
  );
  plinth.position.y = plinthH - 1.15;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const baseH = 3.1;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, baseH, d), mats.whitePlaster);
  body.position.y = plinthH + baseH / 2;
  body.castShadow = true;
  body.receiveShadow = true;

  // Projecting Ratha offsets on cardinal faces
  const ratha = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.52, baseH + 0.05, d + 0.34),
    mats.whitePlaster,
  );
  ratha.position.y = plinthH + baseH / 2;
  const rathaCross = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.34, baseH + 0.05, d * 0.52),
    mats.whitePlaster,
  );
  rathaCross.position.y = plinthH + baseH / 2;

  // Recessed carved portal niche
  const portal = new THREE.Mesh(new THREE.BoxGeometry(1.24, 2.0, 0.24), mats.carvedSandstone);
  portal.position.set(0, plinthH + 1.05, d / 2 + 0.14);
  const doorVoid = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.65, 0.16), mats.sanctumDarkness);
  doorVoid.position.set(0, plinthH + 0.9, d / 2 + 0.22);

  // Curvilinear square Rekha-Shikhara tower (built with 4-sided LatheGeometry rotated 45 deg)
  const shikharaBaseY = plinthH + baseH;
  const towerH = Math.max(4.4, (b.heightTag ?? 8) - baseH);
  const baseRad = Math.min(w, d) * 0.64;
  const towerPts: THREE.Vector2[] = [
    new THREE.Vector2(baseRad, 0),
    new THREE.Vector2(baseRad * 0.92, towerH * 0.25),
    new THREE.Vector2(baseRad * 0.78, towerH * 0.55),
    new THREE.Vector2(baseRad * 0.56, towerH * 0.8),
    new THREE.Vector2(baseRad * 0.34, towerH),
  ];
  const shikharaGeo = new THREE.LatheGeometry(towerPts, 4);
  const shikhara = new THREE.Mesh(shikharaGeo, mats.whitePlaster);
  shikhara.rotation.y = Math.PI / 4;
  shikhara.position.y = shikharaBaseY;
  shikhara.castShadow = true;

  // Horizontal Bhumi-amalaka stepped tier rings + corner miniature Urushringa turrets
  for (const frac of [0.24, 0.5, 0.76]) {
    const s = 1 - frac * 0.55;
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(w * s * 0.94, 0.16, d * s * 0.94),
      mats.carvedSandstone,
    );
    band.position.y = shikharaBaseY + towerH * frac;
    high.add(band);
  }

  for (const [cx, cz] of [
    [-w * 0.38, -d * 0.38],
    [w * 0.38, -d * 0.38],
    [-w * 0.38, d * 0.38],
    [w * 0.38, d * 0.38],
  ]) {
    const turret = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.35, 4), mats.whitePlaster);
    turret.rotation.y = Math.PI / 4;
    turret.position.set(cx, shikharaBaseY + 0.65, cz);
    high.add(turret);
  }

  const amalaka = new THREE.Mesh(
    new THREE.CylinderGeometry(baseRad * 0.36, baseRad * 0.38, 0.34, 16),
    mats.carvedSandstone,
  );
  amalaka.position.y = shikharaBaseY + towerH + 0.16;

  const kalash = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.82, 10), mats.gildedCopper);
  kalash.position.y = shikharaBaseY + towerH + 0.72;

  high.add(plinth, body, ratha, rathaCross, portal, doorVoid, shikhara, amalaka, kalash);

  low.add(plinth.clone(), body.clone(), shikhara.clone(), kalash.clone());
  return { high, low };
}

/**
 * 6. Panchadewal Shah/Rana Five-Domed Quadrangle (OSM 913244104):
 * Whitewashed neoclassical-Newar courtyard block crowned by 5 fluted lotus domes
 * (central large sanctuary dome + 4 corner pavilion domes).
 */
export function createPanchadewalComplex(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
): { high: THREE.Group; low: THREE.Group } {
  const high = new THREE.Group();
  const low = new THREE.Group();
  high.userData.assetRef = `osm_building_${b.id}`;
  low.userData.assetRef = `osm_building_${b.id}`;

  const w = b.width;
  const d = b.depth;
  const plinthH = 0.68;

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.7, 2.4, d + 0.7),
    mats.ghatGranite,
  );
  plinth.position.y = plinthH - 1.15;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const bodyH = 4.2;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, bodyH, d), mats.whitePlaster);
  body.position.y = plinthH + bodyH / 2;
  body.castShadow = true;
  body.receiveShadow = true;

  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.5, 0.3, d + 0.5),
    mats.whitePlaster,
  );
  cornice.position.y = plinthH + bodyH;

  // Arched Rana-era facade colonnade recesses along all 4 sides
  for (let i = -2; i <= 2; i++) {
    const ax = i * (w * 0.17);
    for (const sz of [-1, 1]) {
      const niche = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.35, 0.12), mats.sanctumDarkness);
      niche.position.set(ax, plinthH + 1.35, sz * (d / 2 + 0.01));
      high.add(niche);
    }
  }

  const roofDeckY = plinthH + bodyH + 0.15;
  const addShahDome = (dx: number, dz: number, rad: number, height: number, target: THREE.Group) => {
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(rad * 0.96, rad * 1.05, 0.55, 16),
      mats.whitePlaster,
    );
    drum.position.set(dx, roofDeckY + 0.27, dz);
    const domePts: THREE.Vector2[] = [
      new THREE.Vector2(rad, 0),
      new THREE.Vector2(rad * 0.96, height * 0.35),
      new THREE.Vector2(rad * 0.66, height * 0.75),
      new THREE.Vector2(rad * 0.16, height),
    ];
    const dome = new THREE.Mesh(new THREE.LatheGeometry(domePts, 16), mats.whitePlaster);
    dome.position.set(dx, roofDeckY + 0.52, dz);
    dome.castShadow = true;

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.7, 10), mats.gildedCopper);
    finial.position.set(dx, roofDeckY + 0.55 + height + 0.3, dz);
    target.add(drum, dome, finial);
  };

  // Central monumental dome + 4 corner domes (Panchadewal = Five Shrines)
  addShahDome(0, 0, 2.35, 3.1, high);
  for (const [cx, cz] of [
    [-w * 0.33, -d * 0.33],
    [w * 0.33, -d * 0.33],
    [-w * 0.33, d * 0.33],
    [w * 0.33, d * 0.33],
  ]) {
    addShahDome(cx, cz, 1.28, 1.85, high);
  }

  high.add(plinth, body, cornice);
  low.add(plinth.clone(), body.clone());
  addShahDome(0, 0, 2.35, 3.1, low);

  return { high, low };
}

/**
 * 7. Guhyeshwari Mata Temple (OSM 112664308):
 * Iconic Kathmandu Shakti Peetha with a low stone-brick pedestal and open 4-pillar
 * upturned four-ribbed gilded brass canopy (mandapa) crowned by a kalash, plus guardian lions.
 */
export function createGuhyeshwariMandapa(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
): THREE.Group {
  const g = new THREE.Group();
  g.userData.assetRef = `osm_${b.id}`;
  const w = Math.max(7.8, b.width);
  const d = Math.max(7.2, b.depth);

  // Raised stepped brick & granite courtyard dais
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 1.1, d + 1.0), mats.ghatGranite);
  plinth.position.y = 0.25;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), mats.herringboneBrick);
  deck.position.y = 0.84;
  deck.receiveShadow = true;

  // Low sanctum enclosure balustrade around the sacred Kund shrine
  const balustrade = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.62, 0.65, d * 0.62),
    mats.terracottaBrick,
  );
  balustrade.position.y = 1.22;
  balustrade.castShadow = true;

  const sanctumKund = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.48, 0.42, 16),
    mats.silverPlated,
  );
  sanctumKund.position.y = 1.56;

  // 4 Iconic Brass-Sheathed Pillars supporting the sweeping upturned four-ribbed canopy
  const pH = 4.2;
  const pOffsets: Array<[number, number]> = [
    [-w * 0.34, -d * 0.34],
    [w * 0.34, -d * 0.34],
    [-w * 0.34, d * 0.34],
    [w * 0.34, d * 0.34],
  ];
  for (const [px, pz] of pOffsets) {
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.34, 0.66), mats.ghatGranite);
    pBase.position.set(px, 1.06, pz);
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.28, pH, 12),
      mats.polishedBrass,
    );
    pillar.position.set(px, 1.22 + pH / 2, pz);
    pillar.castShadow = true;
    g.add(pBase, pillar);
  }

  // Sweeping upturned canopy ribs + gilded brass pagoda roof
  const canopyBaseY = 1.22 + pH;
  const canopy = new THREE.Mesh(
    createPagodaRoofGeometry(0.4, Math.max(w, d) * 0.56, 2.55, 0.48, 0.62, 7, 10),
    mats.polishedBrass,
  );
  canopy.position.y = canopyBaseY;
  canopy.castShadow = true;
  canopy.receiveShadow = true;

  const canopyUnder = new THREE.Mesh(
    flipGeometryWinding(
      createPagodaRoofGeometry(0.38, Math.max(w, d) * 0.55, 2.42, 0.5, 0.6, 7, 10),
    ),
    mats.darkTimber,
  );
  canopyUnder.position.y = canopyBaseY - 0.08;

  // Prominent curved brass corner ribs & serpent hood finial
  for (const [sx, sz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, canopyBaseY + 2.65, 0),
      new THREE.Vector3(sx * w * 0.25, canopyBaseY + 1.05, sz * d * 0.25),
      new THREE.Vector3(sx * w * 0.52, canopyBaseY - 0.05, sz * d * 0.52),
      new THREE.Vector3(sx * w * 0.64, canopyBaseY + 0.58, sz * d * 0.64),
    ]);
    const rib = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.11, 8, false), mats.gildedCopper);
    rib.castShadow = true;
    g.add(rib);
  }

  const gajur = createGajurPinnacle(mats, 0.72);
  gajur.position.y = canopyBaseY + 2.45;

  // Twin brass guardian lions flanking the western steps
  for (const lz of [-1.85, 1.85]) {
    const lion = createGuardianLion(mats, mats.polishedBrass);
    lion.position.set(-w * 0.54, 0.05, lz);
    lion.rotation.y = -Math.PI / 2;
    g.add(lion);
  }

  g.add(plinth, deck, balustrade, sanctumKund, canopy, canopyUnder, gajur);
  return g;
}

/**
 * 8. Vishwarupa Temple Quadrangle (OSM 112664373):
 * Monumental white-plaster Shah/Rana walled quadrangle encircling a raised octagonal central dome.
 */
export function createVishwarupaQuadrangle(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
): { high: THREE.Group; low: THREE.Group } {
  const high = new THREE.Group();
  const low = new THREE.Group();
  high.userData.assetRef = `osm_${b.id}`;
  low.userData.assetRef = `osm_${b.id}`;

  const w = b.width;
  const d = b.depth;
  const plinthH = 0.75;

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.8, 2.6, d + 0.8),
    mats.ghatGranite,
  );
  plinth.position.y = plinthH - 1.2;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  // Outer cloister wings around perimeter
  const wingH = 4.1;
  const wingThick = 3.1;
  const nWing = new THREE.Mesh(new THREE.BoxGeometry(w, wingH, wingThick), mats.whitePlaster);
  nWing.position.set(0, plinthH + wingH / 2, -d / 2 + wingThick / 2);
  nWing.castShadow = true;
  nWing.receiveShadow = true;
  const sWing = nWing.clone();
  sWing.position.z = d / 2 - wingThick / 2;
  const eWing = new THREE.Mesh(
    new THREE.BoxGeometry(wingThick, wingH, d - wingThick * 2),
    mats.whitePlaster,
  );
  eWing.position.set(w / 2 - wingThick / 2, plinthH + wingH / 2, 0);
  eWing.castShadow = true;
  const wWing = eWing.clone();
  wWing.position.x = -w / 2 + wingThick / 2;

  const cloisterRoof = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.5, 0.35, d + 0.5),
    mats.terracottaTile,
  );
  cloisterRoof.position.y = plinthH + wingH + 0.15;

  // Central raised octagonal white-plaster pavilion + dome rising above quadrangle
  const sanctumDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 4.45, 5.4, 8),
    mats.whitePlaster,
  );
  sanctumDrum.position.y = plinthH + 2.7;
  sanctumDrum.castShadow = true;

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(3.85, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    mats.whitePlaster,
  );
  dome.position.y = plinthH + 5.25;
  dome.castShadow = true;

  const gajur = createGajurPinnacle(mats, 0.72);
  gajur.position.y = plinthH + 9.05;

  high.add(plinth, nWing, sWing, eWing, wWing, sanctumDrum, dome, gajur);
  low.add(
    plinth.clone(),
    new THREE.Mesh(new THREE.BoxGeometry(w, wingH, d), mats.whitePlaster).translateY(
      plinthH + wingH / 2,
    ),
    dome.clone(),
    cloisterRoof,
  );

  return { high, low };
}

/**
 * 9. Goraknath Nath-Tradition Stone & Brick Shikhara Shrine (OSM 112664329).
 */
export function createGoraknathShikhara(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
): THREE.Group {
  const g = new THREE.Group();
  g.userData.assetRef = `osm_${b.id}`;
  const w = Math.max(4.6, b.width);
  const d = Math.max(4.4, b.depth);
  const plinthH = 0.72;

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 1.0, 2.4, d + 1.0), mats.ghatGranite);
  plinth.position.y = plinthH - 1.15;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const body = new THREE.Mesh(new THREE.BoxGeometry(w, 2.9, d), mats.terracottaBrick);
  body.position.y = plinthH + 1.45;
  body.castShadow = true;
  body.receiveShadow = true;

  const portal = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.9, 0.25), mats.carvedWood);
  portal.position.set(0, plinthH + 1.0, d / 2 + 0.08);
  const doorVoid = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.6, 0.18), mats.sanctumDarkness);
  doorVoid.position.set(0, plinthH + 0.85, d / 2 + 0.14);

  const spire = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.62, 4.3, 4), mats.gildedCopper);
  spire.rotation.y = Math.PI / 4;
  spire.position.y = plinthH + 2.9 + 2.1;
  spire.castShadow = true;

  const gajur = createGajurPinnacle(mats, 0.5);
  gajur.position.y = plinthH + 7.1;

  g.add(plinth, body, portal, doorVoid, spire, gajur);
  return g;
}

/**
 * 10. Mrigasthali Shiva Temple Pavilion (OSM 111956443):
 * Long rectangular hillside sanctuary hall crowned by a central Newar pagoda tier.
 */
export function createMrigasthaliShrine(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
): THREE.Group {
  const g = new THREE.Group();
  g.userData.assetRef = `osm_${b.id}`;
  const { high } = createSattalBuilding(b, mats);
  g.add(high);

  const turret = createNewarSingleTierShrine(4.6, mats, true, `osm_${b.id}_turret`);
  turret.position.y = 4.65;
  g.add(turret);
  return g;
}

/**
 * 11. Small Votive Courtyard Shiva Shrines (OSM 1094633491–496, 1368994740–41, 913217414, 913244106, 503537129).
 */
export function createVotiveShivaShrine(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
): THREE.Group {
  const g = new THREE.Group();
  g.userData.assetRef = `osm_building_${b.id}`;
  const size = Math.max(2.9, Math.min(5.2, Math.max(b.width, b.depth)));
  const plinthH = 0.45;

  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(size + 0.45, 1.8, size + 0.45),
    mats.ghatGranite,
  );
  plinth.position.y = plinthH - 0.88;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(size, size * 0.72, size),
    b.id === '503537129' ? mats.terracottaBrick : mats.carvedSandstone,
  );
  body.position.y = plinthH + size * 0.36;
  body.castShadow = true;
  body.receiveShadow = true;

  const cornice = new THREE.Mesh(
    new THREE.BoxGeometry(size + 0.28, 0.16, size + 0.28),
    mats.ghatGranite,
  );
  cornice.position.y = plinthH + size * 0.74;

  const shikhara = new THREE.Mesh(
    new THREE.ConeGeometry(size * 0.62, size * 0.76, 4),
    mats.carvedSandstone,
  );
  shikhara.rotation.y = Math.PI / 4;
  shikhara.position.y = plinthH + size * 0.78 + size * 0.38;
  shikhara.castShadow = true;

  const finial = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.44, 8), mats.gildedCopper);
  finial.position.y = plinthH + size * 1.56;

  g.add(plinth, body, cornice, shikhara, finial);
  return g;
}

/**
 * 12. Vasuki Naga Shrine (northeast inner courtyard precinct of Pashupatinath):
 * Stepped stone enclosure with carved Naga serpent-hood shrine canopy.
 */
export function createVasukiNagaShrine(mats: PashupatiMaterials): THREE.Group {
  const g = new THREE.Group();
  g.name = 'VasukiNagaShrine';
  g.userData.assetRef = 'shrine_vasuki_naga';

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.68, 4.4), mats.ghatGranite);
  plinth.position.y = 0.34;
  plinth.castShadow = true;
  plinth.receiveShadow = true;

  const brickDeck = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.08, 4.0), mats.herringboneBrick);
  brickDeck.position.y = 0.71;
  brickDeck.receiveShadow = true;

  const sanctum = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.35, 2.6), mats.terracottaBrick);
  sanctum.position.y = 1.9;
  sanctum.castShadow = true;
  sanctum.receiveShadow = true;

  const portal = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.65, 0.2), mats.carvedWood);
  portal.position.set(0, 1.55, 1.32);
  const recess = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.32, 0.14), mats.sanctumDarkness);
  recess.position.set(0, 1.42, 1.38);

  // Sculpted brass/copper Naga multi-hooded umbrella canopy cresting the roof
  const roof = new THREE.Mesh(
    createPagodaRoofGeometry(0.32, 2.75, 1.45, 0.28, 0.18, 5, 8),
    mats.gildedCopper,
  );
  roof.position.y = 3.05;
  roof.castShadow = true;

  const gajur = createGajurPinnacle(mats, 0.42);
  gajur.position.y = 4.4;

  // Flanking carved stone Naga steles
  for (const sx of [-1.25, 1.25]) {
    const nagaStele = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.22, 0.95, 10),
      mats.carvedSandstone,
    );
    nagaStele.position.set(sx, 1.18, 1.45);
    g.add(nagaStele);
  }

  g.add(plinth, brickDeck, sanctum, portal, recess, roof, gajur);
  return g;
}

/**
 * Dispatcher building the appropriate historically authentic 3D monument for any OSM building.
 */
export function buildHeritageBuilding(
  b: OsmBuildingFootprint,
  mats: PashupatiMaterials,
  initialQuality: GraphicsPresetConfig,
  lodRegistry: THREE.LOD[],
): THREE.Object3D {
  const kind = classifyBuildingArchitecture(b);

  switch (kind) {
    case 'mukti-mandal':
      return createMuktiMandalPavilion(b, mats);
    case 'bhairav-mandir':
      return createNewarSingleTierShrine(Math.max(b.width, b.depth), mats, false, `osm_${b.id}`);
    case 'guhyeshwari-mandapa':
      return createGuhyeshwariMandapa(b, mats);
    case 'goraknath-shikhara':
      return createGoraknathShikhara(b, mats);
    case 'mrigasthali-shrine':
      return createMrigasthaliShrine(b, mats);
    case 'pandra-shivalaya': {
      const { high, low } = createPandraShivalayaChaitya(b, mats);
      return wrapArchitecturalLod(high, low, initialQuality, lodRegistry);
    }
    case 'ram-mandir-shikhara': {
      const { high, low } = createRamMandirShikhara(b, mats);
      return wrapArchitecturalLod(high, low, initialQuality, lodRegistry);
    }
    case 'panchadewal-five-dome': {
      const { high, low } = createPanchadewalComplex(b, mats);
      return wrapArchitecturalLod(high, low, initialQuality, lodRegistry);
    }
    case 'vishwarupa-quadrangle': {
      const { high, low } = createVishwarupaQuadrangle(b, mats);
      return wrapArchitecturalLod(high, low, initialQuality, lodRegistry);
    }
    case 'votive-shiva-shrine':
      return createVotiveShivaShrine(b, mats);
    case 'panchadewal-wing': {
      const { high, low } = createSattalBuilding({ ...b, colour: 'white' }, mats);
      return wrapArchitecturalLod(high, low, initialQuality, lodRegistry);
    }
    case 'sattal-hall':
    default: {
      const { high, low } = createSattalBuilding(b, mats);
      return wrapArchitecturalLod(high, low, initialQuality, lodRegistry);
    }
  }
}
