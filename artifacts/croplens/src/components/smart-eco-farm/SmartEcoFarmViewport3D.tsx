import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  buildSmartEcoFarmScene,
  SmartEcoFarmSceneHandles,
  updateSmartEcoFarmScene,
} from './scene-builder';
import {
  getResponsiveOverviewCamera,
  mapSceneZoneToSection,
} from './farm-data';
import { MainSectionId, SimulatorControlsState } from './types';

export interface SmartEcoFarmViewportHandle {
  flyTo: (position: [number, number, number], target: [number, number, number]) => void;
  goHome: () => void;
  resetView: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
}

interface SmartEcoFarmViewport3DProps {
  controls: SimulatorControlsState;
  batteryChargePct: number;
  reservoirLevelPct: number;
  highlightZoneId: string | null;
  interactionLocked: boolean;
  onSelectSection: (sectionId: MainSectionId) => void;
}

const MIN_CAMERA_DISTANCE = 16;
const MAX_CAMERA_DISTANCE = 76;

function detectWebGLProfile(): { supported: boolean; isSoftwareGl: boolean; isMobile: boolean } {
  const isMobile =
    typeof window !== 'undefined' &&
    (window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 768);
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: true, isMobile };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const param = dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa OffScreen/i.test(gpu);
    return { supported: true, isSoftwareGl, isMobile };
  } catch {
    return { supported: false, isSoftwareGl: true, isMobile };
  }
}

export const SmartEcoFarmViewport3D = forwardRef<
  SmartEcoFarmViewportHandle,
  SmartEcoFarmViewport3DProps
