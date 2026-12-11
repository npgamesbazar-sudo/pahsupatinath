<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatLatLon } from '../geo/geoCoordinates';
import { getLandmarkDistanceAndBearing } from '../geo/navigation';
import { PASHUPATI_BOUNDS, PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import { PASHUPATI_OSM_SRTM } from '../geo/pashupatiOsmSrtm';
import { useExplorerStore } from '../stores/explorerStore';
import type { GeoLandmark, PlayerTelemetry } from '../types/explorer';
import { VERIFIED_BRIDGES } from '../world/terrainMath';

const props = defineProps<{
  player: PlayerTelemetry;
}>();

const emit = defineEmits<{
  (e: 'teleport', landmark: GeoLandmark): void;
}>();

const store = useExplorerStore();
const expanded = ref(false);

const svgW = computed(() => (expanded.value ? 340 : 228));
const svgH = computed(() => (expanded.value ? 264 : 178));

const spanX = PASHUPATI_BOUNDS.maxX - PASHUPATI_BOUNDS.minX;
const spanZ = PASHUPATI_BOUNDS.maxZ - PASHUPATI_BOUNDS.minZ;

function toSvgX(worldX: number): number {
  return ((worldX - PASHUPATI_BOUNDS.minX) / spanX) * svgW.value;
}

function toSvgY(worldZ: number): number {
  return ((worldZ - PASHUPATI_BOUNDS.minZ) / spanZ) * svgH.value;
}

function polyPointsAttr(pts: [number, number][]): string {
  return pts.map(([x, z]) => `${toSvgX(x).toFixed(1)},${toSvgY(z).toFixed(1)}`).join(' ');
}

function polylinePathAttr(pts: [number, number][]): string {
  return pts
    .map(([x, z], idx) => `${idx === 0 ? 'M' : 'L'} ${toSvgX(x).toFixed(1)} ${toSvgY(z).toFixed(1)}`)
    .join(' ');
}

const riverPath = computed(() =>
  PASHUPATI_OSM_SRTM.riverCenterProfile
    .map(([x, z], idx) => `${idx === 0 ? 'M' : 'L'} ${toSvgX(x).toFixed(1)} ${toSvgY(z).toFixed(1)}`)
    .join(' '),
);

const mirgasthaliPoints = computed(() => polyPointsAttr(PASHUPATI_OSM_SRTM.polygons.mirgasthali));
const kailashPoints = computed(() => polyPointsAttr(PASHUPATI_OSM_SRTM.polygons.kailash));
const complexPoints = computed(() => polyPointsAttr(PASHUPATI_OSM_SRTM.polygons.complex));
const aryaGhatPoints = computed(() => polyPointsAttr(PASHUPATI_OSM_SRTM.polygons.aryaGhat));
const pondPoints = computed(() => polyPointsAttr(PASHUPATI_OSM_SRTM.polygons.rajrajeshwariPond));

const roadPaths = computed(() =>
  PASHUPATI_OSM_SRTM.roads.map((r) => ({ id: r.id, d: polylinePathAttr(r.pts) })),
);

const footwayPaths = computed(() =>
  [...PASHUPATI_OSM_SRTM.footways, ...PASHUPATI_OSM_SRTM.steps].map((f) => ({
    id: f.id,
    d: polylinePathAttr(f.pts),
  })),
);

const exploredRects = computed(() => {
  void store.exploredVersion;
  const g = store.exploredGrid;
  const cw = (g.cellSize / spanX) * svgW.value;
  const ch = (g.cellSize / spanZ) * svgH.value;
  const out: Array<{ key: number; x: number; y: number; w: number; h: number }> = [];
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      const idx = r * g.cols + c;
      if (g.cells[idx] === 1) {
        out.push({
          key: idx,
          x: toSvgX(g.minX + c * g.cellSize),
          y: toSvgY(g.minZ + r * g.cellSize),
          w: cw + 0.4,
          h: ch + 0.4,
        });
      }
    }
  }
  return out;
});

const playerSvg = computed(() => {
  const sx = Math.max(8, Math.min(svgW.value - 8, toSvgX(props.player.x)));
  const sy = Math.max(8, Math.min(svgH.value - 8, toSvgY(props.player.z)));
  const deg = (-props.player.yaw * 180) / Math.PI;
  return { sx, sy, deg };
});

const selectedStats = computed(() => {
  if (!store.selectedLandmark) return null;
  return getLandmarkDistanceAndBearing(
    props.player.x,
    props.player.z,
    store.selectedLandmark,
  );
});

const discoveredLandmarkSet = computed(() => new Set(store.discoveredLandmarkIds));

