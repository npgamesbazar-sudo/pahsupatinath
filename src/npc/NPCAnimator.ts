import * as THREE from 'three';
import type { NpcAnimationClipName } from '../types/explorer';

function quatKeys(anglesRad: Array<[number, number, number]>): number[] {
  const out: number[] = [];
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  for (const [rx, ry, rz] of anglesRad) {
    e.set(rx, ry, rz, 'XYZ');
    q.setFromEuler(e);
    out.push(q.x, q.y, q.z, q.w);
  }
  return out;
}

function makeClipSet(): Record<NpcAnimationClipName, THREE.AnimationClip> {
  // 1. IDLE (2.4s calm breathing + gentle look drift)
  const idleTimes = [0, 0.6, 1.2, 1.8, 2.4];
  const idleClip = new THREE.AnimationClip('idle', 2.4, [
    new THREE.VectorKeyframeTrack('hips.position', idleTimes, [
      0, 0.86, 0,
      0, 0.864, 0,
      0, 0.86, 0,
      0, 0.858, 0,
      0, 0.86, 0,
    ]),
    new THREE.QuaternionKeyframeTrack(
      'spine.quaternion',
      idleTimes,
      quatKeys([
        [0, 0, 0],
        [-0.02, 0.015, 0],
        [0, 0, 0],
        [-0.015, -0.015, 0],
        [0, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'head.quaternion',
      idleTimes,
      quatKeys([
        [0, 0.04, 0],
        [-0.03, -0.05, 0],
        [0, 0.02, 0],
        [0.02, 0.08, 0],
        [0, 0.04, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmL.quaternion',
      idleTimes,
      quatKeys([
        [0.04, 0, 0.08],
        [0.06, 0, 0.09],
        [0.04, 0, 0.08],
        [0.02, 0, 0.07],
        [0.04, 0, 0.08],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmR.quaternion',
      idleTimes,
      quatKeys([
        [0.03, 0, -0.08],
        [0.01, 0, -0.07],
        [0.03, 0, -0.08],
        [0.05, 0, -0.09],
        [0.03, 0, -0.08],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmL.quaternion',
      idleTimes,
      quatKeys([
        [0.18, 0, 0],
        [0.22, 0, 0],
        [0.18, 0, 0],
        [0.16, 0, 0],
        [0.18, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmR.quaternion',
      idleTimes,
      quatKeys([
        [0.18, 0, 0],
        [0.15, 0, 0],
        [0.18, 0, 0],
        [0.21, 0, 0],
        [0.18, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighL.quaternion',
      idleTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighR.quaternion',
      idleTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinL.quaternion',
      idleTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinR.quaternion',
      idleTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
  ]);

  // 2. WALK (1.0s natural human gait: positive thigh X swings leg forward toward -Z)
  const walkTimes = [0, 0.25, 0.5, 0.75, 1.0];
  const walkClip = new THREE.AnimationClip('walk', 1.0, [
    new THREE.VectorKeyframeTrack('hips.position', walkTimes, [
      0, 0.85, 0,
      0, 0.885, 0,
      0, 0.85, 0,
      0, 0.885, 0,
      0, 0.85, 0,
    ]),
    new THREE.QuaternionKeyframeTrack(
      'spine.quaternion',
      walkTimes,
      quatKeys([
        [-0.04, 0.05, 0],
        [-0.02, 0, 0],
        [-0.04, -0.05, 0],
        [-0.02, 0, 0],
        [-0.04, 0.05, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'head.quaternion',
      walkTimes,
      quatKeys([
        [0.02, -0.03, 0],
        [0.01, 0, 0],
        [0.02, 0.03, 0],
        [0.01, 0, 0],
        [0.02, -0.03, 0],
      ]),
    ),
    // Counter-swing legs & arms
    new THREE.QuaternionKeyframeTrack(
      'thighL.quaternion',
      walkTimes,
      quatKeys([
        [0.44, 0, 0],
        [0.02, 0, 0],
        [-0.38, 0, 0],
        [0.18, 0, 0],
        [0.44, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinL.quaternion',
      walkTimes,
      quatKeys([
        [-0.08, 0, 0],
        [-0.14, 0, 0],
        [-0.32, 0, 0],
        [-0.62, 0, 0],
        [-0.08, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighR.quaternion',
      walkTimes,
      quatKeys([
        [-0.38, 0, 0],
        [0.18, 0, 0],
        [0.44, 0, 0],
        [0.02, 0, 0],
        [-0.38, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinR.quaternion',
      walkTimes,
      quatKeys([
        [-0.32, 0, 0],
        [-0.62, 0, 0],
        [-0.08, 0, 0],
        [-0.14, 0, 0],
        [-0.32, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmL.quaternion',
      walkTimes,
      quatKeys([
        [-0.28, 0, 0.07],
        [0.02, 0, 0.08],
        [0.32, 0, 0.07],
        [0.04, 0, 0.08],
        [-0.28, 0, 0.07],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmL.quaternion',
      walkTimes,
      quatKeys([
        [0.24, 0, 0],
        [0.32, 0, 0],
        [0.48, 0, 0],
        [0.3, 0, 0],
        [0.24, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmR.quaternion',
      walkTimes,
      quatKeys([
        [0.32, 0, -0.07],
        [0.04, 0, -0.08],
        [-0.28, 0, -0.07],
        [0.02, 0, -0.08],
        [0.32, 0, -0.07],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmR.quaternion',
      walkTimes,
      quatKeys([
        [0.48, 0, 0],
        [0.3, 0, 0],
        [0.24, 0, 0],
        [0.32, 0, 0],
        [0.48, 0, 0],
      ]),
    ),
  ]);

  // 3. LOOK (3.2s temple / river viewing posture)
  const lookTimes = [0, 0.8, 1.6, 2.4, 3.2];
  const lookClip = new THREE.AnimationClip('look', 3.2, [
    new THREE.VectorKeyframeTrack('hips.position', lookTimes, [
      0, 0.86, 0, 0, 0.862, 0, 0, 0.86, 0, 0, 0.862, 0, 0, 0.86, 0,
    ]),
    new THREE.QuaternionKeyframeTrack(
      'spine.quaternion',
      lookTimes,
      quatKeys([
        [0.02, 0, 0],
        [0.04, 0.06, 0],
        [0.05, 0, 0],
        [0.03, -0.07, 0],
        [0.02, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'head.quaternion',
      lookTimes,
      quatKeys([
        [0.08, 0, 0],
        [0.14, 0.24, 0],
        [0.16, 0.02, 0],
        [0.12, -0.25, 0],
        [0.08, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmL.quaternion',
      lookTimes,
      quatKeys([
        [0.08, 0, 0.1],
        [0.1, 0, 0.12],
        [0.08, 0, 0.1],
        [0.06, 0, 0.09],
        [0.08, 0, 0.1],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmR.quaternion',
      lookTimes,
      quatKeys([
        [0.06, 0, -0.1],
        [0.08, 0, -0.09],
        [0.1, 0, -0.11],
        [0.07, 0, -0.1],
        [0.06, 0, -0.1],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmL.quaternion',
      lookTimes,
      quatKeys([[0.22, 0, 0], [0.26, 0, 0], [0.22, 0, 0], [0.2, 0, 0], [0.22, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmR.quaternion',
      lookTimes,
      quatKeys([[0.22, 0, 0], [0.2, 0, 0], [0.28, 0, 0], [0.24, 0, 0], [0.22, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighL.quaternion',
      lookTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighR.quaternion',
      lookTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinL.quaternion',
      lookTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinR.quaternion',
      lookTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
  ]);

  // 4. TALK (2.0s natural conversational hand & head gestures)
  const talkTimes = [0, 0.5, 1.0, 1.5, 2.0];
  const talkClip = new THREE.AnimationClip('talk', 2.0, [
    new THREE.VectorKeyframeTrack('hips.position', talkTimes, [
      0, 0.86, 0, 0, 0.862, 0, 0, 0.858, 0, 0, 0.863, 0, 0, 0.86, 0,
    ]),
    new THREE.QuaternionKeyframeTrack(
      'spine.quaternion',
      talkTimes,
      quatKeys([
        [-0.03, 0.04, 0],
        [-0.01, -0.04, 0],
        [-0.04, 0.02, 0],
        [0, 0.05, 0],
        [-0.03, 0.04, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'head.quaternion',
      talkTimes,
      quatKeys([
        [-0.06, 0.08, 0],
        [0.03, -0.06, 0],
        [-0.08, 0.03, 0],
        [0.02, -0.09, 0],
        [-0.06, 0.08, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmL.quaternion',
      talkTimes,
      quatKeys([
        [0.24, 0, 0.14],
        [0.42, -0.1, 0.18],
        [0.18, 0, 0.1],
        [0.32, 0.05, 0.15],
        [0.24, 0, 0.14],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmL.quaternion',
      talkTimes,
      quatKeys([
        [0.75, 0, 0],
        [1.15, 0, 0],
        [0.58, 0, 0],
        [0.92, 0, 0],
        [0.75, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmR.quaternion',
      talkTimes,
      quatKeys([
        [0.18, 0, -0.12],
        [0.22, 0, -0.1],
        [0.46, 0.12, -0.18],
        [0.26, 0, -0.14],
        [0.18, 0, -0.12],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmR.quaternion',
      talkTimes,
      quatKeys([
        [0.58, 0, 0],
        [0.65, 0, 0],
        [1.2, 0, 0],
        [0.78, 0, 0],
        [0.58, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighL.quaternion',
      talkTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighR.quaternion',
      talkTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinL.quaternion',
      talkTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinR.quaternion',
      talkTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
  ]);

  // 5. SIT (2.4s calm seated posture on temple steps / vendor stools)
  const sitTimes = [0, 1.2, 2.4];
  const sitClip = new THREE.AnimationClip('sit', 2.4, [
    new THREE.VectorKeyframeTrack('hips.position', sitTimes, [
      0, 0.48, 0, 0, 0.484, 0, 0, 0.48, 0,
    ]),
    new THREE.QuaternionKeyframeTrack(
      'spine.quaternion',
      sitTimes,
      quatKeys([
        [-0.08, 0, 0],
        [-0.1, 0.02, 0],
        [-0.08, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'head.quaternion',
      sitTimes,
      quatKeys([
        [0.04, 0.08, 0],
        [0.02, -0.1, 0],
        [0.04, 0.08, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighL.quaternion',
      sitTimes,
      quatKeys([
        [1.42, -0.08, 0],
        [1.42, -0.08, 0],
        [1.42, -0.08, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighR.quaternion',
      sitTimes,
      quatKeys([
        [1.42, 0.08, 0],
        [1.42, 0.08, 0],
        [1.42, 0.08, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinL.quaternion',
      sitTimes,
      quatKeys([
        [-1.38, 0, 0],
        [-1.38, 0, 0],
        [-1.38, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinR.quaternion',
      sitTimes,
      quatKeys([
        [-1.38, 0, 0],
        [-1.38, 0, 0],
        [-1.38, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmL.quaternion',
      sitTimes,
      quatKeys([
        [0.24, 0, 0.09],
        [0.27, 0, 0.1],
        [0.24, 0, 0.09],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmR.quaternion',
      sitTimes,
      quatKeys([
        [0.24, 0, -0.09],
        [0.22, 0, -0.09],
        [0.24, 0, -0.09],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmL.quaternion',
      sitTimes,
      quatKeys([[0.62, 0, 0], [0.66, 0, 0], [0.62, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmR.quaternion',
      sitTimes,
      quatKeys([[0.62, 0, 0], [0.6, 0, 0], [0.62, 0, 0]]),
    ),
  ]);

  // 6. GREET (1.6s Namaste bow — palms brought together at chest + respectful head bow)
  const greetTimes = [0, 0.4, 1.05, 1.6];
  const greetClip = new THREE.AnimationClip('greet', 1.6, [
    new THREE.VectorKeyframeTrack('hips.position', greetTimes, [
      0, 0.86, 0, 0, 0.855, 0, 0, 0.855, 0, 0, 0.86, 0,
    ]),
    new THREE.QuaternionKeyframeTrack(
      'spine.quaternion',
      greetTimes,
      quatKeys([
        [0, 0, 0],
        [-0.18, 0, 0],
        [-0.18, 0, 0],
        [0, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'head.quaternion',
      greetTimes,
      quatKeys([
        [0, 0, 0],
        [-0.16, 0, 0],
        [-0.16, 0, 0],
        [0, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmL.quaternion',
      greetTimes,
      quatKeys([
        [0.06, 0, 0.08],
        [0.52, -0.25, -0.24],
        [0.52, -0.25, -0.24],
        [0.06, 0, 0.08],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'upperArmR.quaternion',
      greetTimes,
      quatKeys([
        [0.06, 0, -0.08],
        [0.52, 0.25, 0.24],
        [0.52, 0.25, 0.24],
        [0.06, 0, -0.08],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmL.quaternion',
      greetTimes,
      quatKeys([
        [0.2, 0, 0],
        [1.45, 0, -0.22],
        [1.45, 0, -0.22],
        [0.2, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'forearmR.quaternion',
      greetTimes,
      quatKeys([
        [0.2, 0, 0],
        [1.45, 0, 0.22],
        [1.45, 0, 0.22],
        [0.2, 0, 0],
      ]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighL.quaternion',
      greetTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'thighR.quaternion',
      greetTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinL.quaternion',
      greetTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
    new THREE.QuaternionKeyframeTrack(
      'shinR.quaternion',
      greetTimes,
      quatKeys([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    ),
  ]);

  return {
    idle: idleClip,
    walk: walkClip,
    look: lookClip,
    talk: talkClip,
    sit: sitClip,
    greet: greetClip,
  };
}

let cachedClips: Record<NpcAnimationClipName, THREE.AnimationClip> | null = null;
function getSharedClips(): Record<NpcAnimationClipName, THREE.AnimationClip> {
  if (!cachedClips) {
    cachedClips = makeClipSet();
  }
  return cachedClips;
}

export class NPCAnimator {
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<NpcAnimationClipName, THREE.AnimationAction>();
  private currentClip: NpcAnimationClipName = 'idle';
  private lodAccumulator = 0;

  constructor(
    rigRoot: THREE.Object3D,
    externalClips?: THREE.AnimationClip[],
    phaseOffsetSec = 0,
  ) {
    this.mixer = new THREE.AnimationMixer(rigRoot);
    const clips = getSharedClips();

    for (const key of Object.keys(clips) as NpcAnimationClipName[]) {
      // If external GLB clips exist, match by lowercase clip name fallback to shared clip
      const matched =
        externalClips && externalClips.length > 0
          ? externalClips.find((c) => c.name.toLowerCase().includes(key)) ?? clips[key]
          : clips[key];

      const action = this.mixer.clipAction(matched);
      if (key === 'greet') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      this.actions.set(key, action);
    }

    const initial = this.actions.get('idle')!;
    initial.play();
    if (phaseOffsetSec > 0) {
      this.mixer.update(phaseOffsetSec);
    }
  }

  public getCurrentClip(): NpcAnimationClipName {
    return this.currentClip;
  }

  public playClip(nextClip: NpcAnimationClipName, fadeSec = 0.28, timeScale = 1): void {
    const nextAction = this.actions.get(nextClip);
    if (!nextAction) return;

    if (this.currentClip === nextClip) {
      nextAction.timeScale = timeScale;
      return;
    }

    const prevAction = this.actions.get(this.currentClip);
    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveTimeScale(timeScale);
    nextAction.setEffectiveWeight(1);
    nextAction.play();

    if (prevAction) {
      nextAction.crossFadeFrom(prevAction, fadeSec, false);
    }
    this.currentClip = nextClip;
  }

  public setWalkSpeedScale(walkSpeedMps: number): void {
    if (this.currentClip === 'walk') {
      const action = this.actions.get('walk');
      if (action) {
        action.timeScale = THREE.MathUtils.clamp(walkSpeedMps / 1.25, 0.55, 1.45);
      }
    }
  }

  /**
   * Updates AnimationMixer with distance-based LOD:
   * - `< 38m`: full rate every frame
   * - `38m..90m`: ~15Hz throttled batch update
   * - `> 90m`: paused (saves CPU for far valley visitors)
   */
  public update(dt: number, distToPlayer: number): void {
    if (distToPlayer > 90) {
      return;
    }
    if (distToPlayer <= 38) {
      this.lodAccumulator = 0;
      this.mixer.update(dt);
      return;
    }

    this.lodAccumulator += dt;
    if (this.lodAccumulator >= 0.066) {
      this.mixer.update(this.lodAccumulator);
      this.lodAccumulator = 0;
    }
  }

  public dispose(): void {
    this.mixer.stopAllAction();
  }
}
