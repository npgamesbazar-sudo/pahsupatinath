import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ORIGIN_LAT,
  ORIGIN_LON,
  bearingDegrees,
  bearingToCardinal,
  haversineMeters,
  latLonToLocal,
  localToLatLon,
} from './geoCoordinates';
import { createExploredGrid, getExploredPercent, revealExploredRadius } from './navigation';
import { PASHUPATI_LANDMARKS } from './pashupatiData';

test('WGS84 to local meter projection round-trips accurately and preserves East/+X North/-Z axes', () => {
  const originLocal = latLonToLocal(ORIGIN_LAT, ORIGIN_LON);
  assert.ok(Math.abs(originLocal.x) < 1e-6 && Math.abs(originLocal.z) < 1e-6);

  const guhyeshwari = PASHUPATI_LANDMARKS.find((l) => l.id === 'guhyeshwari')!;
  const roundTrip = localToLatLon(guhyeshwari.localX, guhyeshwari.localZ);
  assert.ok(Math.abs(roundTrip.lat - guhyeshwari.lat) < 1e-6);
  assert.ok(Math.abs(roundTrip.lon - guhyeshwari.lon) < 1e-6);

  // Guhyeshwari is East (+X) and North (-Z) of Main Pashupatinath Temple
  assert.ok(guhyeshwari.localX > 400 && guhyeshwari.localZ < -50);
});

test('local planar distances match Haversine WGS84 geodesic distances within 1%', () => {
  const main = PASHUPATI_LANDMARKS.find((l) => l.id === 'main-temple')!;
  const guhyeshwari = PASHUPATI_LANDMARKS.find((l) => l.id === 'guhyeshwari')!;
  const kirateshwar = PASHUPATI_LANDMARKS.find((l) => l.id === 'kirateshwar')!;

  const geoDistGuhy = haversineMeters(main.lat, main.lon, guhyeshwari.lat, guhyeshwari.lon);
  const localDistGuhy = Math.hypot(
    guhyeshwari.localX - main.localX,
    guhyeshwari.localZ - main.localZ,
  );
  assert.ok(Math.abs(geoDistGuhy - localDistGuhy) < 3, `Expected <3m diff, got ${geoDistGuhy} vs ${localDistGuhy}`);
  assert.ok(geoDistGuhy > 450 && geoDistGuhy < 480);

  const geoDistKirat = haversineMeters(main.lat, main.lon, kirateshwar.lat, kirateshwar.lon);
  const localDistKirat = Math.hypot(
    kirateshwar.localX - main.localX,
    kirateshwar.localZ - main.localZ,
  );
  assert.ok(Math.abs(geoDistKirat - localDistKirat) < 3);

  const deg = bearingDegrees(main.localX, main.localZ, guhyeshwari.localX, guhyeshwari.localZ);
  assert.equal(bearingToCardinal(deg), 'E');
});

test('exploration grid reveals area around player without duplicating cells', () => {
  const grid = createExploredGrid();
  assert.equal(getExploredPercent(grid), 0);
  const firstReveal = revealExploredRadius(grid, 0, 0, 40);
  assert.equal(firstReveal, true);
  assert.ok(getExploredPercent(grid) > 0);
  const repeatReveal = revealExploredRadius(grid, 0, 0, 40);
  assert.equal(repeatReveal, false);
});
