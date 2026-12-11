import { bearingDegrees, bearingToCardinal } from '../geo/geoCoordinates';
import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import { getInteractableWorldPosition } from '../interaction/InteractionRegistry';
import type {
  GeoLandmark,
  GuidedTourStop,
  NavigationState,
  QuestRuntimeState,
} from '../types/explorer';
import { resolveObjectiveTargetPoint } from './QuestObjective';

export interface NavigationComputeInput {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  guidanceEnabled: boolean;
  tourActive: boolean;
  currentTourStop: GuidedTourStop | null;
  activeQuest: QuestRuntimeState | null;
  selectedLandmark: GeoLandmark | null;
}

/**
 * Normalizes an angle difference to [-PI, PI].
 */
export function normalizeSignedAngleRad(angleRad: number): number {
  let a = angleRad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Computes relative angle from the player's forward look vector (`yaw` in Three.js camera space
 * where forward is (-sin(yaw), -cos(yaw))) to a world target (targetX, targetZ).
 * Returns signed angle in [-PI, PI]: 0 = dead ahead, positive = target to right, negative = target to left.
 */
export function computeRelativeHeadingRad(
  playerX: number,
  playerZ: number,
  playerYaw: number,
  targetX: number,
  targetZ: number,
): number {
  const dx = targetX - playerX;
  const dz = targetZ - playerZ;
  if (dx * dx + dz * dz < 1e-6) return 0;

  // Player forward unit vector in PashupatiEngine: (-sin(yaw), -cos(yaw))
  const fwdX = -Math.sin(playerYaw);
  const fwdZ = -Math.cos(playerYaw);
  const rightX = Math.cos(playerYaw);
  const rightZ = -Math.sin(playerYaw);

  const forwardDot = dx * fwdX + dz * fwdZ;
  const rightDot = dx * rightX + dz * rightZ;
  return Math.atan2(rightDot, forwardDot);
}

/**
 * Builds gentle breadcrumb waypoints from player (x, z) to destination, routing across
 * the nearest verified Bagmati footbridge whenever crossing between west and east riverbanks.
 */
export function computeGuidanceRoutePoints(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): Array<[number, number]> {
  const dist = Math.hypot(toX - fromX, toZ - fromZ);
  if (dist < 4) return [[fromX, fromZ], [toX, toZ]];

  // Check if crossing core Bagmati river corridor around X = 18..36
  const westSide = (x: number) => x < 18;
  const eastSide = (x: number) => x > 32;
  if ((westSide(fromX) && eastSide(toX)) || (eastSide(fromX) && westSide(toX))) {
    // Route via North Courtyard Footbridge or Aryaghat Arch Bridge midpoint whichever is closer
    const bridges: Array<[number, number]> = [
      [24.2, 49.0], // North Courtyard Footbridge midpoint
      [12.6, 68.8], // Aryaghat Arch Bridge midpoint
    ];
    let bestBridge = bridges[0];
    let bestCost = Infinity;
    for (const [bx, bz] of bridges) {
      const cost = Math.hypot(bx - fromX, bz - fromZ) + Math.hypot(toX - bx, toZ - bz);
      if (cost < bestCost) {
        bestCost = cost;
        bestBridge = [bx, bz];
      }
    }
    return [
      [fromX, fromZ],
      bestBridge,
      [toX, toZ],
    ];
  }

  return [
    [fromX, fromZ],
    [toX, toZ],
  ];
}

