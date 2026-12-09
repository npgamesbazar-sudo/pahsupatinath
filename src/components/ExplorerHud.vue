<script setup lang="ts">
import { computed } from 'vue';
import { formatLatLon } from '../geo/geoCoordinates';
import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import { formatKeyCodeLabel } from '../input/InputManager';
import { useExplorerStore } from '../stores/explorerStore';
import type { GeoLandmark } from '../types/explorer';
import MinimapWidget from './MinimapWidget.vue';

const emit = defineEmits<{
  (e: 'open-pause'): void;
  (e: 'open-settings'): void;
  (e: 'toggle-fullscreen'): void;
  (e: 'toggle-camera'): void;
  (e: 'toggle-audio'): void;
  (e: 'request-look'): void;
  (e: 'teleport', landmark: GeoLandmark): void;
}>();

const store = useExplorerStore();

const audioButtonLabel = computed(() => {
  if (store.settings.audio.audioMuted) return 'Muted';
  if (!store.audioTelemetry.unlocked) return 'Enable Audio';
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
  const rawDeg = ((-store.player.yaw * 180) / Math.PI + 360) % 360;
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
    interact: formatKeyCodeLabel(kb.interact),
  };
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
    </div>

    <!-- Top-Right: Camera Toggle, Pause, Settings & Fullscreen Controls -->
    <div class="hud-top-right">
      <v-btn
        v-if="!store.pointerLocked && !store.settings.touchControlsEnabled"
        variant="flat"
        color="rgba(21, 18, 15, 0.84)"
        size="small"
        class="hud-action-btn"
        aria-label="Lock mouse to look around"
        @click="emit('request-look')"
      >
        <v-icon start icon="mdi-mouse" size="16" color="#d4a23a" />
        Click Scene to Look
      </v-btn>

      <v-btn
        variant="flat"
        color="rgba(21, 18, 15, 0.84)"
        size="small"
        class="hud-action-btn font-mono-tabular"
        aria-label="Switch camera view"
        :title="`Switch 1P / 3P (${keyHints.cam})`"
        data-testid="camera-mode-btn"
        @click="emit('toggle-camera')"
      >
        <v-icon
          start
          :icon="store.settings.cameraMode === 'third-person' ? 'mdi-human-male' : 'mdi-eye-outline'"
          size="16"
          color="#d4a23a"
        />
        {{ store.settings.cameraMode === 'third-person' ? '3P View' : '1P View' }}
      </v-btn>

      <v-btn
        variant="flat"
        color="rgba(21, 18, 15, 0.84)"
        size="small"
        class="hud-audio-btn font-mono-tabular"
        :aria-label="store.settings.audio.audioMuted ? 'Unmute spatial audio' : 'Toggle spatial audio'"
        :title="audioButtonLabel"
        data-testid="hud-audio-btn"
        @click="emit('toggle-audio')"
      >
        <v-icon
          :icon="audioIcon"
          size="18"
          :color="store.settings.audio.audioMuted ? 'rgba(245, 239, 230, 0.6)' : '#d4a23a'"
        />
        <span class="hud-audio-text">{{ audioButtonLabel }}</span>
      </v-btn>

      <v-btn
        icon
        variant="flat"
        color="rgba(21, 18, 15, 0.84)"
        size="40"
        class="hud-icon-btn"
        aria-label="Pause menu"
        title="Pause (Esc / P)"
        @click="emit('open-pause')"
      >
        <v-icon icon="mdi-pause" size="20" color="#f5efe6" />
      </v-btn>

      <v-btn
        icon
        variant="flat"
        color="rgba(21, 18, 15, 0.84)"
        size="40"
        class="hud-icon-btn"
        aria-label="Settings"
        title="Settings"
        @click="emit('open-settings')"
      >
        <v-icon icon="mdi-cog-outline" size="20" color="#f5efe6" />
      </v-btn>

      <v-btn
        icon
        variant="flat"
        color="rgba(21, 18, 15, 0.84)"
        size="40"
        class="hud-icon-btn"
        :aria-label="store.isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'"
        :title="store.isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'"
        @click="emit('toggle-fullscreen')"
      >
        <v-icon
          :icon="store.isFullscreen ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'"
          size="20"
          color="#f5efe6"
        />
      </v-btn>
    </div>

    <!-- Center Crosshair (only in first-person) -->
    <div v-if="store.player.cameraMode === 'first-person'" class="center-reticle" aria-hidden="true">
      <span class="reticle-dot" />
    </div>

    <!-- Bottom-Left: Quick Heritage Viewpoints -->
    <div
      v-if="!store.settings.touchControlsEnabled"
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
    <div v-if="!store.settings.touchControlsEnabled" class="hud-bottom-center">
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
      <span>{{ keyHints.interact }} Interact</span>
    </div>

    <!-- Bottom-Right: Interactive Geographic Map -->
    <div v-if="!store.settings.touchControlsEnabled" class="hud-bottom-right">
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
  padding: 12px 16px;
  border-radius: 6px;
  max-width: min(360px, calc(100vw - 124px));
  pointer-events: auto;
}

