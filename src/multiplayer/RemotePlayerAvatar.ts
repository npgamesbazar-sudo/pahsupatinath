import * as THREE from 'three';
import {
  createProceduralHumanRig,
  type ArticulatedHumanRig,
} from '../npc/characterRigBuilder';
import { getAvatarAppearanceProfile, getSharedAvatarAnimationClips } from './AvatarCatalog';
import {
  REMOTE_AVATAR_VISIBILITY_RADIUS_M,
  shortestAngleDelta,
  type AvatarPresetId,
  type PlayerSyncGait,
  type RemotePlayerState,
} from './mpTypes';

function createNameplateSprite(
  displayName: string,
  isHost: boolean,
  isSpeaking: boolean,
): {
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  material: THREE.SpriteMaterial;
  redraw: (name: string, host: boolean, speaking: boolean) => void;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 84;
  const ctx = canvas.getContext('2d')!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;

  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    opacity: 0.96,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.96, 0.21, 1);

  const redraw = (name: string, host: boolean, speaking: boolean) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const prefix = host ? '★ ' : '';
    const suffix = speaking ? '  ◉' : '';
    const label = `${prefix}${name}${suffix}`;

    ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
    const textWidth = Math.min(330, Math.ceil(ctx.measureText(label).width));
    const pillW = Math.max(120, textWidth + 36);
    const pillH = 52;
    const x = (canvas.width - pillW) / 2;
    const y = (canvas.height - pillH) / 2;

    // Warm obsidian backing with gold/emerald highlight border
    ctx.fillStyle = 'rgba(21, 18, 15, 0.86)';
    ctx.beginPath();
    ctx.roundRect(x, y, pillW, pillH, 10);
    ctx.fill();

    ctx.lineWidth = speaking ? 3 : 2;
    ctx.strokeStyle = speaking
      ? 'rgba(136, 212, 148, 0.92)'
      : host
        ? 'rgba(243, 213, 139, 0.85)'
        : 'rgba(212, 162, 58, 0.55)';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = speaking ? '#b9efc0' : host ? '#f7dfa0' : '#f5efe6';
    ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 1, 336);
    texture.needsUpdate = true;
  };

  redraw(displayName, isHost, isSpeaking);
  return { sprite, texture, material, redraw };
}

export class RemotePlayerAvatar {
  public readonly id: string;
  public readonly root = new THREE.Group();

  private rig!: ArticulatedHumanRig;
  private mixer!: THREE.AnimationMixer;
  private actions!: Record<PlayerSyncGait, THREE.AnimationAction>;
  private currentClip: PlayerSyncGait = 'idle';

  private avatarId: AvatarPresetId;
  private displayName: string;
  private isHost = false;
  private isSpeaking = false;

  private nameplate: ReturnType<typeof createNameplateSprite>;

  // Smooth target & interpolated spatial state
  private targetX: number;
  private targetY: number;
  private targetZ: number;
  private targetYaw: number;
  private targetVx: number;
  private targetVz: number;
  private targetSpeed: number;
  private targetGait: PlayerSyncGait;
  private lastPacketMs: number;

  private curX: number;
  private curY: number;
  private curZ: number;
  private curYaw: number;

  // Smooth join / leave appearance scale transition
  private appearAlpha = 0.05;
  private despawning = false;
  private disposed = false;

  constructor(initial: RemotePlayerState, isHost = false) {
    this.id = initial.id;
    this.avatarId = initial.avatarId;
    this.displayName = initial.displayName;
    this.isHost = isHost;

    this.targetX = initial.x;
    this.targetY = initial.y;
    this.targetZ = initial.z;
    this.targetYaw = initial.yaw;
    this.targetVx = initial.vx;
    this.targetVz = initial.vz;
    this.targetSpeed = initial.speed;
    this.targetGait = initial.gait;
    this.lastPacketMs = performance.now();

    this.curX = initial.x;
    this.curY = initial.y;
    this.curZ = initial.z;
    this.curYaw = initial.yaw;

    this.root.name = `RemotePlayer-${initial.id}`;
    this.root.position.set(this.curX, this.curY, this.curZ);
    this.root.rotation.y = this.curYaw;

    this.buildRig(initial.avatarId);

    this.nameplate = createNameplateSprite(this.displayName, this.isHost, this.isSpeaking);
    this.nameplate.sprite.position.set(0, 1.98, 0);
    this.root.add(this.nameplate.sprite);
  }

  private buildRig(presetId: AvatarPresetId): void {
    const profile = getAvatarAppearanceProfile(presetId);
    this.rig = createProceduralHumanRig(profile);
    this.root.add(this.rig.root);

    this.mixer = new THREE.AnimationMixer(this.rig.rigRoot);
    const clips = getSharedAvatarAnimationClips();
    this.actions = {
      idle: this.mixer.clipAction(clips.idle),
      walk: this.mixer.clipAction(clips.walk),
      run: this.mixer.clipAction(clips.run),
      sprint: this.mixer.clipAction(clips.sprint),
      crouch: this.mixer.clipAction(clips.crouch),
      jump: this.mixer.clipAction(clips.jump),
      fall: this.mixer.clipAction(clips.fall),
      land: this.mixer.clipAction(clips.land),
      sit: this.mixer.clipAction(clips.sit),
    };

    this.actions.jump.setLoop(THREE.LoopOnce, 1);
    this.actions.jump.clampWhenFinished = true;
    this.actions.land.setLoop(THREE.LoopOnce, 1);
    this.actions.land.clampWhenFinished = true;

    this.currentClip = 'idle';
    this.actions.idle.play();
  }

