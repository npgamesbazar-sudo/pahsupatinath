import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BASE_CAMERA_FOV,
  MAX_THIRD_PERSON_DIST,
  MIN_THIRD_PERSON_DIST,
  PlayerCameraRig,
} from '../camera/PlayerCameraRig';
import {
  AdvancedCameraController,
  type CinematicRuntimeSnapshot,
} from '../camera/AdvancedCameraController';
import {
  CAMERA_MODE_LABELS,
  clampOpticalSettings,
  computeCaptureDimensions,
  createDefaultOpticalSettings,
  type CameraOpticalSettings,
  type CaptureResolutionId,
  type ReplayCameraAngle,
} from '../camera/CameraSettingsTypes';
import { CinematicReplayBuffer } from '../camera/CinematicReplayBuffer';
import { PostProcessingPipeline } from './PostProcessingPipeline';
import { CloudController } from '../environment/CloudController';
import {
  DayNightController,
  getKathmanduLocalHours,
  type DayNightState,
} from '../environment/DayNightController';
import { FogController } from '../environment/FogController';
import { LightingController } from '../environment/LightingController';
import { RainSystem } from '../environment/RainSystem';
import {
  SeasonalController,
  getDefaultKathmanduSeason,
  getSeasonProfile,
} from '../environment/SeasonalController';
import { SkyController } from '../environment/SkyController';
import { SunController } from '../environment/SunController';
import { WeatherManager, type WeatherState } from '../environment/WeatherManager';
import { WindController, type WindState } from '../environment/WindController';
import { localToLatLon, localYToElevationAsl } from '../geo/geoCoordinates';
import { InputManager, loadStoredKeyBindings } from '../input/InputManager';
import { NPCManager, type NpcSnapshot } from '../npc/NPCManager';
import {
  createInitialPlayerPhysicsState,
  sitOnBench,
  standFromBench,
  stepPlayerPhysics,
  teleportPhysicsState,
  type PlayerPhysicsState,
} from '../physics/PlayerPhysicsController';
import { PlayerCharacterController } from '../player/PlayerCharacterController';
import type {
  ActiveNpcPrompt,
  ActiveWorldPrompt,
  AppPhase,
  BoundaryNotice,
  CameraMode,
  EnvironmentTelemetry,
  ExplorerSettings,
  LightingPreset,
  NpcDialogueLine,
  PlayerTelemetry,
  WorldCollider,
  WorldInfoBoardData,
  ZoneInfo,
} from '../types/explorer';
import {
  PAGODA_CENTER,
  SPAWN_POINT,
  buildWorldColliders,
  clamp,
  getLocationZone,
  type BoundaryBlockReason,
} from '../world/terrainMath';
import { AmbientAudioController } from '../audio/AmbientAudioController';
import { AudioManager } from '../audio/AudioManager';
import { loadStoredAudioSettings, type AudioTelemetry } from '../audio/audioSettings';
import { FootstepAudioController } from '../audio/FootstepAudioController';
import { MusicController } from '../audio/MusicController';
import { RiverAudioController } from '../audio/RiverAudioController';
import { TempleBellController } from '../audio/TempleBellController';
import { WeatherAudioController } from '../audio/WeatherAudioController';
import { WildlifeAudioController } from '../audio/WildlifeAudioController';
import {
  InteractionManager,
} from '../interaction/InteractionManager';
import {
  loadInteractionAccessibilitySettings,
  type UpsertDiscoveryInput,
} from '../interaction/JournalStorage';
import type {
  HeritageInfoCard,
  HistoricalLayerMode,
  InteractionSubtitle,
  NavigationState,
} from '../types/explorer';
import { buildPashupatiEnvironment, type PashupatiEnvironmentHandle } from './environmentBuilder';
import {
  getGraphicsPresetConfig,
  type GraphicsPresetConfig,
} from './graphicsPresets';
import { HistoricalLayerOverlay } from './historicalLayerOverlay';
import { createPashupatiMaterials, type PashupatiMaterials } from './materials';
import { PashupatiModelLoader } from './modelLoader';
import { buildPashupatiPagodaComplex } from './pagodaBuilder';
import { createProceduralTextureSet, type ProceduralTextureSet } from './proceduralTextures';
import { WorldNavigationMarker } from './WorldNavigationMarker';
import { RemotePlayerManager } from '../multiplayer/RemotePlayerManager';
import type { PlayerTransformPayload } from '../multiplayer/mpTypes';

export interface EngineCallbacks {
  onLoadProgress: (pct: number, status: string) => void;
  onReady: () => void;
  onPhaseChange: (phase: AppPhase) => void;
  onPointerLockChange: (locked: boolean) => void;
  onTelemetry: (telemetry: PlayerTelemetry, zone: ZoneInfo) => void;
  onEnvironmentTelemetry?: (env: EnvironmentTelemetry) => void;
  onAudioTelemetry?: (audio: AudioTelemetry) => void;
  onNpcPrompt?: (prompt: ActiveNpcPrompt | null) => void;
  onNpcDialogue?: (line: NpcDialogueLine | null) => void;
  onWorldPrompt?: (prompt: ActiveWorldPrompt | null) => void;
  onInfoBoard?: (board: WorldInfoBoardData | null) => void;
  onHeritageCard?: (card: HeritageInfoCard | null) => void;
  onInteractionSubtitle?: (subtitle: InteractionSubtitle | null) => void;
  onJournalDiscovery?: (discovery: UpsertDiscoveryInput) => boolean;
  onInteractExecuted?: (interactableId: string) => void;
  onBellTriggered?: (bellId: string) => void;
  onPlayerTransform?: (transform: PlayerTransformPayload, force?: boolean) => void;
  onPeerDistances?: (distances: Map<string, number>) => void;
  onBoundaryNotice?: (notice: BoundaryNotice | null) => void;
  onCameraModeChange?: (mode: CameraMode) => void;
  onThirdPersonDistanceChange?: (distance: number) => void;
  onOpticalSettingsChange?: (optical: CameraOpticalSettings) => void;
  onCinematicStateChange?: (snapshot: CinematicRuntimeSnapshot) => void;
  onReplayStateChange?: (snapshot: ReplayRuntimeSnapshot) => void;
  onPhotoCaptureRequested?: () => void;
  onPhotoToggleToolbarRequested?: () => void;
  onPhotoCycleGuideRequested?: () => void;
  onCameraTelemetry?: (pitchRad: number, yawRad: number, fov: number) => void;
  onInteractKey?: () => void;
  onOpenJournalKey?: () => void;
  onToggleQuestsKey?: () => void;
  onToggleTourModeKey?: () => void;
}

export interface ReplayRuntimeSnapshot {
  active: boolean;
  paused: boolean;
  speed: number;
  progress01: number;
  recordedDurationSec: number;
  maxDurationSec: number;
  angle: ReplayCameraAngle;
}

export interface ScreenshotCaptureResult {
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
}

const BOUNDARY_MESSAGES: Record<BoundaryBlockReason, string> = {
  river: 'Bagmati Riverbank — bridges cross safely upstream and near Aryaghat.',
  pond: 'Rajarajeshwari Pokhari — stay along the stone parapet.',
  'cremation-ghat': 'Aryaghat Sacred Platforms — respectfully reserved for active rites.',
  sanctum: 'Pashupatinath Inner Sanctum — entry inside Garbhagriha is restricted by temple custom.',
};

