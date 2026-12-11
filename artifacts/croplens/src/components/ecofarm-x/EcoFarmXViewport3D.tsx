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
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Layers,
  Pause,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  CameraPresetId,
  COMPONENT_REGISTRY,
  ComponentSpec,
  ExplodeMode,
  FARM_LAYOUT,
  SCENE_SCRIPT,
} from './ecofarm-spec';
import {
  AnimationFrameState,
  buildEcoFarmScene,
  EcoFarmSceneHandles,
  updateEcoFarmAnimation,
} from './ecofarm-scene-builder';

export type CadExportFormat = 'glb' | 'gltf' | 'obj' | 'stl' | 'png';

export interface EcoFarmViewportHandle {
  exportModel: (format: CadExportFormat) => Promise<void>;
  applyCameraPreset: (presetId: CameraPresetId) => void;
  setExplodeState: (mode: ExplodeMode, factor?: number) => void;
}

interface EcoFarmXViewport3DProps {
  onExportStatus?: (msg: string | null) => void;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export const EcoFarmXViewport3D = forwardRef<EcoFarmViewportHandle, EcoFarmXViewport3DProps>(
  function EcoFarmXViewport3D({ onExportStatus }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);

    // UI State
    const [activePreset, setActivePreset] = useState<CameraPresetId>('isometric');
    const [explodeMode, setExplodeMode] = useState<ExplodeMode>('assembled');
    const [explodePct, setExplodePct] = useState<number>(0);
    const [sceneIdx, setSceneIdx] = useState<number>(0); // 0..9
    const [isPlaying, setIsPlaying] = useState<boolean>(true);
    const [manualGantryX, setManualGantryX] = useState<number>(FARM_LAYOUT.ecoRail.homeDockX);
    const [manualOverrideGantry, setManualOverrideGantry] = useState<boolean>(false);
    const [selectedSpec, setSelectedSpec] = useState<ComponentSpec | null>(null);
    const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
    const [exportBusy, setExportBusy] = useState<string | null>(null);
    const [contextLost, setContextLost] = useState<boolean>(false);

    // Mutable refs read inside the WebGL loop without recreating the renderer
    const handlesRef = useRef<EcoFarmSceneHandles | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);

    const animStateRef = useRef<AnimationFrameState>({
      time: 0,
      dt: 0.016,
      explodeMode: 'assembled',
      explodeTarget: 0,
      explodeCurrent: 0,
      gantryTargetX: FARM_LAYOUT.ecoRail.homeDockX,
      gantryCurrentX: FARM_LAYOUT.ecoRail.homeDockX,
      activeBeds: [],
      flows: { ...SCENE_SCRIPT[0].flows },
    });

    const cameraLerpRef = useRef<{
      active: boolean;
      goalPos: THREE.Vector3;
      goalTarget: THREE.Vector3;
    }>({
      active: false,
      goalPos: new THREE.Vector3(...CAMERA_PRESETS[0].position),
      goalTarget: new THREE.Vector3(...CAMERA_PRESETS[0].target),
    });

    const playbackRef = useRef<{
      isPlaying: boolean;
      sceneIdx: number;
      sceneElapsed: number;
      manualOverrideGantry: boolean;
      manualGantryX: number;
    }>({
      isPlaying: true,
      sceneIdx: 0,
      sceneElapsed: 0,
      manualOverrideGantry: false,
      manualGantryX: FARM_LAYOUT.ecoRail.homeDockX,
    });

    const requestRenderRef = useRef<() => void>(() => {});

    // Sync React state into mutable refs
    useEffect(() => {
      playbackRef.current.isPlaying = isPlaying;
      requestRenderRef.current();
    }, [isPlaying]);

    useEffect(() => {
      playbackRef.current.sceneIdx = sceneIdx;
      playbackRef.current.sceneElapsed = 0;
      const sc = SCENE_SCRIPT[sceneIdx];
      animStateRef.current.activeBeds = sc.activeBeds;
      animStateRef.current.flows = { ...sc.flows };
      if (!playbackRef.current.manualOverrideGantry) {
        animStateRef.current.gantryTargetX = sc.gantryX;
      }
      requestRenderRef.current();
    }, [sceneIdx]);

