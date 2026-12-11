<script setup lang="ts">
import { computed } from 'vue';
import { formatLatLon } from '../geo/geoCoordinates';
import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import { formatKeyCodeLabel } from '../input/InputManager';
import { useExplorerStore } from '../stores/explorerStore';
import { CAMERA_MODE_LABELS } from '../camera/CameraSettingsTypes';
import {
  CONSERVATION_CALLOUTS,
  HISTORICAL_ERA_ZONES,
} from '../three/historicalLayerOverlay';
import type { GeoLandmark, HistoricalLayerMode } from '../types/explorer';
import MinimapWidget from './MinimapWidget.vue';

const emit = defineEmits<{
  (e: 'open-pause'): void;
  (e: 'open-settings'): void;
  (e: 'open-journal'): void;
  (e: 'open-quests'): void;
  (e: 'toggle-tour'): void;
  (e: 'toggle-fullscreen'): void;
  (e: 'toggle-camera'): void;
  (e: 'open-photo'): void;
  (e: 'open-gallery'): void;
  (e: 'open-cinematic'): void;
  (e: 'toggle-audio'): void;
  (e: 'request-look'): void;
  (e: 'teleport', landmark: GeoLandmark): void;
  (e: 'set-historical-layer', mode: HistoricalLayerMode): void;
}>();

const historicalModes: Array<{ id: HistoricalLayerMode; label: string }> = [
  { id: 'present', label: 'Present' },
  { id: 'historical', label: 'Historical' },
  { id: 'conservation', label: 'Conservation' },
];

const store = useExplorerStore();

const audioButtonLabel = computed(() => {
  if (store.settings.audio.audioMuted) return 'Muted';
  if (!store.audioTelemetry.unlocked) return 'Audio';
  return 'Audio On';
});

const audioIcon = computed(() => {
  if (store.settings.audio.audioMuted) return 'mdi-volume-off';
  if (!store.audioTelemetry.unlocked) return 'mdi-volume-medium';
  return 'mdi-volume-high';
});

const quickVistas = computed(() =>
  PASHUPATI_LANDMARKS.filter((l) =>
    [
      'main-temple',
      'aryaghat',
      'pandra-shivalaya',
      'goraknath',
      'guhyeshwari',
      'kirateshwar',
    ].includes(l.id),
  ),
);

