import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import type { UpsertDiscoveryInput } from '../interaction/JournalStorage';
import type {
  ExplorationBadge,
  ExplorationStats,
  GeoLandmark,
  GuidedTourState,
  GuidedTourStop,
  HeritageDiagramKind,
  JournalEntryRecord,
  LandmarkCategory,
  NavigationState,
  QuestNotificationItem,
  QuestObjectiveProgress,
  QuestRuntimeState,
  QuestSaveData,
  QuestSpec,
} from '../types/explorer';
import { GUIDED_TOUR_STOPS, QUEST_CATALOG } from './Quest';
import { QuestNotificationManager } from './QuestNotification';
import { evaluateObjectiveProgress } from './QuestObjective';
import {
  QuestProgressManager,
  createDefaultQuestSaveData,
} from './QuestProgressManager';
import {
  POINTS_PER_LANDMARK,
  POINTS_PER_OBJECTIVE,
  POINTS_PER_TOUR_STOP,
  POINTS_TOUR_COMPLETION,
  QuestRewardManager,
} from './QuestRewardManager';
import { QuestTracker } from './QuestTracker';

export interface QuestSnapshot {
  quests: QuestRuntimeState[];
  activeQuest: QuestRuntimeState | null;
  tourState: GuidedTourState;
  currentTourStop: GuidedTourStop;
  tourStops: GuidedTourStop[];
  discoveredLandmarkIds: string[];
  badges: ExplorationBadge[];
  stats: ExplorationStats;
  navigation: NavigationState;
  activeNotification: QuestNotificationItem | null;
}

export interface QuestManagerCallbacks {
  onJournalLandmarkDiscover?: (discovery: UpsertDiscoveryInput) => boolean;
}

function getLandmarkDiscoveryRadius(lm: GeoLandmark): number {
  switch (lm.id) {
    case 'guhyeshwari':
      return 34;
    case 'pancha-deval':
      return 36;
    case 'kailash':
      return 30;
    case 'aryaghat':
      return 42;
    case 'pandra-shivalaya':
    case 'ram-mandir':
      return 26;
    case 'courtyard-nandi':
    case 'main-temple':
      return 18;
    default:
      return 22;
  }
}

export function buildLandmarkDiscoveryPayload(lm: GeoLandmark): UpsertDiscoveryInput {
  const diagramKind: HeritageDiagramKind =
    lm.id === 'main-temple'
      ? 'pagoda'
      : lm.category === 'ghat' || lm.category === 'bridge'
        ? 'ghat'
        : lm.id === 'courtyard-nandi'
          ? 'nandi'
          : 'shrine';
  const categoryLabels: Record<LandmarkCategory, string> = {
    temple: 'Sacred Temple Complex',
    courtyard: 'Heritage Courtyard',
    ghat: 'Bagmati River Ghat',
    bridge: 'Bagmati Arch Crossing',
    shrine: 'Historic Shrine',
    hill: 'Sacred Forest Ridge',
  };

  return {
    id: `landmark-${lm.id}`,
    section: 'landmarks',
    category: 'zone',
    title: lm.name,
    subtitle: lm.nepaliName ? `${lm.nepaliName} · ${lm.elevationAsl}m ASL` : `${lm.elevationAsl}m ASL`,
    card: {
      id: `landmark-${lm.id}`,
      title: lm.name,
      nepaliTitle: lm.nepaliName,
      subtitle: lm.osmRef ?? `${lm.elevationAsl}m ASL · Pashupatinath Precinct`,
      categoryLabel: categoryLabels[lm.category],
      overview: lm.description,
      significance: lm.sourceNote,
      architectureNote: lm.dimensionsM
        ? `Surveyed footprint spans approximately ${lm.dimensionsM[0].toFixed(1)}m × ${lm.dimensionsM[1].toFixed(1)}m.`
        : 'Grounded directly to verified Pashupatinath OpenStreetMap and NASA SRTM 30m coordinates.',
      elevationNote: `${lm.elevationAsl}m ASL · ${lm.lat.toFixed(5)}°N, ${lm.lon.toFixed(5)}°E`,
      heritageNote: 'Recorded automatically upon visiting this sanctuary.',
      verification: lm.verification,
      osmRef: lm.osmRef,
      diagramKind,
    },
  };
}

