import { defineStore } from 'pinia';
import { ref } from 'vue';
import {
  evaluateDayNightState,
  getKathmanduLocalHours,
} from '../environment/DayNightController';
import {
  getDefaultKathmanduSeason,
  getSeasonProfile,
} from '../environment/SeasonalController';
import { WEATHER_LABELS } from '../environment/WeatherManager';
import { ORIGIN_LAT, ORIGIN_LON, localYToElevationAsl } from '../geo/geoCoordinates';
import {
  createExploredGrid,
  getExploredPercent,
  revealExploredRadius,
} from '../geo/navigation';
import { loadStoredKeyBindings, saveKeyBindings } from '../input/InputManager';
import {
  loadStoredAudioSettings,
  resetStoredAudioSettings,
  saveAudioSettings,
  type AudioSettings,
  type AudioTelemetry,
} from '../audio/audioSettings';
import {
  DEFAULT_KEY_BINDINGS,
  type ActiveNpcPrompt,
  type ActiveWorldPrompt,
  type AppPhase,
  type BoundaryNotice,
  type EnvironmentTelemetry,
  type ExplorerSettings,
  type GeoLandmark,
  type KeyAction,
  type NpcDialogueLine,
  type PlayerTelemetry,
  type WorldInfoBoardData,
  type ZoneInfo,
} from '../types/explorer';
import { COURTYARD_Y, SPAWN_POINT } from '../world/terrainMath';

function detectCoarsePointer(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  } catch {
    return false;
  }
}

