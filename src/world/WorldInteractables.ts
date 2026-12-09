import * as THREE from 'three';
import type { PashupatiMaterials } from '../three/materials';
import type { ActiveWorldPrompt, WorldCollider, WorldInfoBoardData } from '../types/explorer';
import { groundHeightAt } from './terrainMath';

export interface GateSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  rotY: number;
  halfWidth: number;
  initiallyOpen: boolean;
}

export interface GateState extends GateSpec {
  isOpen: boolean;
  openProgress: number; // 0 = closed, 1 = open
}

export interface BenchSpec {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  seatYaw: number;
}

export interface BoardSpec {
  id: string;
  x: number;
  z: number;
  rotY: number;
  data: WorldInfoBoardData;
}

export const WORLD_GATE_SPECS: GateSpec[] = [
  {
    id: 'gate-west-precinct',
    label: 'Western Timber Gate',
    x: -32.8,
    z: -25.0,
    rotY: 0.08,
    halfWidth: 1.55,
    initiallyOpen: false,
  },
];

export const WORLD_BENCH_SPECS: BenchSpec[] = [
  {
    id: 'bench-courtyard-west',
    label: 'Courtyard Stone Bench',
    subtitle: 'Quiet view of Pashupatinath & Nandi',
    x: -17.4,
    z: -2.4,
    seatYaw: -Math.PI / 2,
  },
  {
    id: 'bench-pandra-overlook',
    label: 'Bagmati Viewing Bench',
    subtitle: 'Overlooking the sacred river & ghats',
    x: 44.6,
    z: 39.2,
    seatYaw: Math.PI * 0.62,
  },
  {
    id: 'bench-goraknath-ridge',
    label: 'Mrigasthali Ridge Bench',
    subtitle: 'Rest beneath Sleshmantak canopy',
    x: 263.8,
    z: 11.4,
    seatYaw: -1.0,
  },
];

export const WORLD_BOARD_SPECS: BoardSpec[] = [
  {
    id: 'board-main-courtyard',
    x: -16.8,
    z: -13.8,
    rotY: -2.2,
    data: {
      id: 'board-main-courtyard',
      title: 'Pashupatinath Courtyard & Main Pagoda',
      subtitle: 'UNESCO World Heritage Site · Way 913170315',
      body: 'Dating back to the 5th century and rebuilt in 1697 CE, the two-tier gilded copper pagoda houses the sacred Jyotirlinga facing four cardinal silver doors. Visitors may walk the flagstone courtyard around Nandi and the Dipastambha oil pillars; entry inside the inner Garbhagriha sanctum remains restricted to devotees in keeping with temple custom.',
      elevationNote: '1,312m – 1,314m ASL · Western Precinct Enclosure',
      heritageNote: 'Observe quietly and preserve ritual boundaries along the inner portico.',
    },
  },
  {
    id: 'board-pandra-promenade',
    x: 38.6,
    z: 50.8,
    rotY: 1.95,
    data: {
      id: 'board-pandra-promenade',
      title: 'Pandra Shivalaya & Bagmati Riverfront',
      subtitle: 'Eastern Viewing Terrace · 15 Shiva Shrines',
      body: 'Constructed across tiered stone embankments on the eastern bank, the Pandra Shivalaya shrines look directly across the Bagmati River toward the Main Temple and Aryaghat. Two pedestrian stone arch bridges span the current below, linking the eastern terrace to the north courtyard path.',
      elevationNote: '1,311m – 1,315m ASL · East Bank Promenade',
      heritageNote: 'Active Aryaghat cremation platforms on the opposite bank remain off-limits out of respect.',
    },
  },
  {
    id: 'board-mrigasthali-steps',
    x: 45.2,
    z: 64.2,
    rotY: -1.15,
    data: {
      id: 'board-mrigasthali-steps',
      title: 'Mrigasthali Ridge Ascent',
      subtitle: 'Sleshmantak Woodland Stairway · Way 32911668',
      body: 'This long carved stone stairway climbs roughly 40 meters up the sacred wooded ridge of Mrigasthali (Sleshmantak Forest), leading to the hilltop Shiva shrine, Goraknath Temple, Vishwarupa Quadrangle, and the forested trail down to Guhyeshwari Shakti Peetha.',
      elevationNote: '1,313m → 1,354m ASL · ~41m vertical climb',
      heritageNote: 'Follow the stone stairways and cleared woodland footpaths.',
    },
  },
];

