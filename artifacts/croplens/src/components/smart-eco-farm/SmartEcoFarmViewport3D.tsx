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
import { CAMERA_MODES, INSPECTABLE_ZONES } from './farm-data';
import { SimulatorControlsState, TimeOfDayPreset } from './types';

export interface SmartEcoFarmViewportHandle {
  flyTo: (position: [number, number, number], target: [number, number, number]) => void;
  resetView: () => void;
  captureSnapshot: () => string | null;
}

interface SmartEcoFarmViewport3DProps {
  controls: SimulatorControlsState;
  batteryChargePct: number;
  reservoirLevelPct: number;
  selectedZoneId: string | null;
  onSelectZone: (zoneId: string) => void;
}

function detectSoftwareWebGL(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: true };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const param = dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa OffScreen/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

const SUN_LIGHTING: Record<
  TimeOfDayPreset,
  {
    pos: [number, number, number];
    sunColor: number;
    sunIntensity: number;
    skyColor: number;
    hemiSky: number;
    hemiIntensity: number;
  }
> = {
  morning: {
    pos: [46, 26, 22],
    sunColor: 0xffe9c7,
    sunIntensity: 1.75,
    skyColor: 0xd9edf7,
    hemiSky: 0xdfeffc,
    hemiIntensity: 0.72,
  },
  noon: {
    pos: [32, 46, 28],
    sunColor: 0xfff8ea,
    sunIntensity: 2.05,
    skyColor: 0xcde4f2,
    hemiSky: 0xe6f3fc,
    hemiIntensity: 0.82,
  },
  golden: {
    pos: [-42, 18, 24],
    sunColor: 0xffc785,
    sunIntensity: 1.85,
    skyColor: 0xe8d9c5,
    hemiSky: 0xf7dfc4,
    hemiIntensity: 0.68,
  },
};

export const SmartEcoFarmViewport3D = forwardRef<
  SmartEcoFarmViewportHandle,
  SmartEcoFarmViewport3DProps
