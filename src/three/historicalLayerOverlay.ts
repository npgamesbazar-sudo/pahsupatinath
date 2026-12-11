import * as THREE from 'three';
import { PASHUPATI_OSM_SRTM } from '../geo/pashupatiOsmSrtm';
import type { HistoricalLayerMode } from '../types/explorer';
import { groundHeightAt, pagodaLocalToWorld, PAGODA_CENTER } from '../world/terrainMath';

export interface HistoricalZoneCallout {
  id: string;
  eraLabel: string;
  title: string;
  summary: string;
  colorHex: string;
  centerX: number;
  centerZ: number;
  radiusM: number;
}

export interface ConservationCallout {
  id: string;
  techniqueLabel: string;
  title: string;
  summary: string;
  colorHex: string;
  centerX: number;
  centerZ: number;
  radiusM: number;
}

const VASUKI_WORLD = pagodaLocalToWorld(8.6, 8.8);

export const HISTORICAL_ERA_ZONES: HistoricalZoneCallout[] = [
  {
    id: 'era-licchavi-nucleus',
    eraLabel: 'Licchavi Epigraphy (c. 5th–8th c. CE)',
    title: 'Early Courtyard & Inscribed Steles',
    summary:
      'Sanskrit stone inscriptions across the inner courtyard record early Licchavi endowments and royal patronage.',
    colorHex: '#4f9fd6',
    centerX: -9.5,
    centerZ: -17.2,
    radiusM: 6.2,
  },
  {
    id: 'era-malla-pagoda',
    eraLabel: 'Malla Period Reconstruction (1697 CE)',
    title: 'Main Two-Tier Pagoda Sanctum',
    summary:
      'Current two-tier gilded copper pagoda rebuilt in 1697 CE under King Bhupatindra Malla after earlier timber decay.',
    colorHex: '#e3a63b',
    centerX: PAGODA_CENTER.x,
    centerZ: PAGODA_CENTER.z,
    radiusM: 12.8,
  },
  {
    id: 'era-newar-sattal',
    eraLabel: 'Newar Courtyard Cloisters & Vasuki',
    title: 'Sattals, Mukti Mandal & Vasuki Mandir',
    summary:
      'Dharamshala pilgrim quarters, open-columned Mukti Mandal, and northeastern Vasuki Naga courtyard precinct.',
    colorHex: '#d87a4a',
    centerX: VASUKI_WORLD.x,
    centerZ: VASUKI_WORLD.z,
    radiusM: 5.5,
  },
  {
    id: 'era-shah-rana-shrines',
    eraLabel: '19th-Century Shah & Rana Monuments',
    title: 'Pandra Shivalaya, Ram Mandir & Panchadewal',
    summary:
      'Uniform domed Shivalaya embankments, whitewashed Ram Mandir, and five-domed Panchadewal quadrangle.',
    colorHex: '#84c98e',
    centerX: 60.2,
    centerZ: 27.1,
    radiusM: 18.0,
  },
  {
    id: 'era-panchadewal-south',
    eraLabel: '19th-Century South Precinct',
    title: 'Panchadewal Five-Dome Complex',
    summary:
      'Quincunx shrine ensemble and brick Sattal perimeter overlooking the Rajarajeshwari riverbank.',
    colorHex: '#84c98e',
    centerX: -78.94,
    centerZ: 232.67,
    radiusM: 12.5,
  },
];

export const CONSERVATION_CALLOUTS: ConservationCallout[] = [
  {
    id: 'cons-seismic-timber',
    techniqueLabel: 'Seismic Timber & Mud-Brick Frame',
    title: 'Interlocking Sal-Wood Tundal & Rings',
    summary:
      'Pegged sal-timber wall plates and 45° Tundal roof struts flex safely under Himalayan seismic ground motion.',
    colorHex: '#e8b349',
    centerX: PAGODA_CENTER.x,
    centerZ: PAGODA_CENTER.z,
    radiusM: 11.4,
  },
  {
    id: 'cons-gilded-copper',
    techniqueLabel: 'Gilded Copper & Brass Weathering',
    title: 'Standing-Seam Metal Roof Envelope',
    summary:
      'Hammered gilded copper roof plates protect mud-mortared brick masonry from heavy monsoon rainfall.',
    colorHex: '#d97a3a',
    centerX: 460.14,
    centerZ: -82.23,
    radiusM: 10.5,
  },
  {
    id: 'cons-lime-plaster',
    techniqueLabel: 'Traditional Bajra Lime Plaster',
    title: 'Breathable Brick-Dust & Lime Coat',
    summary:
      'Vapor-permeable surkhi/bajra lime plaster allows thick brick Shivalaya walls to breathe without trapping damp.',
    colorHex: '#7ac4d4',
    centerX: 56.73,
    centerZ: 34.34,
    radiusM: 15.5,
  },
  {
    id: 'cons-stone-ghats',
    techniqueLabel: 'Riverbank Ashlar Masonry',
    title: 'Stepped Granite Ghats & Hiti Drainage',
    summary:
      'Heavy interlocked stone terraces and sunken Hiti conduits resist annual Bagmati flood scour along Aryaghat.',
    colorHex: '#7ed19a',
    centerX: -14.2,
    centerZ: 92.0,
    radiusM: 14.5,
  },
];

interface PulseRing {
  mesh: THREE.Mesh;
  baseRadius: number;
  phase: number;
}

