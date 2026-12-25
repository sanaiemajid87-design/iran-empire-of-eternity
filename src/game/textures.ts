import * as THREE from 'three';

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
  clamp = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy || 1);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts a grayscale height canvas into a true tangent-space Normal Map
 * using a 3x3 Sobel filter for crisp console-grade PBR relief shading.
 */
function heightToNormalCanvas(heightCanvas: HTMLCanvasElement, strength = 2.6): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d')!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const out = outCtx.createImageData(w, h);
  const dst = out.data;

  const sample = (x: number, y: number): number => {
    const sx = (x + w) % w;
    const sy = (y + h) % h;
    return src[(sy * w + sx) * 4] / 255;
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }
  outCtx.putImageData(out, 0, 0);
  return outCanvas;
}

/**
 * Tileable multi-octave value noise for organic stone weathering, pores, and fabric weave.
 */
function paintValueNoise(
  ctx: CanvasRenderingContext2D,
  size: number,
  seed: number,
  alphaLight: number,
  alphaDark: number,
  passes = 4,
): void {
  const rand = mulberry32(seed);
  for (let p = 0; p < passes; p++) {
    const count = Math.floor((size * size) / (45 + p * 60));
    const maxR = 2 + p * 4.5;
    for (let i = 0; i < count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1 + rand() * maxR;
      const bright = rand() > 0.48;
      ctx.fillStyle = bright
        ? `rgba(255,244,220,${alphaLight * (0.5 + rand() * 0.5)})`
        : `rgba(28,18,10,${alphaDark * (0.5 + rand() * 0.5)})`;
      ctx.fillRect(x, y, r, r * (0.7 + rand() * 0.6));
    }
  }
}

export interface TextureBundle {
  sandstoneMap: THREE.CanvasTexture;
  sandstoneNormal: THREE.CanvasTexture;
  sandstoneRough: THREE.CanvasTexture;
  persianTileMap: THREE.CanvasTexture;
  persianTileNormal: THREE.CanvasTexture;
  persianTileRough: THREE.CanvasTexture;
  darkBasaltMap: THREE.CanvasTexture;
  darkBasaltNormal: THREE.CanvasTexture;
  darkBasaltRough: THREE.CanvasTexture;
  gardenPaverMap: THREE.CanvasTexture;
  gardenPaverNormal: THREE.CanvasTexture;
  gardenPaverRough: THREE.CanvasTexture;
  grassMap: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  foliageMap: THREE.CanvasTexture;
  foliageNormal: THREE.CanvasTexture;
  inscriptionMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  particleMap: THREE.CanvasTexture;
  // Realistic character PBR textures
  heroSkinMap: THREE.CanvasTexture;
  heroSkinNormal: THREE.CanvasTexture;
  heroFaceMap: THREE.CanvasTexture;
  heroEyeMap: THREE.CanvasTexture;
  heroHairMap: THREE.CanvasTexture;
  heroHairNormal: THREE.CanvasTexture;
  heroClothMap: THREE.CanvasTexture;
  heroClothNormal: THREE.CanvasTexture;
  heroLeatherMap: THREE.CanvasTexture;
  heroLeatherNormal: THREE.CanvasTexture;
  heroCloakMap: THREE.CanvasTexture;
  heroDamascusMap: THREE.CanvasTexture;
  dispose: () => void;
}

