import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import { getInteractableWorldPosition } from '../interaction/InteractionRegistry';
import type {
  QuestObjectiveProgress,
  QuestObjectiveSpec,
} from '../types/explorer';

export interface ObjectiveEvaluationContext {
  playerX: number;
  playerZ: number;
  currentZoneId: string;
  discoveredLandmarkIds: ReadonlySet<string>;
  visitedZoneIds: ReadonlySet<string>;
  readCardIds: ReadonlySet<string>;
  interactedObjectIds: ReadonlySet<string>;
}

/**
 * Resolves an objective's concrete world-space target coordinates (x, z) from
 * verified interactable registries or PASHUPATI_LANDMARKS. Never invents arbitrary coords.
 */
export function resolveObjectiveTargetPoint(
  spec: QuestObjectiveSpec,
  alreadyMatchedIds: ReadonlyArray<string> = [],
): { x: number; z: number; label: string; interactableId?: string; landmarkId?: string } | null {
  const matchedSet = new Set(alreadyMatchedIds);

  if (spec.anyInteractableIds && spec.anyInteractableIds.length > 0) {
    const preferredId =
      spec.anyInteractableIds.find((id) => !matchedSet.has(id)) ?? spec.anyInteractableIds[0];
    const pos = getInteractableWorldPosition(preferredId);
    if (pos) {
      return {
        x: pos.x,
        z: pos.z,
        label: pos.title,
        interactableId: preferredId,
        landmarkId: spec.landmarkId,
      };
    }
  }

  if (spec.anyLandmarkIds && spec.anyLandmarkIds.length > 0) {
    const preferredLmId =
      spec.anyLandmarkIds.find((id) => !matchedSet.has(id)) ?? spec.anyLandmarkIds[0];
    const lm = PASHUPATI_LANDMARKS.find((l) => l.id === preferredLmId);
    if (lm) {
      return {
        x: lm.spawnX,
        z: lm.spawnZ,
        label: lm.name,
        landmarkId: lm.id,
      };
    }
  }

  if (spec.landmarkId) {
    const lm = PASHUPATI_LANDMARKS.find((l) => l.id === spec.landmarkId);
    if (lm) {
      return {
        x: lm.spawnX,
        z: lm.spawnZ,
        label: lm.name,
        landmarkId: lm.id,
      };
    }
  }

  return null;
}

export function getObjectiveRequiredCount(spec: QuestObjectiveSpec): number {
  return Math.max(1, spec.requiredCount ?? 1);
}

/**
 * Pure evaluation of a single quest objective against live player/discovery/interaction state.
 */
export function evaluateObjectiveProgress(
  spec: QuestObjectiveSpec,
  existingMatches: ReadonlyArray<string>,
  ctx: ObjectiveEvaluationContext,
): QuestObjectiveProgress {
  const targetCount = getObjectiveRequiredCount(spec);
  const matched = new Set<string>(existingMatches);

  if (spec.type === 'read-info' && spec.anyInteractableIds) {
    for (const id of spec.anyInteractableIds) {
      if (ctx.readCardIds.has(id)) {
        matched.add(id);
      }
    }
  } else if (spec.type === 'interact' && spec.anyInteractableIds) {
    for (const id of spec.anyInteractableIds) {
      if (ctx.interactedObjectIds.has(id)) {
        matched.add(id);
      }
    }
  } else if (spec.type === 'location') {
    const candidateIds = spec.anyLandmarkIds?.length
      ? spec.anyLandmarkIds
      : spec.landmarkId
        ? [spec.landmarkId]
        : [];
    const radius = spec.arrivalRadiusM ?? 18;
    for (const lmId of candidateIds) {
      if (ctx.discoveredLandmarkIds.has(lmId) || ctx.visitedZoneIds.has(lmId)) {
        matched.add(lmId);
        continue;
      }
      if (ctx.currentZoneId === lmId) {
        matched.add(lmId);
        continue;
      }
      const lm = PASHUPATI_LANDMARKS.find((l) => l.id === lmId);
      if (lm) {
        const distToCenter = Math.hypot(ctx.playerX - lm.localX, ctx.playerZ - lm.localZ);
        const distToSpawn = Math.hypot(ctx.playerX - lm.spawnX, ctx.playerZ - lm.spawnZ);
        if (Math.min(distToCenter, distToSpawn) <= radius) {
          matched.add(lmId);
        }
      }
    }
  } else if (spec.type === 'landmark-count') {
    for (const lmId of ctx.discoveredLandmarkIds) {
      matched.add(lmId);
    }
  } else if (spec.type === 'zone-set' && spec.anyLandmarkIds) {
    for (const id of spec.anyLandmarkIds) {
      if (
        ctx.discoveredLandmarkIds.has(id) ||
        ctx.visitedZoneIds.has(id) ||
        ctx.currentZoneId === id
      ) {
        matched.add(id);
      }
    }
  }

  const matchedIds = Array.from(matched);
  const currentCount = Math.min(targetCount, matchedIds.length);
  return {
    objectiveId: spec.id,
    completed: currentCount >= targetCount,
    currentCount,
    targetCount,
    matchedIds,
  };
}