export class QuestTracker {
  public computeNavigationState(input: NavigationComputeInput): NavigationState {
    let source: NavigationState['source'] = 'none';
    let label = '';
    let subtitle = '';
    let targetX = 0;
    let targetZ = 0;
    let landmarkId: string | undefined;
    let interactableId: string | undefined;

    // Priority 1: Educational Tour Mode active stop
    if (input.tourActive && input.currentTourStop) {
      const stop = input.currentTourStop;
      const suggested = stop.suggestedInteractableId
        ? getInteractableWorldPosition(stop.suggestedInteractableId)
        : null;
      const lm = PASHUPATI_LANDMARKS.find((l) => l.id === stop.landmarkId);

      if (suggested && stop.landmarkId !== 'aryaghat') {
        targetX = suggested.x;
        targetZ = suggested.z;
        interactableId = stop.suggestedInteractableId;
      } else if (stop.landmarkId === 'aryaghat') {
        // Safely target public west-bank Aryaghat overlook steps
        const overlook = getInteractableWorldPosition('viewpoint-aryaghat');
        targetX = overlook?.x ?? lm?.spawnX ?? -17.8;
        targetZ = overlook?.z ?? lm?.spawnZ ?? 72.5;
        interactableId = 'viewpoint-aryaghat';
      } else if (lm) {
        targetX = lm.spawnX;
        targetZ = lm.spawnZ;
      }

      if (lm || suggested) {
        source = 'tour';
        label = stop.title;
        subtitle = `Tour Stop ${stop.order}`;
        landmarkId = stop.landmarkId;
      }
    }

    // Priority 2: Active Quest current objective
    if (source === 'none' && input.activeQuest && input.activeQuest.status === 'active') {
      const idx = input.activeQuest.currentObjectiveIndex;
      const objSpec = input.activeQuest.spec.objectives[idx];
      const objProg = input.activeQuest.objectives[idx];
      if (objSpec) {
        const resolved = resolveObjectiveTargetPoint(objSpec, objProg?.matchedIds ?? []);
        if (resolved) {
          source = 'quest';
          label = objSpec.title;
          subtitle = input.activeQuest.spec.title;
          targetX = resolved.x;
          targetZ = resolved.z;
          landmarkId = resolved.landmarkId;
          interactableId = resolved.interactableId;
        } else if (objSpec.type === 'landmark-count') {
          // Point to nearest undiscovered landmark
          const matchedSet = new Set(objProg?.matchedIds ?? []);
          let bestLm: GeoLandmark | null = null;
          let bestDist = Infinity;
          for (const lm of PASHUPATI_LANDMARKS) {
            if (matchedSet.has(lm.id)) continue;
            const d = Math.hypot(lm.spawnX - input.playerX, lm.spawnZ - input.playerZ);
            if (d < bestDist) {
              bestDist = d;
              bestLm = lm;
            }
          }
          if (bestLm) {
            source = 'quest';
            label = `Explore ${bestLm.name}`;
            subtitle = objSpec.title;
            targetX = bestLm.spawnX;
            targetZ = bestLm.spawnZ;
            landmarkId = bestLm.id;
          }
        }
      }
    }

    // Priority 3: Player clicked a landmark pin on the Geographic Map
    if (source === 'none' && input.selectedLandmark) {
      source = 'landmark';
      label = input.selectedLandmark.name;
      subtitle = 'Selected Map Pin';
      targetX = input.selectedLandmark.spawnX;
      targetZ = input.selectedLandmark.spawnZ;
      landmarkId = input.selectedLandmark.id;
    }

    if (source === 'none') {
      return {
        hasDestination: false,
        guidanceEnabled: input.guidanceEnabled,
        source: 'none',
        label: '',
        subtitle: '',
        targetX: 0,
        targetZ: 0,
        distanceM: 0,
        bearingDeg: 0,
        cardinal: 'N',
        relativeYawRad: 0,
        routePointsXZ: [],
      };
    }

    const distanceM = Math.round(Math.hypot(targetX - input.playerX, targetZ - input.playerZ));
    const bearingDeg = Math.round(bearingDegrees(input.playerX, input.playerZ, targetX, targetZ));
    const cardinal = bearingToCardinal(bearingDeg);
    const relativeYawRad = computeRelativeHeadingRad(
      input.playerX,
      input.playerZ,
      input.playerYaw,
      targetX,
      targetZ,
    );
    const routePointsXZ = computeGuidanceRoutePoints(input.playerX, input.playerZ, targetX, targetZ);

    return {
      hasDestination: true,
      guidanceEnabled: input.guidanceEnabled,
      source,
      label,
      subtitle,
      targetX,
      targetZ,
      distanceM,
      bearingDeg,
      cardinal,
      relativeYawRad,
      routePointsXZ,
      landmarkId,
      interactableId,
    };
  }
}
