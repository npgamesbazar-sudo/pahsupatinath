<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { formatClockHours, getKathmanduLocalHours } from '../environment/DayNightController';
import { getSeasonProfile, SEASON_PROFILES } from '../environment/SeasonalController';
import { formatKeyCodeLabel, KEY_ACTION_LABELS } from '../input/InputManager';
import { useExplorerStore } from '../stores/explorerStore';
import { CAMERA_MODE_LABELS } from '../camera/CameraSettingsTypes';
import { GRAPHICS_PRESET_CONFIGS, LIGHTING_PRESETS } from '../three/graphicsPresets';
import type {
  CameraMode,
  GraphicsQuality,
  KeyAction,
  LightingPreset,
  NpcDensity,
  SeasonType,
  WeatherType,
} from '../types/explorer';

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void;
  (e: 'resume'): void;
  (e: 'return-title'): void;
  (e: 'settings-changed'): void;
}>();

const store = useExplorerStore();

const activeTab = ref<'environment' | 'audio' | 'atmosphere' | 'controls'>('environment');
const capturingAction = ref<KeyAction | null>(null);
const confirmResetQuests = ref(false);

const qualityOptions: Array<{ id: GraphicsQuality; label: string }> = [
  { id: 'low', label: GRAPHICS_PRESET_CONFIGS.low.label },
  { id: 'medium', label: GRAPHICS_PRESET_CONFIGS.medium.label },
  { id: 'high', label: GRAPHICS_PRESET_CONFIGS.high.label },
  { id: 'ultra', label: GRAPHICS_PRESET_CONFIGS.ultra.label },
];

const lightingOptions: Array<{ id: Exclude<LightingPreset, 'custom'>; label: string }> = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
];

const crowdOptions: Array<{ id: NpcDensity; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
];

const cameraOptions: Array<{ id: CameraMode; label: string }> = [
  { id: 'first-person', label: 'First-Person' },
  { id: 'third-person', label: 'Third-Person' },
  { id: 'free', label: 'Free Cam' },
];

const timeJumpOptions = computed<Array<{ id: string; label: string; hours: number }>>(() => {
  const halfSpan = getSeasonProfile(store.settings.season).daylightHalfSpanHours;
  const solarNoon = 12.13;
  const sunrise = solarNoon - halfSpan;
  const sunset = solarNoon + halfSpan;
  return [
    { id: 'dawn', label: 'Dawn', hours: Number((sunrise - 0.35).toFixed(2)) },
    { id: 'sunrise', label: 'Sunrise', hours: Number((sunrise + 0.18).toFixed(2)) },
    { id: 'noon', label: 'Noon', hours: solarNoon },
    { id: 'golden', label: 'Golden', hours: Number((sunset - 0.65).toFixed(2)) },
    { id: 'sunset', label: 'Sunset', hours: Number((sunset - 0.1).toFixed(2)) },
    { id: 'night', label: 'Night', hours: 22.0 },
  ];
});

const timeSpeedOptions: Array<{ value: number; label: string }> = [
  { value: 1, label: '1×' },
  { value: 10, label: '10×' },
  { value: 60, label: '60×' },
  { value: 120, label: '120×' },
];

const weatherOptions: Array<{ id: WeatherType; label: string }> = [
  { id: 'clear', label: 'Clear' },
  { id: 'cloudy', label: 'Cloudy' },
  { id: 'rain', label: 'Rain' },
  { id: 'mist', label: 'Mist' },
  { id: 'fog', label: 'Dense Fog' },
  { id: 'storm', label: 'Storm' },
];

const seasonOptions: Array<{ id: SeasonType; label: string }> = [
  { id: 'spring', label: SEASON_PROFILES.spring.label },
  { id: 'summer', label: SEASON_PROFILES.summer.label },
  { id: 'monsoon', label: SEASON_PROFILES.monsoon.label },
  { id: 'autumn', label: SEASON_PROFILES.autumn.label },
  { id: 'winter', label: SEASON_PROFILES.winter.label },
];

const formattedTimeLabel = computed(() => formatClockHours(store.settings.timeOfDayHours));

function selectQuality(preset: GraphicsQuality) {
  store.settings.qualityPreset = preset;
  emit('settings-changed');
}

function selectLighting(preset: Exclude<LightingPreset, 'custom'>) {
  const params = LIGHTING_PRESETS[preset];
  store.settings.lightingPreset = preset;
  store.settings.sunElevation = params.sunElevation;
  store.settings.fogDensity = params.fogDensity;
  store.settings.useKathmanduTime = false;
  store.settings.timeOfDayHours = preset === 'morning' ? 7.1 : 14.25;
  emit('settings-changed');
}

