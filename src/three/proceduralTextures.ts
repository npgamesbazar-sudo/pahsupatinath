import * as THREE from 'three';

export interface ProceduralTextureSet {
  stoneColor: THREE.Texture;
  stoneNormal: THREE.CanvasTexture;
  stoneRoughness: THREE.CanvasTexture;
  stoneAo: THREE.CanvasTexture;

  brickColor: THREE.Texture;
  brickNormal: THREE.CanvasTexture;
  brickRoughness: THREE.CanvasTexture;
  brickAo: THREE.CanvasTexture;

  woodColor: THREE.Texture;
  woodNormal: THREE.CanvasTexture;
  woodRoughness: THREE.CanvasTexture;

  agedTimberColor: THREE.CanvasTexture;
  agedTimberNormal: THREE.CanvasTexture;

  copperRoofColor: THREE.CanvasTexture;
  copperRoofNormal: THREE.CanvasTexture;
  copperRoofRoughness: THREE.CanvasTexture;
  copperRoofMetalness: THREE.CanvasTexture;

  terracottaTileColor: THREE.CanvasTexture;
  terracottaTileNormal: THREE.CanvasTexture;

  graniteColor: THREE.CanvasTexture;
  graniteNormal: THREE.CanvasTexture;
  graniteRoughness: THREE.CanvasTexture;

  mossStoneColor: THREE.CanvasTexture;
  mossStoneNormal: THREE.CanvasTexture;

  grassGroundColor: THREE.CanvasTexture;
  grassGroundNormal: THREE.CanvasTexture;

  plasterColor: THREE.CanvasTexture;
  plasterNormal: THREE.CanvasTexture;

  silverDoorColor: THREE.CanvasTexture;
  silverDoorNormal: THREE.CanvasTexture;
  silverDoorRoughness: THREE.CanvasTexture;
  silverDoorMetalness: THREE.CanvasTexture;

  herringboneColor: THREE.CanvasTexture;
  herringboneNormal: THREE.CanvasTexture;
  herringboneRoughness: THREE.CanvasTexture;

  foliageLeafAtlas: THREE.CanvasTexture;
  grassTuftTex: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;

  setAnisotropy: (anisotropy: number) => void;
  dispose: () => void;
}

function createCanvas(
  size: number,
  drawFn: (ctx: CanvasRenderingContext2D, size: number) => void,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    drawFn(ctx, size);
  }
  return canvas;
}

function makeCanvasTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor: boolean,
  anisotropy: number,
  clampEdge = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clampEdge ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Computes a seamless Tangent-Space Normal Map & Ambient Occlusion Map from a height canvas
 * using a 3x3 Sobel filter.
 */
function buildNormalAndAoFromHeight(
  heightCanvas: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): { normal: THREE.CanvasTexture; ao: THREE.CanvasTexture } {
  const s = heightCanvas.width;
  const srcCtx = heightCanvas.getContext('2d', { willReadFrequently: true });
  const srcData = srcCtx ? srcCtx.getImageData(0, 0, s, s).data : new Uint8ClampedArray(s * s * 4);

  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = s;
  normalCanvas.height = s;
  const nCtx = normalCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(s, s);

  const aoCanvas = document.createElement('canvas');
  aoCanvas.width = s;
  aoCanvas.height = s;
  const aoCtx = aoCanvas.getContext('2d')!;
  const aoImg = aoCtx.createImageData(s, s);

  const sample = (x: number, y: number): number => {
    const wx = ((x % s) + s) % s;
    const wy = ((y % s) + s) % s;
    return srcData[(wy * s + wx) * 4] / 255;
  };

  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const c = sample(x, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dX = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dY = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      let nx = -dX;
      let ny = -dY;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * s + x) * 4;
      nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      // Local cavity occlusion from neighborhood height difference
      const avg = (tl + t + tr + l + r + bl + b + br) / 8;
      const aoVal = Math.max(0.32, Math.min(1.0, 0.78 + (c - avg) * 1.45 + (c - 0.5) * 0.25));
      const aoByte = Math.round(aoVal * 255);
      aoImg.data[idx] = aoByte;
      aoImg.data[idx + 1] = aoByte;
      aoImg.data[idx + 2] = aoByte;
      aoImg.data[idx + 3] = 255;
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  aoCtx.putImageData(aoImg, 0, 0);

  return {
    normal: makeCanvasTexture(normalCanvas, repeatX, repeatY, false, anisotropy),
    ao: makeCanvasTexture(aoCanvas, repeatX, repeatY, false, anisotropy),
  };
}