    useEffect(() => {
      playbackRef.current.manualOverrideGantry = manualOverrideGantry;
      playbackRef.current.manualGantryX = manualGantryX;
      if (manualOverrideGantry) {
        animStateRef.current.gantryTargetX = manualGantryX;
      } else {
        animStateRef.current.gantryTargetX = SCENE_SCRIPT[playbackRef.current.sceneIdx].gantryX;
      }
      requestRenderRef.current();
    }, [manualOverrideGantry, manualGantryX]);

    useEffect(() => {
      animStateRef.current.explodeMode = explodeMode;
      animStateRef.current.explodeTarget = explodeMode === 'assembled' ? 0 : explodePct / 100;
      requestRenderRef.current();
    }, [explodeMode, explodePct]);

    const transitionCamera = useCallback(
      (pos: [number, number, number], target: [number, number, number]) => {
        cameraLerpRef.current.goalPos.set(pos[0], pos[1], pos[2]);
        cameraLerpRef.current.goalTarget.set(target[0], target[1], target[2]);
        cameraLerpRef.current.active = true;
        requestRenderRef.current();
      },
      []
    );

    const applyCameraPreset = useCallback(
      (presetId: CameraPresetId) => {
        const preset = CAMERA_PRESETS.find((p) => p.id === presetId);
        if (!preset) return;
        setActivePreset(presetId);
        setIsPlaying(false);
        transitionCamera(preset.position, preset.target);
        if (presetId === 'exploded_focus' && explodeMode === 'assembled') {
          setExplodeMode('ecorail');
          setExplodePct(85);
        }
      },
      [explodeMode, transitionCamera]
    );

    const handleSelectScene = useCallback(
      (idx: number) => {
        const clamped = ((idx % SCENE_SCRIPT.length) + SCENE_SCRIPT.length) % SCENE_SCRIPT.length;
        setSceneIdx(clamped);
        setManualOverrideGantry(false);
        const sc = SCENE_SCRIPT[clamped];
        transitionCamera(sc.cameraPosition, sc.cameraTarget);
      },
      [transitionCamera]
    );

    const setExplodeState = useCallback((mode: ExplodeMode, factor = 0.85) => {
      setExplodeMode(mode);
      setExplodePct(mode === 'assembled' ? 0 : Math.round(factor * 100));
      if (mode !== 'assembled') {
        setIsPlaying(false);
        const targetPreset =
          mode === 'solar_water'
            ? CAMERA_PRESETS.find((p) => p.id === 'solar_water_station')
            : CAMERA_PRESETS.find((p) => p.id === 'exploded_focus');
        if (targetPreset) {
          transitionCamera(targetPreset.position, targetPreset.target);
        }
      }
    }, [transitionCamera]);

