import assert from 'node:assert/strict';
import test from 'node:test';
import { PASHUPATI_OSM_SRTM } from '../geo/pashupatiOsmSrtm';
import {
  DISCOVERABLE_CATALOG,
  HERITAGE_INFO_SPECS,
} from '../interaction/InteractionRegistry';
import { buildWorldColliders, resolveWorldCollision } from '../world/terrainMath';
import { classifyBuildingArchitecture } from './heritageArchitecture';
import {
  CONSERVATION_CALLOUTS,
  HISTORICAL_ERA_ZONES,
} from './historicalLayerOverlay';
import { MAIN_PAGODA_VERIFIED_METRICS } from './pagodaBuilder';

type ArchKind = ReturnType<typeof classifyBuildingArchitecture>;

test('Main Pagoda verified metrics match Nepal Tourism Board & OSM footprint proportions', () => {
  assert.ok(
    MAIN_PAGODA_VERIFIED_METRICS.reconstructedHeightM >= 23.2 &&
      MAIN_PAGODA_VERIFIED_METRICS.reconstructedHeightM <= 24.0,
    `Expected ~23.6m pagoda height, got ${MAIN_PAGODA_VERIFIED_METRICS.reconstructedHeightM}`,
  );
  assert.equal(MAIN_PAGODA_VERIFIED_METRICS.documentedHeightM, 23.6);
  assert.equal(MAIN_PAGODA_VERIFIED_METRICS.plinthWidthM, 19.48);
  assert.equal(MAIN_PAGODA_VERIFIED_METRICS.plinthDepthM, 19.2);
  assert.equal(MAIN_PAGODA_VERIFIED_METRICS.gajurBaseYM, 18.2);
});

test('All 56 OSM building footprints classify cleanly into diverse heritage architectural types', () => {
  const counts = new Map<ArchKind, number>();
  for (const b of PASHUPATI_OSM_SRTM.buildings) {
    const cls = classifyBuildingArchitecture(b);
    counts.set(cls, (counts.get(cls) ?? 0) + 1);
  }

  assert.equal(PASHUPATI_OSM_SRTM.buildings.length, 56);
  for (const requiredClass of [
    'main-pagoda',
    'bhairav-mandir',
    'mukti-mandal',
    'pandra-shivalaya',
    'ram-mandir-shikhara',
    'panchadewal-five-dome',
    'panchadewal-wing',
    'guhyeshwari-mandapa',
    'goraknath-shikhara',
    'vishwarupa-quadrangle',
    'mrigasthali-shrine',
    'sattal-hall',
    'votive-shiva-shrine',
  ] satisfies ArchKind[]) {
    assert.ok(
      (counts.get(requiredClass) ?? 0) >= 1,
      `Expected at least one building classified as ${requiredClass}`,
    );
  }
});

test('World colliders include Vasuki Naga shrine and Main Pagoda sanctum', () => {
  const colliders = buildWorldColliders();
  const ids = new Set(colliders.map((c) => c.id));
  assert.ok(ids.has('pagoda-sanctum'));
  assert.ok(ids.has('vasuki-naga-shrine'));
  assert.ok(ids.has('nandi-pedestal'));
  assert.ok(ids.has('guhyeshwari-wall-n'));
});

test('New Phase 13 heritage plaques exist, separate documented history cleanly, and clear building colliders', () => {
  const requiredIds = [
    'board-vasuki-shrine',
    'board-bhairav-mandir',
    'board-panchadewal',
    'board-guhyeshwari-precinct',
    'board-vishwarupa',
  ];
  const colliders = buildWorldColliders();
  const catalogIds = new Set(DISCOVERABLE_CATALOG.map((d) => d.id));

  for (const id of requiredIds) {
    const spec = HERITAGE_INFO_SPECS.find((b) => b.id === id);
    assert.ok(spec, `Missing heritage plaque spec: ${id}`);
    assert.ok(catalogIds.has(id), `Missing plaque from DISCOVERABLE_CATALOG: ${id}`);
    assert.ok(spec.card.documentedHistory && spec.card.documentedHistory.length > 25);
    assert.ok(spec.card.sourceAttribution && spec.card.sourceAttribution.length > 10);
    assert.ok(spec.card.architecturalClass && spec.card.architecturalClass.length > 8);

    const resolved = resolveWorldCollision(spec.x, spec.z, 2.0, 0.7, colliders);
    const displacement = Math.hypot(resolved.x - spec.x, resolved.z - spec.z);
    assert.ok(
      displacement < 0.05,
      `Plaque ${id} at (${spec.x}, ${spec.z}) overlaps collider (displaced ${displacement.toFixed(3)}m)`,
    );
  }
});

test('Historical era zones and conservation callouts define non-empty grounded metadata', () => {
  assert.ok(HISTORICAL_ERA_ZONES.length >= 4);
  assert.ok(CONSERVATION_CALLOUTS.length >= 4);
  for (const zone of HISTORICAL_ERA_ZONES) {
    assert.ok(zone.eraLabel.length > 4);
    assert.ok(zone.radiusM > 2);
  }
  for (const callout of CONSERVATION_CALLOUTS) {
    assert.ok(callout.techniqueLabel.length > 4);
    assert.ok(callout.radiusM > 2);
  }
});