function loadImageTextureWithMaps(
  loader: THREE.TextureLoader,
  url: string,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  sampleSize: number,
  normalStrength: number,
  roughMin: number,
  roughMax: number,
  fallbackHex: string,
): Promise<{
  color: THREE.Texture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  ao: THREE.CanvasTexture;
}> {
  return new Promise((resolve) => {
    const buildDerivedMaps = (imgSource: CanvasImageSource | null) => {
      const hCanvas = createCanvas(sampleSize, (ctx, s) => {
        if (imgSource) {
          ctx.drawImage(imgSource, 0, 0, s, s);
          const id = ctx.getImageData(0, 0, s, s);
          for (let i = 0; i < id.data.length; i += 4) {
            const lum = id.data[i] * 0.299 + id.data[i + 1] * 0.587 + id.data[i + 2] * 0.114;
            id.data[i] = lum;
            id.data[i + 1] = lum;
            id.data[i + 2] = lum;
          }
          ctx.putImageData(id, 0, 0);
        } else {
          ctx.fillStyle = '#888888';
          ctx.fillRect(0, 0, s, s);
        }
      });

      const rCanvas = createCanvas(sampleSize, (ctx, s) => {
        ctx.drawImage(hCanvas, 0, 0, s, s);
        const id = ctx.getImageData(0, 0, s, s);
        for (let i = 0; i < id.data.length; i += 4) {
          const lum = id.data[i] / 255;
          // Recessed mortar/crevices are rougher; exposed raised faces are slightly smoother
          const rVal = Math.round((roughMax - lum * (roughMax - roughMin)) * 255);
          id.data[i] = rVal;
          id.data[i + 1] = rVal;
          id.data[i + 2] = rVal;
        }
        ctx.putImageData(id, 0, 0);
      });

      const { normal, ao } = buildNormalAndAoFromHeight(hCanvas, normalStrength, repeatX, repeatY, anisotropy);
      const roughness = makeCanvasTexture(rCanvas, repeatX, repeatY, false, anisotropy);
      return { normal, roughness, ao };
    };

    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeatX, repeatY);
        tex.anisotropy = anisotropy;
        tex.needsUpdate = true;
        const maps = buildDerivedMaps(tex.image as CanvasImageSource);
        resolve({ color: tex, ...maps });
      },
      undefined,
      () => {
        const fbCanvas = createCanvas(sampleSize, (ctx, s) => {
          ctx.fillStyle = fallbackHex;
          ctx.fillRect(0, 0, s, s);
        });
        const color = makeCanvasTexture(fbCanvas, repeatX, repeatY, true, anisotropy);
        const maps = buildDerivedMaps(null);
        resolve({ color, ...maps });
      },
    );
  });
}

function hash2d(x: number, y: number, seed = 1): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

