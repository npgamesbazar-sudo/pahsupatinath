import assert from 'node:assert/strict';
import test from 'node:test';
import { PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import { getInteractableWorldPosition } from '../interaction/InteractionRegistry';
import { recordDiscoveryInList } from '../interaction/JournalStorage';
import type { JournalEntryRecord } from '../types/explorer';
import { GUIDED_TOUR_STOPS, QUEST_CATALOG } from './Quest';
import { QuestManager } from './QuestManager';
import { resolveObjectiveTargetPoint } from './QuestObjective';
import {
  QUEST_STORAGE_KEY,
  QuestProgressManager,
  createDefaultQuestSaveData,
} from './QuestProgressManager';
import {
  QuestTracker,
  computeGuidanceRoutePoints,
  computeRelativeHeadingRad,
} from './QuestTracker';

function createMemoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem(key: string): string | null {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string): void {
      data.set(key, value);
    },
    removeItem(key: string): void {
      data.delete(key);
    },
  };
}

test('Every quest objective and guided tour stop maps to real landmarks or interactables', () => {
  const landmarkIds = new Set(PASHUPATI_LANDMARKS.map((l) => l.id));

  assert.equal(GUIDED_TOUR_STOPS.length, 8);
  for (let i = 0; i < GUIDED_TOUR_STOPS.length; i++) {
    const stop = GUIDED_TOUR_STOPS[i];
    assert.equal(stop.order, i + 1);
    assert.ok(landmarkIds.has(stop.landmarkId), `Tour stop landmark missing: ${stop.landmarkId}`);
    if (stop.suggestedInteractableId) {
      assert.ok(
        getInteractableWorldPosition(stop.suggestedInteractableId),
        `Tour stop interactable missing: ${stop.suggestedInteractableId}`,
      );
    }
  }

  for (const quest of QUEST_CATALOG) {
    assert.ok(quest.objectives.length >= 1, `Quest has no objectives: ${quest.id}`);
    for (const obj of quest.objectives) {
      if (obj.landmarkId) {
        assert.ok(landmarkIds.has(obj.landmarkId), `Missing landmark: ${obj.landmarkId}`);
      }
      for (const lid of obj.anyLandmarkIds ?? []) {
        assert.ok(landmarkIds.has(lid), `Missing anyLandmarkId: ${lid}`);
      }
      for (const iid of obj.anyInteractableIds ?? []) {
        assert.ok(getInteractableWorldPosition(iid), `Missing anyInteractableId: ${iid}`);
      }
      if (obj.type !== 'landmark-count') {
        const pt = resolveObjectiveTargetPoint(obj, []);
        assert.ok(pt, `Objective ${obj.id} should resolve to a world coordinate`);
      }
    }
  }
});

test('QuestManager completes sequential main chapter objectives and unlocks next chapter', () => {
  const storage = createMemoryStorage();
  const pm = new QuestProgressManager(storage);
  const journalCalls: string[] = [];

  const qm = new QuestManager(
    pm,
    {
      onJournalLandmarkDiscover: (d) => {
        journalCalls.push(d.id);
        return true;
      },
    },
    [],
  );

  let snap = qm.getSnapshot();
  assert.equal(snap.activeQuest?.spec.id, 'quest-sacred-heart');
  assert.equal(snap.quests.find((q) => q.spec.id === 'quest-bagmati-crossing')?.status, 'locked');

  // Step 1: Read main courtyard plaque
  qm.onReadHeritageCard('board-main-courtyard', true);
  // Step 2: Inspect Nandi monument
  qm.onReadHeritageCard('inspect-nandi-statue', true);
  // Step 3: Observe West Silver Sanctum Door
  qm.onInteractObject('door-sanctum-west', true);
  // Step 4: Ring West Courtyard North Bell
  qm.onInteractObject('courtyard-north-bell', true);
  // Step 5: Read Courtyard Stone Stele
  qm.onReadHeritageCard('inscription-courtyard-stele', true);

  // Also test proximity landmark discovery while walking courtyard
  const nandi = PASHUPATI_LANDMARKS.find((l) => l.id === 'courtyard-nandi')!;
  qm.onPlayerStep(nandi.spawnX, nandi.spawnZ, 0, 'courtyard-nandi', true);

  snap = qm.getSnapshot();
  const ch1 = snap.quests.find((q) => q.spec.id === 'quest-sacred-heart')!;
  const ch2 = snap.quests.find((q) => q.spec.id === 'quest-bagmati-crossing')!;
  assert.equal(ch1.status, 'completed');
  assert.notEqual(ch2.status, 'locked');
  assert.equal(snap.activeQuest?.spec.id, 'quest-bagmati-crossing');
  assert.ok(snap.badges.find((b) => b.id === 'badge-courtyard-pilgrim')?.unlockedAtIso);
  assert.ok(snap.stats.explorationPoints >= 200);
  assert.ok(journalCalls.includes('landmark-courtyard-nandi'));
});

