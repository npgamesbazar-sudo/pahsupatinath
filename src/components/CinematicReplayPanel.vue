<script setup lang="ts">
import { computed, ref } from 'vue';
import { CINEMATIC_PATHS, CINEMATIC_PRESETS } from '../camera/CameraPresets';
import type { ReplayCameraAngle } from '../camera/CameraSettingsTypes';
import { useExplorerStore } from '../stores/explorerStore';
import type { CameraMode } from '../types/explorer';

const emit = defineEmits<{
  (e: 'set-camera-mode', mode: CameraMode): void;
  (e: 'start-preset', presetId: string): void;
  (e: 'start-path', pathId: string, durationSec: number): void;
  (e: 'pause-path', paused: boolean): void;
  (e: 'replay-path'): void;
  (e: 'duration-path', durationSec: number): void;
  (e: 'exit-cinematic'): void;
  (e: 'start-replay'): void;
  (e: 'stop-replay'): void;
  (e: 'pause-replay', paused: boolean): void;
  (e: 'speed-replay', speed: number): void;
  (e: 'scrub-replay', progress01: number): void;
  (e: 'angle-replay', angle: ReplayCameraAngle): void;
  (e: 'buffer-replay', seconds: number): void;
  (e: 'capture-frame'): void;
}>();

const store = useExplorerStore();
const selectedPathDuration = ref(24);

const modeButtons: Array<{ id: CameraMode; label: string }> = [
  { id: 'first-person', label: '1P Eye' },
  { id: 'third-person', label: '3P Follow' },
  { id: 'free', label: 'Free Cam' },
  { id: 'photography', label: 'Photo Mode' },
  { id: 'cinematic', label: 'Cinematic' },
];

const replaySpeeds = [0.25, 0.5, 1, 1.5, 2];
const replayAngles: Array<{ id: ReplayCameraAngle; label: string }> = [
  { id: 'recorded', label: 'Recorded' },
  { id: 'orbit', label: 'Orbit' },
  { id: 'chase', label: 'Chase' },
  { id: 'aerial', label: 'Aerial' },
];
const bufferDurations = [15, 30, 60];

const replayCurrentTimeLabel = computed(() => {
  const cur = store.replayState.progress01 * store.replayState.recordedDurationSec;
  return `${cur.toFixed(1)}s / ${store.replayState.recordedDurationSec.toFixed(1)}s`;
});

const pathTimeLabel = computed(() => {
  return `${store.cinematicState.pathElapsedSec.toFixed(1)}s / ${store.cinematicState.pathDurationSec.toFixed(0)}s`;
});

function launchPreset(id: string) {
  store.cinematicPanelOpen = false;
  emit('start-preset', id);
}

function launchPath(id: string) {
  const spec = CINEMATIC_PATHS.find((p) => p.id === id);
  const dur = selectedPathDuration.value || spec?.defaultDurationSec || 24;
  store.cinematicPanelOpen = false;
  emit('start-path', id, dur);
}

function launchReplay() {
  store.cinematicPanelOpen = false;
  emit('start-replay');
}
</script>

