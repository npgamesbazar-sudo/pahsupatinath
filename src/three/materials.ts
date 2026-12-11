import * as THREE from 'three';
import type { ProceduralTextureSet } from './proceduralTextures';

export interface EnvShaderUniforms {
  uTime: { value: number };
  uWindDir: { value: THREE.Vector2 };
  uWindStrength: { value: number };
  uRainIntensity: { value: number };
  uWetness: { value: number };
  uPuddleLevel: { value: number };
  uSeasonFoliageTint: { value: THREE.Color };
  uSeasonGrassTint: { value: THREE.Color };
  uHeightFogColor: { value: THREE.Color };
  uHeightFogDensity: { value: number };
  uHeightFogBaseY: { value: number };
  uEnableWetness: { value: number };
  uEnableWind: { value: number };
  uEnableHeightFog: { value: number };
}

export interface PashupatiMaterials {
  courtyardStone: THREE.MeshStandardMaterial;
  ghatGranite: THREE.MeshStandardMaterial;
  mossStone: THREE.MeshStandardMaterial;
  terracottaBrick: THREE.MeshStandardMaterial;
  whitePlaster: THREE.MeshStandardMaterial;
  carvedWood: THREE.MeshStandardMaterial;
  darkTimber: THREE.MeshStandardMaterial;
  gildedCopper: THREE.MeshPhysicalMaterial;
  silverPlated: THREE.MeshPhysicalMaterial;
  polishedBrass: THREE.MeshPhysicalMaterial;
  agedBronze: THREE.MeshStandardMaterial;
  darkMetal: THREE.MeshStandardMaterial;
  terracottaTile: THREE.MeshStandardMaterial;
  herringboneBrick: THREE.MeshStandardMaterial;
  carvedSandstone: THREE.MeshStandardMaterial;
  terrainGrass: THREE.MeshStandardMaterial;
  riverWater: THREE.MeshPhysicalMaterial;
  sanctumDarkness: THREE.MeshStandardMaterial;
  treeBark: THREE.MeshStandardMaterial;
  treeFoliage: THREE.MeshStandardMaterial;
  grassBlade: THREE.MeshStandardMaterial;
  distantUrban: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  waterUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uSkyColor: { value: THREE.Color };
  };
  envUniforms: EnvShaderUniforms;
  allCsmMaterials: THREE.Material[];
  resetMaterialsBeforeCsm: () => void;
  bindEnvShaderHooks: () => void;
  setEnvQualityFlags: (flags: {
    enableWetSurfaces: boolean;
    enableWindSway: boolean;
    enableHeightFog: boolean;
  }) => void;
  dispose: () => void;
}

const NOOP_BEFORE_COMPILE: THREE.Material['onBeforeCompile'] = () => {};

interface EnvHookSpec {
  windMode: 'none' | 'foliage' | 'grass';
  seasonTint: 'none' | 'foliage' | 'grass';
  wetnessScale: number;
  puddleScale: number;
  heightFog: boolean;
}

