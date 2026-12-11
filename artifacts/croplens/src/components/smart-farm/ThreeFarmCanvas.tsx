import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Eye, RotateCcw } from 'lucide-react';
import type { FarmLayoutZone } from '@/lib/smart-farm-types';

interface ThreeFarmCanvasProps {
  farmName: string;
  areaAcres: number;
  zones: FarmLayoutZone[];
  selectedZoneId: string | null;
  onSelectZone: (zoneId: string | null) => void;
}

function createSoilCanvasTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#c9b38c';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 8) {
      ctx.fillStyle = y % 16 === 0 ? 'rgba(138, 108, 70, 0.16)' : 'rgba(255, 245, 224, 0.12)';
      ctx.fillRect(0, y, 256, 4);
    }
    for (let i = 0; i < 650; i++) {
      const rx = (i * 73) % 256;
      const ry = (i * 137) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(92, 68, 42, 0.14)' : 'rgba(220, 200, 168, 0.18)';
      ctx.fillRect(rx, ry, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function ThreeFarmCanvas({
  farmName,
  areaAcres,
  zones,
  selectedZoneId,
  onSelectZone,
}: ThreeFarmCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const cameraActionRef = useRef<{ setOverview: () => void; setTopDown: () => void } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is not supported on this browser. Switch to 2D Farm Map view.');
      return;
    }

    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const glRenderer = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    const isSoftwareGl = /SwiftShader|llvmpipe|Software|Mesa/i.test(glRenderer);

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(340, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#dbe8dc');
    scene.fog = new THREE.Fog('#dbe8dc', 42, 115);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.55;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 220);
    camera.position.set(17, 15.5, 19);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI * 0.46;
    controls.minDistance = 8;
    controls.maxDistance = 48;
    controls.target.set(0, 0.3, 0);
    controls.update();

    // Sunlit outdoor daylight rig
    const hemiLight = new THREE.HemisphereLight('#f0f9ff', '#8b7355', 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff7e6', 2.0);
    sunLight.position.set(18, 26, 14);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 75;
      const d = 18;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight('#cce4ff', 0.45);
    fillLight.position.set(-14, 10, -12);
    scene.add(fillLight);

    const disposables: Array<{ dispose: () => void }> = [envTarget, pmrem];
    const track = <T extends { dispose: () => void }>(item: T): T => {
      disposables.push(item);
      return item;
    };

    // Surround terrain + farm parcel base (20m x 20m normalized schematic parcel)
    const PARCEL_SIZE = 20;
    const outerGroundGeo = track(new THREE.PlaneGeometry(140, 140));
    const outerGroundMat = track(
      new THREE.MeshStandardMaterial({ color: '#c8d6bf', roughness: 0.96, metalness: 0 }),
    );
    const outerGround = new THREE.Mesh(outerGroundGeo, outerGroundMat);
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.18;
    scene.add(outerGround);

    const soilTex = track(createSoilCanvasTexture());
    const parcelGeo = track(new THREE.BoxGeometry(PARCEL_SIZE, 0.34, PARCEL_SIZE));
    const parcelMat = track(
      new THREE.MeshStandardMaterial({
        map: soilTex,
        color: '#d4be96',
        roughness: 0.92,
        metalness: 0,
      }),
    );
    const parcelMesh = new THREE.Mesh(parcelGeo, parcelMat);
    parcelMesh.position.y = -0.02;
    parcelMesh.receiveShadow = !isSoftwareGl;
    scene.add(parcelMesh);

    // Farm boundary wooden posts + fence rail
    const postGeo = track(new THREE.CylinderGeometry(0.08, 0.1, 0.72, 6));
    const postMat = track(new THREE.MeshStandardMaterial({ color: '#6b4f35', roughness: 0.85 }));
    const fencePositions: THREE.Vector3[] = [];
    const half = PARCEL_SIZE / 2;
    for (let i = -half; i <= half; i += 2.5) {
      fencePositions.push(new THREE.Vector3(i, 0.36, -half));
      fencePositions.push(new THREE.Vector3(i, 0.36, half));
      if (Math.abs(i) < half) {
        fencePositions.push(new THREE.Vector3(-half, 0.36, i));
        fencePositions.push(new THREE.Vector3(half, 0.36, i));
      }
    }
    const postInst = new THREE.InstancedMesh(postGeo, postMat, fencePositions.length);
    const dummy = new THREE.Object3D();
    fencePositions.forEach((p, idx) => {
      dummy.position.copy(p);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);
    });
    postInst.instanceMatrix.needsUpdate = true;
    scene.add(postInst);

    // Interactive zone meshes
    const pickTargets: THREE.Object3D[] = [];
    const cropRowGeo = track(new THREE.BoxGeometry(1, 0.16, 0.24));
    const leafClusterGeo = track(new THREE.IcosahedronGeometry(0.18, 0));
    const pipeGeo = track(new THREE.CylinderGeometry(0.025, 0.025, 1, 6));
    const dripPipeMat = track(new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.4 }));

    for (const z of zones) {
      const zw = Math.max(1.2, (z.width / 100) * (PARCEL_SIZE - 1.2));
      const zd = Math.max(1.2, (z.height / 100) * (PARCEL_SIZE - 1.2));
      const cx = ((z.x + z.width / 2) / 100 - 0.5) * (PARCEL_SIZE - 1.2);
      const cz = ((z.y + z.height / 2) / 100 - 0.5) * (PARCEL_SIZE - 1.2);
      const isSelected = z.id === selectedZoneId;

      const group = new THREE.Group();
      group.position.set(cx, 0.16, cz);
      group.userData = { zoneId: z.id };

      if (z.zoneType === 'water_storage') {
        // Composite pond: earthen bund + reflective water plane + pump house + intake pipe
        const bundGeo = track(new THREE.BoxGeometry(zw, 0.26, zd));
        const bundMat = track(
          new THREE.MeshStandardMaterial({
            color: isSelected ? '#92704a' : '#856a4b',
            roughness: 0.9,
          }),
        );
        const bund = new THREE.Mesh(bundGeo, bundMat);
        bund.position.y = 0.13;
        bund.userData = { zoneId: z.id };
        group.add(bund);
        pickTargets.push(bund);

        const waterGeo = track(new THREE.PlaneGeometry(Math.max(0.6, zw - 0.45), Math.max(0.6, zd - 0.45)));
        const waterMat = track(
          new THREE.MeshPhysicalMaterial({
            color: '#0284c7',
            roughness: 0.12,
            metalness: 0.08,
            clearcoat: 0.85,
            clearcoatRoughness: 0.1,
          }),
        );
        const water = new THREE.Mesh(waterGeo, waterMat);
        water.rotation.x = -Math.PI / 2;
        water.position.y = 0.27;
        water.userData = { zoneId: z.id };
        group.add(water);
        pickTargets.push(water);

        // Pump house box + roof
        const pumpBodyGeo = track(new THREE.BoxGeometry(0.65, 0.55, 0.65));
        const pumpBodyMat = track(new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.8 }));
        const pumpBody = new THREE.Mesh(pumpBodyGeo, pumpBodyMat);
        pumpBody.position.set(zw / 2 - 0.45, 0.5, -zd / 2 + 0.45);
        pumpBody.castShadow = !isSoftwareGl;
        group.add(pumpBody);

        const pumpRoofGeo = track(new THREE.ConeGeometry(0.55, 0.26, 4));
        const pumpRoofMat = track(new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.7 }));
        const pumpRoof = new THREE.Mesh(pumpRoofGeo, pumpRoofMat);
        pumpRoof.position.set(zw / 2 - 0.45, 0.9, -zd / 2 + 0.45);
        pumpRoof.rotation.y = Math.PI / 4;
        group.add(pumpRoof);
      } else if (z.zoneType === 'greenhouse') {
        // Composite polyhouse: plinth + arched translucent canopy + steel ribs + door frame
        const plinthGeo = track(new THREE.BoxGeometry(zw, 0.14, zd));
        const plinthMat = track(new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.85 }));
        const plinth = new THREE.Mesh(plinthGeo, plinthMat);
        plinth.position.y = 0.07;
        plinth.userData = { zoneId: z.id };
        group.add(plinth);
        pickTargets.push(plinth);

        const radius = Math.min(zw, zd) * 0.44;
        const length = Math.max(zw, zd) * 0.92;
        const tunnelGeo = track(new THREE.CylinderGeometry(radius, radius, length, 14, 1, false, 0, Math.PI));
        const tunnelMat = track(
          new THREE.MeshPhysicalMaterial({
            color: isSelected ? '#ccfbf1' : '#f0fdfa',
            roughness: 0.25,
            metalness: 0.05,
            transmission: 0.45,
            transparent: true,
            opacity: 0.82,
          }),
        );
        const tunnel = new THREE.Mesh(tunnelGeo, tunnelMat);
        tunnel.position.y = 0.16;
        if (zw >= zd) {
          tunnel.rotation.z = Math.PI / 2;
        } else {
          tunnel.rotation.x = Math.PI / 2;
        }
        tunnel.userData = { zoneId: z.id };
        group.add(tunnel);
        pickTargets.push(tunnel);

        // Metal support arches
        const ribMat = track(new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.7, roughness: 0.35 }));
        const ribGeo = track(new THREE.TorusGeometry(radius + 0.03, 0.03, 6, 14, Math.PI));
        for (let r = -1; r <= 1; r++) {
          const rib = new THREE.Mesh(ribGeo, ribMat);
          rib.position.y = 0.16;
          if (zw >= zd) {
            rib.rotation.y = Math.PI / 2;
            rib.position.x = r * (length * 0.35);
          } else {
            rib.position.z = r * (length * 0.35);
          }
          group.add(rib);
        }
      } else if (z.zoneType === 'path') {
        const pathGeo = track(new THREE.BoxGeometry(zw, 0.08, zd));
        const pathMat = track(
          new THREE.MeshStandardMaterial({
            color: isSelected ? '#a8a29e' : '#b8afa2',
            roughness: 0.95,
          }),
        );
        const pathMesh = new THREE.Mesh(pathGeo, pathMat);
        pathMesh.position.y = 0.04;
        pathMesh.userData = { zoneId: z.id };
        group.add(pathMesh);
        pickTargets.push(pathMesh);
      } else {
        // Crop / Orchard / Nursery plot with soil bed + instanced crop rows + optional drip laterals
        const bedGeo = track(new THREE.BoxGeometry(zw, 0.12, zd));
        const bedMat = track(
          new THREE.MeshStandardMaterial({
            color: isSelected ? '#5c4028' : '#785a3c',
            roughness: 0.92,
          }),
        );
        const bed = new THREE.Mesh(bedGeo, bedMat);
        bed.position.y = 0.06;
        bed.receiveShadow = !isSoftwareGl;
        bed.userData = { zoneId: z.id };
        group.add(bed);
        pickTargets.push(bed);

        const rowCount = Math.max(2, Math.min(8, Math.floor(zd / 0.7)));
        const rowLen = Math.max(0.6, zw - 0.5);
        const ridgeMat = track(new THREE.MeshStandardMaterial({ color: '#6b4e32', roughness: 0.95 }));
        const ridgeInst = new THREE.InstancedMesh(cropRowGeo, ridgeMat, rowCount);

        const foliageColor =
          z.zoneType === 'orchard'
            ? '#15803d'
            : z.zoneType === 'nursery'
              ? '#0d9488'
              : z.color || '#22c55e';
        const leafMat = track(
          new THREE.MeshStandardMaterial({
            color: isSelected ? '#16a34a' : foliageColor,
            roughness: 0.78,
          }),
        );
        const colsPerRow = Math.max(3, Math.min(10, Math.floor(rowLen / 0.55)));
        const leafInst = new THREE.InstancedMesh(leafClusterGeo, leafMat, rowCount * colsPerRow);

        let leafIdx = 0;
        for (let r = 0; r < rowCount; r++) {
          const rz = -zd / 2 + 0.45 + (r / Math.max(1, rowCount - 1)) * Math.max(0.2, zd - 0.9);
          dummy.position.set(0, 0.18, rz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(rowLen, 1, 1);
          dummy.updateMatrix();
          ridgeInst.setMatrixAt(r, dummy.matrix);

          // Drip or sprinkler lateral visual along row
          if (z.irrigationType === 'drip' || z.irrigationType === 'sprinkler') {
            const pipe = new THREE.Mesh(pipeGeo, dripPipeMat);
            pipe.rotation.z = Math.PI / 2;
            pipe.scale.set(1, rowLen, 1);
            pipe.position.set(0, 0.27, rz + 0.14);
            group.add(pipe);
          }

          for (let c = 0; c < colsPerRow; c++) {
            const rx =
              -rowLen / 2 + 0.25 + (c / Math.max(1, colsPerRow - 1)) * Math.max(0.1, rowLen - 0.5);
            const scaleVar = z.zoneType === 'orchard' ? 1.8 : 0.88 + ((r + c) % 3) * 0.15;
            dummy.position.set(rx, z.zoneType === 'orchard' ? 0.55 : 0.34, rz);
            dummy.rotation.set(0, (r * 1.1 + c * 0.7) % Math.PI, 0);
            dummy.scale.set(scaleVar, scaleVar * (z.zoneType === 'orchard' ? 1.2 : 0.85), scaleVar);
            dummy.updateMatrix();
            leafInst.setMatrixAt(leafIdx++, dummy.matrix);
          }
        }
        ridgeInst.instanceMatrix.needsUpdate = true;
        leafInst.instanceMatrix.needsUpdate = true;
        leafInst.castShadow = !isSoftwareGl;
        group.add(ridgeInst);
        group.add(leafInst);
      }

      // Highlight outline when selected
      if (isSelected) {
        const edgeGeo = track(new THREE.EdgesGeometry(new THREE.BoxGeometry(zw + 0.16, 0.24, zd + 0.16)));
        const edgeMat = track(new THREE.LineBasicMaterial({ color: '#047857' }));
        const wire = new THREE.LineSegments(edgeGeo, edgeMat);
        wire.position.y = 0.22;
        group.add(wire);
      }

      scene.add(group);
    }

    // Coalesced on-demand rendering loop
    let rafId = 0;
    let renderScheduled = false;
    let dampingTicks = 0;

    const doRender = () => {
      renderScheduled = false;
      const moved = controls.update();
      renderer.render(scene, camera);
      if (moved && dampingTicks < 45) {
        dampingTicks++;
        requestRender();
      } else {
        dampingTicks = 0;
      }
    };

    const requestRender = () => {
      if (renderScheduled) return;
      renderScheduled = true;
      rafId = requestAnimationFrame(doRender);
    };

    const onControlChange = () => {
      dampingTicks = 0;
      requestRender();
    };
    controls.addEventListener('change', onControlChange);

    cameraActionRef.current = {
      setOverview: () => {
        camera.position.set(17, 15.5, 19);
        controls.target.set(0, 0.3, 0);
        controls.update();
        requestRender();
      },
      setTopDown: () => {
        camera.position.set(0, 27, 0.01);
        controls.target.set(0, 0, 0);
        controls.update();
        requestRender();
      },
    };

    // Raycasting click-select with drag threshold
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const onPointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (dist > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickTargets, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData?.zoneId;
        if (typeof hitId === 'string') {
          onSelectZone(hitId);
        }
      } else {
        onSelectZone(null);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(340, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    // Initial render
    requestRender();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.removeEventListener('change', onControlChange);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      for (const item of disposables) {
        try {
          item.dispose();
        } catch {
          // ignore
        }
      }
      renderer.dispose();
    };
  }, [zones, selectedZoneId, onSelectZone]);

  if (webglError) {
    return (
      <div className="flex h-[380px] items-center justify-center rounded-xl border border-stone-200 bg-stone-50 p-6 text-center text-sm text-stone-600">
        {webglError}
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-xl border border-stone-200 bg-[#dbe8dc]">
      <div
        ref={mountRef}
        className="h-[420px] w-full cursor-grab active:cursor-grabbing"
        aria-label={`Interactive 3D schematic model of ${farmName}`}
      />
      {/* Clean opaque top-left badge (no backdrop-filter over WebGL) */}
      <div className="pointer-events-none absolute left-3 top-3 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs shadow-sm">
        <div className="font-bold text-stone-900">{farmName} ({areaAcres} Acres)</div>
        <div className="text-[11px] text-stone-500">
          Schematic 3D Layout Model · Drag to orbit, scroll to zoom, click zone
        </div>
      </div>

      {/* Camera preset dock */}
      <div className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white p-1 shadow-sm">
        <button
          type="button"
          onClick={() => cameraActionRef.current?.setOverview()}
          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
        >
          <RotateCcw className="h-3.5 w-3.5" /> 3D Orbit
        </button>
        <button
          type="button"
          onClick={() => cameraActionRef.current?.setTopDown()}
          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
        >
          <Eye className="h-3.5 w-3.5" /> Top Plan
        </button>
      </div>
    </div>
  );
}