export class QuestManager {
  private readonly progressManager: QuestProgressManager;
  private readonly rewardManager = new QuestRewardManager();
  private readonly tracker = new QuestTracker();
  private readonly notifications = new QuestNotificationManager();
  private readonly callbacks: QuestManagerCallbacks;

  private saveData: QuestSaveData;
  private lastPlayerX = 0;
  private lastPlayerZ = 0;
  private lastPlayerYaw = 0;
  private hasLastPosition = false;
  private currentZoneId = 'courtyard-nandi';
  private selectedLandmark: GeoLandmark | null = null;

  constructor(
    progressManager?: QuestProgressManager,
    callbacks: QuestManagerCallbacks = {},
    existingJournalEntries: ReadonlyArray<JournalEntryRecord> = [],
  ) {
    this.progressManager = progressManager ?? new QuestProgressManager();
    this.callbacks = callbacks;
    this.saveData = this.progressManager.load();

    // Hydrate from Phase 9 Exploration Journal so both records stay 100% unified
    this.syncFromJournalEntries(existingJournalEntries);
    this.evaluateAllQuests(false);
    this.progressManager.save(this.saveData);
  }

  public syncFromJournalEntries(entries: ReadonlyArray<JournalEntryRecord>): void {
    const readSet = new Set(this.saveData.readCardIds);
    const interSet = new Set(this.saveData.interactedObjectIds);
    const lmSet = new Set(this.saveData.discoveredLandmarkIds);

    for (const entry of entries) {
      if (entry.id.startsWith('landmark-')) {
        const lmId = entry.id.slice('landmark-'.length);
        if (PASHUPATI_LANDMARKS.some((l) => l.id === lmId)) {
          lmSet.add(lmId);
        }
      } else {
        interSet.add(entry.id);
        if (entry.card) {
          readSet.add(entry.id);
        }
      }
    }

    this.saveData.readCardIds = Array.from(readSet);
    this.saveData.interactedObjectIds = Array.from(interSet);
    this.saveData.discoveredLandmarkIds = Array.from(lmSet);
    this.saveData.stats.landmarksDiscoveredCount = lmSet.size;
    this.saveData.stats.interactablesDiscoveredCount = interSet.size;
  }

  public getSaveData(): QuestSaveData {
    return this.saveData;
  }

  public getPreferences(): QuestSaveData['preferences'] {
    return { ...this.saveData.preferences };
  }

  public setNavigationGuidanceEnabled(enabled: boolean): void {
    this.saveData.preferences.navigationGuidanceEnabled = enabled;
    this.progressManager.save(this.saveData);
  }

  public setTourSubtitlesEnabled(enabled: boolean): void {
    this.saveData.preferences.tourSubtitlesEnabled = enabled;
    this.progressManager.save(this.saveData);
  }

  public setSelectedLandmark(landmark: GeoLandmark | null): void {
    this.selectedLandmark = landmark;
  }

  public selectActiveQuest(questId: string | null): boolean {
    if (questId === null) {
      this.saveData.activeQuestId = null;
      this.progressManager.save(this.saveData);
      return true;
    }

    const spec = QUEST_CATALOG.find((q) => q.id === questId);
    if (!spec) return false;
    if (this.saveData.completedQuestIds.includes(questId)) return false;

    const prereqsMet = spec.prerequisiteQuestIds.every((pid) =>
      this.saveData.completedQuestIds.includes(pid),
    );
    if (!prereqsMet) return false;

    this.saveData.activeQuestId = questId;
    const currentState = this.buildQuestRuntimeState(spec);
    const activeObj = spec.objectives[currentState.currentObjectiveIndex];
    if (activeObj) {
      this.notifications.push({
        kind: 'new-objective',
        title: spec.title,
        subtitle: activeObj.title,
        detail: activeObj.description,
      });
    }
    this.progressManager.save(this.saveData);
    return true;
  }

  // ==========================================================================
  // Educational Tour Mode Controls
  // ==========================================================================

  public startGuidedTour(startIndex = 0): GuidedTourStop {
    const clamped = Math.max(0, Math.min(GUIDED_TOUR_STOPS.length - 1, startIndex));
    this.saveData.tour.active = true;
    this.saveData.tour.paused = false;
    this.saveData.tour.currentStopIndex = clamped;
    const stop = GUIDED_TOUR_STOPS[clamped];
    this.markTourStopVisited(stop);
    this.progressManager.save(this.saveData);
    return stop;
  }

