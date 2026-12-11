import * as THREE from 'three';
import { ExplodeMode, FARM_LAYOUT } from './ecofarm-spec';

export interface ExplodableItem {
  object: THREE.Object3D;
  homePos: THREE.Vector3;
  explodeOffset: THREE.Vector3;
}

export interface FlowPathPool {
  mesh: THREE.InstancedMesh;
  points: THREE.Vector3[];
  count: number;
  speed: number;
  scale: number;
}

export interface EcoFarmSceneHandles {
  root: THREE.Group;
  exportRoot: THREE.Group; // Clean CAD geometry excluding animated FX particles & endless horizon
  gantryMovingGroup: THREE.Group;
  dragChainDynamicBar: THREE.Mesh;
  explodeTargets: {
    ecorail: ExplodableItem[];
    solarWater: ExplodableItem[];
  };
  nozzleSprays: THREE.InstancedMesh[]; // 4 zones Z1..Z4
  dripLineHighlights: THREE.Mesh[]; // 4 beds
  flowPools: {
    solarEnergy: FlowPathPool;
    pumpPower: FlowPathPool;
    rainwater: FlowPathPool;
    filtration: FlowPathPool;
    drip: FlowPathPool[];
    telemetry: FlowPathPool[];
    controllerCmd: FlowPathPool;
  };
  dispose: () => void;
}

export interface AnimationFrameState {
  time: number;
  dt: number;
  explodeMode: ExplodeMode;
  explodeTarget: number; // 0..1
  explodeCurrent: number; // damped
  gantryTargetX: number;
  gantryCurrentX: number; // damped
  activeBeds: number[];
  flows: {
    solarEnergy: boolean;
    pumpPower: boolean;
    rainwater: boolean;
    filtration: boolean;
    dripIrrigation: boolean;
    ecoRailSpray: boolean;
    sensorTelemetry: boolean;
    controllerDecision: boolean;
  };
}

// Reusable scratch objects (zero per-frame allocations)
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _dummy = new THREE.Object3D();

// ---------- Procedural PBR Canvas Textures ----------

function createSolarCellTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0e223d';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle metallic silicon gradient per cell
  const cols = 6;
  const rows = 10;
  const cw = 512 / cols;
  const rh = 512 / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw;
      const y = r * rh;
      const grad = ctx.createLinearGradient(x, y, x + cw, y + rh);
      grad.addColorStop(0, '#10294a');
      grad.addColorStop(0.5, '#173863');
      grad.addColorStop(1, '#0c1f38');
      ctx.fillStyle = grad;
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);

      // Fine silver fingers
      ctx.strokeStyle = 'rgba(195, 220, 248, 0.22)';
      ctx.lineWidth = 1;
      for (let f = 1; f < 5; f++) {
        ctx.beginPath();
        ctx.moveTo(x + 3, y + (rh * f) / 5);
        ctx.lineTo(x + cw - 3, y + (rh * f) / 5);
        ctx.stroke();
      }
      // Two vertical busbars
      ctx.strokeStyle = 'rgba(215, 232, 250, 0.52)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + cw * 0.3, y + 2);
      ctx.lineTo(x + cw * 0.3, y + rh - 2);
      ctx.moveTo(x + cw * 0.7, y + 2);
      ctx.lineTo(x + cw * 0.7, y + rh - 2);
      ctx.stroke();
    }
  }

  // White cell grid backsheet lines
  ctx.strokeStyle = '#d5e1ee';
  ctx.lineWidth = 2.2;
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath();
    ctx.moveTo(c * cw, 0);
    ctx.lineTo(c * cw, 512);
    ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * rh);
    ctx.lineTo(512, r * rh);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createMulchedSoilTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4a3625';
  ctx.fillRect(0, 0, 512, 512);

  // Deterministic pseudo-random soil granules + golden straw mulch
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 3200; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const rad = 1 + rand() * 3.5;
    const tone = Math.floor(42 + rand() * 36);
    ctx.fillStyle = `rgb(${tone + 20}, ${tone + 6}, ${tone - 8})`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Straw mulch strands
  for (let i = 0; i < 950; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 8 + rand() * 18;
    const ang = rand() * Math.PI * 2;
    ctx.strokeStyle = rand() > 0.4 ? 'rgba(196, 163, 94, 0.55)' : 'rgba(166, 132, 68, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.anisotropy = anisotropy;
  return tex;
}

function createGravelTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#cfc9be';
  ctx.fillRect(0, 0, 512, 512);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 5500; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const w = 1.5 + rand() * 4.5;
    const h = 1.5 + rand() * 3.5;
    const v = Math.floor(155 + rand() * 70);
    ctx.fillStyle = `rgb(${v}, ${v - 4}, ${v - 10})`;
    ctx.fillRect(x, y, w, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 7);
  tex.anisotropy = anisotropy;
  return tex;
}

function createHmiScreenTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 320;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0d1b2a';
  ctx.fillRect(0, 0, 512, 320);

  // Header strip
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, 0, 512, 46);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('KRISHI ECOFARM X · PLC-01', 16, 30);

  // Status badges
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(16, 62, 232, 110);
  ctx.fillRect(264, 62, 232, 110);
  ctx.fillRect(16, 186, 480, 118);

  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('SOLAR / BATTERY BUS', 28, 88);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '15px monospace';
  ctx.fillText('PV: 1.84 kW  (MPPT)', 28, 116);
  ctx.fillText('BAT: 25.6 V · 89% SOC', 28, 140);
  ctx.fillText('MODE: AUTO · SAFE', 28, 162);

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('WATER & FILTRATION', 276, 88);
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '15px monospace';
  ctx.fillText('CISTERN: 82% (5,650 L)', 276, 116);
  ctx.fillText('GRAVITY TANK: 91%', 276, 140);
  ctx.fillText('PRESSURE: 1.45 BAR', 276, 162);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 16px monospace';
  ctx.fillText('SOIL MOISTURE ZONES (SN-01A..D)', 28, 212);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '15px monospace';
  ctx.fillText('Z1 LEAFY:  61% [OK]    Z2 TOMATO: 58% [OK]', 28, 242);
  ctx.fillText('Z3 LEGUME: 44% [RUN]   Z4 ROOT:   56% [OK]', 28, 268);
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('RAIN LOCKOUT: CLEAR · E-STOP: ARMED', 28, 294);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

// Helper to tag an assembly with its registry ID for raycasting
function tagComponent(obj: THREE.Object3D, componentKey: string): void {
  obj.userData.componentKey = componentKey;
}

