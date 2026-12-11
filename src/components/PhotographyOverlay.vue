<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  CAPTURE_RESOLUTION_OPTIONS,
  verticalFovToFocalLengthMm,
  type CompositionGuideId,
} from '../camera/CameraSettingsTypes';
import { useExplorerStore } from '../stores/explorerStore';
import { GRAPHICS_PRESET_CONFIGS } from '../three/graphicsPresets';
import type { GraphicsQuality } from '../types/explorer';

const emit = defineEmits<{
  (e: 'capture'): void;
  (e: 'exit-photo'): void;
  (e: 'optical-changed'): void;
  (e: 'quality-changed'): void;
  (e: 'save-preview'): void;
  (e: 'download-preview'): void;
  (e: 'discard-preview'): void;
  (e: 'open-gallery'): void;
}>();

const store = useExplorerStore();
const savedFeedback = ref(false);

const guideOptions: Array<{ id: CompositionGuideId; label: string }> = [
  { id: 'thirds', label: 'Thirds' },
  { id: 'golden', label: 'Golden' },
  { id: 'crosshair', label: 'Center' },
  { id: 'safe-frame', label: 'Safe' },
  { id: 'none', label: 'Off' },
];

const qualityOptions: Array<{ id: GraphicsQuality; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Med' },
  { id: 'high', label: 'High' },
  { id: 'ultra', label: 'Ultra' },
];

const focalMm = computed(() => {
  const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const h = typeof window !== 'undefined' ? window.innerHeight : 720;
  return verticalFovToFocalLengthMm(store.opticalSettings.fov, w / Math.max(1, h));
});

const evDisplay = computed(() => {
  const ev = Math.log2(Math.max(0.25, store.opticalSettings.exposureBias));
  return `${ev >= 0 ? '+' : ''}${ev.toFixed(1)} EV`;
});

const horizonOffsetPct = computed(() => {
  // Maps pitch (-1.35 .. +1.35 rad) cleanly to vertical viewfinder %
  const pct = 50 + (store.cameraPitchRad / 1.2) * 34;
  return Math.max(10, Math.min(90, pct));
});

const horizonPitchDeg = computed(() => Math.round((store.cameraPitchRad * 180) / Math.PI));

const sensitiveEtiquetteNote = computed(() => {
  const zid = store.currentZone.id;
  if (zid === 'aryaghat') {
    return 'Aryaghat Visitor Etiquette: Keep respectful distance from active cremation platforms south of the bridge.';
  }
  if (zid === 'main-temple' || zid === 'courtyard-nandi' || zid === 'guhyeshwari') {
    return 'Sanctuary Etiquette: Living sacred courtyard — honor Garbhagriha doorway boundaries and fellow devotees.';
  }
  return '';
});

function patchOptical(partial: Parameters<typeof store.updateOpticalSettings>[0]) {
  store.updateOpticalSettings(partial);
  emit('optical-changed');
}

function selectGuide(id: CompositionGuideId) {
  patchOptical({
    compositionGuide: id,
    showCompositionGrid: id !== 'none',
  });
}

function selectQuality(q: GraphicsQuality) {
  store.settings.qualityPreset = q;
  emit('quality-changed');
}

function onResetOptics() {
  store.resetOpticalSettings();
  emit('optical-changed');
}

function onSavePreview() {
  savedFeedback.value = true;
  emit('save-preview');
  window.setTimeout(() => {
    savedFeedback.value = false;
  }, 1800);
}
</script>