  public pauseGuidedTour(): void {
    if (!this.saveData.tour.active) return;
    this.saveData.tour.paused = true;
    this.progressManager.save(this.saveData);
  }

  public resumeGuidedTour(): void {
    if (!this.saveData.tour.active) {
      this.startGuidedTour(this.saveData.tour.currentStopIndex);
      return;
    }
    this.saveData.tour.paused = false;
    this.progressManager.save(this.saveData);
  }

  public togglePauseGuidedTour(): boolean {
    if (!this.saveData.tour.active) return false;
    this.saveData.tour.paused = !this.saveData.tour.paused;
    this.progressManager.save(this.saveData);
    return this.saveData.tour.paused;
  }

  public exitGuidedTour(): void {
    this.saveData.tour.active = false;
    this.saveData.tour.paused = false;
    this.progressManager.save(this.saveData);
  }

  public nextTourStop(): GuidedTourStop {
    const nextIdx = Math.min(GUIDED_TOUR_STOPS.length - 1, this.saveData.tour.currentStopIndex + 1);
    this.saveData.tour.active = true;
    this.saveData.tour.paused = false;
    this.saveData.tour.currentStopIndex = nextIdx;
    const stop = GUIDED_TOUR_STOPS[nextIdx];
    this.markTourStopVisited(stop);
    this.progressManager.save(this.saveData);
    return stop;
  }

  public prevTourStop(): GuidedTourStop {
    const prevIdx = Math.max(0, this.saveData.tour.currentStopIndex - 1);
    this.saveData.tour.active = true;
    this.saveData.tour.paused = false;
    this.saveData.tour.currentStopIndex = prevIdx;
    const stop = GUIDED_TOUR_STOPS[prevIdx];
    this.markTourStopVisited(stop);
    this.progressManager.save(this.saveData);
    return stop;
  }

  public setTourStopIndex(index: number): GuidedTourStop {
    const clamped = Math.max(0, Math.min(GUIDED_TOUR_STOPS.length - 1, index));
    this.saveData.tour.active = true;
    this.saveData.tour.paused = false;
    this.saveData.tour.currentStopIndex = clamped;
    const stop = GUIDED_TOUR_STOPS[clamped];
    this.markTourStopVisited(stop);
    this.progressManager.save(this.saveData);
    return stop;
  }

  private markTourStopVisited(stop: GuidedTourStop): void {
    if (!this.saveData.tour.visitedStopIds.includes(stop.id)) {
      this.saveData.tour.visitedStopIds.push(stop.id);
      this.saveData.stats.explorationPoints += POINTS_PER_TOUR_STOP;

      if (this.saveData.tour.visitedStopIds.length >= GUIDED_TOUR_STOPS.length) {
        this.saveData.tour.completedTourCount += 1;
        this.saveData.stats.toursCompletedCount = Math.max(
          this.saveData.stats.toursCompletedCount,
          this.saveData.tour.completedTourCount,
        );
        this.saveData.stats.explorationPoints += POINTS_TOUR_COMPLETION;
        const badgeRes = this.rewardManager.unlockBadge(
          this.saveData.unlockedBadgeIds,
          this.saveData.stats,
          'badge-guided-graduate',
        );
        this.notifications.push({
          kind: 'quest-complete',
          title: 'Guided Temple Tour Complete',
          subtitle: 'All 8 stops along Pashupatinath & Mrigasthali visited',
          detail: badgeRes.badge
            ? `Badge earned: ${badgeRes.badge.title}`
            : undefined,
          pointsDelta: POINTS_TOUR_COMPLETION + badgeRes.pointsAwarded,
          durationMs: 5200,
          dedupeKey: 'tour-complete-first',
        });
      }
    }
  }

  // ==========================================================================
  // Gameplay & Telemetry Hooks
  // ==========================================================================

