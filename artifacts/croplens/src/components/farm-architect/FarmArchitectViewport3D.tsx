import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildFarmObjectGroup,
  createProceduralTexturePack,
  disposeObjectHierarchy,
  type AnimatedRigHandles,
  type ProceduralTexturePack,
} from './mesh-builder';
import { computeFlowLinks } from './simulation';
import type {
  CameraPreset,
  FarmComponentType,
  FarmDesign,
  SimulationLayer,
  SimulationState,
} from './types';

export interface FarmViewportHandle {
  setCameraPreset: (preset: CameraPreset) => void;
  focusSelected: () => void;
  capturePreviewPng: () => string | null;
}

interface FarmArchitectViewport3DProps {
  design: FarmDesign;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onMoveObject: (id: string, x: number, z: number) => void;
  onDropComponent: (type: FarmComponentType, x: number, z: number) => void;
  simulations: SimulationState;
  showGrid: boolean;
  snapToGrid: boolean;
  interactionMode: 'select' | 'move';
  placingType: FarmComponentType | null;
  onPlacedTap: (type: FarmComponentType, x: number, z: number) => void;
}

const LAYER_COLORS: Record<SimulationLayer, number> = {
  water: 0x0ea5e9,
  energy: 0xf59e0b,
  irrigation: 0x10b981,
  resourceCycle: 0x84cc16,
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface PulseStream {
  curve: THREE.CatmullRomCurve3;
  meshes: THREE.Mesh[];
  speed: number;
  offset: number;
}

const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _ndc = new THREE.Vector2();
const _hitPoint = new THREE.Vector3();
const _targetCamPos = new THREE.Vector3();
const _targetCtrlPos = new THREE.Vector3();

export const FarmArchitectViewport3D = forwardRef<FarmViewportHandle, FarmArchitectViewport3DProps>(
  function FarmArchitectViewport3D(
    {
      design,
      selectedId,
      onSelect,
      onMoveObject,
      onDropComponent,
      simulations,
      showGrid,
      snapToGrid,
      interactionMode,
      placingType,
      onPlacedTap,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglLost, setWebglLost] = useState(false);

    // Keep latest props in refs so WebGL scene never tears down on React state changes
    const propsRef = useRef({
      design,
      selectedId,
      onSelect,
      onMoveObject,
      onDropComponent,
      simulations,
      showGrid,
      snapToGrid,
      interactionMode,
      placingType,
      onPlacedTap,
    });
    propsRef.current = {
      design,
      selectedId,
      onSelect,
      onMoveObject,
      onDropComponent,
      simulations,
      showGrid,
      snapToGrid,
      interactionMode,
      placingType,
      onPlacedTap,
    };

    const engineRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      textures: ProceduralTexturePack;
      terrainGroup: THREE.Group;
      objectsGroup: THREE.Group;
      simGroup: THREE.Group;
      gridGroup: THREE.Group;
      hitProxies: THREE.Object3D[];
      animHandles: AnimatedRigHandles;
      pulseStreams: PulseStream[];
      cameraTransitionActive: boolean;
      desiredCamPos: THREE.Vector3;
      desiredTarget: THREE.Vector3;
      isSoftwareGl: boolean;
      rebuildObjects: () => void;
      rebuildTerrain: () => void;
      rebuildSimulations: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      setCameraPreset(preset: CameraPreset) {
        const eng = engineRef.current;
        if (!eng) return;
        const span = Math.max(propsRef.current.design.plotWidthM, propsRef.current.design.plotDepthM);
        eng.desiredTarget.set(0, 0, 0);
        if (preset === 'top') {
          eng.desiredCamPos.set(0, span * 1.18, 0.01);
        } else if (preset === 'isometric') {
          eng.desiredCamPos.set(span * 0.72, span * 0.68, span * 0.72);
        } else if (preset === 'front') {
          eng.desiredCamPos.set(0, span * 0.34, span * 0.92);
        } else {
          eng.desiredCamPos.set(span * 0.62, span * 0.52, span * 0.76);
        }
        eng.cameraTransitionActive = true;
      },
      focusSelected() {
        const eng = engineRef.current;
        if (!eng) return;
        const sel = propsRef.current.design.objects.find((o) => o.id === propsRef.current.selectedId);
        if (!sel) return;
        const r = Math.max(sel.dimensions.width, sel.dimensions.depth);
        eng.desiredTarget.set(sel.position.x, 1.0, sel.position.z);
        eng.desiredCamPos.set(sel.position.x + r * 0.95 + 6, Math.max(8, r * 0.75 + 4), sel.position.z + r * 0.95 + 6);
        eng.cameraTransitionActive = true;
      },
      capturePreviewPng(): string | null {
        const eng = engineRef.current;
        if (!eng) return null;
        try {
          eng.renderer.render(eng.scene, eng.camera);
          return eng.renderer.domElement.toDataURL('image/png');
        } catch {
          return null;
        }
      },
    }));

    // 1. Initialize WebGLRenderer & Three.js scene ONCE
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();
      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setSize(Math.max(1, container.clientWidth), Math.max(1, container.clientHeight));

      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';

      const scene = new THREE.Scene();
      const skyColor = new THREE.Color(0xdbece8);
      scene.background = skyColor;
      scene.fog = new THREE.FogExp2(0xdbece8, 0.0036);

      // Mandatory procedural studio environment map for crisp PBR reflections
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      // Warm/cool agricultural daylight rig
      const hemi = new THREE.HemisphereLight(0xf0f9ff, 0x5c724b, 0.85);
      scene.add(hemi);

      const sun = new THREE.DirectionalLight(0xfff5e0, 1.55);
      sun.position.set(52, 74, 42);
      if (!isSoftwareGl) {
        sun.castShadow = true;
        sun.shadow.mapSize.set(2048, 2048);
        sun.shadow.camera.left = -75;
        sun.shadow.camera.right = 75;
        sun.shadow.camera.top = 75;
        sun.shadow.camera.bottom = -75;
        sun.shadow.camera.near = 10;
        sun.shadow.camera.far = 210;
        sun.shadow.bias = -0.0005;
        sun.shadow.normalBias = 0.02;
      }
      scene.add(sun);

      const rim = new THREE.DirectionalLight(0xbde4ff, 0.42);
      rim.position.set(-48, 36, -54);
      scene.add(rim);

      const camera = new THREE.PerspectiveCamera(
        46,
        Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
        0.5,
        520,
      );
      const initSpan = Math.max(propsRef.current.design.plotWidthM, propsRef.current.design.plotDepthM);
      camera.position.set(initSpan * 0.62, initSpan * 0.52, initSpan * 0.76);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.07;
      controls.maxPolarAngle = Math.PI / 2 - 0.05;
      controls.minDistance = 12;
      controls.maxDistance = 210;
      controls.screenSpacePanning = false;
      controls.target.set(0, 0, 0);

      const textures = createProceduralTexturePack(renderer.capabilities.getMaxAnisotropy());

      // Extended outer natural meadow terrain so the farm never floats in a void
      const outerGround = new THREE.Mesh(
        new THREE.PlaneGeometry(460, 460),
        new THREE.MeshStandardMaterial({
          map: textures.grass,
          color: 0xa8c293,
          roughness: 0.96,
          metalness: 0.0,
        }),
      );
      outerGround.rotation.x = -Math.PI / 2;
      outerGround.position.y = -0.08;
      outerGround.receiveShadow = true;
      scene.add(outerGround);

      // Subtle horizon tree line dots far outside farm boundary
      const bushGeo = new THREE.DodecahedronGeometry(3.2, 0);
      const bushMat = new THREE.MeshStandardMaterial({ color: 0x4f7d43, roughness: 0.9 });
      const horizonTrees = new THREE.InstancedMesh(bushGeo, bushMat, 48);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 48; i++) {
        const ang = (i / 48) * Math.PI * 2;
        const dist = 115 + (i % 5) * 14;
        dummy.position.set(Math.cos(ang) * dist, 1.8, Math.sin(ang) * dist);
        const sc = 0.9 + (i % 4) * 0.35;
        dummy.scale.set(sc, sc * 1.15, sc);
        dummy.updateMatrix();
        horizonTrees.setMatrixAt(i, dummy.matrix);
      }
      horizonTrees.computeBoundingSphere();
      scene.add(horizonTrees);

      const terrainGroup = new THREE.Group();
      const gridGroup = new THREE.Group();
      const objectsGroup = new THREE.Group();
      const simGroup = new THREE.Group();
      scene.add(terrainGroup, gridGroup, objectsGroup, simGroup);

      const animHandles: AnimatedRigHandles = {
        windRotors: [],
        aerators: [],
        anemometers: [],
        waterPlanes: [],
        ducksAndFish: [],
      };

      const engine = {
        renderer,
        scene,
        camera,
        controls,
        textures,
        terrainGroup,
        objectsGroup,
        simGroup,
        gridGroup,
        hitProxies: [] as THREE.Object3D[],
        animHandles,
        pulseStreams: [] as PulseStream[],
        cameraTransitionActive: false,
        desiredCamPos: camera.position.clone(),
        desiredTarget: new THREE.Vector3(0, 0, 0),
        isSoftwareGl,
        rebuildTerrain() {
          disposeObjectHierarchy(terrainGroup);
          terrainGroup.clear();
          disposeObjectHierarchy(gridGroup);
          gridGroup.clear();

          const { plotWidthM: pw, plotDepthM: pd, terrain } = propsRef.current.design;
          const plotColor =
            terrain === 'wetland_dyke'
              ? 0x7ba159
              : terrain === 'terraced'
                ? 0x8da65c
                : 0x86ab61;

          const plotMat = new THREE.MeshStandardMaterial({
            map: textures.grass,
            color: plotColor,
            roughness: 0.94,
            metalness: 0.0,
          });
          const plotPad = new THREE.Mesh(new THREE.BoxGeometry(pw, 0.14, pd), plotMat);
          plotPad.position.y = -0.07;
          plotPad.receiveShadow = true;
          terrainGroup.add(plotPad);

          // Farm boundary fence rails & corner survey bollards
          const postMat = new THREE.MeshStandardMaterial({ color: 0x5c4a35, roughness: 0.85 });
          const railMat = new THREE.MeshStandardMaterial({ color: 0x8a7558, roughness: 0.85 });
          const markerMat = new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.45 });

          const railTop = 0.72;
          const northRail = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.6, 0.08, 0.08), railMat);
          northRail.position.set(0, railTop, -pd / 2 - 0.3);
          const southRail = northRail.clone();
          southRail.position.z = pd / 2 + 0.3;
          const westRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, pd + 0.6), railMat);
          westRail.position.set(-pw / 2 - 0.3, railTop, 0);
          const eastRail = westRail.clone();
          eastRail.position.x = pw / 2 + 0.3;
          terrainGroup.add(northRail, southRail, westRail, eastRail);

          const postGeo = new THREE.BoxGeometry(0.16, 1.05, 0.16);
          const stepX = Math.max(8, Math.round(pw / 8));
          for (let x = -pw / 2; x <= pw / 2 + 0.1; x += stepX) {
            const p1 = new THREE.Mesh(postGeo, postMat);
            p1.position.set(Math.min(x, pw / 2), 0.5, -pd / 2 - 0.3);
            const p2 = p1.clone();
            p2.position.z = pd / 2 + 0.3;
            terrainGroup.add(p1, p2);
          }
          const stepZ = Math.max(8, Math.round(pd / 7));
          for (let z = -pd / 2 + stepZ; z < pd / 2; z += stepZ) {
            const p1 = new THREE.Mesh(postGeo, postMat);
            p1.position.set(-pw / 2 - 0.3, 0.5, z);
            const p2 = p1.clone();
            p2.position.x = pw / 2 + 0.3;
            terrainGroup.add(p1, p2);
          }
          // Corner emerald boundary markers
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              const marker = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.3, 8), markerMat);
              marker.position.set(sx * (pw / 2 + 0.3), 0.65, sz * (pd / 2 + 0.3));
              terrainGroup.add(marker);
            }
          }

          // Measurement Grid overlay (every 4m)
          const gridLines: number[] = [];
          const gridStep = 4;
          const yGrid = 0.03;
          for (let x = -pw / 2; x <= pw / 2; x += gridStep) {
            gridLines.push(x, yGrid, -pd / 2, x, yGrid, pd / 2);
          }
          for (let z = -pd / 2; z <= pd / 2; z += gridStep) {
            gridLines.push(-pw / 2, yGrid, z, pw / 2, yGrid, z);
          }
          const gGeo = new THREE.BufferGeometry();
          gGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridLines, 3));
          const gMat = new THREE.LineBasicMaterial({ color: 0x1e4d3b, transparent: true, opacity: 0.22 });
          gridGroup.add(new THREE.LineSegments(gGeo, gMat));
          gridGroup.visible = propsRef.current.showGrid;
        },

        rebuildObjects() {
          disposeObjectHierarchy(objectsGroup);
          objectsGroup.clear();
          engine.hitProxies = [];
          animHandles.windRotors = [];
          animHandles.aerators = [];
          animHandles.anemometers = [];
          animHandles.waterPlanes = [];
          animHandles.ducksAndFish = [];

          const { design: dsn, selectedId: selId } = propsRef.current;
          for (const obj of dsn.objects) {
            const grp = buildFarmObjectGroup(obj, textures, animHandles, obj.id === selId);
            objectsGroup.add(grp);
            grp.traverse((child) => {
              if (child.userData?.isHitProxy) {
                engine.hitProxies.push(child);
              }
            });
          }
        },

        rebuildSimulations() {
          disposeObjectHierarchy(simGroup);
          simGroup.clear();
          engine.pulseStreams = [];

          const { design: dsn, simulations: sim } = propsRef.current;
          const anyActive = sim.water || sim.energy || sim.irrigation || sim.resourceCycle;
          if (!anyActive) return;

          const allLinks = computeFlowLinks(dsn.objects).filter((l) => sim[l.layer]);
          for (let i = 0; i < allLinks.length; i++) {
            const link = allLinks[i];
            const color = LAYER_COLORS[link.layer];
            const start = new THREE.Vector3(link.from.x, link.from.y, link.from.z);
            const end = new THREE.Vector3(link.to.x, link.to.y, link.to.z);
            const dist = start.distanceTo(end);
            if (dist < 1) continue;

            const arcHeight =
              link.layer === 'energy'
                ? Math.min(7, 2.2 + dist * 0.1)
                : link.layer === 'resourceCycle'
                  ? Math.min(5.5, 1.8 + dist * 0.08)
                  : Math.min(3.0, 0.8 + dist * 0.04);

            const mid = new THREE.Vector3(
              (start.x + end.x) / 2,
              Math.max(start.y, end.y) + arcHeight,
              (start.z + end.z) / 2,
            );

            const curve = new THREE.CatmullRomCurve3([start, mid, end]);
            const tubeGeo = new THREE.TubeGeometry(curve, 20, link.layer === 'water' ? 0.14 : 0.1, 6, false);
            const tubeMat = new THREE.MeshStandardMaterial({
              color,
              emissive: color,
              emissiveIntensity: 0.35,
              transparent: true,
              opacity: 0.65,
              roughness: 0.3,
            });
            simGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

            // 2 animated pulse beads along each curve
            const pulseGeo = new THREE.SphereGeometry(link.layer === 'water' ? 0.28 : 0.24, 8, 8);
            const pulseMat = new THREE.MeshStandardMaterial({
              color: 0xffffff,
              emissive: color,
              emissiveIntensity: 0.95,
              roughness: 0.2,
            });
            const m1 = new THREE.Mesh(pulseGeo, pulseMat);
            const m2 = new THREE.Mesh(pulseGeo, pulseMat);
            simGroup.add(m1, m2);
            engine.pulseStreams.push({
              curve,
              meshes: [m1, m2],
              speed: link.layer === 'energy' ? 0.42 : 0.28,
              offset: (i * 0.19) % 1,
            });
          }
        },
      };

      engineRef.current = engine;
      engine.rebuildTerrain();
      engine.rebuildObjects();
      engine.rebuildSimulations();

      // Cancel camera preset animation if user grabs OrbitControls
      const onControlStart = () => {
        engine.cameraTransitionActive = false;
      };
      controls.addEventListener('start', onControlStart);

      // Raycasting, selection, tap-to-place, and drag-to-move interaction
      const raycaster = new THREE.Raycaster();
      let pointerDownPos = { x: 0, y: 0 };
      let draggingId: string | null = null;
      let dragOffset = { x: 0, z: 0 };

      const getNdc = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const raycastGround = (clientX: number, clientY: number): THREE.Vector3 | null => {
        getNdc(clientX, clientY);
        raycaster.setFromCamera(_ndc, camera);
        const hit = raycaster.ray.intersectPlane(_groundPlane, _hitPoint);
        return hit ? hit.clone() : null;
      };

      const clampToPlot = (x: number, z: number, width: number, depth: number) => {
        const { plotWidthM, plotDepthM } = propsRef.current.design;
        const halfW = plotWidthM / 2;
        const halfD = plotDepthM / 2;
        let nx = Math.max(-halfW + width / 2 + 0.5, Math.min(halfW - width / 2 - 0.5, x));
        let nz = Math.max(-halfD + depth / 2 + 0.5, Math.min(halfD - depth / 2 - 0.5, z));
        if (propsRef.current.snapToGrid) {
          nx = Math.round(nx);
          nz = Math.round(nz);
        } else {
          nx = Math.round(nx * 2) / 2;
          nz = Math.round(nz * 2) / 2;
        }
        return { x: nx, z: nz };
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        pointerDownPos = { x: e.clientX, y: e.clientY };

        const { interactionMode: mode, selectedId: selId, design: dsn } = propsRef.current;
        if (mode === 'move' && selId) {
          getNdc(e.clientX, e.clientY);
          raycaster.setFromCamera(_ndc, camera);
          const hits = raycaster.intersectObjects(engine.hitProxies, false);
          const hitSelf = hits.find((h) => h.object.userData?.instanceId === selId);
          if (hitSelf) {
            const groundHit = raycastGround(e.clientX, e.clientY);
            const obj = dsn.objects.find((o) => o.id === selId);
            if (groundHit && obj) {
              draggingId = selId;
              dragOffset = { x: obj.position.x - groundHit.x, z: obj.position.z - groundHit.z };
              controls.enabled = false;
              renderer.domElement.setPointerCapture(e.pointerId);
            }
          }
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!draggingId) return;
        const groundHit = raycastGround(e.clientX, e.clientY);
        const obj = propsRef.current.design.objects.find((o) => o.id === draggingId);
        if (!groundHit || !obj) return;
        const clamped = clampToPlot(
          groundHit.x + dragOffset.x,
          groundHit.z + dragOffset.z,
          obj.dimensions.width,
          obj.dimensions.depth,
        );
        // Live visual preview during drag without rebuilding entire scene each pixel
        const grp = objectsGroup.getObjectByName(draggingId);
        if (grp) {
          grp.position.set(clamped.x, 0, clamped.z);
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (draggingId) {
          const id = draggingId;
          draggingId = null;
          controls.enabled = true;
          try {
            renderer.domElement.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          const grp = objectsGroup.getObjectByName(id);
          if (grp) {
            propsRef.current.onMoveObject(id, grp.position.x, grp.position.z);
          }
          return;
        }

        // Distinguish tap/click from camera orbit drag
        const dx = e.clientX - pointerDownPos.x;
        const dy = e.clientY - pointerDownPos.y;
        if (dx * dx + dy * dy > 36) return;

        // If user is in tap-to-place mode from component library
        if (propsRef.current.placingType) {
          const pt = raycastGround(e.clientX, e.clientY);
          if (pt) {
            const clamped = clampToPlot(pt.x, pt.z, 6, 6);
            propsRef.current.onPlacedTap(propsRef.current.placingType, clamped.x, clamped.z);
          }
          return;
        }

        // Otherwise raycast against farm objects
        getNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(_ndc, camera);
        const hits = raycaster.intersectObjects(engine.hitProxies, false);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData?.instanceId as string | undefined;
          if (hitId) {
            propsRef.current.onSelect(hitId);
            return;
          }
        }
        propsRef.current.onSelect(null);
      };

      // HTML5 drag-and-drop from desktop component library directly onto 3D terrain
      const onDragOver = (e: DragEvent) => {
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      };

      const onDrop = (e: DragEvent) => {
        e.preventDefault();
        const type = e.dataTransfer?.getData('application/x-krishi-farm-component') as FarmComponentType | undefined;
        if (!type) return;
        const pt = raycastGround(e.clientX, e.clientY);
        if (pt) {
          const clamped = clampToPlot(pt.x, pt.z, 6, 6);
          propsRef.current.onDropComponent(type, clamped.x, clamped.z);
        }
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglLost(true);
      };
      const onContextRestored = () => {
        setWebglLost(false);
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointermove', onPointerMove);
      renderer.domElement.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('dragover', onDragOver);
      renderer.domElement.addEventListener('drop', onDrop);
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      const resizeObserver = new ResizeObserver(() => {
        if (!container) return;
        const w = Math.max(1, container.clientWidth);
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      // Paced animation loop (software WebGL uses fenceSync afterDraw guard)
      let disposed = false;
      let frameId = 0;
      const clock = new THREE.Clock();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (disposed) {
              if (sync) gl.deleteSync(sync);
              return;
            }
            const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (state === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 5);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 5);
        } else {
          frameId = window.setTimeout(cb, 80);
        }
      }

      const tick = () => {
        if (disposed) return;
        const delta = Math.min(clock.getDelta(), 0.1);
        const elapsed = clock.getElapsedTime();

        // Smooth camera preset transitions
        if (engine.cameraTransitionActive) {
          _targetCamPos.copy(engine.desiredCamPos);
          _targetCtrlPos.copy(engine.desiredTarget);
          const alpha = 1 - Math.exp(-6.5 * delta);
          camera.position.lerp(_targetCamPos, alpha);
          controls.target.lerp(_targetCtrlPos, alpha);
          if (
            camera.position.distanceToSquared(_targetCamPos) < 0.08 &&
            controls.target.distanceToSquared(_targetCtrlPos) < 0.04
          ) {
            camera.position.copy(_targetCamPos);
            controls.target.copy(_targetCtrlPos);
            engine.cameraTransitionActive = false;
          }
        }

        // Animate rotors, aerators, anemometers, water shimmer, fish & ducks
        for (const r of animHandles.windRotors) {
          r.rotation.z -= delta * 2.1;
        }
        for (const a of animHandles.aerators) {
          a.rotation.z += delta * 4.5;
        }
        for (const an of animHandles.anemometers) {
          an.rotation.y += delta * 3.8;
        }
        textures.water.offset.x = (elapsed * 0.035) % 1;
        textures.water.offset.y = (elapsed * 0.02) % 1;

        for (const critter of animHandles.ducksAndFish) {
          const ang = elapsed * 0.45 + critter.phase;
          critter.mesh.position.x = critter.baseX + Math.cos(ang) * critter.radius;
          critter.mesh.position.z = critter.baseZ + Math.sin(ang) * critter.radius * 0.7;
          critter.mesh.rotation.y = -ang + Math.PI / 2;
        }

        // Animate live simulation pulse spheres along curves
        for (const stream of engine.pulseStreams) {
          for (let i = 0; i < stream.meshes.length; i++) {
            const t = (elapsed * stream.speed + stream.offset + i * 0.5) % 1;
            stream.curve.getPointAt(t, stream.meshes[i].position);
          }
        }

        controls.update();
        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      };

      tick();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointermove', onPointerMove);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('dragover', onDragOver);
        renderer.domElement.removeEventListener('drop', onDrop);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        disposeObjectHierarchy(scene);
        textures.dispose();
        envTex.dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, []);

    // 2. Sync terrain dimensions/type & grid visibility
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.rebuildTerrain();
    }, [design.plotWidthM, design.plotDepthM, design.terrain]);

    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.gridGroup.visible = showGrid;
    }, [showGrid]);

    // 3. Sync farm objects & selection highlight
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.rebuildObjects();
      eng.rebuildSimulations();
    }, [design.objects, selectedId]);

    // 4. Sync simulation flow layers
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.rebuildSimulations();
    }, [simulations]);

    return (
      <div className="relative w-full h-full overflow-hidden bg-[#dbece8]">
        <div
          ref={mountRef}
          className={`w-full h-full ${placingType ? 'cursor-crosshair' : interactionMode === 'move' && selectedId ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'}`}
        />
        {webglLost && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#eef5f1] text-[#17352d] p-6 text-center">
            <p className="text-base font-semibold">3D Graphics Context Paused</p>
            <p className="text-sm text-[#425c53] mt-1 max-w-md">
              Your device temporarily paused WebGL rendering. Your farm layout is safely preserved in memory.
            </p>
          </div>
        )}
      </div>
    );
  },
);