  public applyNetworkState(state: RemotePlayerState, isHost?: boolean, isSpeaking?: boolean): void {
    this.despawning = false;

    if (state.avatarId !== this.avatarId) {
      this.avatarId = state.avatarId;
      this.mixer.stopAllAction();
      this.root.remove(this.rig.root);
      this.rig.dispose();
      this.buildRig(state.avatarId);
    }

    const hostVal = isHost ?? this.isHost;
    const speakVal = isSpeaking ?? this.isSpeaking;
    if (
      state.displayName !== this.displayName ||
      hostVal !== this.isHost ||
      speakVal !== this.isSpeaking
    ) {
      this.displayName = state.displayName;
      this.isHost = hostVal;
      this.isSpeaking = speakVal;
      this.nameplate.redraw(this.displayName, this.isHost, this.isSpeaking);
    }

    // Snap immediately if teleported > 22m
    const jumpDist = Math.hypot(state.x - this.curX, state.z - this.curZ);
    if (jumpDist > 22) {
      this.curX = state.x;
      this.curY = state.y;
      this.curZ = state.z;
      this.curYaw = state.yaw;
    }

    this.targetX = state.x;
    this.targetY = state.y;
    this.targetZ = state.z;
    this.targetYaw = state.yaw;
    this.targetVx = state.vx;
    this.targetVz = state.vz;
    this.targetSpeed = state.speed;
    this.targetGait = state.gait;
    this.lastPacketMs = performance.now();
  }

  public setRosterFlags(isHost: boolean, isSpeaking: boolean): void {
    if (isHost === this.isHost && isSpeaking === this.isSpeaking) return;
    this.isHost = isHost;
    this.isSpeaking = isSpeaking;
    this.nameplate.redraw(this.displayName, this.isHost, this.isSpeaking);
  }

  public startDespawn(): void {
    this.despawning = true;
  }

  public isReadyToRemove(): boolean {
    return this.despawning && this.appearAlpha <= 0.02;
  }

  public getPosition(): { x: number; y: number; z: number } {
    return { x: this.curX, y: this.curY, z: this.curZ };
  }

  private transitionClip(next: PlayerSyncGait): void {
    if (next === this.currentClip) return;
    const prevAction = this.actions[this.currentClip];
    const nextAction = this.actions[next];
    if (!nextAction) return;
    const fadeSec =
      next === 'jump' || next === 'land' ? 0.08 : next === 'crouch' || next === 'sit' ? 0.14 : 0.16;
    nextAction.reset();
    nextAction.setEffectiveWeight(1);
    nextAction.play();
    prevAction?.crossFadeTo(nextAction, fadeSec, true);
    this.currentClip = next;
  }

  public update(dt: number, localPlayerX: number, localPlayerZ: number): void {
    if (this.disposed) return;

    // Gentle dead-reckoning capped at 180ms so smooth movement doesn't overshoot on pause
    const ageSec = Math.min(0.18, Math.max(0, (performance.now() - this.lastPacketMs) / 1000));
    const predX = this.targetX + this.targetVx * ageSec * 0.55;
    const predZ = this.targetZ + this.targetVz * ageSec * 0.55;

    const posBlend = 1 - Math.exp(-12.5 * dt);
    const yawBlend = 1 - Math.exp(-14.0 * dt);

    this.curX += (predX - this.curX) * posBlend;
    this.curY += (this.targetY - this.curY) * posBlend;
    this.curZ += (predZ - this.curZ) * posBlend;
    this.curYaw += shortestAngleDelta(this.curYaw, this.targetYaw) * yawBlend;

    this.root.position.set(this.curX, this.curY, this.curZ);
    this.root.rotation.y = this.curYaw;

    // Appear / disappear scale & nameplate opacity animation
    const alphaTarget = this.despawning ? 0 : 1;
    const alphaBlend = 1 - Math.exp(-10 * dt);
    this.appearAlpha += (alphaTarget - this.appearAlpha) * alphaBlend;
    const s = Math.max(0.01, this.appearAlpha);
    this.rig.root.scale.set(s, s, s);
    this.nameplate.material.opacity = this.appearAlpha * 0.96;

    // Distance-based visibility & close-range camera head-clipping guard
    const distToLocal = Math.hypot(this.curX - localPlayerX, this.curZ - localPlayerZ);
    const inVisibleRadius = distToLocal <= REMOTE_AVATAR_VISIBILITY_RADIUS_M;
    this.root.visible = inVisibleRadius && this.appearAlpha > 0.02;
    this.rig.root.visible = distToLocal >= 0.72;
    this.nameplate.sprite.visible = distToLocal >= 0.9 && distToLocal <= 55;

    if (!this.root.visible) return;

    this.transitionClip(this.targetGait);

    let timeScale = 1.0;
    if (this.targetGait === 'walk') {
      timeScale = THREE.MathUtils.clamp(this.targetSpeed / 2.25, 0.55, 1.45);
    } else if (this.targetGait === 'run') {
      timeScale = THREE.MathUtils.clamp(this.targetSpeed / 4.3, 0.72, 1.5);
    } else if (this.targetGait === 'sprint') {
      timeScale = THREE.MathUtils.clamp(this.targetSpeed / 6.8, 0.85, 1.65);
    } else if (this.targetGait === 'crouch') {
      timeScale =
        this.targetSpeed > 0.12 ? THREE.MathUtils.clamp(this.targetSpeed / 1.9, 0.45, 1.35) : 0.15;
    }

    const active = this.actions[this.currentClip];
    if (active) active.timeScale = timeScale;
    this.mixer.update(dt);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.stopAllAction();
    this.rig.dispose();
    this.nameplate.texture.dispose();
    this.nameplate.material.dispose();
  }
}
