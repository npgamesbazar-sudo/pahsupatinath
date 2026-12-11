import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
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
  createJournalSummary,
  loadInteractionAccessibilitySettings,
  loadStoredJournalEntries,
  recordDiscoveryInList,
  saveInteractionAccessibilitySettings,
  saveJournalEntries,
  type InteractionAccessibilitySettings,
  type UpsertDiscoveryInput,
} from '../interaction/JournalStorage';
import {
  DEFAULT_KEY_BINDINGS,
  type ActiveNpcPrompt,
  type ActiveWorldPrompt,
  type AppPhase,
  type BoundaryNotice,
  type EnvironmentTelemetry,
  type ExplorationBadge,
  type ExplorationStats,
  type ExplorerSettings,
  type GeoLandmark,
  type GuidedTourState,
  type GuidedTourStop,
  type HeritageInfoCard,
  type HistoricalLayerMode,
  type InteractionSubtitle,
  type JournalEntryRecord,
  type JournalSummary,
  type KeyAction,
  type NavigationState,
  type NpcDialogueLine,
  type PlayerTelemetry,
  type QuestNotificationItem,
  type QuestRuntimeState,
  type WorldInfoBoardData,
  type ZoneInfo,
} from '../types/explorer';
import { GUIDED_TOUR_STOPS } from '../quests/Quest';
import { QuestManager } from '../quests/QuestManager';
import { QuestProgressManager } from '../quests/QuestProgressManager';
import { QuestTracker } from '../quests/QuestTracker';
import { COURTYARD_Y, SPAWN_POINT } from '../world/terrainMath';
import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import {
  MultiplayerClient,
  type MultiplayerConnectionStatus,
} from '../multiplayer/MultiplayerClient';
import {
  ProximityVoiceController,
  type ProximityVoiceStatus,
} from '../multiplayer/ProximityVoiceController';
import type { RemotePlayerManager } from '../multiplayer/RemotePlayerManager';
import {
  sanitizeAvatarId,
  sanitizeDisplayName,
  type AvatarPresetId,
  type CoopTourState,
  type MultiplayerChatMessage,
  type PlayerTransformPayload,
  type PublicRoomSummary,
  type RoomActionAck,
  type RoomParticipant,
  type RoomStateSnapshot,
  type RoomVisibility,
} from '../multiplayer/mpTypes';
import {
  clampOpticalSettings,
  createDefaultOpticalSettings,
  type CameraOpticalSettings,
  type CompositionGuideId,
} from '../camera/CameraSettingsTypes';
import type { CinematicRuntimeSnapshot } from '../camera/AdvancedCameraController';
import type { ReplayRuntimeSnapshot } from '../three/PashupatiEngine';
import {
  clearPhotoGallery,
  deletePhotoFromGallery,
  downloadPhotoPng,
  generatePhotoThumbnail,
  listStoredPhotos,
  savePhotoToGallery,
  type CapturedPhotoRecord,
} from '../camera/PhotoGalleryStorage';

const MP_IDENTITY_STORAGE_KEY = 'pashupati.mp.identity.v1';
const CAMERA_OPTICAL_STORAGE_KEY = 'pashupati.camera.v1';

function loadStoredOpticalSettings(): CameraOpticalSettings {
  try {
    if (typeof localStorage === 'undefined') return createDefaultOpticalSettings();
    const raw = localStorage.getItem(CAMERA_OPTICAL_STORAGE_KEY);
    if (!raw) return createDefaultOpticalSettings();
    return clampOpticalSettings(JSON.parse(raw) as Partial<CameraOpticalSettings>);
  } catch {
    return createDefaultOpticalSettings();
  }
}

function saveStoredOpticalSettings(opt: CameraOpticalSettings): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(CAMERA_OPTICAL_STORAGE_KEY, JSON.stringify(opt));
    }
  } catch {
    // Ignore storage quota errors
  }
}

interface StoredMpIdentity {
  displayName: string;
  avatarId: AvatarPresetId;
}

function loadStoredMpIdentity(): StoredMpIdentity {
  try {
    if (typeof localStorage === 'undefined') {
      return { displayName: 'Pilgrim Explorer', avatarId: 'heritage-explorer' };
    }
    const raw = localStorage.getItem(MP_IDENTITY_STORAGE_KEY);
    if (!raw) return { displayName: 'Pilgrim Explorer', avatarId: 'heritage-explorer' };
    const parsed = JSON.parse(raw) as Partial<StoredMpIdentity>;
    return {
      displayName: sanitizeDisplayName(parsed.displayName),
      avatarId: sanitizeAvatarId(parsed.avatarId),
    };
  } catch {
    return { displayName: 'Pilgrim Explorer', avatarId: 'heritage-explorer' };
  }
}

function saveStoredMpIdentity(identity: StoredMpIdentity): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MP_IDENTITY_STORAGE_KEY, JSON.stringify(identity));
    }
  } catch {
    // Ignore quota errors
  }
}

