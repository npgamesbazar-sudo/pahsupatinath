import * as THREE from 'three';
import { RemotePlayerAvatar } from './RemotePlayerAvatar';
import type { RemotePlayerState, RoomParticipant } from './mpTypes';

export class RemotePlayerManager {
  public readonly group = new THREE.Group();
  private readonly avatars = new Map<string, RemotePlayerAvatar>();

  constructor() {
    this.group.name = 'MultiplayerRemotePlayers';
  }

  public syncFullRoster(
    players: RemotePlayerState[],
    participants: RoomParticipant[],
    localPlayerId: string | null,
  ): void {
    const partMap = new Map(participants.map((p) => [p.id, p]));
    const activeIds = new Set<string>();

    for (const p of players) {
      if (p.id === localPlayerId) continue;
      activeIds.add(p.id);
      const part = partMap.get(p.id);
      const existing = this.avatars.get(p.id);
      if (existing) {
        existing.applyNetworkState(p, part?.isHost ?? false, part?.voiceSpeaking ?? false);
      } else {
        const avatar = new RemotePlayerAvatar(p, part?.isHost ?? false);
        avatar.setRosterFlags(part?.isHost ?? false, part?.voiceSpeaking ?? false);
        this.avatars.set(p.id, avatar);
        this.group.add(avatar.root);
      }
    }

    for (const [id, avatar] of this.avatars.entries()) {
      if (!activeIds.has(id)) {
        avatar.startDespawn();
      }
    }
  }

  public upsertPlayerState(
    state: RemotePlayerState,
    localPlayerId: string | null,
    isHost?: boolean,
    isSpeaking?: boolean,
  ): void {
    if (state.id === localPlayerId) return;
    const existing = this.avatars.get(state.id);
    if (existing) {
      existing.applyNetworkState(state, isHost, isSpeaking);
    } else {
      const avatar = new RemotePlayerAvatar(state, isHost ?? false);
      if (isSpeaking) avatar.setRosterFlags(isHost ?? false, true);
      this.avatars.set(state.id, avatar);
      this.group.add(avatar.root);
    }
  }

  public updateRosterFlags(participants: RoomParticipant[], localPlayerId: string | null): void {
    for (const part of participants) {
      if (part.id === localPlayerId) continue;
      const avatar = this.avatars.get(part.id);
      if (avatar) {
        avatar.setRosterFlags(part.isHost, part.voiceSpeaking);
      }
    }
  }

  public markPlayerLeft(playerId: string): void {
    const avatar = this.avatars.get(playerId);
    if (avatar) {
      avatar.startDespawn();
    }
  }

  public clearAll(): void {
    for (const avatar of this.avatars.values()) {
      this.group.remove(avatar.root);
      avatar.dispose();
    }
    this.avatars.clear();
  }

  public getRemoteCount(): number {
    return this.avatars.size;
  }

  public getPeerDistances(
    localX: number,
    localY: number,
    localZ: number,
  ): Map<string, number> {
    const dists = new Map<string, number>();
    for (const [id, avatar] of this.avatars.entries()) {
      const pos = avatar.getPosition();
      const d = Math.hypot(pos.x - localX, pos.y - localY, pos.z - localZ);
      dists.set(id, d);
    }
    return dists;
  }

  public update(dt: number, localX: number, localZ: number): void {
    for (const [id, avatar] of this.avatars.entries()) {
      avatar.update(dt, localX, localZ);
      if (avatar.isReadyToRemove()) {
        this.group.remove(avatar.root);
        avatar.dispose();
        this.avatars.delete(id);
      }
    }
  }

  public dispose(): void {
    this.clearAll();
  }
}
