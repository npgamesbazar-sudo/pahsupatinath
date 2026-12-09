import type { GraphicsQuality, LightingPreset } from '../types/explorer';

export interface GraphicsPresetConfig {
  id: GraphicsQuality;
  label: string;
  textureSize: 256 | 512 | 1024;
  maxAnisotropy: number;
  pixelRatioCap: number;
  shadowMapSize: 0 | 1024 | 2048;
  useCsm: boolean;
  csmCascades: 2 | 3;
  treeCount: number;
  grassCount: number;
  shrubCount: number;
  reedCount: number;
  courtyardPaverCount: number;
  distantBuildingCount: number;
  lodDetailDist: number;
  lodMidDist: number;
  fogDensity: number;
  // Phase 7 atmospheric & weather budgets
  cloudCount: number;
  rainParticleCount: number;
  splashCount: number;
  starCount: number;
  enableWetSurfaces: boolean;
  enableWindSway: boolean;
  enableHeightFog: boolean;
  scatteringQuality: 0 | 1 | 2;
  nightLampCount: number;
}

export interface LightingPresetParams {
  id: Exclude<LightingPreset, 'custom'>;
  label: string;
  sunElevation: number;
  sunAzimuthDeg: number;
  sunColorHex: number;
  sunIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  fogHex: number;
  fogDensity: number;
  skyTurbidity: number;
  skyRayleigh: number;
  exposure: number;
}

export const GRAPHICS_PRESET_CONFIGS: Record<GraphicsQuality, GraphicsPresetConfig> = {
  low: {
    id: 'low',
    label: 'Low',
    textureSize: 256,
    maxAnisotropy: 1,
    pixelRatioCap: 0.9,
    shadowMapSize: 0,
    useCsm: false,
    csmCascades: 2,
    treeCount: 95,
    grassCount: 160,
    shrubCount: 45,
    reedCount: 40,
    courtyardPaverCount: 80,
    distantBuildingCount: 90,
    lodDetailDist: 45,
    lodMidDist: 140,
    fogDensity: 0.0028,
    cloudCount: 12,
    rainParticleCount: 420,
    splashCount: 60,
    starCount: 360,
    enableWetSurfaces: false,
    enableWindSway: false,
    enableHeightFog: false,
    scatteringQuality: 0,
    nightLampCount: 2,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    textureSize: 512,
    maxAnisotropy: 2,
    pixelRatioCap: 1.15,
    shadowMapSize: 1024,
    useCsm: false,
    csmCascades: 2,
    treeCount: 165,
    grassCount: 420,
    shrubCount: 95,
    reedCount: 90,
    courtyardPaverCount: 160,
    distantBuildingCount: 180,
    lodDetailDist: 70,
    lodMidDist: 210,
    fogDensity: 0.0024,
    cloudCount: 24,
    rainParticleCount: 1100,
    splashCount: 150,
    starCount: 650,
    enableWetSurfaces: true,
    enableWindSway: true,
    enableHeightFog: true,
    scatteringQuality: 1,
    nightLampCount: 4,
  },
  high: {
    id: 'high',
    label: 'High',
    textureSize: 512,
    maxAnisotropy: 4,
    pixelRatioCap: 1.5,
    shadowMapSize: 2048,
    useCsm: true,
    csmCascades: 3,
    treeCount: 230,
    grassCount: 750,
    shrubCount: 150,
    reedCount: 140,
    courtyardPaverCount: 240,
    distantBuildingCount: 260,
    lodDetailDist: 95,
    lodMidDist: 290,
    fogDensity: 0.0021,
    cloudCount: 38,
    rainParticleCount: 2200,
    splashCount: 280,
    starCount: 1050,
    enableWetSurfaces: true,
    enableWindSway: true,
    enableHeightFog: true,
    scatteringQuality: 2,
    nightLampCount: 5,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    textureSize: 1024,
    maxAnisotropy: 8,
    pixelRatioCap: 2.0,
    shadowMapSize: 2048,
    useCsm: true,
    csmCascades: 3,
    treeCount: 300,
    grassCount: 1100,
    shrubCount: 210,
    reedCount: 200,
    courtyardPaverCount: 320,
    distantBuildingCount: 320,
    lodDetailDist: 130,
    lodMidDist: 380,
    fogDensity: 0.0019,
    cloudCount: 54,
    rainParticleCount: 3600,
    splashCount: 440,
    starCount: 1450,
    enableWetSurfaces: true,
    enableWindSway: true,
    enableHeightFog: true,
    scatteringQuality: 2,
    nightLampCount: 6,
  },
};

export const LIGHTING_PRESETS: Record<Exclude<LightingPreset, 'custom'>, LightingPresetParams> = {
  morning: {
    id: 'morning',
    label: 'Morning Mist',
    sunElevation: 17,
    sunAzimuthDeg: 104,
    sunColorHex: 0xffdeb4,
    sunIntensity: 2.15,
    hemiSkyHex: 0x9fc8ea,
    hemiGroundHex: 0x5d4b37,
    hemiIntensity: 0.72,
    fogHex: 0xcfdbe2,
    fogDensity: 0.0025,
    skyTurbidity: 4.1,
    skyRayleigh: 2.35,
    exposure: 0.96,
  },
  afternoon: {
    id: 'afternoon',
    label: 'Afternoon Sun',
    sunElevation: 34,
    sunAzimuthDeg: 138,
    sunColorHex: 0xfff0d6,
    sunIntensity: 2.35,
    hemiSkyHex: 0x99c6ec,
    hemiGroundHex: 0x62503b,
    hemiIntensity: 0.76,
    fogHex: 0xc5d5e1,
    fogDensity: 0.0019,
    skyTurbidity: 2.8,
    skyRayleigh: 2.45,
    exposure: 0.98,
  },
};

export function getGraphicsPresetConfig(
  preset: GraphicsQuality,
  isSoftwareGl: boolean,
): GraphicsPresetConfig {
  const base = GRAPHICS_PRESET_CONFIGS[preset] ?? GRAPHICS_PRESET_CONFIGS.high;
  if (!isSoftwareGl) {
    return base;
  }
  return {
    ...base,
    pixelRatioCap: 1.0,
    maxAnisotropy: Math.min(2, base.maxAnisotropy),
    shadowMapSize: 0,
    useCsm: false,
    cloudCount: Math.min(base.cloudCount, 24),
    rainParticleCount: Math.min(base.rainParticleCount, 1200),
    splashCount: Math.min(base.splashCount, 120),
    starCount: Math.min(base.starCount, 600),
    nightLampCount: Math.min(base.nightLampCount, 4),
  };
}

export function getLightingPresetParams(preset: LightingPreset): LightingPresetParams {
  if (preset === 'morning') return LIGHTING_PRESETS.morning;
  return LIGHTING_PRESETS.afternoon;
}