function drawSandstonePBR(size: number, maxAniso: number) {
  const [cCol, col] = makeCanvas(size);
  const [cHgt, hgt] = makeCanvas(size);
  const [cRgh, rgh] = makeCanvas(size);
  const rand = mulberry32(101);

  col.fillStyle = '#5e462d';
  col.fillRect(0, 0, size, size);
  hgt.fillStyle = '#181818';
  hgt.fillRect(0, 0, size, size);
  rgh.fillStyle = '#ececec'; // deep dusty mortar = very rough
  rgh.fillRect(0, 0, size, size);

  const rows = 4;
  const rowH = size / rows;
  const cols = 2;
  const colW = size / cols;
  const gap = Math.max(4, Math.floor(size * 0.01));

  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = r % 2 === 0 ? 0 : colW * 0.5;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      // Richer, deeper golden-amber ancient Persian sandstone (not flat beige)
      const base = 136 + rand() * 34;
      const g = base * (0.78 + rand() * 0.04);
      const b = base * (0.55 + rand() * 0.04);

      const grad = col.createLinearGradient(x, y, x, y + rowH);
      grad.addColorStop(0, `rgb(${Math.min(255, base + 12)},${Math.min(255, g + 10)},${Math.min(255, b + 8)})`);
      grad.addColorStop(0.5, `rgb(${base},${g},${b})`);
      grad.addColorStop(1, `rgb(${base * 0.84},${g * 0.82},${b * 0.78})`);
      col.fillStyle = grad;
      col.fillRect(x + gap, y + gap, colW - gap * 2, rowH - gap * 2);

      // Chiseled edge AO & warm highlight
      col.strokeStyle = 'rgba(255,222,175,0.20)';
      col.lineWidth = Math.max(2, size * 0.004);
      col.strokeRect(x + gap + 2, y + gap + 2, colW - gap * 2 - 4, rowH - gap * 2 - 4);
      col.strokeStyle = 'rgba(28,18,10,0.55)';
      col.lineWidth = Math.max(2, size * 0.006);
      col.strokeRect(x + gap, y + gap, colW - gap * 2, rowH - gap * 2);

      const hv = Math.floor(148 + rand() * 52);
      hgt.fillStyle = `rgb(${hv},${hv},${hv})`;
      hgt.fillRect(x + gap, y + gap, colW - gap * 2, rowH - gap * 2);

      // Slight roughness variation across stone faces (smoother worn centers)
      const rv = Math.floor(178 + rand() * 44);
      rgh.fillStyle = `rgb(${rv},${rv},${rv})`;
      rgh.fillRect(x + gap, y + gap, colW - gap * 2, rowH - gap * 2);
      const centerGrad = rgh.createRadialGradient(
        x + colW * 0.5,
        y + rowH * 0.5,
        colW * 0.08,
        x + colW * 0.5,
        y + rowH * 0.5,
        colW * 0.45,
      );
      centerGrad.addColorStop(0, 'rgba(130,130,130,0.35)');
      centerGrad.addColorStop(1, 'rgba(220,220,220,0.0)');
      rgh.fillStyle = centerGrad;
      rgh.fillRect(x + gap, y + gap, colW - gap * 2, rowH - gap * 2);

      // Subtle hairline cracks
      if (rand() > 0.45) {
        col.strokeStyle = 'rgba(38,24,14,0.42)';
        col.lineWidth = 1.5;
        hgt.strokeStyle = '#303030';
        hgt.lineWidth = 2;
        let cx = x + gap + rand() * (colW - gap * 2);
        let cy = y + gap + rand() * (rowH * 0.4);
        col.beginPath();
        hgt.beginPath();
        col.moveTo(cx, cy);
        hgt.moveTo(cx, cy);
        for (let k = 0; k < 4; k++) {
          cx += (rand() - 0.5) * size * 0.06;
          cy += rand() * size * 0.05;
          col.lineTo(cx, cy);
          hgt.lineTo(cx, cy);
        }
        col.stroke();
        hgt.stroke();
      }
    }
  }

  // Carved Achaemenid rosette band
  const bandY = rowH * 0.5;
  for (let i = 0; i < 16; i++) {
    const cx = (i + 0.5) * (size / 16);
    const rr = size * 0.017;
    col.strokeStyle = 'rgba(54,36,20,0.52)';
    col.lineWidth = Math.max(1.5, size * 0.003);
    col.beginPath();
    col.arc(cx, bandY, rr, 0, Math.PI * 2);
    col.stroke();
    hgt.strokeStyle = '#404040';
    hgt.lineWidth = Math.max(2, size * 0.004);
    hgt.beginPath();
    hgt.arc(cx, bandY, rr, 0, Math.PI * 2);
    hgt.stroke();
  }

  paintValueNoise(col, size, 102, 0.14, 0.16, 4);
  paintValueNoise(hgt, size, 103, 0.22, 0.22, 3);
  paintValueNoise(rgh, size, 104, 0.15, 0.12, 2);

  // Grime darkening near lower seam
  const grime = col.createLinearGradient(0, size * 0.8, 0, size);
  grime.addColorStop(0, 'rgba(20,14,9,0)');
  grime.addColorStop(1, 'rgba(20,14,9,0.22)');
  col.fillStyle = grime;
  col.fillRect(0, 0, size, size);

  const normCanvas = heightToNormalCanvas(cHgt, 3.0);
  return {
    map: finalizeTexture(cCol, true, maxAniso, 2, 2),
    normal: finalizeTexture(normCanvas, false, maxAniso, 2, 2),
    rough: finalizeTexture(cRgh, false, maxAniso, 2, 2),
  };
}

