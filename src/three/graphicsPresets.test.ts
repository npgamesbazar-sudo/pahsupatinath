import test from 'node:test';
import assert from 'node:assert/strict';
import { getGraphicsPresetConfig, getLightingPresetParams } from './graphicsPresets';

test('graphics presets scale density and GPU features from low to ultra', () => {
  const low = getGraphicsPresetConfig('low', false);
  const med = getGraphicsPresetConfig('medium', false);
  const high = getGraphicsPresetConfig('high', false);
  const ultra = getGraphicsPresetConfig('ultra', false);

  assert.ok(low.treeCount < med.treeCount && med.treeCount < high.treeCount && high.treeCount < ultra.treeCount);
  assert.ok(low.grassCount < med.grassCount && med.grassCount < high.grassCount && high.grassCount < ultra.grassCount);
  assert.equal(low.shadowMapSize, 0);
  assert.equal(high.useCsm, true);
  assert.equal(ultra.textureSize, 1024);

  // Software WebGL keeps identical scene density while disabling shadow passes
  const swUltra = getGraphicsPresetConfig('ultra', true);
  assert.equal(swUltra.treeCount, ultra.treeCount);
  assert.equal(swUltra.shadowMapSize, 0);
  assert.equal(swUltra.pixelRatioCap, 1.0);
});

test('morning and afternoon lighting presets keep balanced elevation and controlled exposure', () => {
  const morning = getLightingPresetParams('morning');
  const afternoon = getLightingPresetParams('afternoon');

  assert.ok(morning.sunElevation < afternoon.sunElevation);
  assert.ok(morning.fogDensity > afternoon.fogDensity);
  assert.ok(morning.exposure <= 1.05 && afternoon.exposure <= 1.05);
});