function selectCrowdDensity(density: NpcDensity) {
  store.settings.npcDensity = density;
  emit('settings-changed');
}

function selectCameraMode(mode: CameraMode) {
  store.settings.cameraMode = mode;
  emit('settings-changed');
}

function onCustomAtmosphereChange() {
  store.settings.lightingPreset = 'custom';
  emit('settings-changed');
}

function jumpToTime(hours: number) {
  store.settings.useKathmanduTime = false;
  store.settings.dayNightEnabled = true;
  store.settings.timeOfDayHours = hours;
  emit('settings-changed');
}

function onTimeSliderChange() {
  store.settings.useKathmanduTime = false;
  store.settings.dayNightEnabled = true;
  emit('settings-changed');
}

function syncKathmanduNow() {
  store.settings.useKathmanduTime = true;
  store.settings.dayNightEnabled = true;
  store.settings.timePaused = false;
  store.settings.timeOfDayHours = getKathmanduLocalHours();
  emit('settings-changed');
}

function selectTimeSpeed(speed: number) {
  store.settings.useKathmanduTime = false;
  store.settings.timeSpeed = speed;
  emit('settings-changed');
}

function selectWeather(weather: WeatherType) {
  store.settings.autoWeather = false;
  store.settings.weatherType = weather;
  emit('settings-changed');
}

function selectSeason(season: SeasonType) {
  store.settings.season = season;
  emit('settings-changed');
}

function stopCapture() {
  capturingAction.value = null;
  window.removeEventListener('keydown', onCaptureKeyDown, true);
}

function onCaptureKeyDown(e: KeyboardEvent) {
  if (!capturingAction.value) return;
  e.preventDefault();
  e.stopPropagation();

  if (e.code !== 'Escape') {
    store.updateKeyBinding(capturingAction.value, e.code);
    emit('settings-changed');
  }
  stopCapture();
}

function startRebind(action: KeyAction) {
  if (capturingAction.value === action) {
    stopCapture();
    return;
  }
  stopCapture();
  capturingAction.value = action;
  window.addEventListener('keydown', onCaptureKeyDown, true);
}

function resetAllControls() {
  stopCapture();
  store.resetKeyBindings();
  store.settings.mouseSensitivity = 1.0;
  store.settings.moveSpeed = 5.8;
  store.settings.thirdPersonDistance = 3.6;
  store.updateInteractionAccessibility({
    interactionDistance: 3.6,
    showInteractionPrompts: true,
    interactionSubtitles: true,
  });
  emit('settings-changed');
}

function onInteractionAccessibilityChange() {
  store.updateInteractionAccessibility({
    interactionDistance: store.settings.interactionDistance,
    showInteractionPrompts: store.settings.showInteractionPrompts,
    interactionSubtitles: store.settings.interactionSubtitles,
  });
  emit('settings-changed');
}

function onNavigationGuidanceToggle(val: boolean | null) {
  store.toggleNavigationGuidance(Boolean(val));
}

function onTourSubtitlesToggle(val: boolean | null) {
  store.setTourSubtitlesEnabled(Boolean(val));
}

function handleResetQuestProgress() {
  if (!confirmResetQuests.value) {
    confirmResetQuests.value = true;
    return;
  }
  store.resetQuestProgress();
  confirmResetQuests.value = false;
}

function onAudioFieldChange() {
  store.updateAudioSettings({ ...store.settings.audio });
  emit('settings-changed');
}

function resetAudioSettings() {
  store.resetAudioSettings();
  emit('settings-changed');
}

function onLegacyAmbientToggle(enabled: boolean | null) {
  store.updateAudioSettings({ audioMuted: !enabled });
  emit('settings-changed');
}

function closeAndResume() {
  stopCapture();
  emit('update:modelValue', false);
  emit('resume');
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) {
      stopCapture();
      confirmResetQuests.value = false;
    }
  },
);

onBeforeUnmount(() => {
  stopCapture();
});
</script>