  public onPlayerStep(
    playerX: number,
    playerZ: number,
    playerYaw: number,
    currentZoneId: string,
    emitNotifications = true,
  ): boolean {
    let changed = false;
    if (this.hasLastPosition) {
      const stepDist = Math.hypot(playerX - this.lastPlayerX, playerZ - this.lastPlayerZ);
      if (stepDist > 0.02 && stepDist < 22) {
        this.saveData.stats.distanceWalkedM += stepDist;
      }
    }
    this.lastPlayerX = playerX;
    this.lastPlayerZ = playerZ;
    this.lastPlayerYaw = playerYaw;
    this.hasLastPosition = true;
    this.currentZoneId = currentZoneId;

    if (currentZoneId && !this.saveData.visitedZoneIds.includes(currentZoneId)) {
      this.saveData.visitedZoneIds.push(currentZoneId);
      changed = true;
    }

    // Check proximity landmark discovery
    for (const lm of PASHUPATI_LANDMARKS) {
      if (this.saveData.discoveredLandmarkIds.includes(lm.id)) continue;
      const dCenter = Math.hypot(playerX - lm.localX, playerZ - lm.localZ);
      const dSpawn = Math.hypot(playerX - lm.spawnX, playerZ - lm.spawnZ);
      const radius = getLandmarkDiscoveryRadius(lm);
      if (Math.min(dCenter, dSpawn) <= radius || currentZoneId === lm.id) {
        if (this.discoverLandmark(lm, emitNotifications)) {
          changed = true;
        }
      }
    }

    // Auto-check current tour stop arrival if in Tour Mode
    if (this.saveData.tour.active) {
      const stop = GUIDED_TOUR_STOPS[this.saveData.tour.currentStopIndex];
      if (stop && this.saveData.discoveredLandmarkIds.includes(stop.landmarkId)) {
        const before = this.saveData.tour.visitedStopIds.length;
        this.markTourStopVisited(stop);
        if (this.saveData.tour.visitedStopIds.length !== before) {
          changed = true;
        }
      }
    }

    if (this.evaluateAllQuests(emitNotifications)) {
      changed = true;
    }

    if (changed) {
      this.progressManager.save(this.saveData);
    }

    return changed;
  }

  public discoverLandmark(lm: GeoLandmark, emitNotification = true): boolean {
    if (this.saveData.discoveredLandmarkIds.includes(lm.id)) {
      return false;
    }

    this.saveData.discoveredLandmarkIds.push(lm.id);
    this.saveData.stats.landmarksDiscoveredCount = this.saveData.discoveredLandmarkIds.length;
    this.saveData.stats.explorationPoints += POINTS_PER_LANDMARK;

    // Unified Phase 9 Journal sync (only once per landmark)
    this.callbacks.onJournalLandmarkDiscover?.(buildLandmarkDiscoveryPayload(lm));

    if (emitNotification) {
      this.notifications.push({
        kind: 'landmark-discovered',
        title: `Landmark Discovered: ${lm.name}`,
        subtitle: lm.nepaliName
          ? `${lm.nepaliName} · ${lm.elevationAsl}m ASL`
          : `${lm.elevationAsl}m ASL`,
        detail: lm.description,
        pointsDelta: POINTS_PER_LANDMARK,
        durationMs: 4600,
        dedupeKey: `landmark-disc-${lm.id}`,
      });
    }

    return true;
  }

  public onInteractObject(interactableId: string, emitNotifications = true): boolean {
    let changed = false;
    if (!this.saveData.interactedObjectIds.includes(interactableId)) {
      this.saveData.interactedObjectIds.push(interactableId);
      this.saveData.stats.interactablesDiscoveredCount = this.saveData.interactedObjectIds.length;
      changed = true;
    }

    if (this.evaluateAllQuests(emitNotifications)) {
      changed = true;
    }
    if (changed) {
      this.progressManager.save(this.saveData);
    }
    return changed;
  }

  public onReadHeritageCard(cardId: string, emitNotifications = true): boolean {
    let changed = false;
    // Normalize landmark card prefix if opened from Journal
    const normalizedId = cardId;

    if (!this.saveData.readCardIds.includes(normalizedId)) {
      this.saveData.readCardIds.push(normalizedId);
      this.saveData.stats.plaquesReadCount = this.saveData.readCardIds.length;
      changed = true;
    }
    if (!this.saveData.interactedObjectIds.includes(normalizedId)) {
      this.saveData.interactedObjectIds.push(normalizedId);
      this.saveData.stats.interactablesDiscoveredCount = this.saveData.interactedObjectIds.length;
      changed = true;
    }

    if (this.evaluateAllQuests(emitNotifications)) {
      changed = true;
    }
    if (changed) {
      this.progressManager.save(this.saveData);
    }
    return changed;
  }

