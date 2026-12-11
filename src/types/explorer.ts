export type AppPhase = 'loading' | 'title' | 'playing' | 'paused';

export type VerificationStatus = 'osm-verified' | 'heritage-approx' | 'provisional';

export type LandmarkCategory =
  | 'temple'
  | 'courtyard'
  | 'ghat'
  | 'bridge'
  | 'shrine'
  | 'hill';

export interface ZoneInfo {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  verification?: VerificationStatus;
}

export interface WorldCollider {
  id: string;
  kind: 'aabb' | 'circle';
  x: number;
  z: number;
  halfW?: number;
  halfD?: number;
  rotRad?: number;
  radius?: number;
  minY?: number;
  maxY?: number;
}

export type GraphicsQuality = 'low' | 'medium' | 'high' | 'ultra';
export type LightingPreset = 'morning' | 'afternoon' | 'custom';
export type NpcDensity = 'low' | 'medium' | 'high';

export type DayPhaseId =
  | 'pre-dawn'
  | 'early-morning'
  | 'sunrise'
  | 'morning'
  | 'midday'
  | 'afternoon'
  | 'golden-hour'
  | 'sunset'
  | 'blue-hour'
  | 'night';

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'mist' | 'fog' | 'storm';

export type SeasonType = 'spring' | 'summer' | 'monsoon' | 'autumn' | 'winter';

export interface EnvironmentTelemetry {
  timeOfDayHours: number;
  formattedTime: string;
  dayPhase: DayPhaseId;
  dayPhaseLabel: string;
  weatherType: WeatherType;
  weatherLabel: string;
  season: SeasonType;
  seasonLabel: string;
  rainIntensity: number;
  wetness: number;
  cloudCover: number;
  windSpeedMps: number;
  windDirectionDeg: number;
  sunElevationDeg: number;
  isNight: boolean;
}

export type NpcRole =
  | 'local-visitor'
  | 'pilgrim'
  | 'family'
  | 'elder'
  | 'young-adult'
  | 'priest'
  | 'temple-staff'
  | 'tourist'
  | 'street-vendor';

export type NpcBehaviorState =
  | 'walking'
  | 'idle'
  | 'observing'
  | 'talking'
  | 'sitting'
  | 'greeting';

export type NpcAnimationClipName = 'idle' | 'walk' | 'look' | 'talk' | 'sit' | 'greet';

export interface NpcDialogueLine {
  speakerName: string;
  roleLabel: string;
  greeting: string;
  message: string;
  locationNote?: string;
}

export interface ActiveNpcPrompt {
  npcId: string;
  speakerName: string;
  roleLabel: string;
  distanceM: number;
}

export type CameraMode =
  | 'first-person'
  | 'third-person'
  | 'cinematic'
  | 'free'
  | 'photography';

export type MovementGait =
  | 'idle'
  | 'crouch'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'land'
  | 'sit';

export type SurfaceKind = 'stone' | 'stairs' | 'grass' | 'wood' | 'earth';

export type KeyAction =
  | 'moveForward'
  | 'moveBackward'
  | 'moveLeft'
  | 'moveRight'
  | 'sprint'
  | 'walk'
  | 'crouch'
  | 'jump'
  | 'switchCamera'
  | 'photoMode'
  | 'interact'
  | 'openJournal'
  | 'toggleQuests'
  | 'toggleTourMode'
  | 'pause';

export type KeyBindingsMap = Record<KeyAction, string>;

export const DEFAULT_KEY_BINDINGS: KeyBindingsMap = {
  moveForward: 'KeyW',
  moveBackward: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  sprint: 'ShiftLeft',
  walk: 'AltLeft',
  crouch: 'KeyC',
  jump: 'Space',
  switchCamera: 'KeyV',
  photoMode: 'KeyM',
  interact: 'KeyE',
  openJournal: 'KeyJ',
  toggleQuests: 'KeyQ',
  toggleTourMode: 'KeyT',
  pause: 'KeyP',
};

export interface TouchInputState {
  moveX: number;
  moveZ: number;
  lookDeltaYaw: number;
  lookDeltaPitch: number;
  jumpPressed: boolean;
  crouchTogglePressed: boolean;
  switchCameraPressed: boolean;
  interactPressed: boolean;
}

export type InteractableCategory =
  | 'bell'
  | 'prayer-wheel'
  | 'gate'
  | 'locked-door'
  | 'plaque'
  | 'inspect'
  | 'lamp'
  | 'bench'
  | 'viewpoint';