<template>
  <v-dialog
    :model-value="props.modelValue"
    max-width="540"
    persistent
    @update:model-value="emit('update:modelValue', $event)"
  >
    <v-card class="settings-card" rounded="md" elevation="12">
      <div class="settings-header">
        <div>
          <h2 class="settings-title font-display">Explorer Settings</h2>
          <p class="settings-sub">Time of day, weather simulation, quality &amp; controls</p>
        </div>
        <v-btn
          icon
          variant="text"
          size="small"
          aria-label="Close settings"
          @click="closeAndResume"
        >
          <v-icon icon="mdi-close" />
        </v-btn>
      </div>

      <div class="settings-tabs settings-tabs-4" role="tablist" aria-label="Settings sections">
        <button
          type="button"
          role="tab"
          class="tab-btn"
          :class="{ active: activeTab === 'environment' }"
          :aria-selected="activeTab === 'environment'"
          data-testid="tab-environment"
          @click="activeTab = 'environment'"
        >
          Time &amp; Weather
        </button>
        <button
          type="button"
          role="tab"
          class="tab-btn"
          :class="{ active: activeTab === 'audio' }"
          :aria-selected="activeTab === 'audio'"
          data-testid="tab-audio"
          @click="activeTab = 'audio'"
        >
          Audio
        </button>
        <button
          type="button"
          role="tab"
          class="tab-btn"
          :class="{ active: activeTab === 'atmosphere' }"
          :aria-selected="activeTab === 'atmosphere'"
          data-testid="tab-atmosphere"
          @click="activeTab = 'atmosphere'"
        >
          Quality &amp; Crowd
        </button>
        <button
          type="button"
          role="tab"
          class="tab-btn"
          :class="{ active: activeTab === 'controls' }"
          :aria-selected="activeTab === 'controls'"
          data-testid="tab-controls"
          @click="activeTab = 'controls'"
        >
          Controls &amp; Camera
        </button>
      </div>

      <v-divider class="border-opacity-25" />

      <div v-if="activeTab === 'environment'" class="settings-body" data-testid="environment-panel">
        <div class="setting-row">
          <div class="setting-label-row">
            <label for="tod-slider">Kathmandu Time of Day</label>
            <span class="font-mono-tabular">
              {{ formattedTimeLabel }} · {{ store.environment.dayPhaseLabel }}
            </span>
          </div>
          <v-slider
            id="tod-slider"
            v-model="store.settings.timeOfDayHours"
            :min="0"
            :max="23.95"
            :step="0.08"
            color="primary"
            hide-details
            density="compact"
            data-testid="time-slider"
            @update:model-value="onTimeSliderChange"
          />
          <div class="segmented-group segmented-6" role="group" aria-label="Quick time presets">
            <button
              v-for="opt in timeJumpOptions"
              :key="opt.id"
              type="button"
              class="seg-btn"
              :data-testid="`time-${opt.id}`"
              @click="jumpToTime(opt.hours)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label-row">
            <span>Cycle Speed</span>
            <button
              type="button"
              class="reset-link-btn"
              data-testid="sync-kathmandu-btn"
              @click="syncKathmanduNow"
            >
              Sync Live Kathmandu Clock
            </button>
          </div>
          <div class="segmented-group" role="group" aria-label="Time speed">
            <button
              v-for="opt in timeSpeedOptions"
              :key="opt.value"
              type="button"
              class="seg-btn font-mono-tabular"
              :class="{ active: !store.settings.useKathmanduTime && store.settings.timeSpeed === opt.value }"
              :data-testid="`speed-${opt.value}`"
              @click="selectTimeSpeed(opt.value)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="switch-grid">
          <v-switch
            v-model="store.settings.dayNightEnabled"
            label="Day/Night Cycle"
            color="primary"
            hide-details
            density="compact"
            @update:model-value="emit('settings-changed')"
          />
          <v-switch
            v-model="store.settings.timePaused"
            label="Pause Clock"
            color="primary"
            hide-details
            density="compact"
            data-testid="pause-time-switch"
            @update:model-value="emit('settings-changed')"
          />
        </div>

        <div class="setting-row">
          <div class="setting-label-row">
            <span>Weather Condition</span>
            <span class="font-mono-tabular">{{ store.environment.weatherLabel }}</span>
          </div>
          <div class="segmented-group segmented-3" role="group" aria-label="Weather condition">
            <button
              v-for="opt in weatherOptions"
              :key="opt.id"
              type="button"
              class="seg-btn"
              :class="{ active: store.settings.weatherType === opt.id }"
              :data-testid="`weather-${opt.id}`"
              @click="selectWeather(opt.id)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label-row">
            <span>Kathmandu Season</span>
            <span class="font-mono-tabular">{{ SEASON_PROFILES[store.settings.season].label }}</span>
          </div>
          <div class="segmented-group segmented-5" role="group" aria-label="Season">
            <button
              v-for="opt in seasonOptions"
              :key="opt.id"
              type="button"
              class="seg-btn"
              :class="{ active: store.settings.season === opt.id }"
              :data-testid="`season-${opt.id}`"
              @click="selectSeason(opt.id)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="slider-pair-grid">
          <div class="setting-row">
            <div class="setting-label-row">
              <label for="w-intensity-slider">Weather Intensity</label>
              <span class="font-mono-tabular">{{ Math.round(store.settings.weatherIntensity * 100) }}%</span>
            </div>
            <v-slider
              id="w-intensity-slider"
              v-model="store.settings.weatherIntensity"
              :min="0.2"
              :max="1.0"
              :step="0.05"
              color="primary"
              hide-details
              density="compact"
              @update:model-value="emit('settings-changed')"
            />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="cloud-slider">Cloud Cover</label>
              <span class="font-mono-tabular">{{ Math.round(store.settings.cloudDensity * 100) }}%</span>
            </div>
            <v-slider
              id="cloud-slider"
              v-model="store.settings.cloudDensity"
              :min="0"
              :max="1"
              :step="0.05"
              color="primary"
              hide-details
              density="compact"
              @update:model-value="emit('settings-changed')"
            />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="wind-str-slider">Wind Speed</label>
              <span class="font-mono-tabular">{{ store.environment.windSpeedMps.toFixed(1) }} m/s</span>
            </div>
            <v-slider
              id="wind-str-slider"
              v-model="store.settings.windStrength"
              :min="0"
              :max="1"
              :step="0.05"
              color="primary"
              hide-details
              density="compact"
              @update:model-value="emit('settings-changed')"
            />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="wind-dir-slider">Wind Direction</label>
              <span class="font-mono-tabular">{{ Math.round(store.settings.windDirectionDeg) }}°</span>
            </div>
            <v-slider
              id="wind-dir-slider"
              v-model="store.settings.windDirectionDeg"
              :min="0"
              :max="355"
              :step="5"
              color="primary"
              hide-details
              density="compact"
              @update:model-value="emit('settings-changed')"
            />
          </div>
        </div>

        <v-switch
          v-model="store.settings.autoWeather"
          label="Automatic Seasonal Weather Transitions"
          color="primary"
          hide-details
          density="compact"
          @update:model-value="emit('settings-changed')"
        />
      </div>

      <div v-else-if="activeTab === 'audio'" class="settings-body" data-testid="audio-panel">
        <div class="setting-row">
          <div class="setting-label-row">
            <label for="audio-master-slider">Master Volume</label>
            <span class="font-mono-tabular">{{ Math.round(store.settings.audio.masterVolume * 100) }}%</span>
          </div>
          <v-slider
            id="audio-master-slider"
            v-model="store.settings.audio.masterVolume"
            :min="0"
            :max="1"
            :step="0.02"
            color="primary"
            hide-details
            density="compact"
            data-testid="audio-master-slider"
            @update:model-value="onAudioFieldChange"
          />
        </div>

        <div class="slider-pair-grid">
          <div class="setting-row">
            <div class="setting-label-row">
              <label for="audio-env-slider">Environmental Mix</label>
              <span class="font-mono-tabular">{{ Math.round(store.settings.audio.environmentalVolume * 100) }}%</span>
            </div>
            <v-slider
              id="audio-env-slider"
              v-model="store.settings.audio.environmentalVolume"
              :min="0"
              :max="1"
              :step="0.02"
              color="primary"
              hide-details
              density="compact"
              data-testid="audio-env-slider"
              @update:model-value="onAudioFieldChange"
            />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="audio-footsteps-slider">Footsteps</label>
              <span class="font-mono-tabular">{{ Math.round(store.settings.audio.footstepVolume * 100) }}%</span>
            </div>
            <v-slider
              id="audio-footsteps-slider"
              v-model="store.settings.audio.footstepVolume"
              :min="0"
              :max="1"
              :step="0.02"
              color="primary"
              hide-details
              density="compact"
              data-testid="audio-footsteps-slider"
              @update:model-value="onAudioFieldChange"
            />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="audio-river-slider">Bagmati River</label>
              <span class="font-mono-tabular">{{ Math.round(store.settings.audio.riverVolume * 100) }}%</span>
            </div>
            <v-slider
              id="audio-river-slider"
              v-model="store.settings.audio.riverVolume"
              :min="0"
              :max="1"
              :step="0.02"
              color="primary"
              hide-details
              density="compact"
              data-testid="audio-river-slider"
              @update:model-value="onAudioFieldChange"
            />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="audio-bells-slider">Temple Bells</label>
              <span class="font-mono-tabular">{{ Math.round(store.settings.audio.templeBellVolume * 100) }}%</span>
            </div>
            <v-slider
              id="audio-bells-slider"
              v-model="store.settings.audio.templeBellVolume"
              :min="0"
              :max="1"
              :step="0.02"
              color="primary"
              hide-details
              density="compact"
              data-testid="audio-bells-slider"
              @update:model-value="onAudioFieldChange"
            />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="audio-wildlife-slider">Birds &amp; Night Crickets</label>
              <span class="font-mono-tabular">{{ Math.round(store.settings.audio.wildlifeVolume * 100) }}%</span>
            </div>
            <v-slider
              id="audio-wildlife-slider"
              v-model="store.settings.audio.wildlifeVolume"
              :min="0"
              :max="1"
              :step="0.02"
              color="primary"
              hide-details
              density="compact"
              data-testid="audio-wildlife-slider"
              @update:model-value="onAudioFieldChange"
            />
          </div>

          <div class="setting-row">
            <div class="setting-label-row">
              <label for="audio-weather-slider">Rain, Wind &amp; Thunder</label>
              <span class="font-mono-tabular">{{ Math.round(store.settings.audio.weatherVolume * 100) }}%</span>
            </div>
            <v-slider
              id="audio-weather-slider"
              v-model="store.settings.audio.weatherVolume"
              :min="0"
              :max="1"
              :step="0.02"
              color="primary"
              hide-details
              density="compact"
              data-testid="audio-weather-slider"
              @update:model-value="onAudioFieldChange"
            />
          </div>
        </div>

        <div class="switch-grid">
          <v-switch
            v-model="store.settings.audio.spatialAudioEnabled"
            label="3D Spatial HRTF Audio"
            color="primary"
            hide-details
            density="compact"
            data-testid="audio-spatial-switch"
            @update:model-value="onAudioFieldChange"
          />
          <v-switch
            v-model="store.settings.audio.audioMuted"
            label="Mute All Audio"
            color="primary"
            hide-details
            density="compact"
            data-testid="audio-mute-switch"
            @update:model-value="onAudioFieldChange"
          />
        </div>

        <div class="keybind-section">
          <div class="keybind-header">
            <span class="audio-status-note">
              {{
                store.audioTelemetry.unlocked
                  ? `Active 3D emitters: ${store.audioTelemetry.activeSpatialSources} / ${store.audioTelemetry.totalSpatialSources}`
                  : 'Audio starts automatically after your first click or key press.'
              }}
            </span>
            <button
              type="button"
              class="reset-link-btn"
              data-testid="reset-audio-btn"
              @click="resetAudioSettings"
            >
              Reset Audio Settings
            </button>
          </div>
        </div>
      </div>

      <div v-else-if="activeTab === 'atmosphere'" class="settings-body">
        <div class="setting-row">
          <div class="setting-label-row">
            <span>Graphics Quality</span>
            <span class="font-mono-tabular">{{ GRAPHICS_PRESET_CONFIGS[store.settings.qualityPreset].label }}</span>
          </div>
          <div class="segmented-group" role="group" aria-label="Graphics Quality">
            <button
              v-for="opt in qualityOptions"
              :key="opt.id"
              type="button"
              class="seg-btn"
              :class="{ active: store.settings.qualityPreset === opt.id }"
              :data-testid="`quality-${opt.id}`"
              @click="selectQuality(opt.id)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label-row">
            <span>Lighting Preset</span>
            <span class="font-mono-tabular">
              {{
                store.settings.lightingPreset === 'custom'
                  ? 'Custom'
                  : LIGHTING_PRESETS[store.settings.lightingPreset].label
              }}
            </span>
          </div>
          <div class="segmented-group segmented-2" role="group" aria-label="Lighting Preset">
            <button
              v-for="opt in lightingOptions"
              :key="opt.id"
              type="button"
              class="seg-btn"
              :class="{ active: store.settings.lightingPreset === opt.id }"
              :data-testid="`lighting-${opt.id}`"
              @click="selectLighting(opt.id)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label-row">
            <span>Crowd Density</span>
            <span class="font-mono-tabular">
              {{ crowdOptions.find((o) => o.id === store.settings.npcDensity)?.label }}
            </span>
          </div>
          <div class="segmented-group segmented-3" role="group" aria-label="Crowd Density">
            <button
              v-for="opt in crowdOptions"
              :key="opt.id"
              type="button"
              class="seg-btn"
              :class="{ active: store.settings.npcDensity === opt.id }"
              :data-testid="`crowd-${opt.id}`"
              @click="selectCrowdDensity(opt.id)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label-row">
            <label for="sun-slider">Sun Elevation</label>
            <span class="font-mono-tabular">{{ Math.round(store.settings.sunElevation) }}°</span>
          </div>
          <v-slider
            id="sun-slider"
            v-model="store.settings.sunElevation"
            :min="8"
            :max="65"
            :step="1"
            color="primary"
            hide-details
            density="compact"
            @update:model-value="onCustomAtmosphereChange"
          />
        </div>

        <div class="setting-row">
          <div class="setting-label-row">
            <label for="fog-slider">Atmospheric Fog</label>
            <span class="font-mono-tabular">{{ (store.settings.fogDensity * 1000).toFixed(1) }}</span>
          </div>
          <v-slider
            id="fog-slider"
            v-model="store.settings.fogDensity"
            :min="0.0005"
            :max="0.015"
            :step="0.0005"
            color="primary"
            hide-details
            density="compact"
            @update:model-value="onCustomAtmosphereChange"
          />
        </div>

        <div class="switch-grid">
          <v-switch
            v-model="store.settings.shadowsEnabled"
            label="Sun Shadows"
            color="primary"
            hide-details
            density="compact"
            @update:model-value="emit('settings-changed')"
          />
          <v-switch
            v-model="store.settings.headBobEnabled"
            label="Camera Head Bob"
            color="primary"
            hide-details
            density="compact"
            @update:model-value="emit('settings-changed')"
          />
          <v-switch
            v-model="store.settings.ambientAudio"
            label="River &amp; Temple Audio"
            color="primary"
            hide-details
            density="compact"
            @update:model-value="onLegacyAmbientToggle"
          />
        </div>
      </div>

      <div v-else class="settings-body" data-testid="controls-panel">
        <div class="setting-row">
          <div class="setting-label-row">
            <span>Camera Perspective</span>
            <span class="font-mono-tabular">
              {{ CAMERA_MODE_LABELS[store.settings.cameraMode] }}
            </span>
          </div>
          <div class="segmented-group segmented-3" role="group" aria-label="Camera Perspective">
            <button
              v-for="opt in cameraOptions"
              :key="opt.id"
              type="button"
              class="seg-btn"
              :class="{ active: store.settings.cameraMode === opt.id }"
              :data-testid="`cam-${opt.id}`"
              @click="selectCameraMode(opt.id)"
            >
              {{ opt.label }}
            </button>
          </div>
        </div>

        <div class="setting-row">
          <div class="setting-label-row">
            <label for="tp-dist-slider">Third-Person Camera Distance</label>
            <span class="font-mono-tabular">{{ store.settings.thirdPersonDistance.toFixed(1) }} m</span>
          </div>
          <v-slider
            id="tp-dist-slider"
            v-model="store.settings.thirdPersonDistance"
            :min="2.2"
            :max="6.5"
            :step="0.2"
            color="primary"
            hide-details
            density="compact"
            @update:model-value="emit('settings-changed')"
          />
        </div>

        <div class="setting-row">
          <div class="setting-label-row">
            <label for="sens-slider">Mouse &amp; Touch Look Sensitivity</label>
            <span class="font-mono-tabular">{{ store.settings.mouseSensitivity.toFixed(1) }}×</span>
          </div>
          <v-slider
            id="sens-slider"
            v-model="store.settings.mouseSensitivity"
            :min="0.3"
            :max="2.5"
            :step="0.1"
            color="primary"
            hide-details
            density="compact"
            @update:model-value="emit('settings-changed')"
          />
        </div>

        <div class="setting-row">
          <div class="setting-label-row">
            <label for="speed-slider">Movement Pace</label>
            <span class="font-mono-tabular">{{ store.settings.moveSpeed.toFixed(1) }} m/s</span>
          </div>
          <v-slider
            id="speed-slider"
            v-model="store.settings.moveSpeed"
            :min="3.0"
            :max="9.0"
            :step="0.2"
            color="primary"
            hide-details
            density="compact"
            @update:model-value="emit('settings-changed')"
          />
        </div>

        <div class="switch-grid">
          <v-switch
            v-model="store.settings.touchControlsEnabled"
            label="On-Screen Mobile Touch Controls"
            color="primary"
            hide-details
            density="compact"
            data-testid="touch-controls-switch"
            @update:model-value="emit('settings-changed')"
          />
          <v-switch
            :model-value="store.opticalSettings.cameraShakeEnabled"
            label="Contextual Camera Shake"
            color="primary"
            hide-details
            density="compact"
            @update:model-value="store.updateOpticalSettings({ cameraShakeEnabled: Boolean($event) }); emit('settings-changed')"
          />
        </div>

        <div class="keybind-section">
          <div class="setting-row">
            <div class="setting-label-row">
              <label for="interact-dist-slider">Interaction Reach Distance</label>
              <span class="font-mono-tabular" data-testid="interact-dist-value">
                {{ store.settings.interactionDistance.toFixed(1) }} m
              </span>
            </div>
            <v-slider
              id="interact-dist-slider"
              v-model="store.settings.interactionDistance"
              :min="2.0"
              :max="6.0"
              :step="0.2"
              color="primary"
              hide-details
              density="compact"
              data-testid="interact-dist-slider"
              @update:model-value="onInteractionAccessibilityChange"
            />
          </div>

          <div class="switch-grid">
            <v-switch
              v-model="store.settings.showInteractionPrompts"
              label="Show Interaction Prompts"
              color="primary"
              hide-details
              density="compact"
              data-testid="interaction-prompts-switch"
              @update:model-value="onInteractionAccessibilityChange"
            />
            <v-switch
              v-model="store.settings.interactionSubtitles"
              label="Audio &amp; Action Subtitles"
              color="primary"
              hide-details
              density="compact"
              data-testid="interaction-subtitles-switch"
              @update:model-value="onInteractionAccessibilityChange"
            />
            <v-switch
              v-model="store.settings.navigationGuidanceEnabled"
              label="GPS Navigation Guidance"
              color="primary"
              hide-details
              density="compact"
              data-testid="gps-guidance-switch"
              @update:model-value="onNavigationGuidanceToggle"
            />
            <v-switch
              v-model="store.settings.tourSubtitlesEnabled"
              label="Educational Tour Subtitles"
              color="primary"
              hide-details
              density="compact"
              data-testid="tour-subtitles-switch"
              @update:model-value="onTourSubtitlesToggle"
            />
          </div>

          <div class="quest-reset-row">
            <span class="interaction-guide-note">
              Press
              <strong class="font-mono-tabular">{{ formatKeyCodeLabel(store.settings.keyBindings.interact) }}</strong>
              to interact,
              <strong class="font-mono-tabular">{{ formatKeyCodeLabel(store.settings.keyBindings.toggleQuests) }}</strong>
              for Quests,
              <strong class="font-mono-tabular">{{ formatKeyCodeLabel(store.settings.keyBindings.toggleTourMode) }}</strong>
              for Guided Tour, and
              <strong class="font-mono-tabular">{{ formatKeyCodeLabel(store.settings.keyBindings.openJournal) }}</strong>
              for your Journal.
            </span>
            <button
              type="button"
              class="reset-link-btn"
              data-testid="reset-quests-btn"
              @click="handleResetQuestProgress"
            >
              {{ confirmResetQuests ? 'Confirm Reset Quests?' : 'Reset Quest Progress' }}
            </button>
          </div>
        </div>

        <div class="keybind-section">
          <div class="keybind-header">
            <span>Keyboard Bindings</span>
            <button
              type="button"
              class="reset-link-btn"
              data-testid="reset-controls-btn"
              @click="resetAllControls"
            >
              Reset Defaults
            </button>
          </div>
          <div class="keybind-grid">
            <div v-for="item in KEY_ACTION_LABELS" :key="item.action" class="keybind-row">
              <span class="keybind-label">{{ item.label }}</span>
              <button
                type="button"
                class="keybind-btn font-mono-tabular"
                :class="{ capturing: capturingAction === item.action }"
                :data-testid="`rebind-${item.action}`"
                @click="startRebind(item.action)"
              >
                {{
                  capturingAction === item.action
                    ? 'Press Key...'
                    : formatKeyCodeLabel(store.settings.keyBindings[item.action])
                }}
              </button>
            </div>
          </div>
        </div>
      </div>

      <v-divider class="border-opacity-25" />

      <div class="settings-footer">
        <v-btn
          variant="text"
          color="rgba(245, 239, 230, 0.78)"
          class="footer-btn"
          @click="emit('return-title')"
        >
          Title Screen
        </v-btn>
        <v-btn
          color="primary"
          variant="flat"
          class="footer-btn"
          @click="closeAndResume"
        >
          {{ store.phase === 'title' ? 'Done' : 'Resume Exploring' }}
        </v-btn>
      </div>
    </v-card>
  </v-dialog>