const compassLabel = computed(() => {
  const rawDeg = ((((-store.player.yaw * 180) / Math.PI) % 360) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(rawDeg / 45) % 8;
  return `${dirs[idx]} ${Math.round(rawDeg)}°`;
});

const gaitLabel = computed(() => {
  switch (store.player.gait) {
    case 'sprint':
      return 'Sprinting';
    case 'run':
      return 'Running';
    case 'walk':
      return 'Walking';
    case 'crouch':
      return 'Crouching';
    case 'sit':
      return 'Seated';
    case 'jump':
    case 'fall':
      return 'Airborne';
    default:
      return '';
  }
});

const keyHints = computed(() => {
  const kb = store.settings.keyBindings;
  const moveCombo =
    formatKeyCodeLabel(kb.moveForward) +
    formatKeyCodeLabel(kb.moveLeft) +
    formatKeyCodeLabel(kb.moveBackward) +
    formatKeyCodeLabel(kb.moveRight);
  return {
    move: moveCombo,
    sprint: formatKeyCodeLabel(kb.sprint),
    crouch: formatKeyCodeLabel(kb.crouch),
    jump: formatKeyCodeLabel(kb.jump),
    cam: formatKeyCodeLabel(kb.switchCamera),
    photo: formatKeyCodeLabel(kb.photoMode),
    interact: formatKeyCodeLabel(kb.interact),
    journal: formatKeyCodeLabel(kb.openJournal),
    quests: formatKeyCodeLabel(kb.toggleQuests),
    tour: formatKeyCodeLabel(kb.toggleTourMode),
  };
});

const cameraModeShortLabel = computed(() => {
  switch (store.settings.cameraMode) {
    case 'third-person':
      return '3P View';
    case 'free':
      return 'Free Cam';
    case 'photography':
      return 'Photo';
    case 'cinematic':
      return 'Cinematic';
    default:
      return '1P View';
  }
});
</script>

<template>
  <div class="explorer-hud">
    <!-- Top-Left: Geographic Location Indicator -->
    <div class="hud-top-left hud-panel" aria-live="polite">
      <div class="zone-kicker">
        <span class="font-mono-tabular">
          {{ formatLatLon(store.player.lat, store.player.lon) }}
        </span>
        <span aria-hidden="true">·</span>
        <span class="font-mono-tabular">{{ Math.round(store.player.elevationAsl) }}m ASL</span>
        <span aria-hidden="true">·</span>
        <span class="font-mono-tabular">{{ compassLabel }}</span>
        <template v-if="gaitLabel">
          <span aria-hidden="true">·</span>
          <span>{{ gaitLabel }}</span>
        </template>
      </div>
      <div class="zone-name font-display">{{ store.currentZone.name }}</div>
      <div class="zone-sub">{{ store.currentZone.subtitle }}</div>
      <div class="zone-env font-mono-tabular" data-testid="hud-env-status">
        <span>{{ store.environment.formattedTime }}</span>
        <span aria-hidden="true">·</span>
        <span>{{ store.environment.dayPhaseLabel }}</span>
        <span aria-hidden="true">·</span>
        <span>{{ store.environment.weatherLabel }}</span>
        <span aria-hidden="true">·</span>
        <span>{{ store.environment.seasonLabel }}</span>
      </div>

      <!-- Heritage Architectural & Conservation Layer Switcher -->
      <div
        v-if="!store.effectiveTourState.active"
        class="layer-switch-row"
        role="group"
        aria-label="Heritage view layer"
      >
        <button
          v-for="m in historicalModes"
          :key="m.id"
          type="button"
          class="layer-seg-btn font-mono-tabular"
          :class="{ active: store.historicalLayerMode === m.id }"
          :data-testid="`layer-mode-${m.id}`"
          @click="emit('set-historical-layer', m.id)"
        >
          {{ m.label }}
        </button>
      </div>
    </div>

    <!-- Standalone Legend Panel for Active Historical / Conservation Layer -->
    <div
      v-if="store.historicalLayerMode === 'historical' && !store.effectiveTourState.active && !store.settings.touchControlsEnabled"
      class="layer-legend hud-panel"
      data-testid="layer-legend-historical"
    >
      <div class="legend-heading font-mono-tabular">Historical Architectural Eras</div>
      <div
        v-for="item in HISTORICAL_ERA_ZONES"
        :key="item.id"
        class="layer-legend-item"
      >
        <span class="legend-swatch" :style="{ backgroundColor: item.colorHex }" aria-hidden="true" />
        <span class="legend-copy">
          <strong>{{ item.eraLabel }}</strong> — {{ item.title }}
        </span>
      </div>
    </div>

    <div
      v-else-if="store.historicalLayerMode === 'conservation' && !store.effectiveTourState.active && !store.settings.touchControlsEnabled"
      class="layer-legend hud-panel"
      data-testid="layer-legend-conservation"
    >
      <div class="legend-heading font-mono-tabular">Heritage Structural Conservation</div>
      <div
        v-for="item in CONSERVATION_CALLOUTS"
        :key="item.id"
        class="layer-legend-item"
      >
        <span class="legend-swatch" :style="{ backgroundColor: item.colorHex }" aria-hidden="true" />
        <span class="legend-copy">
          <strong>{{ item.techniqueLabel }}</strong> — {{ item.title }}
        </span>
      </div>
    </div>

    <!-- Top-Right: Camera Toggle, Pause, Settings & Fullscreen Controls -->
    <div class="hud-top-right">
      <v-btn
        v-if="!store.pointerLocked && !store.settings.touchControlsEnabled && !store.effectiveTourState.active"
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="small"
        class="hud-action-btn"
        aria-label="Lock mouse to look around"
        @click="emit('request-look')"
      >
        <v-icon start icon="mdi-mouse" size="15" color="#d4a23a" />
        Look
      </v-btn>

      <v-btn
        v-if="!store.effectiveTourState.active"
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="small"
        class="hud-action-btn font-mono-tabular"
        aria-label="Switch camera view"
        :title="`${CAMERA_MODE_LABELS[store.settings.cameraMode]} (${keyHints.cam})`"
        data-testid="camera-mode-btn"
        @click="emit('toggle-camera')"
      >
        <v-icon
          start
          :icon="store.settings.cameraMode === 'third-person' ? 'mdi-human-male' : 'mdi-eye-outline'"
          size="15"
          color="#d4a23a"
        />
        {{ cameraModeShortLabel }}
      </v-btn>

      <v-btn
        v-if="!store.effectiveTourState.active"
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="small"
        class="hud-photo-btn font-mono-tabular"
        aria-label="Open Photography Mode"
        :title="`Photography Mode (${keyHints.photo})`"
        data-testid="hud-photo-btn"
        @click="emit('open-photo')"
      >
        <v-icon icon="mdi-camera-outline" size="16" color="#d4a23a" />
        <span class="hud-photo-text">Photo</span>
      </v-btn>

      <v-btn
        v-if="!store.effectiveTourState.active"
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="small"
        class="hud-gallery-btn font-mono-tabular"
        aria-label="Open Photo Gallery"
        title="Photo Gallery"
        data-testid="hud-gallery-btn"
        @click="emit('open-gallery')"
      >
        <v-icon icon="mdi-image-multiple-outline" size="16" color="#d4a23a" />
        <span class="hud-gallery-text">
          Gallery{{ store.galleryPhotos.length ? ` (${store.galleryPhotos.length})` : '' }}
        </span>
      </v-btn>

      <v-btn
        v-if="!store.effectiveTourState.active"
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="small"
        class="hud-cine-btn font-mono-tabular"
        aria-label="Open Cinematics and Replay Studio"
        title="Cinematics &amp; Instant Replay"
        data-testid="hud-cinematic-btn"
        @click="emit('open-cinematic')"
      >
        <v-icon icon="mdi-movie-open-outline" size="16" color="#d4a23a" />
        <span class="hud-cine-text">Cinematics</span>
      </v-btn>

      <v-btn
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="small"
        class="hud-audio-btn font-mono-tabular"
        :aria-label="store.settings.audio.audioMuted ? 'Unmute spatial audio' : 'Toggle spatial audio'"
        :title="audioButtonLabel"
        data-testid="hud-audio-btn"
        @click="emit('toggle-audio')"
      >
        <v-icon
          :icon="audioIcon"
          size="16"
          :color="store.settings.audio.audioMuted ? 'rgba(245, 239, 230, 0.6)' : '#d4a23a'"
        />
        <span class="hud-audio-text">{{ audioButtonLabel }}</span>
      </v-btn>

      <v-btn
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="small"
        class="hud-quests-btn font-mono-tabular"
        aria-label="Open Quest & Discovery Journal"
        :title="`Quests & Discovery (${keyHints.quests})`"
        data-testid="hud-quests-btn"
        @click="emit('open-quests')"
      >
        <v-icon icon="mdi-compass-rose" size="16" color="#d4a23a" />
        <span class="hud-quests-text">Quests</span>
      </v-btn>

      <v-btn
        variant="flat"
        :color="store.effectiveTourState.active ? 'rgba(212, 162, 58, 0.28)' : 'rgba(21, 18, 15, 0.88)'"
        size="small"
        class="hud-tour-btn font-mono-tabular"
        :class="{ active: store.effectiveTourState.active }"
        aria-label="Toggle Educational Guided Tour"
        :title="`Guided Tour Mode (${keyHints.tour})`"
        data-testid="hud-tour-btn"
        @click="emit('toggle-tour')"
      >
        <v-icon icon="mdi-walk" size="16" color="#f3d58b" />
        <span class="hud-tour-text">
          {{
            store.isCoopTourOverlayActive
              ? 'Group Tour'
              : store.tourState.active
                ? 'Exit Tour'
                : 'Tour'
          }}
        </span>
      </v-btn>

      <v-btn
        v-if="!store.effectiveTourState.active"
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="small"
        class="hud-journal-btn font-mono-tabular"
        aria-label="Open Exploration Journal"
        :title="`Exploration Journal (${keyHints.journal}) · ${store.journalSummary.discoveredCount}/${store.journalSummary.totalDiscoverable}`"
        data-testid="hud-journal-btn"
        @click="emit('open-journal')"
      >
        <v-icon icon="mdi-book-open-page-variant-outline" size="16" color="#d4a23a" />
        <span class="hud-journal-text">Journal</span>
      </v-btn>

      <v-btn
        icon
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="36"
        class="hud-icon-btn"
        aria-label="Pause menu"
        title="Pause (Esc / P)"
        @click="emit('open-pause')"
      >
        <v-icon icon="mdi-pause" size="18" color="#f5efe6" />
      </v-btn>

      <v-btn
        icon
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="36"
        class="hud-icon-btn"
        aria-label="Settings"
        title="Settings"
        @click="emit('open-settings')"
      >
        <v-icon icon="mdi-cog-outline" size="18" color="#f5efe6" />
      </v-btn>

      <v-btn
        icon
        variant="flat"
        color="rgba(21, 18, 15, 0.88)"
        size="36"
        class="hud-icon-btn"
        :aria-label="store.isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'"
        :title="store.isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'"
        @click="emit('toggle-fullscreen')"
      >
        <v-icon
          :icon="store.isFullscreen ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'"
          size="18"
          color="#f5efe6"
        />
      </v-btn>
    </div>

    <!-- Center Crosshair (only in first-person) -->
    <div v-if="store.player.cameraMode === 'first-person'" class="center-reticle" aria-hidden="true">
      <span class="reticle-dot" :class="{ focused: Boolean(store.activeWorldPrompt) }" />
    </div>

    <!-- Bottom-Left: Quick Heritage Viewpoints (hidden during Educational Tour Mode) -->
    <div
      v-if="!store.settings.touchControlsEnabled && !store.effectiveTourState.active"
      class="hud-bottom-left hud-panel-subtle"
      aria-label="Quick viewpoints"
    >
      <button
        v-for="lm in quickVistas"
        :key="lm.id"
        type="button"
        class="vista-btn"
        @click="emit('teleport', lm)"
      >
        {{ lm.name }}
      </button>
    </div>

    <!-- Bottom-Center: Dynamic Controls Reminder -->
    <div v-if="!store.settings.touchControlsEnabled && !store.effectiveTourState.active" class="hud-bottom-center">
      <span>{{ keyHints.move }} Move</span>
      <span aria-hidden="true">·</span>
      <span>{{ keyHints.sprint }} Sprint</span>
      <span aria-hidden="true">·</span>
      <span>{{ keyHints.crouch }} Crouch</span>
      <span aria-hidden="true">·</span>
      <span>{{ keyHints.jump }} Jump</span>
      <span aria-hidden="true">·</span>
      <span>{{ keyHints.cam }} Camera</span>
      <span aria-hidden="true">·</span>
      <span>{{ keyHints.photo }} Photo</span>
      <span aria-hidden="true">·</span>
      <span>{{ keyHints.interact }} Interact</span>
      <span aria-hidden="true">·</span>
      <span>{{ keyHints.quests }} Quests</span>
      <span aria-hidden="true">·</span>
      <span>{{ keyHints.tour }} Tour</span>
      <span aria-hidden="true">·</span>
      <span>{{ keyHints.journal }} Journal</span>
    </div>

    <!-- Bottom-Right: Interactive Geographic Map (hidden during Educational Tour Mode) -->
    <div v-if="!store.settings.touchControlsEnabled && !store.effectiveTourState.active" class="hud-bottom-right">
      <MinimapWidget :player="store.player" @teleport="emit('teleport', $event)" />
    </div>
  </div>
</template>

<style scoped>
.explorer-hud {
  position: fixed;
  inset: 0;
  z-index: 15;
  pointer-events: none;
}

.hud-top-left {
  position: absolute;
  top: 18px;
  left: 18px;
  padding: 9px 13px;
  border-radius: 6px;
  max-width: min(382px, calc(100vw - 124px));
  pointer-events: auto;
}

.zone-kicker {
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  gap: 3px;
  font-size: 0.64rem;
  color: #d4a23a;
  letter-spacing: 0.015em;
  white-space: nowrap;
}

.zone-name {
  margin-top: 2px;
  font-size: 1.24rem;
  font-weight: 600;
  line-height: 1.14;
  color: #f5efe6;
}

.zone-sub {
  margin-top: 2px;
  font-size: 0.74rem;
  color: rgba(245, 239, 230, 0.7);
}

.zone-env {
  margin-top: 5px;
  padding-top: 4px;
  border-top: 1px solid rgba(245, 239, 230, 0.12);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 0.68rem;
  color: rgba(243, 213, 139, 0.92);
  letter-spacing: 0.02em;
}

.layer-switch-row {
  margin-top: 6px;
  padding-top: 5px;
  border-top: 1px solid rgba(245, 239, 230, 0.12);
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 4px;
}

.layer-seg-btn {
  border: 1px solid rgba(245, 239, 230, 0.18);
  background: rgba(14, 11, 9, 0.68);
  color: rgba(245, 239, 230, 0.78);
  border-radius: 4px;
  padding: 3px 5px;
  font-size: 0.66rem;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease, color 140ms ease;
}

.layer-seg-btn:hover {
  border-color: rgba(212, 162, 58, 0.55);
  color: #f5efe6;
}

.layer-seg-btn.active {
  background: rgba(212, 162, 58, 0.24);
  border-color: rgba(212, 162, 58, 0.8);
  color: #f3d58b;
}

.layer-legend {
  position: absolute;
  top: 112px;
  right: 18px;
  width: min(328px, calc(100vw - 36px));
  padding: 9px 12px;
  border-radius: 6px;
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-height: 220px;
  overflow-y: auto;
  pointer-events: auto;
}

.legend-heading {
  font-size: 0.64rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #d4a23a;
  padding-bottom: 3px;
  border-bottom: 1px solid rgba(245, 239, 230, 0.12);
}

.layer-legend-item {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  font-size: 0.67rem;
  line-height: 1.3;
  color: rgba(245, 239, 230, 0.86);
}

.legend-swatch {
  width: 8px;
  height: 8px;
  margin-top: 3px;
  border-radius: 2px;
  flex-shrink: 0;
}

.legend-copy strong {
  color: #f3d58b;
  font-weight: 600;
}

.hud-top-right {
  position: absolute;
  top: 18px;
  right: 18px;
  max-width: calc(100vw - 384px);
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  align-items: center;
  gap: 6px;
  pointer-events: auto;
}

.hud-action-btn {
  min-height: 36px;
  border: 1px solid rgba(212, 162, 58, 0.36);
  color: #f5efe6;
  text-transform: none;
  font-size: 0.74rem;
  letter-spacing: 0.01em;
  padding: 0 9px;
}

.hud-audio-btn {
  min-width: 36px;
  min-height: 36px;
  border: 1px solid rgba(212, 162, 58, 0.32);
  color: #f5efe6;
  text-transform: none;
  font-size: 0.73rem;
  letter-spacing: 0.01em;
  padding: 0 9px;
  gap: 4px;
}

.hud-audio-text {
  margin-left: 4px;
}

.hud-journal-btn,
.hud-quests-btn,
.hud-tour-btn,
.hud-photo-btn,
.hud-gallery-btn,
.hud-cine-btn {
  min-width: 36px;
  min-height: 36px;
  border: 1px solid rgba(212, 162, 58, 0.34);
  color: #f5efe6;
  text-transform: none;
  font-size: 0.73rem;
  letter-spacing: 0.01em;
  padding: 0 9px;
  gap: 4px;
}

.hud-tour-btn.active {
  border-color: rgba(243, 213, 139, 0.72);
}

.hud-journal-text,
.hud-quests-text,
.hud-tour-text,
.hud-photo-text,
.hud-gallery-text,
.hud-cine-text {
  margin-left: 4px;
}

.hud-icon-btn {
  border: 1px solid rgba(212, 162, 58, 0.28);
  border-radius: 6px;
}

.center-reticle {
  position: fixed;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.reticle-dot {
  display: block;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: rgba(245, 239, 230, 0.72);
  box-shadow: 0 0 0 1.5px rgba(21, 18, 15, 0.55);
  transition: transform 140ms ease, background-color 140ms ease;
}

.reticle-dot.focused {
  transform: scale(1.45);
  background: #f3d58b;
}

.hud-bottom-left {
  position: absolute;
  bottom: 18px;
  left: 18px;
  display: flex;
  flex-wrap: wrap;
  gap: 3px;
  padding: 4px;
  border-radius: 6px;
  max-width: 388px;
  pointer-events: auto;
}

.vista-btn {
  border: none;
  background: transparent;
  color: rgba(245, 239, 230, 0.82);
  font-size: 0.7rem;
  font-weight: 500;
  padding: 4px 8px;
  border-radius: 4px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, color 140ms ease;
}

.vista-btn:hover {
  background: rgba(212, 162, 58, 0.2);
  color: #f5efe6;
}

.hud-bottom-center {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 6px;
  background: rgba(21, 18, 15, 0.76);
  border: 1px solid rgba(245, 239, 230, 0.14);
  font-size: 0.71rem;
  color: rgba(245, 239, 230, 0.88);
  white-space: nowrap;
}

.hud-bottom-right {
  position: absolute;
  bottom: 18px;
  right: 18px;
  pointer-events: auto;
}

@media (max-width: 1360px) {
  .hud-bottom-center {
    display: none;
  }
}

@media (max-width: 1280px) {
  .hud-photo-text,
  .hud-gallery-text,
  .hud-cine-text,
  .hud-audio-text {
    display: none;
  }
  .hud-photo-btn,
  .hud-gallery-btn,
  .hud-cine-btn,
  .hud-audio-btn {
    padding: 0 8px !important;
  }
}

@media (max-width: 720px) {
  .hud-top-left {
    top: 12px;
    left: 12px;
    padding: 8px 10px;
    max-width: calc(100vw - 208px);
  }
  .hud-top-right {
    top: 12px;
    right: 12px;
    gap: 4px;
    max-width: 182px;
    flex-wrap: wrap;
    justify-content: flex-end;
  }
  .hud-action-btn {
    display: none !important;
  }
  .hud-audio-btn,
  .hud-journal-btn,
  .hud-quests-btn,
  .hud-tour-btn,
  .hud-photo-btn,
  .hud-gallery-btn,
  .hud-cine-btn,
  .hud-icon-btn {
    padding: 0 !important;
    width: 32px !important;
    height: 32px !important;
    min-width: 32px !important;
    min-height: 32px !important;
  }
  .hud-audio-text,
  .hud-journal-text,
  .hud-quests-text,
  .hud-tour-text,
  .hud-photo-text,
  .hud-gallery-text,
  .hud-cine-text {
    display: none;
  }
  .hud-bottom-left {
    display: none;
  }
  .zone-kicker {
    flex-wrap: wrap;
    white-space: normal;
    font-size: 0.62rem;
    gap: 4px;
  }
  .zone-name {
    font-size: 1.02rem;
  }
  .zone-sub,
  .layer-legend {
    display: none;
  }
  .layer-seg-btn {
    font-size: 0.6rem;
    padding: 2px 3px;
  }
}
</style>