function injectEnvShader(
  shader: THREE.WebGLProgramParametersWithUniforms,
  uniforms: EnvShaderUniforms,
  spec: EnvHookSpec,
): void {
  shader.uniforms.uEnvTime = uniforms.uTime;
  shader.uniforms.uWindDir = uniforms.uWindDir;
  shader.uniforms.uWindStrength = uniforms.uWindStrength;
  shader.uniforms.uWetness = uniforms.uWetness;
  shader.uniforms.uPuddleLevel = uniforms.uPuddleLevel;
  shader.uniforms.uSeasonFoliageTint = uniforms.uSeasonFoliageTint;
  shader.uniforms.uSeasonGrassTint = uniforms.uSeasonGrassTint;
  shader.uniforms.uHeightFogColor = uniforms.uHeightFogColor;
  shader.uniforms.uHeightFogDensity = uniforms.uHeightFogDensity;
  shader.uniforms.uHeightFogBaseY = uniforms.uHeightFogBaseY;
  shader.uniforms.uEnableWetness = uniforms.uEnableWetness;
  shader.uniforms.uEnableWind = uniforms.uEnableWind;
  shader.uniforms.uEnableHeightFog = uniforms.uEnableHeightFog;

  const needWorldPos = spec.wetnessScale > 0 || spec.heightFog || spec.windMode !== 'none';
  if (needWorldPos && !shader.vertexShader.includes('vEnvWorldPos')) {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uEnvTime;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        uniform float uEnableWind;
        varying vec3 vEnvWorldPos;
        varying vec3 vEnvWorldNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        ${
          spec.windMode === 'grass'
            ? `
            float grassMask = clamp(transformed.y * 1.1, 0.0, 1.35) * uEnableWind;
            vec4 grassInstPos = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              grassInstPos = instanceMatrix * grassInstPos;
            #endif
            vec3 grassW = (modelMatrix * grassInstPos).xyz;
            float gPhase = grassW.x * 0.55 + grassW.z * 0.48 + uEnvTime * (2.3 + uWindStrength * 2.1);
            float gGust = sin(gPhase) * 0.65 + cos(gPhase * 1.85 + grassW.x * 0.3) * 0.35;
            transformed.x += uWindDir.x * gGust * 0.14 * uWindStrength * grassMask;
            transformed.z += uWindDir.y * gGust * 0.14 * uWindStrength * grassMask;`
            : spec.windMode === 'foliage'
              ? `
            float leafMask = smoothstep(-0.85, 1.3, transformed.y) * uEnableWind;
            vec4 leafInstPos = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              leafInstPos = instanceMatrix * leafInstPos;
            #endif
            vec3 leafW = (modelMatrix * leafInstPos).xyz;
            float lPhase = leafW.x * 0.32 + leafW.z * 0.28 + uEnvTime * (1.75 + uWindStrength * 1.6);
            float lGust = sin(lPhase) * 0.7 + sin(lPhase * 2.3 + leafW.y * 0.4) * 0.3;
            transformed.x += uWindDir.x * lGust * 0.19 * uWindStrength * leafMask;
            transformed.z += uWindDir.y * lGust * 0.19 * uWindStrength * leafMask;
            transformed.y += cos(lPhase * 1.4) * 0.04 * uWindStrength * leafMask;`
              : ''
        }`,
      )
      .replace(
        '#include <project_vertex>',
        `vec4 envLocalPos = vec4( transformed, 1.0 );
        #ifdef USE_INSTANCING
          envLocalPos = instanceMatrix * envLocalPos;
        #endif
        vEnvWorldPos = (modelMatrix * envLocalPos).xyz;
        vec3 envLocalNorm = objectNormal;
        #ifdef USE_INSTANCING
          envLocalNorm = mat3(instanceMatrix) * envLocalNorm;
        #endif
        vEnvWorldNormal = normalize(mat3(modelMatrix) * envLocalNorm);
        #include <project_vertex>`,
      );
  }

  const needFragHook =
    spec.seasonTint !== 'none' || spec.wetnessScale > 0 || spec.heightFog;
  if (needFragHook && !shader.fragmentShader.includes('uEnvTime')) {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uEnvTime;
      uniform float uWetness;
      uniform float uPuddleLevel;
      uniform vec3 uSeasonFoliageTint;
      uniform vec3 uSeasonGrassTint;
      uniform vec3 uHeightFogColor;
      uniform float uHeightFogDensity;
      uniform float uHeightFogBaseY;
      uniform float uEnableWetness;
      uniform float uEnableHeightFog;
      varying vec3 vEnvWorldPos;
      varying vec3 vEnvWorldNormal;

      float envPuddleMask(vec3 wPos, vec3 wNorm, float puddleLvl) {
        float flatSurface = smoothstep(0.82, 0.96, wNorm.y);
        if (flatSurface <= 0.01 || puddleLvl <= 0.01) return 0.0;
        float n1 = sin(wPos.x * 0.42 + cos(wPos.z * 0.37) * 1.4);
        float n2 = cos(wPos.z * 0.58 - sin(wPos.x * 0.51) * 1.2);
        float patchVal = (n1 * 0.5 + n2 * 0.5) * 0.5 + 0.5;
        return flatSurface * smoothstep(0.92 - puddleLvl * 0.72, 0.92 - puddleLvl * 0.3, patchVal);
      }`,
    );

    if (spec.seasonTint !== 'none' || spec.wetnessScale > 0) {
      const tintSnippet =
        spec.seasonTint === 'foliage'
          ? `diffuseColor.rgb *= uSeasonFoliageTint;`
          : spec.seasonTint === 'grass'
            ? `diffuseColor.rgb *= uSeasonGrassTint;`
            : '';

      const wetColorSnippet =
        spec.wetnessScale > 0
          ? `
          float envWet = uWetness * ${spec.wetnessScale.toFixed(2)} * uEnableWetness;
          if (envWet > 0.005) {
            float upWet = mix(0.65, 1.0, clamp(vEnvWorldNormal.y * 0.5 + 0.5, 0.0, 1.0));
            float pMask = ${
              spec.puddleScale > 0
                ? `envPuddleMask(vEnvWorldPos, vEnvWorldNormal, uPuddleLevel * ${spec.puddleScale.toFixed(2)}) * uEnableWetness;`
                : '0.0;'
            }
            diffuseColor.rgb *= mix(1.0, 0.48, clamp(envWet * upWet, 0.0, 0.88));
            diffuseColor.rgb *= mix(1.0, 0.68, pMask);
          }`
          : '';

      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        ${tintSnippet}
        ${wetColorSnippet}`,
      );
    }

    if (spec.wetnessScale > 0) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float envRoughWet = uWetness * ${spec.wetnessScale.toFixed(2)} * uEnableWetness;
        if (envRoughWet > 0.005) {
          float upMask = smoothstep(0.15, 0.88, vEnvWorldNormal.y);
          roughnessFactor = mix(roughnessFactor, 0.19, clamp(envRoughWet * upMask * 0.82, 0.0, 0.86));
          ${
            spec.puddleScale > 0
              ? `float pRoughMask = envPuddleMask(vEnvWorldPos, vEnvWorldNormal, uPuddleLevel * ${spec.puddleScale.toFixed(2)}) * uEnableWetness;
                 roughnessFactor = mix(roughnessFactor, 0.04, clamp(pRoughMask * 0.94, 0.0, 0.94));`
              : ''
          }
        }`,
      );
    }

    if (spec.heightFog) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <fog_fragment>',
        `#include <fog_fragment>
        if (uEnableHeightFog > 0.5 && uHeightFogDensity > 0.0001) {
          float hElevFactor = smoothstep(uHeightFogBaseY + 9.0, uHeightFogBaseY - 4.5, vEnvWorldPos.y);
          #ifdef USE_FOG
            float hDistFactor = 1.0 - exp(-uHeightFogDensity * 0.022 * vFogDepth);
          #else
            float hDistFactor = 0.0;
          #endif
          float hFogMix = clamp(hElevFactor * hDistFactor * 1.15, 0.0, 0.78);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, uHeightFogColor, hFogMix);
        }`,
      );
    }
  }
}

export function createPashupatiMaterials(
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
): PashupatiMaterials {
  const courtyardStone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.stoneColor,
    normalMap: textures.stoneNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.stoneRoughness,
    roughness: 1.0,
    aoMap: textures.stoneAo,
    aoMapIntensity: 0.65,
    metalness: 0.02,
  });

  const ghatGranite = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.graniteColor,
    normalMap: textures.graniteNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: textures.graniteRoughness,
    roughness: 1.0,
    metalness: 0.03,
  });

  const mossStone = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.mossStoneColor,
    normalMap: textures.mossStoneNormal,
    normalScale: new THREE.Vector2(1.05, 1.05),
    roughness: 0.91,
    metalness: 0.02,
  });

  const terracottaBrick = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.brickColor,
    normalMap: textures.brickNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures.brickRoughness,
    roughness: 1.0,
    aoMap: textures.brickAo,
    aoMapIntensity: 0.55,
    metalness: 0.01,
  });

  const whitePlaster = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.plasterColor,
    normalMap: textures.plasterNormal,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.88,
    metalness: 0.01,
  });

  const carvedWood = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.woodColor,
    normalMap: textures.woodNormal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: textures.woodRoughness,
    roughness: 0.96,
    metalness: 0.04,
  });

  const darkTimber = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.agedTimberColor,
    normalMap: textures.agedTimberNormal,
    normalScale: new THREE.Vector2(0.8, 0.8),
    roughness: 0.86,
    metalness: 0.04,
  });

  // Burnished gilded copper sheets with anisotropic clearcoat sheen calibrated so ACES never clips white
  const gildedCopper = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.copperRoofColor,
    normalMap: textures.copperRoofNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughnessMap: textures.copperRoofRoughness,
    roughness: 1.0,
    metalnessMap: textures.copperRoofMetalness,
    metalness: 0.9,
    clearcoat: 0.14,
    clearcoatRoughness: 0.36,
    envMapIntensity: 0.88,
  });

  // Embossed repoussé silver-plated sanctum doors (Pashupatinath cardinal portals)
  const silverPlated = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: textures.silverDoorColor,
    normalMap: textures.silverDoorNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: textures.silverDoorRoughness,
    roughness: 0.92,
    metalnessMap: textures.silverDoorMetalness,
    metalness: 0.94,
    clearcoat: 0.1,
    clearcoatRoughness: 0.28,
    envMapIntensity: 1.02,
  });

  // Warm hammered brass for Dipastambha basins, kalashes, and Guhyeshwari serpent canopy
  const polishedBrass = new THREE.MeshPhysicalMaterial({
    color: 0xd9ad4d,
    normalMap: textures.copperRoofNormal,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.31,
    metalness: 0.9,
    clearcoat: 0.16,
    clearcoatRoughness: 0.3,
    envMapIntensity: 0.96,
  });

  const agedBronze = new THREE.MeshStandardMaterial({
    color: 0x7a623f,
    normalMap: textures.copperRoofNormal,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.4,
    metalness: 0.82,
    envMapIntensity: 0.92,
  });

  const darkMetal = new THREE.MeshStandardMaterial({
    color: 0x3b342e,
    normalMap: textures.copperRoofNormal,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.46,
    metalness: 0.82,
    envMapIntensity: 0.88,
  });

  const terracottaTile = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.terracottaTileColor,
    normalMap: textures.terracottaTileNormal,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughness: 0.83,
    metalness: 0.03,
  });

  const herringboneBrick = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.herringboneColor,
    normalMap: textures.herringboneNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: textures.herringboneRoughness,
    roughness: 0.94,
    metalness: 0.02,
  });

  const carvedSandstone = new THREE.MeshStandardMaterial({
    color: 0xc8b596,
    map: textures.plasterColor,
    normalMap: textures.graniteNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.87,
    metalness: 0.02,
  });

  const terrainGrass = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.grassGroundColor,
    normalMap: textures.grassGroundNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.01,
  });

  const sanctumDarkness = new THREE.MeshStandardMaterial({
    color: 0x16100c,
    roughness: 0.96,
    metalness: 0.0,
  });

  const treeBark = new THREE.MeshStandardMaterial({
    color: 0x5c4734,
    map: textures.agedTimberColor,
    normalMap: textures.agedTimberNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.94,
    metalness: 0.0,
  });

  const treeFoliage = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.foliageLeafAtlas,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.85,
    metalness: 0.01,
  });

  const grassBlade = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.grassTuftTex,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.86,
    metalness: 0.0,
  });

  const distantUrban = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.plasterColor,
    roughness: 0.9,
    metalness: 0.02,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.68,
  });

  const envUniforms: EnvShaderUniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(-0.7, -0.7) },
    uWindStrength: { value: 0.3 },
    uRainIntensity: { value: 0 },
    uWetness: { value: 0 },
    uPuddleLevel: { value: 0 },
    uSeasonFoliageTint: { value: new THREE.Color(1, 1, 1) },
    uSeasonGrassTint: { value: new THREE.Color(1, 1, 1) },
    uHeightFogColor: { value: new THREE.Color(0xc5d5e1) },
    uHeightFogDensity: { value: 0.008 },
    uHeightFogBaseY: { value: 3.5 },
    uEnableWetness: { value: 1 },
    uEnableWind: { value: 1 },
    uEnableHeightFog: { value: 1 },
  };

  const waterUniforms = {
    uTime: envUniforms.uTime,
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.4).normalize() },
    uSkyColor: { value: new THREE.Color(0xb8d4e8) },
    uRainIntensity: envUniforms.uRainIntensity,
    uWindStrength: envUniforms.uWindStrength,
  };

  // Fresnel-reflective flowing Bagmati River shader extending MeshPhysicalMaterial
  const riverWater = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(0x2f7d86),
    emissive: new THREE.Color(0x10363e),
    emissiveIntensity: 0.38,
    roughness: isSoftwareGl ? 0.16 : 0.09,
    metalness: 0.15,
    clearcoat: 0.85,
    clearcoatRoughness: 0.08,
    envMapIntensity: 1.35,
    transparent: true,
    opacity: 0.91,
  });

  riverWater.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = waterUniforms.uTime;
    shader.uniforms.uSunDir = waterUniforms.uSunDir;
    shader.uniforms.uSkyColor = waterUniforms.uSkyColor;
    shader.uniforms.uRainIntensity = waterUniforms.uRainIntensity;
    shader.uniforms.uWindStrength = waterUniforms.uWindStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform float uWindStrength;
        varying vec3 vWaterWorldPos;
        varying vec2 vWaterUv;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vWaterUv = uv;
        float wBoost = 1.0 + uWindStrength * 0.55;
        float w1 = sin(transformed.z * 0.85 + uTime * 2.1 + transformed.x * 0.45) * 0.032 * wBoost;
        float w2 = cos(transformed.x * 1.45 - uTime * 1.7 + transformed.z * 0.65) * 0.022 * wBoost;
        float w3 = sin((transformed.x + transformed.z) * 2.3 + uTime * 2.9) * 0.012 * wBoost;
        transformed.y += w1 + w2 + w3;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vWaterWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec3 uSunDir;
        uniform vec3 uSkyColor;
        uniform float uRainIntensity;
        uniform float uWindStrength;
        varying vec3 vWaterWorldPos;
        varying vec2 vWaterUv;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Dual-frequency flow bands & shoreline distance factor
        float shoreEdge = abs(vWaterUv.x - 1.0); // 0 center .. 1 shoreline
        float flowA = sin(vWaterWorldPos.z * 1.4 - uTime * 2.6 + sin(vWaterWorldPos.x * 1.1) * 1.8);
        float flowB = cos(vWaterWorldPos.x * 2.8 + vWaterWorldPos.z * 2.1 - uTime * 3.1);

        // Raindrop capillary ring ripples across Bagmati surface
        float rainRippleA = sin(vWaterWorldPos.x * 14.0 + uTime * 11.0) * cos(vWaterWorldPos.z * 14.0 - uTime * 9.5);
        float rainRippleB = sin((vWaterWorldPos.x - vWaterWorldPos.z) * 19.0 + uTime * 14.0);
        float rainDisturb = (rainRippleA + rainRippleB * 0.65) * uRainIntensity;

        // Deep mineral river center transitioning to shallower silty edge
        vec3 deepCol = vec3(0.04, 0.21, 0.26);
        vec3 shallowCol = vec3(0.11, 0.37, 0.40);
        vec3 siltEdgeCol = vec3(0.18, 0.31, 0.28);
        vec3 foamCol = vec3(0.74, 0.86, 0.88);

        vec3 baseWater = mix(deepCol, shallowCol, 0.5 + 0.5 * flowA);
        baseWater = mix(baseWater, siltEdgeCol, smoothstep(0.68, 0.98, shoreEdge) * 0.55);

        // Fresnel grazing sky reflection + animated ripple normal tilt
        vec3 viewDirW = normalize(cameraPosition - vWaterWorldPos);
        vec3 rippleN = normalize(vec3(
          sin(vWaterWorldPos.x * 4.5 + uTime * 2.5) * (0.09 + uWindStrength * 0.05) + rainDisturb * 0.16,
          1.0,
          cos(vWaterWorldPos.z * 4.2 - uTime * 2.9) * (0.09 + uWindStrength * 0.05) + rainDisturb * 0.16
        ));
        float fresnel = pow(1.0 - max(dot(rippleN, viewDirW), 0.0), 3.0);
        vec3 skyRefl = mix(uSkyColor * 0.78, uSkyColor * 1.05, 0.38);
        diffuseColor.rgb = mix(baseWater, skyRefl, clamp(fresnel * 0.78, 0.08, 0.76));

        // Sun/moon glitter & rain capillary shimmer
        vec3 halfVec = normalize(uSunDir + viewDirW);
        float specSparkle = pow(max(dot(rippleN, halfVec), 0.0), 48.0) * max(0.0, uSunDir.y * 2.2);
        diffuseColor.rgb += vec3(0.95, 0.88, 0.72) * specSparkle * 0.42;
        diffuseColor.rgb += vec3(0.55, 0.68, 0.76) * max(0.0, rainDisturb) * 0.14;

        float crest = smoothstep(0.74, 0.98, flowB * 0.5 + 0.5);
        float edgeFoam = smoothstep(0.84, 0.99, shoreEdge) * (0.45 + 0.55 * sin(vWaterWorldPos.z * 3.5 - uTime * 2.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, foamCol, clamp(crest * 0.32 + edgeFoam * 0.35 + uRainIntensity * 0.08, 0.0, 0.58));
        diffuseColor.a = mix(0.93, 0.72, smoothstep(0.86, 1.0, shoreEdge));`,
      );
  };

  const envHookSpecs: Array<{ mat: THREE.Material; key: string; spec: EnvHookSpec }> = [
    {
      mat: courtyardStone,
      key: 'env-courtyard',
      spec: { windMode: 'none', seasonTint: 'none', wetnessScale: 1.0, puddleScale: 1.0, heightFog: true },
    },
    {
      mat: ghatGranite,
      key: 'env-granite',
      spec: { windMode: 'none', seasonTint: 'none', wetnessScale: 1.0, puddleScale: 0.75, heightFog: true },
    },
    {
      mat: mossStone,
      key: 'env-moss',
      spec: { windMode: 'none', seasonTint: 'none', wetnessScale: 0.9, puddleScale: 0.3, heightFog: true },
    },
    {
      mat: terracottaBrick,
      key: 'env-brick',
      spec: { windMode: 'none', seasonTint: 'none', wetnessScale: 0.78, puddleScale: 0.15, heightFog: true },
    },
    {
      mat: herringboneBrick,
      key: 'env-herringbone',
      spec: { windMode: 'none', seasonTint: 'none', wetnessScale: 0.85, puddleScale: 0.35, heightFog: true },
    },
    {
      mat: carvedSandstone,
      key: 'env-sandstone',
      spec: { windMode: 'none', seasonTint: 'none', wetnessScale: 0.85, puddleScale: 0.2, heightFog: true },
    },
    {
      mat: terrainGrass,
      key: 'env-terrain',
      spec: { windMode: 'none', seasonTint: 'grass', wetnessScale: 0.65, puddleScale: 0.25, heightFog: true },
    },
    {
      mat: treeFoliage,
      key: 'env-foliage',
      spec: { windMode: 'foliage', seasonTint: 'foliage', wetnessScale: 0.25, puddleScale: 0, heightFog: true },
    },
    {
      mat: grassBlade,
      key: 'env-grass',
      spec: { windMode: 'grass', seasonTint: 'grass', wetnessScale: 0.25, puddleScale: 0, heightFog: true },
    },
    {
      mat: distantUrban,
      key: 'env-distant',
      spec: { windMode: 'none', seasonTint: 'none', wetnessScale: 0, puddleScale: 0, heightFog: true },
    },
  ];

  const allMaterials: THREE.Material[] = [
    courtyardStone,
    ghatGranite,
    mossStone,
    terracottaBrick,
    whitePlaster,
    carvedWood,
    darkTimber,
    gildedCopper,
    silverPlated,
    polishedBrass,
    agedBronze,
    darkMetal,
    terracottaTile,
    herringboneBrick,
    carvedSandstone,
    terrainGrass,
    riverWater,
    sanctumDarkness,
    treeBark,
    treeFoliage,
    grassBlade,
    distantUrban,
    contactShadow,
  ];

  const allCsmMaterials: THREE.Material[] = [
    courtyardStone,
    ghatGranite,
    mossStone,
    terracottaBrick,
    whitePlaster,
    carvedWood,
    darkTimber,
    gildedCopper,
    silverPlated,
    polishedBrass,
    agedBronze,
    darkMetal,
    terracottaTile,
    herringboneBrick,
    carvedSandstone,
    terrainGrass,
    treeBark,
    treeFoliage,
    grassBlade,
    distantUrban,
  ];

  function resetMaterialsBeforeCsm(): void {
    for (const m of allCsmMaterials) {
      delete m.defines?.USE_CSM;
      delete m.defines?.CSM_CASCADES;
      delete m.defines?.CSM_FADE;
      m.onBeforeCompile = NOOP_BEFORE_COMPILE;
      m.customProgramCacheKey = () => 'pashupati-std';
      m.needsUpdate = true;
    }
  }

  function bindEnvShaderHooks(): void {
    for (const entry of envHookSpecs) {
      const prevCompile = entry.mat.onBeforeCompile;
      const cacheKey = entry.key;
      entry.mat.customProgramCacheKey = () => `${cacheKey}-${entry.mat.defines?.USE_CSM ? 'csm' : 'nocsm'}`;
      entry.mat.onBeforeCompile = (shader, renderer) => {
        if (prevCompile && prevCompile !== NOOP_BEFORE_COMPILE) {
          prevCompile.call(entry.mat, shader, renderer);
        }
        injectEnvShader(shader, envUniforms, entry.spec);
      };
      entry.mat.needsUpdate = true;
    }
  }

  bindEnvShaderHooks();

  return {
    courtyardStone,
    ghatGranite,
    mossStone,
    terracottaBrick,
    whitePlaster,
    carvedWood,
    darkTimber,
    gildedCopper,
    silverPlated,
    polishedBrass,
    agedBronze,
    darkMetal,
    terracottaTile,
    herringboneBrick,
    carvedSandstone,
    terrainGrass,
    riverWater,
    sanctumDarkness,
    treeBark,
    treeFoliage,
    grassBlade,
    distantUrban,
    contactShadow,
    waterUniforms,
    envUniforms,
    allCsmMaterials,
    resetMaterialsBeforeCsm,
    bindEnvShaderHooks,
    setEnvQualityFlags({ enableWetSurfaces, enableWindSway, enableHeightFog }) {
      envUniforms.uEnableWetness.value = enableWetSurfaces ? 1 : 0;
      envUniforms.uEnableWind.value = enableWindSway ? 1 : 0;
      envUniforms.uEnableHeightFog.value = enableHeightFog ? 1 : 0;
    },
    dispose() {
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