</template>

<style scoped>
.settings-card {
  background: #1d1915 !important;
  border: 1px solid rgba(212, 162, 58, 0.28);
  color: #f5efe6;
}

.settings-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 16px 22px 10px;
}

.settings-title {
  margin: 0;
  font-size: 1.6rem;
  font-weight: 600;
  line-height: 1.1;
}

.settings-sub {
  margin: 4px 0 0;
  font-size: 0.8rem;
  color: rgba(245, 239, 230, 0.65);
}

.settings-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  padding: 0 22px 12px;
}

.settings-tabs-4 {
  grid-template-columns: repeat(4, 1fr);
}

.tab-btn {
  border: 1px solid rgba(245, 239, 230, 0.14);
  background: rgba(15, 12, 9, 0.5);
  color: rgba(245, 239, 230, 0.74);
  border-radius: 6px;
  padding: 7px 10px;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;
}

.tab-btn.active {
  background: rgba(212, 162, 58, 0.2);
  border-color: rgba(212, 162, 58, 0.68);
  color: #f3d58b;
}

.settings-body {
  padding: 14px 22px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  max-height: 68vh;
  overflow-y: auto;
}

.setting-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.setting-label-row {
  display: flex;
  justify-content: space-between;
  font-size: 0.84rem;
  color: rgba(245, 239, 230, 0.9);
}

