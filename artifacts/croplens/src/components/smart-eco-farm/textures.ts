import * as THREE from 'three';

export interface EcoFarmTexturePack {
  grass: THREE.CanvasTexture;
  soilFurrow: THREE.CanvasTexture;
  gravelRoad: THREE.CanvasTexture;
  stonePath: THREE.CanvasTexture;
  solarPanel: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  stoneWall: THREE.CanvasTexture;
  metalRoof: THREE.CanvasTexture;
  waterSurface: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  siloCorrugated: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

// Deterministic pseudo-random for crisp repeatable procedural textures
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createEcoFarmTexturePack(maxAnisotropy: number): EcoFarmTexturePack {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Lush Agricultural Meadow Grass
  const [gCanvas, gCtx] = makeCanvas(512, 512);
  gCtx.fillStyle = '#6c9a49';
  gCtx.fillRect(0, 0, 512, 512);
  const randG = mulberry32(101);
  for (let i = 0; i < 650; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    const r = 10 + randG() * 34;
    const gShade = randG() > 0.5 ? 'rgba(92, 138, 56, 0.24)' : 'rgba(132, 174, 82, 0.22)';
    gCtx.fillStyle = gShade;
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  for (let i = 0; i < 3600; i++) {
    const x = randG() * 512;
    const y = randG() * 512;
    const h = 3 + randG() * 5;
    gCtx.strokeStyle =
      randG() > 0.45 ? 'rgba(72, 114, 44, 0.45)' : 'rgba(154, 192, 92, 0.4)';
    gCtx.lineWidth = 1;
    gCtx.beginPath();
    gCtx.moveTo(x, y);
    gCtx.lineTo(x + (randG() - 0.5) * 2, y - h);
    gCtx.stroke();
  }
  const grass = finalizeTexture(gCanvas, aniso, 14, 14);

  // 2. Dark Fertile Tilled Farm Soil Furrows
  const [sCanvas, sCtx] = makeCanvas(512, 512);
  sCtx.fillStyle = '#4e3824';
  sCtx.fillRect(0, 0, 512, 512);
  const randS = mulberry32(202);
  const furrowCount = 12;
  const furrowH = 512 / furrowCount;
  for (let i = 0; i < furrowCount; i++) {
    const y0 = i * furrowH;
    const grad = sCtx.createLinearGradient(0, y0, 0, y0 + furrowH);
    grad.addColorStop(0, '#3a2819');
    grad.addColorStop(0.35, '#5d432b');
    grad.addColorStop(0.65, '#684c32');
    grad.addColorStop(1, '#372617');
    sCtx.fillStyle = grad;
    sCtx.fillRect(0, y0, 512, furrowH);
  }
  for (let i = 0; i < 3200; i++) {
    const x = randS() * 512;
    const y = randS() * 512;
    const sz = 1 + randS() * 2.5;
    sCtx.fillStyle = randS() > 0.5 ? 'rgba(34, 22, 12, 0.45)' : 'rgba(128, 96, 64, 0.35)';
    sCtx.fillRect(x, y, sz, sz);
  }
  const soilFurrow = finalizeTexture(sCanvas, aniso, 3, 3);

  // 3. Warm Compacted Dirt & Gravel Farm Road
  const [rCanvas, rCtx] = makeCanvas(512, 512);
  rCtx.fillStyle = '#c8aa7e';
  rCtx.fillRect(0, 0, 512, 512);
  const randR = mulberry32(303);
  for (let i = 0; i < 4500; i++) {
    const x = randR() * 512;
    const y = randR() * 512;
    const sz = 1 + randR() * 2.6;
    const pick = randR();
    rCtx.fillStyle =
      pick < 0.35
        ? 'rgba(154, 122, 82, 0.42)'
        : pick < 0.7
          ? 'rgba(224, 202, 166, 0.42)'
          : 'rgba(116, 94, 68, 0.28)';
    rCtx.fillRect(x, y, sz, sz);
  }
  const gravelRoad = finalizeTexture(rCanvas, aniso, 4, 4);

  // 4. Architectural Stone Courtyard & Ring Path
  const [pCanvas, pCtx] = makeCanvas(512, 512);
  pCtx.fillStyle = '#d6d2c7';
  pCtx.fillRect(0, 0, 512, 512);
  const randP = mulberry32(404);
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    const offset = (row % 2) * 32;
    for (let col = -1; col < 9; col++) {
      const x = col * 64 + offset;
      const v = 205 + Math.floor(randP() * 22);
      pCtx.fillStyle = `rgb(${v}, ${v - 3}, ${v - 11})`;
      pCtx.fillRect(x + 2, y + 2, 60, 60);
    }
  }
  pCtx.strokeStyle = 'rgba(130, 126, 114, 0.45)';
  pCtx.lineWidth = 2;
  for (let row = 0; row <= 8; row++) {
    pCtx.beginPath();
    pCtx.moveTo(0, row * 64);
    pCtx.lineTo(512, row * 64);
    pCtx.stroke();
  }
  const stonePath = finalizeTexture(pCanvas, aniso, 5, 5);

  // 5. Monocrystalline Photovoltaic Solar Panel Grid
  const [pvCanvas, pvCtx] = makeCanvas(512, 512);
  pvCtx.fillStyle = '#0f274c';
  pvCtx.fillRect(0, 0, 512, 512);
  const cols = 6;
  const rows = 10;
  const cw = 512 / cols;
  const ch = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = r * ch;
      const grad = pvCtx.createLinearGradient(x, y, x + cw, y + ch);
      grad.addColorStop(0, '#133163');
      grad.addColorStop(0.5, '#19407f');
      grad.addColorStop(1, '#102850');
      pvCtx.fillStyle = grad;
      pvCtx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
      // Thin silver collector busbars
      pvCtx.fillStyle = 'rgba(204, 224, 245, 0.48)';
      pvCtx.fillRect(x + cw * 0.33, y + 2, 1.4, ch - 4);
      pvCtx.fillRect(x + cw * 0.66, y + 2, 1.4, ch - 4);
    }
  }
  // White backsheet grid lines
  pvCtx.strokeStyle = 'rgba(225, 236, 248, 0.85)';
  pvCtx.lineWidth = 2.5;
  for (let c = 0; c <= cols; c++) {
    pvCtx.beginPath();
    pvCtx.moveTo(c * cw, 0);
    pvCtx.lineTo(c * cw, 512);
    pvCtx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    pvCtx.beginPath();
    pvCtx.moveTo(0, r * ch);
    pvCtx.lineTo(512, r * ch);
    pvCtx.stroke();
  }
  // Brushed aluminum outer frame
  pvCtx.strokeStyle = '#cbd5e1';
  pvCtx.lineWidth = 14;
  pvCtx.strokeRect(7, 7, 498, 498);
  const solarPanel = finalizeTexture(pvCanvas, aniso, 1, 1);

  // 6. Warm Cedar Timber Cladding
  const [wCanvas, wCtx] = makeCanvas(512, 512);
  wCtx.fillStyle = '#a87544';
  wCtx.fillRect(0, 0, 512, 512);
  const randW = mulberry32(606);
  const plankCount = 12;
  const plankH = 512 / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const y = i * plankH;
    const shade = 146 + Math.floor(randW() * 34);
    wCtx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.69)}, ${Math.floor(shade * 0.41)})`;
    wCtx.fillRect(0, y, 512, plankH - 2);
    wCtx.fillStyle = 'rgba(65, 38, 16, 0.45)';
    wCtx.fillRect(0, y + plankH - 2, 512, 2);
    // Subtle wood grain
    for (let g = 0; g < 18; g++) {
      wCtx.strokeStyle = 'rgba(85, 50, 22, 0.16)';
      wCtx.lineWidth = 1;
      const gy = y + 3 + randW() * (plankH - 6);
      wCtx.beginPath();
      wCtx.moveTo(0, gy);
      wCtx.bezierCurveTo(170, gy + (randW() - 0.5) * 4, 340, gy + (randW() - 0.5) * 4, 512, gy);
      wCtx.stroke();
    }
  }
  const woodPlank = finalizeTexture(wCanvas, aniso, 2, 2);

  // 7. Stacked Natural Fieldstone Masonry
  const [stCanvas, stCtx] = makeCanvas(512, 512);
  stCtx.fillStyle = '#8b8378';
  stCtx.fillRect(0, 0, 512, 512);
  const randSt = mulberry32(707);
  for (let row = 0; row < 12; row++) {
    let x = 0;
    const y = row * 43;
    while (x < 512) {
      const w = 44 + Math.floor(randSt() * 58);
      const tone = 132 + Math.floor(randSt() * 58);
      stCtx.fillStyle = `rgb(${tone}, ${tone - 6}, ${tone - 16})`;
      stCtx.fillRect(x + 2, y + 2, w - 4, 38);
      x += w;
    }
  }
  const stoneWall = finalizeTexture(stCanvas, aniso, 2, 2);

  // 8. Standing-Seam Light Galvanized Metal Roof
  const [mCanvas, mCtx] = makeCanvas(512, 512);
  mCtx.fillStyle = '#cfd8df';
  mCtx.fillRect(0, 0, 512, 512);
  for (let x = 0; x < 512; x += 24) {
    const grad = mCtx.createLinearGradient(x, 0, x + 24, 0);
    grad.addColorStop(0, '#aeb9c4');
    grad.addColorStop(0.2, '#e2e9ef');
    grad.addColorStop(0.8, '#cad4dc');
    grad.addColorStop(1, '#98a6b3');
    mCtx.fillStyle = grad;
    mCtx.fillRect(x, 0, 24, 512);
  }
  const metalRoof = finalizeTexture(mCanvas, aniso, 2, 2);

  // 9. Animated Water Caustic & Ripple Surface
  const [waCanvas, waCtx] = makeCanvas(512, 512);
  const waGrad = waCtx.createLinearGradient(0, 0, 512, 512);
  waGrad.addColorStop(0, '#2a6f7f');
  waGrad.addColorStop(0.5, '#348394');
  waGrad.addColorStop(1, '#266574');
  waCtx.fillStyle = waGrad;
  waCtx.fillRect(0, 0, 512, 512);
  const randWa = mulberry32(909);
  for (let i = 0; i < 220; i++) {
    const x = randWa() * 512;
    const y = randWa() * 512;
    const rx = 14 + randWa() * 32;
    const ry = 4 + randWa() * 9;
    waCtx.strokeStyle =
      randWa() > 0.45 ? 'rgba(170, 228, 240, 0.24)' : 'rgba(20, 62, 74, 0.2)';
    waCtx.lineWidth = 1.5;
    waCtx.beginPath();
    waCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    waCtx.stroke();
  }
  const waterSurface = finalizeTexture(waCanvas, aniso, 3, 3);

  // 10. Clean Architectural Concrete Rim
  const [cCanvas, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#c2c4be';
  cCtx.fillRect(0, 0, 256, 256);
  const randC = mulberry32(1010);
  for (let i = 0; i < 1600; i++) {
    const x = randC() * 256;
    const y = randC() * 256;
    const v = 175 + Math.floor(randC() * 35);
    cCtx.fillStyle = `rgba(${v},${v},${v - 4},0.35)`;
    cCtx.fillRect(x, y, 2, 2);
  }
  const concrete = finalizeTexture(cCanvas, aniso, 2, 2);

  // 11. Horizontal Corrugated Steel Silo Sheeting
  const [siCanvas, siCtx] = makeCanvas(256, 256);
  siCtx.fillStyle = '#bfc8d1';
  siCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    const g = siCtx.createLinearGradient(0, y, 0, y + 16);
    g.addColorStop(0, '#9aa6b2');
    g.addColorStop(0.35, '#e2e9ef');
    g.addColorStop(0.75, '#b8c3ce');
    g.addColorStop(1, '#8c99a6');
    siCtx.fillStyle = g;
    siCtx.fillRect(0, y, 256, 16);
  }
  const siloCorrugated = finalizeTexture(siCanvas, aniso, 3, 2);

  const all = [
    grass,
    soilFurrow,
    gravelRoad,
    stonePath,
    solarPanel,
    woodPlank,
    stoneWall,
    metalRoof,
    waterSurface,
    concrete,
    siloCorrugated,
  ];

  return {
    grass,
    soilFurrow,
    gravelRoad,
    stonePath,
    solarPanel,
    woodPlank,
    stoneWall,
    metalRoof,
    waterSurface,
    concrete,
    siloCorrugated,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