<template>
  <div
    v-if="store.settings.cameraMode === 'photography'"
    class="photo-mode-root"
    data-testid="photo-overlay"
  >
    <!-- Shutter Flash Feedback -->
    <div v-if="store.photoCaptureFlash" class="shutter-flash" aria-hidden="true" />

    <!-- Viewfinder Composition Guides (pointer-events: none) -->
    <svg
      class="viewfinder-svg"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      data-testid="composition-guides-svg"
    >
      <!-- Rule of Thirds -->
      <g
        v-if="store.opticalSettings.showCompositionGrid && store.opticalSettings.compositionGuide === 'thirds'"
        stroke="rgba(243, 213, 139, 0.42)"
        stroke-width="0.16"
      >
        <line x1="33.33" y1="0" x2="33.33" y2="100" />
        <line x1="66.66" y1="0" x2="66.66" y2="100" />
        <line x1="0" y1="33.33" x2="100" y2="33.33" />
        <line x1="0" y1="66.66" x2="100" y2="66.66" />
      </g>

      <!-- Golden Ratio -->
      <g
        v-else-if="store.opticalSettings.showCompositionGrid && store.opticalSettings.compositionGuide === 'golden'"
        stroke="rgba(243, 213, 139, 0.44)"
        stroke-width="0.16"
      >
        <line x1="38.2" y1="0" x2="38.2" y2="100" />
        <line x1="61.8" y1="0" x2="61.8" y2="100" />
        <line x1="0" y1="38.2" x2="100" y2="38.2" />
        <line x1="0" y1="61.8" x2="100" y2="61.8" />
      </g>

      <!-- Center Crosshair -->
      <g
        v-else-if="store.opticalSettings.showCompositionGrid && store.opticalSettings.compositionGuide === 'crosshair'"
        stroke="rgba(243, 213, 139, 0.58)"
        stroke-width="0.2"
      >
        <line x1="47.5" y1="50" x2="52.5" y2="50" />
        <line x1="50" y1="46" x2="50" y2="54" />
        <circle cx="50" cy="50" r="1.4" fill="none" />
      </g>

      <!-- Safe Frame Brackets -->
      <g
        v-if="store.opticalSettings.showSafeFrame || store.opticalSettings.compositionGuide === 'safe-frame'"
        stroke="rgba(245, 239, 230, 0.48)"
        stroke-width="0.22"
        fill="none"
      >
        <polyline points="7,12 7,7 12,7" />
        <polyline points="88,7 93,7 93,12" />
        <polyline points="7,88 7,93 12,93" />
        <polyline points="88,93 93,93 93,88" />
      </g>

      <!-- Dynamic Pitch Horizon Reference -->
      <g
        v-if="store.opticalSettings.showHorizonGuide"
        stroke="rgba(245, 239, 230, 0.46)"
        stroke-width="0.18"
      >
        <line x1="38" :y1="horizonOffsetPct" x2="46.5" :y2="horizonOffsetPct" />
        <line x1="53.5" :y1="horizonOffsetPct" x2="62" :y2="horizonOffsetPct" />
        <circle cx="50" :cy="horizonOffsetPct" r="0.45" fill="rgba(243, 213, 139, 0.72)" stroke="none" />
      </g>
    </svg>

    <!-- Minimal Reveal Button when Toolbar Hidden (H) -->
    <button
      v-if="store.photoToolbarHidden"
      type="button"
      class="restore-ui-btn font-mono-tabular"
      data-testid="photo-show-ui-btn"
      @click="store.photoToolbarHidden = false"
    >
      Show Controls [H]
    </button>

    <!-- Full Photography HUD when Toolbar Visible -->
    <template v-else>
      <!-- Top Viewfinder Status & Quick Bar -->
      <header class="vf-top-bar">
        <div class="vf-readout font-mono-tabular">
          <span class="vf-badge">PHOTOGRAPHY</span>
          <span>{{ focalMm }}mm ({{ Math.round(store.opticalSettings.fov) }}°)</span>
          <span aria-hidden="true">·</span>
          <span>{{ evDisplay }}</span>
          <span aria-hidden="true">·</span>
          <span>f/{{ store.opticalSettings.apertureFStop.toFixed(1) }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ horizonPitchDeg >= 0 ? `+${horizonPitchDeg}` : horizonPitchDeg }}° Pitch</span>
        </div>

        <div class="vf-top-actions">
          <button
            type="button"
            class="vf-btn"
            data-testid="photo-settings-toggle"
            @click="store.photoSettingsExpanded = !store.photoSettingsExpanded"
          >
            {{ store.photoSettingsExpanded ? 'Collapse Optics' : 'Optics Panel' }}
          </button>

          <button
            type="button"
            class="vf-btn"
            data-testid="photo-hide-ui-btn"
            title="Hide Photography Interface [H]"
            @click="store.photoToolbarHidden = true"
          >
            Hide UI [H]
          </button>

          <button
            type="button"
            class="vf-btn"
            data-testid="photo-gallery-btn"
            @click="emit('open-gallery')"
          >
            Gallery ({{ store.galleryPhotos.length }})
          </button>

          <button
            type="button"
            class="vf-btn vf-btn-exit"
            data-testid="photo-exit-btn"
            @click="emit('exit-photo')"
          >
            Exit [Esc]
          </button>
        </div>
      </header>

      <div
        v-if="sensitiveEtiquetteNote"
        class="vf-etiquette-bar font-mono-tabular"
        data-testid="photo-etiquette-banner"
      >
        {{ sensitiveEtiquetteNote }}
      </div>

      <!-- Collapsible Left Optical Controls Drawer -->
      <aside
        v-if="store.photoSettingsExpanded"
        class="vf-optics-panel"
        aria-label="Photography camera controls"
        data-testid="photo-optics-panel"
      >
        <div class="optics-head">
          <div>
            <div class="optics-kicker font-mono-tabular">{{ store.currentZone.name }}</div>
            <h3 class="optics-title font-display">Optical &amp; Framing Deck</h3>
          </div>
          <button
            type="button"
            class="optics-reset-btn"
            data-testid="photo-reset-optics-btn"
            @click="onResetOptics"
          >
            Reset
          </button>
        </div>

        <div class="optics-scroll">
          <!-- Lens FOV -->
          <div class="opt-row">
            <div class="opt-label">
              <span>Focal Length / FOV</span>
              <span class="font-mono-tabular" data-testid="photo-fov-value">
                {{ focalMm }}mm · {{ Math.round(store.opticalSettings.fov) }}°
              </span>
            </div>
            <input
              type="range"
              min="24"
              max="105"
              step="1"
              :value="store.opticalSettings.fov"
              class="opt-range"
              aria-label="Field of View"
              data-testid="photo-fov-slider"
              @input="patchOptical({ fov: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>

          <!-- Exposure -->
          <div class="opt-row">
            <div class="opt-label">
              <span>Exposure Bias</span>
              <span class="font-mono-tabular" data-testid="photo-exposure-value">
                {{ store.opticalSettings.exposureBias.toFixed(2) }}× ({{ evDisplay }})
              </span>
            </div>
            <input
              type="range"
              min="0.45"
              max="1.85"
              step="0.05"
              :value="store.opticalSettings.exposureBias"
              class="opt-range"
              aria-label="Exposure Bias"
              data-testid="photo-exposure-slider"
              @input="patchOptical({ exposureBias: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>

          <!-- Composition Guides -->
          <div class="opt-row">
            <div class="opt-label">
              <span>Composition Overlay [G]</span>
              <span class="font-mono-tabular">{{ store.opticalSettings.compositionGuide }}</span>
            </div>
            <div class="seg-row seg-5">
              <button
                v-for="g in guideOptions"
                :key="g.id"
                type="button"
                class="seg-chip"
                :class="{ active: store.opticalSettings.compositionGuide === g.id }"
                :data-testid="`guide-${g.id}`"
                @click="selectGuide(g.id)"
              >
                {{ g.label }}
              </button>
            </div>
          </div>

          <!-- Toggles Grid -->
          <div class="opt-switches">
            <label class="opt-check">
              <input
                type="checkbox"
                :checked="store.opticalSettings.showHorizonGuide"
                data-testid="photo-horizon-toggle"
                @change="patchOptical({ showHorizonGuide: ($event.target as HTMLInputElement).checked })"
              />
              <span>Horizon Level</span>
            </label>

            <label class="opt-check">
              <input
                type="checkbox"
                :checked="store.opticalSettings.freezePlayerInPhotoMode"
                data-testid="photo-freeze-toggle"
                @change="patchOptical({ freezePlayerInPhotoMode: ($event.target as HTMLInputElement).checked })"
              />
              <span>Freeze Explorer</span>
            </label>

            <label class="opt-check">
              <input
                type="checkbox"
                :checked="store.opticalSettings.includeMultiplayerInPhoto"
                @change="patchOptical({ includeMultiplayerInPhoto: ($event.target as HTMLInputElement).checked })"
              />
              <span>Show Multiplayer Peers</span>
            </label>

            <label class="opt-check">
              <input
                type="checkbox"
                :checked="store.opticalSettings.burnCompositionGuides"
                @change="patchOptical({ burnCompositionGuides: ($event.target as HTMLInputElement).checked })"
              />
              <span>Burn Guides to PNG</span>
            </label>
          </div>

          <!-- Post-FX: DOF, AO, Motion Blur, Vignette -->
          <div class="opt-section-divider">Post-Processing &amp; Optics</div>

          <div v-if="store.isSoftwareWebGL" class="swgl-note">
            Running in software WebGL mode — multi-pass DOF &amp; AO are bypassed automatically to maintain frame rate.
          </div>

          <div class="opt-switches">
            <label class="opt-check">
              <input
                type="checkbox"
                :checked="store.opticalSettings.dofEnabled"
                data-testid="photo-dof-toggle"
                @change="patchOptical({ dofEnabled: ($event.target as HTMLInputElement).checked })"
              />
              <span>Depth of Field</span>
            </label>

            <label class="opt-check">
              <input
                type="checkbox"
                :checked="store.opticalSettings.ambientOcclusionEnabled"
                data-testid="photo-ao-toggle"
                @change="patchOptical({ ambientOcclusionEnabled: ($event.target as HTMLInputElement).checked })"
              />
              <span>Ambient Occlusion</span>
            </label>

            <label class="opt-check">
              <input
                type="checkbox"
                :checked="store.opticalSettings.motionBlurEnabled"
                data-testid="photo-motion-toggle"
                @change="patchOptical({ motionBlurEnabled: ($event.target as HTMLInputElement).checked })"
              />
              <span>Motion Blur</span>
            </label>
          </div>

          <template v-if="store.opticalSettings.dofEnabled">
            <div class="opt-row">
              <div class="opt-label">
                <span>Focus Distance</span>
                <span class="font-mono-tabular">{{ store.opticalSettings.focusDistance.toFixed(1) }} m</span>
              </div>
              <input
                type="range"
                min="1.5"
                max="120"
                step="0.5"
                :value="store.opticalSettings.focusDistance"
                class="opt-range"
                aria-label="Focus Distance"
                @input="patchOptical({ focusDistance: Number(($event.target as HTMLInputElement).value) })"
              />
            </div>

            <div class="opt-row">
              <div class="opt-label">
                <span>Aperture</span>
                <span class="font-mono-tabular">f/{{ store.opticalSettings.apertureFStop.toFixed(1) }}</span>
              </div>
              <input
                type="range"
                min="1.4"
                max="16"
                step="0.2"
                :value="store.opticalSettings.apertureFStop"
                class="opt-range"
                aria-label="Aperture"
                @input="patchOptical({ apertureFStop: Number(($event.target as HTMLInputElement).value) })"
              />
            </div>
          </template>

          <div class="opt-row">
            <div class="opt-label">
              <span>Vignette</span>
              <span class="font-mono-tabular">{{ Math.round(store.opticalSettings.vignetteStrength * 100) }}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="0.7"
              step="0.02"
              :value="store.opticalSettings.vignetteStrength"
              class="opt-range"
              aria-label="Vignette Strength"
              @input="patchOptical({ vignetteStrength: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>

          <!-- Capture Resolution & Graphics Quality -->
          <div class="opt-row">
            <div class="opt-label">
              <span>Capture Resolution</span>
            </div>
            <div class="seg-row seg-4">
              <button
                v-for="res in CAPTURE_RESOLUTION_OPTIONS"
                :key="res.id"
                type="button"
                class="seg-chip font-mono-tabular"
                :class="{ active: store.opticalSettings.captureResolution === res.id }"
                :data-testid="`res-${res.id}`"
                @click="patchOptical({ captureResolution: res.id })"
              >
                {{ res.id === 'viewport' ? 'Screen' : res.id.toUpperCase() }}
              </button>
            </div>
          </div>

          <div class="opt-row">
            <div class="opt-label">
              <span>Render Quality</span>
              <span class="font-mono-tabular">{{ GRAPHICS_PRESET_CONFIGS[store.settings.qualityPreset].label }}</span>
            </div>
            <div class="seg-row seg-4">
              <button
                v-for="q in qualityOptions"
                :key="q.id"
                type="button"
                class="seg-chip"
                :class="{ active: store.settings.qualityPreset === q.id }"
                @click="selectQuality(q.id)"
              >
                {{ q.label }}
              </button>
            </div>
          </div>

          <div class="opt-row">
            <div class="opt-label">
              <span>Camera Flight Speed</span>
              <span class="font-mono-tabular">{{ store.opticalSettings.freeMoveSpeed.toFixed(0) }} m/s</span>
            </div>
            <input
              type="range"
              min="2"
              max="28"
              step="1"
              :value="store.opticalSettings.freeMoveSpeed"
              class="opt-range"
              aria-label="Camera Flight Speed"
              @input="patchOptical({ freeMoveSpeed: Number(($event.target as HTMLInputElement).value) })"
            />
          </div>
        </div>
      </aside>

      <!-- Bottom Shutter Bar -->
      <footer class="vf-bottom-bar">
        <div class="vf-hint-strip font-mono-tabular">
          <span>WASD Move</span>
          <span aria-hidden="true">·</span>
          <span>Q/E Vertical</span>
          <span aria-hidden="true">·</span>
          <span>Drag Mouse Look</span>
          <span aria-hidden="true">·</span>
          <span>Wheel Zoom</span>
          <span aria-hidden="true">·</span>
          <span>G Guide</span>
        </div>

        <button
          type="button"
          class="shutter-btn"
          data-testid="photo-capture-btn"
          @click="emit('capture')"
        >
          <span class="shutter-ring" aria-hidden="true" />
          Capture PNG [F]
        </button>
      </footer>
    </template>

    <!-- Captured Photograph Preview Modal -->
    <div
      v-if="store.capturedPhotoPreview"
      class="preview-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Captured photograph preview"
      data-testid="photo-preview-dialog"
    >
      <div class="preview-card">
        <div class="preview-header">
          <div>
            <div class="preview-kicker font-mono-tabular">
              {{ store.capturedPhotoPreview.locationName }} · {{ store.capturedPhotoPreview.modeLabel }}
            </div>
            <h3 class="preview-title font-display">Captured Frame</h3>
          </div>
          <button
            type="button"
            class="preview-close"
            aria-label="Close capture preview"
            @click="emit('discard-preview')"
          >
            ×
          </button>
        </div>

        <div class="preview-frame-wrap">
          <img
            :src="store.capturedPhotoPreview.dataUrl"
            :alt="`Photograph at ${store.capturedPhotoPreview.locationName}`"
            class="preview-img"
            data-testid="photo-preview-img"
          />
        </div>

        <div class="preview-meta font-mono-tabular">
          <span>{{ store.capturedPhotoPreview.width }}×{{ store.capturedPhotoPreview.height }} PNG</span>
          <span aria-hidden="true">·</span>
          <span>FOV {{ store.capturedPhotoPreview.fov }}°</span>
          <span aria-hidden="true">·</span>
          <span>Exp {{ store.capturedPhotoPreview.exposure }}×</span>
          <span aria-hidden="true">·</span>
          <span>f/{{ store.capturedPhotoPreview.apertureFStop.toFixed(1) }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ store.capturedPhotoPreview.timeLabel }} ({{ store.capturedPhotoPreview.weatherLabel }})</span>
        </div>

        <div class="preview-actions">
          <button
            type="button"
            class="pv-btn pv-btn-ghost"
            data-testid="preview-retake-btn"
            @click="emit('discard-preview')"
          >
            Retake
          </button>

          <div class="preview-actions-right">
            <button
              type="button"
              class="pv-btn"
              data-testid="preview-download-btn"
              @click="emit('download-preview')"
            >
              Download PNG
            </button>
            <button
              type="button"
              class="pv-btn pv-btn-primary"
              data-testid="preview-save-btn"
              @click="onSavePreview"
            >
              {{ savedFeedback ? 'Saved to Gallery' : 'Save to Gallery' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.photo-mode-root {
  position: fixed;
  inset: 0;
  z-index: 22;
  pointer-events: none;
}

.shutter-flash {
  position: fixed;
  inset: 0;
  background: rgba(255, 252, 245, 0.72);
  pointer-events: none;
  z-index: 29;
}

.viewfinder-svg {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.restore-ui-btn {
  position: fixed;
  top: 16px;
  right: 16px;
  pointer-events: auto;
  border: 1px solid rgba(212, 162, 58, 0.52);
  background: rgba(18, 15, 12, 0.88);
  color: #f3d58b;
  font-size: 0.75rem;
  font-weight: 600;
  padding: 7px 12px;
  border-radius: 6px;
  cursor: pointer;
}

.vf-top-bar {
  position: fixed;
  top: 14px;
  left: 14px;
  right: 14px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}

.vf-readout {
  pointer-events: auto;
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 6px;
  background: rgba(19, 16, 13, 0.9);
  border: 1px solid rgba(212, 162, 58, 0.36);
  color: rgba(245, 239, 230, 0.9);
  font-size: 0.72rem;
}

.vf-badge {
  color: #f3d58b;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.vf-top-actions {
  pointer-events: auto;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.vf-btn {
  border: 1px solid rgba(212, 162, 58, 0.36);
  background: rgba(19, 16, 13, 0.9);
  color: #f5efe6;
  border-radius: 6px;
  padding: 6px 11px;
  font-size: 0.74rem;
  font-weight: 600;
  cursor: pointer;
}

.vf-btn:hover {
  border-color: rgba(243, 213, 139, 0.72);
  color: #f3d58b;
}

.vf-btn-exit {
  border-color: #d4a23a;
  background: rgba(19, 16, 13, 0.94);
  color: #f3d58b;
}

.vf-btn-exit:hover {
  background: #d4a23a;
  color: #15120f;
}

.vf-etiquette-bar {
  position: fixed;
  bottom: 68px;
  left: 50%;
  transform: translateX(-50%);
  max-width: min(680px, calc(100vw - 28px));
  padding: 5px 12px;
  border-radius: 5px;
  background: rgba(24, 19, 14, 0.92);
  border: 1px solid rgba(212, 162, 58, 0.42);
  color: #f3d58b;
  font-size: 0.7rem;
  text-align: center;
  pointer-events: none;
}

.vf-optics-panel {
  position: fixed;
  top: 62px;
  left: 14px;
  width: min(312px, calc(100vw - 28px));
  max-height: calc(100vh - 150px);
  display: flex;
  flex-direction: column;
  border-radius: 8px;
  background: rgba(19, 16, 13, 0.92);
  border: 1px solid rgba(212, 162, 58, 0.34);
  color: #f5efe6;
  pointer-events: auto;
  overflow: hidden;
}

.optics-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 13px 8px;
  border-bottom: 1px solid rgba(245, 239, 230, 0.12);
}

.optics-kicker {
  font-size: 0.64rem;
  color: #d4a23a;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.optics-title {
  margin: 1px 0 0;
  font-size: 1.05rem;
  font-weight: 600;
  line-height: 1.15;
}

.optics-reset-btn {
  border: 1px solid rgba(245, 239, 230, 0.22);
  background: transparent;
  color: rgba(245, 239, 230, 0.8);
  border-radius: 4px;
  padding: 3px 8px;
  font-size: 0.7rem;
  cursor: pointer;
}

.optics-reset-btn:hover {
  border-color: #d4a23a;
  color: #f3d58b;
}

.optics-scroll {
  padding: 10px 13px 12px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  overflow-y: auto;
}

.opt-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.opt-label {
  display: flex;
  justify-content: space-between;
  font-size: 0.74rem;
  color: rgba(245, 239, 230, 0.88);
}

.opt-range {
  width: 100%;
  accent-color: #d4a23a;
  cursor: pointer;
}

.seg-row {
  display: grid;
  gap: 4px;
}

.seg-4 {
  grid-template-columns: repeat(4, 1fr);
}

.seg-5 {
  grid-template-columns: repeat(5, 1fr);
}

.seg-chip {
  border: 1px solid rgba(245, 239, 230, 0.18);
  background: rgba(12, 10, 8, 0.65);
  color: rgba(245, 239, 230, 0.76);
  border-radius: 4px;
  padding: 4px 2px;
  font-size: 0.68rem;
  font-weight: 600;
  cursor: pointer;
}

.seg-chip.active {
  background: rgba(212, 162, 58, 0.24);
  border-color: rgba(212, 162, 58, 0.75);
  color: #f3d58b;
}

.opt-switches {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 8px;
}

.opt-check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.72rem;
  color: rgba(245, 239, 230, 0.86);
  cursor: pointer;
}

.opt-check input {
  accent-color: #d4a23a;
}

.opt-section-divider {
  margin-top: 2px;
  padding-top: 7px;
  border-top: 1px solid rgba(245, 239, 230, 0.12);
  font-size: 0.66rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #d4a23a;
}

.swgl-note {
  padding: 5px 8px;
  border-radius: 4px;
  background: rgba(212, 162, 58, 0.12);
  border: 1px solid rgba(212, 162, 58, 0.34);
  font-size: 0.67rem;
  line-height: 1.35;
  color: #f3d58b;
}

.vf-bottom-bar {
  position: fixed;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 12px;
  pointer-events: none;
}

.vf-hint-strip {
  pointer-events: auto;
  display: inline-flex;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 6px;
  background: rgba(19, 16, 13, 0.9);
  border: 1px solid rgba(245, 239, 230, 0.16);
  font-size: 0.7rem;
  color: rgba(245, 239, 230, 0.85);
  white-space: nowrap;
}

.shutter-btn {
  pointer-events: auto;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 1.5px solid #f3d58b;
  background: #d4a23a;
  color: #15120f;
  border-radius: 8px;
  padding: 9px 18px;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}

.shutter-btn:hover {
  background: #e5b750;
}

.shutter-ring {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  border: 2px solid #15120f;
  background: #fffaf0;
}

.preview-backdrop {
  position: fixed;
  inset: 0;
  z-index: 32;
  background: rgba(10, 8, 6, 0.82);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  pointer-events: auto;
}

.preview-card {
  width: min(760px, 100%);
  background: #1a1612;
  border: 1px solid rgba(212, 162, 58, 0.48);
  border-radius: 8px;
  padding: 16px;
  color: #f5efe6;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.preview-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.preview-kicker {
  font-size: 0.68rem;
  color: #d4a23a;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.preview-title {
  margin: 2px 0 0;
  font-size: 1.3rem;
}

.preview-close {
  border: none;
  background: transparent;
  color: rgba(245, 239, 230, 0.72);
  font-size: 1.4rem;
  line-height: 1;
  cursor: pointer;
}

.preview-frame-wrap {
  width: 100%;
  max-height: 60vh;
  background: #0d0b09;
  border: 1px solid rgba(245, 239, 230, 0.14);
  border-radius: 6px;
  overflow: hidden;
  display: flex;
  justify-content: center;
  align-items: center;
}

.preview-img {
  max-width: 100%;
  max-height: 60vh;
  display: block;
  object-fit: contain;
}

.preview-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  font-size: 0.72rem;
  color: rgba(243, 213, 139, 0.9);
}

.preview-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding-top: 4px;
}

.preview-actions-right {
  display: flex;
  gap: 8px;
}

.pv-btn {
  border: 1px solid rgba(245, 239, 230, 0.28);
  background: rgba(15, 12, 9, 0.72);
  color: #f5efe6;
  border-radius: 6px;
  padding: 7px 14px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.pv-btn-ghost {
  color: rgba(245, 239, 230, 0.78);
}

.pv-btn-primary {
  border-color: #d4a23a;
  background: rgba(212, 162, 58, 0.28);
  color: #f3d58b;
}

@media (max-width: 820px) {
  .vf-hint-strip {
    display: none;
  }
  .vf-optics-panel {
    max-height: 46vh;
  }
}
</style>