const guidanceRoutePath = computed(() => {
  const nav = store.navigationState;
  if (!nav.hasDestination || !nav.guidanceEnabled || nav.routePointsXZ.length < 2) {
    return '';
  }
  return polylinePathAttr(nav.routePointsXZ);
});

const guidanceDestSvg = computed(() => {
  const nav = store.navigationState;
  if (!nav.hasDestination || !nav.guidanceEnabled) return null;
  return {
    sx: Math.max(8, Math.min(svgW.value - 8, toSvgX(nav.targetX))),
    sy: Math.max(8, Math.min(svgH.value - 8, toSvgY(nav.targetZ))),
  };
});

function handlePinClick(lm: GeoLandmark) {
  store.selectLandmark(lm);
}

function guideToSelectedLandmark() {
  if (!store.selectedLandmark) return;
  store.selectQuest(null);
  store.selectLandmark(store.selectedLandmark);
  store.toggleNavigationGuidance(true);
}

function markerColor(lm: GeoLandmark): string {
  if (lm.category === 'temple') return '#f5efe6';
  if (lm.category === 'bridge') return '#8ec4c9';
  if (lm.category === 'ghat') return '#d47f45';
  if (lm.verification === 'heritage-approx') return '#c59be0';
  return '#d4a23a';
}
</script>

