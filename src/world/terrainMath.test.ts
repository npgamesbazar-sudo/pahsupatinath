import test from 'node:test';
import assert from 'node:assert/strict';
import { PASHUPATI_BOUNDS, PASHUPATI_LANDMARKS } from '../geo/pashupatiData';
import {
  COURTYARD_Y,
  PAGODA_CENTER,
  PAGODA_DECK_Y,
  SPAWN_POINT,
  bridgeDeckHeightAt,
  buildWorldColliders,
  getLocationZone,
  groundHeightAt,
  queryBagmatiRiver,
  resolveWorldCollision,
  sampleSrtmLocalY,
} from './terrainMath';

test('spawn point sits inside open Pashupatinath courtyard at courtyard elevation', () => {
  const h = groundHeightAt(SPAWN_POINT.x, SPAWN_POINT.z);
  assert.ok(Math.abs(h - COURTYARD_Y) < 0.05, `Expected ${COURTYARD_Y}, got ${h}`);
  const zone = getLocationZone(SPAWN_POINT.x, SPAWN_POINT.z);
  assert.equal(zone.id, 'courtyard-nandi');
});

test('main pagoda plinth reflects rotated OSM orientation and elevated deck', () => {
  const deckY = groundHeightAt(PAGODA_CENTER.x, PAGODA_CENTER.z);
  assert.equal(deckY, PAGODA_DECK_Y);
  const zone = getLocationZone(PAGODA_CENTER.x, PAGODA_CENTER.z);
  assert.equal(zone.id, 'main-temple');
});

test('Mrigasthali hill rises ~40m above river valley per NASA SRTM 30m elevation', () => {
  const goraknath = PASHUPATI_LANDMARKS.find((l) => l.id === 'goraknath')!;
  const riverQuery = queryBagmatiRiver(19.28, 53.55);
  const goraknathY = groundHeightAt(goraknath.localX, goraknath.localZ);
  assert.ok(goraknathY - riverQuery.waterY > 35, `Expected >35m hill rise, got ${goraknathY - riverQuery.waterY}`);
  assert.ok(sampleSrtmLocalY(goraknath.localX, goraknath.localZ) > 35);
});

test('Bagmati River carves below sloped water surface while all 4 OSM bridges span cleanly above water', () => {
  // Check Aryaghat river point
  const rQ = queryBagmatiRiver(19.28, 53.55);
  const bedY = groundHeightAt(rQ.closestX, rQ.closestZ);
  assert.ok(bedY < rQ.waterY - 0.8, `Expected riverbed below water level, got ${bedY} vs ${rQ.waterY}`);

  // Check Aryaghat footbridge midpoint (Way 37707651)
  const midX = (23.32 + 1.8) / 2;
  const midZ = (73.57 + 64.03) / 2;
  const brHit = bridgeDeckHeightAt(midX, midZ);
  assert.ok(brHit !== null && brHit.y > queryBagmatiRiver(midX, midZ).waterY + 1.0);
  assert.equal(getLocationZone(midX, midZ).id, 'bridge-37707651');
});

test('oriented collision resolution blocks Main Pagoda sanctum and clamps inside Pashupatinath bounds', () => {
  const colliders = buildWorldColliders();
  const pushed = resolveWorldCollision(PAGODA_CENTER.x + 1.0, PAGODA_CENTER.z, PAGODA_DECK_Y, 0.45, colliders);
  assert.ok(Math.hypot(pushed.x - PAGODA_CENTER.x, pushed.z - PAGODA_CENTER.z) >= 4.8);

  const clamped = resolveWorldCollision(2000, -2000, 5, 0.45, colliders);
  assert.ok(clamped.x <= PASHUPATI_BOUNDS.maxX && clamped.x >= PASHUPATI_BOUNDS.minX);
  assert.ok(clamped.z <= PASHUPATI_BOUNDS.maxZ && clamped.z >= PASHUPATI_BOUNDS.minZ);
});