>(function SmartEcoFarmViewport3D(
  { controls, batteryChargePct, reservoirLevelPct, selectedZoneId, onSelectZone },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  // Live mutable refs so React state updates never recreate the WebGL canvas
  const controlsStateRef = useRef<SimulatorControlsState>(controls);
  const batteryRef = useRef<number>(batteryChargePct);
  const reservoirRef = useRef<number>(reservoirLevelPct);
  const selectedZoneRef = useRef<string | null>(selectedZoneId);
  const onSelectZoneRef = useRef(onSelectZone);

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orbitRef = useRef<OrbitControls | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);

  const cameraGoalRef = useRef<{
    active: boolean;
    pos: THREE.Vector3;
    target: THREE.Vector3;
  }>({
    active: false,
    pos: new THREE.Vector3(...CAMERA_MODES[0].position),
    target: new THREE.Vector3(...CAMERA_MODES[0].target),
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
    selectedZoneRef.current = selectedZoneId;
  }, [selectedZoneId]);

  useEffect(() => {
    onSelectZoneRef.current = onSelectZone;
  }, [onSelectZone]);

  // Smoothly update sky & sun lighting when timeOfDay changes
  useEffect(() => {
    const cfg = SUN_LIGHTING[controls.timeOfDay];
    if (sunLightRef.current) {
      sunLightRef.current.position.set(...cfg.pos);
      sunLightRef.current.color.setHex(cfg.sunColor);
      sunLightRef.current.intensity = cfg.sunIntensity;
    }
    if (hemiLightRef.current) {
      hemiLightRef.current.color.setHex(cfg.hemiSky);
      hemiLightRef.current.intensity = cfg.hemiIntensity;
    }
    if (sceneRef.current) {
      (sceneRef.current.background as THREE.Color).setHex(cfg.skyColor);
      if (sceneRef.current.fog instanceof THREE.Fog) {
        sceneRef.current.fog.color.setHex(cfg.skyColor);
      }
    }
  }, [controls.timeOfDay]);

  const flyTo = useCallback(
    (position: [number, number, number], target: [number, number, number]) => {
      cameraGoalRef.current.pos.set(position[0], position[1], position[2]);
      cameraGoalRef.current.target.set(target[0], target[1], target[2]);
      cameraGoalRef.current.active = true;
    },
    []
  );

  const resetView = useCallback(() => {
    flyTo(CAMERA_MODES[0].position, CAMERA_MODES[0].target);
  }, [flyTo]);

  const captureSnapshot = useCallback((): string | null => {
    const renderer = rendererRef.current;
    const scene = sceneRef.current;
    const camera = cameraRef.current;
    if (!renderer || !scene || !camera) return null;
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      flyTo,
      resetView,
      captureSnapshot,
    }),
    [flyTo, resetView, captureSnapshot]
  );

  // Mount Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const { supported, isSoftwareGl } = detectSoftwareWebGL();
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
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 960, container.clientHeight || 600);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const initLight = SUN_LIGHTING[controlsStateRef.current.timeOfDay];
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(initLight.skyColor);
    scene.fog = new THREE.Fog(initLight.skyColor, 68, 170);
    sceneRef.current = scene;

    // Procedural Studio/Outdoor Environment Reflections (PMREM) on all devices
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.55;

    // 3-Point Daylight Rig: Warm Sun Key + Cool Sky/Earth Hemisphere + Back Fill
    const hemi = new THREE.HemisphereLight(initLight.hemiSky, 0x6f7f54, initLight.hemiIntensity);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const sun = new THREE.DirectionalLight(initLight.sunColor, initLight.sunIntensity);
    sun.position.set(...initLight.pos);
    if (!isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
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
    sunLightRef.current = sun;

    const fill = new THREE.DirectionalLight(0xc8e1f5, 0.42);
    fill.position.set(-28, 18, -32);
    scene.add(fill);

    // Camera & Responsive OrbitControls
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 600;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.4, 280);
    camera.position.set(...CAMERA_MODES[0].position);
    cameraRef.current = camera;

    const orbit = new OrbitControls(camera, renderer.domElement);
    orbit.target.set(...CAMERA_MODES[0].target);
    orbit.enableDamping = !isSoftwareGl;
    orbit.dampingFactor = 0.075;
    orbit.maxPolarAngle = Math.PI / 2 - 0.05;
    orbit.minDistance = 7;
    orbit.maxDistance = 92;
    orbit.panSpeed = 0.85;
    orbit.rotateSpeed = 0.8;
    orbit.zoomSpeed = 0.95;
    orbit.update();
    orbitRef.current = orbit;

    // Immediately yield to user drag so camera never fights manual input
    const onOrbitStart = () => {
      cameraGoalRef.current.active = false;
    };
    orbit.addEventListener('start', onOrbitStart);

    // Build complete Smart Eco-Farm 3D scene
    const maxAniso = isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy();
    const handles: SmartEcoFarmSceneHandles = buildSmartEcoFarmScene(maxAniso, isSoftwareGl);
    scene.add(handles.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycast click-to-inspect (distinguishes clean tap/click from drag)
    const raycaster = new THREE.Raycaster();
    const downPos = new THREE.Vector2();
    const ndc = new THREE.Vector2();
    let hoveredZone: string | null = null;

    const onPointerDown = (e: PointerEvent) => {
      downPos.set(e.clientX, e.clientY);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 7) return;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(handles.interactables, false);
      if (hits.length > 0) {
        const zoneId = hits[0].object.userData?.zoneId as string | undefined;
        if (zoneId && INSPECTABLE_ZONES[zoneId]) {
          const z = INSPECTABLE_ZONES[zoneId];
          cameraGoalRef.current.pos.set(...z.cameraPosition);
          cameraGoalRef.current.target.set(...z.cameraTarget);
          cameraGoalRef.current.active = true;
          onSelectZoneRef.current(zoneId);
        }
      }
    };

    let lastHoverCheck = 0;
    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 90) return;
      lastHoverCheck = now;
      const rect = renderer.domElement.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(handles.interactables, false);
      const nextHover = hits.length > 0 ? (hits[0].object.userData?.zoneId as string) : null;
      if (nextHover !== hoveredZone) {
        hoveredZone = nextHover;
        renderer.domElement.style.cursor = hoveredZone ? 'pointer' : 'grab';
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // WebGL context loss/restore handlers
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // ResizeObserver keeps viewport locked to container aspect
    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = Math.max(300, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Render Loop: GPU rAF + fenceSync afterDraw pacing on software WebGL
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
        camera.position.x = THREE.MathUtils.damp(camera.position.x, goal.pos.x, 4.2, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, goal.pos.y, 4.2, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, goal.pos.z, 4.2, dt);
        orbit.target.x = THREE.MathUtils.damp(orbit.target.x, goal.target.x, 4.6, dt);
        orbit.target.y = THREE.MathUtils.damp(orbit.target.y, goal.target.y, 4.6, dt);
        orbit.target.z = THREE.MathUtils.damp(orbit.target.z, goal.target.z, 4.6, dt);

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
        selectedZoneRef.current,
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
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      handles.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      rendererRef.current = null;
      sceneRef.current = null;
      cameraRef.current = null;
      orbitRef.current = null;
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#F5F3E7] text-[#1B4332] p-8 text-center">
        <div className="max-w-md bg-white border border-[#95D5B2] rounded-2xl p-6 shadow-sm">
          <h3 className="text-lg font-bold">Interactive 3D Viewport Unavailable</h3>
          <p className="text-sm text-[#2D6A4F] mt-2 leading-relaxed">
            Your browser or device currently has WebGL disabled. Enable hardware graphics
            acceleration or open KRISHI RAKSHAK in a WebGL-capable browser to explore the live 3D
            Smart Eco-Farm Simulator.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full bg-[#cde4f2] select-none overflow-hidden">
      <div ref={mountRef} className="w-full h-full touch-none" />
      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1B4332]/85 text-white p-6">
          <div className="bg-[#1B4332] border border-[#95D5B2]/40 rounded-xl p-5 max-w-sm text-center">
            <p className="font-semibold text-base">Graphics context paused</p>
            <p className="text-xs text-[#95D5B2] mt-1">
              Restoring the 3D Smart Eco-Farm simulation automatically...
            </p>
          </div>
        </div>
      )}
    </div>
  );
});