<template>
  <div class="map-stack">
    <!-- Clicked Landmark Geographic Info Card -->
    <div
      v-if="store.selectedLandmark"
      class="landmark-card hud-panel"
      role="region"
      aria-label="Selected landmark details"
      data-testid="landmark-info-card"
    >
      <div class="lm-head">
        <div>
          <div class="lm-name-row">
            <span class="lm-title font-display">{{ store.selectedLandmark.name }}</span>
          </div>
          <div v-if="store.selectedLandmark.nepaliName" class="lm-nepali">
            {{ store.selectedLandmark.nepaliName }}
          </div>
        </div>
        <button
          type="button"
          class="lm-close"
          aria-label="Close landmark details"
          @click="store.selectLandmark(null)"
        >
          ×
        </button>
      </div>

      <div class="lm-badges">
        <span
          class="lm-badge"
          :class="
            store.selectedLandmark.verification === 'osm-verified'
              ? 'badge-verified'
              : 'badge-approx'
          "
        >
          {{
            store.selectedLandmark.verification === 'osm-verified'
              ? 'OSM + SRTM Verified'
              : 'Heritage Approx'
          }}
        </span>
        <span v-if="selectedStats" class="lm-dist font-mono-tabular">
          {{ selectedStats.distanceM }}m {{ selectedStats.cardinal }} ·
          {{ store.selectedLandmark.elevationAsl }}m ASL
        </span>
      </div>

      <div class="lm-coords font-mono-tabular">
        {{ formatLatLon(store.selectedLandmark.lat, store.selectedLandmark.lon) }}
      </div>

      <p class="lm-desc">{{ store.selectedLandmark.description }}</p>
      <p class="lm-source">{{ store.selectedLandmark.sourceNote }}</p>

      <div class="lm-actions">
        <button
          type="button"
          class="lm-guide-btn"
          data-testid="landmark-guide-btn"
          @click="guideToSelectedLandmark"
        >
          Set GPS Guidance
        </button>
        <button
          type="button"
          class="lm-go-btn"
          data-testid="landmark-go-btn"
          @click="emit('teleport', store.selectedLandmark)"
        >
          Visit Landmark
        </button>
      </div>
    </div>

    <!-- Topographic & OSM Geographic Minimap -->
    <div class="minimap-box hud-panel" :class="{ expanded }" aria-label="Complex geographic map">
      <div class="minimap-header">
        <span class="minimap-title">Geographic Map</span>
        <div class="minimap-header-right">
          <span class="minimap-explored font-mono-tabular">{{ store.exploredPercent }}% explored</span>
          <span class="minimap-compass font-mono-tabular">N ↑</span>
          <button
            type="button"
            class="expand-btn"
            :aria-label="expanded ? 'Compact map' : 'Expand map'"
            :title="expanded ? 'Compact map' : 'Expand map'"
            @click="expanded = !expanded"
          >
            {{ expanded ? '−' : '+' }}
          </button>
        </div>
      </div>

      <svg
        :viewBox="`0 0 ${svgW} ${svgH}`"
        :width="svgW"
        :height="svgH"
        class="minimap-svg"
        role="img"
        aria-label="Top-down geographic map showing Bagmati River, Aryaghat, pathways, temples, explored zones, and player position"
      >
        <!-- Unexplored Valley Base -->
        <rect :width="svgW" :height="svgH" rx="4" fill="#171411" />

        <!-- Explored Regions Highlight -->
        <g opacity="0.92">
          <rect
            v-for="cell in exploredRects"
            :key="cell.key"
            :x="cell.x"
            :y="cell.y"
            :width="cell.w"
            :height="cell.h"
            fill="#27221b"
          />
        </g>

        <!-- Forest Zones (Mirgasthali & Kailash) -->
        <polygon :points="mirgasthaliPoints" fill="#23311e" fill-opacity="0.72" />
        <polygon :points="kailashPoints" fill="#23311e" fill-opacity="0.58" />

        <!-- Road & Footway Network -->
        <path
          v-for="rd in roadPaths"
          :key="`r-${rd.id}`"
          :d="rd.d"
          fill="none"
          stroke="rgba(180, 168, 150, 0.28)"
          stroke-width="1.3"
        />
        <path
          v-for="fw in footwayPaths"
          :key="`f-${fw.id}`"
          :d="fw.d"
          fill="none"
          stroke="rgba(212, 162, 58, 0.25)"
          stroke-width="0.9"
          stroke-dasharray="2 1.5"
        />

        <!-- Pashupatinath Courtyard & Aryaghat & Rajarajeshwari Pond -->
        <polygon
          :points="complexPoints"
          fill="#383026"
          stroke="rgba(212, 162, 58, 0.45)"
          stroke-width="0.9"
        />
        <polygon :points="aryaGhatPoints" fill="#524638" />
        <polygon :points="pondPoints" fill="#2f5d63" />

        <!-- Real OSM Bagmati River Course -->
        <path
          :d="riverPath"
          fill="none"
          stroke="#366e75"
          :stroke-width="expanded ? 6.5 : 4.5"
          stroke-linecap="round"
          stroke-linejoin="round"
        />

        <!-- 4 Verified Bagmati Bridges -->
        <line
          v-for="br in VERIFIED_BRIDGES"
          :key="br.id"
          :x1="toSvgX(br.ax)"
          :y1="toSvgY(br.az)"
          :x2="toSvgX(br.bx)"
          :y2="toSvgY(br.bz)"
          stroke="#c5baa8"
          stroke-width="2.4"
          stroke-linecap="round"
        />

        <!-- Clickable Verified Landmarks -->
        <g
          v-for="lm in PASHUPATI_LANDMARKS"
          :key="lm.id"
          class="landmark-pin"
          :data-landmark-pin="lm.id"
          :opacity="discoveredLandmarkSet.has(lm.id) ? 1 : 0.65"
          @click.stop="handlePinClick(lm)"
        >
          <title>{{ lm.name }} ({{ lm.elevationAsl }}m ASL) — Click for location info</title>
          <circle
            v-if="discoveredLandmarkSet.has(lm.id)"
            :cx="toSvgX(lm.localX)"
            :cy="toSvgY(lm.localZ)"
            :r="lm.category === 'temple' ? 5.6 : 4.5"
            fill="none"
            stroke="#f3d58b"
            stroke-opacity="0.7"
            stroke-width="0.9"
          />
          <circle
            v-if="store.selectedLandmark?.id === lm.id"
            :cx="toSvgX(lm.localX)"
            :cy="toSvgY(lm.localZ)"
            r="7"
            fill="none"
            stroke="#f5efe6"
            stroke-width="1.2"
          />
          <circle
            :cx="toSvgX(lm.localX)"
            :cy="toSvgY(lm.localZ)"
            :r="lm.category === 'temple' ? 3.8 : 2.9"
            :fill="markerColor(lm)"
            stroke="#15120f"
            stroke-width="0.9"
          />
        </g>

        <!-- Active GPS Guidance Route & Target Marker -->
        <path
          v-if="guidanceRoutePath"
          :d="guidanceRoutePath"
          fill="none"
          stroke="#f3d58b"
          stroke-width="1.6"
          stroke-dasharray="3.5 2.5"
          stroke-linecap="round"
          data-testid="minimap-guidance-route"
        />
        <g
          v-if="guidanceDestSvg"
          :transform="`translate(${guidanceDestSvg.sx}, ${guidanceDestSvg.sy})`"
          data-testid="minimap-guidance-target"
        >
          <circle r="6.5" fill="none" stroke="#f3d58b" stroke-width="1.4" />
          <polygon points="0,-4 3.4,0 0,4 -3.4,0" fill="#f3d58b" stroke="#15120f" stroke-width="0.7" />
        </g>

        <!-- Player Position & View Cone -->
        <g :transform="`translate(${playerSvg.sx}, ${playerSvg.sy}) rotate(${playerSvg.deg})`">
          <path d="M 0 0 L -7 -16 A 16 16 0 0 1 7 -16 Z" fill="rgba(245, 239, 230, 0.25)" />
          <polygon points="0,-5.5 4,4.5 0,2 -4,4.5" fill="#f5efe6" stroke="#15120f" stroke-width="0.8" />
        </g>
      </svg>

      <div class="minimap-coords font-mono-tabular">
        <span>{{ player.lat.toFixed(5) }}°N</span>
        <span>{{ player.lon.toFixed(5) }}°E</span>
        <span>{{ Math.round(player.elevationAsl) }}m ASL</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.map-stack {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 10px;
}