  private evaluateAllQuests(emitNotifications: boolean): boolean {
    let anyChanged = false;
    const ctx = {
      playerX: this.lastPlayerX,
      playerZ: this.lastPlayerZ,
      currentZoneId: this.currentZoneId,
      discoveredLandmarkIds: new Set(this.saveData.discoveredLandmarkIds),
      visitedZoneIds: new Set(this.saveData.visitedZoneIds),
      readCardIds: new Set(this.saveData.readCardIds),
      interactedObjectIds: new Set(this.saveData.interactedObjectIds),
    };

    for (const quest of QUEST_CATALOG) {
      if (this.saveData.completedQuestIds.includes(quest.id)) continue;

      const prereqsMet = quest.prerequisiteQuestIds.every((pid) =>
        this.saveData.completedQuestIds.includes(pid),
      );
      if (!prereqsMet) continue;

      // Evaluate objectives; for multi-step main-tour quests, preserve sequential progression
      // unless prerequisites & prior history match cleanly.
      let allCompleted = true;
      for (let i = 0; i < quest.objectives.length; i++) {
        const objSpec = quest.objectives[i];
        const prevMatches = this.saveData.objectiveMatches[objSpec.id] ?? [];
        const wasDone = prevMatches.length >= (objSpec.requiredCount ?? 1);

        // For main-tour multi-step quests, only evaluate active or already-touched step
        // so players follow the guided sequence naturally (while discovery challenges evaluate freely).
        if (
          quest.category === 'main-tour' &&
          !wasDone &&
          i > 0 &&
          !this.isObjectiveCompletedInSave(quest.objectives[i - 1])
        ) {
          allCompleted = false;
          continue;
        }

        const evalRes = evaluateObjectiveProgress(objSpec, prevMatches, ctx);
        const sameLength = evalRes.matchedIds.length === prevMatches.length;
        const sameItems =
          sameLength && evalRes.matchedIds.every((m, idx) => prevMatches[idx] === m);

        if (!sameItems) {
          this.saveData.objectiveMatches[objSpec.id] = evalRes.matchedIds;
          anyChanged = true;
        }

        if (!wasDone && evalRes.completed) {
          this.saveData.stats.explorationPoints += POINTS_PER_OBJECTIVE;
          anyChanged = true;

          if (emitNotifications) {
            const nextObj = quest.objectives[i + 1];
            this.notifications.push({
              kind: 'objective-complete',
              title: `Objective Complete: ${objSpec.title}`,
              subtitle: quest.title,
              detail: nextObj ? `Next: ${nextObj.title}` : undefined,
              pointsDelta: POINTS_PER_OBJECTIVE,
              durationMs: 3800,
              dedupeKey: `obj-done-${objSpec.id}`,
            });
          }
        }

        if (!evalRes.completed) {
          allCompleted = false;
        }
      }

      if (allCompleted) {
        this.saveData.completedQuestIds.push(quest.id);
        const reward = this.rewardManager.awardQuestCompletion(
          quest,
          this.saveData.unlockedBadgeIds,
          this.saveData.stats,
        );
        anyChanged = true;

        // Advance activeQuestId automatically if the completed quest was active
        if (this.saveData.activeQuestId === quest.id) {
          const nextMain = QUEST_CATALOG.find(
            (q) =>
              q.category === 'main-tour' &&
              !this.saveData.completedQuestIds.includes(q.id) &&
              q.prerequisiteQuestIds.every((pid) =>
                this.saveData.completedQuestIds.includes(pid),
              ),
          );
          this.saveData.activeQuestId = nextMain?.id ?? null;
        }

        if (emitNotifications) {
          this.notifications.push({
            kind: 'quest-complete',
            title:
              quest.category === 'main-tour'
                ? `Chapter Complete: ${quest.title}`
                : `Challenge Complete: ${quest.title}`,
            subtitle: reward.unlockedBadge
              ? `Badge Earned: ${reward.unlockedBadge.title}`
              : 'Recorded in Quest Journal',
            pointsDelta: reward.pointsAwarded,
            durationMs: 5200,
            dedupeKey: `quest-done-${quest.id}`,
          });
        }
      }
    }

    return anyChanged;
  }

