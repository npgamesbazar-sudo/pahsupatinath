import type { AudioManager } from '../audio/AudioManager';
import type { TempleBellController } from '../audio/TempleBellController';
import type { InteractionSubtitle } from '../types/explorer';
import type { InteractableObject } from './InteractableObject';

export interface InteractionFeedbackDeps {
  audioManager: AudioManager;
  templeBellAudio: TempleBellController;
  onSubtitle?: (subtitle: InteractionSubtitle | null) => void;
}

/**
 * Coordinates spatial Web Audio cues and optional accessibility subtitle toasts
 * when the explorer interacts with bells, wheels, doors, lamps, plaques, or journal discoveries.
 */
export class InteractionFeedback {
  private readonly deps: InteractionFeedbackDeps;

  constructor(deps: InteractionFeedbackDeps) {
    this.deps = deps;
  }

  public emitSubtitle(
    id: string,
    text: string,
    tone: InteractionSubtitle['tone'],
    durationMs = 2800,
  ): void {
    this.deps.onSubtitle?.({
      id: `${id}-${Date.now()}`,
      text,
      tone,
      expiresAtMs: Date.now() + durationMs,
    });
  }

  public playBellFeedback(
    obj: InteractableObject,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    this.deps.audioManager.unlockFromUserGesture();
    if (obj.bell) {
      this.deps.templeBellAudio.ringInteractiveBell(
        this.deps.audioManager,
        obj.id,
        obj.worldX,
        obj.worldY,
        obj.worldZ,
        playerX,
        playerY,
        playerZ,
        obj.bell.pitch,
        obj.bell.deepTone,
      );
    }
    this.emitSubtitle(
      obj.id,
      obj.bell?.deepTone
        ? `[Bronze Bell] Deep resonance from ${obj.title}`
        : `[Bronze Bell] Clear chime from ${obj.title}`,
      'bell',
      2900,
    );
  }

  public playRemoteBellFeedback(
    obj: InteractableObject,
    playerX: number,
    playerY: number,
    playerZ: number,
    actorName?: string,
  ): void {
    if (obj.bell && this.deps.audioManager.isUnlocked()) {
      this.deps.templeBellAudio.ringInteractiveBell(
        this.deps.audioManager,
        obj.id,
        obj.worldX,
        obj.worldY,
        obj.worldZ,
        playerX,
        playerY,
        playerZ,
        obj.bell.pitch,
        obj.bell.deepTone,
      );
    }
    this.emitSubtitle(
      obj.id,
      actorName
        ? `[Shared Sanctuary] ${actorName} rang ${obj.title}`
        : `[Shared Sanctuary] ${obj.title} resonated nearby`,
      'bell',
      2800,
    );
  }

  public playPrayerWheelFeedback(
    obj: InteractableObject,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    this.deps.audioManager.unlockFromUserGesture();
    this.deps.templeBellAudio.playPrayerWheelSpin(
      this.deps.audioManager,
      obj.worldX,
      obj.worldY,
      obj.worldZ,
      playerX,
      playerY,
      playerZ,
    );
    this.emitSubtitle(
      obj.id,
      `[Prayer Wheels] Brass cylinders turning smoothly at ${obj.title}`,
      'wheel',
      2600,
    );
  }

  public playGateFeedback(
    obj: InteractableObject,
    opening: boolean,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    this.deps.audioManager.unlockFromUserGesture();
    this.deps.templeBellAudio.playGateSound(
      this.deps.audioManager,
      obj.worldX,
      obj.worldY,
      obj.worldZ,
      playerX,
      playerY,
      playerZ,
      opening,
    );
    this.emitSubtitle(
      obj.id,
      opening ? `[Timber Gate] ${obj.title} swung open` : `[Timber Gate] ${obj.title} latched closed`,
      'door',
      2400,
    );
  }

  public playGateBlockedFeedback(obj: InteractableObject, reason: string): void {
    this.emitSubtitle(obj.id, `[Gate Blocked] ${reason}`, 'locked', 2700);
  }

  public playLockedDoorFeedback(
    obj: InteractableObject,
    reason: string,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    this.deps.audioManager.unlockFromUserGesture();
    this.deps.templeBellAudio.playLockedDoorRattle(
      this.deps.audioManager,
      obj.worldX,
      obj.worldY,
      obj.worldZ,
      playerX,
      playerY,
      playerZ,
    );
    this.emitSubtitle(obj.id, `[Sanctum Closed] ${reason}`, 'locked', 3400);
  }

  public playLampFeedback(
    obj: InteractableObject,
    newlyLit: boolean,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    this.deps.audioManager.unlockFromUserGesture();
    this.deps.templeBellAudio.playLampKindle(
      this.deps.audioManager,
      obj.worldX,
      obj.worldY,
      obj.worldZ,
      playerX,
      playerY,
      playerZ,
    );
    this.emitSubtitle(
      obj.id,
      newlyLit
        ? `[Sacred Lamp] Brass oil wick kindled at ${obj.title}`
        : `[Sacred Lamp] Observing flame atop ${obj.title}`,
      'lamp',
      2600,
    );
  }

  public playJournalDiscoveryFeedback(
    title: string,
    playerX: number,
    playerY: number,
    playerZ: number,
  ): void {
    this.deps.templeBellAudio.playJournalDiscovery(
      this.deps.audioManager,
      playerX,
      playerY,
      playerZ,
    );
    this.emitSubtitle(
      'journal-discover',
      `[Journal Updated] Recorded: ${title}`,
      'journal',
      3000,
    );
  }
}