.zone-kicker {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 0.7rem;
  color: #d4a23a;
  letter-spacing: 0.03em;
}

.zone-name {
  margin-top: 3px;
  font-size: 1.38rem;
  font-weight: 600;
  line-height: 1.15;
  color: #f5efe6;
}

.zone-sub {
  margin-top: 2px;
  font-size: 0.75rem;
  color: rgba(245, 239, 230, 0.7);
}

.zone-env {
  margin-top: 5px;
  padding-top: 5px;
  border-top: 1px solid rgba(245, 239, 230, 0.12);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  font-size: 0.69rem;
  color: rgba(243, 213, 139, 0.92);
  letter-spacing: 0.02em;
}

.hud-top-right {
  position: absolute;
  top: 18px;
  right: 18px;
  display: flex;
  align-items: center;
  gap: 10px;
  pointer-events: auto;
}

.hud-action-btn {
  border: 1px solid rgba(212, 162, 58, 0.36);
  color: #f5efe6;
  text-transform: none;
  font-size: 0.78rem;
  letter-spacing: 0.01em;
}

.hud-audio-btn {
  min-width: 40px;
  min-height: 40px;
  border: 1px solid rgba(212, 162, 58, 0.32);
  color: #f5efe6;
  text-transform: none;
  font-size: 0.76rem;
  letter-spacing: 0.01em;
  padding: 0 11px;
  gap: 6px;
}

.hud-audio-text {
  margin-left: 5px;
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
}

.hud-bottom-left {
  position: absolute;
  bottom: 18px;
  left: 18px;
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  padding: 5px;
  border-radius: 6px;
  max-width: 480px;
  pointer-events: auto;
}

.vista-btn {
  border: none;
  background: transparent;
  color: rgba(245, 239, 230, 0.82);
  font-size: 0.72rem;
  font-weight: 500;
  padding: 5px 9px;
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
  gap: 8px;
  padding: 6px 14px;
  border-radius: 6px;
  background: rgba(21, 18, 15, 0.76);
  border: 1px solid rgba(245, 239, 230, 0.14);
  font-size: 0.74rem;
  color: rgba(245, 239, 230, 0.88);
  white-space: nowrap;
}

.hud-bottom-right {
  position: absolute;
  bottom: 18px;
  right: 18px;
  pointer-events: auto;
}

@media (max-width: 1260px) {
  .hud-bottom-center {
    display: none;
  }
}

@media (max-width: 720px) {
  .hud-top-left {
    top: 12px;
    left: 12px;
    padding: 8px 11px;
    max-width: calc(100vw - 208px);
  }
  .hud-top-right {
    top: 12px;
    right: 12px;
    gap: 6px;
  }
  .hud-action-btn {
    display: none !important;
  }
  .hud-audio-btn {
    padding: 0 !important;
    width: 40px !important;
    min-width: 40px !important;
  }
  .hud-audio-text {
    display: none;
  }
  .hud-bottom-left {
    display: none;
  }
  .zone-kicker {
    font-size: 0.64rem;
    gap: 4px;
  }
  .zone-name {
    font-size: 1.05rem;
  }
  .zone-sub {
    display: none;
  }
}
</style>