test('Landmark discovery deduplicates notifications and records unified journal entries once', () => {
  const storage = createMemoryStorage();
  const pm = new QuestProgressManager(storage);
  let journalList: JournalEntryRecord[] = [];

  const qm = new QuestManager(
    pm,
    {
      onJournalLandmarkDiscover: (d) => {
        const res = recordDiscoveryInList(journalList, d);
        journalList = res.next;
        return res.isNewDiscovery;
      },
    },
    [],
  );

  const kirat = PASHUPATI_LANDMARKS.find((l) => l.id === 'kirateshwar')!;
  const firstDiscovered = qm.discoverLandmark(kirat, true);
  const secondDiscovered = qm.discoverLandmark(kirat, true);

  assert.equal(firstDiscovered, true);
  assert.equal(secondDiscovered, false);
  assert.equal(journalList.filter((e) => e.id === 'landmark-kirateshwar').length, 1);

  // Also ensure existing Phase 9 journal records hydrate cleanly on reload without duplicate points
  const preExisting = recordDiscoveryInList([], {
    id: 'landmark-ram-mandir',
    section: 'landmarks',
    category: 'zone',
    title: 'Ram Mandir',
    subtitle: 'test',
  }).next;
  const qm2 = new QuestManager(new QuestProgressManager(createMemoryStorage()), {}, preExisting);
  assert.ok(qm2.getSnapshot().discoveredLandmarkIds.includes('ram-mandir'));
});

test('QuestTracker computes accurate relative compass direction and bridge route', () => {
  // Player at origin facing North (-Z when yaw = 0)
  assert.ok(Math.abs(computeRelativeHeadingRad(0, 0, 0, 0, -20)) < 0.01);
  // Target to East (+X) should be ~ +PI/2 (to player right)
  assert.ok(computeRelativeHeadingRad(0, 0, 0, 20, 0) > 1.4);
  // Target to West (-X) should be ~ -PI/2 (to player left)
  assert.ok(computeRelativeHeadingRad(0, 0, 0, -20, 0) < -1.4);

  // Crossing from West Bank (-12, 50) to East Bank (60, 65) routes via verified bridge
  const route = computeGuidanceRoutePoints(-12, 50, 60, 65);
  assert.equal(route.length, 3);
  assert.ok(route[1][0] >= 10 && route[1][0] <= 26);

  const tracker = new QuestTracker();
  const lm = PASHUPATI_LANDMARKS.find((l) => l.id === 'pandra-shivalaya')!;
  const nav = tracker.computeNavigationState({
    playerX: -12,
    playerZ: 50,
    playerYaw: 0,
    guidanceEnabled: true,
    tourActive: false,
    currentTourStop: GUIDED_TOUR_STOPS[0],
    activeQuest: null,
    selectedLandmark: lm,
  });

  assert.equal(nav.hasDestination, true);
  assert.equal(nav.source, 'landmark');
  assert.ok(nav.distanceM > 35);
  assert.equal(nav.routePointsXZ.length, 3);
});

test('Guided Tour Mode supports navigation, pause/resume, and completion reward', () => {
  const pm = new QuestProgressManager(createMemoryStorage());
  const qm = new QuestManager(pm);

  const stop1 = qm.startGuidedTour(0);
  assert.equal(stop1.order, 1);
  assert.equal(qm.getSnapshot().tourState.active, true);
  assert.equal(qm.getSnapshot().tourState.paused, false);

  qm.pauseGuidedTour();
  assert.equal(qm.getSnapshot().tourState.paused, true);

  qm.resumeGuidedTour();
  assert.equal(qm.getSnapshot().tourState.paused, false);

  for (let i = 1; i < GUIDED_TOUR_STOPS.length; i++) {
    qm.nextTourStop();
  }
  let snap = qm.getSnapshot();
  assert.equal(snap.currentTourStop.order, 8);
  assert.equal(snap.tourState.visitedStopIds.length, 8);
  assert.equal(snap.tourState.completedTourCount, 1);
  assert.ok(snap.badges.find((b) => b.id === 'badge-guided-graduate')?.unlockedAtIso);

  qm.prevTourStop();
  assert.equal(qm.getSnapshot().currentTourStop.order, 7);

  qm.exitGuidedTour();
  snap = qm.getSnapshot();
  assert.equal(snap.tourState.active, false);
});

test('QuestProgressManager persists progress across reloads and recovers safely from corrupt JSON', () => {
  const storage = createMemoryStorage();
  const pm1 = new QuestProgressManager(storage);
  const qm1 = new QuestManager(pm1);

  qm1.onInteractObject('courtyard-north-bell', false);
  qm1.onInteractObject('courtyard-south-bell', false);
  qm1.onInteractObject('wheel-courtyard-north', false);
  qm1.setNavigationGuidanceEnabled(false);
  qm1.setTourSubtitlesEnabled(false);

  const savedSnap = qm1.getSnapshot();
  assert.equal(
    savedSnap.quests.find((q) => q.spec.id === 'challenge-sacred-soundscape')?.status,
    'completed',
  );

  // Reload into a fresh manager
  const qmReloaded = new QuestManager(new QuestProgressManager(storage));
  const reloadedSnap = qmReloaded.getSnapshot();
  assert.equal(
    reloadedSnap.quests.find((q) => q.spec.id === 'challenge-sacred-soundscape')?.status,
    'completed',
  );
  assert.equal(reloadedSnap.navigation.guidanceEnabled, false);
  assert.equal(qmReloaded.getPreferences().tourSubtitlesEnabled, false);

  // Corrupt storage resilience
  const corruptStorage = createMemoryStorage({
    [QUEST_STORAGE_KEY]: '{invalid-json:::[',
  });
  const pmCorrupt = new QuestProgressManager(corruptStorage);
  const recovered = pmCorrupt.load();
  const defaults = createDefaultQuestSaveData();
  assert.equal(recovered.activeQuestId, defaults.activeQuestId);
  assert.equal(recovered.version, defaults.version);
});
