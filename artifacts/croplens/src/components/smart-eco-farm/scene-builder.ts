import * as THREE from 'three';
import { createEcoFarmTexturePack, EcoFarmTexturePack } from './textures';
import { CropGrowthStage, SimulatorControlsState } from './types';
import { CROP_STAGE_META } from './farm-data';

// Pre-allocated helpers to ensure zero GC inside the per-frame animation loop
const _tmpVec = new THREE.Vector3();
const _tmpVec2 = new THREE.Vector3();
const _tmpObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();

interface FlowPulseTrack {
  curve: THREE.CatmullRomCurve3;
  pulses: THREE.Mesh[];
  speed: number;
  kind: 'mainWater' | 'drip' | 'recycling' | 'energy' | 'sensor';
}

interface SprinklerUnit {
  headGroup: THREE.Group;
  droplets: THREE.Mesh[];
  origin: THREE.Vector3;
  phaseOffset: number;
}

interface PondAeratorUnit {
  droplets: THREE.Mesh[];
  origin: THREE.Vector3;
  dir: THREE.Vector3;
  phaseOffset: number;
}

interface SwimmingFish {
  group: THREE.Group;
  tail: THREE.Mesh;
  center: THREE.Vector3;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
}

interface PondDuck {
  group: THREE.Group;
  center: THREE.Vector3;
  radiusX: number;
  radiusZ: number;
  speed: number;
  phase: number;
}

interface GrazingAnimal {
  group: THREE.Group;
  baseY: number;
  phase: number;
  speed: number;
}

interface CropVisualLayer {
  mesh: THREE.InstancedMesh;
  baseMatrices: { x: number; y: number; z: number; ry: number; sx: number; sy: number; sz: number }[];
  kind: 'rice' | 'wheat' | 'maize' | 'vegetable' | 'tomatoFruit' | 'orchardFruit';
}

export interface SmartEcoFarmSceneHandles {
  root: THREE.Group;
  interactables: THREE.Object3D[];
  textures: EcoFarmTexturePack;
  solarTilters: THREE.Group[];
  batteryBars: THREE.Mesh[];
  waterLevelBars: THREE.Mesh[];
  pumpFlywheel: THREE.Group;
  greenhouseFans: THREE.Group[];
  anemometerHead: THREE.Group;
  flowTracks: FlowPulseTrack[];
  sprinklers: SprinklerUnit[];
  aerators: PondAeratorUnit[];
  fishes: SwimmingFish[];
  ducks: PondDuck[];
  animals: GrazingAnimal[];
  cropLayers: CropVisualLayer[];
  sensorArcGroup: THREE.Group;
  pipeWaterMaterials: THREE.MeshStandardMaterial[];
  recyclingPipeMaterial: THREE.MeshStandardMaterial;
  energyCableMaterial: THREE.MeshStandardMaterial;
  selectionRing: THREE.Mesh;
  zoneCenters: Record<string, THREE.Vector3>;
  currentGrowthScale: number;
  lastAppliedStage: CropGrowthStage | null;
  dispose: () => void;
}

function tagZone(obj: THREE.Object3D, zoneId: string, interactables: THREE.Object3D[]) {
  obj.userData.zoneId = zoneId;
  interactables.push(obj);
}

function createHitBox(
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  zoneId: string,
  parent: THREE.Object3D,
  interactables: THREE.Object3D[]
) {
  const mat = new THREE.MeshBasicMaterial({ visible: false });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y + h / 2, z);
  tagZone(mesh, zoneId, interactables);
  parent.add(mesh);
  return mesh;
}

// Smooth height function: flat farm plateau inside |x|<36, |z|<26; gentle rolling hills outside
function terrainHeightAt(x: number, z: number): number {
  const dx = Math.max(0, Math.abs(x) - 36);
  const dz = Math.max(0, Math.abs(z) - 26);
  const distOut = Math.hypot(dx, dz);
  if (distOut <= 0.01) return 0;
  const ramp = Math.min(1, distOut / 28);
  const smoothRamp = ramp * ramp * (3 - 2 * ramp);
  const hills =
    Math.sin(x * 0.045 + 0.6) * Math.cos(z * 0.04 - 0.3) * 5.2 +
    Math.sin(x * 0.09 - z * 0.06) * 2.4 +
    Math.max(0, -z - 26) * 0.14;
  return Math.max(0, smoothRamp * (3.6 + hills));
}

function buildPipeTube(
  points: [number, number, number][],
  radius: number,
  material: THREE.Material,
  parent: THREE.Object3D,
  tubularSegments = 40
): THREE.CatmullRomCurve3 {
  const vecs = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(vecs, false, 'catmullrom', 0.15);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, radius, 8, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return curve;
}

function addPulseTrack(
  curve: THREE.CatmullRomCurve3,
  count: number,
  color: number,
  radius: number,
  speed: number,
  kind: FlowPulseTrack['kind'],
  parent: THREE.Object3D,
  tracks: FlowPulseTrack[]
) {
  const pulseGeo = new THREE.SphereGeometry(radius, 10, 10);
  const pulseMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.1,
  });
  const pulses: THREE.Mesh[] = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(pulseGeo, pulseMat);
    parent.add(m);
    pulses.push(m);
  }
  tracks.push({ curve, pulses, speed, kind });
}