// Pre-allocated scratch math helpers (Zero GC in render loop)
const _orbitTarget = new THREE.Vector3();
const _sunPos = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class PashupatiEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private sunLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private fog!: THREE.FogExp2;
  private csm: CSM | null = null;

  private dayNightController: DayNightController;
  private seasonalController: SeasonalController;
  private windController: WindController;
  private weatherManager: WeatherManager;
  private sunController: SunController | null = null;
  private skyController: SkyController | null = null;
  private cloudController: CloudController | null = null;
  private fogController: FogController;
  private rainSystem: RainSystem | null = null;
  private lightingController: LightingController | null = null;

  private lastDayNightState: DayNightState | null = null;
  private lastWeatherState: WeatherState | null = null;
  private lastWindState: WindState | null = null;
  private lastCrowdScheduleBucket: 'morning' | 'afternoon' = 'afternoon';
  private lastEnvTelemetryTime = 0;

  private textures: ProceduralTextureSet | null = null;
  private materials: PashupatiMaterials | null = null;
  private envHandle: PashupatiEnvironmentHandle | null = null;
  private modelLoader: PashupatiModelLoader;
  private audioManager: AudioManager;
  private riverAudio = new RiverAudioController();
  private templeBellAudio = new TempleBellController();
  private ambientAudio = new AmbientAudioController();
  private musicAudio = new MusicController();
  private wildlifeAudio = new WildlifeAudioController();
  private weatherAudio = new WeatherAudioController();
  private footstepAudio = new FootstepAudioController();
  private colliders: WorldCollider[];
  private npcManager!: NPCManager;
  private readonly remotePlayerManager = new RemotePlayerManager();
  private interactables: InteractionManager | null = null;
  private navMarker: WorldNavigationMarker | null = null;
  private historicalOverlay: HistoricalLayerOverlay | null = null;
  private characterRig: PlayerCharacterController | null = null;
  private readonly inputManager: InputManager;
  private readonly cameraRig: PlayerCameraRig;
  private readonly cameraController: AdvancedCameraController;
  private postPipeline: PostProcessingPipeline | null = null;
  private readonly replayBuffer = new CinematicReplayBuffer(30);
  private opticalSettings: CameraOpticalSettings = createDefaultOpticalSettings();
  private replayActive = false;
  private replayPaused = false;
  private replaySpeed = 1.0;
  private replayProgress01 = 0;
  private replayAngle: ReplayCameraAngle = 'orbit';
  private replayBufferSec = 30;
  private replayReturnCameraMode: 'first-person' | 'third-person' = 'first-person';
  private lastReplayUiSync = 0;
  private lastCineUiSync = 0;
  private readonly physicsState: PlayerPhysicsState;
  private lastPeerDistSyncTime = 0;

  private lastPromptNpcId = '';
  private lastPromptWorldId = '';
  private lastBlockedReason: BoundaryBlockReason | null = null;
  private boundaryNoticeTimer = 0;

  private phase: AppPhase = 'loading';
  private settings: ExplorerSettings = {
    qualityPreset: 'high',
    lightingPreset: 'afternoon',
    npcDensity: 'medium',
    cameraMode: 'first-person',
    thirdPersonDistance: 3.6,
    mouseSensitivity: 1.0,
    moveSpeed: 5.8,
    fogDensity: 0.0019,
    sunElevation: 34,
    shadowsEnabled: true,
    ambientAudio: !loadStoredAudioSettings().audioMuted,
    headBobEnabled: true,
    touchControlsEnabled: false,
    keyBindings: loadStoredKeyBindings(),
    dayNightEnabled: true,
    timeOfDayHours: getKathmanduLocalHours(),
    timeSpeed: 60,
    timePaused: false,
    useKathmanduTime: true,
    weatherType: 'clear',
    autoWeather: false,
    weatherIntensity: 0.78,
    cloudDensity: 0.52,
    windStrength: 0.32,
    windDirectionDeg: 225,
    season: getDefaultKathmanduSeason(),
    audio: loadStoredAudioSettings(),
    ...loadInteractionAccessibilitySettings(),
    navigationGuidanceEnabled: true,
    tourSubtitlesEnabled: true,
  };
  private activeQualityConfig: GraphicsPresetConfig;

  private yaw: number = SPAWN_POINT.yaw;
  private targetYaw: number = SPAWN_POINT.yaw;
  private pitch = -0.04;
  private targetPitch = -0.04;
  private lastZoneId = '';
  private orbitAngle = 2.35;

  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerLocked = false;

  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private lastTelemetryTime = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.activeQualityConfig = getGraphicsPresetConfig(this.settings.qualityPreset, this.isSoftwareGl);
    this.modelLoader = new PashupatiModelLoader();
    this.audioManager = new AudioManager(this.settings.audio);
    this.colliders = buildWorldColliders();
    this.inputManager = new InputManager(this.settings.keyBindings);
    this.cameraRig = new PlayerCameraRig();
    this.cameraController = new AdvancedCameraController(this.cameraRig);
    this.physicsState = createInitialPlayerPhysicsState(
      SPAWN_POINT.x,
      SPAWN_POINT.z,
      SPAWN_POINT.yaw,
    );

    this.seasonalController = new SeasonalController(this.settings.season);
    this.dayNightController = new DayNightController(
      this.settings.timeOfDayHours,
      this.settings.season,
    );
    this.windController = new WindController(
      this.settings.windDirectionDeg,
      this.settings.windStrength,
    );
    this.weatherManager = new WeatherManager(this.settings.weatherType);
    this.fogController = new FogController();
  }

  public async init(autostart: boolean): Promise<void> {
    this.callbacks.onLoadProgress(10, 'Initializing 3D renderer...');

    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.activeQualityConfig = getGraphicsPresetConfig(this.settings.qualityPreset, this.isSoftwareGl);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, this.activeQualityConfig.pixelRatioCap),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled =
      !this.isSoftwareGl && this.settings.shadowsEnabled && this.activeQualityConfig.shadowMapSize > 0;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.modelLoader.bindRenderer(this.renderer);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('data-testid', 'pashupati-canvas');
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    const horizonColor = new THREE.Color(0xc5d5e1);
    this.scene.background = horizonColor;
    this.fog = new THREE.FogExp2(horizonColor.getHex(), this.settings.fogDensity);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(BASE_CAMERA_FOV, width / height, 0.2, 2800);
    this.camera.rotation.order = 'YXZ';
    this.audioManager.mountToScene(this.scene, this.camera);
    this.postPipeline = new PostProcessingPipeline(
      this.renderer,
      this.scene,
      this.camera,
      this.isSoftwareGl,
      width,
      height,
    );

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Phase 7 Sky, Celestial Discs, Clouds, Rain & Heritage Night Lighting
    this.skyController = new SkyController(this.activeQualityConfig);
    this.scene.add(this.skyController.group);

    this.sunController = new SunController();
    this.scene.add(this.sunController.group);

    this.cloudController = new CloudController(this.activeQualityConfig);
    this.scene.add(this.cloudController.group);

    this.rainSystem = new RainSystem(this.activeQualityConfig);
    this.scene.add(this.rainSystem.group);

    this.hemiLight = new THREE.HemisphereLight(0x99c6ec, 0x62503b, 0.76);
    this.scene.add(this.hemiLight);

    // Fallback single DirectionalLight (used when CSM is off on Medium/Low/Software WebGL)
    this.sunLight = new THREE.DirectionalLight(0xfff0d6, 2.35);
    this.sunLight.castShadow = !this.isSoftwareGl && this.settings.shadowsEnabled;
    const singleMapSize = Math.max(512, this.activeQualityConfig.shadowMapSize || 1024);
    this.sunLight.shadow.mapSize.set(singleMapSize, singleMapSize);
    const d = 76;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 260;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);
    this.sunLight.target.position.set(PAGODA_CENTER.x, 1, PAGODA_CENTER.z);

    this.lightingController = new LightingController(this.scene, this.activeQualityConfig);

    // Build PBR texture maps & materials
    this.textures = await createProceduralTextureSet(
      this.renderer,
      this.activeQualityConfig.textureSize,
      this.activeQualityConfig.maxAnisotropy,
      (pct, label) => this.callbacks.onLoadProgress(pct, label),
    );
    if (this.disposed) return;

    this.materials = createPashupatiMaterials(this.textures, this.isSoftwareGl);
    this.materials.setEnvQualityFlags(this.activeQualityConfig);

    this.callbacks.onLoadProgress(85, 'Constructing Pagoda & Bagmati River...');
    this.envHandle = buildPashupatiEnvironment(this.materials, this.activeQualityConfig);
    const pagodaGroup = buildPashupatiPagodaComplex(this.materials);
    this.scene.add(this.envHandle.group);
    this.scene.add(pagodaGroup);

    this.interactables = new InteractionManager({
      materials: this.materials,
      pagodaGroup,
      audioManager: this.audioManager,
      templeBellAudio: this.templeBellAudio,
      onSubtitle: (subtitle) => this.callbacks.onInteractionSubtitle?.(subtitle),
      onInfoCard: (card) => this.callbacks.onHeritageCard?.(card),
      onBenchSit: (bx, bz, seatYaw) => {
        sitOnBench(this.physicsState, bx, bz, seatYaw);
        this.targetYaw = seatYaw;
        this.emitTelemetryNow();
      },
      onDiscover: (discovery) => this.callbacks.onJournalDiscovery?.(discovery) ?? false,
      onTriggered: (interactableId) => this.callbacks.onInteractExecuted?.(interactableId),
      onBellTriggered: (bellId) => this.callbacks.onBellTriggered?.(bellId),
    });
    this.scene.add(this.interactables.group);

    this.navMarker = new WorldNavigationMarker();
    this.scene.add(this.navMarker.group);

    this.historicalOverlay = new HistoricalLayerOverlay();
    this.scene.add(this.historicalOverlay.group);
    document.body.dataset.historicalLayer = 'present';

    this.scene.add(this.remotePlayerManager.group);
    document.body.dataset.remotePlayers = '0';

    this.characterRig = new PlayerCharacterController();
    this.characterRig.root.visible = false;
    this.scene.add(this.characterRig.root);
    void this.characterRig.tryUpgradeWithExternalGlb(this.modelLoader);

    this.callbacks.onLoadProgress(93, 'Populating courtyard pilgrims & visitors...');
    this.npcManager = new NPCManager(this.colliders);
    this.npcManager.rebuildCrowd(this.settings.npcDensity, this.settings.lightingPreset);
    this.scene.add(this.npcManager.group);
    document.body.dataset.npcCount = String(this.npcManager.getSnapshot().count);

    this.rebuildShadowSystem();
    this.stepEnvironment(0.016);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.attachEvents();
    this.callbacks.onLoadProgress(100, 'Ready');

    if (autostart) {
      this.startExploring(false);
    } else {
      this.setPhase('title');
    }

    this.callbacks.onReady();
    this.lastTime = performance.now();
    this.emitTelemetryNow();
    this.tick();
  }

  public getModelLoader(): PashupatiModelLoader {
    return this.modelLoader;
  }

  public getNpcSnapshot(): NpcSnapshot | null {
    return this.npcManager ? this.npcManager.getSnapshot() : null;
  }

  public getRemotePlayerManager(): RemotePlayerManager {
    return this.remotePlayerManager;
  }

  public getCurrentTransformPayload(): PlayerTransformPayload {
    return {
      x: Number(this.physicsState.x.toFixed(3)),
      y: Number(this.physicsState.y.toFixed(3)),
      z: Number(this.physicsState.z.toFixed(3)),
      yaw: Number(this.yaw.toFixed(4)),
      vx: Number(this.physicsState.vx.toFixed(3)),
      vz: Number(this.physicsState.vz.toFixed(3)),
      speed: Number(this.physicsState.planarSpeed.toFixed(3)),
      gait: this.physicsState.gait,
    };
  }

  public triggerRemoteBell(bellId: string, actorName?: string): boolean {
    if (!this.interactables) return false;
    return this.interactables.triggerRemoteBell(
      bellId,
      this.physicsState.x,
      this.physicsState.y,
      this.physicsState.z,
      actorName,
    );
  }

  public interactWithNearestNpc(): boolean {
    if (!this.npcManager) return false;
    const line = this.npcManager.interactNearest(
      this.physicsState.x,
      this.physicsState.y,
      this.physicsState.z,
      this.yaw,
    );
    if (line) {
      this.callbacks.onNpcDialogue?.(line);
      return true;
    }
    return false;
  }

  public interactNearestWorldOrNpc(): boolean {
    if (this.physicsState.isSitting) {
      standFromBench(this.physicsState);
      this.emitTelemetryNow();
      return true;
    }

    if (this.interactables) {
      this.audioManager.unlockFromUserGesture();
      const handled = this.interactables.triggerFocused(
        this.physicsState.x,
        this.physicsState.y,
        this.physicsState.z,
      );
      if (handled) {
        const refreshed = this.interactables.getActivePrompt();
        const nextWorldKey = refreshed
          ? `${refreshed.id}:${refreshed.actionLabel}:${refreshed.isCooldown ? 'cd' : 'ok'}:${refreshed.isDiscovered ? '1' : '0'}`
          : '';
        if (nextWorldKey !== this.lastPromptWorldId) {
          this.lastPromptWorldId = nextWorldKey;
          this.callbacks.onWorldPrompt?.(refreshed);
        }
        return true;
      }
    }

    return this.interactWithNearestNpc();
  }

  public isSoftwareWebGL(): boolean {
    return this.isSoftwareGl;
  }

  public getOpticalSettings(): CameraOpticalSettings {
    return { ...this.opticalSettings };
  }

  public setOpticalSettings(next: CameraOpticalSettings): void {
    this.opticalSettings = clampOpticalSettings(next);
    const mode = this.cameraController.getMode();
    if ((mode === 'photography' || mode === 'free') && this.camera) {
      if (Math.abs(this.camera.fov - this.opticalSettings.fov) > 0.05) {
        this.camera.fov = this.opticalSettings.fov;
        this.camera.updateProjectionMatrix();
        this.csm?.updateFrustums();
      }
    }
    this.stepEnvironment(0.001);
  }

  public setCameraMode(nextMode: CameraMode): CameraMode {
    if (this.replayActive) {
      this.stopReplay(false);
    }
    if (this.phase === 'title' && (nextMode === 'photography' || nextMode === 'free' || nextMode === 'cinematic')) {
      this.startExploring(false);
    }
    this.cameraController.setMode(nextMode, this.camera, this.physicsState, this.pitch);
    this.settings.cameraMode = nextMode;
    this.isDraggingLook = false;
    if (nextMode === 'photography' || nextMode === 'cinematic') {
      this.exitPointerLock();
    }
    if (nextMode === 'photography' || nextMode === 'free') {
      this.camera.fov = this.opticalSettings.fov;
      this.camera.updateProjectionMatrix();
      this.csm?.updateFrustums();
    }
    if (this.characterRig) {
      this.characterRig.update(this.physicsState, this.cameraController.getCameraBlend(), 0);
    }
    this.callbacks.onCameraModeChange?.(nextMode);
    this.emitCinematicSnapshotNow();
    this.emitTelemetryNow();
    return nextMode;
  }

  public enterPhotographyMode(): void {
    if (this.cameraController.getMode() === 'photography') return;
    this.setCameraMode('photography');
  }

  public exitPhotographyMode(): void {
    if (this.cameraController.getMode() !== 'photography') return;
    this.setCameraMode(this.cameraController.getReturnMode());
  }

  public startCinematicPreset(presetId: string): void {
    if (this.replayActive) this.stopReplay(false);
    if (this.phase !== 'playing') {
      this.startExploring(false);
    }
    const preset = this.cameraController.startPreset(presetId, this.camera);
    if (!preset) return;
    this.settings.cameraMode = 'cinematic';
    this.exitPointerLock();
    if (this.characterRig) {
      this.characterRig.update(this.physicsState, 1, 0);
    }
    this.callbacks.onCameraModeChange?.('cinematic');
    this.emitCinematicSnapshotNow();
    this.emitTelemetryNow();
  }

  public startCinematicPath(pathId: string, durationSec?: number): void {
    if (this.replayActive) this.stopReplay(false);
    if (this.phase !== 'playing') {
      this.startExploring(false);
    }
    const path = this.cameraController.startPath(pathId, durationSec);
    if (!path) return;
    this.settings.cameraMode = 'cinematic';
    this.exitPointerLock();
    if (this.characterRig) {
      this.characterRig.update(this.physicsState, 1, 0);
    }
    this.callbacks.onCameraModeChange?.('cinematic');
    this.emitCinematicSnapshotNow();
    this.emitTelemetryNow();
  }

  public setCinematicPaused(paused: boolean): void {
    this.cameraController.setPathPaused(paused);
    this.emitCinematicSnapshotNow();
  }

  public setCinematicDuration(durationSec: number): void {
    this.cameraController.setPathDuration(durationSec);
    this.emitCinematicSnapshotNow();
  }

  public replayCinematicPath(): void {
    this.cameraController.replayActivePath();
    this.settings.cameraMode = 'cinematic';
    this.callbacks.onCameraModeChange?.('cinematic');
    this.emitCinematicSnapshotNow();
  }

  public exitCinematic(): void {
    if (this.cameraController.getMode() !== 'cinematic') return;
    this.setCameraMode(this.cameraController.getReturnMode());
  }

  public getReplaySnapshot(): ReplayRuntimeSnapshot {
    return {
      active: this.replayActive,
      paused: this.replayPaused,
      speed: this.replaySpeed,
      progress01: this.replayProgress01,
      recordedDurationSec: this.replayBuffer.getRecordedDurationSec(),
      maxDurationSec: this.replayBufferSec,
      angle: this.replayAngle,
    };
  }

  public startReplay(): boolean {
    if (this.replayBuffer.getFrameCount() < 2) {
      // Seed at least two stationary frames if player just entered world
      const pose = this.captureCurrentReplayFrame();
      this.replayBuffer.recordSample({ ...pose, timeSec: Math.max(0, pose.timeSec - 0.5) }, true);
      this.replayBuffer.recordSample(pose, true);
    }
    const currMode = this.cameraController.getMode();
    if (currMode === 'first-person' || currMode === 'third-person') {
      this.replayReturnCameraMode = currMode;
    } else {
      this.replayReturnCameraMode = this.cameraController.getReturnMode();
    }
    this.replayActive = true;
    this.replayPaused = false;
    this.replayProgress01 = 0;
    this.exitPointerLock();
    if (this.phase !== 'playing') {
      this.startExploring(false);
    }
    this.emitReplaySnapshotNow();
    return true;
  }

  public stopReplay(restoreCamera = true): void {
    if (!this.replayActive) return;
    this.replayActive = false;
    this.replayPaused = false;
    if (restoreCamera) {
      this.setCameraMode(this.replayReturnCameraMode);
      this.syncCameraToPlayer(0.016);
      this.characterRig?.update(this.physicsState, this.cameraController.getCameraBlend(), 0);
    }
    this.emitReplaySnapshotNow();
  }

  public setReplayPaused(paused: boolean): void {
    this.replayPaused = paused;
    this.emitReplaySnapshotNow();
  }

  public setReplaySpeed(speed: number): void {
    this.replaySpeed = clamp(speed, 0.25, 2.5);
    this.emitReplaySnapshotNow();
  }

  public setReplayProgress(progress01: number): void {
    this.replayProgress01 = clamp(progress01, 0, 1);
    const frame = this.replayBuffer.sampleNormalized(this.replayProgress01);
    if (frame && this.replayActive) {
      this.characterRig?.updateFromReplay(frame, 0);
      this.cameraController.updateReplayCamera(
        this.camera,
        frame,
        this.replayAngle,
        this.colliders,
        0.05,
      );
    }
    this.emitReplaySnapshotNow();
  }

  public setReplayAngle(angle: ReplayCameraAngle): void {
    this.replayAngle = angle;
    const frame = this.replayBuffer.sampleNormalized(this.replayProgress01);
    if (frame && this.replayActive) {
      this.cameraController.updateReplayCamera(
        this.camera,
        frame,
        this.replayAngle,
        this.colliders,
        0.05,
      );
    }
    this.emitReplaySnapshotNow();
  }

  public setReplayBufferDuration(seconds: number): void {
    this.replayBufferSec = clamp(seconds, 10, 90);
    this.replayBuffer.setMaxDurationSec(this.replayBufferSec);
    this.emitReplaySnapshotNow();
  }

  private captureCurrentReplayFrame() {
    return {
      timeSec: this.elapsed,
      x: this.physicsState.x,
      y: this.physicsState.y,
      z: this.physicsState.z,
      visualY: this.physicsState.visualY,
      yaw: this.yaw,
      characterYaw: this.physicsState.characterYaw,
      gait: this.physicsState.gait,
      planarSpeed: this.physicsState.planarSpeed,
      camX: this.camera.position.x,
      camY: this.camera.position.y,
      camZ: this.camera.position.z,
      camPitch: this.pitch,
      fov: this.camera.fov,
    };
  }

  private emitCinematicSnapshotNow(): void {
    const snap = this.cameraController.getCinematicSnapshot();
    if (typeof document !== 'undefined') {
      document.body.dataset.cinematicActive = String(
        this.cameraController.getMode() === 'cinematic',
      );
      document.body.dataset.cinematicPath = snap.activePathId ?? '';
    }
    this.callbacks.onCinematicStateChange?.(snap);
  }

  private emitReplaySnapshotNow(): void {
    const snap = this.getReplaySnapshot();
    if (typeof document !== 'undefined') {
      document.body.dataset.replayActive = String(snap.active);
    }
    this.callbacks.onReplayStateChange?.(snap);
  }

  private renderSceneWithActivePipeline(): void {
    if (!this.renderer || !this.scene || !this.camera) return;
    if (this.csm) {
      this.csm.update();
    }
    const mode = this.replayActive ? 'cinematic' : this.cameraController.getMode();
    if (this.postPipeline) {
      this.postPipeline.render(this.opticalSettings, mode);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  public captureScreenshot(options?: {
    hideRemotePlayers?: boolean;
    resolution?: CaptureResolutionId;
  }): ScreenshotCaptureResult | null {
    if (!this.renderer || !this.scene || !this.camera) return null;
    const canvas = this.renderer.domElement;
    const origW = this.container.clientWidth || window.innerWidth || canvas.width || 1280;
    const origH = this.container.clientHeight || window.innerHeight || canvas.height || 720;
    const origPixelRatio = this.renderer.getPixelRatio();
    const origAspect = this.camera.aspect;

    const gl = this.renderer.getContext();
    let maxRenderDim = 4096;
    try {
      const dims = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array | number[] | null;
      if (dims && dims[0]) {
        maxRenderDim = Math.min(4096, Number(dims[0]));
      }
    } catch {
      maxRenderDim = 4096;
    }

    const resId = options?.resolution ?? this.opticalSettings.captureResolution;
    const { width: capW, height: capH } = computeCaptureDimensions(
      origW,
      origH,
      resId,
      maxRenderDim,
    );

    const hideRemote =
      options?.hideRemotePlayers ?? !this.opticalSettings.includeMultiplayerInPhoto;
    const prevRemoteVisible = this.remotePlayerManager.group.visible;

    let dataUrl = '';
    try {
      if (hideRemote) {
        this.remotePlayerManager.group.visible = false;
      }
      if (resId !== 'viewport') {
        this.renderer.setPixelRatio(1);
        this.renderer.setSize(capW, capH, false);
        this.camera.aspect = capW / capH;
        this.camera.updateProjectionMatrix();
        this.csm?.updateFrustums();
        this.postPipeline?.setSize(capW, capH);
      }

      this.renderSceneWithActivePipeline();
      dataUrl = canvas.toDataURL('image/png');
    } finally {
      this.remotePlayerManager.group.visible = prevRemoteVisible;
      if (resId !== 'viewport') {
        this.renderer.setPixelRatio(origPixelRatio);
        this.renderer.setSize(origW, origH, false);
        this.camera.aspect = origAspect;
        this.camera.updateProjectionMatrix();
        this.csm?.updateFrustums();
        this.postPipeline?.setSize(origW, origH);
      }
      this.renderSceneWithActivePipeline();
    }

    const focusZone = getLocationZone(this.camera.position.x, this.camera.position.z);
    const activeMode = this.replayActive ? 'cinematic' : this.cameraController.getMode();
    return {
      dataUrl,
      width: resId === 'viewport' ? canvas.width : capW,
      height: resId === 'viewport' ? canvas.height : capH,
      locationName: focusZone.name,
      locationSubtitle: focusZone.subtitle,
      modeLabel: this.replayActive ? 'Replay Studio' : CAMERA_MODE_LABELS[activeMode],
      fov: Math.round(this.camera.fov),
      exposure: Number(this.opticalSettings.exposureBias.toFixed(2)),
      apertureFStop: Number(this.opticalSettings.apertureFStop.toFixed(1)),
      timeLabel: this.lastDayNightState?.formattedTime ?? '12:00',
      weatherLabel: this.lastWeatherState?.weatherLabel ?? 'Clear',
    };
  }

  public toggleCameraMode(): CameraMode {
    if (this.replayActive) {
      this.stopReplay(true);
      return this.cameraController.getMode();
    }
    if (this.cameraController.isDetachedMode()) {
      return this.setCameraMode(this.cameraController.getReturnMode());
    }
    const next: CameraMode =
      this.cameraController.getMode() === 'first-person' ? 'third-person' : 'first-person';
    return this.setCameraMode(next);
  }

  public setTouchMove(moveX: number, moveZ: number): void {
    this.inputManager.applyTouchMove(moveX, moveZ);
  }

  public addTouchLook(deltaYaw: number, deltaPitch: number): void {
    if (this.phase !== 'playing') return;
    const mode = this.cameraController.getMode();
    if (mode === 'photography' || mode === 'free') {
      this.cameraController.addFreeLook(deltaYaw, deltaPitch);
      return;
    }
    this.targetYaw += deltaYaw;
    this.targetPitch = clamp(this.targetPitch + deltaPitch, -1.35, 1.35);
  }

  public triggerTouchAction(action: 'jump' | 'crouch' | 'switchCamera' | 'interact'): void {
    if (this.phase !== 'playing') return;
    this.audioManager.unlockFromUserGesture();
    this.inputManager.triggerTouchAction(action);
  }

  public unlockAndEnableAudio(): boolean {
    const ok = this.audioManager.unlockFromUserGesture();
    this.emitAudioTelemetryNow();
    return ok;
  }

  public updateNavigationMarker(navState: NavigationState | null): void {
    this.navMarker?.setNavigationState(navState);
  }

  public setHistoricalLayerMode(mode: HistoricalLayerMode): void {
    this.historicalOverlay?.setMode(mode);
    document.body.dataset.historicalLayer = mode;
  }

  public playDiscoveryChime(): void {
    this.templeBellAudio.playJournalDiscovery(
      this.audioManager,
      this.physicsState.x,
      this.physicsState.y,
      this.physicsState.z,
    );
  }

  public getAudioTelemetry(): AudioTelemetry {
    const counts = this.audioManager.getSpatialSourceCounts();
    const wildlife = this.wildlifeAudio.getLastActivity();
    const weatherLevels = this.weatherAudio.getLastLevels();
    const footstep = this.footstepAudio.getLastFootstepInfo();
    return {
      unlocked: this.audioManager.isUnlocked(),
      contextState: this.audioManager.getContextState(),
      muted: this.settings.audio.audioMuted,
      spatialEnabled: this.settings.audio.spatialAudioEnabled,
      activeSpatialSources: counts.active,
      totalSpatialSources: counts.total,
      riverGain: this.riverAudio.getLastRiverGain(),
      rainGain: weatherLevels.rainGain,
      windGain: weatherLevels.windGain,
      birdActivity: wildlife.birdActivity,
      cricketActivity: wildlife.cricketActivity,
      bellActivity: this.templeBellAudio.getLastBellActivity(),
      lastFootstepSurface: footstep.surface,
      lastFootstepAtMs: footstep.atMs,
    };
  }

  private rebuildShadowSystem(): void {
    const q = this.activeQualityConfig;
    const wantShadows = !this.isSoftwareGl && this.settings.shadowsEnabled && q.shadowMapSize > 0;

    if (this.renderer) {
      this.renderer.shadowMap.enabled = wantShadows;
    }

    const wantCsm = wantShadows && q.useCsm && Boolean(this.materials);
    if (this.csm) {
      this.csm.remove();
      this.csm.dispose();
      this.csm = null;
    }

    this.materials?.resetMaterialsBeforeCsm();

    if (wantCsm && this.materials) {
      this.sunLight.visible = false;
      this.sunLight.castShadow = false;
      this.csm = new CSM({
        camera: this.camera,
        parent: this.scene,
        cascades: q.csmCascades,
        maxFar: 185,
        mode: 'practical',
        shadowMapSize: q.shadowMapSize,
        shadowBias: -0.00022,
        lightMargin: 60,
        lightNear: 1,
        lightFar: 420,
        lightDirection: new THREE.Vector3(-_sunPos.x, -_sunPos.y, -_sunPos.z).normalize(),
        lightIntensity: this.sunLight.intensity,
      });
      this.csm.fade = true;
      for (const mat of this.materials.allCsmMaterials) {
        this.csm.setupMaterial(mat);
      }
      for (const l of this.csm.lights) {
        l.color.copy(this.sunLight.color);
        l.intensity = this.sunLight.intensity;
      }
      this.csm.updateFrustums();
    } else if (this.sunLight) {
      this.sunLight.visible = true;
      this.sunLight.castShadow = wantShadows;
      if (q.shadowMapSize > 0 && this.sunLight.shadow.mapSize.width !== q.shadowMapSize) {
        this.sunLight.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
        this.sunLight.shadow.map?.dispose();
        this.sunLight.shadow.map = null;
      }
    }

    this.materials?.bindEnvShaderHooks();
  }

  public applySettings(next: ExplorerSettings): void {
    const prevQuality = this.settings.qualityPreset;
    const prevShadows = this.settings.shadowsEnabled;
    const prevDensity = this.settings.npcDensity;
    const prevLighting = this.settings.lightingPreset;
    const prevTimeHours = this.settings.timeOfDayHours;
    const prevUseKtm = this.settings.useKathmanduTime;

    this.settings = {
      ...next,
      keyBindings: { ...next.keyBindings },
    };

    this.inputManager.setKeyBindings(this.settings.keyBindings);
    if (
      this.settings.cameraMode === 'first-person' ||
      this.settings.cameraMode === 'third-person' ||
      this.settings.cameraMode === 'free' ||
      this.settings.cameraMode === 'photography'
    ) {
      if (this.settings.cameraMode !== this.cameraController.getMode()) {
        this.cameraController.setMode(
          this.settings.cameraMode,
          this.camera,
          this.physicsState,
          this.pitch,
        );
      }
    }
    this.cameraRig.setTargetDistance(this.settings.thirdPersonDistance);

    const nextQualityConfig = getGraphicsPresetConfig(next.qualityPreset, this.isSoftwareGl);
    this.activeQualityConfig = nextQualityConfig;

    if (this.renderer) {
      this.renderer.setPixelRatio(
        this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, nextQualityConfig.pixelRatioCap),
      );
    }
    if (this.textures) {
      this.textures.setAnisotropy(nextQualityConfig.maxAnisotropy);
    }
    if (this.envHandle) {
      this.envHandle.updateQuality(nextQualityConfig);
    }

    this.skyController?.updateQuality(nextQualityConfig);
    this.cloudController?.updateQuality(nextQualityConfig);
    this.rainSystem?.updateQuality(nextQualityConfig);
    this.lightingController?.updateQuality(nextQualityConfig);
    this.materials?.setEnvQualityFlags(nextQualityConfig);

    if (prevQuality !== next.qualityPreset || prevShadows !== next.shadowsEnabled) {
      this.rebuildShadowSystem();
    }

    this.seasonalController.setSeason(next.season);
    this.dayNightController.setSeason(next.season);

    if (next.useKathmanduTime && !prevUseKtm) {
      const ktmHours = getKathmanduLocalHours();
      this.settings.timeOfDayHours = ktmHours;
      this.dayNightController.setHours(ktmHours);
    } else if (!next.useKathmanduTime && Math.abs(next.timeOfDayHours - prevTimeHours) > 0.0005) {
      this.dayNightController.setHours(next.timeOfDayHours);
    }

    if (!next.autoWeather) {
      this.weatherManager.setTargetWeather(next.weatherType);
    }

    if (
      this.npcManager &&
      (prevDensity !== next.npcDensity || prevLighting !== next.lightingPreset)
    ) {
      this.npcManager.rebuildCrowd(next.npcDensity, next.lightingPreset);
      this.npcManager.update(
        0.016,
        this.physicsState.x,
        this.physicsState.y,
        this.physicsState.z,
        this.yaw,
      );
      document.body.dataset.npcCount = String(this.npcManager.getSnapshot().count);
    }

    const prevAmbientAudio = this.settings.ambientAudio;
    const prevMuted = this.settings.audio.audioMuted;
    const nextAudio = { ...next.audio };
    if (next.ambientAudio !== prevAmbientAudio && next.audio.audioMuted === prevMuted) {
      nextAudio.audioMuted = !next.ambientAudio;
    }

    this.settings = {
      ...next,
      ambientAudio: !nextAudio.audioMuted,
      audio: nextAudio,
      keyBindings: { ...next.keyBindings },
    };

    this.audioManager.setSettings(this.settings.audio);
    this.stepEnvironment(0.016);
    this.emitEnvironmentTelemetryNow();
    this.emitAudioTelemetryNow();
  }

  private stepEnvironment(dt: number): void {
    this.seasonalController.setSeason(this.settings.season);
    this.dayNightController.setSeason(this.settings.season);
    const seasonProfile = this.seasonalController.getProfile();

    const dayNight = this.dayNightController.step(dt, {
      dayNightEnabled: this.settings.dayNightEnabled,
      timePaused: this.settings.timePaused || this.phase === 'paused',
      useKathmanduTime: this.settings.useKathmanduTime,
      timeSpeed: this.settings.timeSpeed,
      manualHours: this.settings.timeOfDayHours,
    });

    // Preserve manual sunElevation override when day/night cycle is disabled
    if (!this.settings.dayNightEnabled) {
      dayNight.sunElevationDeg = this.settings.sunElevation;
      dayNight.daylightFactor = THREE.MathUtils.smoothstep(dayNight.sunElevationDeg, -5.5, 11.5);
      dayNight.solarDirectFactor = THREE.MathUtils.smoothstep(dayNight.sunElevationDeg, -1.5, 9.0);
      dayNight.nightFactor = 1 - THREE.MathUtils.smoothstep(dayNight.sunElevationDeg, -11.0, 2.5);
      dayNight.twilightWarmth = Math.exp(-Math.pow((dayNight.sunElevationDeg - 4.5) / 8.5, 2));
      dayNight.isNight = dayNight.nightFactor > 0.55;
    } else if (!this.settings.timePaused && this.phase !== 'paused') {
      this.settings.timeOfDayHours = dayNight.hours;
    }

    const weatherStep = this.weatherManager.update(dt, {
      requestedWeather: this.settings.weatherType,
      autoWeather: this.settings.autoWeather,
      weatherIntensity: this.settings.weatherIntensity,
      cloudDensity: this.settings.cloudDensity,
      season: this.settings.season,
    });
    const weather = weatherStep.state;
    if (weatherStep.autoPickedWeather) {
      this.settings.weatherType = weatherStep.autoPickedWeather;
    }
    if (weatherStep.thunderNowStrength > 0) {
      const lx = this.phase === 'playing' ? this.physicsState.x : PAGODA_CENTER.x;
      const ly = this.phase === 'playing' ? this.physicsState.y : 1.0;
      const lz = this.phase === 'playing' ? this.physicsState.z : PAGODA_CENTER.z;
      this.weatherAudio.playThunder(
        this.audioManager,
        lx,
        ly,
        lz,
        this.settings.windDirectionDeg,
        weatherStep.thunderNowStrength,
      );
    }

    const wind = this.windController.update(
      dt,
      this.settings.windDirectionDeg,
      this.settings.windStrength,
      weather.windBoost,
    );

    const cloudShadowFactor = this.cloudController
      ? this.cloudController.update(
          dt,
          dayNight,
          weather,
          wind,
          this.camera.position,
          this.elapsed,
        )
      : 1.0;

    if (this.sunController && this.skyController && this.lightingController && this.fog) {
      const sunParams = this.sunController.update(dayNight, weather, cloudShadowFactor);
      _sunPos.copy(sunParams.shadowDir);

      const skyColors = this.skyController.update(dayNight, weather, sunParams, this.elapsed);

      this.fogController.update(
        this.scene,
        this.fog,
        this.settings.fogDensity,
        dayNight,
        weather,
        skyColors,
        this.settings.season,
        this.materials?.envUniforms,
      );

      this.lightingController.update(
        this.renderer,
        this.sunLight,
        this.hemiLight,
        this.csm,
        dayNight,
        weather,
        sunParams,
        skyColors,
        this.elapsed,
      );
      this.renderer.toneMappingExposure = clamp(
        this.renderer.toneMappingExposure * this.opticalSettings.exposureBias,
        0.25,
        2.8,
      );

      if (this.materials) {
        this.materials.waterUniforms.uSunDir.value.copy(
          sunParams.isMoonPrimaryShadow ? sunParams.moonDir : sunParams.sunDir,
        );
        this.materials.waterUniforms.uSkyColor.value.copy(skyColors.skyTintColor);
        this.materials.envUniforms.uTime.value = this.elapsed;
        this.materials.envUniforms.uWindDir.value.set(wind.dirX, wind.dirZ);
        this.materials.envUniforms.uWindStrength.value = wind.swayStrength;
        this.materials.envUniforms.uRainIntensity.value = weather.rainRate;
        this.materials.envUniforms.uWetness.value = weather.wetness;
        this.materials.envUniforms.uPuddleLevel.value = weather.puddleLevel;
        this.materials.envUniforms.uSeasonFoliageTint.value.setRGB(
          seasonProfile.foliageTint[0],
          seasonProfile.foliageTint[1],
          seasonProfile.foliageTint[2],
        );
        this.materials.envUniforms.uSeasonGrassTint.value.setRGB(
          seasonProfile.grassTint[0],
          seasonProfile.grassTint[1],
          seasonProfile.grassTint[2],
        );
      }
    }

    const camDrivenFocus =
      this.phase === 'playing' &&
      (this.cameraController.isDetachedMode() || this.replayActive);
    const focusX =
      camDrivenFocus
        ? this.camera.position.x
        : this.phase === 'playing'
          ? this.physicsState.x
          : PAGODA_CENTER.x;
    const focusY =
      camDrivenFocus
        ? this.camera.position.y
        : this.phase === 'playing'
          ? this.physicsState.y
          : 1.0;
    const focusZ =
      camDrivenFocus
        ? this.camera.position.z
        : this.phase === 'playing'
          ? this.physicsState.z
          : PAGODA_CENTER.z;

    if (this.rainSystem) {
      this.rainSystem.update(dt, focusX, focusY, focusZ, weather, wind, dayNight);
    }

    this.riverAudio.update(this.audioManager, focusX, focusY, focusZ, dayNight, weather);
    this.templeBellAudio.update(dt, this.audioManager, focusX, focusY, focusZ, dayNight, weather);
    this.ambientAudio.update(this.audioManager, focusX, focusY, focusZ, dayNight, weather);
    this.musicAudio.update(this.audioManager, focusX, focusY, focusZ, dayNight, weather);
    this.wildlifeAudio.update(dt, this.audioManager, focusX, focusY, focusZ, dayNight, weather);
    this.weatherAudio.update(this.audioManager, focusX, focusY, focusZ, weather, wind);

    // Sync NPC crowd role schedule subtly across morning vs afternoon/evening shifts
    const desiredBucket: 'morning' | 'afternoon' =
      dayNight.hours >= 4.5 && dayNight.hours < 11.2 ? 'morning' : 'afternoon';
    if (desiredBucket !== this.lastCrowdScheduleBucket && this.npcManager) {
      this.lastCrowdScheduleBucket = desiredBucket;
      const crowdPreset: LightingPreset = desiredBucket;
      this.npcManager.rebuildCrowd(this.settings.npcDensity, crowdPreset);
      document.body.dataset.npcCount = String(this.npcManager.getSnapshot().count);
    }

    this.lastDayNightState = dayNight;
    this.lastWeatherState = weather;
    this.lastWindState = wind;
  }

  private emitAudioTelemetryNow(): void {
    const telemetry = this.getAudioTelemetry();
    document.body.dataset.audioUnlocked = String(telemetry.unlocked);
    document.body.dataset.audioMuted = String(telemetry.muted);
    document.body.dataset.audioRiver = String(telemetry.riverGain);
    document.body.dataset.audioRain = String(telemetry.rainGain);
    document.body.dataset.audioBirds = String(telemetry.birdActivity);
    document.body.dataset.audioCrickets = String(telemetry.cricketActivity);
    document.body.dataset.audioFootstepSurface = telemetry.lastFootstepSurface ?? 'none';
    this.callbacks.onAudioTelemetry?.(telemetry);
  }

  private emitEnvironmentTelemetryNow(): void {
    if (!this.lastDayNightState || !this.lastWeatherState || !this.lastWindState) return;
    const dn = this.lastDayNightState;
    const w = this.lastWeatherState;
    const wind = this.lastWindState;
    const seasonProfile = getSeasonProfile(this.settings.season);

    document.body.dataset.timePhase = dn.phase;
    document.body.dataset.weather = w.activeWeather;
    document.body.dataset.season = this.settings.season;
    document.body.dataset.clock = dn.formattedTime;

    this.callbacks.onEnvironmentTelemetry?.({
      timeOfDayHours: dn.hours,
      formattedTime: dn.formattedTime,
      dayPhase: dn.phase,
      dayPhaseLabel: dn.phaseLabel,
      weatherType: w.activeWeather,
      weatherLabel: w.weatherLabel,
      season: this.settings.season,
      seasonLabel: seasonProfile.label,
      rainIntensity: w.rainRate,
      wetness: w.wetness,
      cloudCover: w.cloudCover,
      windSpeedMps: wind.effectiveSpeedMps,
      windDirectionDeg: wind.directionDeg,
      sunElevationDeg: dn.sunElevationDeg,
      isNight: dn.isNight,
    });
    this.emitAudioTelemetryNow();
  }

  public startExploring(requestLock = true): void {
    if (requestLock) {
      this.audioManager.unlockFromUserGesture();
    }
    this.inputManager.clearAllKeys();

    if (this.phase === 'title') {
      teleportPhysicsState(this.physicsState, SPAWN_POINT.x, SPAWN_POINT.z, SPAWN_POINT.yaw);
      this.yaw = SPAWN_POINT.yaw;
      this.targetYaw = SPAWN_POINT.yaw;
      this.pitch = -0.04;
      this.targetPitch = -0.04;
      this.cameraRig.snapToState(this.physicsState);
    }

    this.setPhase('playing');
    this.syncCameraToPlayer(0.016);
    this.emitTelemetryNow();

    if (requestLock && !this.settings.touchControlsEnabled) {
      this.requestPointerLock();
    }
  }

  public pauseExploring(): void {
    this.inputManager.clearAllKeys();
    this.isDraggingLook = false;
    this.exitPointerLock();
    this.setPhase('paused');
  }

  public returnToTitle(): void {
    this.inputManager.clearAllKeys();
    this.isDraggingLook = false;
    this.exitPointerLock();
    if (this.characterRig) {
      this.characterRig.root.visible = false;
    }
    this.setPhase('title');
  }

  public teleportTo(x: number, z: number, yaw?: number): void {
    teleportPhysicsState(this.physicsState, x, z, yaw);
    if (yaw !== undefined) {
      this.yaw = yaw;
      this.targetYaw = yaw;
    }
    this.pitch = -0.05;
    this.targetPitch = -0.05;
    this.cameraRig.snapToState(this.physicsState);
    this.syncCameraToPlayer(0.016);

    if (this.npcManager) {
      const prompt = this.npcManager.update(
        0.016,
        this.physicsState.x,
        this.physicsState.y,
        this.physicsState.z,
        this.yaw,
      );
      this.lastPromptNpcId = prompt?.npcId ?? '';
      this.callbacks.onNpcPrompt?.(prompt);
    }
    if (this.interactables) {
      const wPrompt = this.interactables.update(
        0.016,
        this.camera,
        this.physicsState.x,
        this.physicsState.y,
        this.physicsState.z,
        this.yaw,
        this.settings.interactionDistance,
        this.colliders,
      );
      this.lastPromptWorldId = wPrompt ? `${wPrompt.id}:${wPrompt.actionLabel}` : '';
      this.callbacks.onWorldPrompt?.(wPrompt);
    }
    this.updateShadowCenter(this.physicsState.x, this.physicsState.y, this.physicsState.z);
    if (this.csm) {
      this.csm.update();
    }
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
    this.emitTelemetryNow();
    this.callbacks.onPlayerTransform?.(this.getCurrentTransformPayload(), true);
  }

  public requestPointerLock(): void {
    try {
      const canvas = this.renderer?.domElement;
      if (canvas && document.pointerLockElement !== canvas) {
        const res = canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Pointer lock may be rejected in headless/sandboxed frames; drag-look remains active
          });
        }
      }
    } catch {
      // Fallback drag-look handles camera rotation
    }
  }

  public exitPointerLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore
    }
  }

  private setPhase(phase: AppPhase): void {
    this.phase = phase;
    document.body.dataset.state = phase;
    this.callbacks.onPhaseChange(phase);
  }

  private attachEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onCanvasMouseDown);
    canvas.addEventListener('wheel', this.onCanvasWheel, { passive: false });
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);

    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(this.container);
    window.addEventListener('resize', this.onResize);
  }

  private detachEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);

    const canvas = this.renderer?.domElement;
    if (canvas) {
      canvas.removeEventListener('mousedown', this.onCanvasMouseDown);
      canvas.removeEventListener('wheel', this.onCanvasWheel);
    }
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);

    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.onResize);
  }

  private onResize = (): void => {
    if (!this.renderer || !this.camera) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    if (width <= 0 || height <= 0) return;

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.csm?.updateFrustums();
    this.renderer.setSize(width, height);
    this.postPipeline?.setSize(width, height);
    if (this.scene && !this.disposed) {
      this.renderSceneWithActivePipeline();
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (this.phase === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        this.startExploring(false);
      }
      return;
    }

    if (this.phase === 'playing') {
      this.audioManager.unlockFromUserGesture();
      const camMode = this.cameraController.getMode();

      if (this.replayActive && e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        this.stopReplay(true);
        return;
      }

      if (camMode === 'photography') {
        if (e.code === 'Escape' && !e.repeat) {
          e.preventDefault();
          if (this.pointerLocked) {
            this.exitPointerLock();
          } else {
            this.exitPhotographyMode();
          }
          return;
        }
        if (e.code === 'KeyF' && !e.repeat) {
          e.preventDefault();
          this.callbacks.onPhotoCaptureRequested?.();
          return;
        }
        if (e.code === 'KeyH' && !e.repeat) {
          e.preventDefault();
          this.callbacks.onPhotoToggleToolbarRequested?.();
          return;
        }
        if (e.code === 'KeyG' && !e.repeat) {
          e.preventDefault();
          this.callbacks.onPhotoCycleGuideRequested?.();
          return;
        }
        if (this.inputManager.isActionCode('photoMode', e.code) && !e.repeat) {
          e.preventDefault();
          this.exitPhotographyMode();
          return;
        }
      } else if (camMode === 'cinematic' && e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        this.exitCinematic();
        return;
      } else if (camMode === 'free' && e.code === 'Escape' && !e.repeat) {
        e.preventDefault();
        if (this.pointerLocked) {
          this.exitPointerLock();
        } else {
          this.setCameraMode(this.cameraController.getReturnMode());
        }
        return;
      }

      if (this.inputManager.isActionCode('jump', e.code)) {
        e.preventDefault();
      }
      if (this.inputManager.isActionCode('walk', e.code)) {
        e.preventDefault();
      }

      if (this.inputManager.isActionCode('pause', e.code) && !e.repeat) {
        if (e.code === 'Escape' && this.pointerLocked) {
          this.exitPointerLock();
        } else {
          this.pauseExploring();
        }
        return;
      }

      this.inputManager.handleKeyDown(e.code, e.repeat);
    } else if (
      this.phase === 'paused' &&
      this.inputManager.isActionCode('pause', e.code) &&
      !e.repeat
    ) {
      this.startExploring(false);
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.inputManager.handleKeyUp(e.code);
  };

  private onWindowBlur = (): void => {
    this.inputManager.clearAllKeys();
    this.isDraggingLook = false;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.inputManager.clearAllKeys();
      this.isDraggingLook = false;
    }
  };

  private onPointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer?.domElement;
    this.pointerLocked = locked;
    this.callbacks.onPointerLockChange(locked);
  };

  private onCanvasMouseDown = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    this.audioManager.unlockFromUserGesture();
    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    const mode = this.cameraController.getMode();
    if (
      mode !== 'photography' &&
      !this.replayActive &&
      !this.pointerLocked &&
      !this.settings.touchControlsEnabled
    ) {
      this.requestPointerLock();
    }
  };

  private onCanvasWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    const mode = this.cameraController.getMode();
    if (mode === 'photography') {
      e.preventDefault();
      const nextFov = clamp(this.opticalSettings.fov + Math.sign(e.deltaY) * 2.5, 24, 105);
      this.opticalSettings = clampOpticalSettings({ ...this.opticalSettings, fov: nextFov });
      this.callbacks.onOpticalSettingsChange?.({ ...this.opticalSettings });
      return;
    }
    if (mode !== 'third-person') return;
    e.preventDefault();
    const next = clamp(
      this.cameraRig.getTargetDistance() + Math.sign(e.deltaY) * 0.35,
      MIN_THIRD_PERSON_DIST,
      MAX_THIRD_PERSON_DIST,
    );
    this.cameraRig.setTargetDistance(next);
    this.settings.thirdPersonDistance = next;
    this.callbacks.onThirdPersonDistanceChange?.(next);
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (this.phase !== 'playing') return;
    const sens = 0.0021 * this.settings.mouseSensitivity;
    const mode = this.cameraController.getMode();

    let dyaw = 0;
    let dpitch = 0;
    if (this.pointerLocked) {
      dyaw = -e.movementX * sens;
      dpitch = -e.movementY * sens;
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      dyaw = -dx * sens * 1.4;
      dpitch = -dy * sens * 1.4;
    } else {
      return;
    }

    if (mode === 'photography' || mode === 'free') {
      this.cameraController.addFreeLook(dyaw, dpitch);
    } else {
      this.targetYaw += dyaw;
      this.targetPitch = clamp(this.targetPitch + dpitch, -1.35, 1.35);
    }
  };

  private onMouseUp = (): void => {
    this.isDraggingLook = false;
  };

  private stepTitleCamera(dt: number): void {
    this.orbitAngle += dt * 0.085;
    const radius = 39;
    const camX = PAGODA_CENTER.x + Math.cos(this.orbitAngle) * radius;
    const camZ = PAGODA_CENTER.z + Math.sin(this.orbitAngle) * radius;
    const camY = 19.5 + Math.sin(this.orbitAngle * 1.4) * 2.2;

    this.camera.position.set(camX, camY, camZ);
    _orbitTarget.set(PAGODA_CENTER.x + 2, 7.2, PAGODA_CENTER.z);
    this.camera.lookAt(_orbitTarget);
  }

  private stepPlayer(dt: number): void {
    const snap = this.inputManager.consumeFrameSnapshot();
    const dynColliders = this.interactables?.getDynamicColliders();

    if (snap.photoModePressed && !this.replayActive) {
      if (this.cameraController.getMode() === 'photography') {
        this.exitPhotographyMode();
      } else {
        this.enterPhotographyMode();
      }
      return;
    }

    if (this.replayActive) {
      if (!this.replayPaused) {
        const range = this.replayBuffer.getTimeRange();
        if (range.durationSec > 0.05) {
          this.replayProgress01 += (dt * this.replaySpeed) / range.durationSec;
          if (this.replayProgress01 >= 1) {
            this.replayProgress01 = 1;
            this.replayPaused = true;
            this.emitReplaySnapshotNow();
          }
        }
      }
      const frame = this.replayBuffer.sampleNormalized(this.replayProgress01);
      if (frame) {
        this.characterRig?.updateFromReplay(
          frame,
          this.replayPaused ? 0 : dt * this.replaySpeed,
        );
        const fovChanged = this.cameraController.updateReplayCamera(
          this.camera,
          frame,
          this.replayAngle,
          this.colliders,
          dt,
        );
        if (fovChanged) {
          this.csm?.updateFrustums();
        }
      }
      const nowMs = performance.now();
      if (nowMs - this.lastReplayUiSync > 95) {
        this.lastReplayUiSync = nowMs;
        this.emitReplaySnapshotNow();
      }
      return;
    }

    const activeMode = this.cameraController.getMode();
    if (activeMode === 'photography' || activeMode === 'free') {
      if (snap.lookDeltaYaw !== 0 || snap.lookDeltaPitch !== 0) {
        this.cameraController.addFreeLook(snap.lookDeltaYaw, snap.lookDeltaPitch);
      }
      if (snap.switchCameraPressed && activeMode === 'free') {
        this.toggleCameraMode();
        return;
      }

      const pose = this.cameraController.getFreePose();
      const fovChanged = this.cameraController.updateFreeCamera(
        this.camera,
        {
          forward: snap.moveForward,
          right: snap.moveRight,
          upDown: snap.rawUpDown,
          fastHeld: snap.sprintHeld,
          slowHeld: snap.walkModifier,
          yaw: pose.yaw,
          pitch: pose.pitch,
          baseSpeed: this.opticalSettings.freeMoveSpeed,
          dt,
          colliders: this.colliders,
          dynamicColliders: dynColliders,
        },
        this.opticalSettings,
      );
      if (fovChanged) {
        this.csm?.updateFrustums();
      }
      if (this.characterRig) {
        const rigDt =
          activeMode === 'photography' && this.opticalSettings.freezePlayerInPhotoMode ? 0 : dt;
        this.characterRig.update(this.physicsState, 1, rigDt);
      }
      const updatedPose = this.cameraController.getFreePose();
      this.callbacks.onCameraTelemetry?.(updatedPose.pitch, updatedPose.yaw, this.camera.fov);
      return;
    }

    if (activeMode === 'cinematic') {
      const { fovChanged, pathJustFinished } = this.cameraController.updateCinematicCamera(
        this.camera,
        dt,
      );
      if (fovChanged) {
        this.csm?.updateFrustums();
      }
      if (pathJustFinished) {
        this.cameraController.setPathPaused(true);
        this.emitCinematicSnapshotNow();
      } else {
        const nowMs = performance.now();
        if (nowMs - this.lastCineUiSync > 100) {
          this.lastCineUiSync = nowMs;
          this.emitCinematicSnapshotNow();
        }
      }
      this.characterRig?.update(this.physicsState, 1, dt * 0.25);
      return;
    }

    if (snap.lookDeltaYaw !== 0 || snap.lookDeltaPitch !== 0) {
      this.targetYaw += snap.lookDeltaYaw;
      this.targetPitch = clamp(this.targetPitch + snap.lookDeltaPitch, -1.35, 1.35);
    }

    if (snap.switchCameraPressed) {
      this.toggleCameraMode();
    }

    if (snap.interactPressed) {
      if (this.callbacks.onInteractKey) {
        this.callbacks.onInteractKey();
      } else {
        this.interactNearestWorldOrNpc();
      }
    }

    if (snap.openJournalPressed) {
      this.callbacks.onOpenJournalKey?.();
    }

    if (snap.toggleQuestsPressed) {
      this.callbacks.onToggleQuestsKey?.();
    }

    if (snap.toggleTourModePressed) {
      this.callbacks.onToggleTourModeKey?.();
    }

    // Damped mouse look smoothing
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 24, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 24, dt);

    const npcProxies = this.npcManager?.getNearbyCollisionProxies();

    stepPlayerPhysics(this.physicsState, {
      moveForward: snap.moveForward,
      moveRight: snap.moveRight,
      walkModifier: snap.walkModifier,
      sprintHeld: snap.sprintHeld,
      crouchTogglePressed: snap.crouchTogglePressed,
      jumpPressed: snap.jumpPressed,
      yaw: this.yaw,
      moveSpeedSetting: this.settings.moveSpeed,
      dt,
      colliders: this.colliders,
      dynamicColliders: dynColliders,
      npcProxies,
    });

    this.footstepAudio.update(
      this.audioManager,
      this.physicsState,
      this.lastWeatherState?.wetness ?? 0,
    );
    if (this.physicsState.stepAudioTriggered || this.physicsState.justLanded) {
      this.emitAudioTelemetryNow();
    }

    if (this.physicsState.blockedReason) {
      if (this.physicsState.blockedReason !== this.lastBlockedReason) {
        this.lastBlockedReason = this.physicsState.blockedReason;
        this.callbacks.onBoundaryNotice?.({
          id: this.physicsState.blockedReason,
          message: BOUNDARY_MESSAGES[this.physicsState.blockedReason],
        });
      }
      this.boundaryNoticeTimer = 2.6;
    } else if (this.boundaryNoticeTimer > 0) {
      this.boundaryNoticeTimer = Math.max(0, this.boundaryNoticeTimer - dt);
      if (this.boundaryNoticeTimer === 0 && this.lastBlockedReason !== null) {
        this.lastBlockedReason = null;
        this.callbacks.onBoundaryNotice?.(null);
      }
    }

    const wPrompt = this.interactables
      ? this.interactables.update(
          dt,
          this.camera,
          this.physicsState.x,
          this.physicsState.y,
          this.physicsState.z,
          this.yaw,
          this.settings.interactionDistance,
          this.colliders,
        )
      : null;
    const nextWorldId = wPrompt
      ? `${wPrompt.id}:${wPrompt.actionLabel}:${wPrompt.isCooldown ? 'cd' : 'ok'}:${wPrompt.isDiscovered ? '1' : '0'}`
      : '';
    if (nextWorldId !== this.lastPromptWorldId) {
      this.lastPromptWorldId = nextWorldId;
      this.callbacks.onWorldPrompt?.(wPrompt);
    }
    document.body.dataset.focusedInteractable = wPrompt?.id ?? '';

    this.syncCameraToPlayer(dt, dynColliders);
    this.characterRig?.update(this.physicsState, this.cameraController.getCameraBlend(), dt);
    document.body.dataset.playerGait = this.physicsState.gait;
    this.callbacks.onPlayerTransform?.(this.getCurrentTransformPayload(), false);

    // Record local player kinematics & camera pose into rolling replay buffer (~15Hz)
    if (this.replayBuffer.recordSample(this.captureCurrentReplayFrame())) {
      const nowMs = performance.now();
      if (nowMs - this.lastReplayUiSync > 500) {
        this.lastReplayUiSync = nowMs;
        this.emitReplaySnapshotNow();
      }
    }
  }

  private syncCameraToPlayer(dt: number, dynColliders?: ReadonlyArray<WorldCollider>): void {
    if (this.cameraController.isDetachedMode() || this.replayActive) return;
    const fovChanged = this.cameraController.updateGameplayCamera(
      this.camera,
      this.physicsState,
      this.pitch,
      this.settings.headBobEnabled,
      this.colliders,
      dynColliders,
      this.opticalSettings.cameraShakeEnabled,
      dt,
    );
    if (fovChanged) {
      this.csm?.updateFrustums();
    }
  }

  private updateShadowCenter(cx: number, cy: number, cz: number): void {
    if (!this.sunLight || !this.sunLight.visible) return;
    const sx = Math.round(cx / 4) * 4;
    const sy = Math.round(cy / 4) * 4;
    const sz = Math.round(cz / 4) * 4;
    this.sunLight.target.position.set(sx, sy, sz);
    this.sunLight.position.set(
      sx + _sunPos.x * 120,
      sy + _sunPos.y * 120,
      sz + _sunPos.z * 120,
    );
  }

  private emitTelemetryNow(): void {
    const zone = getLocationZone(this.physicsState.x, this.physicsState.z);
    if (zone.id !== this.lastZoneId) {
      if (this.lastZoneId !== '' && this.phase === 'playing') {
        this.templeBellAudio.playZoneArrivalChime(
          this.audioManager,
          this.physicsState.x,
          this.physicsState.y,
          this.physicsState.z,
        );
      }
      this.lastZoneId = zone.id;
    }

    const { lat, lon } = localToLatLon(this.physicsState.x, this.physicsState.z);
    const camMode = this.cameraController.getMode();
    document.body.dataset.cameraMode = camMode;
    document.body.dataset.playerGait = this.physicsState.gait;
    this.callbacks.onCameraTelemetry?.(this.pitch, this.yaw, this.camera?.fov ?? BASE_CAMERA_FOV);

    this.callbacks.onTelemetry(
      {
        x: this.physicsState.x,
        y: this.physicsState.y,
        z: this.physicsState.z,
        lat,
        lon,
        elevationAsl: localYToElevationAsl(this.physicsState.y),
        yaw: this.yaw,
        speed: this.physicsState.planarSpeed,
        isSprinting: this.physicsState.gait === 'sprint',
        isGrounded: this.physicsState.isGrounded,
        isCrouching: this.physicsState.isCrouching,
        isSitting: this.physicsState.isSitting,
        cameraMode: camMode,
        gait: this.physicsState.gait,
        surface: this.physicsState.surface,
        slopeDeg: this.physicsState.slopeDeg,
      },
      zone,
    );
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    this.stepEnvironment(dt);
    if (now - this.lastEnvTelemetryTime > 260) {
      this.lastEnvTelemetryTime = now;
      this.emitEnvironmentTelemetryNow();
    }

    if (this.phase === 'title') {
      this.stepTitleCamera(dt);
      this.npcManager?.update(
        dt,
        PAGODA_CENTER.x,
        0.2,
        PAGODA_CENTER.z,
        0,
      );
      this.remotePlayerManager.update(dt, PAGODA_CENTER.x, PAGODA_CENTER.z);
      this.updateShadowCenter(PAGODA_CENTER.x, 1, PAGODA_CENTER.z);
    } else if (this.phase === 'playing') {
      this.stepPlayer(dt);

      const camMode = this.cameraController.getMode();
      const npcFocusX =
        camMode === 'photography' || camMode === 'free' || camMode === 'cinematic'
          ? this.camera.position.x
          : this.physicsState.x;
      const npcFocusY =
        camMode === 'photography' || camMode === 'free' || camMode === 'cinematic'
          ? this.camera.position.y
          : this.physicsState.y;
      const npcFocusZ =
        camMode === 'photography' || camMode === 'free' || camMode === 'cinematic'
          ? this.camera.position.z
          : this.physicsState.z;

      const npcPrompt =
        this.npcManager && !this.cameraController.isDetachedMode() && !this.replayActive
          ? this.npcManager.update(
              dt,
              this.physicsState.x,
              this.physicsState.y,
              this.physicsState.z,
              this.yaw,
            )
          : (this.npcManager?.update(dt, npcFocusX, npcFocusY, npcFocusZ, this.yaw), null);
      const nextNpcId = npcPrompt?.npcId ?? '';
      if (nextNpcId !== this.lastPromptNpcId) {
        this.lastPromptNpcId = nextNpcId;
        this.callbacks.onNpcPrompt?.(npcPrompt);
      }

      this.remotePlayerManager.update(dt, npcFocusX, npcFocusZ);
      document.body.dataset.remotePlayers = String(this.remotePlayerManager.getRemoteCount());
      if (now - this.lastPeerDistSyncTime > 120) {
        this.lastPeerDistSyncTime = now;
        this.callbacks.onPeerDistances?.(
          this.remotePlayerManager.getPeerDistances(
            this.physicsState.x,
            this.physicsState.y,
            this.physicsState.z,
          ),
        );
      }

      this.updateShadowCenter(npcFocusX, npcFocusY, npcFocusZ);
      this.navMarker?.update(dt);
      this.historicalOverlay?.update(dt);
      if (now - this.lastTelemetryTime > 85) {
        this.lastTelemetryTime = now;
        this.emitTelemetryNow();
      }
    } else if (this.phase === 'paused') {
      this.remotePlayerManager.update(dt, this.physicsState.x, this.physicsState.z);
      document.body.dataset.remotePlayers = String(this.remotePlayerManager.getRemoteCount());
    }

    this.renderSceneWithActivePipeline();

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.detachEvents();
    this.exitPointerLock();
    this.riverAudio.dispose();
    this.templeBellAudio.dispose();
    this.ambientAudio.dispose();
    this.musicAudio.dispose();
    this.wildlifeAudio.dispose();
    this.weatherAudio.dispose();
    this.footstepAudio.dispose();
    this.audioManager.dispose();
    this.sunController?.dispose();
    this.skyController?.dispose();
    this.cloudController?.dispose();
    this.rainSystem?.dispose();
    this.lightingController?.dispose();
    this.npcManager?.dispose();
    this.remotePlayerManager.dispose();
    this.interactables?.dispose();
    this.navMarker?.dispose();
    this.historicalOverlay?.dispose();
    this.characterRig?.dispose();
    this.modelLoader.dispose();
    if (this.csm) {
      this.csm.remove();
      this.csm.dispose();
      this.csm = null;
    }

    this.scene?.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) {
        mesh.geometry.dispose();
      }
    });

    this.materials?.dispose();
    this.textures?.dispose();
    this.postPipeline?.dispose();
    this.renderer?.dispose();
    if (this.renderer?.domElement?.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