export async function createProceduralTextureSet(
  renderer: THREE.WebGLRenderer,
  textureSize: 256 | 512 | 1024,
  anisotropy: number,
  onProgress?: (pct: number, label: string) => void,
): Promise<ProceduralTextureSet> {
  const capAniso = Math.min(anisotropy, renderer.capabilities.getMaxAnisotropy() || 1);
  const loader = new THREE.TextureLoader();

  onProgress?.(20, 'Loading weathered masonry & carved timber PBR maps...');

  const [stoneSet, brickSet, woodSet] = await Promise.all([
    loadImageTextureWithMaps(
      loader,
      '/src/assets/images/tex_stone_courtyard_1796745303227.jpg',
      10,
      10,
      capAniso,
      textureSize,
      2.6,
      0.66,
      0.95,
      '#8d8374',
    ),
    loadImageTextureWithMaps(
      loader,
      '/src/assets/images/tex_terracotta_brick_1796745303219.jpg',
      3,
      2,
      capAniso,
      textureSize,
      2.8,
      0.74,
      0.96,
      '#9b4c39',
    ),
    loadImageTextureWithMaps(
      loader,
      '/src/assets/images/tex_carved_wood_1796745303509.jpg',
      2,
      2,
      capAniso,
      textureSize,
      2.4,
      0.54,
      0.86,
      '#4f3220',
    ),
  ]);

  onProgress?.(48, 'Baking gilded copper, ashlar granite & moss normal maps...');

  // 1. Aged dark structural timber (eaves, rafters, inner beams)
  const timberHeight = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#7c7c7c';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 2) {
      const wave = Math.sin(y * 0.25) * 28 + Math.cos(y * 0.08) * 18;
      const v = Math.max(20, Math.min(235, Math.round(128 + wave)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, s, 2);
    }
    for (let i = 0; i < 650; i++) {
      const rx = hash2d(i, 1, 9) * s;
      const ry = hash2d(i, 2, 9) * s;
      ctx.fillStyle = 'rgba(32,32,32,0.38)';
      ctx.fillRect(rx, ry, 26 + hash2d(i, 3) * 40, 2);
    }
  });
  const timberColorCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#3d271a';
    ctx.fillRect(0, 0, s, s);
    ctx.globalAlpha = 0.28;
    ctx.drawImage(timberHeight, 0, 0, s, s);
    ctx.globalAlpha = 1;
  });
  const agedTimberColor = makeCanvasTexture(timberColorCanvas, 3, 3, true, capAniso);
  const { normal: agedTimberNormal } = buildNormalAndAoFromHeight(timberHeight, 2.2, 3, 3, capAniso);

  // 2. Burnished gilded copper pagoda sheets (standing seams + horizontal lock seams + hammered micro-relief)
  const copperHeight = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#888888';
    ctx.fillRect(0, 0, s, s);
    const seamStep = Math.max(16, Math.round(s / 16));
    const lockStep = Math.max(32, Math.round(s / 8));
    // Subtle hammered sheet ripples
    for (let i = 0; i < 1800; i++) {
      const gx = hash2d(i, 11, 3) * s;
      const gy = hash2d(i, 22, 3) * s;
      const shade = 115 + Math.round(hash2d(i, 33, 3) * 35);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.4)`;
      ctx.beginPath();
      ctx.arc(gx, gy, s / 64, 0, Math.PI * 2);
      ctx.fill();
    }
    // Horizontal lock seams
    for (let y = 0; y < s; y += lockStep) {
      ctx.fillStyle = '#525252';
      ctx.fillRect(0, y, s, 2);
      ctx.fillStyle = '#b4b4b4';
      ctx.fillRect(0, y + 2, s, 2);
    }
    // Raised vertical standing ribs
    for (let x = 0; x < s; x += seamStep) {
      ctx.fillStyle = '#404040';
      ctx.fillRect(x, 0, 2, s);
      ctx.fillStyle = '#eeeeee';
      ctx.fillRect(x + 2, 0, Math.max(3, Math.round(seamStep * 0.22)), s);
      ctx.fillStyle = '#606060';
      ctx.fillRect(x + 2 + Math.max(3, Math.round(seamStep * 0.22)), 0, 2, s);
    }
  });
  const copperColorCanvas = createCanvas(textureSize, (ctx, s) => {
    const grad = ctx.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#c08b28');
    grad.addColorStop(0.5, '#d5a43f');
    grad.addColorStop(1, '#ae7720');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    const seamStep = Math.max(16, Math.round(s / 16));
    const lockStep = Math.max(32, Math.round(s / 8));
    // Patina shading along seams so sheets don't look plastic
    for (let x = 0; x < s; x += seamStep) {
      ctx.fillStyle = 'rgba(66, 40, 12, 0.48)';
      ctx.fillRect(x, 0, 2, s);
      ctx.fillStyle = 'rgba(255, 224, 146, 0.35)';
      ctx.fillRect(x + 2, 0, 3, s);
    }
    for (let y = 0; y < s; y += lockStep) {
      ctx.fillStyle = 'rgba(72, 46, 14, 0.28)';
      ctx.fillRect(0, y, s, 2);
    }
    // Subtle weathering mottling
    for (let i = 0; i < 900; i++) {
      const px = hash2d(i, 4, 7) * s;
      const py = hash2d(i, 8, 7) * s;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(92, 62, 18, 0.14)' : 'rgba(248, 212, 126, 0.11)';
      ctx.fillRect(px, py, 5, 5);
    }
  });
  const copperRoughCanvas = createCanvas(textureSize, (ctx, s) => {
    // Burnished weathered copper roughness ~0.35 (grey ~89), oxidized seams ~0.64 (grey ~163)
    ctx.fillStyle = '#5a5a5a';
    ctx.fillRect(0, 0, s, s);
    const seamStep = Math.max(16, Math.round(s / 16));
    for (let x = 0; x < s; x += seamStep) {
      ctx.fillStyle = '#a3a3a3';
      ctx.fillRect(x, 0, 3, s);
    }
    for (let i = 0; i < 1200; i++) {
      const px = hash2d(i, 9, 12) * s;
      const py = hash2d(i, 15, 12) * s;
      const v = 76 + Math.round(hash2d(i, 21, 12) * 56);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(px, py, 4, 8);
    }
  });
  const copperMetalCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#e4e4e0';
    ctx.fillRect(0, 0, s, s);
    const seamStep = Math.max(16, Math.round(s / 16));
    for (let x = 0; x < s; x += seamStep) {
      ctx.fillStyle = '#9c9c9c';
      ctx.fillRect(x, 0, 2, s);
    }
  });
  const copperRoofColor = makeCanvasTexture(copperColorCanvas, 4, 2, true, capAniso);
  const { normal: copperRoofNormal } = buildNormalAndAoFromHeight(copperHeight, 2.2, 4, 2, capAniso);
  const copperRoofRoughness = makeCanvasTexture(copperRoughCanvas, 4, 2, false, capAniso);
  const copperRoofMetalness = makeCanvasTexture(copperMetalCanvas, 4, 2, false, capAniso);

  // 3. Traditional Jhingati fluted terracotta clay roof tiles
  const tileHeight = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#909090';
    ctx.fillRect(0, 0, s, s);
    const ribW = Math.max(12, Math.round(s / 18));
    for (let x = 0; x < s; x += ribW) {
      const grad = ctx.createLinearGradient(x, 0, x + ribW, 0);
      grad.addColorStop(0, '#444');
      grad.addColorStop(0.5, '#dcdcdc');
      grad.addColorStop(1, '#444');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, ribW, s);
    }
    const rowH = Math.max(18, Math.round(s / 10));
    for (let y = 0; y < s; y += rowH) {
      ctx.fillStyle = 'rgba(30,30,30,0.55)';
      ctx.fillRect(0, y, s, 2);
    }
  });
  const tileColorCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#7e3727';
    ctx.fillRect(0, 0, s, s);
    const ribW = Math.max(12, Math.round(s / 18));
    for (let x = 0; x < s; x += ribW) {
      ctx.fillStyle = 'rgba(42, 16, 10, 0.25)';
      ctx.fillRect(x, 0, 2, s);
      ctx.fillStyle = 'rgba(196, 102, 74, 0.16)';
      ctx.fillRect(x + Math.floor(ribW / 2), 0, 2, s);
    }
    // Natural lichen/soot weathering patches
    for (let i = 0; i < 650; i++) {
      const px = hash2d(i, 1, 21) * s;
      const py = hash2d(i, 2, 21) * s;
      ctx.fillStyle = i % 4 === 0 ? 'rgba(66, 78, 44, 0.24)' : 'rgba(48, 22, 16, 0.22)';
      ctx.fillRect(px, py, 5, 4);
    }
  });
  const terracottaTileColor = makeCanvasTexture(tileColorCanvas, 5, 3, true, capAniso);
  const { normal: terracottaTileNormal } = buildNormalAndAoFromHeight(tileHeight, 2.5, 5, 3, capAniso);

  // 4. Chiseled grey granite ashlar blocks (plinths, ghats, bridges)
  const graniteHeight = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#a8a8a8';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 3600; i++) {
      const px = hash2d(i, 3, 5) * s;
      const py = hash2d(i, 7, 5) * s;
      const v = 138 + Math.round(hash2d(i, 11, 5) * 65);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(px, py, 3, 2);
    }
    const courseH = Math.max(32, Math.round(s / 4));
    for (let y = 0; y < s; y += courseH) {
      ctx.fillStyle = '#383838';
      ctx.fillRect(0, y, s, 2);
      const shift = (y / courseH) % 2 === 0 ? 0 : courseH;
      for (let x = shift; x < s; x += courseH * 2) {
        ctx.fillRect(x, y, 2, courseH);
      }
    }
  });
  const graniteColorCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#8b857a';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 4200; i++) {
      const px = hash2d(i, 1, 14) * s;
      const py = hash2d(i, 2, 14) * s;
      const v = 114 + Math.round(hash2d(i, 3, 14) * 58);
      ctx.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
      ctx.fillRect(px, py, 3, 2);
    }
    const courseH = Math.max(32, Math.round(s / 4));
    ctx.fillStyle = 'rgba(38, 34, 29, 0.5)';
    for (let y = 0; y < s; y += courseH) {
      ctx.fillRect(0, y, s, 2);
      const shift = (y / courseH) % 2 === 0 ? 0 : courseH;
      for (let x = shift; x < s; x += courseH * 2) {
        ctx.fillRect(x, y, 2, courseH);
      }
    }
    // Subtle moss & mineral stain flecks
    for (let i = 0; i < 240; i++) {
      const px = hash2d(i, 5, 19) * s;
      const py = hash2d(i, 9, 19) * s;
      ctx.fillStyle = 'rgba(72, 86, 52, 0.18)';
      ctx.fillRect(px, py, 6, 4);
    }
  });
  const graniteRoughCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#d4d4d4';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1800; i++) {
      const v = 175 + Math.round(hash2d(i, 6, 22) * 65);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(hash2d(i, 1, 22) * s, hash2d(i, 2, 22) * s, 4, 4);
    }
  });
  const graniteColor = makeCanvasTexture(graniteColorCanvas, 8, 8, true, capAniso);
  const { normal: graniteNormal } = buildNormalAndAoFromHeight(graniteHeight, 2.3, 8, 8, capAniso);
  const graniteRoughness = makeCanvasTexture(graniteRoughCanvas, 8, 8, false, capAniso);

  // 5. Damp mossy stone (waterline embankments, retaining walls, boulders)
  const mossColorCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.drawImage(graniteColorCanvas, 0, 0, s, s);
    for (let i = 0; i < 1400; i++) {
      const px = hash2d(i, 1, 31) * s;
      const py = hash2d(i, 2, 31) * s;
      const g = 74 + Math.round(hash2d(i, 3, 31) * 48);
      ctx.fillStyle = `rgba(${Math.round(g * 0.65)},${g},${Math.round(g * 0.42)},0.48)`;
      ctx.fillRect(px, py, 6, 5);
    }
  });
  const mossStoneColor = makeCanvasTexture(mossColorCanvas, 6, 6, true, capAniso);
  const { normal: mossStoneNormal } = buildNormalAndAoFromHeight(graniteHeight, 2.6, 6, 6, capAniso);

  // 6. Weathered lime-whitewashed Nepalese plaster (Pandra Shivalaya, Sattals)
  const plasterHeight = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#929292';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 2400; i++) {
      const v = 122 + Math.round(hash2d(i, 2, 41) * 52);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(hash2d(i, 3, 41) * s, hash2d(i, 4, 41) * s, 5, 4);
    }
  });
  const plasterColorCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#d8d0c1';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1600; i++) {
      const px = hash2d(i, 1, 44) * s;
      const py = hash2d(i, 2, 44) * s;
      const shade = 198 + Math.round(hash2d(i, 3, 44) * 32);
      ctx.fillStyle = `rgba(${shade},${shade - 6},${shade - 18},0.45)`;
      ctx.fillRect(px, py, 6, 6);
    }
  });
  const plasterColor = makeCanvasTexture(plasterColorCanvas, 3, 2, true, capAniso);
  const { normal: plasterNormal } = buildNormalAndAoFromHeight(plasterHeight, 1.4, 3, 2, capAniso);

  // 7. Layered Himalayan terrain soil & moss texture (high-repeat fine grain for crisp hillside closeups)
  const grassHeight = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 6500; i++) {
      const v = 96 + Math.round(hash2d(i, 7, 51) * 72);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(hash2d(i, 1, 51) * s, hash2d(i, 2, 51) * s, 2, 2);
    }
  });
  const grassColorCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#5a6e42';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 9500; i++) {
      const px = hash2d(i, 1, 53) * s;
      const py = hash2d(i, 2, 53) * s;
      const g = 88 + Math.round(hash2d(i, 3, 53) * 34);
      const r = Math.round(g * 0.82);
      const b = Math.round(g * 0.56);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(px, py, 2, 2);
    }
  });
  const grassGroundColor = makeCanvasTexture(grassColorCanvas, 110, 90, true, capAniso);
  const { normal: grassGroundNormal } = buildNormalAndAoFromHeight(grassHeight, 1.35, 110, 90, capAniso);

  onProgress?.(68, 'Generating botanical foliage clusters & grass textures...');

  // 8. Botanical Alpha-Tested Foliage Cluster Texture (natural leaf spray, NOT geometric polygons)
  const leafCanvas = createCanvas(256, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    // Woody central twig branching outward
    ctx.strokeStyle = '#473624';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s * 0.5, s * 0.96);
    ctx.quadraticCurveTo(s * 0.48, s * 0.55, s * 0.52, s * 0.18);
    ctx.stroke();

    for (let i = 0; i < 68; i++) {
      const t = i / 68;
      const angle = hash2d(i, 1, 77) * Math.PI * 2;
      const rad = (1 - t * 0.28) * (s * 0.38) * Math.sqrt(hash2d(i, 2, 77));
      const lx = s * 0.5 + Math.cos(angle) * rad * 1.08;
      const ly = s * 0.48 + Math.sin(angle) * rad * 0.96;
      const lw = 14 + hash2d(i, 3, 77) * 14;
      const lh = 9 + hash2d(i, 4, 77) * 8;
      const green = 86 + Math.round(hash2d(i, 5, 77) * 58);
      const red = Math.round(green * 0.66);
      const blue = Math.round(green * 0.4);

      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(angle + 0.6);
      ctx.fillStyle = `rgb(${red},${green},${blue})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(${red + 24},${green + 28},${blue + 12},0.55)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-lw * 0.7, 0);
      ctx.lineTo(lw * 0.7, 0);
      ctx.stroke();
      ctx.restore();
    }
  });
  const foliageLeafAtlas = makeCanvasTexture(leafCanvas, 1, 1, true, capAniso, true);

  // 9. Alpha-tested wild grass & riverbank reed blade tuft texture
  const grassBladeCanvas = createCanvas(128, (ctx, s) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 18; i++) {
      const bx = s * (0.14 + (i / 17) * 0.72);
      const tipX = bx + (hash2d(i, 1, 88) - 0.5) * 28;
      const tipY = s * (0.08 + hash2d(i, 2, 88) * 0.36);
      const g = 92 + Math.round(hash2d(i, 3, 88) * 54);
      const r = Math.round(g * 0.72);
      const b = Math.round(g * 0.42);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.beginPath();
      ctx.moveTo(bx - 3.5, s);
      ctx.lineTo(bx + 3.5, s);
      ctx.quadraticCurveTo((bx + tipX) * 0.5, (s + tipY) * 0.5, tipX, tipY);
      ctx.closePath();
      ctx.fill();
    }
  });
  const grassTuftTex = makeCanvasTexture(grassBladeCanvas, 1, 1, true, capAniso, true);

  // 10b. Embossed silver-plated Newari repoussé door cladding (tarnished recesses, burnished rosettes & panels)
  const silverHeight = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#7e7e7e';
    ctx.fillRect(0, 0, s, s);
    const cols = 2;
    const rows = 4;
    const cw = s / cols;
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = c * cw + cw * 0.12;
        const py = r * rh + rh * 0.1;
        const pw = cw * 0.76;
        const ph = rh * 0.8;
        ctx.strokeStyle = '#363636';
        ctx.lineWidth = Math.max(2, s / 64);
        ctx.strokeRect(px, py, pw, ph);
        ctx.fillStyle = '#b6b6b6';
        ctx.fillRect(px + pw * 0.12, py + ph * 0.12, pw * 0.76, ph * 0.76);
        // Central lotus boss relief
        const cx = px + pw * 0.5;
        const cy = py + ph * 0.5;
        const rad = Math.min(pw, ph) * 0.24;
        ctx.fillStyle = '#ebebeb';
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#505050';
        ctx.lineWidth = Math.max(1.5, s / 128);
        ctx.beginPath();
        ctx.arc(cx, cy, rad * 0.58, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Fine hammered stippling
    for (let i = 0; i < 1400; i++) {
      const gx = hash2d(i, 5, 91) * s;
      const gy = hash2d(i, 9, 91) * s;
      const shade = 110 + Math.round(hash2d(i, 12, 91) * 44);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.28)`;
      ctx.fillRect(gx, gy, 2, 2);
    }
  });
  const silverColorCanvas = createCanvas(textureSize, (ctx, s) => {
    const grad = ctx.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#c8ccd2');
    grad.addColorStop(0.5, '#dde1e6');
    grad.addColorStop(1, '#b6bbc2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    const cols = 2;
    const rows = 4;
    const cw = s / cols;
    const rh = s / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = c * cw + cw * 0.12;
        const py = r * rh + rh * 0.1;
        const pw = cw * 0.76;
        const ph = rh * 0.8;
        ctx.strokeStyle = 'rgba(54, 52, 58, 0.72)';
        ctx.lineWidth = Math.max(2, s / 64);
        ctx.strokeRect(px, py, pw, ph);
        const cx = px + pw * 0.5;
        const cy = py + ph * 0.5;
        const rad = Math.min(pw, ph) * 0.24;
        ctx.fillStyle = 'rgba(244, 246, 250, 0.55)';
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(65, 62, 68, 0.65)';
        ctx.lineWidth = Math.max(1.5, s / 128);
        ctx.beginPath();
        ctx.arc(cx, cy, rad * 0.62, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    // Tarnish mottling
    for (let i = 0; i < 650; i++) {
      const px = hash2d(i, 3, 93) * s;
      const py = hash2d(i, 7, 93) * s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 70, 76, 0.15)' : 'rgba(255, 255, 255, 0.12)';
      ctx.fillRect(px, py, 3, 3);
    }
  });
  const silverRoughCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#4c4c4c';
    ctx.fillRect(0, 0, s, s);
    const cols = 2;
    const rows = 4;
    const cw = s / cols;
    const rh = s / rows;
    ctx.strokeStyle = '#9a9a9a';
    ctx.lineWidth = Math.max(2, s / 64);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.strokeRect(c * cw + cw * 0.12, r * rh + rh * 0.1, cw * 0.76, rh * 0.8);
      }
    }
  });
  const silverMetalCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#ebebef';
    ctx.fillRect(0, 0, s, s);
  });
  const silverDoorColor = makeCanvasTexture(silverColorCanvas, 1, 1, true, capAniso, true);
  const { normal: silverDoorNormal } = buildNormalAndAoFromHeight(silverHeight, 2.4, 1, 1, capAniso);
  silverDoorNormal.wrapS = THREE.ClampToEdgeWrapping;
  silverDoorNormal.wrapT = THREE.ClampToEdgeWrapping;
  const silverDoorRoughness = makeCanvasTexture(silverRoughCanvas, 1, 1, false, capAniso, true);
  const silverDoorMetalness = makeCanvasTexture(silverMetalCanvas, 1, 1, false, capAniso, true);

  // 10c. Newari herringbone telia brick veranda paving
  const hbHeight = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#4c4c4c';
    ctx.fillRect(0, 0, s, s);
    const step = Math.max(16, Math.round(s / 12));
    for (let y = -s; y < s * 2; y += step) {
      for (let x = -s; x < s * 2; x += step) {
        const idx = Math.round((x + y) / step);
        const shade = 148 + Math.round(hash2d(x, y, 97) * 52);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        if (idx % 2 === 0) {
          ctx.fillRect(x + 1, y + 1, step * 1.9 - 2, step - 2);
        } else {
          ctx.fillRect(x + 1, y + 1, step - 2, step * 1.9 - 2);
        }
      }
    }
  });
  const hbColorCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#5c3c2f';
    ctx.fillRect(0, 0, s, s);
    const step = Math.max(16, Math.round(s / 12));
    for (let y = -s; y < s * 2; y += step) {
      for (let x = -s; x < s * 2; x += step) {
        const idx = Math.round((x + y) / step);
        const r = 132 + Math.round(hash2d(x, y, 99) * 34);
        const g = 66 + Math.round(hash2d(x + 2, y, 99) * 20);
        const b = 48 + Math.round(hash2d(x, y + 3, 99) * 16);
        ctx.fillStyle = `rgb(${r},${g},${b})`;
        if (idx % 2 === 0) {
          ctx.fillRect(x + 1, y + 1, step * 1.9 - 2, step - 2);
        } else {
          ctx.fillRect(x + 1, y + 1, step - 2, step * 1.9 - 2);
        }
      }
    }
  });
  const hbRoughCanvas = createCanvas(textureSize, (ctx, s) => {
    ctx.fillStyle = '#c8c8c8';
    ctx.fillRect(0, 0, s, s);
  });
  const herringboneColor = makeCanvasTexture(hbColorCanvas, 4, 4, true, capAniso);
  const { normal: herringboneNormal } = buildNormalAndAoFromHeight(hbHeight, 2.0, 4, 4, capAniso);
  const herringboneRoughness = makeCanvasTexture(hbRoughCanvas, 4, 4, false, capAniso);

  // 10. Soft radial contact shadow disc
  const shadowCanvas = createCanvas(128, (ctx, s) => {
    const half = s / 2;
    const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
    grad.addColorStop(0, 'rgba(18, 15, 12, 0.54)');
    grad.addColorStop(0.55, 'rgba(18, 15, 12, 0.22)');
    grad.addColorStop(1, 'rgba(18, 15, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
  });
  const contactShadow = makeCanvasTexture(shadowCanvas, 1, 1, true, 1, true);

  onProgress?.(78, 'Compiling physical surface shaders...');

  const allTextures: THREE.Texture[] = [
    stoneSet.color,
    stoneSet.normal,
    stoneSet.roughness,
    stoneSet.ao,
    brickSet.color,
    brickSet.normal,
    brickSet.roughness,
    brickSet.ao,
    woodSet.color,
    woodSet.normal,
    woodSet.roughness,
    agedTimberColor,
    agedTimberNormal,
    copperRoofColor,
    copperRoofNormal,
    copperRoofRoughness,
    copperRoofMetalness,
    terracottaTileColor,
    terracottaTileNormal,
    graniteColor,
    graniteNormal,
    graniteRoughness,
    mossStoneColor,
    mossStoneNormal,
    grassGroundColor,
    grassGroundNormal,
    plasterColor,
    plasterNormal,
    silverDoorColor,
    silverDoorNormal,
    silverDoorRoughness,
    silverDoorMetalness,
    herringboneColor,
    herringboneNormal,
    herringboneRoughness,
    foliageLeafAtlas,
    grassTuftTex,
    contactShadow,
  ];

  return {
    stoneColor: stoneSet.color,
    stoneNormal: stoneSet.normal,
    stoneRoughness: stoneSet.roughness,
    stoneAo: stoneSet.ao,

    brickColor: brickSet.color,
    brickNormal: brickSet.normal,
    brickRoughness: brickSet.roughness,
    brickAo: brickSet.ao,

    woodColor: woodSet.color,
    woodNormal: woodSet.normal,
    woodRoughness: woodSet.roughness,

    agedTimberColor,
    agedTimberNormal,

    copperRoofColor,
    copperRoofNormal,
    copperRoofRoughness,
    copperRoofMetalness,

    terracottaTileColor,
    terracottaTileNormal,

    graniteColor,
    graniteNormal,
    graniteRoughness,

    mossStoneColor,
    mossStoneNormal,

    grassGroundColor,
    grassGroundNormal,

    plasterColor,
    plasterNormal,

    silverDoorColor,
    silverDoorNormal,
    silverDoorRoughness,
    silverDoorMetalness,

    herringboneColor,
    herringboneNormal,
    herringboneRoughness,

    foliageLeafAtlas,
    grassTuftTex,
    contactShadow,

    setAnisotropy(nextAniso: number) {
      const clamped = Math.min(nextAniso, renderer.capabilities.getMaxAnisotropy() || 1);
      for (const tex of allTextures) {
        if (tex !== contactShadow) {
          tex.anisotropy = clamped;
          tex.needsUpdate = true;
        }
      }
    },

    dispose() {
      allTextures.forEach((t) => t.dispose());
    },
  };
}