// Helper to create a tube/pipe between two 3D points
function createPipeSegment(
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  material: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(p2, p1);
  const len = dir.length();
  const geo = new THREE.CylinderGeometry(radius, radius, len, 10);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function createFlowPool(
  points: THREE.Vector3[],
  count: number,
  color: number,
  scale: number,
  speed: number,
  parent: THREE.Object3D
): FlowPathPool {
  const geo = new THREE.SphereGeometry(1, 8, 8);
  const mat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.1,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.visible = false;
  parent.add(mesh);
  return { mesh, points, count, speed, scale };
}

function updateFlowPool(pool: FlowPathPool, active: boolean, time: number): void {
  pool.mesh.visible = active;
  if (!active || pool.points.length < 2) return;

  const segCount = pool.points.length - 1;
  for (let i = 0; i < pool.count; i++) {
    const tTotal = ((time * pool.speed + i / pool.count) % 1) * segCount;
    const segIdx = Math.min(segCount - 1, Math.floor(tTotal));
    const localT = tTotal - segIdx;
    _vecA.lerpVectors(pool.points[segIdx], pool.points[segIdx + 1], localT);
    _dummy.position.copy(_vecA);
    _dummy.scale.setScalar(pool.scale);
    _dummy.rotation.set(0, 0, 0);
    _dummy.updateMatrix();
    pool.mesh.setMatrixAt(i, _dummy.matrix);
  }
  pool.mesh.instanceMatrix.needsUpdate = true;
}

// ---------- Main Procedural 3D Scene Builder ----------

export function buildEcoFarmScene(maxAnisotropy: number): EcoFarmSceneHandles {
  const root = new THREE.Group();
  root.name = 'KRISHI_ECOFARM_X_Root';

  const exportRoot = new THREE.Group();
  exportRoot.name = 'KRISHI_ECOFARM_X_CAD_Assembly';
  root.add(exportRoot);

  const fxRoot = new THREE.Group();
  fxRoot.name = 'EcoFarmX_Animated_Flow_FX';
  root.add(fxRoot);

  // Procedural Textures
  const solarTex = createSolarCellTexture(maxAnisotropy);
  const soilTex = createMulchedSoilTexture(maxAnisotropy);
  const gravelTex = createGravelTexture(maxAnisotropy);
  const hmiTex = createHmiScreenTexture(maxAnisotropy);

  // Shared PBR Materials Library
  const mats = {
    horizonGround: new THREE.MeshStandardMaterial({
      color: 0xc8d0b8,
      roughness: 0.94,
      metalness: 0.0,
    }),
    gravelPad: new THREE.MeshStandardMaterial({
      map: gravelTex,
      roughness: 0.9,
      metalness: 0.02,
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0xaeb3b8,
      roughness: 0.88,
      metalness: 0.02,
    }),
    galvSteel: new THREE.MeshStandardMaterial({
      color: 0xb7c2cc,
      roughness: 0.34,
      metalness: 0.74,
    }),
    darkSteel: new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.42,
      metalness: 0.65,
    }),
    anodizedAlum: new THREE.MeshStandardMaterial({
      color: 0xdbe3ea,
      roughness: 0.28,
      metalness: 0.82,
    }),
    stainless: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.24,
      metalness: 0.88,
    }),
    carriageTeal: new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      roughness: 0.38,
      metalness: 0.25,
    }),
    safetyYellow: new THREE.MeshStandardMaterial({
      color: 0xd99b07,
      roughness: 0.42,
      metalness: 0.15,
    }),
    eStopRed: new THREE.MeshStandardMaterial({
      color: 0xc81e1e,
      roughness: 0.32,
      metalness: 0.1,
    }),
    ip65Grey: new THREE.MeshStandardMaterial({
      color: 0xe2e6ea,
      roughness: 0.48,
      metalness: 0.08,
    }),
    solarPanel: new THREE.MeshPhysicalMaterial({
      map: solarTex,
      roughness: 0.18,
      metalness: 0.15,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    }),
    hdpeTankDark: new THREE.MeshStandardMaterial({
      color: 0x1e3a4c,
      roughness: 0.44,
      metalness: 0.04,
    }),
    hdpeTankBlue: new THREE.MeshStandardMaterial({
      color: 0x256380,
      roughness: 0.4,
      metalness: 0.05,
    }),
    hdpePipe: new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.52,
      metalness: 0.05,
    }),
    pvcPipe: new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      roughness: 0.42,
      metalness: 0.04,
    }),
    brass: new THREE.MeshStandardMaterial({
      color: 0xc2983b,
      roughness: 0.3,
      metalness: 0.82,
    }),
    hardwood: new THREE.MeshStandardMaterial({
      color: 0x8b5e3c,
      roughness: 0.84,
      metalness: 0.0,
    }),
    compostTimber: new THREE.MeshStandardMaterial({
      color: 0x7c5434,
      roughness: 0.86,
      metalness: 0.0,
    }),
    mulchedSoil: new THREE.MeshStandardMaterial({
      map: soilTex,
      roughness: 0.92,
      metalness: 0.0,
    }),
    polycarbonate: new THREE.MeshPhysicalMaterial({
      color: 0xe6f4f7,
      roughness: 0.18,
      metalness: 0.02,
      transmission: 0.55,
      transparent: true,
      opacity: 0.72,
      thickness: 0.08,
    }),
    hmiScreen: new THREE.MeshStandardMaterial({
      map: hmiTex,
      emissiveMap: hmiTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.45,
      roughness: 0.25,
    }),
    dripActiveGlow: new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.9,
      roughness: 0.35,
    }),
  };

  const explodeTargets: EcoFarmSceneHandles['explodeTargets'] = {
    ecorail: [],
    solarWater: [],
  };

  const registerExplode = (
    bucket: 'ecorail' | 'solarWater',
    object: THREE.Object3D,
    offset: [number, number, number]
  ) => {
    explodeTargets[bucket].push({
      object,
      homePos: object.position.clone(),
      explodeOffset: new THREE.Vector3(offset[0], offset[1], offset[2]),
    });
  };

  // =========================================================================
  // 1. GROUND, HORIZON TERRAIN & PERMEABLE GRAVEL PATHWAYS
  // =========================================================================
  const horizonMesh = new THREE.Mesh(
    new THREE.CircleGeometry(140, 48),
    mats.horizonGround
  );
  horizonMesh.rotation.x = -Math.PI / 2;
  horizonMesh.position.y = -0.025;
  horizonMesh.receiveShadow = true;
  root.add(horizonMesh);

  const groundGroup = new THREE.Group();
  groundGroup.name = 'EcoFarmX_Ground_And_Paths';
  exportRoot.add(groundGroup);

  // Permeable crushed gravel farm pad (24 m × 16 m)
  const farmPad = new THREE.Mesh(
    new THREE.BoxGeometry(FARM_LAYOUT.footprint.widthX, 0.04, FARM_LAYOUT.footprint.depthZ),
    mats.gravelPad
  );
  farmPad.position.set(0, -0.02, 0);
  farmPad.receiveShadow = true;
  groundGroup.add(farmPad);

  // Perimeter wooden edging curb (low eco-curb)
  const curbH = 0.1;
  const curbT = 0.12;
  const northCurb = new THREE.Mesh(new THREE.BoxGeometry(24.24, curbH, curbT), mats.hardwood);
  northCurb.position.set(0, curbH / 2, -8.06);
  const southCurb = northCurb.clone();
  southCurb.position.z = 8.06;
  const westCurb = new THREE.Mesh(new THREE.BoxGeometry(curbT, curbH, 16.0), mats.hardwood);
  westCurb.position.set(-12.06, curbH / 2, 0);
  const eastCurb = westCurb.clone();
  eastCurb.position.x = 12.06;
  for (const c of [northCurb, southCurb, westCurb, eastCurb]) {
    c.castShadow = true;
    c.receiveShadow = true;
    groundGroup.add(c);
  }

  // Light corner timber fence posts around perimeter
  const fencePostGeo = new THREE.CylinderGeometry(0.055, 0.06, 1.05, 8);
  const postCoords: [number, number][] = [];
  for (let x = -12; x <= 12; x += 4) {
    postCoords.push([x, -8.05]);
    if (x !== 0) postCoords.push([x, 8.05]); // Leave South center gate open
  }
  for (let z = -4; z <= 4; z += 4) {
    postCoords.push([-12.05, z]);
    postCoords.push([12.05, z]);
  }
  const fencePosts = new THREE.InstancedMesh(fencePostGeo, mats.hardwood, postCoords.length);
  fencePosts.castShadow = true;
  postCoords.forEach(([px, pz], idx) => {
    _dummy.position.set(px, 0.525, pz);
    _dummy.rotation.set(0, 0, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    fencePosts.setMatrixAt(idx, _dummy.matrix);
  });
  fencePosts.instanceMatrix.needsUpdate = true;
  groundGroup.add(fencePosts);

  // =========================================================================
  // 2. FOUR RAISED CROP BEDS (Z1–Z4), BOTANICAL CROPS & PRIMARY DRIP LINES
  // =========================================================================
  const cropBedsGroup = new THREE.Group();
  cropBedsGroup.name = 'EcoFarmX_CropBeds_And_Drip';
  tagComponent(cropBedsGroup, 'CropBeds_And_Drip');
  exportRoot.add(cropBedsGroup);

  const dripLineHighlights: THREE.Mesh[] = [];

  // Western Sub-Main Drip Header Pipe + 4 Motorized Solenoid Valves (SV-1..SV-4)
  const headerX = -7.85;
  const subMainHeader = createPipeSegment(
    new THREE.Vector3(headerX, 0.18, -5.6),
    new THREE.Vector3(headerX, 0.18, 4.15),
    0.032,
    mats.hdpePipe
  );
  cropBedsGroup.add(subMainHeader);

  // Feeder from Gravity Tank (X=-0.1, Z=-6.0) to Western Sub-Main Header
  cropBedsGroup.add(
    createPipeSegment(
      new THREE.Vector3(-0.1, 0.18, -5.6),
      new THREE.Vector3(headerX, 0.18, -5.6),
      0.032,
      mats.hdpePipe
    )
  );

  // Instanced botanical foliage pools across all 4 beds
  const leafyCount = 128;
  const tomatoCount = 64;
  const legumeCount = 112;
  const carrotCount = 140;

  const leafyMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.17, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 }),
    leafyCount
  );
  const tomatoBushMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.22, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.76 }),
    tomatoCount
  );
  const tomatoStakeMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.78, 6),
    mats.hardwood,
    tomatoCount
  );
  const tomatoFruitMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.042, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 }),
    tomatoCount * 2
  );
  const legumeMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.16, 0.36, 7),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
    legumeCount
  );
  const carrotTopMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.11, 0.28, 6),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }),
    carrotCount
  );

  let rngSeed = 9001;
  const nextRng = () => {
    rngSeed = (rngSeed * 16807) % 2147483647;
    return (rngSeed - 1) / 2147483646;
  };
  const colorTmp = new THREE.Color();

  FARM_LAYOUT.beds.forEach((bed, bIdx) => {
    const bedGroup = new THREE.Group();
    bedGroup.name = `CropBed_${bed.id}`;
    cropBedsGroup.add(bedGroup);

    // Timber border walls (4 planks)
    const wallT = 0.07;
    const h = bed.heightY;
    const sideN = new THREE.Mesh(new THREE.BoxGeometry(bed.lengthX, h, wallT), mats.hardwood);
    sideN.position.set(bed.centerX, h / 2, bed.centerZ - bed.widthZ / 2);
    const sideS = sideN.clone();
    sideS.position.z = bed.centerZ + bed.widthZ / 2;
    const endW = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, bed.widthZ + wallT), mats.hardwood);
    endW.position.set(bed.centerX - bed.lengthX / 2, h / 2, bed.centerZ);
    const endE = endW.clone();
    endE.position.x = bed.centerX + bed.lengthX / 2;

    for (const plank of [sideN, sideS, endW, endE]) {
      plank.castShadow = true;
      plank.receiveShadow = true;
      bedGroup.add(plank);
    }

    // Soil & straw mulch volume inside bed
    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(bed.lengthX - 0.1, h - 0.04, bed.widthZ - 0.1),
      mats.mulchedSoil
    );
    soil.position.set(bed.centerX, (h - 0.04) / 2, bed.centerZ);
    soil.receiveShadow = true;
    bedGroup.add(soil);

    // Primary Drip Irrigation: 2× 16 mm UV-HDPE laterals per bed + zone valve SV-(bIdx+1)
    const valveX = headerX + 0.22;
    const valveBody = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), mats.brass);
    valveBody.position.set(valveX, 0.2, bed.centerZ);
    const valveCoil = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.11, 10), mats.darkSteel);
    valveCoil.position.set(valveX, 0.31, bed.centerZ);
    bedGroup.add(valveBody, valveCoil);

    // Branch from header into bed
    bedGroup.add(
      createPipeSegment(
        new THREE.Vector3(headerX, 0.18, bed.centerZ),
        new THREE.Vector3(bed.centerX - bed.lengthX / 2 + 0.12, 0.31, bed.centerZ),
        0.02,
        mats.hdpePipe
      )
    );

    const lateralOffsets = [-0.34, 0.34];
    lateralOffsets.forEach((dz) => {
      const lateral = createPipeSegment(
        new THREE.Vector3(bed.centerX - bed.lengthX / 2 + 0.12, h + 0.015, bed.centerZ + dz),
        new THREE.Vector3(bed.centerX + bed.lengthX / 2 - 0.12, h + 0.015, bed.centerZ + dz),
        0.014,
        mats.hdpePipe
      );
      bedGroup.add(lateral);
    });

    // Subtle moisture highlight strip when drip is active
    const dripStrip = new THREE.Mesh(
      new THREE.BoxGeometry(bed.lengthX - 0.3, 0.008, 0.92),
      mats.dripActiveGlow
    );
    dripStrip.position.set(bed.centerX, h + 0.006, bed.centerZ);
    dripStrip.visible = false;
    bedGroup.add(dripStrip);
    dripLineHighlights.push(dripStrip);

    // Populate instanced crops per bed variety
    const xStart = bed.centerX - bed.lengthX / 2 + 0.5;
    const xSpan = bed.lengthX - 1.0;

    if (bIdx === 0) {
      // Z1: Leafy Greens (4 rows × 32 plants)
      let i = 0;
      for (let row = 0; row < 4; row++) {
        const rz = bed.centerZ - 0.45 + row * 0.3;
        for (let col = 0; col < 32; col++) {
          const rx = xStart + (col / 31) * xSpan + (nextRng() - 0.5) * 0.06;
          const sc = 0.85 + nextRng() * 0.3;
          _dummy.position.set(rx, h + 0.1 * sc, rz + (nextRng() - 0.5) * 0.04);
          _dummy.rotation.set(0, nextRng() * Math.PI * 2, 0);
          _dummy.scale.set(sc * 1.1, sc * 0.72, sc * 1.1);
          _dummy.updateMatrix();
          leafyMesh.setMatrixAt(i, _dummy.matrix);
          colorTmp.setHSL(0.32 + (nextRng() - 0.5) * 0.04, 0.54, 0.34 + nextRng() * 0.1);
          leafyMesh.setColorAt(i, colorTmp);
          i++;
        }
      }
    } else if (bIdx === 1) {
      // Z2: Staked Dwarf Tomato & Pepper (2 rows × 32)
      let i = 0;
      for (let row = 0; row < 2; row++) {
        const rz = bed.centerZ + (row === 0 ? -0.34 : 0.34);
        for (let col = 0; col < 32; col++) {
          const rx = xStart + (col / 31) * xSpan + (nextRng() - 0.5) * 0.08;
          const sc = 0.88 + nextRng() * 0.28;
          _dummy.position.set(rx, h + 0.25 * sc, rz);
          _dummy.rotation.set(0, nextRng() * Math.PI * 2, 0);
          _dummy.scale.set(sc, sc * 1.35, sc);
          _dummy.updateMatrix();
          tomatoBushMesh.setMatrixAt(i, _dummy.matrix);
          colorTmp.setHSL(0.30 + (nextRng() - 0.5) * 0.03, 0.5, 0.28 + nextRng() * 0.08);
          tomatoBushMesh.setColorAt(i, colorTmp);

          // Bamboo/wood stake
          _dummy.position.set(rx + 0.04, h + 0.38, rz - 0.04);
          _dummy.rotation.set(0, 0, 0);
          _dummy.scale.setScalar(1);
          _dummy.updateMatrix();
          tomatoStakeMesh.setMatrixAt(i, _dummy.matrix);

          // 2 fruits per plant
          for (let f = 0; f < 2; f++) {
            _dummy.position.set(
              rx + (f === 0 ? 0.12 : -0.11),
              h + 0.22 + f * 0.11,
              rz + (f === 0 ? 0.09 : -0.08)
            );
            _dummy.scale.setScalar(0.85 + nextRng() * 0.3);
            _dummy.updateMatrix();
            tomatoFruitMesh.setMatrixAt(i * 2 + f, _dummy.matrix);
          }
          i++;
        }
      }
    } else if (bIdx === 2) {
      // Z3: Bush Beans / Legumes (4 rows × 28)
      let i = 0;
      for (let row = 0; row < 4; row++) {
        const rz = bed.centerZ - 0.44 + row * 0.29;
        for (let col = 0; col < 28; col++) {
          const rx = xStart + (col / 27) * xSpan + (nextRng() - 0.5) * 0.06;
          const sc = 0.85 + nextRng() * 0.3;
          _dummy.position.set(rx, h + 0.16 * sc, rz);
          _dummy.rotation.set(0, nextRng() * Math.PI * 2, 0);
          _dummy.scale.set(sc * 1.05, sc, sc * 1.05);
          _dummy.updateMatrix();
          legumeMesh.setMatrixAt(i, _dummy.matrix);
          colorTmp.setHSL(0.27 + (nextRng() - 0.5) * 0.04, 0.56, 0.32 + nextRng() * 0.09);
          legumeMesh.setColorAt(i, colorTmp);
          i++;
        }
      }
    } else {
      // Z4: Root Crops & Marigold Intercrop (4 rows × 35)
      let i = 0;
      for (let row = 0; row < 4; row++) {
        const rz = bed.centerZ - 0.45 + row * 0.3;
        for (let col = 0; col < 35; col++) {
          const rx = xStart + (col / 34) * xSpan + (nextRng() - 0.5) * 0.05;
          const sc = 0.85 + nextRng() * 0.32;
          _dummy.position.set(rx, h + 0.13 * sc, rz);
          _dummy.rotation.set(0, nextRng() * Math.PI * 2, 0);
          _dummy.scale.set(sc, sc, sc);
          _dummy.updateMatrix();
          carrotTopMesh.setMatrixAt(i, _dummy.matrix);
          // Every 7th plant is a golden companion marigold
          if ((col + row) % 7 === 0) {
            colorTmp.setHSL(0.11, 0.85, 0.5);
          } else {
            colorTmp.setHSL(0.34 + (nextRng() - 0.5) * 0.03, 0.52, 0.34 + nextRng() * 0.08);
          }
          carrotTopMesh.setColorAt(i, colorTmp);
          i++;
        }
      }
    }
  });

  for (const m of [
    leafyMesh,
    tomatoBushMesh,
    tomatoStakeMesh,
    tomatoFruitMesh,
    legumeMesh,
    carrotTopMesh,
  ]) {
    m.castShadow = true;
    m.receiveShadow = true;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    cropBedsGroup.add(m);
  }

  // South Native Pollinator Biodiversity Strip
  const poll = FARM_LAYOUT.pollinatorStrip;
  const pollBed = new THREE.Mesh(
    new THREE.BoxGeometry(poll.lengthX, 0.16, poll.widthZ),
    mats.mulchedSoil
  );
  pollBed.position.set(poll.centerX, 0.08, poll.centerZ);
  pollBed.receiveShadow = true;
  cropBedsGroup.add(pollBed);

  const flowerCount = 96;
  const flowerMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.13, 0),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72 }),
    flowerCount
  );
  const pollPalette = [0xf59e0b, 0xec4899, 0xa855f7, 0x22c55e, 0xfbbf24];
  for (let i = 0; i < flowerCount; i++) {
    const fx = poll.centerX - poll.lengthX / 2 + 0.4 + (i / (flowerCount - 1)) * (poll.lengthX - 0.8);
    const fz = poll.centerZ + (nextRng() - 0.5) * 0.56;
    const sc = 0.7 + nextRng() * 0.65;
    _dummy.position.set(fx, 0.22 + sc * 0.08, fz);
    _dummy.scale.set(sc, sc * 1.1, sc);
    _dummy.rotation.set(0, nextRng() * Math.PI, 0);
    _dummy.updateMatrix();
    flowerMesh.setMatrixAt(i, _dummy.matrix);
    colorTmp.setHex(pollPalette[i % pollPalette.length]);
    flowerMesh.setColorAt(i, colorTmp);
  }
  flowerMesh.instanceMatrix.needsUpdate = true;
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
  cropBedsGroup.add(flowerMesh);

  // =========================================================================
  // 3. ECORAIL AQUAMOTION — 11 NAMED SUB-ASSEMBLIES (EXPLODABLE)
  // =========================================================================
  const ecoRailRoot = new THREE.Group();
  ecoRailRoot.name = 'EcoFarmX_EcoRail_AquaMotion';
  exportRoot.add(ecoRailRoot);

  const er = FARM_LAYOUT.ecoRail;

  // ER-01: 6 Reinforced Outer Support Columns + Precast Concrete Piers
  const er01Columns = new THREE.Group();
  er01Columns.name = 'ER01_SupportColumns';
  tagComponent(er01Columns, 'ER01_SupportColumns');
  ecoRailRoot.add(er01Columns);

  // ER-11: Mounting Hardware, Baseplates, Gussets & West Home Dock
  const er11Hardware = new THREE.Group();
  er11Hardware.name = 'ER11_MountingHardware';
  tagComponent(er11Hardware, 'ER11_MountingHardware');
  ecoRailRoot.add(er11Hardware);

  for (const cx of er.columnXs) {
    for (const cz of [er.northRailZ, er.southRailZ]) {
      // Concrete footing pier grounded at Y=0
      const pier = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.44), mats.concrete);
      pier.position.set(cx, 0.12, cz);
      pier.castShadow = true;
      pier.receiveShadow = true;
      er01Columns.add(pier);

      // SHS 100×100 galvanized steel column
      const colH = er.railElevationY - 0.24;
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.11, colH, 0.11), mats.galvSteel);
      col.position.set(cx, 0.24 + colH / 2, cz);
      col.castShadow = true;
      col.receiveShadow = true;
      er01Columns.add(col);

      // Steel anchor baseplate & diagonal knee-brace gussets (in ER-11)
      const baseplate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.025, 0.26), mats.stainless);
      baseplate.position.set(cx, 0.252, cz);
      er11Hardware.add(baseplate);

      const capPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.03, 0.22), mats.stainless);
      capPlate.position.set(cx, er.railElevationY - 0.04, cz);
      er11Hardware.add(capPlate);

      // Diagonal brace along rail direction
      const dirSign = cx === -9 ? 1 : cx === 9 ? -1 : 1;
      const brace = createPipeSegment(
        new THREE.Vector3(cx, er.railElevationY - 0.48, cz),
        new THREE.Vector3(cx + dirSign * 0.45, er.railElevationY - 0.05, cz),
        0.024,
        mats.galvSteel
      );
      er11Hardware.add(brace);
    }
  }

  // West Service Home Dock Frame at X = -8.9
  const dockBar = createPipeSegment(
    new THREE.Vector3(-8.95, 2.55, er.northRailZ),
    new THREE.Vector3(-8.95, 2.55, er.southRailZ),
    0.035,
    mats.safetyYellow
  );
  er11Hardware.add(dockBar);

  registerExplode('ecorail', er01Columns, [0, -0.55, 0]);
  registerExplode('ecorail', er11Hardware, [-1.35, -0.25, 0]);

  // ER-02: Parallel Overhead Guide Rails + End Bumpers
  const er02Rails = new THREE.Group();
  er02Rails.name = 'ER02_SideRails';
  tagComponent(er02Rails, 'ER02_SideRails');
  ecoRailRoot.add(er02Rails);

  for (const rz of [er.northRailZ, er.southRailZ]) {
    // Main galvanized C-channel web + top/bottom flanges
    const railBeam = new THREE.Mesh(
      new THREE.BoxGeometry(er.railSpanX, 0.13, 0.085),
      mats.galvSteel
    );
    railBeam.position.set(0, er.railElevationY, rz);
    railBeam.castShadow = true;
    railBeam.receiveShadow = true;
    er02Rails.add(railBeam);

    // Machined stainless wear strip on top
    const wearStrip = new THREE.Mesh(
      new THREE.BoxGeometry(er.railSpanX, 0.018, 0.055),
      mats.stainless
    );
    wearStrip.position.set(0, er.railElevationY + 0.072, rz);
    er02Rails.add(wearStrip);

    // End bumpers at West & East limits
    for (const bx of [er.railMinX + 0.08, er.railMaxX - 0.08]) {
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.18, 0.12), mats.safetyYellow);
      bumper.position.set(bx, er.railElevationY + 0.14, rz);
      er02Rails.add(bumper);
    }
  }
  registerExplode('ecorail', er02Rails, [0, 0.72, 0]);

  // ER-08: Flexible Supply Hose & Cable Drag-Chain Guide Trough along North Rail
  const er08Hose = new THREE.Group();
  er08Hose.name = 'ER08_FlexibleHose';
  tagComponent(er08Hose, 'ER08_FlexibleHose');
  ecoRailRoot.add(er08Hose);

  // Fixed cable/hose trough alongside North Rail
  const trough = new THREE.Mesh(
    new THREE.BoxGeometry(er.railSpanX - 0.6, 0.08, 0.14),
    mats.darkSteel
  );
  trough.position.set(0, er.railElevationY + 0.02, er.northRailZ - 0.16);
  er08Hose.add(trough);

  // Vertical supply riser from filtration/pump line up to North rail midpoint
  er08Hose.add(
    createPipeSegment(
      new THREE.Vector3(-3.6, 0.25, -5.2),
      new THREE.Vector3(-3.6, 0.25, er.northRailZ - 0.22),
      0.024,
      mats.hdpePipe
    ),
    createPipeSegment(
      new THREE.Vector3(-3.6, 0.25, er.northRailZ - 0.22),
      new THREE.Vector3(-3.6, er.railElevationY + 0.06, er.northRailZ - 0.22),
      0.022,
      mats.hdpePipe
    )
  );

  // Dynamic moving hose segment stretched between feed midpoint (-3.6) and moving gantry X
  const dragChainDynamicBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.0, 0.055, 0.075),
    mats.hdpePipe
  );
  dragChainDynamicBar.position.set(-6.0, er.railElevationY + 0.085, er.northRailZ - 0.16);
  er08Hose.add(dragChainDynamicBar);

  registerExplode('ecorail', er08Hose, [0, 1.15, -1.65]);

  // Moving Gantry Assembly (translates along X from homeDockX to workMaxX)
  const gantryMovingGroup = new THREE.Group();
  gantryMovingGroup.name = 'EcoRail_MovingBridge_Root';
  gantryMovingGroup.position.set(er.homeDockX, 0, 0);
  ecoRailRoot.add(gantryMovingGroup);

  // ER-03: Motorized End-Truck Carriages (North & South bogies)
  const er03Carriage = new THREE.Group();
  er03Carriage.name = 'ER03_MovingCarriage';
  tagComponent(er03Carriage, 'ER03_MovingCarriage');
  gantryMovingGroup.add(er03Carriage);

  const wheelGeo = new THREE.CylinderGeometry(0.075, 0.075, 0.065, 14);
  for (const rz of [er.northRailZ, er.southRailZ]) {
    const bogieFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.16, 0.24), mats.carriageTeal);
    bogieFrame.position.set(0, er.railElevationY + 0.19, rz);
    bogieFrame.castShadow = true;
    er03Carriage.add(bogieFrame);

    for (const wx of [-0.42, 0.42]) {
      const wheel = new THREE.Mesh(wheelGeo, mats.darkSteel);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(wx, er.railElevationY + 0.135, rz);
      er03Carriage.add(wheel);

      // Under-rail anti-derail safety roller
      const safetyRoller = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.032, 0.08, 10),
        mats.safetyYellow
      );
      safetyRoller.rotation.x = Math.PI / 2;
      safetyRoller.position.set(wx, er.railElevationY - 0.09, rz);
      er03Carriage.add(safetyRoller);
    }
  }
  registerExplode('ecorail', er03Carriage, [0, 1.45, 0]);

  // ER-04: Lightweight Aluminum Warren-Truss Crossbeam
  const er04Truss = new THREE.Group();
  er04Truss.name = 'ER04_CrossbeamTruss';
  tagComponent(er04Truss, 'ER04_CrossbeamTruss');
  gantryMovingGroup.add(er04Truss);

  const trussMidZ = (er.northRailZ + er.southRailZ) / 2;
  const trussLen = er.bridgeSpanZ + 0.2;
  const chordYLow = er.railElevationY + 0.24;
  const chordYHigh = er.railElevationY + 0.56;

  // Dual lower chords + single upper apex chord (triangular aluminum space-truss)
  for (const dx of [-0.15, 0.15]) {
    const lowChord = new THREE.Mesh(
      new THREE.BoxGeometry(0.048, 0.048, trussLen),
      mats.anodizedAlum
    );
    lowChord.position.set(dx, chordYLow, trussMidZ);
    lowChord.castShadow = true;
    er04Truss.add(lowChord);
  }
  const topChord = new THREE.Mesh(
    new THREE.BoxGeometry(0.056, 0.056, trussLen),
    mats.anodizedAlum
  );
  topChord.position.set(0, chordYHigh, trussMidZ);
  topChord.castShadow = true;
  er04Truss.add(topChord);

  // Diagonal Warren web struts
  const bays = 12;
  const bayLen = trussLen / bays;
  for (let b = 0; b < bays; b++) {
    const z0 = er.northRailZ - 0.1 + b * bayLen;
    const zMid = z0 + bayLen * 0.5;
    const z1 = z0 + bayLen;
    for (const dx of [-0.15, 0.15]) {
      er04Truss.add(
        createPipeSegment(
          new THREE.Vector3(dx, chordYLow, z0),
          new THREE.Vector3(0, chordYHigh, zMid),
          0.015,
          mats.anodizedAlum
        ),
        createPipeSegment(
          new THREE.Vector3(0, chordYHigh, zMid),
          new THREE.Vector3(dx, chordYLow, z1),
          0.015,
          mats.anodizedAlum
        )
      );
    }
    // Bottom cross-tie
    er04Truss.add(
      createPipeSegment(
        new THREE.Vector3(-0.15, chordYLow, z0),
        new THREE.Vector3(0.15, chordYLow, z0),
        0.014,
        mats.anodizedAlum
      )
    );
  }
  registerExplode('ecorail', er04Truss, [0, 2.38, 0]);

  // ER-05: 24 V DC Brushless Drive Motor, Gearbox & Shaft
  const er05Motor = new THREE.Group();
  er05Motor.name = 'ER05_MotorAssembly';
  tagComponent(er05Motor, 'ER05_MotorAssembly');
  gantryMovingGroup.add(er05Motor);

  const motorHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.34, 16),
    mats.darkSteel
  );
  motorHousing.rotation.z = Math.PI / 2;
  motorHousing.position.set(-0.28, er.railElevationY + 0.38, er.northRailZ);
  motorHousing.castShadow = true;
  const gearbox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.2), mats.anodizedAlum);
  gearbox.position.set(-0.04, er.railElevationY + 0.38, er.northRailZ);
  const encoderCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.065, 0.065, 0.08, 12),
    mats.carriageTeal
  );
  encoderCap.rotation.z = Math.PI / 2;
  encoderCap.position.set(-0.48, er.railElevationY + 0.38, er.northRailZ);
  // Synchronizing torque tube across bridge to South bogie
  const syncShaft = createPipeSegment(
    new THREE.Vector3(0.0, er.railElevationY + 0.31, er.northRailZ),
    new THREE.Vector3(0.0, er.railElevationY + 0.31, er.southRailZ),
    0.018,
    mats.stainless
  );
  er05Motor.add(motorHousing, gearbox, encoderCap, syncShaft);
  registerExplode('ecorail', er05Motor, [-1.15, 2.15, -1.25]);

  // ER-06: Modular Stainless Irrigation Manifold suspended under truss
  const er06Manifold = new THREE.Group();
  er06Manifold.name = 'ER06_IrrigationManifold';
  tagComponent(er06Manifold, 'ER06_IrrigationManifold');
  gantryMovingGroup.add(er06Manifold);

  const manifoldY = er.railElevationY + 0.04;
  const manifoldPipe = createPipeSegment(
    new THREE.Vector3(0, manifoldY, er.northRailZ + 0.1),
    new THREE.Vector3(0, manifoldY, 4.4),
    0.028,
    mats.stainless
  );
  er06Manifold.add(manifoldPipe);

  // Quick-disconnect tri-clamp collars
  for (const cz of [-2.8, -0.8, 1.2, 3.2]) {
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.044, 0.044, 0.04, 12),
      mats.brass
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, manifoldY, cz);
    er06Manifold.add(collar);
  }
  registerExplode('ecorail', er06Manifold, [0, 0.28, 0]);

  // ER-07: 4 Targeted Solenoid Micro-Sprinkler Outlets (over Beds Z1–Z4)
  const er07Outlets = new THREE.Group();
  er07Outlets.name = 'ER07_WaterOutlets';
  tagComponent(er07Outlets, 'ER07_WaterOutlets');
  gantryMovingGroup.add(er07Outlets);

  const nozzleSprays: THREE.InstancedMesh[] = [];
  const dropGeo = new THREE.SphereGeometry(0.022, 6, 6);
  const dropMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.75,
    transparent: true,
    opacity: 0.85,
    roughness: 0.15,
  });

  FARM_LAYOUT.beds.forEach((bed, idx) => {
    // 24 V NC Solenoid block
    const solBlock = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), mats.brass);
    solBlock.position.set(0, manifoldY - 0.08, bed.centerZ);
    const solCoil = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.085), mats.darkSteel);
    solCoil.position.set(0.08, manifoldY - 0.08, bed.centerZ);

    // Anti-drip drop stem & twin fan micro-nozzle bar
    const dropStem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.24, 8),
      mats.stainless
    );
    dropStem.position.set(0, manifoldY - 0.22, bed.centerZ);
    const subBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.82, 8), mats.stainless);
    subBar.rotation.x = Math.PI / 2;
    subBar.position.set(0, manifoldY - 0.34, bed.centerZ);

    for (const ndz of [-0.34, 0, 0.34]) {
      const nozzleTip = new THREE.Mesh(
        new THREE.ConeGeometry(0.026, 0.055, 8),
        mats.carriageTeal
      );
      nozzleTip.rotation.x = Math.PI;
      nozzleTip.position.set(0, manifoldY - 0.37, bed.centerZ + ndz);
      er07Outlets.add(nozzleTip);
    }
    er07Outlets.add(solBlock, solCoil, dropStem, subBar);

    // Animated water micro-spray droplets for this zone (child of gantryMovingGroup so it tracks X)
    const sprayInst = new THREE.InstancedMesh(dropGeo, dropMat, 36);
    sprayInst.name = `EcoRail_Spray_Z${idx + 1}`;
    sprayInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    sprayInst.visible = false;
    gantryMovingGroup.add(sprayInst);
    nozzleSprays.push(sprayInst);
  });
  registerExplode('ecorail', er07Outlets, [0, -0.78, 0]);

  // ER-09: Onboard Gantry Flow, Pressure & Clearance Sensor Pod
  const er09Sensors = new THREE.Group();
  er09Sensors.name = 'ER09_GantrySensors';
  tagComponent(er09Sensors, 'ER09_GantrySensors');
  gantryMovingGroup.add(er09Sensors);

  const sensorPod = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.28), mats.ip65Grey);
  sensorPod.position.set(0.18, chordYHigh + 0.04, trussMidZ);
  const ultrasonicEye1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.04, 12),
    mats.safetyYellow
  );
  ultrasonicEye1.rotation.z = Math.PI / 2;
  ultrasonicEye1.position.set(0.31, chordYHigh + 0.04, trussMidZ - 0.06);
  const ultrasonicEye2 = ultrasonicEye1.clone();
  ultrasonicEye2.position.z = trussMidZ + 0.06;
  er09Sensors.add(sensorPod, ultrasonicEye1, ultrasonicEye2);
  registerExplode('ecorail', er09Sensors, [1.25, 2.05, 0.0]);

  // ER-10: IP65 Carriage Electrical & Solenoid Relay Enclosure
  const er10Enclosure = new THREE.Group();
  er10Enclosure.name = 'ER10_ElectricalEnclosure';
  tagComponent(er10Enclosure, 'ER10_ElectricalEnclosure');
  gantryMovingGroup.add(er10Enclosure);

  const carriageBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.2), mats.ip65Grey);
  carriageBox.position.set(0.32, er.railElevationY + 0.44, er.northRailZ + 0.16);
  carriageBox.castShadow = true;
  const cautionStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.05, 0.01),
    mats.safetyYellow
  );
  cautionStripe.position.set(0.32, er.railElevationY + 0.52, er.northRailZ + 0.265);
  er10Enclosure.add(carriageBox, cautionStripe);
  registerExplode('ecorail', er10Enclosure, [1.35, 1.95, -1.15]);

  // =========================================================================
  // 4. SOLAR-POWERED WATER MANAGEMENT STATION (8 EXPLODABLE SUB-ASSEMBLIES)
  // =========================================================================
  const solarWaterRoot = new THREE.Group();
  solarWaterRoot.name = 'EcoFarmX_Solar_Water_Station';
  exportRoot.add(solarWaterRoot);

  const sw = FARM_LAYOUT.solarWater;

  // SW-01: Tilted 6-Panel Monocrystalline Solar PV Canopy (North Utility Strip)
  const sw01Solar = new THREE.Group();
  sw01Solar.name = 'SW01_SolarPVArray';
  tagComponent(sw01Solar, 'SW01_SolarPVArray');
  solarWaterRoot.add(sw01Solar);

  // 4 galvanized canopy legs
  const legXs = [sw.canopyCenterX - 3.2, sw.canopyCenterX + 3.2];
  const legZs = [
    { z: sw.canopyCenterZ - 1.15, h: 3.18 },
    { z: sw.canopyCenterZ + 1.15, h: 2.55 },
  ];
  for (const lx of legXs) {
    for (const lz of legZs) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, lz.h, 0.1), mats.galvSteel);
      post.position.set(lx, lz.h / 2, lz.z);
      post.castShadow = true;
      const footing = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.3), mats.concrete);
      footing.position.set(lx, 0.07, lz.z);
      sw01Solar.add(post, footing);
    }
  }

  // Tilted PV rack & 6 panels (15° South tilt = +0.26 rad around X)
  const pvRack = new THREE.Group();
  pvRack.position.set(sw.canopyCenterX, 2.9, sw.canopyCenterZ);
  pvRack.rotation.x = 0.26;
  sw01Solar.add(pvRack);

  const rackFrame = new THREE.Mesh(
    new THREE.BoxGeometry(sw.canopyWidthX + 0.12, 0.06, sw.canopyDepthZ + 0.08),
    mats.anodizedAlum
  );
  rackFrame.position.y = -0.04;
  rackFrame.castShadow = true;
  pvRack.add(rackFrame);

  const panelW = (sw.canopyWidthX - 0.3) / 6;
  for (let p = 0; p < 6; p++) {
    const px = -sw.canopyWidthX / 2 + 0.15 + panelW / 2 + p * (panelW + 0.01);
    const panel = new THREE.Mesh(
      new THREE.BoxGeometry(panelW - 0.03, 0.04, sw.canopyDepthZ - 0.06),
      mats.solarPanel
    );
    panel.position.set(px, 0.015, 0);
    panel.castShadow = true;
    panel.receiveShadow = true;
    pvRack.add(panel);
  }
  registerExplode('solarWater', sw01Solar, [0, 2.25, -0.5]);

  // SW-02: Catchment Roof Gutter & Leaf Screen along South eave
  const sw02Gutter = new THREE.Group();
  sw02Gutter.name = 'SW02_RainCatchmentGutter';
  tagComponent(sw02Gutter, 'SW02_RainCatchmentGutter');
  solarWaterRoot.add(sw02Gutter);

  const eaveZ = sw.canopyCenterZ + 1.38;
  const eaveY = 2.52;
  const gutter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.085, sw.canopyWidthX + 0.2, 12, 1, false, 0, Math.PI),
    mats.galvSteel
  );
  gutter.rotation.z = Math.PI / 2;
  gutter.rotation.x = Math.PI;
  gutter.position.set(sw.canopyCenterX, eaveY, eaveZ);
  const leafScreen = new THREE.Mesh(
    new THREE.BoxGeometry(sw.canopyWidthX + 0.16, 0.015, 0.15),
    mats.stainless
  );
  leafScreen.position.set(sw.canopyCenterX, eaveY + 0.02, eaveZ);
  // Downspout run into First-Flush Diverter
  const downspout = createPipeSegment(
    new THREE.Vector3(sw.firstFlushPos[0], eaveY - 0.05, eaveZ),
    new THREE.Vector3(sw.firstFlushPos[0], 1.65, sw.firstFlushPos[2]),
    0.055,
    mats.pvcPipe
  );
  sw02Gutter.add(gutter, leafScreen, downspout);
  registerExplode('solarWater', sw02Gutter, [0, 1.35, 0.95]);

  // SW-03: First-Flush Rainwater Diverter Chamber
  const sw03FirstFlush = new THREE.Group();
  sw03FirstFlush.name = 'SW03_FirstFlushDiverter';
  tagComponent(sw03FirstFlush, 'SW03_FirstFlushDiverter');
  solarWaterRoot.add(sw03FirstFlush);

  const ffPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 1.68, 16),
    mats.pvcPipe
  );
  ffPipe.position.set(sw.firstFlushPos[0], 0.84, sw.firstFlushPos[2]);
  ffPipe.castShadow = true;
  const ffCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.125, 0.125, 0.08, 16),
    mats.carriageTeal
  );
  ffCap.position.set(sw.firstFlushPos[0], 0.08, sw.firstFlushPos[2]);
  // Clean-water branch pipe into Cistern
  const ffToCistern = createPipeSegment(
    new THREE.Vector3(sw.firstFlushPos[0], 1.55, sw.firstFlushPos[2]),
    new THREE.Vector3(sw.cisternPos[0] + 0.8, 1.85, sw.cisternPos[2]),
    0.048,
    mats.pvcPipe
  );
  sw03FirstFlush.add(ffPipe, ffCap, ffToCistern);
  registerExplode('solarWater', sw03FirstFlush, [-0.55, 0.9, 1.45]);

  // SW-04: 6,900 L Opaque Food-Grade Rainwater Storage Cistern
  const sw04Cistern = new THREE.Group();
  sw04Cistern.name = 'SW04_RainwaterCistern';
  tagComponent(sw04Cistern, 'SW04_RainwaterCistern');
  solarWaterRoot.add(sw04Cistern);

  const cisternPad = new THREE.Mesh(
    new THREE.CylinderGeometry(1.18, 1.2, 0.12, 24),
    mats.concrete
  );
  cisternPad.position.set(sw.cisternPos[0], 0.06, sw.cisternPos[2]);
  const cisternBody = new THREE.Mesh(
    new THREE.CylinderGeometry(1.04, 1.06, 1.92, 24),
    mats.hdpeTankDark
  );
  cisternBody.position.set(sw.cisternPos[0], 0.12 + 0.96, sw.cisternPos[2]);
  cisternBody.castShadow = true;
  cisternBody.receiveShadow = true;
  sw04Cistern.add(cisternPad, cisternBody);

  // Structural HDPE ribs
  for (const ry of [0.55, 1.05, 1.55]) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(1.055, 0.025, 8, 28),
      mats.hdpeTankDark
    );
    rib.rotation.x = Math.PI / 2;
    rib.position.set(sw.cisternPos[0], ry, sw.cisternPos[2]);
    sw04Cistern.add(rib);
  }
  const cisternLid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.12, 16),
    mats.darkSteel
  );
  cisternLid.position.set(sw.cisternPos[0], 2.08, sw.cisternPos[2]);
  sw04Cistern.add(cisternLid);
  registerExplode('solarWater', sw04Cistern, [-1.7, 0.45, 0]);

  // SW-05: Dual-Stage Filtration Skid (80-Mesh Spin-Down + 120-Mesh Disc Filter)
  const sw05Filters = new THREE.Group();
  sw05Filters.name = 'SW05_DualFiltrationSkid';
  tagComponent(sw05Filters, 'SW05_DualFiltrationSkid');
  solarWaterRoot.add(sw05Filters);

  const [fx, , fz] = sw.filterSkidPos;
  const skidPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.14, 0.95), mats.concrete);
  skidPlinth.position.set(fx, 0.07, fz);
  skidPlinth.receiveShadow = true;

  // Stage 1: Spin-down sediment filter
  const spinFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.07, 0.56, 16),
    mats.polycarbonate
  );
  spinFilter.position.set(fx - 0.45, 0.62, fz);
  const spinCap = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.12, 16), mats.darkSteel);
  spinCap.position.set(fx - 0.45, 0.94, fz);

  // Stage 2: 120-Mesh Disc Irrigation Filter
  const discFilter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.13, 0.52, 16),
    mats.carriageTeal
  );
  discFilter.position.set(fx + 0.05, 0.68, fz);
  discFilter.castShadow = true;

  // Connecting manifold from Cistern → Spin-Down → Disc Filter
  const pipeCisternToSkid = createPipeSegment(
    new THREE.Vector3(sw.cisternPos[0] + 1.0, 0.35, sw.cisternPos[2]),
    new THREE.Vector3(fx - 0.45, 0.94, fz),
    0.036,
    mats.hdpePipe
  );
  const pipeSpinToDisc = createPipeSegment(
    new THREE.Vector3(fx - 0.45, 0.94, fz),
    new THREE.Vector3(fx + 0.05, 0.9, fz),
    0.032,
    mats.hdpePipe
  );
  sw05Filters.add(skidPlinth, spinFilter, spinCap, discFilter, pipeCisternToSkid, pipeSpinToDisc);
  registerExplode('solarWater', sw05Filters, [0, 0.65, 1.65]);

  // SW-06: 24 V Brushless DC Solar Water Pump
  const sw06Pump = new THREE.Group();
  sw06Pump.name = 'SW06_SolarPumpUnit';
  tagComponent(sw06Pump, 'SW06_SolarPumpUnit');
  solarWaterRoot.add(sw06Pump);

  const pumpX = fx + 0.52;
  const pumpBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.3), mats.darkSteel);
  pumpBase.position.set(pumpX, 0.18, fz);
  const pumpMotor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 0.34, 16),
    mats.carriageTeal
  );
  pumpMotor.rotation.z = Math.PI / 2;
  pumpMotor.position.set(pumpX - 0.04, 0.34, fz);
  pumpMotor.castShadow = true;
  const pumpVolute = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.12, 16),
    mats.stainless
  );
  pumpVolute.rotation.z = Math.PI / 2;
  pumpVolute.position.set(pumpX + 0.18, 0.34, fz);

  // Riser pipe from pump to Elevated Gravity Buffer Tank
  const pumpToGravity = createPipeSegment(
    new THREE.Vector3(pumpX + 0.18, 0.45, fz),
    new THREE.Vector3(sw.gravityTankPos[0] - 0.45, 3.85, sw.gravityTankPos[2]),
    0.03,
    mats.hdpePipe
  );
  sw06Pump.add(pumpBase, pumpMotor, pumpVolute, pumpToGravity);
  registerExplode('solarWater', sw06Pump, [0.65, 1.25, 1.35]);

  // SW-07: Elevated 2,000 L Gravity Drip Buffer Tank on Braced Steel Tower
  const sw07Gravity = new THREE.Group();
  sw07Gravity.name = 'SW07_ElevatedGravityTank';
  tagComponent(sw07Gravity, 'SW07_ElevatedGravityTank');
  solarWaterRoot.add(sw07Gravity);

  const [gx, , gz] = sw.gravityTankPos;
  const towerH = 2.55;
  const legOff = 0.68;
  for (const dx of [-legOff, legOff]) {
    for (const dz of [-legOff, legOff]) {
      const tLeg = new THREE.Mesh(new THREE.BoxGeometry(0.085, towerH, 0.085), mats.galvSteel);
      tLeg.position.set(gx + dx, towerH / 2, gz + dz);
      tLeg.castShadow = true;
      sw07Gravity.add(tLeg);
    }
  }
  // Cross-bracing on tower faces
  sw07Gravity.add(
    createPipeSegment(
      new THREE.Vector3(gx - legOff, 0.2, gz + legOff),
      new THREE.Vector3(gx + legOff, towerH - 0.1, gz + legOff),
      0.02,
      mats.galvSteel
    ),
    createPipeSegment(
      new THREE.Vector3(gx + legOff, 0.2, gz + legOff),
      new THREE.Vector3(gx - legOff, towerH - 0.1, gz + legOff),
      0.02,
      mats.galvSteel
    ),
    createPipeSegment(
      new THREE.Vector3(gx - legOff, 0.2, gz - legOff),
      new THREE.Vector3(gx + legOff, towerH - 0.1, gz - legOff),
      0.02,
      mats.galvSteel
    )
  );
  // Tower platform deck
  const platform = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.56), mats.galvSteel);
  platform.position.set(gx, towerH, gz);
  platform.castShadow = true;
  // 2,000 L HDPE Buffer Tank
  const gravTank = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.7, 1.45, 22),
    mats.hdpeTankBlue
  );
  gravTank.position.set(gx, towerH + 0.04 + 0.725, gz);
  gravTank.castShadow = true;
  gravTank.receiveShadow = true;
  // Downcomer pipe from Gravity Tank to Drip Header
  const downcomer = createPipeSegment(
    new THREE.Vector3(gx, towerH, gz + 0.4),
    new THREE.Vector3(gx, 0.18, -5.6),
    0.036,
    mats.hdpePipe
  );
  sw07Gravity.add(platform, gravTank, downcomer);
  registerExplode('solarWater', sw07Gravity, [1.85, 1.45, 0]);

  // SW-08: Shaded MPPT Charge Controller & LiFePO4 Battery Cabinet
  const sw08Battery = new THREE.Group();
  sw08Battery.name = 'SW08_BatteryMPPTCabinet';
  tagComponent(sw08Battery, 'SW08_BatteryMPPTCabinet');
  solarWaterRoot.add(sw08Battery);

  const [bx, , bz] = sw.batteryCabinetPos;
  const batPlinth = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 0.68), mats.concrete);
  batPlinth.position.set(bx, 0.06, bz);
  const batBody = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.32, 0.56), mats.ip65Grey);
  batBody.position.set(bx, 0.12 + 0.66, bz);
  batBody.castShadow = true;
  const batStripe = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.02), mats.safetyYellow);
  batStripe.position.set(bx, 1.18, bz + 0.285);
  const mpptSink = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.06), mats.carriageTeal);
  mpptSink.position.set(bx - 0.2, 0.82, bz + 0.29);
  const breakerBar = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.18, 0.05), mats.darkSteel);
  breakerBar.position.set(bx + 0.22, 0.85, bz + 0.29);
  sw08Battery.add(batPlinth, batBody, batStripe, mpptSink, breakerBar);
  registerExplode('solarWater', sw08Battery, [0.85, 0.55, -1.45]);

  // SW-09: Covered Drainage Recovery Sump (Testing Required)
  const sw09Sump = new THREE.Group();
  sw09Sump.name = 'SW09_DrainageSump';
  tagComponent(sw09Sump, 'SW09_DrainageSump');
  solarWaterRoot.add(sw09Sump);

  const [sx, , sz] = sw.drainageSumpPos;
  const sumpRim = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 1.18), mats.concrete);
  sumpRim.position.set(sx, 0.11, sz);
  const sumpLid = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 1.02), mats.darkSteel);
  sumpLid.position.set(sx, 0.23, sz);
  const sumpCaution = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.02, 0.14), mats.safetyYellow);
  sumpCaution.position.set(sx, 0.265, sz + 0.36);
  sw09Sump.add(sumpRim, sumpLid, sumpCaution);

  // =========================================================================
  // 5. CENTRAL IP65 SMART CONTROLLER PEDESTAL (CT-01)
  // =========================================================================
  const controllerGroup = new THREE.Group();
  controllerGroup.name = 'EcoFarmX_Smart_Controller';
  tagComponent(controllerGroup, 'Smart_Controller');
  exportRoot.add(controllerGroup);

  const [cx, , cz] = FARM_LAYOUT.controllerPos;
  const ctrlPedestal = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.95, 0.34), mats.darkSteel);
  ctrlPedestal.position.set(cx, 0.475, cz);
  ctrlPedestal.castShadow = true;

  const ctrlCabinet = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.42), mats.ip65Grey);
  ctrlCabinet.position.set(cx, 1.24, cz);
  ctrlCabinet.castShadow = true;

  // Protective rain/sun shade hood
  const ctrlHood = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.56), mats.carriageTeal);
  ctrlHood.position.set(cx, 1.65, cz - 0.04);

  // HMI Display facing West (toward farm beds)
  const hmiPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.21), mats.hmiScreen);
  hmiPanel.rotation.y = -Math.PI / 2;
  hmiPanel.position.set(cx - 0.345, 1.36, cz);

  // Physical Red Mushroom Emergency Stop (E-Stop)
  const eStopBase = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.1), mats.safetyYellow);
  eStopBase.position.set(cx - 0.355, 1.08, cz + 0.11);
  const eStopBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.045, 14), mats.eStopRed);
  eStopBtn.rotation.z = Math.PI / 2;
  eStopBtn.position.set(cx - 0.39, 1.08, cz + 0.11);

  // Physical Auto / Manual Override Key Switch
  const overrideDial = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 0.04, 12),
    mats.darkSteel
  );
  overrideDial.rotation.z = Math.PI / 2;
  overrideDial.position.set(cx - 0.365, 1.08, cz - 0.08);

  // LoRa / Telemetry Antenna
  const antMast = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.55, 8), mats.darkSteel);
  antMast.position.set(cx + 0.2, 1.92, cz);

  controllerGroup.add(
    ctrlPedestal,
    ctrlCabinet,
    ctrlHood,
    hmiPanel,
    eStopBase,
    eStopBtn,
    overrideDial,
    antMast
  );

  // =========================================================================
  // 6. INTEGRATED 9-SENSOR AGRICULTURAL MONITORING NETWORK
  // =========================================================================
  const sensorGroup = new THREE.Group();
  sensorGroup.name = 'EcoFarmX_Sensor_Network';
  tagComponent(sensorGroup, 'Sensor_Network');
  exportRoot.add(sensorGroup);

  // SN-01A..D (4× Soil Moisture Probes, 1 per bed) + SN-02A..B (2× Soil Temp Probes in Z1 & Z3)
  FARM_LAYOUT.beds.forEach((bed, idx) => {
    const px = 2.4 - idx * 0.6;
    const probeStake = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8),
      mats.stainless
    );
    probeStake.position.set(px, bed.heightY + 0.18, bed.centerZ);
    const probeHead = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), mats.carriageTeal);
    probeHead.position.set(px, bed.heightY + 0.4, bed.centerZ);
    sensorGroup.add(probeStake, probeHead);

    if (idx === 0 || idx === 2) {
      const tempHead = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 0.1, 10),
        mats.safetyYellow
      );
      tempHead.position.set(px + 0.35, bed.heightY + 0.32, bed.centerZ + 0.18);
      sensorGroup.add(tempHead);
    }
  });

  // Farm Monitoring Weather Mast (SN-03 Air Temp, SN-04 Humidity, SN-05 Rain, SN-09 PAR Light)
  const [wx, , wz] = FARM_LAYOUT.weatherMastPos;
  const mastBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.36), mats.concrete);
  mastBase.position.set(wx, 0.09, wz);
  const mastPole = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 3.1, 12), mats.galvSteel);
  mastPole.position.set(wx, 1.65, wz);
  mastPole.castShadow = true;

  // Cross-arm
  const mastArm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.95, 8), mats.anodizedAlum);
  mastArm.rotation.z = Math.PI / 2;
  mastArm.position.set(wx, 2.75, wz);

  // Radiation shield (Air Temp + RH)
  const radShield = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.22, 14), mats.ip65Grey);
  radShield.position.set(wx - 0.42, 2.68, wz);

  // Tipping-bucket Rain Gauge (SN-05)
  const rainGauge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.24, 14),
    mats.stainless
  );
  rainGauge.position.set(wx + 0.42, 2.86, wz);

  // Cosine-corrected PAR Ambient Light Sensor (SN-09) at mast apex
  const parSensor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.055, 0.09, 12),
    mats.safetyYellow
  );
  parSensor.position.set(wx, 3.24, wz);

  // Tank Ultrasonic Level Sensor (SN-06) mounted atop cistern
  const levelSensor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.14, 12),
    mats.safetyYellow
  );
  levelSensor.position.set(sw.cisternPos[0] + 0.32, 2.11, sw.cisternPos[2]);

  // Inline Flow Meter (SN-07) & Pressure Transducer (SN-08) on filtration skid
  const flowMeter = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.12), mats.safetyYellow);
  flowMeter.position.set(fx + 0.28, 0.86, fz);
  const pressGauge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14),
    mats.stainless
  );
  pressGauge.rotation.x = Math.PI / 2;
  pressGauge.position.set(fx + 0.05, 1.06, fz);

  sensorGroup.add(
    mastBase,
    mastPole,
    mastArm,
    radShield,
    rainGauge,
    parSensor,
    levelSensor,
    flowMeter,
    pressGauge
  );

  // =========================================================================
  // 7. ECO INFRASTRUCTURE — 3-BAY COMPOST STATION & SEEDLING POLYHOUSE
  // =========================================================================
  const ecoInfraGroup = new THREE.Group();
  ecoInfraGroup.name = 'EcoFarmX_Compost_And_Nursery';
  tagComponent(ecoInfraGroup, 'Compost_And_Nursery');
  exportRoot.add(ecoInfraGroup);

  // 3-Bay Slatted Timber Organic Compost Station (EC-01)
  const [comX, , comZ] = FARM_LAYOUT.compostPos;
  const bayW = 1.25;
  const bayD = 1.35;
  const bayH = 1.05;
  const compostColors = [0x4d7c0f, 0x5c3a21, 0x3b2616]; // Fresh -> Thermophilic -> Cured humus

  for (let b = 0; b < 4; b++) {
    const px = comX - 1.5 * bayW + b * bayW;
    const divider = new THREE.Mesh(new THREE.BoxGeometry(0.07, bayH, bayD), mats.compostTimber);
    divider.position.set(px, bayH / 2, comZ);
    divider.castShadow = true;
    divider.receiveShadow = true;
    ecoInfraGroup.add(divider);
  }
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(3 * bayW + 0.07, bayH, 0.07), mats.compostTimber);
  backWall.position.set(comX, bayH / 2, comZ - bayD / 2);
  backWall.castShadow = true;
  ecoInfraGroup.add(backWall);

  for (let b = 0; b < 3; b++) {
    const bxCenter = comX - bayW + b * bayW;
    const pileH = 0.42 + (2 - b) * 0.14;
    const pile = new THREE.Mesh(
      new THREE.BoxGeometry(bayW - 0.14, pileH, bayD - 0.2),
      new THREE.MeshStandardMaterial({ color: compostColors[b], roughness: 0.94 })
    );
    pile.position.set(bxCenter, pileH / 2, comZ + 0.04);
    ecoInfraGroup.add(pile);
  }

  // Compact Arched UV-Polycarbonate Nursery / Polyhouse (EC-02)
  const [nx, , nz] = FARM_LAYOUT.nurseryPos;
  const nurW = 2.4;
  const nurD = 2.7;
  const wallH = 1.5;

  const nurBase = new THREE.Mesh(new THREE.BoxGeometry(nurW, 0.1, nurD), mats.concrete);
  nurBase.position.set(nx, 0.05, nz);
  const nurBody = new THREE.Mesh(new THREE.BoxGeometry(nurW - 0.06, wallH, nurD - 0.06), mats.polycarbonate);
  nurBody.position.set(nx, 0.1 + wallH / 2, nz);
  const nurRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(nurW / 2, nurW / 2, nurD, 16, 1, false, 0, Math.PI),
    mats.polycarbonate
  );
  nurRoof.rotation.z = Math.PI / 2;
  nurRoof.rotation.y = Math.PI / 2;
  nurRoof.position.set(nx, 0.1 + wallH, nz);

  // Structural ribs on polyhouse
  for (const rzOff of [-nurD / 2 + 0.05, 0, nurD / 2 - 0.05]) {
    const arch = new THREE.Mesh(
      new THREE.TorusGeometry(nurW / 2, 0.025, 8, 20, Math.PI),
      mats.galvSteel
    );
    arch.position.set(nx, 0.1 + wallH, nz + rzOff);
    ecoInfraGroup.add(arch);
  }

  // Internal seedling benches with green trays
  for (const bdx of [-0.6, 0.6]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.72, nurD - 0.5), mats.hardwood);
    bench.position.set(nx + bdx, 0.46, nz);
    const trays = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.09, nurD - 0.65),
      new THREE.MeshStandardMaterial({ color: 0x2f855a, roughness: 0.8 })
    );
    trays.position.set(nx + bdx, 0.86, nz);
    ecoInfraGroup.add(bench, trays);
  }
  ecoInfraGroup.add(nurBase, nurBody, nurRoof);

  // =========================================================================
  // 8. ANIMATED FLOW PARTICLE POOLS (ENERGY, RAIN, FILTERS, DRIP, TELEMETRY)
  // =========================================================================
  const solarEnergyPool = createFlowPool(
    [
      new THREE.Vector3(sw.canopyCenterX - 1.5, 2.95, sw.canopyCenterZ),
      new THREE.Vector3(sw.canopyCenterX + 1.8, 2.75, sw.canopyCenterZ),
      new THREE.Vector3(sw.batteryCabinetPos[0], 1.5, sw.batteryCabinetPos[2]),
      new THREE.Vector3(sw.batteryCabinetPos[0], 0.8, sw.batteryCabinetPos[2]),
    ],
    18,
    0xf59e0b,
    0.095,
    0.45,
    fxRoot
  );

  const pumpPowerPool = createFlowPool(
    [
      new THREE.Vector3(sw.batteryCabinetPos[0], 0.85, sw.batteryCabinetPos[2] + 0.3),
      new THREE.Vector3(fx + 0.52, 0.55, fz),
    ],
    10,
    0xfacc15,
    0.085,
    0.65,
    fxRoot
  );

  const rainwaterPool = createFlowPool(
    [
      new THREE.Vector3(sw.canopyCenterX - 1.6, 3.15, sw.canopyCenterZ - 0.8),
      new THREE.Vector3(sw.canopyCenterX - 1.6, 2.55, eaveZ),
      new THREE.Vector3(sw.firstFlushPos[0], 2.52, eaveZ),
      new THREE.Vector3(sw.firstFlushPos[0], 1.55, sw.firstFlushPos[2]),
      new THREE.Vector3(sw.cisternPos[0] + 0.6, 1.85, sw.cisternPos[2]),
      new THREE.Vector3(sw.cisternPos[0], 1.2, sw.cisternPos[2]),
    ],
    22,
    0x38bdf8,
    0.09,
    0.5,
    fxRoot
  );

  const filtrationPool = createFlowPool(
    [
      new THREE.Vector3(sw.cisternPos[0] + 0.9, 0.45, sw.cisternPos[2]),
      new THREE.Vector3(fx - 0.45, 0.95, fz),
      new THREE.Vector3(fx + 0.05, 0.9, fz),
      new THREE.Vector3(fx + 0.65, 0.4, fz),
      new THREE.Vector3(sw.gravityTankPos[0] - 0.4, 3.85, sw.gravityTankPos[2]),
      new THREE.Vector3(sw.gravityTankPos[0], 3.3, sw.gravityTankPos[2]),
    ],
    22,
    0x06b6d4,
    0.09,
    0.48,
    fxRoot
  );

  const dripPools: FlowPathPool[] = FARM_LAYOUT.beds.map((bed) =>
    createFlowPool(
      [
        new THREE.Vector3(sw.gravityTankPos[0], 2.5, -5.6),
        new THREE.Vector3(headerX, 0.24, -5.6),
        new THREE.Vector3(headerX, 0.24, bed.centerZ),
        new THREE.Vector3(bed.centerX - bed.lengthX / 2 + 0.2, 0.37, bed.centerZ),
        new THREE.Vector3(bed.centerX + bed.lengthX / 2 - 0.2, 0.37, bed.centerZ),
      ],
      16,
      0x0ea5e9,
      0.075,
      0.38,
      fxRoot
    )
  );

  const telemetryPools: FlowPathPool[] = [
    createFlowPool(
      [
        new THREE.Vector3(2.4, 0.72, -2.1),
        new THREE.Vector3(6.2, 1.35, -1.2),
        new THREE.Vector3(cx - 0.3, 1.45, cz),
      ],
      8,
      0x10b981,
      0.07,
      0.55,
      fxRoot
    ),
    createFlowPool(
      [
        new THREE.Vector3(1.2, 0.72, 2.0),
        new THREE.Vector3(5.8, 1.35, 1.0),
        new THREE.Vector3(cx - 0.3, 1.45, cz),
      ],
      8,
      0x10b981,
      0.07,
      0.55,
      fxRoot
    ),
    createFlowPool(
      [
        new THREE.Vector3(wx, 2.8, wz),
        new THREE.Vector3(cx + 0.1, 1.85, cz),
      ],
      7,
      0x34d399,
      0.07,
      0.6,
      fxRoot
    ),
    createFlowPool(
      [
        new THREE.Vector3(sw.cisternPos[0] + 0.3, 2.2, sw.cisternPos[2]),
        new THREE.Vector3(2.0, 2.8, -3.5),
        new THREE.Vector3(cx, 1.85, cz),
      ],
      10,
      0x34d399,
      0.07,
      0.42,
      fxRoot
    ),
  ];

  const controllerCmdPool = createFlowPool(
    [
      new THREE.Vector3(cx - 0.35, 1.4, cz),
      new THREE.Vector3(3.0, 1.8, 1.6),
      new THREE.Vector3(headerX + 0.22, 0.42, 2.0),
    ],
    12,
    0xf97316,
    0.085,
    0.58,
    fxRoot
  );

  // Full GPU disposal helper
  const dispose = () => {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
          mesh.geometry.dispose();
          disposedGeos.add(mesh.geometry);
        }
        const mList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mList) {
          if (m && !disposedMats.has(m)) {
            m.dispose();
            disposedMats.add(m);
          }
        }
      }
    });
    solarTex.dispose();
    soilTex.dispose();
    gravelTex.dispose();
    hmiTex.dispose();
  };

  return {
    root,
    exportRoot,
    gantryMovingGroup,
    dragChainDynamicBar,
    explodeTargets,
    nozzleSprays,
    dripLineHighlights,
    flowPools: {
      solarEnergy: solarEnergyPool,
      pumpPower: pumpPowerPool,
      rainwater: rainwaterPool,
      filtration: filtrationPool,
      drip: dripPools,
      telemetry: telemetryPools,
      controllerCmd: controllerCmdPool,
    },
    dispose,
  };
}