/**
 * Non-destructive 3D Historical & Conservation architectural overlay layer.
 * Uses pure translucent non-CSM shells & ground perimeter rings so existing
 * compiled CSM PBR materials remain completely untouched across mode switches.
 */
export class HistoricalLayerOverlay {
  public readonly group = new THREE.Group();
  private readonly historicalGroup = new THREE.Group();
  private readonly conservationGroup = new THREE.Group();
  private readonly pulseRings: PulseRing[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];
  private readonly materials: THREE.Material[] = [];
  private mode: HistoricalLayerMode = 'present';
  private elapsed = 0;

  constructor() {
    this.group.name = 'PashupatiHistoricalLayerOverlay';
    this.historicalGroup.name = 'HistoricalEraOverlays';
    this.conservationGroup.name = 'ConservationOverlays';
    this.group.add(this.historicalGroup, this.conservationGroup);

    this.buildHistoricalMeshes();
    this.buildConservationMeshes();
    this.setMode('present');
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  private addZoneBeacon(
    parent: THREE.Group,
    cx: number,
    cz: number,
    radius: number,
    colorHex: string,
    beaconHeight: number,
    phase: number,
  ): void {
    const gy = groundHeightAt(cx, cz);

    const ringGeo = this.trackGeo(new THREE.RingGeometry(Math.max(0.6, radius - 0.38), radius, 44));
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(cx, gy + 0.14, cz);
    parent.add(ring);
    this.pulseRings.push({ mesh: ring, baseRadius: 1, phase });

    const discGeo = this.trackGeo(new THREE.CircleGeometry(radius * 0.94, 40));
    discGeo.rotateX(-Math.PI / 2);
    const discMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.set(cx, gy + 0.1, cz);
    parent.add(disc);

    // Subtle vertical halo spire at outer rim for far readability across courtyard
    const spireGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.24, beaconHeight, 10, 1, true));
    const spireMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const spire = new THREE.Mesh(spireGeo, spireMat);
    spire.position.set(cx, gy + beaconHeight * 0.5, cz);
    parent.add(spire);
  }

  private buildHistoricalMeshes(): void {
    HISTORICAL_ERA_ZONES.forEach((zone, idx) => {
      this.addZoneBeacon(
        this.historicalGroup,
        zone.centerX,
        zone.centerZ,
        zone.radiusM,
        zone.colorHex,
        idx === 1 ? 26.0 : 12.5,
        idx * 1.15,
      );
    });

    // Footprint contour rings around OSM Shivalaya & Sattal buildings colored by era
    const sattalRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#d87a4a',
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const shivalayaRingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#84c98e',
        transparent: true,
        opacity: 0.58,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );

    for (const b of PASHUPATI_OSM_SRTM.buildings) {
      if (b.id === '913170315') continue;
      const isEastTerrace =
        b.id.startsWith('103254835') || b.id.startsWith('103254836') || b.id.startsWith('2586161');
      const isCourtyardSattal =
        Math.hypot(b.cx - PAGODA_CENTER.x, b.cz - PAGODA_CENTER.z) < 48 && b.width > 7;
      if (!isEastTerrace && !isCourtyardSattal) continue;

      const r = Math.max(b.width, b.depth) * 0.55;
      const geo = this.trackGeo(new THREE.RingGeometry(Math.max(0.5, r - 0.22), r, 24));
      geo.rotateX(-Math.PI / 2);
      const mesh = new THREE.Mesh(geo, isEastTerrace ? shivalayaRingMat : sattalRingMat);
      mesh.position.set(b.cx, groundHeightAt(b.cx, b.cz) + 0.16, b.cz);
      this.historicalGroup.add(mesh);
    }
  }

  private buildConservationMeshes(): void {
    CONSERVATION_CALLOUTS.forEach((item, idx) => {
      this.addZoneBeacon(
        this.conservationGroup,
        item.centerX,
        item.centerZ,
        item.radiusM,
        item.colorHex,
        idx === 0 ? 25.0 : 11.5,
        idx * 1.4,
      );
    });

    // Wireframe seismic structural cage around Main Pagoda core (non-destructive)
    const gy = groundHeightAt(PAGODA_CENTER.x, PAGODA_CENTER.z);
    const cageGeo = this.trackGeo(new THREE.BoxGeometry(15.2, 16.5, 15.2));
    const cageEdges = this.trackGeo(new THREE.EdgesGeometry(cageGeo));
    const cageMat = this.trackMat(
      new THREE.LineBasicMaterial({
        color: '#f2c15a',
        transparent: true,
        opacity: 0.65,
      }),
    );
    const cage = new THREE.LineSegments(cageEdges, cageMat);
    cage.position.set(PAGODA_CENTER.x, gy + 9.2, PAGODA_CENTER.z);
    cage.rotation.y = -(PAGODA_CENTER.rotRad - Math.PI / 2);
    this.conservationGroup.add(cage);
  }

  public setMode(mode: HistoricalLayerMode): void {
    this.mode = mode;
    this.historicalGroup.visible = mode === 'historical';
    this.conservationGroup.visible = mode === 'conservation';
    this.group.visible = mode !== 'present';
  }

  public getMode(): HistoricalLayerMode {
    return this.mode;
  }

  public update(dt: number): void {
    if (!this.group.visible) return;
    this.elapsed += dt;
    for (const ring of this.pulseRings) {
      const s = ring.baseRadius + Math.sin(this.elapsed * 2.1 + ring.phase) * 0.028;
      ring.mesh.scale.set(s, 1, s);
    }
  }

  public dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
  }
}