export function buildSmartEcoFarmScene(
  maxAnisotropy: number,
  isSoftwareGl: boolean
): SmartEcoFarmSceneHandles {
  const root = new THREE.Group();
  root.name = 'KrishiSmartEcoFarmRoot';
  const interactables: THREE.Object3D[] = [];
  const textures = createEcoFarmTexturePack(maxAnisotropy);
  const solarTilters: THREE.Group[] = [];
  const batteryBars: THREE.Mesh[] = [];
  const waterLevelBars: THREE.Mesh[] = [];
  const greenhouseFans: THREE.Group[] = [];
  const flowTracks: FlowPulseTrack[] = [];
  const sprinklers: SprinklerUnit[] = [];
  const aerators: PondAeratorUnit[] = [];
  const fishes: SwimmingFish[] = [];
  const ducks: PondDuck[] = [];
  const animals: GrazingAnimal[] = [];
  const cropLayers: CropVisualLayer[] = [];
  const zoneCenters: Record<string, THREE.Vector3> = {};

  // Shared PBR Materials Library (varied roughness & metalness across adjacent surfaces)
  const grassMat = new THREE.MeshStandardMaterial({
    map: textures.grass,
    roughness: 0.92,
    metalness: 0.0,
  });
  const soilMat = new THREE.MeshStandardMaterial({
    map: textures.soilFurrow,
    roughness: 0.95,
    metalness: 0.0,
  });
  const gravelMat = new THREE.MeshStandardMaterial({
    map: textures.gravelRoad,
    roughness: 0.9,
    metalness: 0.0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const stonePathMat = new THREE.MeshStandardMaterial({
    map: textures.stonePath,
    roughness: 0.85,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    roughness: 0.78,
    metalness: 0.02,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x5c3e26,
    roughness: 0.85,
    metalness: 0.0,
  });
  const stoneWallMat = new THREE.MeshStandardMaterial({
    map: textures.stoneWall,
    roughness: 0.88,
    metalness: 0.02,
  });
  const metalRoofMat = new THREE.MeshStandardMaterial({
    map: textures.metalRoof,
    roughness: 0.38,
    metalness: 0.58,
  });
  const whiteBarnMat = new THREE.MeshStandardMaterial({
    color: 0xebeae4,
    roughness: 0.65,
    metalness: 0.08,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: textures.concrete,
    roughness: 0.86,
    metalness: 0.02,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x6f7c86,
    roughness: 0.36,
    metalness: 0.78,
  });
  const siloMat = new THREE.MeshStandardMaterial({
    map: textures.siloCorrugated,
    roughness: 0.32,
    metalness: 0.76,
  });
  const solarFaceMat = new THREE.MeshStandardMaterial({
    map: textures.solarPanel,
    roughness: 0.16,
    metalness: 0.25,
  });
  const blackHdpeMat = new THREE.MeshStandardMaterial({
    color: 0x22292f,
    roughness: 0.42,
    metalness: 0.12,
  });
  const blueTankMat = new THREE.MeshStandardMaterial({
    color: 0x1d70b8,
    roughness: 0.34,
    metalness: 0.12,
  });
  const pvcWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf2,
    roughness: 0.35,
    metalness: 0.05,
  });
  const mainWaterPipeMat = new THREE.MeshStandardMaterial({
    color: 0x256b8a,
    roughness: 0.32,
    metalness: 0.2,
  });
  const recyclingPipeMat = new THREE.MeshStandardMaterial({
    color: 0x1f8a70,
    roughness: 0.34,
    metalness: 0.18,
  });
  const energyCableMat = new THREE.MeshStandardMaterial({
    color: 0xd9822b,
    emissive: 0x7c450c,
    emissiveIntensity: 0.25,
    roughness: 0.35,
    metalness: 0.3,
  });
  const waterPondMat = new THREE.MeshPhysicalMaterial({
    map: textures.waterSurface,
    color: 0x3b96a6,
    roughness: 0.12,
    metalness: 0.08,
    clearcoat: isSoftwareGl ? 0.2 : 0.85,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: 0.84,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xdcf4f8,
    roughness: 0.12,
    metalness: 0.05,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffe4a8,
    emissive: 0xffb84d,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.1,
  });

  // =========================================================================
  // 1. EXTENDED TERRAIN & ROLLING HILLS (260 m × 260 m, zero floating void)
  // =========================================================================
  const terrainGeo = new THREE.PlaneGeometry(260, 260, 80, 80);
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vz = posAttr.getZ(i);
    posAttr.setY(i, terrainHeightAt(vx, vz));
  }
  terrainGeo.computeVertexNormals();
  const terrainMesh = new THREE.Mesh(terrainGeo, grassMat);
  terrainMesh.receiveShadow = true;
  root.add(terrainMesh);

  // Subtle estate soil-grade platform apron
  const estatePad = new THREE.Mesh(new THREE.PlaneGeometry(74, 54), grassMat);
  estatePad.rotation.x = -Math.PI / 2;
  estatePad.position.y = 0.01;
  estatePad.receiveShadow = true;
  root.add(estatePad);

  // =========================================================================
  // 2. ROAD NETWORK, CENTRAL CIRCULAR HUB & RADIAL TERRACED GARDEN (PHOTO 2)
  // =========================================================================
  const roadsGroup = new THREE.Group();
  root.add(roadsGroup);

  const addRoadStrip = (w: number, d: number, x: number, z: number, mat = gravelMat, y = 0.03) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.receiveShadow = true;
    roadsGroup.add(m);
  };

  // Main Farm Grid Roads
  addRoadStrip(64, 2.8, 0, -9.8); // North East-West Spine Road
  addRoadStrip(64, 2.8, 0, 11.2); // South East-West Spine Road
  addRoadStrip(2.8, 48, -12.6, 1.0); // West North-South Service Lane
  addRoadStrip(2.6, 36, 14.0, 2.5); // East Gravel Maintenance Lane (Photo 1 corridor!)
  addRoadStrip(3.2, 16, -12.6, 20.0); // South-West Entrance Approach
  addRoadStrip(64, 2.2, 0, 24.4); // Southern Perimeter Track

  // Central Stone Courtyard & Concentric Ring Walkway around Farmhouse (-2, 0)
  const hubX = -2.0;
  const hubZ = 0.5;
  zoneCenters.farmhouse_hub = new THREE.Vector3(hubX, 0.5, hubZ);

  const innerCourtyard = new THREE.Mesh(new THREE.CircleGeometry(5.1, 40), stonePathMat);
  innerCourtyard.rotation.x = -Math.PI / 2;
  innerCourtyard.position.set(hubX, 0.04, hubZ);
  innerCourtyard.receiveShadow = true;
  roadsGroup.add(innerCourtyard);

  const outerRingRoad = new THREE.Mesh(new THREE.RingGeometry(8.2, 9.8, 48), stonePathMat);
  outerRingRoad.rotation.x = -Math.PI / 2;
  outerRingRoad.position.set(hubX, 0.04, hubZ);
  outerRingRoad.receiveShadow = true;
  roadsGroup.add(outerRingRoad);

  // 4 Radial Stone Spoke Paths + 4 Curved Terraced Garden Beds (Signature Photo 2 Centerpiece!)
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const spoke = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 9.6), stonePathMat);
    spoke.rotation.x = -Math.PI / 2;
    spoke.rotation.z = angle;
    spoke.position.set(hubX + Math.sin(angle) * 5.0, 0.045, hubZ + Math.cos(angle) * 5.0);
    spoke.receiveShadow = true;
    roadsGroup.add(spoke);

    // Curved terraced soil arc wedge between r=5.3 and r=8.0
    const startA = i * (Math.PI / 2) + 0.14;
    const lenA = Math.PI / 2 - 0.28;
    const outerArcGeo = new THREE.RingGeometry(5.3, 8.05, 16, 1, startA, lenA);
    outerArcGeo.rotateX(-Math.PI / 2);
    const soilWedge = new THREE.Mesh(outerArcGeo, soilMat);
    soilWedge.position.set(hubX, 0.16, hubZ);
    soilWedge.receiveShadow = true;
    roadsGroup.add(soilWedge);

    // Curved raised stone curb walls
    const curbOuter = new THREE.Mesh(
      new THREE.CylinderGeometry(8.1, 8.1, 0.22, 18, 1, true, startA, lenA),
      stoneWallMat
    );
    curbOuter.position.set(hubX, 0.11, hubZ);
    roadsGroup.add(curbOuter);

    const curbInner = new THREE.Mesh(
      new THREE.CylinderGeometry(5.25, 5.25, 0.22, 18, 1, true, startA, lenA),
      stoneWallMat
    );
    curbInner.position.set(hubX, 0.11, hubZ);
    roadsGroup.add(curbInner);

    // Lush terraced herbs & cabbages along each radial wedge
    const bushGeo = new THREE.DodecahedronGeometry(0.32, 0);
    for (let rStep = 0; rStep < 2; rStep++) {
      const r = 5.95 + rStep * 1.3;
      for (let s = 0; s < 5; s++) {
        const a = startA + 0.14 + (s / 4) * (lenA - 0.28);
        const shade = rStep === 0 ? 0x3b8c47 : 0x5ba84e;
        const bush = new THREE.Mesh(
          bushGeo,
          new THREE.MeshStandardMaterial({ color: shade, roughness: 0.85 })
        );
        bush.position.set(hubX + Math.cos(a) * r, 0.34, hubZ - Math.sin(a) * r);
        bush.scale.set(1.1, 0.72, 1.1);
        bush.castShadow = true;
        roadsGroup.add(bush);
      }
    }
  }

  // =========================================================================
  // 3. CENTRAL 2-STORY TIMBER & STONE ECO-FARMHOUSE (PHOTO 2 HERO CENTER)
  // =========================================================================
  const farmhouseGroup = new THREE.Group();
  farmhouseGroup.position.set(hubX, 0.05, hubZ);
  root.add(farmhouseGroup);

  // Stone ground story
  const fhBase = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.3, 4.6), stoneWallMat);
  fhBase.position.y = 1.15;
  fhBase.castShadow = true;
  fhBase.receiveShadow = true;
  farmhouseGroup.add(fhBase);

  // Warm timber second story
  const fhUpper = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.0, 4.4), woodMat);
  fhUpper.position.y = 3.25;
  fhUpper.castShadow = true;
  fhUpper.receiveShadow = true;
  farmhouseGroup.add(fhUpper);

  // Gable pitched standing-seam metal roof (2 sloped planes + gable triangles)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-3.2, 0);
  gableShape.lineTo(3.2, 0);
  gableShape.lineTo(0, 1.85);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, {
    depth: 5.2,
    bevelEnabled: false,
  });
  gableGeo.translate(0, 0, -2.6);
  const fhRoofCore = new THREE.Mesh(gableGeo, woodMat);
  fhRoofCore.position.y = 4.22;
  fhRoofCore.castShadow = true;
  farmhouseGroup.add(fhRoofCore);

  const roofSlopeL = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.14, 5.65), metalRoofMat);
  roofSlopeL.position.set(-1.62, 5.15, 0);
  roofSlopeL.rotation.z = 0.52;
  roofSlopeL.castShadow = true;
  farmhouseGroup.add(roofSlopeL);

  const roofSlopeR = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.14, 5.65), metalRoofMat);
  roofSlopeR.position.set(1.62, 5.15, 0);
  roofSlopeR.rotation.z = -0.52;
  roofSlopeR.castShadow = true;
  farmhouseGroup.add(roofSlopeR);

  // Front shaded veranda porch + timber columns
  const porchDeck = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.22, 1.8), darkWoodMat);
  porchDeck.position.set(0, 0.11, 3.1);
  porchDeck.receiveShadow = true;
  farmhouseGroup.add(porchDeck);

  const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(6.1, 0.12, 2.1), metalRoofMat);
  porchRoof.position.set(0, 2.38, 3.15);
  porchRoof.rotation.x = 0.16;
  porchRoof.castShadow = true;
  farmhouseGroup.add(porchRoof);

  for (const px of [-2.6, -0.9, 0.9, 2.6]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.15, 0.16), darkWoodMat);
    post.position.set(px, 1.25, 3.85);
    post.castShadow = true;
    farmhouseGroup.add(post);
  }

  // Glowing windows & front timber door
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.95, 0.12), darkWoodMat);
  door.position.set(0, 1.0, 2.31);
  farmhouseGroup.add(door);

  for (const wx of [-1.8, 1.8]) {
    const winLower = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.95, 0.12), windowGlowMat);
    winLower.position.set(wx, 1.35, 2.31);
    farmhouseGroup.add(winLower);
    const winUpper = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.12), windowGlowMat);
    winUpper.position.set(wx, 3.25, 2.22);
    farmhouseGroup.add(winUpper);
  }
  const centerUpperWin = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.12), windowGlowMat);
  centerUpperWin.position.set(0, 3.25, 2.22);
  farmhouseGroup.add(centerUpperWin);

  // Courtyard outdoor farm meeting table & benches (Photo 2 detail)
  const tableTop = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.1, 0.95), woodMat);
  tableTop.position.set(3.2, 0.78, 3.5);
  tableTop.castShadow = true;
  farmhouseGroup.add(tableTop);
  for (const lx of [-0.7, 0.7]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.75, 0.8), darkWoodMat);
    leg.position.set(3.2 + lx, 0.38, 3.5);
    farmhouseGroup.add(leg);
  }

  createHitBox(8.5, 6.2, 8.5, hubX, 0, hubZ, 'farmhouse_hub', root, interactables);

  // =========================================================================
  // 4. SOLAR POWER STATION — 24 PANELS + BATTERIES + INVERTER (NW QUADRANT)
  // =========================================================================
  const solarGroup = new THREE.Group();
  root.add(solarGroup);
  zoneCenters.solar_station = new THREE.Vector3(-17.5, 1.5, -16.0);

  // Compact gravel foundation pad for solar & battery zone
  addRoadStrip(18.5, 11.5, -18.5, -16.5, gravelMat, 0.025);

  // 3 rows × 8 tilted monocrystalline solar panels (24 panels total)
  const panelFrameGeo = new THREE.BoxGeometry(1.62, 0.07, 1.05);
  const panelCellGeo = new THREE.PlaneGeometry(1.54, 0.98);
  const postGeo = new THREE.CylinderGeometry(0.05, 0.06, 1.05, 8);
  const footingGeo = new THREE.BoxGeometry(0.28, 0.16, 0.28);

  for (let row = 0; row < 3; row++) {
    const zPos = -20.2 + row * 3.1;
    for (let col = 0; col < 8; col++) {
      const xPos = -23.0 + col * 1.78;
      const basePost = new THREE.Mesh(postGeo, steelMat);
      basePost.position.set(xPos, 0.55, zPos);
      basePost.castShadow = true;
      solarGroup.add(basePost);

      const foot = new THREE.Mesh(footingGeo, concreteMat);
      foot.position.set(xPos, 0.08, zPos);
      solarGroup.add(foot);

      const pivot = new THREE.Group();
      pivot.position.set(xPos, 1.08, zPos);
      pivot.rotation.x = THREE.MathUtils.degToRad(24);
      const frame = new THREE.Mesh(panelFrameGeo, steelMat);
      frame.castShadow = true;
      frame.receiveShadow = true;
      pivot.add(frame);

      const face = new THREE.Mesh(panelCellGeo, solarFaceMat);
      face.rotation.x = -Math.PI / 2;
      face.position.y = 0.04;
      pivot.add(face);

      solarGroup.add(pivot);
      solarTilters.push(pivot);
    }
  }

  // 3 White LiFePO4 Battery Storage Cabinets with Live Charging Level Bars (Photo 2 left edge!)
  for (let i = 0; i < 3; i++) {
    const bx = -25.8;
    const bz = -14.8 + i * 1.75;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.16, 1.3), concreteMat);
    plinth.position.set(bx, 0.08, bz);
    solarGroup.add(plinth);

    const cab = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.55, 1.05), whiteBarnMat);
    cab.position.set(bx, 0.93, bz);
    cab.castShadow = true;
    cab.receiveShadow = true;
    solarGroup.add(cab);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.1, 1.12), steelMat);
    cap.position.set(bx, 1.74, bz);
    solarGroup.add(cap);

    // Animated vertical green charge bar on front/east side
    const barBg = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.95, 0.22),
      new THREE.MeshStandardMaterial({ color: 0x1b262c, roughness: 0.4 })
    );
    barBg.position.set(bx + 0.53, 1.0, bz);
    solarGroup.add(barBg);

    const barFill = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.88, 0.16),
      new THREE.MeshStandardMaterial({
        color: 0x38d39f,
        emissive: 0x1b9c6e,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      })
    );
    barFill.position.set(bx + 0.54, 1.0, bz);
    solarGroup.add(barFill);
    batteryBars.push(barFill);
  }

  // Inverter / Solar Collection Control Shed
  const invShed = new THREE.Group();
  invShed.position.set(-10.6, 0, -21.0);
  const invBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.0, 2.2), concreteMat);
  invBody.position.y = 1.0;
  invBody.castShadow = true;
  invShed.add(invBody);
  const invRoof = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.16, 2.6), metalRoofMat);
  invRoof.position.y = 2.08;
  invRoof.rotation.x = 0.08;
  invRoof.castShadow = true;
  invShed.add(invRoof);
  const invDoor = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.08), steelMat);
  invDoor.position.set(0, 0.78, 1.12);
  invShed.add(invDoor);
  solarGroup.add(invShed);

  createHitBox(19.5, 3.0, 12.0, -18.0, 0, -16.5, 'solar_station', root, interactables);

  // =========================================================================
  // 5. WATER RESERVOIR TANKS + PUMP HOUSE + RECYCLING BIOFILTER (SE CORNER)
  // =========================================================================
  const waterInfra = new THREE.Group();
  root.add(waterInfra);
  zoneCenters.water_reservoir = new THREE.Vector3(23.5, 2.2, 17.5);
  zoneCenters.pump_station = new THREE.Vector3(18.5, 1.5, 15.8);
  zoneCenters.water_recycling = new THREE.Vector3(15.0, 0.8, 12.8);

  addRoadStrip(15.5, 10.5, 22.0, 17.2, gravelMat, 0.028);

  // 3 Elevated Ribbed Blue Water Tanks on Galvanized Steel Towers (Photo 2 bottom-right!)
  for (let i = 0; i < 3; i++) {
    const tx = 21.8 + i * 2.55;
    const tz = 19.2 - i * 0.8;
    const tower = new THREE.Group();
    tower.position.set(tx, 0, tz);

    // 4 steel legs + platform
    for (const lx of [-0.8, 0.8]) {
      for (const lz of [-0.8, 0.8]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.2, 8), steelMat);
        leg.position.set(lx, 1.1, lz);
        leg.castShadow = true;
        tower.add(leg);
      }
    }
    const plat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.14, 2.0), steelMat);
    plat.position.y = 2.22;
    plat.castShadow = true;
    tower.add(plat);

    // Ribbed cylindrical blue water tank
    const tankBody = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 2.1, 20), blueTankMat);
    tankBody.position.y = 3.35;
    tankBody.castShadow = true;
    tankBody.receiveShadow = true;
    tower.add(tankBody);

    // Rib rings
    for (const ry of [2.75, 3.35, 3.95]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.045, 8, 24), blueTankMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      tower.add(rib);
    }
    const tankLid = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.95, 0.35, 20), blueTankMat);
    tankLid.position.y = 4.55;
    tower.add(tankLid);

    // Translucent vertical water-level sight indicator on front
    const gaugeFrame = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.65, 0.12), pvcWhiteMat);
    gaugeFrame.position.set(0, 3.35, 0.96);
    tower.add(gaugeFrame);

    const gaugeWater = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 1.5, 0.14),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      })
    );
    gaugeWater.position.set(0, 3.35, 0.98);
    tower.add(gaugeWater);
    waterLevelBars.push(gaugeWater);

    waterInfra.add(tower);
  }

  // Large Ribbed Black HDPE Ground Reservoir Tank (Photo 1 signature centerpiece!)
  const hdpeTank = new THREE.Group();
  hdpeTank.position.set(20.6, 0, 14.5);
  const hdpePad = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.25, 0.14, 24), concreteMat);
  hdpePad.position.y = 0.07;
  hdpeTank.add(hdpePad);
  const hdpeCyl = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.92, 2.55, 28), blackHdpeMat);
  hdpeCyl.position.y = 1.4;
  hdpeCyl.castShadow = true;
  hdpeCyl.receiveShadow = true;
  hdpeTank.add(hdpeCyl);
  const hdpeDome = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.9, 0.45, 28), blackHdpeMat);
  hdpeDome.position.y = 2.9;
  hdpeTank.add(hdpeDome);
  // Radial top structural ribs
  for (let r = 0; r < 6; r++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.1, 0.1), blackHdpeMat);
    rib.position.y = 2.86;
    rib.rotation.y = (r * Math.PI) / 3;
    hdpeTank.add(rib);
  }
  // Ultrasonic water level sensor cap on top
  const wlSensor = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.4, 12), pvcWhiteMat);
  wlSensor.position.set(0, 3.28, 0);
  hdpeTank.add(wlSensor);
  waterInfra.add(hdpeTank);
  zoneCenters.water_level_sensor = new THREE.Vector3(20.6, 3.3, 14.5);
  createHitBox(1.5, 1.4, 1.5, 20.6, 2.7, 14.5, 'water_level_sensor', root, interactables);
  createHitBox(9.0, 5.0, 7.5, 23.6, 0, 17.4, 'water_reservoir', root, interactables);

  // Timber-Framed Solar Water Pumping Station with Animated Blue Pump (Photo 1!)
  const pumpHouse = new THREE.Group();
  pumpHouse.position.set(17.4, 0, 15.8);
  const pPlinth = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.22, 2.4), concreteMat);
  pPlinth.position.y = 0.11;
  pumpHouse.add(pPlinth);
  for (const px of [-1.2, 1.2]) {
    for (const pz of [-1.0, 1.0]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.0, 0.14), woodMat);
      post.position.set(px, 1.1, pz);
      post.castShadow = true;
      pumpHouse.add(post);
    }
  }
  const pRoof = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 2.8), metalRoofMat);
  pRoof.position.y = 2.2;
  pRoof.rotation.x = 0.14;
  pRoof.castShadow = true;
  pumpHouse.add(pRoof);

  // Detailed electric pump body + spinning flywheel
  const pumpMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.95, 16), blueTankMat);
  pumpMotor.rotation.z = Math.PI / 2;
  pumpMotor.position.set(-0.2, 0.62, 0);
  pumpMotor.castShadow = true;
  pumpHouse.add(pumpMotor);

  const pumpVolute = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.35, 16), steelMat);
  pumpVolute.rotation.z = Math.PI / 2;
  pumpVolute.position.set(0.42, 0.62, 0);
  pumpHouse.add(pumpVolute);

  const pumpFlywheel = new THREE.Group();
  pumpFlywheel.position.set(-0.72, 0.62, 0);
  const wheelRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 8, 16), energyCableMat);
  wheelRing.rotation.y = Math.PI / 2;
  pumpFlywheel.add(wheelRing);
  const wheelSpoke = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.56, 0.08), steelMat);
  pumpFlywheel.add(wheelSpoke);
  const wheelSpoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.56), steelMat);
  pumpFlywheel.add(wheelSpoke2);
  pumpHouse.add(pumpFlywheel);

  waterInfra.add(pumpHouse);
  createHitBox(3.4, 2.6, 3.0, 17.4, 0, 15.8, 'pump_station', root, interactables);

  // Drainage Collection Basin & Reed Biofilter (Water Recycling)
  const bioGroup = new THREE.Group();
  bioGroup.position.set(14.8, 0, 13.0);
  const bioWalls = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.55, 2.4), concreteMat);
  bioWalls.position.y = 0.27;
  bioWalls.castShadow = true;
  bioGroup.add(bioWalls);
  const bioWater = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.0), waterPondMat);
  bioWater.rotation.x = -Math.PI / 2;
  bioWater.position.y = 0.56;
  bioGroup.add(bioWater);
  // Aquatic filter reeds inside sump
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.85 });
  for (let i = 0; i < 16; i++) {
    const rx = -1.1 + (i % 8) * 0.31;
    const rz = -0.6 + Math.floor(i / 8) * 1.2;
    const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.85 + (i % 3) * 0.18, 5), reedMat);
    reed.position.set(rx, 0.82, rz);
    bioGroup.add(reed);
  }
  waterInfra.add(bioGroup);
  createHitBox(3.6, 1.5, 2.8, 14.8, 0, 13.0, 'water_recycling', root, interactables);

  // =========================================================================
  // 6. INTEGRATED FISH PONDS + ELEVATED POULTRY COOPS + AERATORS (PHOTO 1 & 2)
  // =========================================================================
  const pondGroup = new THREE.Group();
  root.add(pondGroup);
  zoneCenters.fish_pond = new THREE.Vector3(21.5, 1.0, 0.5);

  const pondPositions: { x: number; z: number; w: number; d: number }[] = [
    { x: 22.8, z: -7.2, w: 9.2, d: 4.5 },
    { x: 22.8, z: -1.8, w: 9.2, d: 4.5 },
    { x: 22.8, z: 3.6, w: 9.2, d: 4.5 },
    { x: 22.8, z: 9.0, w: 9.2, d: 4.5 },
  ];

  const fishBodyGeo = new THREE.CapsuleGeometry(0.11, 0.34, 4, 8);
  fishBodyGeo.rotateZ(Math.PI / 2);
  const fishTailGeo = new THREE.ConeGeometry(0.11, 0.2, 4);
  fishTailGeo.rotateZ(Math.PI / 2);
  const dropletGeo = new THREE.SphereGeometry(0.08, 6, 6);
  const dropletMat = new THREE.MeshStandardMaterial({
    color: 0xe6f8ff,
    emissive: 0x7dd3fc,
    emissiveIntensity: 0.4,
    roughness: 0.1,
    transparent: true,
    opacity: 0.88,
  });

  pondPositions.forEach((p, idx) => {
    const basin = new THREE.Group();
    basin.position.set(p.x, 0, p.z);

    // Concrete rimmed basin (Photo 1 clean rectangular walls + Photo 2 stepped ponds!)
    const wallH = 0.52;
    const wallT = 0.32;
    const northW = new THREE.Mesh(new THREE.BoxGeometry(p.w, wallH, wallT), concreteMat);
    northW.position.set(0, wallH / 2, -p.d / 2);
    northW.castShadow = true;
    northW.receiveShadow = true;
    basin.add(northW);

    const southW = new THREE.Mesh(new THREE.BoxGeometry(p.w, wallH, wallT), concreteMat);
    southW.position.set(0, wallH / 2, p.d / 2);
    southW.castShadow = true;
    southW.receiveShadow = true;
    basin.add(southW);

    const westW = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, p.d + wallT), concreteMat);
    westW.position.set(-p.w / 2, wallH / 2, 0);
    westW.castShadow = true;
    basin.add(westW);

    const eastW = new THREE.Mesh(new THREE.BoxGeometry(wallT, wallH, p.d + wallT), concreteMat);
    eastW.position.set(p.w / 2, wallH / 2, 0);
    eastW.castShadow = true;
    basin.add(eastW);

    // Dark submerged pond bed
    const bed = new THREE.Mesh(
      new THREE.PlaneGeometry(p.w - 0.3, p.d - 0.3),
      new THREE.MeshStandardMaterial({ color: 0x16383e, roughness: 0.95 })
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = 0.08;
    basin.add(bed);

    // Reflective animated pond water surface
    const surface = new THREE.Mesh(new THREE.PlaneGeometry(p.w - 0.35, p.d - 0.35), waterPondMat);
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = 0.44;
    basin.add(surface);

    // Reed biofilter corner strip + white PVC overflow manifold (Photo 1!)
    for (let r = 0; r < 6; r++) {
      const reed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, 0.78, 5), reedMat);
      reed.position.set(-p.w / 2 + 0.45, 0.62, -p.d / 2 + 0.6 + r * 0.65);
      basin.add(reed);
    }

    // White PVC elbow manifold discharging to main east pipe (Photo 1 detail!)
    const elbow1 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 8), pvcWhiteMat);
    elbow1.rotation.z = Math.PI / 2;
    elbow1.position.set(-p.w / 2 - 0.2, 0.46, 0);
    basin.add(elbow1);

    // Pond Inlet Aerator Nozzle & Animated Splash Fountain (Photo 2!)
    const aerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.0, 8), pvcWhiteMat);
    aerPipe.rotation.z = Math.PI / 2.6;
    aerPipe.position.set(p.w / 2 - 0.35, 0.68, 0.2);
    basin.add(aerPipe);

    const aerDroplets: THREE.Mesh[] = [];
    for (let d = 0; d < 8; d++) {
      const drop = new THREE.Mesh(dropletGeo, dropletMat);
      root.add(drop);
      aerDroplets.push(drop);
    }
    aerators.push({
      droplets: aerDroplets,
      origin: new THREE.Vector3(p.x + p.w / 2 - 0.85, 0.86, p.z + 0.2),
      dir: new THREE.Vector3(-1.8, 0.9, 0.1),
      phaseOffset: idx * 0.7,
    });

    // 4 Swimming Fish per pond (Orange Koi/Carp & Silver Tilapia visible under water!)
    for (let f = 0; f < 4; f++) {
      const fGroup = new THREE.Group();
      const fColor = f % 2 === 0 ? 0xf27d24 : 0xd6dee6;
      const fMat = new THREE.MeshStandardMaterial({ color: fColor, roughness: 0.35, metalness: 0.15 });
      const body = new THREE.Mesh(fishBodyGeo, fMat);
      fGroup.add(body);
      const tail = new THREE.Mesh(fishTailGeo, fMat);
      tail.position.x = -0.28;
      fGroup.add(tail);
      root.add(fGroup);

      fishes.push({
        group: fGroup,
        tail,
        center: new THREE.Vector3(p.x + (f - 1.5) * 0.6, 0.28, p.z),
        radiusX: 2.6 - (f % 2) * 0.6,
        radiusZ: 1.2 - (f % 2) * 0.25,
        speed: 0.45 + f * 0.14,
        phase: idx * 1.4 + f * 1.5,
      });
    }

    // 2 Integrated Paddling Ducks per pond
    for (let dk = 0; dk < 2; dk++) {
      const duckG = new THREE.Group();
      const dBodyMat = new THREE.MeshStandardMaterial({
        color: dk === 0 ? 0xf7f5ef : 0x8b6748,
        roughness: 0.8,
      });
      const dBody = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), dBodyMat);
      dBody.scale.set(1.35, 0.78, 0.92);
      duckG.add(dBody);
      const dHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), dBodyMat);
      dHead.position.set(0.24, 0.22, 0);
      duckG.add(dHead);
      const dBill = new THREE.Mesh(
        new THREE.ConeGeometry(0.055, 0.15, 6),
        new THREE.MeshStandardMaterial({ color: 0xe68a1e, roughness: 0.4 })
      );
      dBill.rotation.z = -Math.PI / 2;
      dBill.position.set(0.38, 0.2, 0);
      duckG.add(dBill);
      root.add(duckG);

      ducks.push({
        group: duckG,
        center: new THREE.Vector3(p.x - 0.5, 0.48, p.z + (dk === 0 ? -0.4 : 0.4)),
        radiusX: 2.1,
        radiusZ: 0.95,
        speed: 0.24 + dk * 0.08,
        phase: idx * 2.1 + dk * 3.14,
      });
    }

    pondGroup.add(basin);

    // Elevated Timber Poultry/Duck Coops on Concrete Piers with Wooden Ramps beside Ponds 0, 1, 2 (Photo 1!)
    if (idx < 3) {
      const coop = new THREE.Group();
      coop.position.set(p.x - p.w / 2 - 2.35, 0, p.z);
      // 4 concrete piers
      for (const cx of [-0.95, 0.95]) {
        for (const cz of [-1.45, 1.45]) {
          const pier = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.95, 0.26), concreteMat);
          pier.position.set(cx, 0.47, cz);
          pier.castShadow = true;
          coop.add(pier);
        }
      }
      // Timber floor + slatted coop house + sloped metal roof
      const floor = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.14, 3.4), woodMat);
      floor.position.y = 1.0;
      coop.add(floor);
      const walls = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.25, 3.2), woodMat);
      walls.position.y = 1.68;
      walls.castShadow = true;
      coop.add(walls);
      const coopRoof = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.12, 3.65), metalRoofMat);
      coopRoof.position.y = 2.44;
      coopRoof.rotation.z = -0.14;
      coopRoof.castShadow = true;
      coop.add(coopRoof);

      // Sloped wooden duck/poultry ramp leading toward the pond edge (Photo 1 signature!)
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 0.55), woodMat);
      ramp.position.set(1.65, 0.72, 0.45);
      ramp.rotation.z = -0.34;
      ramp.castShadow = true;
      coop.add(ramp);

      pondGroup.add(coop);
    }
  });

  // Pondside Fish Feeding Shelter & Timber Deck (Photo 2!)
  const feedHut = new THREE.Group();
  feedHut.position.set(14.0, 0, -4.5);
  const hutFloor = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 4.4), woodMat);
  hutFloor.position.y = 0.11;
  feedHut.add(hutFloor);
  const hutWalls = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.9, 3.6), woodMat);
  hutWalls.position.y = 1.12;
  hutWalls.castShadow = true;
  feedHut.add(hutWalls);
  const hutRoofL = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 4.2), metalRoofMat);
  hutRoofL.position.set(-0.85, 2.52, 0);
  hutRoofL.rotation.z = 0.45;
  hutRoofL.castShadow = true;
  feedHut.add(hutRoofL);
  const hutRoofR = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 4.2), metalRoofMat);
  hutRoofR.position.set(0.85, 2.52, 0);
  hutRoofR.rotation.z = -0.45;
  hutRoofR.castShadow = true;
  feedHut.add(hutRoofR);
  pondGroup.add(feedHut);

  createHitBox(13.0, 3.2, 22.0, 21.8, 0, 1.0, 'fish_pond', root, interactables);

  // =========================================================================
  // 7. CROP CULTIVATION FIELDS (RICE, MAIZE, WHEAT, VEGETABLES, ORCHARD)
  // =========================================================================
  // Helper to build instanced crop fields cleanly
  const createInstancedCropLayer = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    items: { x: number; y: number; z: number; ry: number; sx: number; sy: number; sz: number }[],
    kind: CropVisualLayer['kind']
  ) => {
    const inst = new THREE.InstancedMesh(geo, mat, items.length);
    inst.castShadow = !isSoftwareGl;
    inst.receiveShadow = true;
    items.forEach((it, i) => {
      _tmpObj.position.set(it.x, it.y, it.z);
      _tmpObj.rotation.set(0, it.ry, 0);
      _tmpObj.scale.set(it.sx, it.sy, it.sz);
      _tmpObj.updateMatrix();
      inst.setMatrixAt(i, _tmpObj.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    root.add(inst);
    cropLayers.push({ mesh: inst, baseMatrices: items, kind });
  };

  // A. RICE PADDY CULTIVATION AREA (Far West: X -34..-26, Z -21..-5)
  zoneCenters.rice_field = new THREE.Vector3(-30.0, 0.6, -13.0);
  const riceSoil = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.12, 16.5), soilMat);
  riceSoil.position.set(-30.0, 0.06, -13.0);
  riceSoil.receiveShadow = true;
  root.add(riceSoil);
  // Shallow standing paddy water sheet
  const riceWater = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 16.1), waterPondMat);
  riceWater.rotation.x = -Math.PI / 2;
  riceWater.position.set(-30.0, 0.14, -13.0);
  root.add(riceWater);
  // Earthen bund borders
  for (const bz of [-21.2, -13.0, -4.8]) {
    const bund = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.28, 0.45), grassMat);
    bund.position.set(-30.0, 0.14, bz);
    root.add(bund);
  }
  const riceItems: CropVisualLayer['baseMatrices'] = [];
  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 8; c++) {
      riceItems.push({
        x: -33.2 + c * 0.92 + ((r % 2) * 0.15),
        y: 0.14,
        z: -20.2 + r * 1.03,
        ry: (r * 0.7 + c) % 6.28,
        sx: 0.9 + ((r + c) % 3) * 0.1,
        sy: 1.0,
        sz: 0.9 + ((r + c) % 3) * 0.1,
      });
    }
  }
  const riceGeo = new THREE.ConeGeometry(0.24, 1.05, 5);
  riceGeo.translate(0, 0.52, 0);
  createInstancedCropLayer(
    riceGeo,
    new THREE.MeshStandardMaterial({ color: 0x62a840, roughness: 0.82 }),
    riceItems,
    'rice'
  );
  createHitBox(8.6, 1.8, 17.0, -30.0, 0, -13.0, 'rice_field', root, interactables);

  // B. MAIZE FIELD (North-Center West: X -8.2..-0.4, Z -21.5..-12.0)
  zoneCenters.maize_field = new THREE.Vector3(-4.3, 1.0, -16.8);
  const maizePad = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.16, 9.5), soilMat);
  maizePad.position.set(-4.3, 0.08, -16.8);
  maizePad.receiveShadow = true;
  root.add(maizePad);

  const maizeItems: CropVisualLayer['baseMatrices'] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 10; col++) {
      maizeItems.push({
        x: -7.6 + row * 0.95,
        y: 0.16,
        z: -20.8 + col * 0.89,
        ry: (row + col) * 0.5,
        sx: 0.95,
        sy: 0.9 + ((row + col) % 3) * 0.12,
        sz: 0.95,
      });
    }
  }
  const maizeStalkGeo = new THREE.CylinderGeometry(0.06, 0.14, 1.85, 6);
  maizeStalkGeo.translate(0, 0.92, 0);
  createInstancedCropLayer(
    maizeStalkGeo,
    new THREE.MeshStandardMaterial({ color: 0x3f8434, roughness: 0.8 }),
    maizeItems,
    'maize'
  );
  createHitBox(8.0, 2.4, 9.8, -4.3, 0, -16.8, 'maize_field', root, interactables);

  // C. WHEAT FIELD (North-Center East: X +0.6..+8.4, Z -21.5..-12.0)
  zoneCenters.wheat_field = new THREE.Vector3(4.5, 0.9, -16.8);
  const wheatPad = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.16, 9.5), soilMat);
  wheatPad.position.set(4.5, 0.08, -16.8);
  wheatPad.receiveShadow = true;
  root.add(wheatPad);

  const wheatItems: CropVisualLayer['baseMatrices'] = [];
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 12; col++) {
      wheatItems.push({
        x: 1.1 + row * 0.84,
        y: 0.16,
        z: -20.9 + col * 0.74,
        ry: (row * 1.1 + col) % 6.28,
        sx: 1.0,
        sy: 0.9 + ((row + col) % 3) * 0.08,
        sz: 1.0,
      });
    }
  }
  const wheatGeo = new THREE.ConeGeometry(0.28, 1.18, 5);
  wheatGeo.translate(0, 0.59, 0);
  createInstancedCropLayer(
    wheatGeo,
    new THREE.MeshStandardMaterial({ color: 0x6ea63c, roughness: 0.84 }),
    wheatItems,
    'wheat'
  );
  createHitBox(8.0, 2.0, 9.8, 4.5, 0, -16.8, 'wheat_field', root, interactables);

  // D. DRIP-IRRIGATED VEGETABLE GARDEN (East Center: X +8.2..+12.8, Z -4.5..+9.0 — Photo 1!)
  zoneCenters.vegetable_garden = new THREE.Vector3(10.5, 0.7, 3.0);
  const vegBedCoords = [
    { x: 10.5, z: -2.0 },
    { x: 10.5, z: 1.2 },
    { x: 10.5, z: 4.4 },
    { x: 10.5, z: 7.6 },
  ];
  const vegItems: CropVisualLayer['baseMatrices'] = [];
  const tomatoFruitItems: CropVisualLayer['baseMatrices'] = [];

  vegBedCoords.forEach((vb, bIdx) => {
    const bedSoil = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.22, 2.3), soilMat);
    bedSoil.position.set(vb.x, 0.11, vb.z);
    bedSoil.receiveShadow = true;
    root.add(bedSoil);

    // Visible black HDPE drip lines running along each vegetable bed (Photo 1!)
    for (const dz of [-0.55, 0.55]) {
      const dripTube = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 4.35, 6), blackHdpeMat);
      dripTube.rotation.z = Math.PI / 2;
      dripTube.position.set(vb.x, 0.25, vb.z + dz);
      root.add(dripTube);
    }

    for (let c = 0; c < 6; c++) {
      for (let r = 0; r < 2; r++) {
        const px = vb.x - 1.75 + c * 0.7;
        const pz = vb.z - 0.55 + r * 1.1;
        vegItems.push({
          x: px,
          y: 0.22,
          z: pz,
          ry: (c + r) * 0.8,
          sx: bIdx % 2 === 0 ? 1.15 : 0.9,
          sy: bIdx % 2 === 0 ? 0.75 : 1.15,
          sz: bIdx % 2 === 0 ? 1.15 : 0.9,
        });
        if (bIdx % 2 === 1) {
          tomatoFruitItems.push({
            x: px + 0.14,
            y: 0.62,
            z: pz + 0.12,
            ry: 0,
            sx: 1,
            sy: 1,
            sz: 1,
          });
        }
      }
    }
  });

  const cabbageGeo = new THREE.DodecahedronGeometry(0.28, 1);
  cabbageGeo.translate(0, 0.24, 0);
  createInstancedCropLayer(
    cabbageGeo,
    new THREE.MeshStandardMaterial({ color: 0x4ca644, roughness: 0.78 }),
    vegItems,
    'vegetable'
  );
  const tomatoGeo = new THREE.SphereGeometry(0.09, 8, 8);
  createInstancedCropLayer(
    tomatoGeo,
    new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.32 }),
    tomatoFruitItems,
    'tomatoFruit'
  );
  createHitBox(5.2, 1.5, 13.0, 10.5, 0, 2.8, 'vegetable_garden', root, interactables);

  // E. FRUIT ORCHARD (South-West Quadrant: X -25..-15, Z +5.5..+14.5 — Photo 2!)
  zoneCenters.fruit_orchard = new THREE.Vector3(-20.0, 2.0, 10.0);
  const orchardFruitItems: CropVisualLayer['baseMatrices'] = [];
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5d4129, roughness: 0.92 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: 0x3b7a35, roughness: 0.82 });

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const ox = -24.5 + col * 3.0;
      const oz = 6.5 + row * 3.2;
      const tree = new THREE.Group();
      tree.position.set(ox, 0, oz);
      // Root basin ring
      const basinRing = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.85, 0.08, 12), soilMat);
      basinRing.position.y = 0.04;
      tree.add(basinRing);
      // Trunk
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.45, 8), trunkMat);
      trunk.position.y = 0.72;
      trunk.castShadow = true;
      tree.add(trunk);
      // 3-lobe organic canopy
      const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 1), canopyMat);
      c1.position.set(0, 2.05, 0);
      c1.castShadow = true;
      tree.add(c1);
      const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 1), canopyMat);
      c2.position.set(0.5, 1.85, 0.35);
      tree.add(c2);
      const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 1), canopyMat);
      c3.position.set(-0.45, 1.9, -0.35);
      tree.add(c3);
      root.add(tree);

      // 3 ripe citrus/mango fruits per tree
      for (let f = 0; f < 3; f++) {
        const a = f * 2.1 + col;
        orchardFruitItems.push({
          x: ox + Math.cos(a) * 0.85,
          y: 1.9 + (f % 2) * 0.32,
          z: oz + Math.sin(a) * 0.85,
          ry: 0,
          sx: 1,
          sy: 1,
          sz: 1,
        });
      }
    }
  }
  const fruitGeo = new THREE.SphereGeometry(0.14, 8, 8);
  createInstancedCropLayer(
    fruitGeo,
    new THREE.MeshStandardMaterial({ color: 0xee8a1e, roughness: 0.36 }),
    orchardFruitItems,
    'orchardFruit'
  );
  createHitBox(11.5, 3.6, 9.5, -20.0, 0, 9.8, 'fruit_orchard', root, interactables);

  // =========================================================================
  // 8. SMART GREENHOUSE & SEEDLING NURSERY (NORTH-EAST: X +10..+17, Z -19..-11)
  // =========================================================================
  const ghGroup = new THREE.Group();
  ghGroup.position.set(13.4, 0, -16.2);
  root.add(ghGroup);
  zoneCenters.greenhouse = new THREE.Vector3(13.4, 1.8, -16.2);

  // Concrete perimeter foundation
  const ghFloor = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.16, 8.0), concreteMat);
  ghFloor.position.y = 0.08;
  ghFloor.receiveShadow = true;
  ghGroup.add(ghFloor);

  // Interior seedling benches packed with young green trays
  for (const bx of [-1.45, 1.45]) {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.72, 6.2), woodMat);
    bench.position.set(bx, 0.44, 0);
    ghGroup.add(bench);
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(1.3, 0.24, 5.8),
      new THREE.MeshStandardMaterial({ color: 0x4caf50, roughness: 0.8 })
    );
    tray.position.set(bx, 0.92, 0);
    ghGroup.add(tray);
  }

  // Arched polycarbonate roof shell + steel ribs
  const ghShell = new THREE.Mesh(
    new THREE.CylinderGeometry(2.75, 2.75, 7.8, 18, 1, false, 0, Math.PI),
    glassMat
  );
  ghShell.rotation.z = Math.PI / 2;
  ghShell.rotation.y = Math.PI / 2;
  ghShell.position.y = 1.15;
  ghShell.renderOrder = 2;
  ghGroup.add(ghShell);

  const ghSideL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 7.8), glassMat);
  ghSideL.position.set(-2.72, 0.65, 0);
  ghGroup.add(ghSideL);
  const ghSideR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 7.8), glassMat);
  ghSideR.position.set(2.72, 0.65, 0);
  ghGroup.add(ghSideR);

  for (let i = 0; i < 6; i++) {
    const zRib = -3.8 + i * 1.52;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(2.76, 0.055, 6, 18, Math.PI), steelMat);
    arch.position.set(0, 1.15, zRib);
    ghGroup.add(arch);
  }

  // 2 Spinning Ventilation Exhaust Fans on South & North gables
  for (const fz of [3.95, -3.95]) {
    const fanHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.2, 16), steelMat);
    fanHousing.rotation.x = Math.PI / 2;
    fanHousing.position.set(0, 2.45, fz);
    ghGroup.add(fanHousing);

    const blades = new THREE.Group();
    blades.position.set(0, 2.45, fz + (fz > 0 ? 0.12 : -0.12));
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.44, 0.03),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.3 })
      );
      blade.position.y = 0.22;
      const holder = new THREE.Group();
      holder.rotation.z = (b * Math.PI) / 2;
      holder.add(blade);
      blades.add(holder);
    }
    ghGroup.add(blades);
    greenhouseFans.push(blades);
  }

  // Adjacent outdoor shaded seedling nursery table
  const nurseryTable = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.72, 3.2), woodMat);
  nurseryTable.position.set(4.5, 0.36, 1.8);
  nurseryTable.castShadow = true;
  ghGroup.add(nurseryTable);
  const nurseryPlants = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.25, 2.9),
    new THREE.MeshStandardMaterial({ color: 0x67b84b, roughness: 0.85 })
  );
  nurseryPlants.position.set(4.5, 0.84, 1.8);
  ghGroup.add(nurseryPlants);

  createHitBox(8.5, 4.2, 8.6, 14.5, 0, -16.2, 'greenhouse', root, interactables);

  // =========================================================================
  // 9. TWIN METALLIC GRAIN SILOS, EQUIPMENT BARN & TRACTOR (NE — PHOTO 2)
  // =========================================================================
  const siloGroup = new THREE.Group();
  siloGroup.position.set(24.0, 0, -17.0);
  root.add(siloGroup);
  zoneCenters.silos_barn = new THREE.Vector3(24.0, 2.5, -17.0);

  for (const sx of [-2.4, 0.8]) {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.55, 0.3, 20), concreteMat);
    base.position.set(sx, 0.15, -1.2);
    siloGroup.add(base);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 5.2, 24), siloMat);
    body.position.set(sx, 2.9, -1.2);
    body.castShadow = true;
    body.receiveShadow = true;
    siloGroup.add(body);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.52, 1.35, 24), siloMat);
    roof.position.set(sx, 6.18, -1.2);
    roof.castShadow = true;
    siloGroup.add(roof);
  }
  // Overhead steel catwalk between twin silos
  const catwalk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 0.6), steelMat);
  catwalk.position.set(-0.8, 5.8, -1.2);
  siloGroup.add(catwalk);

  // Open-Bay Equipment Barn beside silos
  const eqBarn = new THREE.Group();
  eqBarn.position.set(4.5, 0, -0.5);
  const eqBack = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.2, 0.25), whiteBarnMat);
  eqBack.position.set(0, 1.6, -2.4);
  eqBack.castShadow = true;
  eqBarn.add(eqBack);
  for (const sx of [-2.5, 2.5]) {
    const sideW = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.2, 5.0), whiteBarnMat);
    sideW.position.set(sx, 1.6, 0);
    sideW.castShadow = true;
    eqBarn.add(sideW);
  }
  const eqRoofL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 5.4), metalRoofMat);
  eqRoofL.position.set(-1.35, 3.65, 0);
  eqRoofL.rotation.z = 0.32;
  eqRoofL.castShadow = true;
  eqBarn.add(eqRoofL);
  const eqRoofR = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 5.4), metalRoofMat);
  eqRoofR.position.set(1.35, 3.65, 0);
  eqRoofR.rotation.z = -0.32;
  eqRoofR.castShadow = true;
  eqBarn.add(eqRoofR);
  siloGroup.add(eqBarn);

  // Detailed Red Farm Tractor parked outside barn (Photo 2!)
  const tractor = new THREE.Group();
  tractor.position.set(4.6, 0, 3.8);
  tractor.rotation.y = -0.5;
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc83228, roughness: 0.35, metalness: 0.35 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.9 });
  const hood = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 1.8), redMat);
  hood.position.set(0, 1.05, 0.45);
  hood.castShadow = true;
  tractor.add(hood);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.25, 1.1), glassMat);
  cab.position.set(0, 1.65, -0.75);
  tractor.add(cab);
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.12, 1.2), redMat);
  cabRoof.position.set(0, 2.3, -0.75);
  tractor.add(cabRoof);
  for (const wx of [-0.75, 0.75]) {
    const rearTire = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.36, 14), tireMat);
    rearTire.rotation.z = Math.PI / 2;
    rearTire.position.set(wx, 0.62, -0.65);
    rearTire.castShadow = true;
    tractor.add(rearTire);
    const frontTire = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.26, 12), tireMat);
    frontTire.rotation.z = Math.PI / 2;
    frontTire.position.set(wx * 0.9, 0.42, 0.95);
    frontTire.castShadow = true;
    tractor.add(frontTire);
  }
  siloGroup.add(tractor);
  createHitBox(12.5, 6.8, 9.5, 25.5, 0, -16.8, 'silos_barn', root, interactables);

  // =========================================================================
  // 10. MODERN POULTRY BARNS + PICKUP TRUCK (WEST FLANK — PHOTO 2)
  // =========================================================================
  const barnGroup = new THREE.Group();
  root.add(barnGroup);
  zoneCenters.poultry_barns = new THREE.Vector3(-21.0, 1.8, -1.2);
  addRoadStrip(13.5, 12.0, -21.0, -1.2, gravelMat, 0.025);

  for (const bz of [-4.2, 1.4]) {
    const b = new THREE.Group();
    b.position.set(-21.2, 0, bz);
    const body = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.5, 3.6), whiteBarnMat);
    body.position.y = 1.25;
    body.castShadow = true;
    body.receiveShadow = true;
    b.add(body);
    const rfL = new THREE.Mesh(new THREE.BoxGeometry(10.9, 0.14, 2.35), metalRoofMat);
    rfL.position.set(0, 3.0, -0.95);
    rfL.rotation.x = -0.38;
    rfL.castShadow = true;
    b.add(rfL);
    const rfR = new THREE.Mesh(new THREE.BoxGeometry(10.9, 0.14, 2.35), metalRoofMat);
    rfR.position.set(0, 3.0, 0.95);
    rfR.rotation.x = 0.38;
    rfR.castShadow = true;
    b.add(rfR);
    // Open doorway bay
    const doorBay = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.85, 1.7), darkWoodMat);
    doorBay.position.set(5.26, 0.92, 0);
    b.add(doorBay);
    barnGroup.add(b);
  }

  // Free-range chickens pecking near barns
  for (let i = 0; i < 12; i++) {
    const ch = new THREE.Group();
    const cx = -15.5 + (i % 4) * 1.05;
    const cz = -3.8 + Math.floor(i / 4) * 2.2 + (i % 2) * 0.4;
    const cMat = new THREE.MeshStandardMaterial({
      color: i % 3 === 0 ? 0xf5f2ea : i % 3 === 1 ? 0x8f4e28 : 0x3b2c26,
      roughness: 0.85,
    });
    const cb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), cMat);
    cb.scale.set(1.2, 0.95, 0.9);
    cb.position.y = 0.2;
    ch.add(cb);
    const chHead = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), cMat);
    chHead.position.set(0.16, 0.34, 0);
    ch.add(chHead);
    ch.position.set(cx, 0, cz);
    ch.rotation.y = i * 1.3;
    root.add(ch);
    animals.push({ group: ch, baseY: 0, phase: i * 0.9, speed: 3.1 });
  }

  // Farm Utility Pickup Truck parked along West Road (Photo 2 detail!)
  const truck = new THREE.Group();
  truck.position.set(-12.6, 0, -3.0);
  const truckPaint = new THREE.MeshStandardMaterial({ color: 0x4c6273, roughness: 0.32, metalness: 0.55 });
  const tChassis = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.72, 3.8), truckPaint);
  tChassis.position.y = 0.72;
  tChassis.castShadow = true;
  truck.add(tChassis);
  const tCab = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.78, 1.45), truckPaint);
  tCab.position.set(0, 1.38, 0.35);
  tCab.castShadow = true;
  truck.add(tCab);
  const tWindshield = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.58, 1.5), glassMat);
  tWindshield.position.set(0, 1.38, 0.35);
  truck.add(tWindshield);
  for (const wx of [-0.82, 0.82]) {
    for (const wz of [-1.15, 1.15]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.24, 12), tireMat);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(wx, 0.36, wz);
      truck.add(wheel);
    }
  }
  barnGroup.add(truck);
  createHitBox(13.0, 3.8, 11.5, -20.5, 0, -1.2, 'poultry_barns', root, interactables);

  // =========================================================================
  // 11. ROTATIONAL LIVESTOCK PADDOCKS & FARM ENTRANCE (SOUTH — PHOTO 2)
  // =========================================================================
  const paddockGroup = new THREE.Group();
  root.add(paddockGroup);
  zoneCenters.livestock_paddock = new THREE.Vector3(0.0, 1.2, 17.8);

  const buildFenceRun = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const angle = Math.atan2(x2 - x1, z2 - z1);
    const posts = Math.max(2, Math.round(len / 2.2));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.95, 0.11), darkWoodMat);
      post.position.set(x1 + (x2 - x1) * t, 0.47, z1 + (z2 - z1) * t);
      post.castShadow = true;
      paddockGroup.add(post);
    }
    for (const ry of [0.36, 0.74]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, len), woodMat);
      rail.position.set((x1 + x2) / 2, ry, (z1 + z2) / 2);
      rail.rotation.y = angle;
      paddockGroup.add(rail);
    }
  };

  // Outer paddock perimeter + 4 subdivided grazing pens
  buildFenceRun(-10.0, 13.0, 11.0, 13.0);
  buildFenceRun(-10.0, 22.6, 11.0, 22.6);
  buildFenceRun(-10.0, 13.0, -10.0, 22.6);
  buildFenceRun(11.0, 13.0, 11.0, 22.6);
  buildFenceRun(0.5, 13.0, 0.5, 22.6); // Center N-S divider
  buildFenceRun(-10.0, 17.8, 11.0, 17.8); // Center E-W divider

  // Shaded wooden livestock shelter inside east pen
  const lsShelter = new THREE.Group();
  lsShelter.position.set(7.5, 0, 15.4);
  for (const lx of [-1.8, 1.8]) {
    for (const lz of [-1.2, 1.2]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.8, 0.15), darkWoodMat);
      p.position.set(lx, 0.9, lz);
      lsShelter.add(p);
    }
  }
  const lsRoof = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 3.0), metalRoofMat);
  lsRoof.position.y = 1.95;
  lsRoof.rotation.x = 0.12;
  lsRoof.castShadow = true;
  lsShelter.add(lsRoof);
  paddockGroup.add(lsShelter);

  // Water trough in west pen
  const trough = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.42, 0.75), concreteMat);
  trough.position.set(-7.5, 0.21, 15.2);
  paddockGroup.add(trough);
  const troughWater = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.55), waterPondMat);
  troughWater.rotation.x = -Math.PI / 2;
  troughWater.position.set(-7.5, 0.43, 15.2);
  paddockGroup.add(troughWater);

  // 24 Grazing Sheep across the 4 paddocks
  const woolMat = new THREE.MeshStandardMaterial({ color: 0xf0ede2, roughness: 0.92 });
  const darkHeadMat = new THREE.MeshStandardMaterial({ color: 0x3b332c, roughness: 0.85 });
  for (let i = 0; i < 24; i++) {
    const sheep = new THREE.Group();
    const penCol = i % 2;
    const penRow = Math.floor(i / 12);
    const localIdx = Math.floor((i % 12) / 2);
    const sx = (penCol === 0 ? -8.2 : 2.0) + (localIdx % 3) * 2.5 + ((i % 3) * 0.35);
    const sz = (penRow === 0 ? 14.3 : 19.2) + Math.floor(localIdx / 3) * 1.9;

    const sBody = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), woolMat);
    sBody.scale.set(1.3, 0.95, 0.88);
    sBody.position.y = 0.52;
    sBody.castShadow = true;
    sheep.add(sBody);

    const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), darkHeadMat);
    sHead.position.set(0.52, 0.58, 0);
    sheep.add(sHead);

    for (const lx of [-0.25, 0.25]) {
      for (const lz of [-0.18, 0.18]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.38, 6), darkHeadMat);
        leg.position.set(lx, 0.19, lz);
        sheep.add(leg);
      }
    }
    sheep.position.set(sx, 0, sz);
    sheep.rotation.y = (i * 1.7) % 6.28;
    root.add(sheep);
    animals.push({ group: sheep, baseY: 0, phase: i * 0.65, speed: 1.5 });
  }
  createHitBox(22.0, 2.5, 10.5, 0.5, 0, 17.8, 'livestock_paddock', root, interactables);

  // Main Farm Entrance Archway Gate + Small Wooden Footbridge
  const gateGroup = new THREE.Group();
  gateGroup.position.set(-12.6, 0, 24.4);
  for (const gx of [-2.2, 2.2]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.6, 0.32), darkWoodMat);
    post.position.set(gx, 1.8, 0);
    post.castShadow = true;
    gateGroup.add(post);
  }
  const crossBar = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.45, 0.26), new THREE.MeshStandardMaterial({ color: 0x1b4332, roughness: 0.6 }));
  crossBar.position.set(0, 3.45, 0);
  crossBar.castShadow = true;
  gateGroup.add(crossBar);
  root.add(gateGroup);

  // Small Wooden Bridge over the drainage channel at East Path (X: 14.0, Z: 11.2)
  const bridge = new THREE.Group();
  bridge.position.set(14.0, 0.08, 11.2);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 2.2), woodMat);
  deck.position.y = 0.16;
  deck.castShadow = true;
  bridge.add(deck);
  for (const bz of [-1.0, 1.0]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.1), darkWoodMat);
    rail.position.set(0, 0.85, bz);
    bridge.add(rail);
    for (const bx of [-1.4, 0, 1.4]) {
      const bp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.1), darkWoodMat);
      bp.position.set(bx, 0.46, bz);
      bridge.add(bp);
    }
  }
  root.add(bridge);

  // =========================================================================
  // 12. SMART WEATHER STATION, CONTROLLER & FIELD IOT SENSORS
  // =========================================================================
  const wxGroup = new THREE.Group();
  wxGroup.position.set(5.6, 0, -4.5);
  root.add(wxGroup);
  zoneCenters.weather_station = new THREE.Vector3(5.6, 2.0, -4.5);

  const wxPad = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.15, 2.0), concreteMat);
  wxPad.position.y = 0.07;
  wxGroup.add(wxPad);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.8, 8), steelMat);
  mast.position.set(-0.3, 1.95, 0);
  mast.castShadow = true;
  wxGroup.add(mast);
  const crossArm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.06), steelMat);
  crossArm.position.set(-0.3, 3.45, 0);
  wxGroup.add(crossArm);

  // Spinning 3-cup anemometer
  const anemometerHead = new THREE.Group();
  anemometerHead.position.set(-0.3, 3.92, 0);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = (i * Math.PI * 2) / 3;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.34, 6), steelMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.x = 0.17;
    arm.add(rod);
    const cup = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 8, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: 0xd9822b, roughness: 0.4 })
    );
    cup.position.x = 0.34;
    arm.add(cup);
    anemometerHead.add(arm);
  }
  wxGroup.add(anemometerHead);

  // Smart Irrigation Controller Cabinet beside Weather Mast
  const ctrlCab = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.45, 0.45), whiteBarnMat);
  ctrlCab.position.set(0.45, 0.85, 0.15);
  ctrlCab.castShadow = true;
  wxGroup.add(ctrlCab);
  const ctrlScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.34, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0x0f3d2e,
      emissive: 0x10b981,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    })
  );
  ctrlScreen.position.set(0.45, 1.25, 0.38);
  wxGroup.add(ctrlScreen);
  createHitBox(2.6, 4.2, 2.6, 5.6, 0, -4.5, 'weather_station', root, interactables);

  // Field Soil Moisture & Temperature Sensor Probes
  const sensorLocations: [number, number, number][] = [
    [-4.3, 0.16, -12.5], // Maize probe
    [4.5, 0.16, -12.5], // Wheat probe
    [-26.5, 0.14, -12.5], // Rice probe
    [10.5, 0.22, 4.4], // Vegetable probe
  ];
  zoneCenters.soil_sensor_node = new THREE.Vector3(0.5, 1.0, -12.5);
  sensorLocations.forEach(([sx, sy, sz], i) => {
    const probe = new THREE.Group();
    probe.position.set(sx, sy, sz);
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.05, 6), pvcWhiteMat);
    stake.position.y = 0.52;
    probe.add(stake);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.24), solarFaceMat);
    cap.position.y = 1.08;
    cap.rotation.x = 0.25;
    probe.add(cap);
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x10b981, emissiveIntensity: 0.8 })
    );
    led.position.y = 1.18;
    probe.add(led);
    root.add(probe);
    if (i < 2) {
      createHitBox(1.4, 1.6, 1.4, sx, sy, sz, 'soil_sensor_node', root, interactables);
    }
  });

  // =========================================================================
  // 13. VISIBLE WATER PIPELINES, IRRIGATION SPRINKLERS, RECYCLING & POWER BUS
  // =========================================================================
  const pipesGroup = new THREE.Group();
  root.add(pipesGroup);

  // Main Supply Line: Elevated Blue Tanks -> Black HDPE Tank -> Pump Station -> Distribution Header
  const tankToPumpCurve = buildPipeTube(
    [
      [24.3, 2.3, 18.4],
      [21.8, 2.2, 18.0],
      [20.6, 0.55, 15.8],
      [18.2, 0.62, 15.8],
    ],
    0.13,
    mainWaterPipeMat,
    pipesGroup
  );
  addPulseTrack(tankToPumpCurve, 5, 0x38bdf8, 0.18, 0.34, 'mainWater', pipesGroup, flowTracks);

  // Main Distribution Header: Pump -> North-South Corridor -> Vegetable Beds -> Maize & Wheat Fields
  const pumpToFieldsCurve = buildPipeTube(
    [
      [16.8, 0.62, 15.8],
      [13.4, 0.32, 15.4],
      [13.4, 0.28, 7.6],
      [13.4, 0.28, -2.0],
      [13.4, 0.28, -11.2],
      [4.5, 0.28, -11.5],
      [-4.3, 0.28, -11.5],
    ],
    0.12,
    mainWaterPipeMat,
    pipesGroup,
    64
  );
  addPulseTrack(pumpToFieldsCurve, 12, 0x38bdf8, 0.19, 0.24, 'mainWater', pipesGroup, flowTracks);

  // Drip Lateral Supply Branches into Vegetable Beds
  const dripBranchCurve = buildPipeTube(
    [
      [13.4, 0.28, 7.6],
      [10.5, 0.28, 7.6],
      [8.4, 0.28, 4.4],
      [10.5, 0.28, 1.2],
      [12.4, 0.28, -2.0],
    ],
    0.075,
    blackHdpeMat,
    pipesGroup,
    40
  );
  addPulseTrack(dripBranchCurve, 8, 0x22d3ee, 0.14, 0.28, 'drip', pipesGroup, flowTracks);

  // Pond Water-Reuse & Drainage Recycling Channel Loop -> Biofilter -> HDPE Reservoir
  const recycleCurve = buildPipeTube(
    [
      [18.0, 0.35, -7.2],
      [16.4, 0.32, 0.5],
      [16.4, 0.32, 9.0],
      [14.8, 0.42, 13.0],
      [17.6, 0.38, 13.8],
      [20.2, 0.55, 14.5],
    ],
    0.1,
    recyclingPipeMat,
    pipesGroup,
    52
  );
  addPulseTrack(recycleCurve, 9, 0x2dd4bf, 0.16, 0.22, 'recycling', pipesGroup, flowTracks);

  // Solar Electrical Power Bus: Solar Array -> Batteries -> Inverter -> Farmhouse Hub -> Pump Station
  const solarPowerCurve = buildPipeTube(
    [
      [-17.5, 0.9, -16.5],
      [-24.5, 0.7, -14.0],
      [-10.6, 0.85, -20.5],
      [-10.6, 0.35, -9.8],
      [5.6, 0.35, -5.2],
      [14.2, 0.35, 10.2],
      [17.4, 0.72, 15.8],
    ],
    0.075,
    energyCableMat,
    pipesGroup,
    64
  );
  addPulseTrack(solarPowerCurve, 12, 0xfbbf24, 0.17, 0.26, 'energy', pipesGroup, flowTracks);

  // 4 Rotating Overhead Irrigation Sprinklers in Maize & Wheat Plots
  const sprinklerCoords: [number, number][] = [
    [-6.0, -16.8],
    [-2.4, -16.8],
    [2.6, -16.8],
    [6.4, -16.8],
  ];
  sprinklerCoords.forEach(([sx, sz], idx) => {
    const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.55, 8), steelMat);
    riser.position.set(sx, 0.85, sz);
    pipesGroup.add(riser);

    const headG = new THREE.Group();
    headG.position.set(sx, 1.66, sz);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.07, 0.08), energyCableMat);
    headG.add(bar);
    pipesGroup.add(headG);

    const drops: THREE.Mesh[] = [];
    for (let d = 0; d < 12; d++) {
      const dm = new THREE.Mesh(dropletGeo, dropletMat);
      root.add(dm);
      drops.push(dm);
    }
    sprinklers.push({
      headGroup: headG,
      droplets: drops,
      origin: new THREE.Vector3(sx, 1.68, sz),
      phaseOffset: idx * 0.8,
    });
  });

  // Animated IoT Sensor Telemetry Signal Arcs to Central Monitoring Station
  const sensorArcGroup = new THREE.Group();
  root.add(sensorArcGroup);
  const hubAntenna = new THREE.Vector3(5.6, 3.6, -4.5);
  const sensorTargets: THREE.Vector3[] = [
    new THREE.Vector3(-4.3, 1.2, -12.5),
    new THREE.Vector3(4.5, 1.2, -12.5),
    new THREE.Vector3(10.5, 1.3, 4.4),
    new THREE.Vector3(20.6, 3.3, 14.5),
    new THREE.Vector3(-17.5, 1.8, -16.0),
  ];
  const arcLineMat = new THREE.LineBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.42,
  });
  sensorTargets.forEach((pt) => {
    const mid = pt.clone().lerp(hubAntenna, 0.5);
    mid.y += 4.2;
    const curve = new THREE.CatmullRomCurve3([pt, mid, hubAntenna]);
    const pts = curve.getPoints(24);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    sensorArcGroup.add(new THREE.Line(lineGeo, arcLineMat));
    addPulseTrack(curve, 2, 0x34d399, 0.14, 0.35, 'sensor', sensorArcGroup, flowTracks);
  });

  // =========================================================================
  // 14. PERIMETER TROPICAL PALMS & DECIDUOUS TREES (INSTANCED FOR SPEED)
  // =========================================================================
  const palmPositions: [number, number][] = [];
  for (let i = 0; i < 24; i++) {
    const px = -8 + i * 2.2 + ((i % 3) - 1) * 0.8;
    const pz = -26.5 - (i % 4) * 2.4;
    palmPositions.push([px, pz]);
  }
  const palmTrunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 5.2, 7);
  palmTrunkGeo.translate(0, 2.6, 0);
  const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, trunkMat, palmPositions.length);
  const palmFrondGeo = new THREE.ConeGeometry(2.1, 1.35, 7);
  palmFrondGeo.translate(0, 5.2, 0);
  const palmCanopies = new THREE.InstancedMesh(
    palmFrondGeo,
    new THREE.MeshStandardMaterial({ color: 0x2e6f34, roughness: 0.84 }),
    palmPositions.length
  );
  palmPositions.forEach(([x, z], i) => {
    const y = terrainHeightAt(x, z);
    const s = 0.85 + (i % 4) * 0.12;
    _tmpObj.position.set(x, y, z);
    _tmpObj.rotation.set(0, i * 0.9, 0.06 * ((i % 2) * 2 - 1));
    _tmpObj.scale.set(s, s, s);
    _tmpObj.updateMatrix();
    palmTrunks.setMatrixAt(i, _tmpObj.matrix);
    palmCanopies.setMatrixAt(i, _tmpObj.matrix);
  });
  palmTrunks.instanceMatrix.needsUpdate = true;
  palmCanopies.instanceMatrix.needsUpdate = true;
  palmTrunks.computeBoundingSphere();
  palmCanopies.computeBoundingSphere();
  root.add(palmTrunks, palmCanopies);

  // Deciduous Perimeter Shade Trees along West, East & Distant Ridges
  const shadeCoords: [number, number][] = [
    [-36, -24], [-38, -16], [-39, -6], [-37, 6], [-36, 16], [-32, 26],
    [-22, 29], [16, 28], [28, 27], [35, 16], [36, 2], [35, -12],
    [-28, -28], [-16, -29], [36, -24], [42, -8], [-44, 2],
  ];
  const shadeTrunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 2.6, 7);
  shadeTrunkGeo.translate(0, 1.3, 0);
  const shadeCrownGeo = new THREE.DodecahedronGeometry(2.1, 1);
  shadeCrownGeo.translate(0, 3.8, 0);
  const shadeTrunks = new THREE.InstancedMesh(shadeTrunkGeo, trunkMat, shadeCoords.length);
  const shadeCrowns = new THREE.InstancedMesh(
    shadeCrownGeo,
    new THREE.MeshStandardMaterial({ color: 0x356e32, roughness: 0.85 }),
    shadeCoords.length
  );
  shadeCoords.forEach(([x, z], i) => {
    const y = terrainHeightAt(x, z);
    const sc = 0.88 + (i % 4) * 0.14;
    _tmpObj.position.set(x, y, z);
    _tmpObj.rotation.set(0, i * 1.1, 0);
    _tmpObj.scale.set(sc, sc, sc);
    _tmpObj.updateMatrix();
    shadeTrunks.setMatrixAt(i, _tmpObj.matrix);
    shadeCrowns.setMatrixAt(i, _tmpObj.matrix);
    _tmpColor.setHex(i % 2 === 0 ? 0x356e32 : 0x458038);
    shadeCrowns.setColorAt(i, _tmpColor);
  });
  shadeTrunks.instanceMatrix.needsUpdate = true;
  shadeCrowns.instanceMatrix.needsUpdate = true;
  if (shadeCrowns.instanceColor) shadeCrowns.instanceColor.needsUpdate = true;
  shadeTrunks.computeBoundingSphere();
  shadeCrowns.computeBoundingSphere();
  root.add(shadeTrunks, shadeCrowns);

  // Subtle Ground Selection Highlight Ring (shows cleanly under clicked component)
  const selectionRing = new THREE.Mesh(
    new THREE.RingGeometry(2.2, 2.6, 36),
    new THREE.MeshBasicMaterial({
      color: 0xd9822b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
    })
  );
  selectionRing.rotation.x = -Math.PI / 2;
  selectionRing.position.y = 0.09;
  selectionRing.visible = false;
  root.add(selectionRing);

  return {
    root,
    interactables,
    textures,
    solarTilters,
    batteryBars,
    waterLevelBars,
    pumpFlywheel,
    greenhouseFans,
    anemometerHead,
    flowTracks,
    sprinklers,
    aerators,
    fishes,
    ducks,
    animals,
    cropLayers,
    sensorArcGroup,
    pipeWaterMaterials: [mainWaterPipeMat],
    recyclingPipeMaterial: recyclingPipeMat,
    energyCableMaterial: energyCableMat,
    selectionRing,
    zoneCenters,
    currentGrowthScale: CROP_STAGE_META.vegetative.scaleFactor,
    lastAppliedStage: null,
    dispose: () => {
      textures.dispose();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Line).isLine) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mt) => mt.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
    },
  };
}