<template>
  <!-- Cinematic Studio & Replay Drawer -->
  <v-dialog
    v-model="store.cinematicPanelOpen"
    max-width="700"
    data-testid="cinematic-replay-panel"
  >
    <v-card class="studio-card" rounded="md" elevation="14">
      <div class="studio-header">
        <div>
          <div class="studio-kicker font-mono-tabular">Camera Director &amp; Motion Buffer</div>
          <h2 class="studio-title font-display">Cinematics &amp; Replay Studio</h2>
        </div>
        <v-btn
          icon
          variant="text"
          size="small"
          aria-label="Close cinematics studio"
          @click="store.cinematicPanelOpen = false"
        >
          <v-icon icon="mdi-close" />
        </v-btn>
      </div>

      <v-divider class="border-opacity-25" />

      <div class="studio-body">
        <!-- Camera Modes -->
        <section class="studio-section">
          <div class="sec-head">
            <span>Camera Mode</span>
            <span class="font-mono-tabular">{{ store.settings.cameraMode }}</span>
          </div>
          <div class="mode-row">
            <button
              v-for="m in modeButtons"
              :key="m.id"
              type="button"
              class="studio-chip"
              :class="{ active: store.settings.cameraMode === m.id }"
              :data-testid="`studio-mode-${m.id}`"
              @click="
                m.id === 'cinematic'
                  ? launchPath('intro-showcase')
                  : (store.cinematicPanelOpen = false, emit('set-camera-mode', m.id))
              "
            >
              {{ m.label }}
            </button>
          </div>
        </section>

        <!-- Cinematic Landmark Presets -->
        <section class="studio-section">
          <div class="sec-head">
            <span>Cinematic Landmark Presets</span>
            <span class="sec-hint">Smooth glide + framing</span>
          </div>
          <div class="preset-grid">
            <button
              v-for="preset in CINEMATIC_PRESETS"
              :key="preset.id"
              type="button"
              class="preset-card"
              :class="{ active: store.cinematicState.activePresetId === preset.id }"
              :data-testid="`cine-preset-${preset.id}`"
              @click="launchPreset(preset.id)"
            >
              <div class="preset-label">{{ preset.label }}</div>
              <div class="preset-desc">{{ preset.description }}</div>
            </button>
          </div>
        </section>

        <!-- Cinematic Spline Paths -->
        <section class="studio-section">
          <div class="sec-head">
            <span>Cinematic Camera Paths</span>
            <span class="font-mono-tabular">Duration: {{ selectedPathDuration }}s</span>
          </div>
          <input
            v-model.number="selectedPathDuration"
            type="range"
            min="10"
            max="45"
            step="2"
            class="studio-range"
            aria-label="Cinematic path duration"
          />
          <div class="path-grid">
            <div v-for="path in CINEMATIC_PATHS" :key="path.id" class="path-card">
              <div>
                <div class="preset-label">{{ path.title }}</div>
                <div class="preset-desc">{{ path.subtitle }}</div>
              </div>
              <button
                type="button"
                class="studio-btn-gold"
                :data-testid="`cine-path-${path.id}`"
                @click="launchPath(path.id)"
              >
                Play Sequence
              </button>
            </div>
          </div>
        </section>

        <!-- Instant Replay Studio -->
        <section class="studio-section">
          <div class="sec-head">
            <span>Local Exploration Replay</span>
            <span class="font-mono-tabular">
              Buffered {{ store.replayState.recordedDurationSec.toFixed(1) }}s / {{ store.replayState.maxDurationSec }}s
            </span>
          </div>
          <div class="replay-setup-row">
            <div class="buffer-pills">
              <span class="buf-label">Buffer:</span>
              <button
                v-for="sec in bufferDurations"
                :key="sec"
                type="button"
                class="studio-chip font-mono-tabular"
                :class="{ active: store.replayState.maxDurationSec === sec }"
                @click="emit('buffer-replay', sec)"
              >
                {{ sec }}s
              </button>
            </div>

            <button
              type="button"
              class="studio-btn-gold"
              data-testid="studio-launch-replay-btn"
              @click="launchReplay"
            >
              Launch Instant Replay
            </button>
          </div>
        </section>
      </div>
    </v-card>
  </v-dialog>

  <!-- Active Cinematic Spline Playback Bar + Letterbox -->
  <div
    v-if="store.phase === 'playing' && store.isCinematicPathFullscreen"
    class="cinematic-playback-layer"
    data-testid="cinematic-playback-bar"
  >
    <div class="letterbox-bar letterbox-top" aria-hidden="true" />
    <div class="letterbox-bar letterbox-bottom" aria-hidden="true" />

    <div class="playback-bar">
      <div class="pb-info">
        <div class="pb-kicker font-mono-tabular">
          CINEMATIC PATH · {{ pathTimeLabel }}
        </div>
        <div class="pb-title font-display">{{ store.cinematicState.pathTitle }}</div>
        <div class="pb-caption">{{ store.cinematicState.pathCaption }}</div>
        <div class="pb-progress-track">
          <div
            class="pb-progress-fill"
            :style="{ width: `${Math.round(store.cinematicState.pathProgress01 * 100)}%` }"
          />
        </div>
      </div>

      <div class="pb-actions">
        <button
          type="button"
          class="pb-btn"
          data-testid="cine-pause-btn"
          @click="emit('pause-path', !store.cinematicState.pathPaused)"
        >
          {{ store.cinematicState.pathPaused ? 'Resume' : 'Pause' }}
        </button>
        <button
          type="button"
          class="pb-btn"
          data-testid="cine-replay-btn"
          @click="emit('replay-path')"
        >
          Replay
        </button>
        <button
          type="button"
          class="pb-btn"
          @click="emit('capture-frame')"
        >
          Capture
        </button>
        <button
          type="button"
          class="pb-btn pb-btn-exit"
          data-testid="cine-skip-btn"
          @click="emit('exit-cinematic')"
        >
          Skip / Exit [Esc]
        </button>
      </div>
    </div>
  </div>

  <!-- Active Landmark Preset Bar -->
  <div
    v-else-if="
      store.phase === 'playing' &&
      store.settings.cameraMode === 'cinematic' &&
      store.cinematicState.activePresetId &&
      !store.replayState.active
    "
    class="playback-bar playback-bar-compact"
    data-testid="cinematic-preset-bar"
  >
    <div>
      <div class="pb-kicker font-mono-tabular">CINEMATIC PRESET</div>
      <div class="pb-title font-display">{{ store.cinematicState.pathTitle }}</div>
    </div>
    <div class="pb-actions">
      <button type="button" class="pb-btn" @click="emit('capture-frame')">
        Capture PNG
      </button>
      <button type="button" class="pb-btn" @click="store.cinematicPanelOpen = true">
        Switch View
      </button>
      <button
        type="button"
        class="pb-btn pb-btn-exit"
        data-testid="cine-preset-exit-btn"
        @click="emit('exit-cinematic')"
      >
        Return to Player [Esc]
      </button>
    </div>
  </div>

  <!-- Active Instant Replay Playback Bar -->
  <div
    v-if="store.phase === 'playing' && store.replayState.active"
    class="playback-bar replay-bar"
    data-testid="replay-playback-bar"
  >
    <div class="replay-top">
      <div class="pb-kicker font-mono-tabular">
        INSTANT REPLAY · {{ replayCurrentTimeLabel }}
      </div>
      <div class="replay-angle-row">
        <button
          v-for="ang in replayAngles"
          :key="ang.id"
          type="button"
          class="mini-chip"
          :class="{ active: store.replayState.angle === ang.id }"
          :data-testid="`replay-angle-${ang.id}`"
          @click="emit('angle-replay', ang.id)"
        >
          {{ ang.label }}
        </button>
      </div>
    </div>

    <input
      type="range"
      min="0"
      max="1"
      step="0.005"
      :value="store.replayState.progress01"
      class="studio-range"
      aria-label="Replay timeline scrubber"
      data-testid="replay-scrubber"
      @input="emit('scrub-replay', Number(($event.target as HTMLInputElement).value))"
    />

    <div class="replay-bottom">
      <div class="pb-actions">
        <button
          type="button"
          class="pb-btn"
          data-testid="replay-play-pause-btn"
          @click="emit('pause-replay', !store.replayState.paused)"
        >
          {{ store.replayState.paused ? 'Play' : 'Pause' }}
        </button>
        <div class="speed-group">
          <button
            v-for="sp in replaySpeeds"
            :key="sp"
            type="button"
            class="mini-chip font-mono-tabular"
            :class="{ active: Math.abs(store.replayState.speed - sp) < 0.05 }"
            :data-testid="`replay-speed-${sp}`"
            @click="emit('speed-replay', sp)"
          >
            {{ sp }}×
          </button>
        </div>
      </div>

      <div class="pb-actions">
        <button type="button" class="pb-btn" @click="emit('capture-frame')">
          Capture PNG
        </button>
        <button
          type="button"
          class="pb-btn pb-btn-exit"
          data-testid="replay-exit-btn"
          @click="emit('stop-replay')"
        >
          Exit Replay [Esc]
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.studio-card {
  background: #1a1612 !important;
  border: 1px solid rgba(212, 162, 58, 0.36);
  color: #f5efe6;
}