// ---------- Per-Frame Deterministic Animation & Exploded Damping ----------

export function updateEcoFarmAnimation(
  handles: EcoFarmSceneHandles,
  state: AnimationFrameState
): { explodedSettled: boolean; gantrySettled: boolean } {
  // Smoothly damp exploded factor and EcoRail carriage X position
  state.explodeCurrent = THREE.MathUtils.damp(
    state.explodeCurrent,
    state.explodeTarget,
    5.5,
    state.dt
  );
  state.gantryCurrentX = THREE.MathUtils.damp(
    state.gantryCurrentX,
    state.gantryTargetX,
    2.4,
    state.dt
  );

  // Apply gantry carriage X position
  handles.gantryMovingGroup.position.x = state.gantryCurrentX;

  // Stretch dynamic drag-chain bar cleanly from North midpoint (-3.6) to moving gantry X
  const feedX = -3.6;
  const spanLen = Math.max(0.2, Math.abs(state.gantryCurrentX - feedX));
  handles.dragChainDynamicBar.scale.x = spanLen;
  handles.dragChainDynamicBar.position.x = (feedX + state.gantryCurrentX) * 0.5;

  // Apply exploded offsets to EcoRail or Solar-Water station
  const erFactor = state.explodeMode === 'ecorail' ? state.explodeCurrent : 0;
  for (const item of handles.explodeTargets.ecorail) {
    _vecB.copy(item.homePos).addScaledVector(item.explodeOffset, erFactor);
    item.object.position.copy(_vecB);
  }

  const swFactor = state.explodeMode === 'solar_water' ? state.explodeCurrent : 0;
  for (const item of handles.explodeTargets.solarWater) {
    _vecB.copy(item.homePos).addScaledVector(item.explodeOffset, swFactor);
    item.object.position.copy(_vecB);
  }

  // Update animated flow particle pools
  updateFlowPool(handles.flowPools.solarEnergy, state.flows.solarEnergy, state.time);
  updateFlowPool(handles.flowPools.pumpPower, state.flows.pumpPower, state.time);
  updateFlowPool(handles.flowPools.rainwater, state.flows.rainwater, state.time);
  updateFlowPool(handles.flowPools.filtration, state.flows.filtration, state.time);
  updateFlowPool(handles.flowPools.controllerCmd, state.flows.controllerDecision, state.time);

  handles.flowPools.telemetry.forEach((p) =>
    updateFlowPool(p, state.flows.sensorTelemetry, state.time)
  );

  // Drip irrigation pools & highlights strictly on activeBeds
  FARM_LAYOUT.beds.forEach((bed, idx) => {
    const isBedActive = state.activeBeds.includes(idx);
    const dripOn = state.flows.dripIrrigation && isBedActive;
    updateFlowPool(handles.flowPools.drip[idx], dripOn, state.time);
    handles.dripLineHighlights[idx].visible = dripOn;

    // EcoRail targeted micro-spray droplets strictly on activeBeds (when assembled)
    const sprayMesh = handles.nozzleSprays[idx];
    const sprayOn = state.flows.ecoRailSpray && isBedActive && erFactor < 0.08;
    sprayMesh.visible = sprayOn;

    if (sprayOn) {
      const nozzleY = FARM_LAYOUT.ecoRail.railElevationY - 0.34;
      const bedTopY = bed.heightY + 0.12;
      const dropHeight = nozzleY - bedTopY;
      for (let d = 0; d < 36; d++) {
        const subNozzle = (d % 3) - 1; // -1, 0, +1
        const phase = (state.time * 1.65 + d * 0.083) % 1;
        const y = nozzleY - phase * dropHeight;
        const spread = phase * 0.28;
        const ang = (d * 2.39996) % (Math.PI * 2);
        const dx = Math.cos(ang) * spread * 0.65;
        const dz = subNozzle * 0.34 + Math.sin(ang) * spread;
        _dummy.position.set(dx, y, bed.centerZ + dz);
        _dummy.scale.setScalar(0.85 + phase * 0.45);
        _dummy.rotation.set(0, 0, 0);
        _dummy.updateMatrix();
        sprayMesh.setMatrixAt(d, _dummy.matrix);
      }
      sprayMesh.instanceMatrix.needsUpdate = true;
    }
  });

  const explodedSettled = Math.abs(state.explodeCurrent - state.explodeTarget) < 0.002;
  const gantrySettled = Math.abs(state.gantryCurrentX - state.gantryTargetX) < 0.004;
  return { explodedSettled, gantrySettled };
}
