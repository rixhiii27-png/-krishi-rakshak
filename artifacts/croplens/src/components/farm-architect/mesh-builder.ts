import * as THREE from 'three';
import type { FarmObjectInstance } from './types';

export interface ProceduralTexturePack {
  grass: THREE.CanvasTexture;
  soil: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  solar: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  gravel: THREE.CanvasTexture;
  dispose: () => void;
}

export interface AnimatedRigHandles {
  windRotors: THREE.Object3D[];
  aerators: THREE.Object3D[];
  anemometers: THREE.Object3D[];
  waterPlanes: THREE.Mesh[];
  ducksAndFish: Array<{ mesh: THREE.Object3D; baseX: number; baseZ: number; phase: number; radius: number }>;
}

function makeCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function createProceduralTexturePack(maxAnisotropy: number): ProceduralTexturePack {
  const grass = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#6f9b53';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        const x = (i * 73) % s;
        const y = (i * 137) % s;
        ctx.fillStyle = i % 3 === 0 ? '#7aa85c' : i % 3 === 1 ? '#5e8844' : '#82ae64';
        ctx.fillRect(x, y, 3, 6);
      }
    },
    18,
    18,
    maxAnisotropy,
  );

  const soil = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#6a4b32';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        ctx.fillStyle = '#5a3d27';
        ctx.fillRect(0, y, s, 6);
        ctx.fillStyle = '#78573b';
        ctx.fillRect(0, y + 6, s, 4);
      }
      for (let i = 0; i < 400; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(40,24,14,0.35)' : 'rgba(145,112,82,0.28)';
        ctx.fillRect((i * 59) % s, (i * 97) % s, 3, 3);
      }
    },
    4,
    4,
    maxAnisotropy,
  );

  const water = makeCanvasTexture(
    256,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, '#1e88b5');
      grad.addColorStop(0.5, '#2498c7');
      grad.addColorStop(1, '#1878a3');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(220, 246, 255, 0.22)';
      ctx.lineWidth = 2;
      for (let y = 12; y < s; y += 20) {
        ctx.beginPath();
        for (let x = 0; x <= s; x += 16) {
          ctx.lineTo(x, y + Math.sin((x / s) * Math.PI * 4 + y) * 3);
        }
        ctx.stroke();
      }
    },
    3,
    3,
    maxAnisotropy,
  );

  const solar = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#143766';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#6fa3df';
      ctx.lineWidth = 2;
      const step = s / 8;
      for (let i = 0; i <= 8; i++) {
        ctx.beginPath();
        ctx.moveTo(i * step, 0);
        ctx.lineTo(i * step, s);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * step);
        ctx.lineTo(s, i * step);
        ctx.stroke();
      }
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 5;
      ctx.strokeRect(2, 2, s - 4, s - 4);
    },
    1,
    1,
    maxAnisotropy,
  );

  const roofTile = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#a84b31';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 16) {
        ctx.fillStyle = y % 32 === 0 ? '#974128' : '#b7573b';
        ctx.fillRect(0, y, s, 14);
        ctx.fillStyle = 'rgba(40,12,6,0.28)';
        ctx.fillRect(0, y + 14, s, 2);
      }
    },
    3,
    3,
    maxAnisotropy,
  );

  const gravel = makeCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#a59a89';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = i % 3 === 0 ? '#8c806f' : i % 3 === 1 ? '#bbb1a0' : '#7a6f60';
        ctx.fillRect((i * 47) % s, (i * 89) % s, 3, 3);
      }
    },
    6,
    2,
    maxAnisotropy,
  );

  return {
    grass,
    soil,
    water,
    solar,
    roofTile,
    gravel,
    dispose: () => {
      grass.dispose();
      soil.dispose();
      water.dispose();
      solar.dispose();
      roofTile.dispose();
      gravel.dispose();
    },
  };
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  castShadow = true,
  receiveShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addCylinder(
  parent: THREE.Object3D,
  rTop: number,
  rBot: number,
  h: number,
  segs: number,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  castShadow = true,
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, segs), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildPitchedRoof(
  parent: THREE.Object3D,
  w: number,
  d: number,
  wallH: number,
  ridgeH: number,
  mat: THREE.Material,
) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2 - 0.35, 0);
  shape.lineTo(0, ridgeH);
  shape.lineTo(w / 2 + 0.35, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: d + 0.6, bevelEnabled: false });
  geo.translate(0, 0, -(d + 0.6) / 2);
  const roof = new THREE.Mesh(geo, mat);
  roof.position.y = wallH;
  roof.castShadow = true;
  roof.receiveShadow = true;
  parent.add(roof);
  return roof;
}

function buildStylizedTree(
  parent: THREE.Object3D,
  x: number,
  z: number,
  scale: number,
  trunkMat: THREE.Material,
  leafMat1: THREE.Material,
  leafMat2: THREE.Material,
  fruitMat?: THREE.Material,
) {
  const tree = new THREE.Group();
  tree.position.set(x, 0, z);
  addCylinder(tree, 0.14 * scale, 0.24 * scale, 1.8 * scale, 7, trunkMat, 0, 0.9 * scale, 0);
  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.1 * scale, 1), leafMat1);
  c1.position.set(0, 2.2 * scale, 0);
  c1.castShadow = true;
  tree.add(c1);
  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.8 * scale, 1), leafMat2);
  c2.position.set(0.45 * scale, 2.55 * scale, 0.3 * scale);
  c2.castShadow = true;
  tree.add(c2);
  const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75 * scale, 1), leafMat1);
  c3.position.set(-0.4 * scale, 2.4 * scale, -0.3 * scale);
  c3.castShadow = true;
  tree.add(c3);
  if (fruitMat) {
    for (let f = 0; f < 4; f++) {
      const ang = (f / 4) * Math.PI * 2;
      const fr = new THREE.Mesh(new THREE.SphereGeometry(0.11 * scale, 6, 6), fruitMat);
      fr.position.set(Math.cos(ang) * 0.78 * scale, 1.95 * scale, Math.sin(ang) * 0.78 * scale);
      tree.add(fr);
    }
  }
  parent.add(tree);
}