export type HeritageDiagramKind =
  | 'pagoda'
  | 'bell'
  | 'wheel'
  | 'nandi'
  | 'ghat'
  | 'shrine'
  | 'door';

export type JournalSectionId =
  | 'landmarks'
  | 'ritual-objects'
  | 'architecture'
  | 'viewpoints';

export type HistoricalLayerMode = 'present' | 'historical' | 'conservation';

export interface HeritageInfoCard {
  id: string;
  title: string;
  nepaliTitle?: string;
  subtitle: string;
  categoryLabel: string;
  architecturalClass?: string;
  overview: string;
  significance: string;
  documentedHistory?: string;
  traditionAndLegend?: string;
  architectureNote: string;
  materialsNote?: string;
  dimensionsNote?: string;
  elevationNote: string;
  heritageNote: string;
  sourceAttribution?: string;
  verification: VerificationStatus;
  osmRef?: string;
  diagramKind: HeritageDiagramKind;
}

export interface ActiveWorldPrompt {
  kind: InteractableCategory | 'board' | 'npc';
  id: string;
  title: string;
  subtitle: string;
  actionLabel: string;
  distanceM?: number;
  isCooldown?: boolean;
  cooldownSec?: number;
  isDiscovered?: boolean;
}

export interface InteractionSubtitle {
  id: string;
  text: string;
  tone: 'bell' | 'wheel' | 'door' | 'locked' | 'lamp' | 'journal' | 'info';
  expiresAtMs: number;
}

export interface JournalEntryRecord {
  id: string;
  section: JournalSectionId;
  category: InteractableCategory | 'zone';
  title: string;
  subtitle: string;
  discoveredAtIso: string;
  interactionCount: number;
  card?: HeritageInfoCard;
}

export interface JournalSummary {
  totalDiscoverable: number;
  discoveredCount: number;
  completionPercent: number;
  entries: JournalEntryRecord[];
}

export interface WorldInfoBoardData {
  id: string;
  title: string;
  subtitle: string;
  body: string;
  elevationNote: string;
  heritageNote: string;
}

export interface BoundaryNotice {
  id: string;
  message: string;
}

import type { AudioSettings, AudioTelemetry } from '../audio/audioSettings';

export type { AudioSettings, AudioTelemetry };

export interface ExplorerSettings {
  qualityPreset: GraphicsQuality;
  lightingPreset: LightingPreset;
  npcDensity: NpcDensity;
  cameraMode: CameraMode;
  thirdPersonDistance: number;
  mouseSensitivity: number;
  moveSpeed: number;
  fogDensity: number;
  sunElevation: number;
  shadowsEnabled: boolean;
  ambientAudio: boolean;
  headBobEnabled: boolean;
  touchControlsEnabled: boolean;
  keyBindings: KeyBindingsMap;
  // Phase 7 Dynamic Day/Night, Weather & Atmospheric Simulation
  dayNightEnabled: boolean;
  timeOfDayHours: number;
  timeSpeed: number;
  timePaused: boolean;
  useKathmanduTime: boolean;
  weatherType: WeatherType;
  autoWeather: boolean;
  weatherIntensity: number;
  cloudDensity: number;
  windStrength: number;
  windDirectionDeg: number;
  season: SeasonType;
  // Phase 8 3D Spatial Audio System
  audio: AudioSettings;
  // Phase 9 Interactive Environment & Accessibility
  interactionDistance: number;
  showInteractionPrompts: boolean;
  interactionSubtitles: boolean;
  // Phase 10 Quest, Navigation & Educational Tour Mode
  navigationGuidanceEnabled: boolean;
  tourSubtitlesEnabled: boolean;
}

export interface PlayerTelemetry {
  x: number;
  y: number;
  z: number;
  lat: number;
  lon: number;
  elevationAsl: number;
  yaw: number;
  speed: number;
  isSprinting: boolean;
  isGrounded: boolean;
  isCrouching: boolean;
  isSitting: boolean;
  cameraMode: CameraMode;
  gait: MovementGait;
  surface: SurfaceKind;
  slopeDeg: number;
}

export interface GeoLandmark {
  id: string;
  name: string;
  nepaliName?: string;
  category: LandmarkCategory;
  lat: number;
  lon: number;
  localX: number;
  localZ: number;
  elevationAsl: number;
  dimensionsM?: [number, number];
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  verification: VerificationStatus;
  osmRef?: string;
  assetRef: string;
  sourceNote: string;
  description: string;
}

