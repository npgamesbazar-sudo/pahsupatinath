import type { CameraMode } from '../types/explorer';

export type CaptureResolutionId = 'viewport' | '1080p' | '1440p' | '4k';
export type CompositionGuideId = 'none' | 'thirds' | 'golden' | 'crosshair' | 'safe-frame';
export type ReplayCameraAngle = 'recorded' | 'orbit' | 'chase' | 'aerial';

export interface CameraOpticalSettings {
  fov: number;
  exposureBias: number;
  dofEnabled: boolean;
  focusDistance: number;
  apertureFStop: number;
  motionBlurEnabled: boolean;
  ambientOcclusionEnabled: boolean;
  vignetteStrength: number;
  freezePlayerInPhotoMode: boolean;
  includeMultiplayerInPhoto: boolean;
  burnCompositionGuides: boolean;
  showCompositionGrid: boolean;
  compositionGuide: CompositionGuideId;
  showHorizonGuide: boolean;
  showSafeFrame: boolean;
  captureResolution: CaptureResolutionId;
  cameraShakeEnabled: boolean;
  freeMoveSpeed: number;
}

export interface CaptureResolutionOption {
  id: CaptureResolutionId;
  label: string;
  targetWidth: number;
  targetHeight: number;
}

export const CAPTURE_RESOLUTION_OPTIONS: CaptureResolutionOption[] = [
  { id: 'viewport', label: 'Viewport', targetWidth: 0, targetHeight: 0 },
  { id: '1080p', label: '1920×1080', targetWidth: 1920, targetHeight: 1080 },
  { id: '1440p', label: '2560×1440', targetWidth: 2560, targetHeight: 1440 },
  { id: '4k', label: '3840×2160', targetWidth: 3840, targetHeight: 2160 },
];

export const CAMERA_MODE_LABELS: Record<CameraMode, string> = {
  'first-person': 'First-Person',
  'third-person': 'Third-Person',
  cinematic: 'Cinematic',
  free: 'Free Cam',
  photography: 'Photo Mode',
};

export function createDefaultOpticalSettings(): CameraOpticalSettings {
  return {
    fov: 56,
    exposureBias: 1.0,
    dofEnabled: false,
    focusDistance: 16,
    apertureFStop: 4.0,
    motionBlurEnabled: false,
    ambientOcclusionEnabled: false,
    vignetteStrength: 0.14,
    freezePlayerInPhotoMode: true,
    includeMultiplayerInPhoto: true,
    burnCompositionGuides: false,
    showCompositionGrid: true,
    compositionGuide: 'thirds',
    showHorizonGuide: true,
    showSafeFrame: false,
    captureResolution: 'viewport',
    cameraShakeEnabled: true,
    freeMoveSpeed: 10,
  };
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

export function clampOpticalSettings(
  input: Partial<CameraOpticalSettings>,
): CameraOpticalSettings {
  const base = createDefaultOpticalSettings();
  return {
    ...base,
    ...input,
    fov: clampNumber(input.fov ?? base.fov, 24, 105),
    exposureBias: clampNumber(input.exposureBias ?? base.exposureBias, 0.45, 1.85),
    focusDistance: clampNumber(input.focusDistance ?? base.focusDistance, 1.5, 120),
    apertureFStop: clampNumber(input.apertureFStop ?? base.apertureFStop, 1.4, 16),
    vignetteStrength: clampNumber(input.vignetteStrength ?? base.vignetteStrength, 0, 0.85),
    freeMoveSpeed: clampNumber(input.freeMoveSpeed ?? base.freeMoveSpeed, 2, 28),
  };
}

/**
 * Converts physical f-stop (f/1.4 - f/16) to Three.js BokehPass aperture & maxblur parameters.
 */
export function fStopToBokehParams(fStop: number): { aperture: number; maxblur: number } {
  const clamped = clampNumber(fStop, 1.4, 16);
  // Lower f-stop = wider aperture = stronger shallow depth of field
  const norm = (16 - clamped) / (16 - 1.4); // 0 at f/16, 1 at f/1.4
  const aperture = 0.00008 + norm * norm * 0.0011;
  const maxblur = 0.0015 + norm * 0.011;
  return { aperture, maxblur };
}

/**
 * Computes approximate 35mm full-frame focal length equivalent (in mm) for display from vertical FOV.
 */
export function verticalFovToFocalLengthMm(fovDeg: number, aspect = 16 / 9): number {
  const vRad = (clampNumber(fovDeg, 18, 120) * Math.PI) / 180;
  const hRad = 2 * Math.atan(Math.tan(vRad * 0.5) * Math.max(0.5, aspect));
  // 36mm full-frame horizontal sensor width
  const focalMm = 18 / Math.tan(hRad * 0.5);
  return Math.round(clampNumber(focalMm, 10, 200));
}

/**
 * Computes aspect-preserving capture pixel dimensions bounded by WebGL limits.
 */
export function computeCaptureDimensions(
  viewportWidth: number,
  viewportHeight: number,
  resolutionId: CaptureResolutionId,
  maxRenderDim = 4096,
): { width: number; height: number } {
  const safeW = Math.max(160, Math.round(viewportWidth));
  const safeH = Math.max(120, Math.round(viewportHeight));
  const aspect = safeW / safeH;

  if (resolutionId === 'viewport') {
    return {
      width: Math.min(safeW, maxRenderDim),
      height: Math.min(safeH, maxRenderDim),
    };
  }

  const spec = CAPTURE_RESOLUTION_OPTIONS.find((o) => o.id === resolutionId);
  const targetW = spec?.targetWidth || safeW;
  const targetH = spec?.targetHeight || safeH;

  // Preserve viewport aspect ratio while matching target pixel scale cleanly
  let outW = Math.round(targetH * aspect);
  let outH = targetH;
  if (outW > targetW) {
    outW = targetW;
    outH = Math.max(120, Math.round(targetW / aspect));
  }

  if (outW > maxRenderDim) {
    const scale = maxRenderDim / outW;
    outW = maxRenderDim;
    outH = Math.max(120, Math.round(outH * scale));
  }
  if (outH > maxRenderDim) {
    const scale = maxRenderDim / outH;
    outH = maxRenderDim;
    outW = Math.max(160, Math.round(outW * scale));
  }

  return { width: outW, height: outH };
}