function buildPalmTree(
  parent: THREE.Object3D,
  x: number,
  z: number,
  scale: number,
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  nutMat: THREE.Material,
) {
  const palm = new THREE.Group();
  palm.position.set(x, 0, z);
  const h = 4.2 * scale;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.13 * scale, 0.26 * scale, h, 8), trunkMat);
  trunk.position.y = h / 2;
  trunk.rotation.z = 0.06;
  trunk.castShadow = true;
  palm.add(trunk);

  const crown = new THREE.Group();
  crown.position.set(-0.12 * scale, h, 0);
  for (let i = 0; i < 7; i++) {
    const frond = new THREE.Mesh(new THREE.BoxGeometry(0.35 * scale, 0.06 * scale, 1.9 * scale), frondMat);
    const angle = (i / 7) * Math.PI * 2;
    frond.position.set(Math.sin(angle) * 0.8 * scale, 0.1 * scale, Math.cos(angle) * 0.8 * scale);
    frond.rotation.y = angle;
    frond.rotation.x = 0.42;
    frond.castShadow = true;
    crown.add(frond);
  }
  for (let c = 0; c < 3; c++) {
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.16 * scale, 7, 7), nutMat);
    const a = (c / 3) * Math.PI * 2;
    nut.position.set(Math.cos(a) * 0.22 * scale, -0.18 * scale, Math.sin(a) * 0.22 * scale);
    crown.add(nut);
  }
  palm.add(crown);
  parent.add(palm);
}

function buildDuck(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const duck = new THREE.Group();
  duck.position.set(x, y, z);
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xea8c24, roughness: 0.5 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), whiteMat);
  body.scale.set(1.3, 0.85, 0.9);
  duck.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), whiteMat);
  head.position.set(0.24, 0.2, 0);
  duck.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), beakMat);
  beak.rotation.z = -Math.PI / 2;
  beak.position.set(0.38, 0.19, 0);
  duck.add(beak);
  parent.add(duck);
  return duck;
}

/**
 * Builds a grounded (bottom-center pivoted at y=0), multi-part 3D agricultural structure
 * for any of the 38 supported component types.
 */