.segmented-group {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  background: rgba(15, 12, 9, 0.55);
  border: 1px solid rgba(245, 239, 230, 0.12);
  border-radius: 6px;
  padding: 3px;
}

.segmented-2 {
  grid-template-columns: repeat(2, 1fr);
}

.segmented-3 {
  grid-template-columns: repeat(3, 1fr);
}

.segmented-5 {
  grid-template-columns: repeat(5, 1fr);
}

.segmented-6 {
  grid-template-columns: repeat(6, 1fr);
}

.slider-pair-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 14px;
}

.seg-btn {
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 6px 8px;
  font-size: 0.78rem;
  font-weight: 600;
  color: rgba(245, 239, 230, 0.72);
  background: transparent;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.seg-btn:hover {
  color: #f5efe6;
  background: rgba(212, 162, 58, 0.1);
}

.seg-btn.active {
  background: rgba(212, 162, 58, 0.22);
  border-color: rgba(212, 162, 58, 0.65);
  color: #f3d58b;
}

.switch-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-top: 2px;
}

.keybind-section {
  margin-top: 4px;
  border-top: 1px solid rgba(245, 239, 230, 0.12);
  padding-top: 10px;
}

.keybind-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  font-size: 0.84rem;
  color: rgba(245, 239, 230, 0.92);
}