.landmark-card {
  width: 280px;
  border-radius: 6px;
  padding: 12px 14px;
  color: #f5efe6;
}

.lm-head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.lm-title {
  font-size: 1.12rem;
  font-weight: 600;
  line-height: 1.15;
  color: #f5efe6;
}

.lm-nepali {
  font-size: 0.74rem;
  color: #d4a23a;
  margin-top: 2px;
}

.lm-close {
  border: none;
  background: transparent;
  color: rgba(245, 239, 230, 0.68);
  font-size: 1.2rem;
  line-height: 1;
  cursor: pointer;
  padding: 0 4px;
}

.lm-close:hover {
  color: #f5efe6;
}

.lm-badges {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-top: 8px;
}

.lm-badge {
  font-size: 0.65rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  padding: 2px 6px;
  border-radius: 3px;
}

.badge-verified {
  background: rgba(90, 126, 69, 0.28);
  color: #b7db9c;
  border: 1px solid rgba(90, 126, 69, 0.48);
}

.badge-approx {
  background: rgba(197, 155, 224, 0.18);
  color: #dec4f0;
  border: 1px solid rgba(197, 155, 224, 0.4);
}

.lm-dist {
  font-size: 0.68rem;
  color: rgba(245, 239, 230, 0.78);
}

.lm-coords {
  margin-top: 6px;
  font-size: 0.7rem;
  color: #d4a23a;
}

.lm-desc {
  margin: 6px 0 0;
  font-size: 0.75rem;
  line-height: 1.42;
  color: rgba(245, 239, 230, 0.88);
}

.lm-source {
  margin: 5px 0 0;
  font-size: 0.67rem;
  line-height: 1.35;
  color: rgba(245, 239, 230, 0.58);
}

.lm-actions {
  margin-top: 10px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}

.lm-guide-btn {
  width: 100%;
  border: 1px solid rgba(142, 196, 201, 0.5);
  background: rgba(142, 196, 201, 0.14);
  color: #dff3f5;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 6px 8px;
  border-radius: 4px;
  cursor: pointer;
}

.lm-guide-btn:hover {
  background: rgba(142, 196, 201, 0.26);
}

.lm-go-btn {
  width: 100%;
  border: 1px solid rgba(212, 162, 58, 0.5);
  background: rgba(212, 162, 58, 0.18);
  color: #f5efe6;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 6px 8px;
  border-radius: 4px;
  cursor: pointer;
}

.lm-go-btn:hover {
  background: rgba(212, 162, 58, 0.32);
}

.minimap-box {
  border-radius: 6px;
  padding: 8px;
  width: 246px;
}

.minimap-box.expanded {
  width: 358px;
}

.minimap-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
  font-size: 0.72rem;
  color: rgba(245, 239, 230, 0.82);
}

.minimap-title {
  font-weight: 600;
  letter-spacing: 0.02em;
}

.minimap-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.minimap-explored {
  font-size: 0.65rem;
  color: rgba(245, 239, 230, 0.64);
}

.minimap-compass {
  color: #d4a23a;
  font-size: 0.68rem;
}

.expand-btn {
  width: 18px;
  height: 18px;
  border: 1px solid rgba(245, 239, 230, 0.24);
  border-radius: 3px;
  background: transparent;
  color: #f5efe6;
  font-size: 0.75rem;
  line-height: 1;
  cursor: pointer;
}

.minimap-svg {
  display: block;
  border: 1px solid rgba(245, 239, 230, 0.14);
  border-radius: 4px;
}

.landmark-pin {
  cursor: pointer;
}

.minimap-coords {
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
  font-size: 0.66rem;
  color: rgba(245, 239, 230, 0.68);
}

@media (max-width: 720px) {
  .minimap-box {
    width: 196px;
  }
  .minimap-title {
    white-space: nowrap;
  }
  .minimap-explored {
    display: none;
  }
  .minimap-svg {
    width: 178px;
    height: 138px;
  }
  .minimap-coords {
    font-size: 0.56rem;
    white-space: nowrap;
    gap: 4px;
  }
  .landmark-card {
    width: 230px;
  }
}
</style>