export function buildFarmObjectGroup(
  instance: FarmObjectInstance,
  textures: ProceduralTexturePack,
  animHandles: AnimatedRigHandles,
  isSelected: boolean,
): THREE.Group {
  const group = new THREE.Group();
  group.name = instance.id;
  group.userData = { instanceId: instance.id, type: instance.type };
  group.position.set(instance.position.x, 0, instance.position.z);
  group.rotation.y = THREE.MathUtils.degToRad(instance.rotationDeg || 0);

  const w = Math.max(1.5, instance.dimensions.width);
  const d = Math.max(1.5, instance.dimensions.depth);

  // Shared materials with varied PBR roughness & metalness
  const soilMat = new THREE.MeshStandardMaterial({ map: textures.soil, roughness: 0.92, metalness: 0.02 });
  const bundMat = new THREE.MeshStandardMaterial({ color: 0x7b6344, roughness: 0.95, metalness: 0.0 });
  const waterMat = new THREE.MeshStandardMaterial({
    map: textures.water,
    color: 0x2699c9,
    roughness: 0.14,
    metalness: 0.18,
    transparent: true,
    opacity: 0.92,
  });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9aa6b2, roughness: 0.32, metalness: 0.78 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x3b4856, roughness: 0.38, metalness: 0.7 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5233, roughness: 0.85, metalness: 0.04 });
  const creamWallMat = new THREE.MeshStandardMaterial({ color: 0xf1ebe0, roughness: 0.82, metalness: 0.02 });
  const roofMat = new THREE.MeshStandardMaterial({ map: textures.roofTile, roughness: 0.74, metalness: 0.08 });
  const whiteMetalRoof = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.45 });
  const solarMat = new THREE.MeshStandardMaterial({ map: textures.solar, roughness: 0.2, metalness: 0.55 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b472b, roughness: 0.92, metalness: 0.0 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x2c6f3b, roughness: 0.78, metalness: 0.02 });
  const leafMid = new THREE.MeshStandardMaterial({ color: 0x458f43, roughness: 0.74, metalness: 0.02 });
  const leafBright = new THREE.MeshStandardMaterial({ color: 0x62ab44, roughness: 0.72, metalness: 0.02 });

  let proxyHeight = 2.5;

  switch (instance.type) {
    case 'rice_paddy': {
      proxyHeight = 1.6;
      // Outer bund walls
      addBox(group, w, 0.36, 0.7, bundMat, 0, 0.18, -d / 2 + 0.35);
      addBox(group, w, 0.36, 0.7, bundMat, 0, 0.18, d / 2 - 0.35);
      addBox(group, 0.7, 0.36, d, bundMat, -w / 2 + 0.35, 0.18, 0);
      addBox(group, 0.7, 0.36, d, bundMat, w / 2 - 0.35, 0.18, 0);
      // Flooded water bed
      const waterMesh = addBox(group, w - 1.1, 0.16, d - 1.1, waterMat, 0, 0.14, 0, false, true);
      animHandles.waterPlanes.push(waterMesh);
      // Dense rice tussock rows via InstancedMesh
      const cols = Math.max(3, Math.min(14, Math.floor((w - 2) / 1.4)));
      const rows = Math.max(3, Math.min(12, Math.floor((d - 2) / 1.4)));
      const count = cols * rows;
      const tuftGeo = new THREE.ConeGeometry(0.28, 0.85, 5);
      const tuftMat = new THREE.MeshStandardMaterial({ color: 0x5ea83a, roughness: 0.75 });
      const inst = new THREE.InstancedMesh(tuftGeo, tuftMat, count);
      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();
      let idx = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const px = -((w - 2.6) / 2) + (cols > 1 ? (c / (cols - 1)) * (w - 2.6) : 0);
          const pz = -((d - 2.6) / 2) + (rows > 1 ? (r / (rows - 1)) * (d - 2.6) : 0);
          dummy.position.set(px, 0.52, pz);
          dummy.scale.set(0.9 + ((idx * 17) % 10) * 0.025, 0.85 + ((idx * 13) % 10) * 0.03, 0.9 + ((idx * 11) % 10) * 0.025);
          dummy.rotation.y = (idx * 0.7) % Math.PI;
          dummy.updateMatrix();
          inst.setMatrixAt(idx, dummy.matrix);
          tint.setHSL(0.27 + ((idx % 5) - 2) * 0.008, 0.56, 0.42 + (idx % 3) * 0.03);
          inst.setColorAt(idx, tint);
          idx++;
        }
      }
      inst.computeBoundingSphere();
      group.add(inst);
      // Sluice gate accent
      addBox(group, 1.1, 0.55, 0.35, metalMat, 0, 0.3, d / 2 - 0.3);
      // Animated foraging duck inside paddy
      const duck = buildDuck(group, -w * 0.2, 0.32, d * 0.15);
      animHandles.ducksAndFish.push({ mesh: duck, baseX: -w * 0.15, baseZ: d * 0.12, phase: 0.4, radius: Math.min(w, d) * 0.16 });
      break;
    }

    case 'wheat_field': {
      proxyHeight = 1.6;
      addBox(group, w, 0.2, d, soilMat, 0, 0.1, 0, false, true);
      const rows = Math.max(4, Math.min(12, Math.floor(d / 1.1)));
      const wheatMat = new THREE.MeshStandardMaterial({ color: 0xd9a838, roughness: 0.82 });
      const stalkMat = new THREE.MeshStandardMaterial({ color: 0xb99133, roughness: 0.85 });
      for (let r = 0; r < rows; r++) {
        const pz = -((d - 1.2) / 2) + (rows > 1 ? (r / (rows - 1)) * (d - 1.2) : 0);
        addBox(group, w - 0.9, 0.55, 0.55, stalkMat, 0, 0.45, pz);
        addBox(group, w - 0.9, 0.24, 0.62, wheatMat, 0, 0.82, pz);
      }
      break;
    }

    case 'vegetable_farm': {
      proxyHeight = 1.5;
      addBox(group, w, 0.14, d, bundMat, 0, 0.07, 0, false, true);
      const bedCount = Math.max(2, Math.min(7, Math.floor(d / 1.8)));
      const bedSpacing = (d - 1.2) / bedCount;
      const bedDepth = Math.max(0.75, bedSpacing * 0.66);
      const mulchMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.88 });
      const dripPipeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
      const tomatoMat = new THREE.MeshStandardMaterial({ color: 0xd93829, roughness: 0.45 });
      for (let b = 0; b < bedCount; b++) {
        const bz = -((d - 1.2) / 2) + bedSpacing * (b + 0.5);
        addBox(group, w - 1.2, 0.26, bedDepth, soilMat, 0, 0.24, bz);
        addBox(group, w - 1.3, 0.05, bedDepth * 0.85, mulchMat, 0, 0.39, bz, false, true);
        addCylinder(group, 0.04, 0.04, w - 1.4, 6, dripPipeMat, 0, 0.44, bz, false).rotation.z = Math.PI / 2;
        const plants = Math.max(3, Math.min(10, Math.floor((w - 2) / 1.5)));
        for (let p = 0; p < plants; p++) {
          const px = -((w - 2.2) / 2) + (plants > 1 ? (p / (plants - 1)) * (w - 2.2) : 0);
          const bush = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.32, 0),
            b % 2 === 0 ? leafMid : leafBright,
          );
          bush.position.set(px, 0.65, bz);
          bush.castShadow = true;
          group.add(bush);
          if (b % 2 === 0 && p % 2 === 0) {
            const fruit = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), tomatoMat);
            fruit.position.set(px + 0.12, 0.72, bz + 0.14);
            group.add(fruit);
          }
        }
      }
      break;
    }

    case 'coconut_grove': {
      proxyHeight = 5.4;
      addBox(group, w, 0.16, d, new THREE.MeshStandardMaterial({ color: 0x628c45, roughness: 0.9 }), 0, 0.08, 0, false, true);
      const cols = Math.max(2, Math.min(5, Math.floor(w / 4.2)));
      const rows = Math.max(2, Math.min(4, Math.floor(d / 4.2)));
      const nutMat = new THREE.MeshStandardMaterial({ color: 0x6a4b26, roughness: 0.7 });
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const px = -((w - 3.6) / 2) + (cols > 1 ? (c / (cols - 1)) * (w - 3.6) : 0);
          const pz = -((d - 3.6) / 2) + (rows > 1 ? (r / (rows - 1)) * (d - 3.6) : 0);
          buildPalmTree(group, px, pz, 0.9 + ((r + c) % 3) * 0.1, trunkMat, leafDark, nutMat);
        }
      }
      break;
    }

    case 'banana_plantation': {
      proxyHeight = 3.2;
      addBox(group, w, 0.16, d, soilMat, 0, 0.08, 0, false, true);
      const cols = Math.max(2, Math.min(6, Math.floor(w / 2.6)));
      const rows = Math.max(2, Math.min(5, Math.floor(d / 2.6)));
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x6b9e3f, roughness: 0.7 });
      const bananaMat = new THREE.MeshStandardMaterial({ color: 0xe3c233, roughness: 0.55 });
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const px = -((w - 2.2) / 2) + (cols > 1 ? (c / (cols - 1)) * (w - 2.2) : 0);
          const pz = -((d - 2.2) / 2) + (rows > 1 ? (r / (rows - 1)) * (d - 2.2) : 0);
          const plant = new THREE.Group();
          plant.position.set(px, 0.16, pz);
          addCylinder(plant, 0.14, 0.18, 2.0, 6, stemMat, 0, 1.0, 0);
          for (let l = 0; l < 5; l++) {
            const ang = (l / 5) * Math.PI * 2;
            const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 1.3), leafBright);
            leaf.position.set(Math.sin(ang) * 0.55, 1.95, Math.cos(ang) * 0.55);
            leaf.rotation.y = ang;
            leaf.rotation.x = 0.45;
            plant.add(leaf);
          }
          addCylinder(plant, 0.12, 0.07, 0.45, 6, bananaMat, 0.25, 1.45, 0, false);
          group.add(plant);
        }
      }
      break;
    }

    case 'mango_orchard':
    case 'orchard':
    case 'agroforestry': {
      proxyHeight = 4.2;
      const isAgro = instance.type === 'agroforestry';
      const baseColor = isAgro ? 0x5c8544 : 0x689149;
      addBox(group, w, 0.22, d, new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.9 }), 0, 0.11, 0, false, true);
      const spacing = isAgro ? 3.4 : 4.2;
      const cols = Math.max(2, Math.min(9, Math.floor(w / spacing)));
      const rows = Math.max(1, Math.min(5, Math.floor(d / spacing)));
      const fruitColor = instance.type === 'mango_orchard' ? 0xf2a52c : instance.type === 'orchard' ? 0xd94e34 : undefined;
      const fruitMat = fruitColor ? new THREE.MeshStandardMaterial({ color: fruitColor, roughness: 0.45 }) : undefined;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const px = cols > 1 ? -((w - 2.6) / 2) + (c / (cols - 1)) * (w - 2.6) : 0;
          const pz = rows > 1 ? -((d - 2.6) / 2) + (r / (rows - 1)) * (d - 2.6) : 0;
          buildStylizedTree(
            group,
            px,
            pz,
            (isAgro ? 0.95 : 1.1) + ((r + c) % 3) * 0.09,
            trunkMat,
            isAgro ? leafDark : leafMid,
            leafBright,
            fruitMat,
          );
        }
      }
      break;
    }

    case 'sugarcane_plot': {
      proxyHeight = 2.8;
      addBox(group, w, 0.18, d, soilMat, 0, 0.09, 0, false, true);
      const rows = Math.max(3, Math.min(8, Math.floor(d / 1.4)));
      const caneMat = new THREE.MeshStandardMaterial({ color: 0x7cb03b, roughness: 0.72 });
      for (let r = 0; r < rows; r++) {
        const pz = -((d - 1.4) / 2) + (rows > 1 ? (r / (rows - 1)) * (d - 1.4) : 0);
        addBox(group, w - 1.2, 2.0, 0.55, caneMat, 0, 1.12, pz);
        addBox(group, w - 1.0, 0.35, 0.85, leafBright, 0, 2.2, pz);
      }
      break;
    }

    case 'greenhouse': {
      proxyHeight = 4.2;
      addBox(group, w, 0.18, d, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 }), 0, 0.09, 0, false, true);
      // Interior beds
      const bedW = w - 1.6;
      addBox(group, bedW, 0.42, d * 0.28, leafMid, 0, 0.38, -d * 0.24, false, true);
      addBox(group, bedW, 0.42, d * 0.28, leafBright, 0, 0.38, d * 0.24, false, true);
      // Arch ribs
      const archCount = Math.max(4, Math.min(9, Math.floor(w / 2.6) + 1));
      const archR = d / 2;
      const wallH = 1.7;
      for (let i = 0; i < archCount; i++) {
        const ax = -w / 2 + (i / (archCount - 1)) * w;
        addCylinder(group, 0.07, 0.07, wallH, 6, metalMat, ax, wallH / 2 + 0.18, -d / 2 + 0.1);
        addCylinder(group, 0.07, 0.07, wallH, 6, metalMat, ax, wallH / 2 + 0.18, d / 2 - 0.1);
        const hoop = new THREE.Mesh(
          new THREE.TorusGeometry(archR * 0.96, 0.07, 6, 18, Math.PI),
          metalMat,
        );
        hoop.position.set(ax, wallH + 0.18, 0);
        hoop.rotation.y = Math.PI / 2;
        group.add(hoop);
      }
      // Translucent polycarbonate shell
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xe6f7f2,
        roughness: 0.22,
        metalness: 0.05,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      });
      const tunnel = new THREE.Mesh(
        new THREE.CylinderGeometry(archR * 0.97, archR * 0.97, w, 18, 1, false, 0, Math.PI),
        glassMat,
      );
      tunnel.rotation.z = Math.PI / 2;
      tunnel.rotation.x = -Math.PI / 2;
      tunnel.position.y = wallH + 0.18;
      tunnel.renderOrder = 2;
      group.add(tunnel);
      addBox(group, w, wallH, 0.08, glassMat, 0, wallH / 2 + 0.18, -d / 2, false, false).renderOrder = 2;
      addBox(group, w, wallH, 0.08, glassMat, 0, wallH / 2 + 0.18, d / 2, false, false).renderOrder = 2;
      // Door frame
      addBox(group, 0.15, 2.0, 1.5, darkMetalMat, w / 2, 1.18, 0);
      break;
    }

    case 'vertical_farm': {
      proxyHeight = 4.6;
      addBox(group, w, 0.22, d, new THREE.MeshStandardMaterial({ color: 0xdbe3e8, roughness: 0.75 }), 0, 0.11, 0, false, true);
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xdff5f0,
        roughness: 0.18,
        metalness: 0.1,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      // Corner steel columns
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(group, 0.22, 4.0, 0.22, darkMetalMat, sx * (w / 2 - 0.15), 2.15, sz * (d / 2 - 0.15));
        }
      }
      addBox(group, w + 0.2, 0.22, d + 0.2, whiteMetalRoof, 0, 4.2, 0);
      // Stacked vertical growing racks inside
      const racks = Math.max(2, Math.min(5, Math.floor(w / 2.2)));
      const ledMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.55, roughness: 0.3 });
      for (let i = 0; i < racks; i++) {
        const rx = -((w - 2.2) / 2) + (racks > 1 ? (i / (racks - 1)) * (w - 2.2) : 0);
        for (let tier = 0; tier < 4; tier++) {
          const ty = 0.75 + tier * 0.82;
          addBox(group, 0.9, 0.18, d - 1.6, metalMat, rx, ty, 0, false, true);
          addBox(group, 0.82, 0.22, d - 1.75, leafBright, rx, ty + 0.18, 0, false, false);
          addBox(group, 0.25, 0.05, d - 1.8, ledMat, rx, ty + 0.52, 0, false, false);
        }
      }
      const shell = addBox(group, w - 0.1, 3.9, d - 0.1, glassMat, 0, 2.15, 0, false, false);
      shell.renderOrder = 2;
      break;
    }

    case 'hydroponics': {
      proxyHeight = 2.8;
      addBox(group, w, 0.16, d, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.75 }), 0, 0.08, 0, false, true);
      const pipeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 });
      const channelCount = Math.max(3, Math.min(8, Math.floor(d / 0.95)));
      for (let i = 0; i < channelCount; i++) {
        const cz = -((d - 1.2) / 2) + (channelCount > 1 ? (i / (channelCount - 1)) * (d - 1.2) : 0);
        addBox(group, w - 1.4, 0.18, 0.28, pipeMat, 0, 0.95, cz);
        addBox(group, w - 1.6, 0.22, 0.34, leafBright, 0, 1.14, cz, false, false);
      }
      // Trestle legs & shade frame
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addCylinder(group, 0.08, 0.08, 2.5, 6, metalMat, sx * (w / 2 - 0.25), 1.3, sz * (d / 2 - 0.25));
        }
      }
      addBox(
        group,
        w,
        0.08,
        d,
        new THREE.MeshStandardMaterial({ color: 0x0f766e, transparent: true, opacity: 0.45, roughness: 0.8 }),
        0,
        2.55,
        0,
        false,
        false,
      );
      // Blue recirculation nutrient tank
      addCylinder(group, 0.55, 0.55, 0.9, 10, new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }), w / 2 - 0.7, 0.5, d / 2 - 0.7);
      break;
    }

    case 'fish_pond':
    case 'water_reservoir': {
      const isReservoir = instance.type === 'water_reservoir';
      proxyHeight = 1.6;
      const rimMat = isReservoir
        ? new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.75 })
        : new THREE.MeshStandardMaterial({ color: 0x658a44, roughness: 0.9 });
      const rimW = 0.85;
      addBox(group, w, 0.48, rimW, rimMat, 0, 0.24, -d / 2 + rimW / 2);
      addBox(group, w, 0.48, rimW, rimMat, 0, 0.24, d / 2 - rimW / 2);
      addBox(group, rimW, 0.48, d, rimMat, -w / 2 + rimW / 2, 0.24, 0);
      addBox(group, rimW, 0.48, d, rimMat, w / 2 - rimW / 2, 0.24, 0);
      const pondWater = addBox(
        group,
        w - rimW * 1.6,
        0.28,
        d - rimW * 1.6,
        isReservoir
          ? new THREE.MeshStandardMaterial({ map: textures.water, color: 0x156c9c, roughness: 0.12, metalness: 0.22 })
          : waterMat,
        0,
        0.22,
        0,
        false,
        true,
      );
      animHandles.waterPlanes.push(pondWater);
      if (!isReservoir) {
        // Timber jetty deck
        addBox(group, 2.2, 0.14, 1.4, woodMat, -w / 2 + 1.4, 0.56, 0);
        addCylinder(group, 0.08, 0.08, 0.7, 6, woodMat, -w / 2 + 2.3, 0.3, -0.55);
        addCylinder(group, 0.08, 0.08, 0.7, 6, woodMat, -w / 2 + 2.3, 0.3, 0.55);
        // Swimming fish silhouettes + pair of ducks
        const fishMat = new THREE.MeshStandardMaterial({ color: 0xe6843c, roughness: 0.35 });
        for (let f = 0; f < 3; f++) {
          const fish = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 7), fishMat);
          fish.scale.set(2.1, 0.5, 0.75);
          fish.position.set(0, 0.32, 0);
          group.add(fish);
          animHandles.ducksAndFish.push({
            mesh: fish,
            baseX: (f - 1) * (w * 0.18),
            baseZ: (f % 2 === 0 ? -1 : 1) * (d * 0.12),
            phase: f * 2.1,
            radius: Math.min(w, d) * 0.16,
          });
        }
        const duck = buildDuck(group, w * 0.14, 0.42, -d * 0.1);
        animHandles.ducksAndFish.push({ mesh: duck, baseX: w * 0.14, baseZ: -d * 0.1, phase: 1.5, radius: Math.min(w, d) * 0.14 });
      } else {
        // Reservoir inlet spillway pipe
        addCylinder(group, 0.18, 0.18, 1.6, 8, metalMat, 0, 0.65, -d / 2 + 0.5).rotation.x = Math.PI / 2;
      }
      break;
    }

    case 'breeding_tanks': {
      proxyHeight = 2.8;
      addBox(group, w, 0.16, d, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.8 }), 0, 0.08, 0, false, true);
      const tankMat = new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.4, metalness: 0.15 });
      const cols = w >= 7 ? 2 : 1;
      const rows = d >= 6 ? 2 : 1;
      const r = Math.min(w / (cols * 2.4), d / (rows * 2.4), 1.45);
      for (let rr = 0; rr < rows; rr++) {
        for (let cc = 0; cc < cols; cc++) {
          const tx = cols > 1 ? (cc === 0 ? -w * 0.24 : w * 0.24) : 0;
          const tz = rows > 1 ? (rr === 0 ? -d * 0.24 : d * 0.24) : 0;
          addCylinder(group, r, r, 1.05, 16, tankMat, tx, 0.68, tz);
          addCylinder(group, r * 0.9, r * 0.9, 0.12, 16, waterMat, tx, 1.18, tz, false);
        }
      }
      // Overhead shade frame
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addCylinder(group, 0.08, 0.08, 2.5, 6, metalMat, sx * (w / 2 - 0.25), 1.35, sz * (d / 2 - 0.25));
        }
      }
      addBox(group, w, 0.1, d, whiteMetalRoof, 0, 2.6, 0);
      break;
    }

    case 'filtration_system': {
      proxyHeight = 2.2;
      addBox(group, w, 0.2, d, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 }), 0, 0.1, 0, false, true);
      const drumMat = new THREE.MeshStandardMaterial({ color: 0x1d6f94, roughness: 0.4, metalness: 0.2 });
      addCylinder(group, 0.72, 0.72, 1.45, 14, drumMat, -w * 0.24, 0.9, 0);
      addBox(group, w * 0.44, 1.1, d * 0.68, new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65 }), w * 0.18, 0.72, 0);
      addBox(group, w * 0.38, 0.15, d * 0.6, new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.95 }), w * 0.18, 1.3, 0, false);
      addCylinder(group, 0.1, 0.1, w * 0.45, 8, metalMat, -0.1, 1.35, 0).rotation.z = Math.PI / 2;
      break;
    }

    case 'aerator': {
      proxyHeight = 1.6;
      const floatMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45 });
      addBox(group, w * 0.85, 0.26, 0.38, floatMat, 0, 0.2, -d * 0.28);
      addBox(group, w * 0.85, 0.26, 0.38, floatMat, 0, 0.2, d * 0.28);
      addBox(group, 0.7, 0.5, 0.55, darkMetalMat, 0, 0.5, 0);
      const rotor = new THREE.Group();
      rotor.position.set(0, 0.45, 0);
      addCylinder(rotor, 0.06, 0.06, d * 0.95, 8, metalMat, 0, 0, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.22), new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }));
        blade.rotation.z = (i / 4) * Math.PI;
        blade.position.z = d * 0.32;
        rotor.add(blade);
        const blade2 = blade.clone();
        blade2.position.z = -d * 0.32;
        rotor.add(blade2);
      }
      group.add(rotor);
      animHandles.aerators.push(rotor);
      break;
    }

    case 'aquatic_vegetation': {
      proxyHeight = 1.4;
      addBox(group, w, 0.3, d, bundMat, 0, 0.15, 0, false, true);
      addBox(group, w - 0.7, 0.14, d - 0.7, new THREE.MeshStandardMaterial({ color: 0x3b8f60, roughness: 0.85 }), 0, 0.31, 0, false, true);
      // Wetland reeds along rim
      const reedCount = Math.max(6, Math.min(18, Math.floor(w * 1.4)));
      for (let i = 0; i < reedCount; i++) {
        const rx = -w / 2 + 0.5 + (i / (reedCount - 1)) * (w - 1);
        addCylinder(group, 0.03, 0.05, 0.95, 5, leafDark, rx, 0.65, -d / 2 + 0.45, false);
        addCylinder(group, 0.03, 0.05, 0.85, 5, leafMid, rx, 0.6, d / 2 - 0.45, false);
      }
      break;
    }

    case 'duck_shelter':
    case 'poultry_house':
    case 'dairy_shed':
    case 'goat_shelter': {
      const isDairy = instance.type === 'dairy_shed';
      const isGoat = instance.type === 'goat_shelter';
      const wallH = isDairy ? 2.8 : isGoat ? 2.1 : 1.9;
      proxyHeight = wallH + 1.4;
      const plinthH = isGoat ? 0.65 : 0.25;
      addBox(group, w, plinthH, d, isGoat ? woodMat : new THREE.MeshStandardMaterial({ color: 0xbcb7ae, roughness: 0.88 }), 0, plinthH / 2, 0);
      // Support posts & partial walls for cross ventilation
      const wallMat = isDairy ? creamWallMat : new THREE.MeshStandardMaterial({ color: 0xe7d7be, roughness: 0.85 });
      addBox(group, w - 0.3, wallH * 0.48, d - 0.3, wallMat, 0, plinthH + wallH * 0.24, 0);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(group, 0.2, wallH, 0.2, woodMat, sx * (w / 2 - 0.2), plinthH + wallH / 2, sz * (d / 2 - 0.2));
        }
      }
      buildPitchedRoof(group, w, d, plinthH + wallH, isDairy ? 1.3 : 0.95, isDairy ? whiteMetalRoof : roofMat);
      // Accent ramp or feed trough outside
      addBox(group, 1.6, 0.22, 0.7, woodMat, 0, 0.14, d / 2 + 0.35);
      if (instance.type === 'duck_shelter') {
        buildDuck(group, -0.8, 0.24, d / 2 + 0.85);
        buildDuck(group, 0.6, 0.24, d / 2 + 1.0);
      }
      break;
    }

    case 'grazing_area': {
      proxyHeight = 2.6;
      addBox(group, w, 0.12, d, new THREE.MeshStandardMaterial({ color: 0x6ea649, roughness: 0.92 }), 0, 0.06, 0, false, true);
      // Post & rail fence perimeter
      const railH = 0.85;
      addBox(group, w, 0.09, 0.09, woodMat, 0, railH, -d / 2 + 0.15);
      addBox(group, w, 0.09, 0.09, woodMat, 0, railH, d / 2 - 0.15);
      addBox(group, 0.09, 0.09, d, woodMat, -w / 2 + 0.15, railH, 0);
      addBox(group, 0.09, 0.09, d, woodMat, w / 2 - 0.15, railH, 0);
      for (const sx of [-1, 0, 1]) {
        addBox(group, 0.14, 1.05, 0.14, woodMat, sx * (w / 2 - 0.2), 0.52, -d / 2 + 0.15);
        addBox(group, 0.14, 1.05, 0.14, woodMat, sx * (w / 2 - 0.2), 0.52, d / 2 - 0.15);
      }
      // Corner shade tree + water trough
      buildStylizedTree(group, -w * 0.28, -d * 0.24, 1.0, trunkMat, leafMid, leafBright);
      addBox(group, 1.8, 0.45, 0.75, metalMat, w * 0.24, 0.3, d * 0.2);
      addBox(group, 1.6, 0.08, 0.6, waterMat, w * 0.24, 0.5, d * 0.2, false);
      break;
    }

    case 'solar_panels': {
      proxyHeight = 2.6;
      addBox(group, w, 0.1, d, new THREE.MeshStandardMaterial({ color: 0x899481, roughness: 0.92 }), 0, 0.05, 0, false, true);
      const rows = Math.max(1, Math.min(4, Math.floor(d / 2.4)));
      const cols = Math.max(2, Math.min(7, Math.floor(w / 2.2)));
      const panelW = (w - 1.0) / cols - 0.22;
      const panelD = Math.min(1.85, (d - 0.8) / rows - 0.28);
      for (let r = 0; r < rows; r++) {
        const rz = rows > 1 ? -((d - 1.8) / 2) + (r / (rows - 1)) * (d - 1.8) : 0;
        for (let c = 0; c < cols; c++) {
          const cx = cols > 1 ? -((w - 1.6) / 2) + (c / (cols - 1)) * (w - 1.6) : 0;
          addCylinder(group, 0.07, 0.09, 1.25, 6, metalMat, cx, 0.65, rz);
          const panel = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.08, panelD), solarMat);
          panel.position.set(cx, 1.38, rz);
          panel.rotation.x = 0.32;
          panel.castShadow = true;
          group.add(panel);
        }
      }
      break;
    }

    case 'solar_pump': {
      proxyHeight = 2.8;
      addBox(group, w, 0.22, d, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8 }), 0, 0.11, 0, false, true);
      addCylinder(group, 0.12, 0.14, 1.9, 8, metalMat, -w * 0.18, 1.05, 0);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.08, d * 0.56), solarMat);
      panel.position.set(-w * 0.18, 2.05, 0);
      panel.rotation.x = 0.35;
      panel.castShadow = true;
      group.add(panel);
      // Centrifugal pump & delivery manifold
      addCylinder(group, 0.34, 0.34, 0.85, 10, new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.35, metalness: 0.6 }), w * 0.22, 0.58, 0).rotation.z = Math.PI / 2;
      addCylinder(group, 0.09, 0.09, 1.2, 8, metalMat, w * 0.24, 0.9, 0);
      break;
    }

    case 'battery_storage': {
      proxyHeight = 2.8;
      addBox(group, w, 0.22, d, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.82 }), 0, 0.11, 0, false, true);
      addBox(group, w * 0.82, 2.0, d * 0.78, new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.55 }), 0, 1.2, 0);
      addBox(group, w * 0.92, 0.16, d * 0.9, whiteMetalRoof, 0, 2.3, 0);
      // Green energy stripe & inverter panel
      addBox(group, w * 0.65, 0.22, 0.08, new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.45 }), 0, 1.65, d * 0.4);
      addBox(group, w * 0.5, 0.55, 0.08, metalMat, 0, 1.05, d * 0.4);
      break;
    }

    case 'wind_turbine': {
      proxyHeight = 8.5;
      addCylinder(group, 0.6, 0.85, 0.35, 10, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 }), 0, 0.17, 0);
      addCylinder(group, 0.16, 0.32, 7.2, 10, whiteMetalRoof, 0, 3.8, 0);
      addBox(group, 0.65, 0.58, 1.35, whiteMetalRoof, 0, 7.4, 0.1);
      const rotor = new THREE.Group();
      rotor.position.set(0, 7.4, 0.82);
      const hub = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 10), metalMat);
      hub.rotation.x = Math.PI / 2;
      rotor.add(hub);
      for (let i = 0; i < 3; i++) {
        const bladeGroup = new THREE.Group();
        bladeGroup.rotation.z = (i / 3) * Math.PI * 2;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.6, 0.06), whiteMetalRoof);
        blade.position.y = 1.35;
        blade.castShadow = true;
        bladeGroup.add(blade);
        rotor.add(bladeGroup);
      }
      group.add(rotor);
      animHandles.windRotors.push(rotor);
      break;
    }

    case 'biogas_system': {
      proxyHeight = 2.6;
      addBox(group, w, 0.16, d, new THREE.MeshStandardMaterial({ color: 0xa89f91, roughness: 0.9 }), 0, 0.08, 0, false, true);
      const domeR = Math.min(w, d) * 0.34;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(domeR, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x8f7a53, roughness: 0.78 }),
      );
      dome.position.set(0, 0.16, 0);
      dome.castShadow = true;
      group.add(dome);
      // Inlet & slurry outlet tanks
      addCylinder(group, 0.55, 0.55, 0.9, 10, new THREE.MeshStandardMaterial({ color: 0x7c6a56, roughness: 0.85 }), -domeR - 0.65, 0.55, 0);
      addBox(group, 1.2, 0.75, 1.2, new THREE.MeshStandardMaterial({ color: 0x6b5b49, roughness: 0.88 }), domeR + 0.7, 0.45, 0);
      // Gas outlet pipe
      addCylinder(group, 0.07, 0.07, 0.85, 8, new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.4, metalness: 0.5 }), 0, domeR + 0.45, 0);
      break;
    }

    case 'farmhouse': {
      proxyHeight = 4.5;
      addBox(group, w, 0.38, d, new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.88 }), 0, 0.19, 0);
      const wallH = 2.6;
      addBox(group, w - 0.6, wallH, d - 1.4, creamWallMat, 0, 0.38 + wallH / 2, -0.35);
      buildPitchedRoof(group, w, d, 0.38 + wallH, 1.5, roofMat);
      // Veranda pillars
      for (const vx of [-w * 0.36, 0, w * 0.36]) {
        addCylinder(group, 0.1, 0.1, wallH, 8, woodMat, vx, 0.38 + wallH / 2, d / 2 - 0.35);
      }
      // Door & windows
      addBox(group, 1.1, 2.0, 0.12, woodMat, 0, 1.38, d / 2 - 1.0);
      const winMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.4 });
      addBox(group, 1.2, 1.0, 0.12, winMat, -w * 0.25, 1.8, d / 2 - 1.0);
      addBox(group, 1.2, 1.0, 0.12, winMat, w * 0.25, 1.8, d / 2 - 1.0);
      break;
    }

    case 'storage':
    case 'cold_storage': {
      const isCold = instance.type === 'cold_storage';
      const wallH = isCold ? 2.9 : 2.7;
      proxyHeight = wallH + 1.3;
      addBox(group, w, 0.3, d, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 }), 0, 0.15, 0);
      addBox(
        group,
        w - 0.3,
        wallH,
        d - 0.3,
        isCold
          ? new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.38, metalness: 0.2 })
          : new THREE.MeshStandardMaterial({ color: 0xb68b5d, roughness: 0.82 }),
        0,
        0.3 + wallH / 2,
        0,
      );
      if (isCold) {
        addBox(group, w + 0.15, 0.22, d + 0.15, new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 }), 0, 0.3 + wallH + 0.1, 0);
        // External cooling condenser unit
        addBox(group, 1.2, 1.1, 0.65, darkMetalMat, w / 2 + 0.25, 1.6, 0);
        // Insulated door
        addBox(group, 1.6, 2.2, 0.16, new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 }), 0, 1.4, d / 2 - 0.1);
      } else {
        buildPitchedRoof(group, w, d, 0.3 + wallH, 1.2, roofMat);
        addBox(group, 2.0, 2.1, 0.15, woodMat, 0, 1.35, d / 2 - 0.1);
      }
      break;
    }

    case 'composting': {
      proxyHeight = 2.2;
      addBox(group, w, 0.16, d, new THREE.MeshStandardMaterial({ color: 0x8f8273, roughness: 0.9 }), 0, 0.08, 0, false, true);
      const bayW = (w - 0.8) / 3;
      const humusColors = [0x5c4328, 0x47321d, 0x322212];
      for (let i = 0; i < 3; i++) {
        const bx = -((w - 0.8) / 2) + bayW * (i + 0.5);
        addBox(group, bayW - 0.22, 0.72, d - 1.1, woodMat, bx, 0.45, 0);
        addBox(group, bayW - 0.42, 0.55, d - 1.35, new THREE.MeshStandardMaterial({ color: humusColors[i], roughness: 0.96 }), bx, 0.56, 0);
      }
      // Shade thatch/tin canopy
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addCylinder(group, 0.07, 0.07, 2.0, 6, woodMat, sx * (w / 2 - 0.25), 1.08, sz * (d / 2 - 0.25));
        }
      }
      addBox(group, w, 0.1, d, new THREE.MeshStandardMaterial({ color: 0x6b7f48, roughness: 0.85, transparent: true, opacity: 0.8 }), 0, 2.1, 0);
      break;
    }

    case 'irrigation_channel': {
      proxyHeight = 0.8;
      const concrete = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
      addBox(group, w, 0.32, d, concrete, 0, 0.16, 0, false, true);
      const flow = addBox(group, w - 0.3, 0.16, Math.max(0.6, d - 0.55), waterMat, 0, 0.28, 0, false, true);
      animHandles.waterPlanes.push(flow);
      addBox(group, 0.35, 0.55, d + 0.15, darkMetalMat, 0, 0.35, 0);
      break;
    }

    case 'rainwater_harvesting': {
      proxyHeight = 3.0;
      addBox(group, w, 0.2, d, new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.85 }), 0, 0.1, 0, false, true);
      const tankR = Math.min(w, d) * 0.35;
      addCylinder(group, tankR, tankR, 2.3, 18, new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38, metalness: 0.15 }), -w * 0.12, 1.35, 0);
      addCylinder(group, tankR * 1.03, tankR * 1.03, 0.16, 18, darkMetalMat, -w * 0.12, 2.55, 0);
      // First-flush filter column
      addCylinder(group, 0.42, 0.42, 1.7, 10, metalMat, w * 0.28, 1.05, 0);
      addCylinder(group, 0.08, 0.08, w * 0.42, 8, metalMat, w * 0.08, 1.85, 0).rotation.z = Math.PI / 2;
      break;
    }

    case 'farm_road': {
      proxyHeight = 0.4;
      const roadMat = new THREE.MeshStandardMaterial({ map: textures.gravel, roughness: 0.94, metalness: 0.02 });
      const surface = addBox(group, w, 0.1, d, roadMat, 0, 0.06, 0, false, true);
      (surface.material as THREE.MeshStandardMaterial).polygonOffset = true;
      (surface.material as THREE.MeshStandardMaterial).polygonOffsetFactor = -1;
      addBox(group, w, 0.14, 0.18, bundMat, 0, 0.08, -d / 2 + 0.09, false, true);
      addBox(group, w, 0.14, 0.18, bundMat, 0, 0.08, d / 2 - 0.09, false, true);
      break;
    }

    case 'iot_sensor':
    case 'soil_moisture_sensor':
    case 'weather_station':
    case 'water_level_monitor': {
      const isWeather = instance.type === 'weather_station';
      const mastH = isWeather ? 3.4 : instance.type === 'iot_sensor' ? 3.1 : 2.1;
      proxyHeight = mastH + 0.6;
      addBox(group, 0.85, 0.18, 0.85, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.85 }), 0, 0.09, 0);
      addCylinder(group, 0.07, 0.09, mastH, 8, metalMat, 0, mastH / 2 + 0.15, 0);
      // Control enclosure box
      addBox(group, 0.48, 0.55, 0.32, whiteMetalRoof, 0, mastH * 0.58, 0.16);
      // Mini solar panel
      const miniPanel = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.05, 0.52), solarMat);
      miniPanel.position.set(0, mastH * 0.82, -0.22);
      miniPanel.rotation.x = -0.45;
      group.add(miniPanel);
      if (isWeather) {
        addCylinder(group, 0.03, 0.03, 1.3, 6, metalMat, 0, mastH + 0.05, 0).rotation.z = Math.PI / 2;
        const anemo = new THREE.Group();
        anemo.position.set(0.62, mastH + 0.22, 0);
        for (let i = 0; i < 3; i++) {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.03), darkMetalMat);
          arm.rotation.y = (i / 3) * Math.PI * 2;
          anemo.add(arm);
        }
        group.add(anemo);
        animHandles.anemometers.push(anemo);
        addCylinder(group, 0.18, 0.18, 0.32, 10, whiteMetalRoof, -0.58, mastH + 0.18, 0);
      } else if (instance.type === 'water_level_monitor') {
        addBox(group, 0.9, 0.07, 0.07, metalMat, 0.42, mastH + 0.05, 0);
        addCylinder(group, 0.14, 0.12, 0.25, 8, new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35 }), 0.84, mastH - 0.1, 0);
      } else {
        // Telemetry antenna / moisture probe
        addCylinder(group, 0.025, 0.03, 0.7, 6, darkMetalMat, 0, mastH + 0.42, 0);
      }
      break;
    }

    case 'automated_irrigation': {
      proxyHeight = 2.2;
      addBox(group, w, 0.2, d, new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.82 }), 0, 0.1, 0, false, true);
      // Fertigation tank + disc filter + solenoid valve bar
      addCylinder(group, 0.55, 0.55, 1.35, 12, new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.4 }), -w * 0.24, 0.86, 0);
      addBox(group, w * 0.42, 1.15, 0.45, whiteMetalRoof, w * 0.18, 0.8, -d * 0.12);
      addCylinder(group, 0.08, 0.08, w * 0.72, 8, darkMetalMat, 0.1, 0.58, d * 0.2).rotation.z = Math.PI / 2;
      for (let v = 0; v < 3; v++) {
        addBox(group, 0.22, 0.26, 0.22, new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 }), -0.45 + v * 0.55, 0.74, d * 0.2);
      }
      break;
    }
  }

  // Selection outline frame (crisp green architectural bounding frame on ground)
  if (isSelected) {
    const frameMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.9 });
    const pad = 0.38;
    const t = 0.16;
    const y = 0.12;
    addBox(group, w + pad * 2, 0.08, t, frameMat, 0, y, -d / 2 - pad, false, false);
    addBox(group, w + pad * 2, 0.08, t, frameMat, 0, y, d / 2 + pad, false, false);
    addBox(group, t, 0.08, d + pad * 2, frameMat, -w / 2 - pad, y, 0, false, false);
    addBox(group, t, 0.08, d + pad * 2, frameMat, w / 2 + pad, y, 0, false, false);
  }

  // Invisible lightweight raycast proxy hitbox (for ultra-fast selection on mobile & desktop)
  const proxy = new THREE.Mesh(
    new THREE.BoxGeometry(w, Math.max(1.2, proxyHeight), d),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  proxy.position.y = Math.max(1.2, proxyHeight) / 2;
  proxy.userData = { isHitProxy: true, instanceId: instance.id };
  group.add(proxy);

  return group;
}

export function disposeObjectHierarchy(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}
