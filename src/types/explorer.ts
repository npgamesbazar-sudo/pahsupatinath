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

export type CameraMode = 'first-person' | 'third-person';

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
  | 'interact'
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
  interact: 'KeyE',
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

export interface ActiveWorldPrompt {
  kind: 'npc' | 'gate' | 'board' | 'bench';
  id: string;
  title: string;
  subtitle: string;
  actionLabel: string;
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