export function createInitialGateStates(): GateState[] {
  return WORLD_GATE_SPECS.map((g) => ({
    ...g,
    isOpen: g.initiallyOpen,
    openProgress: g.initiallyOpen ? 1 : 0,
  }));
}

/**
 * Returns active blocking colliders for any closed precinct gates.
 */
export function getDynamicGateColliders(gates: ReadonlyArray<GateState>): WorldCollider[] {
  const cols: WorldCollider[] = [];
  for (const g of gates) {
    // Gate post piers always remain solid
    const postCos = Math.cos(g.rotY);
    const postSin = Math.sin(g.rotY);
    for (const side of [-1, 1]) {
      cols.push({
        id: `${g.id}-post-${side}`,
        kind: 'circle',
        x: g.x + postSin * side * (g.halfWidth + 0.16),
        z: g.z + postCos * side * (g.halfWidth + 0.16),
        radius: 0.28,
      });
    }
    // Central wooden gate leaves block only when nearly closed
    if (g.openProgress < 0.55) {
      cols.push({
        id: `${g.id}-leaf`,
        kind: 'aabb',
        x: g.x,
        z: g.z,
        halfW: 0.24,
        halfD: g.halfWidth,
        rotRad: -g.rotY,
      });
    }
  }
  return cols;
}

export type NearestWorldInteractable =
  | { kind: 'gate'; dist: number; gate: GateState; prompt: ActiveWorldPrompt }
  | { kind: 'board'; dist: number; board: BoardSpec; prompt: ActiveWorldPrompt }
  | { kind: 'bench'; dist: number; bench: BenchSpec; prompt: ActiveWorldPrompt };

export function findNearestWorldInteractable(
  x: number,
  z: number,
  gates: ReadonlyArray<GateState>,
  boards: ReadonlyArray<BoardSpec> = WORLD_BOARD_SPECS,
  benches: ReadonlyArray<BenchSpec> = WORLD_BENCH_SPECS,
): NearestWorldInteractable | null {
  let best: NearestWorldInteractable | null = null;
  let bestDist = Infinity;

  for (const gate of gates) {
    const d = Math.hypot(x - gate.x, z - gate.z);
    if (d <= 3.1 && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'gate',
        dist: d,
        gate,
        prompt: {
          kind: 'gate',
          id: gate.id,
          title: gate.label,
          subtitle: gate.isOpen ? 'Precinct Entrance · Open' : 'Precinct Entrance · Closed',
          actionLabel: gate.isOpen ? 'Close Gate' : 'Open Gate',
        },
      };
    }
  }

  for (const board of boards) {
    const d = Math.hypot(x - board.x, z - board.z);
    if (d <= 2.9 && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'board',
        dist: d,
        board,
        prompt: {
          kind: 'board',
          id: board.id,
          title: board.data.title,
          subtitle: board.data.subtitle,
          actionLabel: 'Read Heritage Plaque',
        },
      };
    }
  }

  for (const bench of benches) {
    const d = Math.hypot(x - bench.x, z - bench.z);
    if (d <= 2.35 && d < bestDist) {
      bestDist = d;
      best = {
        kind: 'bench',
        dist: d,
        bench,
        prompt: {
          kind: 'bench',
          id: bench.id,
          title: bench.label,
          subtitle: bench.subtitle,
          actionLabel: 'Sit & Rest',
        },
      };
    }
  }

  return best;
}

