import * as THREE from 'three';
import { CSM } from 'three/addons/csm/CSM.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BASE_CAMERA_FOV,
  MAX_THIRD_PERSON_DIST,
  MIN_THIRD_PERSON_DIST,
  PlayerCameraRig,
} from '../camera/PlayerCameraRig';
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
import { WorldInteractablesManager } from '../world/WorldInteractables';
import { buildPashupatiEnvironment, type PashupatiEnvironmentHandle } from './environmentBuilder';
import {
  getGraphicsPresetConfig,
  type GraphicsPresetConfig,
} from './graphicsPresets';
import { createPashupatiMaterials, type PashupatiMaterials } from './materials';
import { PashupatiModelLoader } from './modelLoader';
import { buildPashupatiPagodaComplex } from './pagodaBuilder';
import { createProceduralTextureSet, type ProceduralTextureSet } from './proceduralTextures';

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
  onBoundaryNotice?: (notice: BoundaryNotice | null) => void;
  onCameraModeChange?: (mode: CameraMode) => void;
  onThirdPersonDistanceChange?: (distance: number) => void;
  onInteractKey?: () => void;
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
  private interactables: WorldInteractablesManager | null = null;
  private characterRig: PlayerCharacterController | null = null;
  private readonly inputManager: InputManager;
  private readonly cameraRig: PlayerCameraRig;
  private readonly physicsState: PlayerPhysicsState;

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

    this.interactables = new WorldInteractablesManager(this.materials);
    this.scene.add(this.interactables.group);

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
      const hit = this.interactables.findNearest(this.physicsState.x, this.physicsState.z);
      if (hit) {
        if (hit.kind === 'gate') {
          this.audioManager.unlockFromUserGesture();
          const updated = this.interactables.toggleGate(hit.gate.id);
          if (updated) {
            this.templeBellAudio.playGateSound(
              this.audioManager,
              updated.x,
              this.physicsState.y,
              updated.z,
              this.physicsState.x,
              this.physicsState.y,
              this.physicsState.z,
              updated.isOpen,
            );
            const refreshed = this.interactables.findNearest(this.physicsState.x, this.physicsState.z);
            this.lastPromptWorldId = refreshed?.prompt.id ?? '';
            this.callbacks.onWorldPrompt?.(refreshed?.prompt ?? null);
          }
          return true;
        }
        if (hit.kind === 'board') {
          this.callbacks.onInfoBoard?.(hit.board.data);
          return true;
        }
        if (hit.kind === 'bench') {
          sitOnBench(this.physicsState, hit.bench.x, hit.bench.z, hit.bench.seatYaw);
          this.targetYaw = hit.bench.seatYaw;
          this.emitTelemetryNow();
          return true;
        }
      }
    }

    return this.interactWithNearestNpc();
  }

  public toggleCameraMode(): CameraMode {
    const next: CameraMode =
      this.cameraRig.getMode() === 'first-person' ? 'third-person' : 'first-person';
    this.settings.cameraMode = next;
    this.cameraRig.setMode(next);
    this.callbacks.onCameraModeChange?.(next);
    this.emitTelemetryNow();
    return next;
  }

  public setTouchMove(moveX: number, moveZ: number): void {
    this.inputManager.applyTouchMove(moveX, moveZ);
  }

  public addTouchLook(deltaYaw: number, deltaPitch: number): void {
    if (this.phase !== 'playing') return;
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
    this.cameraRig.setMode(this.settings.cameraMode);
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

    if (this.rainSystem) {
      const focusX = this.phase === 'playing' ? this.physicsState.x : PAGODA_CENTER.x;
      const focusY = this.phase === 'playing' ? this.physicsState.y : 1.0;
      const focusZ = this.phase === 'playing' ? this.physicsState.z : PAGODA_CENTER.z;
      this.rainSystem.update(dt, focusX, focusY, focusZ, weather, wind, dayNight);
    }

    const audioX = this.phase === 'playing' ? this.physicsState.x : PAGODA_CENTER.x;
    const audioY = this.phase === 'playing' ? this.physicsState.y : 1.0;
    const audioZ = this.phase === 'playing' ? this.physicsState.z : PAGODA_CENTER.z;
    this.riverAudio.update(this.audioManager, audioX, audioY, audioZ, dayNight, weather);
    this.templeBellAudio.update(dt, this.audioManager, audioX, audioY, audioZ, dayNight, weather);
    this.ambientAudio.update(this.audioManager, audioX, audioY, audioZ, dayNight, weather);
    this.musicAudio.update(this.audioManager, audioX, audioY, audioZ, dayNight, weather);
    this.wildlifeAudio.update(dt, this.audioManager, audioX, audioY, audioZ, dayNight, weather);
    this.weatherAudio.update(this.audioManager, audioX, audioY, audioZ, weather, wind);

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
      const wPrompt = this.interactables.findNearest(this.physicsState.x, this.physicsState.z)?.prompt ?? null;
      this.lastPromptWorldId = wPrompt?.id ?? '';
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
    if (this.scene && !this.disposed) {
      this.renderer.render(this.scene, this.camera);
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
    if (!this.pointerLocked && !this.settings.touchControlsEnabled) {
      this.requestPointerLock();
    }
  };

  private onCanvasWheel = (e: WheelEvent): void => {
    if (this.phase !== 'playing') return;
    if (this.cameraRig.getMode() !== 'third-person') return;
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

    if (this.pointerLocked) {
      this.targetYaw -= e.movementX * sens;
      this.targetPitch = clamp(this.targetPitch - e.movementY * sens, -1.35, 1.35);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.targetYaw -= dx * sens * 1.4;
      this.targetPitch = clamp(this.targetPitch - dy * sens * 1.4, -1.35, 1.35);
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

    // Damped mouse look smoothing
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 24, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 24, dt);

    const dynColliders = this.interactables?.getDynamicColliders();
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

    this.interactables?.update(dt);
    this.syncCameraToPlayer(dt, dynColliders);
    this.characterRig?.update(this.physicsState, this.cameraRig.getCameraBlend(), dt);
    document.body.dataset.playerGait = this.physicsState.gait;
  }

  private syncCameraToPlayer(dt: number, dynColliders?: ReadonlyArray<WorldCollider>): void {
    const fovChanged = this.cameraRig.update(
      this.camera,
      this.physicsState,
      this.pitch,
      this.settings.headBobEnabled,
      this.colliders,
      dynColliders,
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
    const camMode = this.cameraRig.getMode();
    document.body.dataset.cameraMode = camMode;
    document.body.dataset.playerGait = this.physicsState.gait;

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
      this.updateShadowCenter(PAGODA_CENTER.x, 1, PAGODA_CENTER.z);
    } else if (this.phase === 'playing') {
      this.stepPlayer(dt);

      const npcPrompt = this.npcManager
        ? this.npcManager.update(
            dt,
            this.physicsState.x,
            this.physicsState.y,
            this.physicsState.z,
            this.yaw,
          )
        : null;
      const nextNpcId = npcPrompt?.npcId ?? '';
      if (nextNpcId !== this.lastPromptNpcId) {
        this.lastPromptNpcId = nextNpcId;
        this.callbacks.onNpcPrompt?.(npcPrompt);
      }

      if (this.interactables) {
        const wHit = this.interactables.findNearest(this.physicsState.x, this.physicsState.z);
        const wPrompt = wHit?.prompt ?? null;
        const nextWorldId = wPrompt ? `${wPrompt.id}:${wPrompt.actionLabel}` : '';
        if (nextWorldId !== this.lastPromptWorldId) {
          this.lastPromptWorldId = nextWorldId;
          this.callbacks.onWorldPrompt?.(wPrompt);
        }
      }

      this.updateShadowCenter(this.physicsState.x, this.physicsState.y, this.physicsState.z);
      if (now - this.lastTelemetryTime > 85) {
        this.lastTelemetryTime = now;
        this.emitTelemetryNow();
      }
    }

    if (this.csm) {
      this.csm.update();
    }

    this.renderer.render(this.scene, this.camera);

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
    this.interactables?.dispose();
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
    this.renderer?.dispose();
    if (this.renderer?.domElement?.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