.studio-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 15px 20px 11px;
}

.studio-kicker {
  font-size: 0.67rem;
  color: #d4a23a;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.studio-title {
  margin: 2px 0 0;
  font-size: 1.4rem;
}

.studio-body {
  padding: 14px 20px 18px;
  display: flex;
  flex-direction: column;
  gap: 15px;
  max-height: 72vh;
  overflow-y: auto;
}

.studio-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.sec-head {
  display: flex;
  justify-content: space-between;
  font-size: 0.82rem;
  font-weight: 600;
  color: #f3d58b;
}

.sec-hint {
  font-weight: 400;
  font-size: 0.74rem;
  color: rgba(245, 239, 230, 0.64);
}

.mode-row {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
}

.studio-chip,
.mini-chip {
  border: 1px solid rgba(245, 239, 230, 0.2);
  background: rgba(12, 10, 8, 0.65);
  color: rgba(245, 239, 230, 0.8);
  border-radius: 5px;
  padding: 6px 8px;
  font-size: 0.74rem;
  font-weight: 600;
  cursor: pointer;
}

.mini-chip {
  padding: 3px 8px;
  font-size: 0.69rem;
}

.studio-chip.active,
.mini-chip.active {
  border-color: rgba(212, 162, 58, 0.78);
  background: rgba(212, 162, 58, 0.22);
  color: #f3d58b;
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 8px;
}