    // Real Browser-Generated CAD & Render Exports
    const exportModel = useCallback(
      async (format: CadExportFormat) => {
        const handles = handlesRef.current;
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!handles || !renderer || !scene || !camera) return;

        setExportBusy(format.toUpperCase());
        onExportStatus?.(`Generating ${format.toUpperCase()} export...`);

        try {
          if (format === 'png') {
            renderer.render(scene, camera);
            const dataUrl = renderer.domElement.toDataURL('image/png');
            const res = await fetch(dataUrl);
            const blob = await res.blob();
            triggerBrowserDownload(blob, `krishi-ecofarm-x-render-${activePreset}.png`);
          } else if (format === 'glb' || format === 'gltf') {
            const exporter = new GLTFExporter();
            const binary = format === 'glb';
            await new Promise<void>((resolve, reject) => {
              exporter.parse(
                handles.exportRoot,
                (result) => {
                  const blob = binary
                    ? new Blob([result as ArrayBuffer], { type: 'model/gltf-binary' })
                    : new Blob([JSON.stringify(result, null, 2)], { type: 'model/gltf+json' });
                  triggerBrowserDownload(
                    blob,
                    `krishi-ecofarm-x-model.${binary ? 'glb' : 'gltf'}`
                  );
                  resolve();
                },
                (err) => reject(err),
                { binary }
              );
            });
          } else if (format === 'obj') {
            const exporter = new OBJExporter();
            const objText = exporter.parse(handles.exportRoot);
            triggerBrowserDownload(
              new Blob([objText], { type: 'text/plain;charset=utf-8' }),
              'krishi-ecofarm-x-model.obj'
            );
          } else if (format === 'stl') {
            const exporter = new STLExporter();
            const stlBuffer = exporter.parse(handles.exportRoot, { binary: true });
            triggerBrowserDownload(
              new Blob([stlBuffer], { type: 'application/octet-stream' }),
              'krishi-ecofarm-x-model.stl'
            );
          }
          onExportStatus?.(`Downloaded ${format.toUpperCase()} successfully.`);
        } catch (err) {
          console.error('EcoFarm X export failed:', err);
          onExportStatus?.(`Export failed (${format.toUpperCase()}).`);
        } finally {
          setExportBusy(null);
          window.setTimeout(() => onExportStatus?.(null), 3500);
        }
      },
      [activePreset, onExportStatus]
    );

    useImperativeHandle(
      ref,
      () => ({
        exportModel,
        applyCameraPreset,
        setExplodeState,
      }),
      [exportModel, applyCameraPreset, setExplodeState]
    );

    // Keyboard shortcut 'H' to toggle controls dock
    useEffect(() => {
      const onKey = (e: KeyboardEvent) => {
        if (
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement
        ) {
          return;
        }
        if (e.key === 'h' || e.key === 'H') {
          setDockCollapsed((prev) => !prev);
        } else if (e.key === ' ') {
          e.preventDefault();
          setIsPlaying((prev) => !prev);
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, []);

    // Main Three.js WebGL Setup & Render Loop
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      // Probe software WebGL (SwiftShader / llvmpipe) to adapt render cost without removing geometry
      const probeCanvas = document.createElement('canvas');
      const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      let isSoftwareGl = false;
      if (probeGl) {
        const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
        const rend = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
        isSoftwareGl = /SwiftShader|llvmpipe|Software|Mesa OffScreen/i.test(rend);
        probeGl.getExtension('WEBGL_lose_context')?.loseContext();
      }

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        preserveDrawingBuffer: true, // enables instant PNG snapshot export
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1 : 2));
      renderer.setSize(container.clientWidth || 800, container.clientHeight || 540);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xdbe8f0);
      scene.fog = new THREE.Fog(0xdbe8f0, 40, 128);
      sceneRef.current = scene;

      // RoomEnvironment IBL on every device so metals/glass read physically
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      scene.environmentIntensity = 0.65;

      // Lighting Rig: Warm sunlight key + cool sky/earth hemisphere bounce + subtle rim
      const hemi = new THREE.HemisphereLight(0xeef6fc, 0x7b886b, 0.75);
      scene.add(hemi);

      const sunLight = new THREE.DirectionalLight(0xfff4de, 1.95);
      sunLight.position.set(18, 26, 14);
      if (!isSoftwareGl) {
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.set(2048, 2048);
        sunLight.shadow.camera.left = -16;
        sunLight.shadow.camera.right = 16;
        sunLight.shadow.camera.top = 14;
        sunLight.shadow.camera.bottom = -14;
        sunLight.shadow.camera.near = 2;
        sunLight.shadow.camera.far = 65;
        sunLight.shadow.bias = -0.0005;
        sunLight.shadow.normalBias = 0.02;
      }
      scene.add(sunLight);

      const fillLight = new THREE.DirectionalLight(0xcbe2f5, 0.45);
      fillLight.position.set(-16, 12, -14);
      scene.add(fillLight);

      // Camera & OrbitControls
      const width = container.clientWidth || 800;
      const height = container.clientHeight || 540;
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.2, 220);
      camera.position.set(...CAMERA_PRESETS[0].position);
      cameraRef.current = camera;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...CAMERA_PRESETS[0].target);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.minDistance = 3.2;
      controls.maxDistance = 48;
      controls.update();
      controlsRef.current = controls;

      // Cancel scripted camera transition immediately when user grabs the viewport
      const onControlsStart = () => {
        cameraLerpRef.current.active = false;
      };
      controls.addEventListener('start', onControlsStart);

      // Build complete KRISHI ECOFARM X 3D CAD assembly
      const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const handles = buildEcoFarmScene(maxAniso);
      scene.add(handles.root);
      handlesRef.current = handles;

      // WebGL context loss/restoration resilience
      const onContextLost = (ev: Event) => {
        ev.preventDefault();
        setContextLost(true);
      };
      const onContextRestored = () => {
        setContextLost(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      // Raycast click-to-inspect assembly details (ignores OrbitControls drags)
      const raycaster = new THREE.Raycaster();
      const pointerDownPos = new THREE.Vector2();
      const ndc = new THREE.Vector2();

      const onPointerDown = (e: PointerEvent) => {
        pointerDownPos.set(e.clientX, e.clientY);
      };
      const onPointerUp = (e: PointerEvent) => {
        const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (moveDist > 6) return; // User was orbiting/panning
        const rect = renderer.domElement.getBoundingClientRect();
        ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(ndc, camera);
        const hits = raycaster.intersectObjects(handles.exportRoot.children, true);
        for (const hit of hits) {
          let cur: THREE.Object3D | null = hit.object;
          while (cur) {
            const key = cur.userData?.componentKey as string | undefined;
            if (key && COMPONENT_REGISTRY[key]) {
              setSelectedSpec(COMPONENT_REGISTRY[key]);
              return;
            }
            cur = cur.parent;
          }
        }
      };
      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // Frame pacing: afterDraw on software WebGL, rAF on hardware GPU
      let disposed = false;
      let rafId = 0;
      let timeoutId = 0;
      let lastTime = performance.now();

      const scheduleNext = (cb: () => void) => {
        if (disposed) return;
        if (isSoftwareGl) {
          timeoutId = window.setTimeout(cb, 32);
        } else {
          rafId = window.requestAnimationFrame(cb);
        }
      };

      const renderLoop = () => {
        if (disposed) return;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const anim = animStateRef.current;
        anim.dt = dt;
        anim.time += dt;

        // 10-Scene Auto-Advancing Choreography
        const pb = playbackRef.current;
        if (pb.isPlaying) {
          const curScene = SCENE_SCRIPT[pb.sceneIdx];
          pb.sceneElapsed += dt;
          if (pb.sceneElapsed >= curScene.durationSec) {
            pb.sceneElapsed = 0;
            const nextIdx = (pb.sceneIdx + 1) % SCENE_SCRIPT.length;
            pb.sceneIdx = nextIdx;
            const nextSc = SCENE_SCRIPT[nextIdx];
            anim.activeBeds = nextSc.activeBeds;
            anim.flows = { ...nextSc.flows };
            if (!pb.manualOverrideGantry) {
              anim.gantryTargetX = nextSc.gantryX;
            }
            cameraLerpRef.current.goalPos.set(...nextSc.cameraPosition);
            cameraLerpRef.current.goalTarget.set(...nextSc.cameraTarget);
            cameraLerpRef.current.active = true;
            setSceneIdx(nextIdx);
          }
        }

        // Smooth camera damping when transitioning presets or scenes
        const lerp = cameraLerpRef.current;
        if (lerp.active) {
          camera.position.x = THREE.MathUtils.damp(camera.position.x, lerp.goalPos.x, 4.2, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, lerp.goalPos.y, 4.2, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, lerp.goalPos.z, 4.2, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, lerp.goalTarget.x, 4.5, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, lerp.goalTarget.y, 4.5, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, lerp.goalTarget.z, 4.5, dt);

          if (
            camera.position.distanceTo(lerp.goalPos) < 0.05 &&
            controls.target.distanceTo(lerp.goalTarget) < 0.05
          ) {
            lerp.active = false;
          }
        }

        controls.update();
        updateEcoFarmAnimation(handles, anim);
        renderer.render(scene, camera);

        scheduleNext(renderLoop);
      };

      const requestRender = () => {
        if (!disposed) {
          renderer.render(scene, camera);
        }
      };
      requestRenderRef.current = requestRender;

      // ResizeObserver keeps aspect ratio locked to container
      const ro = new ResizeObserver(() => {
        if (!container || disposed) return;
        const w = Math.max(300, container.clientWidth);
        const h = Math.max(360, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderer.render(scene, camera);
      });
      ro.observe(container);

      scheduleNext(renderLoop);

      return () => {
        disposed = true;
        if (rafId) window.cancelAnimationFrame(rafId);
        if (timeoutId) window.clearTimeout(timeoutId);
        ro.disconnect();
        controls.removeEventListener('start', onControlsStart);
        controls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        handles.dispose();
        envRT.dispose();
        pmrem.dispose();
        renderer.dispose();
        handlesRef.current = null;
        rendererRef.current = null;
      };
    }, []);

    const activeScene = SCENE_SCRIPT[sceneIdx];

    return (
      <div className="relative w-full h-[76vh] min-h-[560px] max-h-[820px] rounded-xl overflow-hidden border border-slate-300 bg-[#dbe8f0] select-none">
        {/* Three.js Canvas Mount */}
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* WebGL Context Lost Banner */}
        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/80 text-white p-6 z-30">
            <div className="bg-slate-800 border border-slate-600 rounded-lg p-5 max-w-md text-center">
              <p className="font-semibold text-base">Graphics context interrupted</p>
              <p className="text-xs text-slate-300 mt-1">
                Restoring the KRISHI ECOFARM X 3D CAD viewport automatically.
              </p>
            </div>
          </div>
        )}

        {/* Top-Left Minimal Solid Title / Active Component Inspector (Zero backdrop-filter) */}
        <div className="absolute top-3 left-3 z-20 max-w-sm pointer-events-auto">
          {selectedSpec ? (
            <div className="bg-white border border-slate-300 rounded-lg shadow-md p-3.5 text-slate-900">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono font-semibold text-teal-700 tracking-wide">
                    {selectedSpec.id} · {selectedSpec.subsystem}
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 leading-snug mt-0.5">
                    {selectedSpec.name}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSpec(null)}
                  className="p-1 rounded hover:bg-slate-100 text-slate-500"
                  aria-label="Close component inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-2 space-y-1.5 text-xs text-slate-700">
                <p>
                  <span className="font-semibold text-slate-900">Material: </span>
                  {selectedSpec.material}
                </p>
                <p className="tabular-nums">
                  <span className="font-semibold text-slate-900">Preliminary Dims: </span>
                  {selectedSpec.preliminaryDims}
                </p>
                <p>{selectedSpec.role}</p>
                {selectedSpec.safetyNote && (
                  <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1 mt-1">
                    {selectedSpec.safetyNote}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-300 rounded-lg shadow-sm px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <span>KRISHI ECOFARM X · 3D CAD</span>
                <span className="text-slate-400">·</span>
                <span className="font-mono text-teal-700 tabular-nums">24.0 m × 16.0 m</span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Drag to orbit · Scroll to zoom · Click any assembly to inspect specs
              </p>
            </div>
          )}
        </div>

        {/* Top-Right Compact Controls Toggle (Zero flank clutter) */}
        <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyCameraPreset('isometric')}
            className="bg-white hover:bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 flex items-center gap-1.5 shadow-sm whitespace-nowrap"
            title="Reset isometric view"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset View</span>
          </button>
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="bg-white hover:bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 flex items-center gap-1.5 shadow-sm whitespace-nowrap"
            title="Toggle CAD controls (H)"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
          </button>
        </div>

        {/* Collapsible Bottom Engineering Dock (Solid white surface, zero backdrop-blur) */}
        {!dockCollapsed && (
          <div className="absolute bottom-3 left-3 right-3 z-20 bg-white border border-slate-300 rounded-xl shadow-lg p-3 space-y-2.5">
            {/* Row 1: 10-Scene Operational Animation Choreography */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                    isPlaying
                      ? 'bg-teal-700 text-white hover:bg-teal-800'
                      : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause Demo' : 'Play 10-Scene Demo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    handleSelectScene(sceneIdx - 1);
                  }}
                  className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700"
                  aria-label="Previous scene"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    handleSelectScene(sceneIdx + 1);
                  }}
                  className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700"
                  aria-label="Next scene"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Active Scene Caption & Engineering Metric */}
              <div className="flex-1 min-w-[220px] px-1">
                <div className="flex flex-wrap items-center gap-x-2 text-xs">
                  <span className="font-bold text-slate-900 tabular-nums">
                    Scene {activeScene.sceneNumber}/10 · {activeScene.title}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono text-[11px] text-teal-700 tabular-nums">
                    {activeScene.engineeringMetric}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 leading-snug mt-0.5 line-clamp-2">
                  {activeScene.caption}
                </p>
              </div>
            </div>

            {/* Scene Stepper Strip (10 concise buttons) */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {SCENE_SCRIPT.map((sc, i) => (
                <button
                  key={sc.sceneNumber}
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    handleSelectScene(i);
                  }}
                  className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap border transition-colors ${
                    sceneIdx === i
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {sc.shortLabel}
                </button>
              ))}
            </div>

            {/* Row 2: Camera Presets + Exploded Assemblies + Gantry Override + Quick CAD Export */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200">
              {/* 6 Camera Presets */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1 mr-1">
                  <Camera className="w-3.5 h-3.5" />
                  Views
                </span>
                {CAMERA_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyCameraPreset(preset.id)}
                    className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap border ${
                      activePreset === preset.id
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                    title={preset.description}
                  >
                    {preset.shortLabel}
                  </button>
                ))}
              </div>

              {/* Exploded Assembly Switcher & Slider */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5" />
                  Explode
                </span>
                {(
                  [
                    { id: 'assembled', label: 'Assembled' },
                    { id: 'ecorail', label: 'EcoRail (11)' },
                    { id: 'solar_water', label: 'Solar-Water (8)' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setExplodeState(m.id, m.id === 'assembled' ? 0 : 0.85)}
                    className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap border ${
                      explodeMode === m.id
                        ? 'bg-amber-600 text-white border-amber-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}

                {explodeMode !== 'assembled' && (
                  <div className="flex items-center gap-1.5 pl-1">
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={explodePct}
                      onChange={(e) => setExplodePct(Number(e.target.value))}
                      className="w-20 accent-amber-600"
                      aria-label="Explode separation percentage"
                    />
                    <span className="text-[11px] font-mono text-slate-700 tabular-nums w-8">
                      {explodePct}%
                    </span>
                  </div>
                )}

                {/* Manual Gantry X Position */}
                <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200">
                  <span className="text-[11px] text-slate-600 whitespace-nowrap">Gantry X</span>
                  <input
                    type="range"
                    min={-8.3}
                    max={6.1}
                    step={0.1}
                    value={manualOverrideGantry ? manualGantryX : activeScene.gantryX}
                    onChange={(e) => {
                      setManualOverrideGantry(true);
                      setManualGantryX(Number(e.target.value));
                    }}
                    className="w-20 accent-teal-700"
                    aria-label="Manual EcoRail gantry X position"
                  />
                  <span className="text-[11px] font-mono text-slate-700 tabular-nums w-11">
                    {(manualOverrideGantry ? manualGantryX : activeScene.gantryX).toFixed(1)}m
                  </span>
                </div>
              </div>

              {/* Real CAD Exports */}
              <div className="flex items-center gap-1">
                <Download className="w-3.5 h-3.5 text-slate-500 mr-0.5" />
                {(['glb', 'obj', 'stl', 'png'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={exportBusy !== null}
                    onClick={() => exportModel(fmt)}
                    className="px-2 py-1 rounded text-[11px] font-mono font-semibold uppercase border border-slate-300 bg-slate-50 hover:bg-slate-200 text-slate-800 disabled:opacity-50"
                  >
                    {exportBusy === fmt.toUpperCase() ? '...' : `.${fmt}`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);