>(function SmartEcoFarmViewport3D(
  {
    controls,
    batteryChargePct,
    reservoirLevelPct,
    highlightZoneId,
    interactionLocked,
    onSelectSection,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  // Live mutable refs so state changes never tear down or duplicate WebGL loops
  const controlsStateRef = useRef<SimulatorControlsState>(controls);
  const batteryRef = useRef<number>(batteryChargePct);
  const reservoirRef = useRef<number>(reservoirLevelPct);
  const highlightRef = useRef<string | null>(highlightZoneId);
  const lockedRef = useRef<boolean>(interactionLocked);
  const onSelectSectionRef = useRef(onSelectSection);

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);

  const cameraGoalRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(44, 31, 46),
    target: new THREE.Vector3(0, 1.2, 0.5),
  });

  useEffect(() => {
    controlsStateRef.current = controls;
  }, [controls]);

  useEffect(() => {
    batteryRef.current = batteryChargePct;
  }, [batteryChargePct]);

  useEffect(() => {
    reservoirRef.current = reservoirLevelPct;
  }, [reservoirLevelPct]);

  useEffect(() => {
    highlightRef.current = highlightZoneId;
  }, [highlightZoneId]);

  useEffect(() => {
    lockedRef.current = interactionLocked;
    if (orbitRef.current) {
      orbitRef.current.enableRotate = !interactionLocked;
      orbitRef.current.enableZoom = !interactionLocked;
    }
  }, [interactionLocked]);

  useEffect(() => {
    onSelectSectionRef.current = onSelectSection;
  }, [onSelectSection]);

  const flyTo = useCallback(
    (position: [number, number, number], target: [number, number, number]) => {
      cameraGoalRef.current.pos.set(position[0], position[1], position[2]);
      cameraGoalRef.current.target.set(target[0], target[1], target[2]);
      cameraGoalRef.current.active = true;
    },
    []
  );

  const getFittedOverview = useCallback(() => {
    const container = mountRef.current;
    const aspect = container
      ? Math.max(300, container.clientWidth) / Math.max(300, container.clientHeight)
      : 1.6;
    return getResponsiveOverviewCamera(aspect);
  }, []);

  const goHome = useCallback(() => {
    const fitted = getFittedOverview();
    flyTo(fitted.position, fitted.target);
  }, [flyTo, getFittedOverview]);

  const resetView = useCallback(() => {
    const fitted = getFittedOverview();
    flyTo(fitted.position, fitted.target);
  }, [flyTo, getFittedOverview]);

  // Smooth Zoom In / Zoom Out around the current camera target without losing sight of the farm
  const stepZoom = useCallback((factor: number) => {
    const camera = cameraRef.current;
    const orbit = orbitRef.current;
    if (!camera || !orbit) return;

    const target = cameraGoalRef.current.active
      ? cameraGoalRef.current.target.clone()
      : orbit.target.clone();
    const currentPos = cameraGoalRef.current.active
      ? cameraGoalRef.current.pos.clone()
      : camera.position.clone();

    const offset = currentPos.sub(target);
    const currentDist = offset.length();
    const nextDist = THREE.MathUtils.clamp(
      currentDist * factor,
      MIN_CAMERA_DISTANCE,
      MAX_CAMERA_DISTANCE
    );
    offset.setLength(nextDist);
    const nextPos = target.clone().add(offset);
    nextPos.y = Math.max(5.5, nextPos.y);

    cameraGoalRef.current.pos.copy(nextPos);
    cameraGoalRef.current.target.copy(target);
    cameraGoalRef.current.active = true;
  }, []);

  const zoomIn = useCallback(() => stepZoom(0.76), [stepZoom]);
  const zoomOut = useCallback(() => stepZoom(1.28), [stepZoom]);

  useImperativeHandle(
    ref,
    () => ({
      flyTo,
      goHome,
      resetView,
      zoomIn,
      zoomOut,
    }),
    [flyTo, goHome, resetView, zoomIn, zoomOut]
  );

  // Initialize single managed WebGLRenderer + Three.js scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { supported, isSoftwareGl, isMobile } = detectWebGLProfile();
    if (!supported) {
      setWebglUnavailable(true);
      return;
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    // Balanced pixel ratio: crisp on desktop, cool & fast on Android phones
    const dprCap = isSoftwareGl ? 1 : isMobile ? 1.5 : 2;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap));

    const initW = Math.max(300, container.clientWidth || 960);
    const initH = Math.max(320, container.clientHeight || 560);
    renderer.setSize(initW, initH);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde4f2);
    scene.fog = new THREE.Fog(0xcde4f2, 74, 175);

    // PMREM Studio/Daylight Environment Map for realistic PBR reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.55;

    // Warm Daylight Rig + Cool Sky Bounce
    const hemi = new THREE.HemisphereLight(0xe6f3fc, 0x6f7f54, 0.82);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfff8ea, 2.05);
    sun.position.set(32, 46, 28);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      const shadowRes = isMobile ? 1024 : 2048;
      sun.shadow.mapSize.set(shadowRes, shadowRes);
      sun.shadow.camera.left = -42;
      sun.shadow.camera.right = 42;
      sun.shadow.camera.top = 34;
      sun.shadow.camera.bottom = -34;
      sun.shadow.camera.near = 6;
      sun.shadow.camera.far = 135;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.025;
    }
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0xc8e1f5, 0.42);
    fill.position.set(-28, 18, -32);
    scene.add(fill);

    // Responsive Auto-Fit Isometric Camera
    const fitted = getResponsiveOverviewCamera(initW / initH);
    const camera = new THREE.PerspectiveCamera(42, initW / initH, 0.4, 280);
    camera.position.set(...fitted.position);
    cameraRef.current = camera;

    cameraGoalRef.current.pos.set(...fitted.position);
    cameraGoalRef.current.target.set(...fitted.target);

    // Safe, Gentle OrbitControls — Pan disabled so visitors never lose sight of the farm
    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.target.set(...fitted.target);
    orbit.enablePan = false;
    orbit.enableDamping = !isSoftwareGl;
    orbit.dampingFactor = 0.08;
    orbit.minPolarAngle = 0.35;
    orbit.maxPolarAngle = Math.PI / 2 - 0.14;
    orbit.minDistance = MIN_CAMERA_DISTANCE;
    orbit.maxDistance = MAX_CAMERA_DISTANCE;
    orbit.rotateSpeed = 0.48;
    orbit.zoomSpeed = 0.72;
    orbit.enableRotate = !lockedRef.current;
    orbit.enableZoom = !lockedRef.current;
    orbit.update();
    orbitRef.current = orbit;

    const onOrbitStart = () => {
      if (!lockedRef.current) {
        cameraGoalRef.current.active = false;
      }
    };
    orbit.addEventListener('start', onOrbitStart);

    // Preserve the entire detailed 3D Smart Eco-Farm scene unchanged!
    const maxAniso = isSoftwareGl ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const handles: SmartEcoFarmSceneHandles = buildSmartEcoFarmScene(maxAniso, isSoftwareGl);
    scene.add(handles.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Simplified click-to-focus (blocked during active automatic Demo Mode)
    const raycaster = new THREE.Raycaster();
    const downPos = new THREE.Vector2();
    const ndc = new THREE.Vector2();

    const onPointerDown = (e: PointerEvent) => {
      downPos.set(e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (lockedRef.current) return;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 7) return;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(handles.interactables, false);
      if (hits.length > 0) {
        const zoneId = hits[0].object.userData?.zoneId as string | undefined;
        if (zoneId) {
          onSelectSectionRef.current(mapSceneZoneToSection(zoneId));
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(300, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Single Managed Animation Loop (GPU rAF + Software-WebGL fenceSync pacing)
    let disposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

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
          const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (status === gl.UNSIGNALED) {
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

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      // Smooth damped camera transitions
      const goal = cameraGoalRef.current;
      if (goal.active) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, 3.8, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, 3.8, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, 3.8, dt);
        orbit.target.x = THREE.MathUtils.damp(orbit.target.x, goal.target.x, 4.2, dt);
        orbit.target.y = THREE.MathUtils.damp(orbit.target.y, goal.target.y, 4.2, dt);
        orbit.target.z = THREE.MathUtils.damp(orbit.target.z, goal.target.z, 4.2, dt);

        if (
          camera.position.distanceTo(goal.pos) < 0.08 &&
          orbit.target.distanceTo(goal.target) < 0.08
        ) {
          goal.active = false;
        }
      }

      orbit.update();

      updateSmartEcoFarmScene(
        handles,
        controlsStateRef.current,
        batteryRef.current,
        reservoirRef.current,
        highlightRef.current,
        elapsed,
        dt
      );

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = window.requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      ro.disconnect();
      orbit.removeEventListener('start', onOrbitStart);
      orbit.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      handles.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      cameraRef.current = null;
      orbitRef.current = null;
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#D8F3DC] text-[#081C15] p-6 text-center">
        <div className="max-w-md bg-white border border-[#95D5B2] rounded-2xl p-6 shadow-sm">
          <h3 className="text-lg font-bold text-[#1B4332]">3D Display Unavailable</h3>
          <p className="text-sm text-[#2D6A4F] mt-2 leading-relaxed">
            WebGL is currently disabled on this device. Please enable hardware acceleration or use a
            WebGL-capable browser to view the 3D Smart Eco-Farm.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-[#cde4f2] select-none overflow-hidden">
      <div
        ref={mountRef}
        className={`w-full h-full touch-none ${interactionLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
      />
      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#081C15]/85 text-white p-6">
          <div className="bg-[#1B4332] border border-[#74C69D]/50 rounded-xl p-5 max-w-sm text-center">
            <p className="font-semibold text-base">Restoring 3D View</p>
            <p className="text-xs text-[#B7E4C7] mt-1">
              Graphics context paused briefly and is resuming automatically.
            </p>
          </div>
        </div>
      )}
    </div>
  );
});