export interface MultiplayerNotice {
  id: string;
  text: string;
  kind: 'info' | 'join' | 'leave' | 'bell' | 'discovery' | 'warning';
}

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
  const activeHeritageCard = ref<HeritageInfoCard | null>(null);
  const activeSubtitle = ref<InteractionSubtitle | null>(null);
  const boundaryNotice = ref<BoundaryNotice | null>(null);

  const journalOpen = ref<boolean>(false);
  const journalEntries = ref<JournalEntryRecord[]>(loadStoredJournalEntries());
  const journalSummary = computed<JournalSummary>(() =>
    createJournalSummary(journalEntries.value),
  );
  const historicalLayerMode = ref<HistoricalLayerMode>('present');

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
  const initialInteraction = loadInteractionAccessibilitySettings();

  const questProgressManager = new QuestProgressManager();
  const questManager = new QuestManager(
    questProgressManager,
    {
      onJournalLandmarkDiscover: (discovery) => recordJournalDiscovery(discovery),
    },
    journalEntries.value,
  );
  const initialQuestSnap = questManager.getSnapshot();
  const initialQuestPrefs = questManager.getPreferences();

  const questJournalOpen = ref<boolean>(false);
  const quests = ref<QuestRuntimeState[]>(initialQuestSnap.quests);
  const activeQuest = ref<QuestRuntimeState | null>(initialQuestSnap.activeQuest);
  const tourState = ref<GuidedTourState>(initialQuestSnap.tourState);
  const currentTourStop = ref<GuidedTourStop>(initialQuestSnap.currentTourStop);
  const tourStops = ref<GuidedTourStop[]>(initialQuestSnap.tourStops);
  const discoveredLandmarkIds = ref<string[]>(initialQuestSnap.discoveredLandmarkIds);
  const questBadges = ref<ExplorationBadge[]>(initialQuestSnap.badges);
  const explorationStats = ref<ExplorationStats>(initialQuestSnap.stats);
  const personalNavigationState = ref<NavigationState>(initialQuestSnap.navigation);
  const activeQuestNotification = ref<QuestNotificationItem | null>(
    initialQuestSnap.activeNotification,
  );
  let lastQuestSnapSyncMs = 0;

  // --- Phase 11 Multiplayer State ---
  const initialMpIdentity = loadStoredMpIdentity();
  const mpDisplayName = ref<string>(initialMpIdentity.displayName);
  const mpAvatarId = ref<AvatarPresetId>(initialMpIdentity.avatarId);
  const mpPlayerId = ref<string | null>(null);
  const mpStatus = ref<MultiplayerConnectionStatus>('disconnected');
  const mpOfflineReason = ref<string | null>(null);
  const mpLatencyMs = ref<number | null>(null);
  const mpDrawerOpen = ref<boolean>(false);
  const mpActiveTab = ref<'lobby' | 'room' | 'chat'>('lobby');
  const mpPublicRooms = ref<PublicRoomSummary[]>([]);
  const mpRoom = ref<RoomStateSnapshot | null>(null);
  const mpParticipants = ref<RoomParticipant[]>([]);
  const mpCoopTour = ref<CoopTourState | null>(null);
  const mpChatMessages = ref<MultiplayerChatMessage[]>([]);
  const mpUnreadChatCount = ref<number>(0);
  const mpBlockedPeerIds = ref<string[]>([]);
  const mpPeerDistances = ref<Record<string, number>>({});
  const mpNotice = ref<MultiplayerNotice | null>(null);
  const mpVoiceStatus = ref<ProximityVoiceStatus>({
    supported: false,
    joined: false,
    muted: false,
    pushToTalk: false,
    pttHeld: false,
    speaking: false,
    permissionState: 'prompt',
    errorMessage: null,
    activePeerCount: 0,
  });

  const coopTracker = new QuestTracker();
  let mpNoticeTimer: number | null = null;
  let remotePlayerManagerBridge: RemotePlayerManager | null = null;
  let remoteBellBridge: ((bellId: string, actorName?: string) => boolean) | null = null;
  let transformProviderBridge: (() => PlayerTransformPayload) | null = null;

  const isMpHost = computed(
    () => Boolean(mpRoom.value && mpPlayerId.value && mpRoom.value.hostId === mpPlayerId.value),
  );

  const isCoopTourOverlayActive = computed(() =>
    Boolean(mpRoom.value && mpCoopTour.value?.active),
  );

  const effectiveTourState = computed<GuidedTourState>(() => {
    if (isCoopTourOverlayActive.value && mpCoopTour.value) {
      return {
        active: true,
        paused: mpCoopTour.value.paused,
        currentStopIndex: mpCoopTour.value.stopIndex,
        visitedStopIds: tourState.value.visitedStopIds,
        completedTourCount: tourState.value.completedTourCount,
      };
    }
    return tourState.value;
  });

  const effectiveCurrentTourStop = computed<GuidedTourStop>(() => {
    if (isCoopTourOverlayActive.value && mpCoopTour.value) {
      return (
        GUIDED_TOUR_STOPS[mpCoopTour.value.stopIndex] ?? GUIDED_TOUR_STOPS[0]
      );
    }
    return currentTourStop.value;
  });

  const navigationState = computed<NavigationState>(() => {
    if (isCoopTourOverlayActive.value && mpCoopTour.value) {
      const stop =
        GUIDED_TOUR_STOPS[mpCoopTour.value.stopIndex] ?? GUIDED_TOUR_STOPS[0];
      return coopTracker.computeNavigationState({
        playerX: player.value.x,
        playerZ: player.value.z,
        playerYaw: player.value.yaw,
        guidanceEnabled: settings.value.navigationGuidanceEnabled,
        tourActive: true,
        currentTourStop: stop,
        activeQuest: activeQuest.value,
        selectedLandmark: selectedLandmark.value,
      });
    }
    return personalNavigationState.value;
  });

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

  // --- Phase 12 Camera, Photography, Gallery, Cinematics & Replay State ---
  const opticalSettings = ref<CameraOpticalSettings>(loadStoredOpticalSettings());
  const cameraPitchRad = ref<number>(0);
  const cameraYawRad = ref<number>(0);
  const cameraLiveFov = ref<number>(opticalSettings.value.fov);
  const isSoftwareWebGL = ref<boolean>(false);

  const photoToolbarHidden = ref<boolean>(false);
  const photoSettingsExpanded = ref<boolean>(true);
  const photoCaptureFlash = ref<boolean>(false);
  const capturedPhotoPreview = ref<CapturedPhotoRecord | null>(null);

  const galleryOpen = ref<boolean>(false);
  const galleryPhotos = ref<CapturedPhotoRecord[]>([]);
  const galleryLoading = ref<boolean>(false);

  const cinematicPanelOpen = ref<boolean>(false);
  const cinematicState = ref<CinematicRuntimeSnapshot>({
    activePresetId: null,
    activePathId: null,
    pathTitle: '',
    pathCaption: '',
    pathPaused: false,
    pathProgress01: 0,
    pathElapsedSec: 0,
    pathDurationSec: 24,
  });

  const replayState = ref<ReplayRuntimeSnapshot>({
    active: false,
    paused: false,
    speed: 1,
    progress01: 0,
    recordedDurationSec: 0,
    maxDurationSec: 30,
    angle: 'orbit',
  });

  const isCinematicPathFullscreen = computed(
    () => settings.value.cameraMode === 'cinematic' && Boolean(cinematicState.value.activePathId),
  );
  const hideExplorerHudForCamera = computed(
    () =>
      settings.value.cameraMode === 'photography' ||
      isCinematicPathFullscreen.value ||
      replayState.value.active,
  );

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
    interactionDistance: initialInteraction.interactionDistance,
    showInteractionPrompts: initialInteraction.showInteractionPrompts,
    interactionSubtitles: initialInteraction.interactionSubtitles,
    navigationGuidanceEnabled: initialQuestPrefs.navigationGuidanceEnabled,
    tourSubtitlesEnabled: initialQuestPrefs.tourSubtitlesEnabled,
  });

  function syncQuestDataset(snap: ReturnType<QuestManager['getSnapshot']>): void {
    if (typeof document === 'undefined') return;
    document.body.dataset.tourMode = String(snap.tourState.active);
    document.body.dataset.activeQuest = snap.activeQuest?.spec.id ?? '';
    document.body.dataset.questNotification = snap.activeNotification?.title ?? '';
    document.body.dataset.explorationPoints = String(snap.stats.explorationPoints);
  }

  function syncMpDataset(): void {
    if (typeof document === 'undefined') return;
    document.body.dataset.mpStatus = mpStatus.value;
    document.body.dataset.mpRoom = mpRoom.value?.id ?? '';
    document.body.dataset.mpRoomCode = mpRoom.value?.code ?? '';
    document.body.dataset.mpPeers = String(mpParticipants.value.length);
    document.body.dataset.mpHost = String(isMpHost.value);
    document.body.dataset.mpLatency =
      mpLatencyMs.value !== null ? String(mpLatencyMs.value) : '';
  }

  function pushMpNotice(text: string, kind: MultiplayerNotice['kind'] = 'info', durationMs = 3600): void {
    if (mpNoticeTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(mpNoticeTimer);
      mpNoticeTimer = null;
    }
    mpNotice.value = {
      id: `mp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text,
      kind,
    };
    if (typeof window !== 'undefined') {
      mpNoticeTimer = window.setTimeout(() => {
        mpNotice.value = null;
        mpNoticeTimer = null;
      }, durationMs);
    }
  }

  function dismissMpNotice(): void {
    if (mpNoticeTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(mpNoticeTimer);
      mpNoticeTimer = null;
    }
    mpNotice.value = null;
  }

  function refreshQuestSnapshot(): void {
    const nowMs = Date.now();
    const prevDiscoveredSet = new Set(discoveredLandmarkIds.value);
    const snap = questManager.getSnapshot(nowMs);
    quests.value = snap.quests;
    activeQuest.value = snap.activeQuest;
    tourState.value = snap.tourState;
    currentTourStop.value = snap.currentTourStop;
    discoveredLandmarkIds.value = snap.discoveredLandmarkIds;
    questBadges.value = snap.badges;
    explorationStats.value = snap.stats;
    personalNavigationState.value = snap.navigation;
    activeQuestNotification.value = snap.activeNotification;
    lastQuestSnapSyncMs = nowMs;
    syncQuestDataset(snap);

    if (mpRoom.value) {
      for (const lmId of snap.discoveredLandmarkIds) {
        if (!prevDiscoveredSet.has(lmId)) {
          const lm = PASHUPATI_LANDMARKS.find((l) => l.id === lmId);
          if (lm) {
            mpClient.emitLandmarkDiscovery(lm.id, lm.name);
          }
        }
      }
    }
  }

  syncQuestDataset(initialQuestSnap);
  syncMpDataset();

  const mpClient = new MultiplayerClient({
    onStatusChange: (status, reason) => {
      mpStatus.value = status;
      mpOfflineReason.value = reason ?? null;
      if (status === 'offline' || status === 'disconnected') {
        mpLatencyMs.value = null;
      }
      if (status === 'disconnected' || status === 'offline') {
        remotePlayerManagerBridge?.clearAll();
      }
      syncMpDataset();
    },
    onWelcome: (payload) => {
      mpPlayerId.value = payload.playerId;
      mpDisplayName.value = payload.displayName;
      mpAvatarId.value = payload.avatarId;
      mpPublicRooms.value = payload.rooms;
      mpVoice.setLocalPlayerId(payload.playerId);
      syncMpDataset();
    },
    onRoomsList: (rooms) => {
      mpPublicRooms.value = rooms;
    },
    onRoomRoster: (payload) => {
      if (!mpRoom.value || mpRoom.value.id !== payload.roomId) return;
      mpRoom.value = {
        ...mpRoom.value,
        hostId: payload.hostId,
        voiceEnabled: payload.voiceEnabled,
        participants: payload.participants,
        coopTour: payload.coopTour,
      };
      mpParticipants.value = payload.participants;
      mpCoopTour.value = payload.coopTour;
      remotePlayerManagerBridge?.updateRosterFlags(payload.participants, mpPlayerId.value);
      mpVoice.setRoomVoiceEnabled(payload.voiceEnabled);
      syncVoicePeersFromRoster();
      syncMpDataset();
    },
    onPlayerJoined: (payload) => {
      const partMap = new Map(mpParticipants.value.map((p) => [p.id, p]));
      const host = payload.participant?.isHost ?? partMap.get(payload.player.id)?.isHost ?? false;
      const speaking = payload.participant?.voiceSpeaking ?? false;
      remotePlayerManagerBridge?.upsertPlayerState(
        payload.player,
        mpPlayerId.value,
        host,
        speaking,
      );
      pushMpNotice(`${payload.player.displayName} joined the exploration room`, 'join');
    },
    onPlayerLeft: (payload) => {
      remotePlayerManagerBridge?.markPlayerLeft(payload.playerId);
      if (payload.displayName) {
        pushMpNotice(`${payload.displayName} left the room`, 'leave');
      }
    },
    onPlayerState: (state) => {
      const part = mpParticipants.value.find((p) => p.id === state.id);
      remotePlayerManagerBridge?.upsertPlayerState(
        state,
        mpPlayerId.value,
        part?.isHost ?? false,
        part?.voiceSpeaking ?? false,
      );
    },
    onChatHistory: (messages) => {
      mpChatMessages.value = messages;
      mpUnreadChatCount.value = 0;
    },
    onChatMessage: (message) => {
      if (mpBlockedPeerIds.value.includes(message.senderId)) return;
      mpChatMessages.value = [...mpChatMessages.value.slice(-79), message];
      if (!mpDrawerOpen.value || mpActiveTab.value !== 'chat') {
        if (message.kind === 'chat') {
          mpUnreadChatCount.value += 1;
        }
      }
    },
    onCoopTourState: (coopTour) => {
      const prevActive = mpCoopTour.value?.active ?? false;
      const prevIdx = mpCoopTour.value?.stopIndex ?? -1;
      mpCoopTour.value = coopTour;
      if (mpRoom.value) {
        mpRoom.value = { ...mpRoom.value, coopTour };
      }
      if (coopTour.active && (!prevActive || prevIdx !== coopTour.stopIndex)) {
        const stop = GUIDED_TOUR_STOPS[coopTour.stopIndex] ?? GUIDED_TOUR_STOPS[0];
        pushMpNotice(`Group Tour Stop ${stop.order}: ${stop.title}`, 'info');
      } else if (!coopTour.active && prevActive) {
        pushMpNotice('Host ended the shared guided tour.', 'info');
      }
    },
    onVoiceParticipant: (participant) => {
      mpParticipants.value = mpParticipants.value.map((p) =>
        p.id === participant.id ? participant : p,
      );
      remotePlayerManagerBridge?.updateRosterFlags(mpParticipants.value, mpPlayerId.value);
      syncVoicePeersFromRoster();
    },
    onBellRang: (event) => {
      if (event.actorId === mpPlayerId.value) return;
      const handled = remoteBellBridge?.(event.bellId, event.actorName) ?? false;
      if (!handled) {
        pushMpNotice(`${event.actorName} rang ${event.bellTitle}`, 'bell');
      }
    },
    onPeerDiscovery: (event) => {
      if (event.actorId === mpPlayerId.value) return;
      pushMpNotice(`${event.actorName} discovered ${event.landmarkName}`, 'discovery');
    },
    onLatencyUpdate: (rtt) => {
      mpLatencyMs.value = rtt;
      syncMpDataset();
    },
    onWebRtcOffer: (payload) => {
      void mpVoice.handleOffer(payload.fromId, payload.sdp);
    },
    onWebRtcAnswer: (payload) => {
      void mpVoice.handleAnswer(payload.fromId, payload.sdp);
    },
    onWebRtcIce: (payload) => {
      void mpVoice.handleIceCandidate(payload.fromId, payload.candidate);
    },
  });

  const mpVoice = new ProximityVoiceController(
    {
      sendOffer: (targetId, sdp) => mpClient.emitWebRtcOffer(targetId, sdp),
      sendAnswer: (targetId, sdp) => mpClient.emitWebRtcAnswer(targetId, sdp),
      sendIceCandidate: (targetId, candidate) => mpClient.emitWebRtcIce(targetId, candidate),
      sendVoiceState: (state) => mpClient.emitVoiceState(state),
    },
    (status) => {
      mpVoiceStatus.value = status;
    },
  );
  mpVoiceStatus.value = mpVoice.getStatus();

  function syncVoicePeersFromRoster(): void {
    const joinedIds = mpParticipants.value
      .filter((p) => p.voiceJoined && !mpBlockedPeerIds.value.includes(p.id))
      .map((p) => p.id);
    mpVoice.syncVoicePeers(joinedIds);
  }

  function applyJoinedRoomSnapshot(room: RoomStateSnapshot): void {
    mpRoom.value = room;
    mpParticipants.value = room.participants;
    mpCoopTour.value = room.coopTour;
    mpVoice.setRoomVoiceEnabled(room.voiceEnabled);
    remotePlayerManagerBridge?.syncFullRoster(
      room.players,
      room.participants,
      mpPlayerId.value,
    );
    syncVoicePeersFromRoster();
    syncMpDataset();

    const transform = transformProviderBridge?.();
    if (transform) {
      mpClient.maybeEmitPlayerTransform(transform, true);
    }
  }

  function setEngineMultiplayerBridge(bridge: {
    remotePlayerManager: RemotePlayerManager | null;
    triggerRemoteBell: ((bellId: string, actorName?: string) => boolean) | null;
    getTransform: (() => PlayerTransformPayload) | null;
  }): void {
    remotePlayerManagerBridge = bridge.remotePlayerManager;
    remoteBellBridge = bridge.triggerRemoteBell;
    transformProviderBridge = bridge.getTransform;
    if (mpRoom.value && remotePlayerManagerBridge) {
      remotePlayerManagerBridge.syncFullRoster(
        mpRoom.value.players,
        mpParticipants.value,
        mpPlayerId.value,
      );
    }
  }

  function connectMultiplayer(): void {
    mpClient.connect(mpDisplayName.value, mpAvatarId.value);
  }

  async function refreshMultiplayerRooms(): Promise<void> {
    const rooms = await mpClient.refreshRooms();
    if (rooms.length > 0 || mpStatus.value === 'connected') {
      mpPublicRooms.value = rooms;
    }
  }

  async function updateMultiplayerIdentity(
    rawName: string,
    avatarId: AvatarPresetId,
  ): Promise<void> {
    const cleanName = sanitizeDisplayName(rawName);
    const cleanAvatar = sanitizeAvatarId(avatarId);
    mpDisplayName.value = cleanName;
    mpAvatarId.value = cleanAvatar;
    saveStoredMpIdentity({ displayName: cleanName, avatarId: cleanAvatar });
    await mpClient.updateIdentity(cleanName, cleanAvatar);
  }

  async function createMultiplayerRoom(params: {
    name: string;
    visibility: RoomVisibility;
    maxCapacity: number;
    voiceEnabled: boolean;
  }): Promise<RoomActionAck> {
    const ack = await mpClient.createRoom({
      ...params,
      initialTransform: transformProviderBridge?.(),
    });
    if (ack.ok && ack.room) {
      if (ack.playerId) mpPlayerId.value = ack.playerId;
      applyJoinedRoomSnapshot(ack.room);
      mpActiveTab.value = 'room';
      pushMpNotice(`Created room "${ack.room.name}"`, 'join');
    }
    return ack;
  }

  async function joinMultiplayerRoom(params: {
    roomId?: string;
    code?: string;
  }): Promise<RoomActionAck> {
    const ack = await mpClient.joinRoom({
      ...params,
      initialTransform: transformProviderBridge?.(),
    });
    if (ack.ok && ack.room) {
      if (ack.playerId) mpPlayerId.value = ack.playerId;
      applyJoinedRoomSnapshot(ack.room);
      mpActiveTab.value = 'room';
      pushMpNotice(`Entered room "${ack.room.name}"`, 'join');
    }
    return ack;
  }

  async function leaveMultiplayerRoom(): Promise<void> {
    if (mpVoiceStatus.value.joined) {
      mpVoice.leaveVoice();
    }
    await mpClient.leaveRoom();
    mpRoom.value = null;
    mpParticipants.value = [];
    mpCoopTour.value = null;
    mpChatMessages.value = [];
    mpUnreadChatCount.value = 0;
    mpPeerDistances.value = {};
    remotePlayerManagerBridge?.clearAll();
    syncMpDataset();
    await refreshMultiplayerRooms();
  }

  function onLocalPlayerTransform(transform: PlayerTransformPayload, force = false): void {
    if (!mpRoom.value) return;
    mpClient.maybeEmitPlayerTransform(transform, force);
  }

  function onLocalPeerDistances(distances: Map<string, number>): void {
    mpVoice.applyDistances(distances);
    const next: Record<string, number> = {};
    for (const [id, d] of distances.entries()) {
      next[id] = Math.round(d);
    }
    mpPeerDistances.value = next;
  }

  function onLocalBellTriggered(bellId: string): void {
    if (!mpRoom.value) return;
    mpClient.emitBellRing(bellId);
  }

  async function sendMultiplayerChat(text: string): Promise<{ ok: boolean; error?: string }> {
    return mpClient.sendChat(text);
  }

  async function controlCoopTour(
    action: 'start' | 'pause' | 'resume' | 'next' | 'prev' | 'set-stop' | 'stop',
    stopIndex?: number,
  ): Promise<{ ok: boolean; error?: string }> {
    return mpClient.controlCoopTour(action, stopIndex);
  }

  async function toggleRoomVoice(enabled: boolean): Promise<{ ok: boolean; error?: string }> {
    return mpClient.toggleRoomVoice(enabled);
  }

  async function joinVoiceChat(): Promise<boolean> {
    return mpVoice.joinVoice();
  }

  function leaveVoiceChat(): void {
    mpVoice.leaveVoice();
  }

  function toggleVoiceMute(): boolean {
    return mpVoice.toggleMute();
  }

  function setVoicePushToTalk(enabled: boolean): void {
    mpVoice.setPushToTalk(enabled);
  }

  function setVoicePttHeld(held: boolean): void {
    mpVoice.setPttHeld(held);
  }

  function toggleBlockPeer(peerId: string): void {
    if (peerId === mpPlayerId.value) return;
    const set = new Set(mpBlockedPeerIds.value);
    if (set.has(peerId)) {
      set.delete(peerId);
    } else {
      set.add(peerId);
    }
    const next = Array.from(set);
    mpBlockedPeerIds.value = next;
    mpVoice.setBlockedPeerIds(next);
    syncVoicePeersFromRoster();
  }

  function openMultiplayerDrawer(tab?: 'lobby' | 'room' | 'chat'): void {
    if (tab) {
      mpActiveTab.value = tab;
    } else {
      mpActiveTab.value = mpRoom.value ? 'room' : 'lobby';
    }
    if (mpActiveTab.value === 'chat') {
      mpUnreadChatCount.value = 0;
    }
    mpDrawerOpen.value = true;
    void refreshMultiplayerRooms();
  }

  function setMpTab(tab: 'lobby' | 'room' | 'chat'): void {
    mpActiveTab.value = tab;
    if (tab === 'chat') {
      mpUnreadChatCount.value = 0;
    }
  }

  function disposeMultiplayer(): void {
    dismissMpNotice();
    mpVoice.dispose();
    mpClient.disconnect();
    remotePlayerManagerBridge = null;
    remoteBellBridge = null;
    transformProviderBridge = null;
  }

  function setPhase(next: AppPhase): void {
    phase.value = next;
    document.body.dataset.state = next;
  }

  function setHistoricalLayerMode(next: HistoricalLayerMode): void {
    historicalLayerMode.value = next;
    document.body.dataset.historicalLayer = next;
  }

  function setLoading(pct: number, status: string): void {
    loadingProgress.value = Math.round(pct);
    loadingStatus.value = status;
  }

  function selectLandmark(landmark: GeoLandmark | null): void {
    selectedLandmark.value = landmark;
    questManager.setSelectedLandmark(landmark);
    refreshQuestSnapshot();
  }

  function clearNpcInteraction(): void {
    activeNpcPrompt.value = null;
    activeNpcDialogue.value = null;
    activeWorldPrompt.value = null;
    activeInfoBoard.value = null;
    activeHeritageCard.value = null;
    activeSubtitle.value = null;
  }

  function recordJournalDiscovery(input: UpsertDiscoveryInput): boolean {
    const res = recordDiscoveryInList(journalEntries.value, input);
    journalEntries.value = res.next;
    saveJournalEntries(res.next);
    return res.isNewDiscovery;
  }

  function openJournalEntryCard(entry: JournalEntryRecord): void {
    if (entry.card) {
      activeHeritageCard.value = entry.card;
      journalOpen.value = false;
    }
  }

  function resetJournal(): void {
    journalEntries.value = [];
    saveJournalEntries([]);
  }

  function updateInteractionAccessibility(partial: Partial<InteractionAccessibilitySettings>): void {
    const saved = saveInteractionAccessibilitySettings({
      interactionDistance: partial.interactionDistance ?? settings.value.interactionDistance,
      showInteractionPrompts:
        partial.showInteractionPrompts ?? settings.value.showInteractionPrompts,
      interactionSubtitles: partial.interactionSubtitles ?? settings.value.interactionSubtitles,
    });
    settings.value.interactionDistance = saved.interactionDistance;
    settings.value.showInteractionPrompts = saved.showInteractionPrompts;
    settings.value.interactionSubtitles = saved.interactionSubtitles;
  }

  function setSubtitle(subtitle: InteractionSubtitle | null): void {
    activeSubtitle.value = subtitle;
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

    const questChanged = questManager.onPlayerStep(
      nextPlayer.x,
      nextPlayer.z,
      nextPlayer.yaw,
      nextZone.id,
      phase.value === 'playing',
    );
    const nowMs = Date.now();
    if (questChanged || nowMs - lastQuestSnapSyncMs > 120) {
      refreshQuestSnapshot();
    }
  }

  function notifyQuestInteraction(interactableId: string): boolean {
    const changed = questManager.onInteractObject(interactableId, phase.value === 'playing');
    refreshQuestSnapshot();
    return changed;
  }

  function notifyQuestCardRead(cardId: string): boolean {
    const changed = questManager.onReadHeritageCard(cardId, phase.value === 'playing');
    refreshQuestSnapshot();
    return changed;
  }

  function selectQuest(questId: string | null): boolean {
    const ok = questManager.selectActiveQuest(questId);
    refreshQuestSnapshot();
    return ok;
  }

  function startTour(stopIndex = 0): GuidedTourStop {
    const stop = questManager.startGuidedTour(stopIndex);
    refreshQuestSnapshot();
    return stop;
  }

  function pauseTour(): void {
    questManager.pauseGuidedTour();
    refreshQuestSnapshot();
  }

  function resumeTour(): void {
    questManager.resumeGuidedTour();
    refreshQuestSnapshot();
  }

  function togglePauseTour(): boolean {
    const paused = questManager.togglePauseGuidedTour();
    refreshQuestSnapshot();
    return paused;
  }

  function exitTour(): void {
    questManager.exitGuidedTour();
    refreshQuestSnapshot();
  }

  function nextTourStop(): GuidedTourStop {
    const stop = questManager.nextTourStop();
    refreshQuestSnapshot();
    return stop;
  }

  function prevTourStop(): GuidedTourStop {
    const stop = questManager.prevTourStop();
    refreshQuestSnapshot();
    return stop;
  }

  function jumpToTourStop(index: number): GuidedTourStop {
    const stop = questManager.setTourStopIndex(index);
    refreshQuestSnapshot();
    return stop;
  }

  function toggleNavigationGuidance(explicit?: boolean): void {
    const next = explicit ?? !settings.value.navigationGuidanceEnabled;
    settings.value.navigationGuidanceEnabled = next;
    questManager.setNavigationGuidanceEnabled(next);
    refreshQuestSnapshot();
  }

  function setTourSubtitlesEnabled(enabled: boolean): void {
    settings.value.tourSubtitlesEnabled = enabled;
    questManager.setTourSubtitlesEnabled(enabled);
    refreshQuestSnapshot();
  }

  function dismissQuestNotification(): void {
    questManager.dismissActiveNotification();
    refreshQuestSnapshot();
  }

  function resetQuestProgress(): void {
    questManager.resetProgress();
    refreshQuestSnapshot();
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

  function updateOpticalSettings(partial: Partial<CameraOpticalSettings>): CameraOpticalSettings {
    const next = clampOpticalSettings({
      ...opticalSettings.value,
      ...partial,
    });
    opticalSettings.value = next;
    saveStoredOpticalSettings(next);
    return next;
  }

  function resetOpticalSettings(): CameraOpticalSettings {
    const next = createDefaultOpticalSettings();
    opticalSettings.value = next;
    saveStoredOpticalSettings(next);
    return next;
  }

  function cycleCompositionGuide(): CompositionGuideId {
    const order: CompositionGuideId[] = ['thirds', 'golden', 'crosshair', 'safe-frame', 'none'];
    const idx = order.indexOf(opticalSettings.value.compositionGuide);
    const next = order[(idx + 1) % order.length];
    updateOpticalSettings({
      compositionGuide: next,
      showCompositionGrid: next !== 'none',
    });
    return next;
  }

  function updateCameraTelemetry(pitchRad: number, yawRad: number, fov: number): void {
    cameraPitchRad.value = pitchRad;
    cameraYawRad.value = yawRad;
    cameraLiveFov.value = fov;
  }

  function updateCinematicState(next: CinematicRuntimeSnapshot): void {
    cinematicState.value = { ...next };
  }

  function updateReplayState(next: ReplayRuntimeSnapshot): void {
    replayState.value = { ...next };
  }

  async function refreshGallery(): Promise<void> {
    galleryLoading.value = true;
    try {
      galleryPhotos.value = await listStoredPhotos();
    } finally {
      galleryLoading.value = false;
    }
  }

  async function createCapturedRecord(raw: {
    dataUrl: string;
    width: number;
    height: number;
    locationName: string;
    locationSubtitle: string;
    modeLabel: string;
    fov: number;
    exposure: number;
    apertureFStop: number;
    timeLabel: string;
    weatherLabel: string;
  }): Promise<CapturedPhotoRecord> {
    const thumbnailUrl = await generatePhotoThumbnail(raw.dataUrl, 360);
    return {
      id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      dataUrl: raw.dataUrl,
      thumbnailUrl,
      createdAtIso: new Date().toISOString(),
      locationName: raw.locationName,
      locationSubtitle: raw.locationSubtitle,
      modeLabel: raw.modeLabel,
      width: raw.width,
      height: raw.height,
      fov: raw.fov,
      exposure: raw.exposure,
      apertureFStop: raw.apertureFStop,
      timeLabel: raw.timeLabel,
      weatherLabel: raw.weatherLabel,
    };
  }

  async function savePhotoRecordToGallery(record: CapturedPhotoRecord): Promise<void> {
    galleryPhotos.value = await savePhotoToGallery(record);
  }

  async function deletePhotoFromStore(id: string): Promise<void> {
    galleryPhotos.value = await deletePhotoFromGallery(id);
  }

  async function clearAllGalleryPhotos(): Promise<void> {
    galleryPhotos.value = await clearPhotoGallery();
  }

  function downloadCapturedPhoto(record: CapturedPhotoRecord): void {
    downloadPhotoPng(record);
  }

  void refreshGallery();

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
    activeHeritageCard,
    activeSubtitle,
    boundaryNotice,
    journalOpen,
    journalEntries,
    journalSummary,
    historicalLayerMode,
    questJournalOpen,
    quests,
    activeQuest,
    tourState,
    currentTourStop,
    effectiveTourState,
    effectiveCurrentTourStop,
    isCoopTourOverlayActive,
    tourStops,
    discoveredLandmarkIds,
    questBadges,
    explorationStats,
    navigationState,
    activeQuestNotification,
    exploredGrid,
    exploredVersion,
    exploredPercent,
    currentZone,
    environment,
    audioTelemetry,
    player,
    settings,
    mpDisplayName,
    mpAvatarId,
    mpPlayerId,
    mpStatus,
    mpOfflineReason,
    mpLatencyMs,
    mpDrawerOpen,
    mpActiveTab,
    mpPublicRooms,
    mpRoom,
    mpParticipants,
    mpCoopTour,
    mpChatMessages,
    mpUnreadChatCount,
    mpBlockedPeerIds,
    mpPeerDistances,
    mpNotice,
    mpVoiceStatus,
    isMpHost,
    setPhase,
    setHistoricalLayerMode,
    setLoading,
    selectLandmark,
    clearNpcInteraction,
    recordJournalDiscovery,
    openJournalEntryCard,
    resetJournal,
    updateInteractionAccessibility,
    setSubtitle,
    updateKeyBinding,
    resetKeyBindings,
    updateTelemetry,
    notifyQuestInteraction,
    notifyQuestCardRead,
    selectQuest,
    startTour,
    pauseTour,
    resumeTour,
    togglePauseTour,
    exitTour,
    nextTourStop,
    prevTourStop,
    jumpToTourStop,
    toggleNavigationGuidance,
    setTourSubtitlesEnabled,
    dismissQuestNotification,
    resetQuestProgress,
    refreshQuestSnapshot,
    updateEnvironment,
    updateAudioSettings,
    resetAudioSettings,
    updateAudioTelemetry,
    setEngineMultiplayerBridge,
    connectMultiplayer,
    refreshMultiplayerRooms,
    updateMultiplayerIdentity,
    createMultiplayerRoom,
    joinMultiplayerRoom,
    leaveMultiplayerRoom,
    onLocalPlayerTransform,
    onLocalPeerDistances,
    onLocalBellTriggered,
    sendMultiplayerChat,
    controlCoopTour,
    toggleRoomVoice,
    joinVoiceChat,
    leaveVoiceChat,
    toggleVoiceMute,
    setVoicePushToTalk,
    setVoicePttHeld,
    toggleBlockPeer,
    openMultiplayerDrawer,
    setMpTab,
    dismissMpNotice,
    disposeMultiplayer,
    opticalSettings,
    cameraPitchRad,
    cameraYawRad,
    cameraLiveFov,
    isSoftwareWebGL,
    photoToolbarHidden,
    photoSettingsExpanded,
    photoCaptureFlash,
    capturedPhotoPreview,
    galleryOpen,
    galleryPhotos,
    galleryLoading,
    cinematicPanelOpen,
    cinematicState,
    replayState,
    isCinematicPathFullscreen,
    hideExplorerHudForCamera,
    updateOpticalSettings,
    resetOpticalSettings,
    cycleCompositionGuide,
    updateCameraTelemetry,
    updateCinematicState,
    updateReplayState,
    refreshGallery,
    createCapturedRecord,
    savePhotoRecordToGallery,
    deletePhotoFromStore,
    clearAllGalleryPhotos,
    downloadCapturedPhoto,
  };
});