  private isObjectiveCompletedInSave(spec: QuestSpec['objectives'][number]): boolean {
    const matches = this.saveData.objectiveMatches[spec.id] ?? [];
    return matches.length >= Math.max(1, spec.requiredCount ?? 1);
  }

  private buildQuestRuntimeState(spec: QuestSpec): QuestRuntimeState {
    const isCompleted = this.saveData.completedQuestIds.includes(spec.id);
    const prereqsMet = spec.prerequisiteQuestIds.every((pid) =>
      this.saveData.completedQuestIds.includes(pid),
    );
    const status: QuestRuntimeState['status'] = isCompleted
      ? 'completed'
      : !prereqsMet
        ? 'locked'
        : this.saveData.activeQuestId === spec.id
          ? 'active'
          : 'available';

    const objectives: QuestObjectiveProgress[] = spec.objectives.map((obj) => {
      const targetCount = Math.max(1, obj.requiredCount ?? 1);
      const matchedIds = isCompleted
        ? obj.anyInteractableIds?.slice(0, targetCount) ??
          obj.anyLandmarkIds?.slice(0, targetCount) ??
          this.saveData.objectiveMatches[obj.id] ??
          ['completed']
        : this.saveData.objectiveMatches[obj.id] ?? [];
      const currentCount = isCompleted ? targetCount : Math.min(targetCount, matchedIds.length);
      return {
        objectiveId: obj.id,
        completed: isCompleted || currentCount >= targetCount,
        currentCount,
        targetCount,
        matchedIds,
      };
    });

    let currentObjectiveIndex = objectives.findIndex((o) => !o.completed);
    if (currentObjectiveIndex === -1) {
      currentObjectiveIndex = Math.max(0, objectives.length - 1);
    }

    const completedSteps = objectives.filter((o) => o.completed).length;

    return {
      spec,
      status,
      objectives,
      currentObjectiveIndex,
      completedSteps,
      totalSteps: objectives.length,
    };
  }

  public getSnapshot(nowMs = Date.now()): QuestSnapshot {
    const quests = QUEST_CATALOG.map((spec) => this.buildQuestRuntimeState(spec));
    const activeQuest =
      quests.find((q) => q.spec.id === this.saveData.activeQuestId && q.status === 'active') ??
      null;

    const currentTourStop =
      GUIDED_TOUR_STOPS[
        Math.max(0, Math.min(GUIDED_TOUR_STOPS.length - 1, this.saveData.tour.currentStopIndex))
      ];

    const navigation = this.tracker.computeNavigationState({
      playerX: this.lastPlayerX,
      playerZ: this.lastPlayerZ,
      playerYaw: this.lastPlayerYaw,
      guidanceEnabled: this.saveData.preferences.navigationGuidanceEnabled,
      tourActive: this.saveData.tour.active,
      currentTourStop,
      activeQuest,
      selectedLandmark: this.selectedLandmark,
    });

    return {
      quests,
      activeQuest,
      tourState: {
        active: this.saveData.tour.active,
        paused: this.saveData.tour.paused,
        currentStopIndex: this.saveData.tour.currentStopIndex,
        visitedStopIds: [...this.saveData.tour.visitedStopIds],
        completedTourCount: this.saveData.tour.completedTourCount,
      },
      currentTourStop,
      tourStops: GUIDED_TOUR_STOPS,
      discoveredLandmarkIds: [...this.saveData.discoveredLandmarkIds],
      badges: this.rewardManager.getBadgeCatalog(this.saveData.unlockedBadgeIds),
      stats: { ...this.saveData.stats },
      navigation,
      activeNotification: this.notifications.getActive(nowMs),
    };
  }

  public dismissActiveNotification(nowMs = Date.now()): QuestNotificationItem | null {
    return this.notifications.dismissActive(nowMs);
  }

  public resetProgress(): void {
    this.notifications.reset();
    this.saveData = createDefaultQuestSaveData();
    this.evaluateAllQuests(false);
    this.progressManager.save(this.saveData);
  }
}