function drawPersianGirihTilePBR(size: number, maxAniso: number) {
  const [cCol, col] = makeCanvas(size);
  const [cHgt, hgt] = makeCanvas(size);
  const [cRgh, rgh] = makeCanvas(size);

  // Rich glazed lapis blue base with rough dark grout
  col.fillStyle = '#0d2236';
  col.fillRect(0, 0, size, size);
  hgt.fillStyle = '#454545';
  hgt.fillRect(0, 0, size, size);
  rgh.fillStyle = '#d0d0d0'; // matte mortar seams
  rgh.fillRect(0, 0, size, size);

  const cells = 2;
  const step = size / cells;
  for (let ry = 0; ry < cells; ry++) {
    for (let rx = 0; rx < cells; rx++) {
      const cx = rx * step + step * 0.5;
      const cy = ry * step + step * 0.5;
      const rOuter = step * 0.44;
      const rInner = step * 0.24;

      // Turquoise 8-point Shamseh star (glossy ceramic glaze vs gold relief)
      for (let s = 0; s < 2; s++) {
        col.save();
        col.translate(cx, cy);
        col.rotate((s * Math.PI) / 4);
        const sqGrad = col.createLinearGradient(-rOuter * 0.7, -rOuter * 0.7, rOuter * 0.7, rOuter * 0.7);
        sqGrad.addColorStop(0, s === 0 ? '#116d78' : '#18888d');
        sqGrad.addColorStop(1, s === 0 ? '#1e9a9e' : '#0f5c68');
        col.fillStyle = sqGrad;
        col.fillRect(-rOuter * 0.68, -rOuter * 0.68, rOuter * 1.36, rOuter * 1.36);
        col.strokeStyle = '#d9ab49';
        col.lineWidth = size * 0.008;
        col.strokeRect(-rOuter * 0.68, -rOuter * 0.68, rOuter * 1.36, rOuter * 1.36);
        col.restore();

        hgt.save();
        hgt.translate(cx, cy);
        hgt.rotate((s * Math.PI) / 4);
        hgt.fillStyle = '#c8c8c8';
        hgt.fillRect(-rOuter * 0.68, -rOuter * 0.68, rOuter * 1.36, rOuter * 1.36);
        hgt.strokeStyle = '#202020';
        hgt.lineWidth = size * 0.011;
        hgt.strokeRect(-rOuter * 0.68, -rOuter * 0.68, rOuter * 1.36, rOuter * 1.36);
        hgt.restore();

        rgh.save();
        rgh.translate(cx, cy);
        rgh.rotate((s * Math.PI) / 4);
        rgh.fillStyle = '#525252'; // glossy glazed ceramic tile
        rgh.fillRect(-rOuter * 0.66, -rOuter * 0.66, rOuter * 1.32, rOuter * 1.32);
        rgh.strokeStyle = '#363636'; // gilded inlay sheen
        rgh.lineWidth = size * 0.008;
        rgh.strokeRect(-rOuter * 0.68, -rOuter * 0.68, rOuter * 1.36, rOuter * 1.36);
        rgh.restore();
      }

      // Inner lapis medallion
      col.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const px = cx + Math.cos(a) * rInner;
        const py = cy + Math.sin(a) * rInner;
        if (i === 0) col.moveTo(px, py);
        else col.lineTo(px, py);
      }
      col.closePath();
      col.fillStyle = '#091a2a';
      col.fill();
      col.strokeStyle = '#f0c966';
      col.lineWidth = size * 0.008;
      col.stroke();

      // Golden rosette core
      col.beginPath();
      col.arc(cx, cy, rInner * 0.44, 0, Math.PI * 2);
      col.fillStyle = '#cc9635';
      col.fill();
      hgt.beginPath();
      hgt.arc(cx, cy, rInner * 0.46, 0, Math.PI * 2);
      hgt.fillStyle = '#f2f2f2';
      hgt.fill();
      rgh.beginPath();
      rgh.arc(cx, cy, rInner * 0.46, 0, Math.PI * 2);
      rgh.fillStyle = '#3b3b3b';
      rgh.fill();

      // Corner weathered ivory medallions
      const corners = [
        [rx * step, ry * step],
        [(rx + 1) * step, ry * step],
        [rx * step, (ry + 1) * step],
        [(rx + 1) * step, (ry + 1) * step],
      ];
      for (const [kx, ky] of corners) {
        col.beginPath();
        col.arc(kx, ky, step * 0.14, 0, Math.PI * 2);
        col.fillStyle = '#cbb792';
        col.fill();
        col.strokeStyle = '#145a63';
        col.lineWidth = size * 0.007;
        col.stroke();
        rgh.beginPath();
        rgh.arc(kx, ky, step * 0.14, 0, Math.PI * 2);
        rgh.fillStyle = '#888888';
        rgh.fill();
      }
    }
  }

  // Fine glaze wear & dust in seams
  paintValueNoise(col, size, 205, 0.07, 0.12, 3);
  paintValueNoise(rgh, size, 206, 0.24, 0.12, 2);

  col.strokeStyle = '#07111a';
  col.lineWidth = size * 0.012;
  col.strokeRect(0, 0, size, size);
  hgt.strokeStyle = '#0d0d0d';
  hgt.lineWidth = size * 0.014;
  hgt.strokeRect(0, 0, size, size);

  const normCanvas = heightToNormalCanvas(cHgt, 3.2);
  return {
    map: finalizeTexture(cCol, true, maxAniso, 3, 3),
    normal: finalizeTexture(normCanvas, false, maxAniso, 3, 3),
    rough: finalizeTexture(cRgh, false, maxAniso, 3, 3),
  };
}

function drawDarkBasaltPBR(size: number, maxAniso: number) {
  const [cCol, col] = makeCanvas(size);
  const [cHgt, hgt] = makeCanvas(size);
  const [cRgh, rgh] = makeCanvas(size);
  const rand = mulberry32(303);

  col.fillStyle = '#151922';
  col.fillRect(0, 0, size, size);
  hgt.fillStyle = '#181818';
  hgt.fillRect(0, 0, size, size);
  rgh.fillStyle = '#d8d8d8';
  rgh.fillRect(0, 0, size, size);

  const step = size / 4;
  const gap = Math.max(3, Math.floor(size * 0.008));
  for (let y = 0; y < size; y += step) {
    for (let x = 0; x < size; x += step) {
      const shift = Math.floor(y / step) % 2 === 0 ? 0 : step * 0.5;
      const sx = (x + shift) % size;
      const v = Math.floor(24 + rand() * 20);
      col.fillStyle = `rgb(${v},${v + 5},${v + 15})`;
      col.fillRect(sx + gap, y + gap, step - gap * 2, step - gap * 2);

      // Faint inlaid turquoise obsidian vein
      if (rand() > 0.35) {
        col.strokeStyle = 'rgba(54, 198, 200, 0.20)';
        col.lineWidth = 2;
        col.strokeRect(sx + gap + 4, y + gap + 4, step - gap * 2 - 8, step - gap * 2 - 8);
      }

      const hv = Math.floor(132 + rand() * 68);
      hgt.fillStyle = `rgb(${hv},${hv},${hv})`;
      hgt.fillRect(sx + gap, y + gap, step - gap * 2, step - gap * 2);

      // Wet obsidian reflections contrast between tiles
      const rv = Math.floor(92 + rand() * 98);
      rgh.fillStyle = `rgb(${rv},${rv},${rv})`;
      rgh.fillRect(sx + gap, y + gap, step - gap * 2, step - gap * 2);
    }
  }

  paintValueNoise(col, size, 304, 0.1, 0.14, 4);
  paintValueNoise(hgt, size, 305, 0.22, 0.2, 3);
  paintValueNoise(rgh, size, 306, 0.25, 0.25, 3);

  const normCanvas = heightToNormalCanvas(cHgt, 3.4);
  return {
    map: finalizeTexture(cCol, true, maxAniso, 3, 3),
    normal: finalizeTexture(normCanvas, false, maxAniso, 3, 3),
    rough: finalizeTexture(cRgh, false, maxAniso, 3, 3),
  };
}