export interface MinimapLandmark {
  id: string;
  label: string;
  x: number;
  z: number;
  kind: 'temple' | 'bridge' | 'shrine' | 'ghat' | 'courtyard';
  spawnYaw?: number;
}

// ============================================================================
// Phase 10 — Quest, Guided Tour & Navigation Types
// ============================================================================

export type QuestCategory = 'main-tour' | 'discovery-challenge';

export type QuestObjectiveType =
  | 'location'
  | 'interact'
  | 'read-info'
  | 'landmark-count'
  | 'zone-set';

export interface QuestObjectiveSpec {
  id: string;
  title: string;
  description: string;
  type: QuestObjectiveType;
  /** Target landmark ID (for location / distance guidance / zone check) */
  landmarkId?: string;
  /** Any of these landmark IDs or zone IDs qualify */
  anyLandmarkIds?: string[];
  /** Any of these interactable IDs qualify */
  anyInteractableIds?: string[];
  /** Required number of unique items/landmarks/zones */
  requiredCount?: number;
  /** Optional arrival threshold radius in meters for location objectives */
  arrivalRadiusM?: number;
  /** Respectful guidance / cultural tip shown while active */
  guidanceNote?: string;
}

export interface QuestSpec {
  id: string;
  category: QuestCategory;
  title: string;
  nepaliTitle?: string;
  summary: string;
  rewardPoints: number;
  rewardBadgeId?: string;
  prerequisiteQuestIds: string[];
  objectives: QuestObjectiveSpec[];
}

export interface QuestObjectiveProgress {
  objectiveId: string;
  completed: boolean;
  currentCount: number;
  targetCount: number;
  matchedIds: string[];
}

export interface QuestRuntimeState {
  spec: QuestSpec;
  status: 'locked' | 'available' | 'active' | 'completed';
  objectives: QuestObjectiveProgress[];
  currentObjectiveIndex: number;
  completedSteps: number;
  totalSteps: number;
}

export interface GuidedTourStop {
  id: string;
  order: number;
  landmarkId: string;
  title: string;
  nepaliTitle?: string;
  subtitle: string;
  architecturalNote: string;
  historicalNote: string;
  narrationSubtitle: string;
  suggestedInteractableId?: string;
  elevationAsl: number;
  verification: VerificationStatus;
  osmRef?: string;
}

export interface GuidedTourState {
  active: boolean;
  paused: boolean;
  currentStopIndex: number;
  visitedStopIds: string[];
  completedTourCount: number;
}

export interface ExplorationBadge {
  id: string;
  title: string;
  description: string;
  icon: string;
  pointsBonus: number;
  unlockedAtIso?: string;
}

export interface ExplorationStats {
  explorationPoints: number;
  distanceWalkedM: number;
  landmarksDiscoveredCount: number;
  interactablesDiscoveredCount: number;
  plaquesReadCount: number;
  questsCompletedCount: number;
  challengesCompletedCount: number;
  toursCompletedCount: number;
}

export type QuestNotificationKind =
  | 'new-objective'
  | 'objective-complete'
  | 'landmark-discovered'
  | 'quest-complete'
  | 'badge-earned';

export interface QuestNotificationItem {
  uid: string;
  kind: QuestNotificationKind;
  title: string;
  subtitle: string;
  detail?: string;
  pointsDelta?: number;
  createdAtMs: number;
  expiresAtMs: number;
}

export interface NavigationState {
  hasDestination: boolean;
  guidanceEnabled: boolean;
  source: 'tour' | 'quest' | 'landmark' | 'none';
  label: string;
  subtitle: string;
  targetX: number;
  targetZ: number;
  targetY?: number;
  distanceM: number;
  bearingDeg: number;
  cardinal: string;
  relativeYawRad: number;
  routePointsXZ: Array<[number, number]>;
  landmarkId?: string;
  interactableId?: string;
}

export interface QuestSaveData {
  version: 1;
  activeQuestId: string | null;
  completedQuestIds: string[];
  objectiveMatches: Record<string, string[]>;
  discoveredLandmarkIds: string[];
  visitedZoneIds: string[];
  readCardIds: string[];
  interactedObjectIds: string[];
  tour: {
    active: boolean;
    paused: boolean;
    currentStopIndex: number;
    visitedStopIds: string[];
    completedTourCount: number;
  };
  unlockedBadgeIds: Record<string, string>;
  stats: ExplorationStats;
  preferences: {
    navigationGuidanceEnabled: boolean;
    tourSubtitlesEnabled: boolean;
  };
}

