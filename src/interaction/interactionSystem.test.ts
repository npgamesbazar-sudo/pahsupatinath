import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDynamicGateColliders,
  stepBellPendulum,
  stepGateHingeProgress,
  stepPrayerWheelSpin,
} from './InteractableObject';
import { isPlayerInsideGateSweep } from './InteractionManager';
import {
  isInteractionLineBlocked,
  segmentIntersectsOrientedBox,
} from './InteractionRaycaster';
import {
  DISCOVERABLE_CATALOG,
  TEMPLE_BELL_SPECS,
  WORLD_GATE_SPECS,
} from './InteractionRegistry';
import {
  clampInteractionDistance,
  createJournalSummary,
  loadInteractionAccessibilitySettings,
  loadStoredJournalEntries,
  recordDiscoveryInList,
  saveInteractionAccessibilitySettings,
  saveJournalEntries,
} from './JournalStorage';
import type { WorldCollider } from '../types/explorer';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

test('DISCOVERABLE_CATALOG has unique IDs and valid bell/gate placements', () => {
  assert.ok(DISCOVERABLE_CATALOG.length >= 15);
  const ids = new Set(DISCOVERABLE_CATALOG.map((item) => item.id));
  assert.equal(ids.size, DISCOVERABLE_CATALOG.length);
  assert.equal(TEMPLE_BELL_SPECS.length, 6);
  assert.equal(WORLD_GATE_SPECS.length, 2);
});

test('stepBellPendulum swings, clamps within physical bounds, and settles at rest', () => {
  let angle = 0;
  let velocity = 3.2;
  let maxObserved = 0;
  for (let i = 0; i < 60; i++) {
    const res = stepBellPendulum(angle, velocity, 0.016, 1.0);
    angle = res.angle;
    velocity = res.velocity;
    maxObserved = Math.max(maxObserved, Math.abs(angle));
    assert.ok(Math.abs(angle) <= 0.6201);
  }
  assert.ok(maxObserved > 0.25);

  // Simulate long damping convergence to exact zero rest state
  for (let i = 0; i < 600; i++) {
    const res = stepBellPendulum(angle, velocity, 0.016, 1.0);
    angle = res.angle;
    velocity = res.velocity;
  }
  assert.equal(angle, 0);
  assert.equal(velocity, 0);
});

test('stepPrayerWheelSpin rotates and decays smoothly to zero', () => {
  let angle = 0;
  let velocity = 7.4;
  for (let i = 0; i < 20; i++) {
    const res = stepPrayerWheelSpin(angle, velocity, 0.05);
    angle = res.angle;
    velocity = res.velocity;
  }
  assert.ok(angle > 2.0);
  assert.ok(velocity > 0 && velocity < 7.4);

  for (let i = 0; i < 400; i++) {
    const res = stepPrayerWheelSpin(angle, velocity, 0.05);
    angle = res.angle;
    velocity = res.velocity;
  }
  assert.equal(velocity, 0);
});

test('stepGateHingeProgress and computeDynamicGateColliders manage door leaf blocking cleanly', () => {
  const spec = WORLD_GATE_SPECS[0];
  let progress = 0;
  for (let i = 0; i < 40; i++) {
    progress = stepGateHingeProgress(progress, true, 0.03);
  }
  assert.ok(progress > 0.9);

  const openColliders = computeDynamicGateColliders([{ spec, openProgress: progress }]);
  assert.equal(openColliders.some((c) => c.id.endsWith('-leaf')), false);
  assert.equal(openColliders.filter((c) => c.id.includes('-post-')).length, 2);

  const closedColliders = computeDynamicGateColliders([{ spec, openProgress: 0.1 }]);
  assert.equal(closedColliders.some((c) => c.id.endsWith('-leaf')), true);

  // Sweep check prevents closing gate while player stands inside doorway leaf zone
  assert.equal(
    isPlayerInsideGateSweep(spec.x, spec.z, spec.rotY, spec.halfWidth, spec.x, spec.z),
    true,
  );
  assert.equal(
    isPlayerInsideGateSweep(spec.x, spec.z, spec.rotY, spec.halfWidth, spec.x + 3.0, spec.z + 3.0),
    false,
  );
});

test('isInteractionLineBlocked prevents interacting through thick masonry walls while allowing clear sightlines', () => {
  const colliders: WorldCollider[] = [
    {
      id: 'courtyard-wall',
      kind: 'aabb',
      x: 0,
      z: 0,
      halfW: 1.5,
      halfD: 4.0,
      rotRad: 0,
      minY: 0,
      maxY: 4.0,
    },
    {
      id: 'nandi-pedestal',
      kind: 'aabb',
      x: -5,
      z: 0,
      halfW: 1.4,
      halfD: 1.4,
      rotRad: 0,
      minY: 0,
      maxY: 1.2,
    },
  ];

  // Segment passes across solid wall at x=0 -> blocked
  assert.equal(
    segmentIntersectsOrientedBox(-3, 0, 3, 0, 0, 0, 1.5, 4.0, 0, 0.35),
    true,
  );
  assert.equal(
    isInteractionLineBlocked(-3, 0, 0, 3, 1.5, 0, colliders),
    true,
  );

  // Player standing on same side reaching surface-mounted bell -> clear
  assert.equal(
    isInteractionLineBlocked(-3, 0, 0, -1.6, 1.6, 0, colliders),
    false,
  );

  // Low pedestal is intentionally ignored so player can inspect monuments smoothly
  assert.equal(
    isInteractionLineBlocked(-7, 0, 0, -5, 1.4, 0, colliders),
    false,
  );
});

test('JournalStorage tracks unique discoveries, interaction counts, completion %, and accessibility settings', () => {
  const storage = createMemoryStorage();

  const first = recordDiscoveryInList([], {
    id: 'courtyard-north-bell',
    section: 'ritual-objects',
    category: 'bell',
    title: 'North Courtyard Bronze Bell',
    subtitle: 'Western Sanctuary Approach',
  });
  assert.equal(first.isNewDiscovery, true);
  assert.equal(first.entry.interactionCount, 1);

  const repeat = recordDiscoveryInList(first.next, {
    id: 'courtyard-north-bell',
    section: 'ritual-objects',
    category: 'bell',
    title: 'North Courtyard Bronze Bell',
    subtitle: 'Western Sanctuary Approach',
  });
  assert.equal(repeat.isNewDiscovery, false);
  assert.equal(repeat.next.length, 1);
  assert.equal(repeat.entry.interactionCount, 2);

  saveJournalEntries(repeat.next, storage);
  const reloaded = loadStoredJournalEntries(storage);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].interactionCount, 2);

  const summary = createJournalSummary(reloaded, 10);
  assert.equal(summary.discoveredCount, 1);
  assert.equal(summary.totalDiscoverable, 10);
  assert.equal(summary.completionPercent, 10);

  assert.equal(clampInteractionDistance(0.5), 2.0);
  assert.equal(clampInteractionDistance(9.0), 6.0);
  saveInteractionAccessibilitySettings(
    {
      interactionDistance: 4.8,
      showInteractionPrompts: false,
      interactionSubtitles: false,
    },
    storage,
  );
  const loadedSettings = loadInteractionAccessibilitySettings(storage);
  assert.equal(loadedSettings.interactionDistance, 4.8);
  assert.equal(loadedSettings.showInteractionPrompts, false);
  assert.equal(loadedSettings.interactionSubtitles, false);
});