function drawGardenPaverPBR(size: number, maxAniso: number) {
  const [cCol, col] = makeCanvas(size);
  const [cHgt, hgt] = makeCanvas(size);
  const [cRgh, rgh] = makeCanvas(size);
  const rand = mulberry32(202);

  col.fillStyle = '#314732';
  col.fillRect(0, 0, size, size);
  hgt.fillStyle = '#202020';
  hgt.fillRect(0, 0, size, size);
  rgh.fillStyle = '#f0f0f0'; // mossy grout = rough
  rgh.fillRect(0, 0, size, size);

  const cells = 4;
  const step = size / cells;
  const gap = Math.max(4, Math.floor(size * 0.011));
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const x = c * step;
      const y = r * step;
      const warm = Math.floor(138 + rand() * 34);
      col.fillStyle = `rgb(${warm},${Math.floor(warm * 0.9)},${Math.floor(warm * 0.74)})`;
      col.fillRect(x + gap, y + gap, step - gap * 2, step - gap * 2);

      if ((r + c) % 2 === 0) {
        col.save();
        col.translate(x + step / 2, y + step / 2);
        col.rotate(Math.PI / 4);
        col.fillStyle = 'rgba(22, 126, 132, 0.56)';
        const d = step * 0.14;
        col.fillRect(-d, -d, d * 2, d * 2);
        col.restore();

        rgh.save();
        rgh.translate(x + step / 2, y + step / 2);
        rgh.rotate(Math.PI / 4);
        rgh.fillStyle = '#4e4e4e'; // glossy turquoise inlay
        rgh.fillRect(-d, -d, d * 2, d * 2);
        rgh.restore();
      }

      const hv = Math.floor(155 + rand() * 45);
      hgt.fillStyle = `rgb(${hv},${hv},${hv})`;
      hgt.fillRect(x + gap, y + gap, step - gap * 2, step - gap * 2);

      const rv = Math.floor(148 + rand() * 52);
      rgh.fillStyle = `rgb(${rv},${rv},${rv})`;
      rgh.fillRect(x + gap, y + gap, step - gap * 2, step - gap * 2);
    }
  }

  paintValueNoise(col, size, 207, 0.1, 0.14, 3);
  paintValueNoise(hgt, size, 208, 0.2, 0.18, 3);

  const normCanvas = heightToNormalCanvas(cHgt, 2.8);
  return {
    map: finalizeTexture(cCol, true, maxAniso, 5, 5),
    normal: finalizeTexture(normCanvas, false, maxAniso, 5, 5),
    rough: finalizeTexture(cRgh, false, maxAniso, 5, 5),
  };
}

/** Realistic human skin micro-pore texture + subtle subsurface warmth. */
function drawHeroSkinPBR(maxAniso: number) {
  const size = 256;
  const [cCol, col] = makeCanvas(size);
  const [cHgt, hgt] = makeCanvas(size);
  const rand = mulberry32(411);

  col.fillStyle = '#be8661'; // warm olive-bronze Iranian complexion
  col.fillRect(0, 0, size, size);
  hgt.fillStyle = '#808080';
  hgt.fillRect(0, 0, size, size);

  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 0.8 + rand() * 1.4;
    col.fillStyle = rand() > 0.5 ? 'rgba(225,168,132,0.12)' : 'rgba(130,72,48,0.12)';
    col.fillRect(x, y, r, r);
    hgt.fillStyle = rand() > 0.5 ? 'rgba(175,175,175,0.22)' : 'rgba(85,85,85,0.22)';
    hgt.fillRect(x, y, r, r);
  }
  // Faint rosy subsurface patches
  for (let i = 0; i < 24; i++) {
    const g = col.createRadialGradient(
      rand() * size,
      rand() * size,
      4,
      rand() * size,
      rand() * size,
      36,
    );
    g.addColorStop(0, 'rgba(182, 86, 68, 0.08)');
    g.addColorStop(1, 'rgba(182, 86, 68, 0)');
    col.fillStyle = g;
    col.fillRect(0, 0, size, size);
  }

  return {
    map: finalizeTexture(cCol, true, maxAniso, 1, 1),
    normal: finalizeTexture(heightToNormalCanvas(cHgt, 1.3), false, maxAniso, 1, 1),
  };
}

/**
 * High-detail UV-mapped stylized-realistic face texture for Arman's sculpted head.
 * Maps cleanly onto the front (+Z) of a SphereGeometry/LatheGeometry head (centered at u=0.25 or u=0.5).
 */
function drawHeroFaceTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const [canvas, ctx] = makeCanvas(w);
  const rand = mulberry32(512);

  // Base warm Persian olive skin
  ctx.fillStyle = '#ba835f';
  ctx.fillRect(0, 0, w, h);

  // Subtle contour shading: warmer forehead/cheeks, cooler jawline
  const faceGrad = ctx.createRadialGradient(256, 232, 30, 256, 256, 220);
  faceGrad.addColorStop(0, '#d29c76');
  faceGrad.addColorStop(0.55, '#be8662');
  faceGrad.addColorStop(1, '#8c5a3d');
  ctx.fillStyle = faceGrad;
  ctx.fillRect(0, 0, w, h);

  // Rosy cheekbone warmth
  for (const cx of [190, 322]) {
    const blush = ctx.createRadialGradient(cx, 275, 4, cx, 275, 48);
    blush.addColorStop(0, 'rgba(186, 92, 74, 0.24)');
    blush.addColorStop(1, 'rgba(186, 92, 74, 0)');
    ctx.fillStyle = blush;
    ctx.fillRect(cx - 50, 225, 100, 100);
  }

  // Dark sculpted eyebrows (expressive heroic Persian arch)
  ctx.strokeStyle = '#1e140f';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(164, 214);
  ctx.quadraticCurveTo(198, 198, 228, 210);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(348, 214);
  ctx.quadraticCurveTo(314, 198, 284, 210);
  ctx.stroke();

  // Subtle warm eyelid shadow & natural orbital depth (never raccoon-dark!)
  for (const ex of [200, 312]) {
    const sock = ctx.createRadialGradient(ex, 232, 6, ex, 232, 28);
    sock.addColorStop(0, 'rgba(98, 56, 36, 0.16)');
    sock.addColorStop(1, 'rgba(98, 56, 36, 0)');
    ctx.fillStyle = sock;
    ctx.fillRect(ex - 30, 202, 60, 58);
  }

  // Nose bridge highlight & soft side shadow
  const noseShade = ctx.createLinearGradient(232, 250, 280, 250);
  noseShade.addColorStop(0, 'rgba(72, 44, 28, 0.18)');
  noseShade.addColorStop(0.5, 'rgba(244, 206, 174, 0.22)');
  noseShade.addColorStop(1, 'rgba(72, 44, 28, 0.18)');
  ctx.fillStyle = noseShade;
  ctx.fillRect(232, 212, 48, 86);

  // Subtle under-nose shadow
  ctx.fillStyle = 'rgba(62, 34, 22, 0.36)';
  ctx.beginPath();
  ctx.ellipse(256, 300, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Realistic lips
  ctx.fillStyle = '#995848';
  ctx.beginPath();
  ctx.moveTo(222, 336);
  ctx.quadraticCurveTo(256, 326, 290, 336);
  ctx.quadraticCurveTo(256, 342, 222, 336);
  ctx.fill();
  ctx.fillStyle = '#b46f5c';
  ctx.beginPath();
  ctx.moveTo(226, 338);
  ctx.quadraticCurveTo(256, 354, 286, 338);
  ctx.quadraticCurveTo(256, 342, 226, 338);
  ctx.fill();

  // Clean dark beard / heroic trimmed stubble along jaw & chin
  const stubble = ctx.createLinearGradient(0, 315, 0, 440);
  stubble.addColorStop(0, 'rgba(30, 20, 14, 0)');
  stubble.addColorStop(0.45, 'rgba(30, 20, 14, 0.28)');
  stubble.addColorStop(1, 'rgba(24, 16, 12, 0.56)');
  ctx.fillStyle = stubble;
  ctx.beginPath();
  ctx.moveTo(132, 312);
  ctx.quadraticCurveTo(160, 438, 256, 448);
  ctx.quadraticCurveTo(352, 438, 380, 312);
  ctx.quadraticCurveTo(324, 382, 256, 368);
  ctx.quadraticCurveTo(188, 382, 132, 312);
  ctx.fill();

  // Fine beard hair grain + skin pores
  for (let i = 0; i < 3600; i++) {
    const x = rand() * w;
    const y = rand() * h;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,215,180,0.08)' : 'rgba(60,34,20,0.1)';
    ctx.fillRect(x, y, 1.4, 1.4);
  }
  for (let i = 0; i < 900; i++) {
    const x = 152 + rand() * 208;
    const y = 326 + rand() * 112;
    ctx.fillStyle = 'rgba(18, 12, 8, 0.26)';
    ctx.fillRect(x, y, 1.2, 3.2);
  }

  return finalizeTexture(canvas, true, maxAniso, 1, 1, true);
}