export const useExplorerStore = defineStore('explorer', () => {
  const phase = ref<AppPhase>('loading');
  const loadingProgress = ref<number>(0);
  const loadingStatus = ref<string>('Preparing 3D terrain...');
  const pointerLocked = ref<boolean>(false);
  const isFullscreen = ref<boolean>(false);
  const pauseMenuOpen = ref<boolean>(false);
  const settingsOpen = ref<boolean>(false);

  const selectedLandmark = ref<GeoLandmark | null>(null);
  const activeNpcPrompt = ref<ActiveNpcPrompt | null>(null);
  const activeNpcDialogue = ref<NpcDialogueLine | null>(null);
  const activeWorldPrompt = ref<ActiveWorldPrompt | null>(null);
  const activeInfoBoard = ref<WorldInfoBoardData | null>(null);
  const boundaryNotice = ref<BoundaryNotice | null>(null);

  const exploredGrid = createExploredGrid();
  revealExploredRadius(exploredGrid, SPAWN_POINT.x, SPAWN_POINT.z, 36);
  const exploredVersion = ref<number>(1);
  const exploredPercent = ref<number>(getExploredPercent(exploredGrid));

  const currentZone = ref<ZoneInfo>({
    id: 'courtyard-nandi',
    name: 'Pashupatinath Courtyard',
    subtitle: 'UNESCO Precinct · Western Enclosure',
    description: 'Flagstone temple courtyard anchored in the surveyed OSM complex boundary.',
    verification: 'osm-verified',
  });

  const initialKathmanduHours = getKathmanduLocalHours();
  const initialSeason = getDefaultKathmanduSeason();
  const initialDayNight = evaluateDayNightState(initialKathmanduHours, initialSeason);

  const environment = ref<EnvironmentTelemetry>({
    timeOfDayHours: initialKathmanduHours,
    formattedTime: initialDayNight.formattedTime,
    dayPhase: initialDayNight.phase,
    dayPhaseLabel: initialDayNight.phaseLabel,
    weatherType: 'clear',
    weatherLabel: WEATHER_LABELS.clear,
    season: initialSeason,
    seasonLabel: getSeasonProfile(initialSeason).label,
    rainIntensity: 0,
    wetness: 0,
    cloudCover: 0.14,
    windSpeedMps: 4.5,
    windDirectionDeg: 225,
    sunElevationDeg: initialDayNight.sunElevationDeg,
    isNight: initialDayNight.isNight,
  });

  const player = ref<PlayerTelemetry>({
    x: SPAWN_POINT.x,
    y: COURTYARD_Y,
    z: SPAWN_POINT.z,
    lat: ORIGIN_LAT,
    lon: ORIGIN_LON,
    elevationAsl: localYToElevationAsl(COURTYARD_Y),
    yaw: SPAWN_POINT.yaw,
    speed: 0,
    isSprinting: false,
    isGrounded: true,
    isCrouching: false,
    isSitting: false,
    cameraMode: 'first-person',
    gait: 'idle',
    surface: 'stone',
    slopeDeg: 0,
  });

  const initialAudio = loadStoredAudioSettings();

  const audioTelemetry = ref<AudioTelemetry>({
    unlocked: false,
    contextState: 'uninitialized',
    muted: initialAudio.audioMuted,
    spatialEnabled: initialAudio.spatialAudioEnabled,
    activeSpatialSources: 0,
    totalSpatialSources: 0,
    riverGain: 0,
    rainGain: 0,
    windGain: 0,
    birdActivity: 0,
    cricketActivity: 0,
    bellActivity: 0,
    lastFootstepSurface: null,
    lastFootstepAtMs: 0,
  });

  const settings = ref<ExplorerSettings>({
    qualityPreset: 'high',
    lightingPreset: 'afternoon',
    npcDensity: 'medium',
    cameraMode: 'first-person',
    thirdPersonDistance: 3.6,
    mouseSensitivity: 1.0,
    moveSpeed: 5.8,
    fogDensity: 0.0019,
    sunElevation: Math.max(8, Math.round(initialDayNight.sunElevationDeg)),
    shadowsEnabled: true,
    ambientAudio: !initialAudio.audioMuted,
    headBobEnabled: true,
    touchControlsEnabled: detectCoarsePointer(),
    keyBindings: loadStoredKeyBindings(),
    dayNightEnabled: true,
    timeOfDayHours: initialKathmanduHours,
    timeSpeed: 60,
    timePaused: false,
    useKathmanduTime: true,
    weatherType: 'clear',
    autoWeather: false,
    weatherIntensity: 0.78,
    cloudDensity: 0.52,
    windStrength: 0.32,
    windDirectionDeg: 225,
    season: initialSeason,
    audio: initialAudio,
  });

  function setPhase(next: AppPhase): void {
    phase.value = next;
    document.body.dataset.state = next;
  }

  function setLoading(pct: number, status: string): void {
    loadingProgress.value = Math.round(pct);
    loadingStatus.value = status;
  }

  function selectLandmark(landmark: GeoLandmark | null): void {
    selectedLandmark.value = landmark;
  }

  function clearNpcInteraction(): void {
    activeNpcPrompt.value = null;
    activeNpcDialogue.value = null;
    activeWorldPrompt.value = null;
    activeInfoBoard.value = null;
  }

  function updateKeyBinding(action: KeyAction, code: string): void {
    settings.value.keyBindings = {
      ...settings.value.keyBindings,
      [action]: code,
    };
    saveKeyBindings(settings.value.keyBindings);
  }

  function resetKeyBindings(): void {
    settings.value.keyBindings = { ...DEFAULT_KEY_BINDINGS };
    saveKeyBindings(settings.value.keyBindings);
  }

  function updateTelemetry(nextPlayer: PlayerTelemetry, nextZone: ZoneInfo): void {
    player.value = nextPlayer;
    currentZone.value = nextZone;
    if (revealExploredRadius(exploredGrid, nextPlayer.x, nextPlayer.z, 34)) {
      exploredVersion.value += 1;
      exploredPercent.value = getExploredPercent(exploredGrid);
    }
  }

  function updateEnvironment(nextEnv: EnvironmentTelemetry): void {
    environment.value = nextEnv;
    if (settings.value.dayNightEnabled && !settings.value.timePaused) {
      settings.value.timeOfDayHours = nextEnv.timeOfDayHours;
    }
    if (settings.value.autoWeather && settings.value.weatherType !== nextEnv.weatherType) {
      settings.value.weatherType = nextEnv.weatherType;
    }
  }

  function updateAudioSettings(partial: Partial<AudioSettings>): void {
    const saved = saveAudioSettings({
      ...settings.value.audio,
      ...partial,
    });
    settings.value.audio = saved;
    settings.value.ambientAudio = !saved.audioMuted;
    audioTelemetry.value.muted = saved.audioMuted;
    audioTelemetry.value.spatialEnabled = saved.spatialAudioEnabled;
  }

  function resetAudioSettings(): void {
    const defaults = resetStoredAudioSettings();
    settings.value.audio = defaults;
    settings.value.ambientAudio = !defaults.audioMuted;
    audioTelemetry.value.muted = defaults.audioMuted;
    audioTelemetry.value.spatialEnabled = defaults.spatialAudioEnabled;
  }

  function updateAudioTelemetry(nextAudio: AudioTelemetry): void {
    audioTelemetry.value = nextAudio;
  }

  return {
    phase,
    loadingProgress,
    loadingStatus,
    pointerLocked,
    isFullscreen,
    pauseMenuOpen,
    settingsOpen,
    selectedLandmark,
    activeNpcPrompt,
    activeNpcDialogue,
    activeWorldPrompt,
    activeInfoBoard,
    boundaryNotice,
    exploredGrid,
    exploredVersion,
    exploredPercent,
    currentZone,
    environment,
    audioTelemetry,
    player,
    settings,
    setPhase,
    setLoading,
    selectLandmark,
    clearNpcInteraction,
    updateKeyBinding,
    resetKeyBindings,
    updateTelemetry,
    updateEnvironment,
    updateAudioSettings,
    resetAudioSettings,
    updateAudioTelemetry,
  };
});