.reset-link-btn {
  border: none;
  background: transparent;
  color: #d4a23a;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
}

.reset-link-btn:hover {
  text-decoration: underline;
}

.keybind-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 12px;
}

.keybind-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 0.78rem;
}

.keybind-label {
  color: rgba(245, 239, 230, 0.76);
}

.keybind-btn {
  min-width: 72px;
  padding: 4px 8px;
  border-radius: 4px;
  border: 1px solid rgba(245, 239, 230, 0.22);
  background: rgba(15, 12, 9, 0.65);
  color: #f5efe6;
  font-size: 0.74rem;
  font-weight: 600;
  cursor: pointer;
  text-align: center;
}

.keybind-btn:hover {
  border-color: rgba(212, 162, 58, 0.65);
}

.keybind-btn.capturing {
  border-color: #d4a23a;
  background: rgba(212, 162, 58, 0.24);
  color: #f3d58b;
}

.settings-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 22px;
}

.footer-btn {
  text-transform: none;
  font-weight: 600;
}

.audio-status-note {
  font-size: 0.76rem;
  color: rgba(245, 239, 230, 0.7);
}

.interaction-guide-note {
  margin: 8px 0 0;
  font-size: 0.75rem;
  line-height: 1.45;
  color: rgba(245, 239, 230, 0.72);
}

.interaction-guide-note strong {
  color: #f3d58b;
}

.quest-reset-row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}

@media (max-width: 540px) {
  .keybind-grid,
  .slider-pair-grid {
    grid-template-columns: 1fr;
  }
  .segmented-6,
  .segmented-5 {
    grid-template-columns: repeat(3, 1fr);
  }
  .settings-tabs-4 {
    grid-template-columns: 1fr 1fr;
  }
}
</style>