/** Glossy realistic human iris texture with radial amber-brown fibers & catchlight. */
function drawHeroEyeTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  // Sclera with slight warm edge falloff
  const scGrad = ctx.createRadialGradient(128, 128, 36, 128, 128, 128);
  scGrad.addColorStop(0, '#f3ede4');
  scGrad.addColorStop(0.72, '#e3d5c8');
  scGrad.addColorStop(1, '#b58d7a');
  ctx.fillStyle = scGrad;
  ctx.fillRect(0, 0, size, size);

  // Dark limbal ring
  ctx.beginPath();
  ctx.arc(128, 128, 56, 0, Math.PI * 2);
  ctx.fillStyle = '#1b1109';
  ctx.fill();

  // Warm hazel-amber Persian iris
  const iris = ctx.createRadialGradient(128, 128, 14, 128, 128, 51);
  iris.addColorStop(0, '#2a1508');
  iris.addColorStop(0.45, '#6b3e1b');
  iris.addColorStop(0.85, '#42250e');
  iris.addColorStop(1, '#1a0e06');
  ctx.beginPath();
  ctx.arc(128, 128, 51, 0, Math.PI * 2);
  ctx.fillStyle = iris;
  ctx.fill();

  // Radial iris fibers
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(195,126,58,0.28)' : 'rgba(20,10,4,0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(128 + Math.cos(a) * 18, 128 + Math.sin(a) * 18);
    ctx.lineTo(128 + Math.cos(a) * 48, 128 + Math.sin(a) * 48);
    ctx.stroke();
  }

  // Deep pupil
  ctx.beginPath();
  ctx.arc(128, 128, 22, 0, Math.PI * 2);
  ctx.fillStyle = '#050404';
  ctx.fill();

  // Studio specular catchlights
  ctx.beginPath();
  ctx.arc(114, 112, 8.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,252,240,0.92)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(146, 142, 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,244,210,0.5)';
  ctx.fill();

  return finalizeTexture(canvas, true, maxAniso, 1, 1, true);
}

/** Anisotropic dark hair strand texture + normal map. */
function drawHairPBR(maxAniso: number) {
  const size = 256;
  const [cCol, col] = makeCanvas(size);
  const [cHgt, hgt] = makeCanvas(size);
  const rand = mulberry32(613);

  col.fillStyle = '#18110d';
  col.fillRect(0, 0, size, size);
  hgt.fillStyle = '#404040';
  hgt.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const width = 1 + rand() * 2.2;
    const v = 22 + rand() * 28;
    col.strokeStyle = `rgb(${v + 8},${v + 2},${v - 2})`;
    col.lineWidth = width;
    col.beginPath();
    col.moveTo(x, 0);
    col.bezierCurveTo(x + (rand() - 0.5) * 14, size * 0.35, x + (rand() - 0.5) * 14, size * 0.7, x, size);
    col.stroke();

    const hv = Math.floor(85 + rand() * 140);
    hgt.strokeStyle = `rgb(${hv},${hv},${hv})`;
    hgt.lineWidth = width;
    hgt.beginPath();
    hgt.moveTo(x, 0);
    hgt.lineTo(x + (rand() - 0.5) * 6, size);
    hgt.stroke();
  }

  return {
    map: finalizeTexture(cCol, true, maxAniso, 2, 2),
    normal: finalizeTexture(heightToNormalCanvas(cHgt, 2.2), false, maxAniso, 2, 2),
  };
}

/** Woven Persian indigo brocade tunic fabric + normal map. */
function drawClothPBR(maxAniso: number) {
  const size = 256;
  const [cCol, col] = makeCanvas(size);
  const [cHgt, hgt] = makeCanvas(size);

  col.fillStyle = '#142333';
  col.fillRect(0, 0, size, size);
  hgt.fillStyle = '#707070';
  hgt.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      const warp = ((x + y) / 4) % 2 === 0;
      col.fillStyle = warp ? '#1b3146' : '#101d2b';
      col.fillRect(x, y, 4, 4);
      hgt.fillStyle = warp ? '#a0a0a0' : '#585858';
      hgt.fillRect(x, y, 4, 4);
    }
  }
  // Subtle woven golden geometric diamond motif
  col.strokeStyle = 'rgba(218, 174, 86, 0.24)';
  col.lineWidth = 2;
  for (let y = 0; y < size; y += 64) {
    for (let x = 0; x < size; x += 64) {
      col.beginPath();
      col.moveTo(x + 32, y + 6);
      col.lineTo(x + 58, y + 32);
      col.lineTo(x + 32, y + 58);
      col.lineTo(x + 6, y + 32);
      col.closePath();
      col.stroke();
    }
  }

  return {
    map: finalizeTexture(cCol, true, maxAniso, 3, 3),
    normal: finalizeTexture(heightToNormalCanvas(cHgt, 1.8), false, maxAniso, 3, 3),
  };
}

/** Rich embossed Persian saddle leather texture + normal map. */
function drawLeatherPBR(maxAniso: number) {
  const size = 256;
  const [cCol, col] = makeCanvas(size);
  const [cHgt, hgt] = makeCanvas(size);
  const rand = mulberry32(715);

  col.fillStyle = '#472a18';
  col.fillRect(0, 0, size, size);
  hgt.fillStyle = '#7c7c7c';
  hgt.fillRect(0, 0, size, size);

  paintValueNoise(col, size, 716, 0.14, 0.2, 4);
  paintValueNoise(hgt, size, 717, 0.25, 0.25, 3);

  // Stitched border seams
  col.strokeStyle = '#9c7848';
  col.setLineDash([6, 6]);
  col.lineWidth = 2;
  col.strokeRect(10, 10, size - 20, size - 20);
  col.setLineDash([]);

  for (let i = 0; i < 40; i++) {
    const x = rand() * size;
    const y = rand() * size;
    col.strokeStyle = 'rgba(20,10,4,0.22)';
    col.lineWidth = 1;
    col.beginPath();
    col.moveTo(x, y);
    col.lineTo(x + (rand() - 0.5) * 28, y + (rand() - 0.5) * 28);
    col.stroke();
  }

  return {
    map: finalizeTexture(cCol, true, maxAniso, 2, 2),
    normal: finalizeTexture(heightToNormalCanvas(cHgt, 2.0), false, maxAniso, 2, 2),
  };
}