.preset-card {
  text-align: left;
  border: 1px solid rgba(245, 239, 230, 0.16);
  background: rgba(12, 10, 8, 0.64);
  color: #f5efe6;
  border-radius: 6px;
  padding: 9px 11px;
  cursor: pointer;
}

.preset-card:hover,
.preset-card.active {
  border-color: rgba(212, 162, 58, 0.7);
  background: rgba(212, 162, 58, 0.14);
}

.preset-label {
  font-size: 0.8rem;
  font-weight: 600;
  color: #f3d58b;
}

.preset-desc {
  margin-top: 2px;
  font-size: 0.7rem;
  line-height: 1.35;
  color: rgba(245, 239, 230, 0.7);
}

.studio-range {
  width: 100%;
  accent-color: #d4a23a;
  cursor: pointer;
}

.path-grid {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.path-card,
.replay-setup-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 6px;
  background: rgba(12, 10, 8, 0.64);
  border: 1px solid rgba(245, 239, 230, 0.14);
}

.buffer-pills {
  display: flex;
  align-items: center;
  gap: 6px;
}

.buf-label {
  font-size: 0.75rem;
  color: rgba(245, 239, 230, 0.74);
}

.studio-btn-gold {
  border: 1px solid rgba(212, 162, 58, 0.72);
  background: rgba(212, 162, 58, 0.24);
  color: #f3d58b;
  border-radius: 5px;
  padding: 6px 13px;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}

.cinematic-playback-layer {
  position: fixed;
  inset: 0;
  z-index: 21;
  pointer-events: none;
}

.letterbox-bar {
  position: fixed;
  left: 0;
  right: 0;
  height: 44px;
  background: #0d0b09;
  pointer-events: none;
}

.letterbox-top {
  top: 0;
  border-bottom: 1px solid rgba(212, 162, 58, 0.2);
}

.letterbox-bottom {
  bottom: 0;
  border-top: 1px solid rgba(212, 162, 58, 0.2);
}

.playback-bar {
  position: fixed;
  bottom: 58px;
  left: 50%;
  transform: translateX(-50%);
  width: min(780px, calc(100vw - 28px));
  z-index: 23;
  pointer-events: auto;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 12px 15px;
  border-radius: 8px;
  background: rgba(19, 16, 13, 0.94);
  border: 1px solid rgba(212, 162, 58, 0.44);
  color: #f5efe6;
}

.playback-bar-compact {
  bottom: 20px;
}

.replay-bar {
  bottom: 20px;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
}

.replay-top,
.replay-bottom {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.replay-angle-row,
.speed-group,
.pb-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pb-info {
  flex: 1 1 320px;
  min-width: 0;
}

.pb-kicker {
  font-size: 0.66rem;
  color: #d4a23a;
  letter-spacing: 0.05em;
}

.pb-title {
  font-size: 1.08rem;
  font-weight: 600;
  line-height: 1.2;
}

.pb-caption {
  font-size: 0.74rem;
  color: rgba(245, 239, 230, 0.78);
  margin-top: 2px;
}

.pb-progress-track {
  margin-top: 7px;
  width: 100%;
  height: 4px;
  border-radius: 99px;
  background: rgba(245, 239, 230, 0.16);
  overflow: hidden;
}

.pb-progress-fill {
  height: 100%;
  background: #d4a23a;
  transition: width 90ms linear;
}

.pb-btn {
  border: 1px solid rgba(245, 239, 230, 0.24);
  background: rgba(12, 10, 8, 0.7);
  color: #f5efe6;
  border-radius: 5px;
  padding: 5px 11px;
  font-size: 0.73rem;
  font-weight: 600;
  cursor: pointer;
}

.pb-btn:hover {
  border-color: #d4a23a;
  color: #f3d58b;
}

.pb-btn-exit {
  border-color: rgba(212, 162, 58, 0.65);
  background: rgba(212, 162, 58, 0.2);
  color: #f3d58b;
}

@media (max-width: 640px) {
  .mode-row {
    grid-template-columns: repeat(3, 1fr);
  }
  .letterbox-bar {
    height: 24px;
  }
  .playback-bar {
    bottom: 32px;
    padding: 10px 12px;
  }
}
</style>
