import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWorldColliders } from '../world/terrainMath';
import { getCrowdTargetSpec } from './CrowdManager';
import { computeNpcSteering, resolvePlayerNpcCollision } from './NPCNavigation';
import {
  WaypointManager,
  isAllowedVendorLocation,
  isRestrictedNpcZone,
} from './WaypointManager';

test('all NPC waypoints avoid buildings, water channels, and cremation/sanctum restricted zones', () => {
  const wm = new WaypointManager();
  const colliders = buildWorldColliders();
  const result = wm.validateSafety(colliders);
  assert.equal(result.ok, true, result.issues.join('; '));
});

test('Aryaghat cremation platforms and Main Temple sanctum are strictly restricted for NPCs', () => {
  assert.equal(isRestrictedNpcZone(-20, 125), true);
  assert.equal(isRestrictedNpcZone(3.48, 0.7), true);
  assert.equal(isRestrictedNpcZone(-13.2, -13.4), false);
});

test('street vendor spots exist exclusively on outer west approach outside complex enclosure', () => {
  const wm = new WaypointManager();
  const vendors = wm.getNodesByTag('vendor');
  assert.ok(vendors.length >= 3);
  for (const v of vendors) {
    assert.equal(v.zoneId, 'outer-west-approach');
    assert.equal(isAllowedVendorLocation(v.x, v.z), true);
    assert.ok(v.x < -44);
  }
});

test('waypoint pathfinding links Western Courtyard through Bagmati Bridges to Guhyeshwari', () => {
  const wm = new WaypointManager();
  const path = wm.findPath('wc-west-1', 'gy-plaza-1');
  assert.ok(path.length >= 10);
  assert.equal(path[0].id, 'wc-west-1');
  assert.equal(path[path.length - 1].id, 'gy-plaza-1');
  assert.ok(path.some((n) => n.tags.includes('bridge')));
});

test('CrowdManager scales counts cleanly across low/medium/high and shifts role mix by time of day', () => {
  const low = getCrowdTargetSpec('low', 'afternoon');
  const med = getCrowdTargetSpec('medium', 'afternoon');
  const high = getCrowdTargetSpec('high', 'afternoon');

  assert.equal(low.totalNpcs, 16);
  assert.equal(med.totalNpcs, 32);
  assert.equal(high.totalNpcs, 52);

  const morning = getCrowdTargetSpec('medium', 'morning');
  const afternoon = getCrowdTargetSpec('medium', 'afternoon');
  assert.ok(morning.roleWeights.priest > afternoon.roleWeights.priest);
  assert.ok(morning.roleWeights.pilgrim > afternoon.roleWeights.pilgrim);
  assert.ok(afternoon.roleWeights.tourist > morning.roleWeights.tourist);
});

test('player-NPC collision pushes player out of NPC personal capsule smoothly', () => {
  const res = resolvePlayerNpcCollision(10.1, 20.0, 0.45, [{ x: 10.0, z: 20.0, radius: 0.36 }]);
  const dist = Math.hypot(res.x - 10.0, res.z - 20.0);
  assert.ok(dist >= 0.809, `Expected separation >= 0.81, got ${dist}`);
});

test('NPC steering separates from nearby NPCs while approaching target waypoint', () => {
  const steer = computeNpcSteering({
    selfId: 'npc-1',
    x: 0,
    z: 0,
    targetX: 0,
    targetZ: -6,
    desiredSpeed: 1.3,
    playerX: 40,
    playerZ: 40,
    neighbors: [{ id: 'npc-2', x: 0.3, z: -0.4, vx: 0, vz: 0 }],
  });
  assert.equal(steer.arrived, false);
  assert.ok(steer.speed > 0.5);
  assert.ok(steer.vx < 0, 'NPC should steer laterally away from neighbor at +X');
});