/** Royal Persian crimson travel cloak with gold embroidered border band. */
function drawCloakTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size);
  const rand = mulberry32(818);

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, '#5a1618');
  grad.addColorStop(0.55, '#781f22');
  grad.addColorStop(1, '#441012');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Vertical fabric fold shadows
  for (let x = 0; x < size; x += 64) {
    const fold = ctx.createLinearGradient(x, 0, x + 64, 0);
    fold.addColorStop(0, 'rgba(0,0,0,0.22)');
    fold.addColorStop(0.5, 'rgba(255,190,150,0.06)');
    fold.addColorStop(1, 'rgba(0,0,0,0.22)');
    ctx.fillStyle = fold;
    ctx.fillRect(x, 0, 64, size);
  }

  // Ornate Persian gold embroidered lower border
  ctx.fillStyle = '#c89b3c';
  ctx.fillRect(0, size - 48, size, 8);
  ctx.fillRect(0, size - 18, size, 12);
  ctx.strokeStyle = '#f2cc6c';
  ctx.lineWidth = 3;
  for (let x = 16; x < size; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, size - 36);
    ctx.lineTo(x + 16, size - 24);
    ctx.lineTo(x + 32, size - 36);
    ctx.stroke();
  }

  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,220,190,0.05)' : 'rgba(18,4,4,0.12)';
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  return finalizeTexture(canvas, true, maxAniso, 1, 1, true);
}

/** Wavy Damascus watered steel texture for Arman's curved Shamshir blade. */
function drawDamascusSteel(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [canvas, ctx] = makeCanvas(size);

  ctx.fillStyle = '#c4ccd6';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 6) {
    ctx.strokeStyle = y % 12 === 0 ? 'rgba(65,78,95,0.45)' : 'rgba(245,248,252,0.5)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const yy = y + Math.sin(x * 0.08 + y * 0.05) * 4;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  return finalizeTexture(canvas, true, maxAniso, 1, 2);
}