interface GateMeshBinding {
  state: GateState;
  leafLeftPivot: THREE.Group;
  leafRightPivot: THREE.Group;
}

/**
 * Builds and animates interactive world props (hinged timber precinct gates,
 * carved stone/bronze heritage information boards, and resting benches).
 */
export class WorldInteractablesManager {
  public readonly group = new THREE.Group();
  public readonly gateStates: GateState[];
  private readonly gateBindings: GateMeshBinding[] = [];
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor(mats: PashupatiMaterials) {
    this.group.name = 'WorldInteractables';
    this.gateStates = createInitialGateStates();
    this.buildGates(mats);
    this.buildBoards(mats);
    this.buildBenches(mats);
  }

  private track<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.push(geo);
    return geo;
  }

  private buildGates(mats: PashupatiMaterials): void {
    const postGeo = this.track(new THREE.BoxGeometry(0.42, 2.75, 0.42));
    const capGeo = this.track(new THREE.BoxGeometry(0.62, 0.24, 0.62));
    const lintelGeo = this.track(new THREE.BoxGeometry(0.46, 0.28, 3.85));
    const panelGeo = this.track(new THREE.BoxGeometry(0.11, 2.05, 1.44));
    const railGeo = this.track(new THREE.BoxGeometry(0.14, 0.14, 1.44));

    for (const gState of this.gateStates) {
      const gy = groundHeightAt(gState.x, gState.z);
      const gateRoot = new THREE.Group();
      gateRoot.position.set(gState.x, gy, gState.z);
      gateRoot.rotation.y = gState.rotY;

      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(postGeo, mats.ghatGranite);
        post.position.set(0, 1.375, side * (gState.halfWidth + 0.18));
        post.castShadow = true;
        post.receiveShadow = true;
        const cap = new THREE.Mesh(capGeo, mats.carvedWood);
        cap.position.set(0, 2.86, side * (gState.halfWidth + 0.18));
        cap.castShadow = true;
        gateRoot.add(post, cap);
      }

      const lintel = new THREE.Mesh(lintelGeo, mats.carvedWood);
      lintel.position.set(0, 2.66, 0);
      lintel.castShadow = true;
      gateRoot.add(lintel);

      const leafLeftPivot = new THREE.Group();
      leafLeftPivot.position.set(0, 0, -gState.halfWidth);
      const leftPanel = new THREE.Mesh(panelGeo, mats.darkTimber);
      leftPanel.position.set(0, 1.08, gState.halfWidth * 0.48);
      leftPanel.castShadow = true;
      const leftBrace = new THREE.Mesh(railGeo, mats.agedBronze);
      leftBrace.position.set(0, 1.15, gState.halfWidth * 0.48);
      leafLeftPivot.add(leftPanel, leftBrace);

      const leafRightPivot = new THREE.Group();
      leafRightPivot.position.set(0, 0, gState.halfWidth);
      const rightPanel = new THREE.Mesh(panelGeo, mats.darkTimber);
      rightPanel.position.set(0, 1.08, -gState.halfWidth * 0.48);
      rightPanel.castShadow = true;
      const rightBrace = new THREE.Mesh(railGeo, mats.agedBronze);
      rightBrace.position.set(0, 1.15, -gState.halfWidth * 0.48);
      leafRightPivot.add(rightPanel, rightBrace);

      gateRoot.add(leafLeftPivot, leafRightPivot);
      this.group.add(gateRoot);
      this.gateBindings.push({ state: gState, leafLeftPivot, leafRightPivot });
    }
  }

  private buildBoards(mats: PashupatiMaterials): void {
    const plinthGeo = this.track(new THREE.BoxGeometry(0.92, 0.36, 0.46));
    const pillarGeo = this.track(new THREE.BoxGeometry(0.12, 1.25, 0.12));
    const frameGeo = this.track(new THREE.BoxGeometry(1.18, 0.78, 0.08));
    const plaqueGeo = this.track(new THREE.BoxGeometry(1.02, 0.62, 0.095));
    const hoodGeo = this.track(new THREE.BoxGeometry(1.32, 0.14, 0.28));

    for (const b of WORLD_BOARD_SPECS) {
      const gy = groundHeightAt(b.x, b.z);
      const root = new THREE.Group();
      root.position.set(b.x, gy, b.z);
      root.rotation.y = b.rotY;

      const plinth = new THREE.Mesh(plinthGeo, mats.ghatGranite);
      plinth.position.y = 0.18;
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      root.add(plinth);

      for (const sx of [-0.46, 0.46]) {
        const post = new THREE.Mesh(pillarGeo, mats.carvedWood);
        post.position.set(sx, 0.94, 0);
        post.castShadow = true;
        root.add(post);
      }

      const frame = new THREE.Mesh(frameGeo, mats.darkTimber);
      frame.position.set(0, 1.32, 0);
      frame.castShadow = true;

      const plaque = new THREE.Mesh(plaqueGeo, mats.agedBronze);
      plaque.position.set(0, 1.32, 0);

      const hood = new THREE.Mesh(hoodGeo, mats.gildedCopper);
      hood.position.set(0, 1.76, 0);
      hood.castShadow = true;

      root.add(frame, plaque, hood);
      this.group.add(root);
    }
  }

  private buildBenches(mats: PashupatiMaterials): void {
    const legGeo = this.track(new THREE.BoxGeometry(0.24, 0.44, 0.56));
    const seatGeo = this.track(new THREE.BoxGeometry(1.85, 0.1, 0.6));
    const backGeo = this.track(new THREE.BoxGeometry(1.85, 0.36, 0.09));

    for (const bench of WORLD_BENCH_SPECS) {
      const gy = groundHeightAt(bench.x, bench.z);
      const root = new THREE.Group();
      root.position.set(bench.x, gy, bench.z);
      // Orient seat so player sits facing seatYaw (-Z local faces seatYaw)
      root.rotation.y = bench.seatYaw;

      for (const sx of [-0.72, 0.72]) {
        const leg = new THREE.Mesh(legGeo, mats.ghatGranite);
        leg.position.set(sx, 0.22, 0);
        leg.castShadow = true;
        leg.receiveShadow = true;
        root.add(leg);
      }

      const seat = new THREE.Mesh(seatGeo, mats.carvedWood);
      seat.position.set(0, 0.46, 0);
      seat.castShadow = true;
      seat.receiveShadow = true;

      const back = new THREE.Mesh(backGeo, mats.carvedWood);
      back.position.set(0, 0.68, 0.24);
      back.rotation.x = 0.12;
      back.castShadow = true;

      root.add(seat, back);
      this.group.add(root);
    }
  }

  public toggleGate(gateId: string): GateState | null {
    const gate = this.gateStates.find((g) => g.id === gateId);
    if (!gate) return null;
    gate.isOpen = !gate.isOpen;
    return gate;
  }

  public getDynamicColliders(): WorldCollider[] {
    return getDynamicGateColliders(this.gateStates);
  }

  public findNearest(x: number, z: number): NearestWorldInteractable | null {
    return findNearestWorldInteractable(x, z, this.gateStates);
  }

  public update(dt: number): void {
    const swingAngle = (Math.PI * 92) / 180;
    const blend = 1 - Math.exp(-8.5 * dt);
    for (const binding of this.gateBindings) {
      const target = binding.state.isOpen ? 1 : 0;
      binding.state.openProgress += (target - binding.state.openProgress) * blend;
      if (Math.abs(target - binding.state.openProgress) < 0.002) {
        binding.state.openProgress = target;
      }
      const angle = binding.state.openProgress * swingAngle;
      binding.leafLeftPivot.rotation.y = -angle;
      binding.leafRightPivot.rotation.y = angle;
    }
  }

  public dispose(): void {
    this.geometries.forEach((g) => g.dispose());
  }
}