// Per-frame animation updater — zero allocations, smooth physics-damped visual coupling
export function updateSmartEcoFarmScene(
  handles: SmartEcoFarmSceneHandles,
  controls: SimulatorControlsState,
  batteryPct: number,
  reservoirPct: number,
  selectedZoneId: string | null,
  elapsed: number,
  dt: number
): void {
  const hasPower = controls.solarPowerOn || batteryPct > 8;
  const pumpRunning = controls.waterPumpOn && hasPower && reservoirPct > 6;
  const irrigationActive = controls.irrigationOn && pumpRunning;
  const sprinklersActive = controls.sprinklersOn && irrigationActive;
  const recyclingActive = controls.waterRecyclingOn && pumpRunning;
  const ventActive = controls.greenhouseVentOn && hasPower;

  // 1. Scroll pond & paddy water texture smoothly for living water sheen
  handles.textures.waterSurface.offset.x = (elapsed * 0.032) % 1;
  handles.textures.waterSurface.offset.y = (elapsed * 0.022) % 1;

  // 2. Smoothly adjust Solar Panel tilt orientation
  const targetTiltRad = THREE.MathUtils.degToRad(controls.solarTiltDeg);
  for (let i = 0; i < handles.solarTilters.length; i++) {
    handles.solarTilters[i].rotation.x = THREE.MathUtils.damp(
      handles.solarTilters[i].rotation.x,
      targetTiltRad,
      5,
      dt
    );
  }

  // 3. Battery charge bar height + subtle charging glow
  const batFrac = Math.max(0.08, Math.min(1, batteryPct / 100));
  for (let i = 0; i < handles.batteryBars.length; i++) {
    const bar = handles.batteryBars[i];
    bar.scale.y = batFrac;
    bar.position.y = 0.56 + 0.44 * batFrac;
    const mat = bar.material as THREE.MeshStandardMaterial;
    mat.color.setHex(batteryPct > 35 ? 0x38d39f : batteryPct > 18 ? 0xf59e0b : 0xef4444);
    mat.emissiveIntensity = controls.solarPowerOn ? 0.65 + Math.sin(elapsed * 3) * 0.2 : 0.25;
  }

  // 4. Elevated water tank level indicator bars
  const resFrac = Math.max(0.08, Math.min(1, reservoirPct / 100));
  for (let i = 0; i < handles.waterLevelBars.length; i++) {
    const bar = handles.waterLevelBars[i];
    bar.scale.y = resFrac;
    bar.position.y = 2.6 + 0.75 * resFrac;
  }

  // 5. Solar water pump flywheel rotation
  if (pumpRunning) {
    handles.pumpFlywheel.rotation.x += dt * 11.5;
  }

  // 6. Greenhouse exhaust fans
  if (ventActive) {
    for (let i = 0; i < handles.greenhouseFans.length; i++) {
      handles.greenhouseFans[i].rotation.z += dt * 10.0;
    }
  }

  // 7. Weather mast 3-cup anemometer (always spins gently with breeze)
  handles.anemometerHead.rotation.y += dt * 2.6;

  // 8. Pipe, recycling, energy, and IoT telemetry flow pulses
  handles.sensorArcGroup.visible = controls.showSensorLinks;
  handles.energyCableMaterial.emissiveIntensity = controls.solarPowerOn ? 0.55 : 0.08;

  for (let t = 0; t < handles.flowTracks.length; t++) {
    const track = handles.flowTracks[t];
    let active = false;
    if (track.kind === 'mainWater') active = pumpRunning;
    else if (track.kind === 'drip') active = irrigationActive;
    else if (track.kind === 'recycling') active = recyclingActive;
    else if (track.kind === 'energy') active = controls.solarPowerOn || (hasPower && pumpRunning);
    else if (track.kind === 'sensor') active = controls.showSensorLinks;

    const count = track.pulses.length;
    for (let i = 0; i < count; i++) {
      const m = track.pulses[i];
      m.visible = active;
      if (active) {
        const u = (elapsed * track.speed + i / count) % 1;
        track.curve.getPointAt(u, _tmpVec);
        m.position.copy(_tmpVec);
      }
    }
  }

  // 9. Rotating overhead crop sprinklers & parabolic water droplets
  for (let s = 0; s < handles.sprinklers.length; s++) {
    const sp = handles.sprinklers[s];
    if (sprinklersActive) {
      sp.headGroup.rotation.y += dt * 3.8;
    }
    const baseAngle = sp.headGroup.rotation.y;
    for (let d = 0; d < sp.droplets.length; d++) {
      const drop = sp.droplets[d];
      drop.visible = sprinklersActive;
      if (sprinklersActive) {
        const armIdx = d % 2;
        const t = ((elapsed * 1.45 + d * 0.17 + sp.phaseOffset) % 1);
        const angle = baseAngle + armIdx * Math.PI + (d * 0.12);
        const radius = 0.25 + t * 2.35;
        const arcY = Math.sin(t * Math.PI) * 0.95 - t * 1.25;
        drop.position.set(
          sp.origin.x + Math.cos(angle) * radius,
          Math.max(0.2, sp.origin.y + arcY),
          sp.origin.z + Math.sin(angle) * radius
        );
      }
    }
  }

  // 10. Pond Aerator Splash Fountains
  for (let a = 0; a < handles.aerators.length; a++) {
    const aer = handles.aerators[a];
    for (let d = 0; d < aer.droplets.length; d++) {
      const drop = aer.droplets[d];
      drop.visible = pumpRunning;
      if (pumpRunning) {
        const t = (elapsed * 1.7 + d / aer.droplets.length + aer.phaseOffset) % 1;
        drop.position.set(
          aer.origin.x + aer.dir.x * t,
          aer.origin.y + aer.dir.y * t - 1.35 * t * t,
          aer.origin.z + aer.dir.z * t + Math.sin(d * 2.3) * 0.15 * t
        );
      }
    }
  }

  // 11. Natural Swimming Fish underwater + tail wag
  for (let i = 0; i < handles.fishes.length; i++) {
    const f = handles.fishes[i];
    const ang = elapsed * f.speed + f.phase;
    const x = f.center.x + Math.cos(ang) * f.radiusX;
    const z = f.center.z + Math.sin(ang) * f.radiusZ;
    const dx = -Math.sin(ang) * f.radiusX;
    const dz = Math.cos(ang) * f.radiusZ;
    f.group.position.set(x, f.center.y + Math.sin(ang * 2) * 0.03, z);
    f.group.rotation.y = Math.atan2(-dz, dx);
    f.tail.rotation.y = Math.sin(elapsed * 9 + f.phase) * 0.42;
  }

  // 12. Paddling Pond Ducks
  for (let i = 0; i < handles.ducks.length; i++) {
    const dk = handles.ducks[i];
    const ang = elapsed * dk.speed + dk.phase;
    const x = dk.center.x + Math.cos(ang) * dk.radiusX;
    const z = dk.center.z + Math.sin(ang * 1.3) * dk.radiusZ;
    const dx = -Math.sin(ang) * dk.radiusX;
    const dz = Math.cos(ang * 1.3) * 1.3 * dk.radiusZ;
    dk.group.position.set(x, dk.center.y + Math.sin(elapsed * 2.5 + dk.phase) * 0.025, z);
    dk.group.rotation.y = Math.atan2(-dz, dx);
  }

  // 13. Subtle natural grazing motion for sheep & free-range chickens
  for (let i = 0; i < handles.animals.length; i++) {
    const an = handles.animals[i];
    an.group.rotation.z = Math.sin(elapsed * an.speed + an.phase) * 0.06;
  }

  // 14. Smooth 4-Stage Crop Growth Animation (Seedling -> Vegetative -> Flowering -> Mature)
  const targetScale = CROP_STAGE_META[controls.cropGrowthStage].scaleFactor;
  const scaleDiff = Math.abs(handles.currentGrowthScale - targetScale);
  const stageChanged = handles.lastAppliedStage !== controls.cropGrowthStage;
  if (scaleDiff > 0.004 || stageChanged) {
    handles.currentGrowthScale = THREE.MathUtils.damp(
      handles.currentGrowthScale,
      targetScale,
      4.5,
      dt
    );
    const sc = handles.currentGrowthScale;
    const showFruits = controls.cropGrowthStage === 'flowering' || controls.cropGrowthStage === 'mature';
    const fruitScale = controls.cropGrowthStage === 'mature' ? 1.15 : showFruits ? 0.65 : 0.001;

    for (let l = 0; l < handles.cropLayers.length; l++) {
      const layer = handles.cropLayers[l];
      const isFruit = layer.kind === 'tomatoFruit' || layer.kind === 'orchardFruit';
      const mat = layer.mesh.material as THREE.MeshStandardMaterial;

      if (stageChanged) {
        if (layer.kind === 'wheat') {
          mat.color.setHex(
            controls.cropGrowthStage === 'seedling'
              ? 0x7bc950
              : controls.cropGrowthStage === 'vegetative'
                ? 0x5ca33a
                : controls.cropGrowthStage === 'flowering'
                  ? 0xa9b842
                  : 0xd9a838
          );
        } else if (layer.kind === 'rice') {
          mat.color.setHex(
            controls.cropGrowthStage === 'seedling'
              ? 0x76cc4b
              : controls.cropGrowthStage === 'vegetative'
                ? 0x4b9936
                : controls.cropGrowthStage === 'flowering'
                  ? 0x7eab3a
                  : 0xc9a83c
          );
        } else if (layer.kind === 'maize') {
          mat.color.setHex(
            controls.cropGrowthStage === 'mature' ? 0x6f9434 : 0x3f8434
          );
        } else if (layer.kind === 'orchardFruit') {
          mat.color.setHex(controls.cropGrowthStage === 'mature' ? 0xee7f18 : 0x8cc63f);
        }
      }

      for (let i = 0; i < layer.baseMatrices.length; i++) {
        const it = layer.baseMatrices[i];
        _tmpObj.position.set(it.x, it.y, it.z);
        _tmpObj.rotation.set(0, it.ry, 0);
        if (isFruit) {
          _tmpObj.scale.setScalar(fruitScale);
        } else {
          _tmpObj.scale.set(
            it.sx * (0.65 + sc * 0.35),
            it.sy * sc,
            it.sz * (0.65 + sc * 0.35)
          );
        }
        _tmpObj.updateMatrix();
        layer.mesh.setMatrixAt(i, _tmpObj.matrix);
      }
      layer.mesh.instanceMatrix.needsUpdate = true;
    }
    handles.lastAppliedStage = controls.cropGrowthStage;
  }

  // 15. Highlight Ring under selected inspectable zone
  if (selectedZoneId && handles.zoneCenters[selectedZoneId]) {
    _tmpVec2.copy(handles.zoneCenters[selectedZoneId]);
    handles.selectionRing.position.set(_tmpVec2.x, 0.09, _tmpVec2.z);
    handles.selectionRing.visible = true;
    handles.selectionRing.rotation.z = elapsed * 0.35;
  } else {
    handles.selectionRing.visible = false;
  }
}
