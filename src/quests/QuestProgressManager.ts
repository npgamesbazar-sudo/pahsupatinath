import type { ExplorationStats, QuestSaveData } from '../types/explorer';
import { BADGE_CATALOG, GUIDED_TOUR_STOPS, QUEST_CATALOG } from './Quest';

export const QUEST_STORAGE_KEY = 'pashupati.quests.v1';

const VALID_QUEST_IDS = new Set(QUEST_CATALOG.map((q) => q.id));
const VALID_BADGE_IDS = new Set(BADGE_CATALOG.map((b) => b.id));

export function createDefaultExplorationStats(): ExplorationStats {
  return {
    explorationPoints: 0,
    distanceWalkedM: 0,
    landmarksDiscoveredCount: 0,
    interactablesDiscoveredCount: 0,
    plaquesReadCount: 0,
    questsCompletedCount: 0,
    challengesCompletedCount: 0,
    toursCompletedCount: 0,
  };
}

export function createDefaultQuestSaveData(): QuestSaveData {
  return {
    version: 1,
    activeQuestId: 'quest-sacred-heart',
    completedQuestIds: [],
    objectiveMatches: {},
    discoveredLandmarkIds: [],
    visitedZoneIds: [],
    readCardIds: [],
    interactedObjectIds: [],
    tour: {
      active: false,
      paused: false,
      currentStopIndex: 0,
      visitedStopIds: [],
      completedTourCount: 0,
    },
    unlockedBadgeIds: {},
    stats: createDefaultExplorationStats(),
    preferences: {
      navigationGuidanceEnabled: true,
      tourSubtitlesEnabled: true,
    },
  };
}

function sanitizeStringArray(raw: unknown, allowedSet?: ReadonlySet<string>): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (typeof item !== 'string' || !item || seen.has(item)) continue;
    if (allowedSet && !allowedSet.has(item)) continue;
    seen.add(item);
    out.push(item);
  }
  return out;
}

function nonNegNumber(val: unknown, fallback = 0): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= 0 ? val : fallback;
}

export function sanitizeQuestSaveData(raw: unknown): QuestSaveData {
  const def = createDefaultQuestSaveData();
  if (!raw || typeof raw !== 'object') return def;
  const obj = raw as Partial<QuestSaveData>;

  const completedQuestIds = sanitizeStringArray(obj.completedQuestIds, VALID_QUEST_IDS);
  let activeQuestId: string | null =
    typeof obj.activeQuestId === 'string' && VALID_QUEST_IDS.has(obj.activeQuestId)
      ? obj.activeQuestId
      : obj.activeQuestId === null
        ? null
        : def.activeQuestId;
  if (activeQuestId && completedQuestIds.includes(activeQuestId)) {
    activeQuestId = null;
  }

  const objectiveMatches: Record<string, string[]> = {};
  if (obj.objectiveMatches && typeof obj.objectiveMatches === 'object') {
    for (const [k, v] of Object.entries(obj.objectiveMatches)) {
      if (typeof k === 'string') {
        objectiveMatches[k] = sanitizeStringArray(v);
      }
    }
  }

  const unlockedBadgeIds: Record<string, string> = {};
  if (obj.unlockedBadgeIds && typeof obj.unlockedBadgeIds === 'object') {
    for (const [badgeId, iso] of Object.entries(obj.unlockedBadgeIds)) {
      if (VALID_BADGE_IDS.has(badgeId) && typeof iso === 'string') {
        unlockedBadgeIds[badgeId] = iso;
      }
    }
  }

  const rawTour = (obj.tour && typeof obj.tour === 'object' ? obj.tour : {}) as Partial<
    QuestSaveData['tour']
  >;
  const maxStop = Math.max(0, GUIDED_TOUR_STOPS.length - 1);
  const stopIdx = Math.max(
    0,
    Math.min(maxStop, Math.floor(nonNegNumber(rawTour.currentStopIndex, 0))),
  );

  const rawStats = (obj.stats && typeof obj.stats === 'object' ? obj.stats : {}) as Partial<
    ExplorationStats
  >;
  const rawPrefs = (obj.preferences && typeof obj.preferences === 'object'
    ? obj.preferences
    : {}) as Partial<QuestSaveData['preferences']>;

  return {
    version: 1,
    activeQuestId,
    completedQuestIds,
    objectiveMatches,
    discoveredLandmarkIds: sanitizeStringArray(obj.discoveredLandmarkIds),
    visitedZoneIds: sanitizeStringArray(obj.visitedZoneIds),
    readCardIds: sanitizeStringArray(obj.readCardIds),
    interactedObjectIds: sanitizeStringArray(obj.interactedObjectIds),
    tour: {
      active: Boolean(rawTour.active),
      paused: Boolean(rawTour.paused),
      currentStopIndex: stopIdx,
      visitedStopIds: sanitizeStringArray(rawTour.visitedStopIds),
      completedTourCount: Math.floor(nonNegNumber(rawTour.completedTourCount, 0)),
    },
    unlockedBadgeIds,
    stats: {
      explorationPoints: Math.floor(nonNegNumber(rawStats.explorationPoints, 0)),
      distanceWalkedM: nonNegNumber(rawStats.distanceWalkedM, 0),
      landmarksDiscoveredCount: Math.floor(nonNegNumber(rawStats.landmarksDiscoveredCount, 0)),
      interactablesDiscoveredCount: Math.floor(
        nonNegNumber(rawStats.interactablesDiscoveredCount, 0),
      ),
      plaquesReadCount: Math.floor(nonNegNumber(rawStats.plaquesReadCount, 0)),
      questsCompletedCount: Math.floor(nonNegNumber(rawStats.questsCompletedCount, 0)),
      challengesCompletedCount: Math.floor(nonNegNumber(rawStats.challengesCompletedCount, 0)),
      toursCompletedCount: Math.floor(nonNegNumber(rawStats.toursCompletedCount, 0)),
    },
    preferences: {
      navigationGuidanceEnabled:
        typeof rawPrefs.navigationGuidanceEnabled === 'boolean'
          ? rawPrefs.navigationGuidanceEnabled
          : true,
      tourSubtitlesEnabled:
        typeof rawPrefs.tourSubtitlesEnabled === 'boolean' ? rawPrefs.tourSubtitlesEnabled : true,
    },
  };
}

export class QuestProgressManager {
  private readonly storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

  constructor(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
    this.storage = storage;
  }

  private resolveStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined {
    if (this.storage) return this.storage;
    if (typeof window !== 'undefined') return window.localStorage;
    return undefined;
  }

  public load(): QuestSaveData {
    try {
      const store = this.resolveStorage();
      if (!store) return createDefaultQuestSaveData();
      const raw = store.getItem(QUEST_STORAGE_KEY);
      if (!raw) return createDefaultQuestSaveData();
      const parsed = JSON.parse(raw);
      return sanitizeQuestSaveData(parsed);
    } catch {
      return createDefaultQuestSaveData();
    }
  }

  public save(data: QuestSaveData): void {
    try {
      const store = this.resolveStorage();
      if (!store) return;
      store.setItem(QUEST_STORAGE_KEY, JSON.stringify(sanitizeQuestSaveData(data)));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  public reset(): QuestSaveData {
    const fresh = createDefaultQuestSaveData();
    this.save(fresh);
    return fresh;
  }
}
