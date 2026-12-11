import * as THREE from 'three';
import type { NavigationState } from '../types/explorer';
import { groundHeightAt } from '../world/terrainMath';

const MAX_BREADCRUMBS = 10;

/**
 * Dignified 3D world-space navigation waypoint & path breadcrumb renderer.
 * Displays a golden lotus ground halo, soft translucent skyward spire, floating diamond marker,
 * and subtle stepping-stone guidance points along the active route.
 */
export class WorldNavigationMarker {
  public readonly group = new THREE.Group();

  private readonly targetGroup = new THREE.Group();
  private readonly outerRing: THREE.Mesh;
  private readonly innerHalo: THREE.Mesh;
  private readonly beamShaft: THREE.Mesh;
  private readonly diamondSpire: THREE.Mesh;
  private readonly breadcrumbs: THREE.Mesh[] = [];

  private readonly ringMat: THREE.MeshBasicMaterial;
  private readonly haloMat: THREE.MeshBasicMaterial;
  private readonly beamMat: THREE.MeshBasicMaterial;
  private readonly diamondMat: THREE.MeshStandardMaterial;
  private readonly crumbMat: THREE.MeshBasicMaterial;

  private readonly geometries: THREE.BufferGeometry[] = [];
  private activeNav: NavigationState | null = null;
  private elapsed = 0;

  constructor() {
    this.group.name = 'WorldNavigationMarker';
    this.group.visible = false;

    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xf3d58b,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.haloMat = new THREE.MeshBasicMaterial({
      color: 0xd4a23a,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.beamMat = new THREE.MeshBasicMaterial({
      color: 0xf3d58b,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.diamondMat = new THREE.MeshStandardMaterial({
      color: 0xf3d58b,
      emissive: 0xd4a23a,
      emissiveIntensity: 0.55,
      metalness: 0.85,
      roughness: 0.24,
    });
    this.crumbMat = new THREE.MeshBasicMaterial({
      color: 0xf3d58b,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });

    const ringGeo = this.trackGeo(new THREE.RingGeometry(0.62, 0.84, 32));
    ringGeo.rotateX(-Math.PI / 2);
    this.outerRing = new THREE.Mesh(ringGeo, this.ringMat);
    this.outerRing.position.y = 0.08;

    const haloGeo = this.trackGeo(new THREE.CircleGeometry(0.58, 28));
    haloGeo.rotateX(-Math.PI / 2);
    this.innerHalo = new THREE.Mesh(haloGeo, this.haloMat);
    this.innerHalo.position.y = 0.06;

    const beamGeo = this.trackGeo(new THREE.CylinderGeometry(0.12, 0.36, 7.8, 16, 1, true));
    this.beamShaft = new THREE.Mesh(beamGeo, this.beamMat);
    this.beamShaft.position.y = 3.95;

    const diamondGeo = this.trackGeo(new THREE.OctahedronGeometry(0.28, 0));
    this.diamondSpire = new THREE.Mesh(diamondGeo, this.diamondMat);
    this.diamondSpire.position.y = 2.65;

    this.targetGroup.add(this.innerHalo, this.outerRing, this.beamShaft, this.diamondSpire);
    this.group.add(this.targetGroup);

    const crumbGeo = this.trackGeo(new THREE.SphereGeometry(0.14, 10, 8));
    for (let i = 0; i < MAX_BREADCRUMBS; i++) {
      const crumb = new THREE.Mesh(crumbGeo, this.crumbMat);
      crumb.visible = false;
      this.breadcrumbs.push(crumb);
      this.group.add(crumb);
    }
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  public setNavigationState(nav: NavigationState | null): void {
    this.activeNav = nav;
    if (!nav || !nav.hasDestination || !nav.guidanceEnabled || nav.distanceM < 3) {
      this.group.visible = false;
      return;
    }

    this.group.visible = true;
    const gy = groundHeightAt(nav.targetX, nav.targetZ);
    this.targetGroup.position.set(nav.targetX, gy, nav.targetZ);

    const isPin = nav.source === 'landmark';
    const primaryHex = isPin ? 0x8ec4c9 : 0xf3d58b;
    const accentHex = isPin ? 0x5d9ca3 : 0xd4a23a;

    this.ringMat.color.setHex(primaryHex);
    this.haloMat.color.setHex(accentHex);
    this.beamMat.color.setHex(primaryHex);
    this.diamondMat.color.setHex(primaryHex);
    this.diamondMat.emissive.setHex(accentHex);
    this.crumbMat.color.setHex(primaryHex);

    this.layoutBreadcrumbs(nav.routePointsXZ);
  }

  private layoutBreadcrumbs(route: ReadonlyArray<[number, number]>): void {
    for (let i = 0; i < MAX_BREADCRUMBS; i++) {
      this.breadcrumbs[i].visible = false;
    }
    if (route.length < 2) return;

    // Sample points evenly from route start+4.5m to end-3m so player sees clear directional breadcrumbs
    const segments: Array<{ ax: number; az: number; bx: number; bz: number; len: number }> = [];
    let totalLen = 0;
    for (let i = 0; i < route.length - 1; i++) {
      const [ax, az] = route[i];
      const [bx, bz] = route[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      if (len > 0.2) {
        segments.push({ ax, az, bx, bz, len });
        totalLen += len;
      }
    }

    if (totalLen < 9) return;
    const startOffset = 4.5;
    const endOffset = Math.max(startOffset + 2, totalLen - 3.2);
    const usableSpan = endOffset - startOffset;
    const count = Math.min(MAX_BREADCRUMBS, Math.max(2, Math.floor(usableSpan / 8)));

    for (let idx = 0; idx < count; idx++) {
      const targetDist =
        count === 1
          ? startOffset + usableSpan * 0.5
          : startOffset + (usableSpan * idx) / (count - 1);

      let accum = 0;
      let px = route[0][0];
      let pz = route[0][1];
      for (let s = 0; s < segments.length; s++) {
        const seg = segments[s];
        if (accum + seg.len >= targetDist) {
          const t = (targetDist - accum) / seg.len;
          px = seg.ax + (seg.bx - seg.ax) * t;
          pz = seg.az + (seg.bz - seg.az) * t;
          break;
        }
        accum += seg.len;
      }

      const crumb = this.breadcrumbs[idx];
      crumb.visible = true;
      crumb.position.set(px, groundHeightAt(px, pz) + 0.16, pz);
    }
  }

  public update(dt: number): void {
    if (!this.group.visible || !this.activeNav) return;
    this.elapsed += dt;

    this.diamondSpire.rotation.y += dt * 1.35;
    this.diamondSpire.position.y = 2.65 + Math.sin(this.elapsed * 2.4) * 0.22;

    const pulse = 1 + Math.sin(this.elapsed * 2.8) * 0.1;
    this.outerRing.scale.set(pulse, 1, pulse);
    this.ringMat.opacity = 0.54 + Math.sin(this.elapsed * 2.8) * 0.18;
    this.beamMat.opacity = 0.11 + Math.sin(this.elapsed * 1.9) * 0.04;
  }

  public dispose(): void {
    for (const geo of this.geometries) {
      geo.dispose();
    }
    this.geometries.length = 0;
    this.ringMat.dispose();
    this.haloMat.dispose();
    this.beamMat.dispose();
    this.diamondMat.dispose();
    this.crumbMat.dispose();
  }
}