function drawInscriptionTexture(maxAniso: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size);

  ctx.clearRect(0, 0, size, size);
  ctx.strokeStyle = '#ffd978';
  ctx.lineWidth = 4;
  ctx.shadowColor = '#f4b942';
  ctx.shadowBlur = 14;

  ctx.beginPath();
  ctx.arc(256, 256, 210, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 256, 178, 0, Math.PI * 2);
  ctx.stroke();

  for (let s = 0; s < 2; s++) {
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate((s * Math.PI) / 4);
    ctx.strokeRect(-118, -118, 236, 236);
    ctx.restore();
  }

  ctx.fillStyle = '#ffe59c';
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    ctx.save();
    ctx.translate(256 + Math.cos(a) * 194, 256 + Math.sin(a) * 194);
    ctx.rotate(a + Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(4, 8);
    ctx.lineTo(-4, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(256, 256, 48, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = Math.min(8, maxAniso || 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawContactShadow(): THREE.CanvasTexture {
  const size = 128;
  const [canvas, ctx] = makeCanvas(size);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(0,0,0,0.74)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.34)');
  grad.addColorStop(1, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawParticleDot(): THREE.CanvasTexture {
  const size = 64;
  const [canvas, ctx] = makeCanvas(size);
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.32, 'rgba(255,244,210,0.8)');
  grad.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawGrassPBR(size: number, maxAniso: number) {
  const [cCol, col] = makeCanvas(size);
  const [cHgt, hgt] = makeCanvas(size);
  const rand = mulberry32(309);

  col.fillStyle = '#1e3620';
  col.fillRect(0, 0, size, size);
  hgt.fillStyle = '#555555';
  hgt.fillRect(0, 0, size, size);

  // Soft soil/moss patches
  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 18 + rand() * 52;
    const g = col.createRadialGradient(x, y, 2, x, y, r);
    const tone = rand() > 0.35 ? 'rgba(46,78,40,0.42)' : 'rgba(54,48,30,0.32)';
    g.addColorStop(0, tone);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    col.fillStyle = g;
    col.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Dense fine Persian garden grass blades
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 4 + rand() * 11;
    const ang = -Math.PI / 2 + (rand() - 0.5) * 1.1;
    const gTone = Math.floor(54 + rand() * 58);
    const rTone = Math.floor(26 + rand() * 28);
    col.strokeStyle = `rgb(${rTone},${gTone},${Math.floor(20 + rand() * 24)})`;
    col.lineWidth = 1.2 + rand() * 1.4;
    col.beginPath();
    col.moveTo(x, y);
    col.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    col.stroke();

    const bv = Math.floor(90 + rand() * 140);
    hgt.strokeStyle = `rgb(${bv},${bv},${bv})`;
    hgt.lineWidth = 1.4;
    hgt.beginPath();
    hgt.moveTo(x, y);
    hgt.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    hgt.stroke();
  }

  return {
    map: finalizeTexture(cCol, true, maxAniso, 12, 12),
    normal: finalizeTexture(heightToNormalCanvas(cHgt, 2.2), false, maxAniso, 12, 12),
  };
}

/** Tileable multi-frequency rippling water normal map for sparkling pools & underground river. */
function drawWaterNormal(maxAniso: number): THREE.CanvasTexture {
  const size = 256;
  const [cHgt, hgt] = makeCanvas(size);
  hgt.fillStyle = '#808080';
  hgt.fillRect(0, 0, size, size);
  const rand = mulberry32(907);
  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 12 + rand() * 34;
    const ry = 8 + rand() * 24;
    const g = hgt.createRadialGradient(x, y, 1, x, y, Math.max(rx, ry));
    const bright = rand() > 0.5;
    g.addColorStop(0, bright ? 'rgba(210,210,210,0.22)' : 'rgba(45,45,45,0.22)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    hgt.fillStyle = g;
    hgt.fillRect(x - rx, y - ry, rx * 2, ry * 2);
  }
  return finalizeTexture(heightToNormalCanvas(cHgt, 1.4), false, maxAniso, 3, 3);
}

/** Layered organic cypress needle foliage texture & normal map. */
function drawFoliagePBR(maxAniso: number) {
  const size = 256;
  const [cCol, col] = makeCanvas(size);
  const [cHgt, hgt] = makeCanvas(size);
  const rand = mulberry32(417);

  col.fillStyle = '#132a1b';
  col.fillRect(0, 0, size, size);
  hgt.fillStyle = '#383838';
  hgt.fillRect(0, 0, size, size);

  for (let i = 0; i < 1600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 2.5 + rand() * 6;
    const bright = rand();
    col.fillStyle =
      bright > 0.65
        ? 'rgba(56, 102, 62, 0.72)'
        : bright > 0.3
          ? 'rgba(28, 62, 38, 0.75)'
          : 'rgba(12, 30, 19, 0.8)';
    col.beginPath();
    col.ellipse(x, y, r, r * 0.55, rand() * Math.PI, 0, Math.PI * 2);
    col.fill();

    const hv = Math.floor(70 + bright * 165);
    hgt.fillStyle = `rgb(${hv},${hv},${hv})`;
    hgt.beginPath();
    hgt.arc(x, y, r * 0.7, 0, Math.PI * 2);
    hgt.fill();
  }

  return {
    map: finalizeTexture(cCol, true, maxAniso, 2, 2),
    normal: finalizeTexture(heightToNormalCanvas(cHgt, 2.4), false, maxAniso, 2, 2),
  };
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl = false,
): TextureBundle {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  // Use crisp 1024px console PBR maps on hardware GPUs; 512px on CPU SwiftShader for fast startup
  const envSize = isSoftwareGl ? 512 : 1024;

  const sand = drawSandstonePBR(envSize, maxAniso);
  const tile = drawPersianGirihTilePBR(envSize, maxAniso);
  const basalt = drawDarkBasaltPBR(envSize, maxAniso);
  const paver = drawGardenPaverPBR(envSize, maxAniso);
  const grass = drawGrassPBR(isSoftwareGl ? 256 : 512, maxAniso);
  const waterNormal = drawWaterNormal(maxAniso);
  const foliage = drawFoliagePBR(maxAniso);
  const inscriptionMap = drawInscriptionTexture(maxAniso);
  const contactShadowMap = drawContactShadow();
  const particleMap = drawParticleDot();

  const skin = drawHeroSkinPBR(maxAniso);
  const heroFaceMap = drawHeroFaceTexture(maxAniso);
  const heroEyeMap = drawHeroEyeTexture(maxAniso);
  const hair = drawHairPBR(maxAniso);
  const cloth = drawClothPBR(maxAniso);
  const leather = drawLeatherPBR(maxAniso);
  const heroCloakMap = drawCloakTexture(maxAniso);
  const heroDamascusMap = drawDamascusSteel(maxAniso);

  const all = [
    sand.map, sand.normal, sand.rough,
    tile.map, tile.normal, tile.rough,
    basalt.map, basalt.normal, basalt.rough,
    paver.map, paver.normal, paver.rough,
    grass.map, grass.normal, waterNormal, foliage.map, foliage.normal,
    inscriptionMap, contactShadowMap, particleMap,
    skin.map, skin.normal, heroFaceMap, heroEyeMap,
    hair.map, hair.normal,
    cloth.map, cloth.normal,
    leather.map, leather.normal,
    heroCloakMap, heroDamascusMap,
  ];

  return {
    sandstoneMap: sand.map,
    sandstoneNormal: sand.normal,
    sandstoneRough: sand.rough,
    persianTileMap: tile.map,
    persianTileNormal: tile.normal,
    persianTileRough: tile.rough,
    darkBasaltMap: basalt.map,
    darkBasaltNormal: basalt.normal,
    darkBasaltRough: basalt.rough,
    gardenPaverMap: paver.map,
    gardenPaverNormal: paver.normal,
    gardenPaverRough: paver.rough,
    grassMap: grass.map,
    grassNormal: grass.normal,
    waterNormal,
    foliageMap: foliage.map,
    foliageNormal: foliage.normal,
    inscriptionMap,
    contactShadowMap,
    particleMap,
    heroSkinMap: skin.map,
    heroSkinNormal: skin.normal,
    heroFaceMap,
    heroEyeMap,
    heroHairMap: hair.map,
    heroHairNormal: hair.normal,
    heroClothMap: cloth.map,
    heroClothNormal: cloth.normal,
    heroLeatherMap: leather.map,
    heroLeatherNormal: leather.normal,
    heroCloakMap,
    heroDamascusMap,
    dispose: () => {
      for (const t of all) t.dispose();
    },
  };
}
