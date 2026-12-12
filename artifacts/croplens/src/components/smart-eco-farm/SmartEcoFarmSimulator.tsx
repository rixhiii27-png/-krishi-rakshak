import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Droplets,
  Fan,
  Fish,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Power,
  Radio,
  Recycle,
  RotateCcw,
  Sliders,
  Sprout,
  Sun,
  Thermometer,
  Wind,
  X,
} from 'lucide-react';
import {
  CAMERA_MODES,
  computeSimulatedTelemetry,
  CROP_STAGE_META,
  DEFAULT_SIMULATOR_CONTROLS,
  EXHIBITION_DEMO_STEPS,
  INSPECTABLE_ZONES,
} from './farm-data';
import {
  SmartEcoFarmViewport3D,
  SmartEcoFarmViewportHandle,
} from './SmartEcoFarmViewport3D';
import {
  CameraModeId,
  CropGrowthStage,
  SimulatorControlsState,
  TimeOfDayPreset,
} from './types';

type DockTab = 'controls' | 'cameras' | 'crops' | 'telemetry';

const GROWTH_STAGE_ORDER: CropGrowthStage[] = ['seedling', 'vegetative', 'flowering', 'mature'];

export function SmartEcoFarmSimulator() {
  const viewportRef = useRef<SmartEcoFarmViewportHandle | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  const [controls, setControls] = useState<SimulatorControlsState>(DEFAULT_SIMULATOR_CONTROLS);
  const [activeCamera, setActiveCamera] = useState<CameraModeId>('overview');
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [dockTab, setDockTab] = useState<DockTab>('controls');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Live dynamic storage simulation state (battery % and water reservoir %)
  const [batteryChargePct, setBatteryChargePct] = useState<number>(78);
  const [reservoirLevelPct, setReservoirLevelPct] = useState<number>(82);
  const [simElapsedSec, setSimElapsedSec] = useState<number>(0);

  // 9-Step Exhibition Demo Mode
  const [demoActive, setDemoActive] = useState<boolean>(false);
  const [demoStepIdx, setDemoStepIdx] = useState<number>(0);

  // Advance simulated battery charge, reservoir level, and telemetry clock every 500ms
  useEffect(() => {
    const interval = window.setInterval(() => {
      setSimElapsedSec((prev) => prev + 0.5);
    }, 500);
    return () => window.clearInterval(interval);
  }, []);

  const telemetry = useMemo(
    () => computeSimulatedTelemetry(controls, batteryChargePct, reservoirLevelPct, simElapsedSec),
    [controls, batteryChargePct, reservoirLevelPct, simElapsedSec]
  );

  // Update battery & reservoir levels smoothly based on live net power and water flow
  useEffect(() => {
    const netPower = telemetry.solarGenerationW - telemetry.energyConsumptionW;
    setBatteryChargePct((prev) => {
      const delta = (netPower / 3200) * 0.45;
      return Math.max(5, Math.min(100, prev + delta));
    });
    setReservoirLevelPct((prev) => {
      const netFlow = telemetry.recycledFlowLpm + 14 - telemetry.waterFlowLpm * 0.48;
      const delta = netFlow * 0.014;
      return Math.max(12, Math.min(98, prev + delta));
    });
  }, [simElapsedSec]);

  // Apply a demo step's camera + controls cleanly
  const applyDemoStep = useCallback((idx: number) => {
    const clamped =
      ((idx % EXHIBITION_DEMO_STEPS.length) + EXHIBITION_DEMO_STEPS.length) %
      EXHIBITION_DEMO_STEPS.length;
    const step = EXHIBITION_DEMO_STEPS[clamped];
    setDemoStepIdx(clamped);
    setActiveCamera(step.cameraMode);
    setSelectedZoneId(step.focusZoneId);
    setControls((prev) => ({ ...prev, ...step.controlsOverride }));
    viewportRef.current?.flyTo(step.cameraPosition, step.cameraTarget);
  }, []);

  // Auto-advance 9-step exhibition demo when active
  useEffect(() => {
    if (!demoActive) return;
    const step = EXHIBITION_DEMO_STEPS[demoStepIdx];
    const timer = window.setTimeout(() => {
      applyDemoStep(demoStepIdx + 1);
    }, step.durationSec * 1000);
    return () => window.clearTimeout(timer);
  }, [demoActive, demoStepIdx, applyDemoStep]);

  // Keyboard shortcuts: H hides/shows dock, Esc exits demo/inspector
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((v) => !v);
      } else if (e.key === 'Escape') {
        setSelectedZoneId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Sync fullscreen state with browser Fullscreen API
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    const el = stageContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  };

  const handleSelectCamera = (modeId: CameraModeId) => {
    const preset = CAMERA_MODES.find((m) => m.id === modeId);
    if (!preset) return;
    setDemoActive(false);
    setActiveCamera(modeId);
    viewportRef.current?.flyTo(preset.position, preset.target);
  };

  const handleResetCamera = () => {
    setDemoActive(false);
    setActiveCamera('overview');
    setSelectedZoneId(null);
    viewportRef.current?.resetView();
  };

  const handleInspectZone = useCallback((zoneId: string) => {
    setDemoActive(false);
    setSelectedZoneId(zoneId);
    const z = INSPECTABLE_ZONES[zoneId];
    if (z) {
      viewportRef.current?.flyTo(z.cameraPosition, z.cameraTarget);
    }
  }, []);

  const handleToggleDemo = () => {
    if (demoActive) {
      setDemoActive(false);
    } else {
      setDemoActive(true);
      applyDemoStep(0);
    }
  };

  // Synchronized control handlers (all switches genuinely alter physics & visuals!)
  const toggleIrrigation = () => {
    setDemoActive(false);
    setControls((prev) => {
      const next = !prev.irrigationOn;
      return {
        ...prev,
        irrigationOn: next,
        // Turning irrigation ON engages pump automatically; turning OFF stops sprinklers too
        waterPumpOn: next ? true : prev.waterPumpOn,
        sprinklersOn: next ? prev.sprinklersOn : false,
      };
    });
  };

  const togglePump = () => {
    setDemoActive(false);
    setControls((prev) => {
      const next = !prev.waterPumpOn;
      return {
        ...prev,
        waterPumpOn: next,
        irrigationOn: next ? prev.irrigationOn : false,
        sprinklersOn: next ? prev.sprinklersOn : false,
      };
    });
  };

  const toggleSprinklers = () => {
    setDemoActive(false);
    setControls((prev) => {
      const next = !prev.sprinklersOn;
      return {
        ...prev,
        sprinklersOn: next,
        waterPumpOn: next ? true : prev.waterPumpOn,
        irrigationOn: next ? true : prev.irrigationOn,
      };
    });
  };

  const toggleControl = (
    key: 'solarPowerOn' | 'greenhouseVentOn' | 'waterRecyclingOn' | 'showSensorLinks'
  ) => {
    setDemoActive(false);
    setControls((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSnapshot = () => {
    const dataUrl = viewportRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `krishi-rakshak-smart-eco-farm-${activeCamera}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const selectedZone = selectedZoneId ? INSPECTABLE_ZONES[selectedZoneId] : null;
  const currentDemoStep = EXHIBITION_DEMO_STEPS[demoStepIdx];
  const stageMeta = CROP_STAGE_META[controls.cropGrowthStage];

  return (
    <div className="min-h-screen bg-[#F5F3E7] text-[#1B4332]">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 py-4 space-y-4">
        {/* Clean 3-Zone Top Bar (Krishi Rakshak Eco-Farm Palette) */}
        <header className="bg-white border border-[#95D5B2]/70 rounded-xl px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 text-xs font-medium text-[#2D6A4F]">
              <span>KRISHI RAKSHAK 2.0</span>
              <span aria-hidden="true">·</span>
              <span>Interactive 3D Smart Eco-Farm Simulator</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#D9822B] font-semibold">Simulated Demonstration Telemetry</span>
            </div>
            <h1 className="text-lg sm:text-2xl font-bold text-[#1B4332] tracking-tight mt-0.5">
              Smart Sustainable Agricultural Ecosystem
            </h1>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleDemo}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                demoActive
                  ? 'bg-[#D9822B] text-white hover:bg-[#bf6f20]'
                  : 'bg-[#1B4332] text-white hover:bg-[#2D6A4F]'
              }`}
            >
              {demoActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{demoActive ? 'Stop Demo Mode' : 'Start 9-Step Demo Mode'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetCamera}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-[#F5F3E7] hover:bg-[#e9e5d3] text-[#1B4332] border border-[#95D5B2]/70 flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Camera</span>
            </button>

            <button
              type="button"
              onClick={handleSnapshot}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-[#F5F3E7] text-[#1B4332] border border-[#95D5B2]/80 flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Capture PNG</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-lg bg-white hover:bg-[#F5F3E7] text-[#1B4332] border border-[#95D5B2]/80 transition-colors"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Full-screen mode'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Unobstructed 3D Interactive Stage */}
        <section
          ref={stageContainerRef}
          className={`relative w-full rounded-2xl overflow-hidden border border-[#2D6A4F]/25 shadow-md bg-[#cde4f2] ${
            isFullscreen ? 'h-screen rounded-none border-0' : 'h-[76vh] min-h-[540px] max-h-[820px]'
          }`}
        >
          {/* Isolated WebGL Canvas */}
          <SmartEcoFarmViewport3D
            ref={viewportRef}
            controls={controls}
            batteryChargePct={batteryChargePct}
            reservoirLevelPct={reservoirLevelPct}
            selectedZoneId={selectedZoneId}
            onSelectZone={handleInspectZone}
          />

          {/* Top-Left: Active Inspector Panel OR Minimal Unobtrusive Guide */}
          <div className="absolute top-3 left-3 z-20 max-w-sm pointer-events-auto">
            {selectedZone ? (
              <div className="bg-white border border-[#95D5B2] rounded-xl shadow-lg p-4 text-[#1B4332]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[#40916C] flex items-center gap-1.5">
                      <span className="capitalize">{selectedZone.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#2D6A4F]">{selectedZone.subtitle}</span>
                    </div>
                    <h2 className="text-base font-bold text-[#1B4332] leading-snug mt-0.5">
                      {selectedZone.name}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedZoneId(null)}
                    className="p-1.5 rounded-lg hover:bg-[#F5F3E7] text-[#2D6A4F]"
                    aria-label="Close inspector"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Live Simulated Crop or Sensor Readings */}
                {selectedZone.cropMeta && (
                  <div className="mt-3 grid grid-cols-2 gap-2 bg-[#F5F3E7] rounded-lg p-2.5 text-xs">
                    <div>
                      <span className="text-[#2D6A4F] block text-[11px]">Growth Stage</span>
                      <span className="font-bold text-[#1B4332]">{stageMeta.label}</span>
                    </div>
                    <div>
                      <span className="text-[#2D6A4F] block text-[11px]">Irrigation Status</span>
                      <span
                        className={`font-bold ${
                          telemetry.irrigationStatus === 'ACTIVE'
                            ? 'text-[#1B4332]'
                            : 'text-[#D9822B]'
                        }`}
                      >
                        {telemetry.irrigationStatus}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#2D6A4F] block text-[11px]">Soil Moisture (Sim.)</span>
                      <span className="font-mono font-bold tabular-nums text-[#1B4332]">
                        {Math.min(
                          92,
                          selectedZone.cropMeta.baseSoilMoisture +
                            (telemetry.irrigationStatus === 'ACTIVE' ? 6 : -7)
                        )}
                        %
                      </span>
                    </div>
                    <div>
                      <span className="text-[#2D6A4F] block text-[11px]">Plot Temp (Sim.)</span>
                      <span className="font-mono font-bold tabular-nums text-[#1B4332]">
                        {(
                          telemetry.ambientTempC +
                          selectedZone.cropMeta.baseTempOffsetC -
                          (selectedZone.id === 'greenhouse' && controls.greenhouseVentOn ? 2.4 : 0)
                        ).toFixed(1)}
                        °C
                      </span>
                    </div>
                  </div>
                )}

                {selectedZone.sensorMeta && (
                  <div className="mt-3 bg-[#F5F3E7] rounded-lg p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[#2D6A4F] font-medium">
                        {selectedZone.sensorMeta.sensorCode}
                      </span>
                      <span className="text-[#40916C] font-semibold">Simulated Reading</span>
                    </div>
                    <div className="font-mono font-bold tabular-nums text-sm text-[#1B4332]">
                      {selectedZone.id === 'weather_station' &&
                        `${telemetry.ambientTempC}°C · ${telemetry.humidityPct}% RH · ${telemetry.windSpeedKmh} km/h`}
                      {selectedZone.id === 'soil_sensor_node' &&
                        `${telemetry.soilMoistureAvgPct}% VWC · ${(telemetry.ambientTempC - 2.1).toFixed(1)}°C Root`}
                      {selectedZone.id === 'water_level_sensor' &&
                        `${telemetry.reservoirLevelPct}% Full · ${telemetry.waterFlowLpm} L/min Out`}
                    </div>
                    <div className="text-[11px] text-[#2D6A4F]">
                      {selectedZone.sensorMeta.protocol}
                    </div>
                  </div>
                )}

                <p className="text-xs text-[#2D6A4F] leading-relaxed mt-2.5">
                  {selectedZone.summary}
                </p>

                <ul className="mt-2.5 space-y-1 text-[11px] text-[#1B4332]">
                  {selectedZone.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-1.5">
                      <span className="text-[#40916C] font-bold">›</span>
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>

                {/* Quick Growth Stage Selector right inside Crop Inspector */}
                {selectedZone.cropMeta && (
                  <div className="mt-3 pt-2.5 border-t border-[#95D5B2]/50">
                    <span className="text-[11px] font-semibold text-[#2D6A4F] block mb-1.5">
                      Switch Crop Growth Stage
                    </span>
                    <div className="grid grid-cols-4 gap-1">
                      {GROWTH_STAGE_ORDER.map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() =>
                            setControls((prev) => ({ ...prev, cropGrowthStage: st }))
                          }
                          className={`px-1.5 py-1 rounded text-[11px] font-semibold border whitespace-nowrap ${
                            controls.cropGrowthStage === st
                              ? 'bg-[#1B4332] text-white border-[#1B4332]'
                              : 'bg-white text-[#1B4332] border-[#95D5B2] hover:bg-[#F5F3E7]'
                          }`}
                        >
                          {CROP_STAGE_META[st].label.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white border border-[#95D5B2]/90 rounded-xl shadow-sm px-3.5 py-2.5">
                <div className="text-xs font-bold text-[#1B4332]">
                  Interactive 3D Smart Eco-Farm
                </div>
                <p className="text-[11px] text-[#2D6A4F] mt-0.5">
                  Drag to orbit · Scroll/pinch to zoom · Click any field, pond, solar array, or sensor
                </p>
              </div>
            )}
          </div>

          {/* Top-Right: Compact Dock Collapse Toggle (Zero side flank cards) */}
          <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
            {isFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                className="bg-white hover:bg-[#F5F3E7] border border-[#95D5B2] rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#1B4332] flex items-center gap-1 shadow-sm whitespace-nowrap"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Fullscreen</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="bg-white hover:bg-[#F5F3E7] border border-[#95D5B2] rounded-lg px-3 py-1.5 text-xs font-semibold text-[#1B4332] flex items-center gap-1.5 shadow-sm whitespace-nowrap"
              title="Toggle control dock (H)"
            >
              {dockCollapsed ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
            </button>
          </div>

          {/* Unified Collapsible Bottom Control & Demo Dock (Solid white surface, zero backdrop-blur) */}
          {!dockCollapsed && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(960px,95%)] bg-white border border-[#95D5B2] rounded-xl shadow-xl p-3 space-y-2.5">
              {/* Exhibition Demo Mode Narration Strip (visible when Demo Mode is running) */}
              {demoActive && (
                <div className="bg-[#1B4332] text-white rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <div className="flex items-center gap-2 text-[11px] font-semibold text-[#95D5B2]">
                      <span className="font-mono tabular-nums">
                        Demo Step {currentDemoStep.stepNumber}/9
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{currentDemoStep.title}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#f4b860]">{currentDemoStep.keyMetricLabel}</span>
                    </div>
                    <p className="text-xs text-white/95 leading-snug mt-1">
                      {currentDemoStep.narration}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => applyDemoStep(demoStepIdx - 1)}
                      className="p-1.5 rounded-lg bg-[#2D6A4F] hover:bg-[#40916C] text-white"
                      aria-label="Previous demo step"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => applyDemoStep(demoStepIdx + 1)}
                      className="p-1.5 rounded-lg bg-[#2D6A4F] hover:bg-[#40916C] text-white"
                      aria-label="Next demo step"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDemoActive(false)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#D9822B] hover:bg-[#bf6f20] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      Exit Demo
                    </button>
                  </div>
                </div>
              )}

              {/* Dock Tab Bar + Quick Status Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#95D5B2]/45">
                <div className="flex items-center gap-1 overflow-x-auto">
                  {(
                    [
                      { id: 'controls', label: 'Farm Controls', icon: Sliders },
                      { id: 'cameras', label: 'Camera Views (7)', icon: Camera },
                      { id: 'crops', label: 'Crop Growth (4)', icon: Sprout },
                      { id: 'telemetry', label: 'Live Telemetry', icon: Activity },
                    ] as const
                  ).map((tab) => {
                    const Icon = tab.icon;
                    const active = dockTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setDockTab(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-[#1B4332] text-white'
                            : 'bg-[#F5F3E7] text-[#1B4332] hover:bg-[#e8e3d0]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Clean Static Status Readout (Zero pulsing dots) */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-[#2D6A4F]">
                  <span>
                    Solar <strong className="text-[#1B4332]">{telemetry.solarGenerationW} W</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Battery <strong className="text-[#1B4332]">{telemetry.batteryChargePct}%</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Irrigation{' '}
                    <strong
                      className={
                        telemetry.irrigationStatus === 'ACTIVE'
                          ? 'text-[#1B4332]'
                          : 'text-[#D9822B]'
                      }
                    >
                      {telemetry.irrigationStatus}
                    </strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Flow <strong className="text-[#1B4332]">{telemetry.waterFlowLpm} L/min</strong>
                  </span>
                </div>
              </div>

              {/* TAB 1: LIVE FARM CONTROL PANEL */}
              {dockTab === 'controls' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                    {(
                      [
                        {
                          label: 'Solar Power',
                          active: controls.solarPowerOn,
                          icon: Sun,
                          onClick: () => toggleControl('solarPowerOn'),
                        },
                        {
                          label: 'Water Pump',
                          active: controls.waterPumpOn,
                          icon: Power,
                          onClick: togglePump,
                        },
                        {
                          label: 'Irrigation',
                          active: controls.irrigationOn,
                          icon: Droplets,
                          onClick: toggleIrrigation,
                        },
                        {
                          label: 'Sprinklers',
                          active: controls.sprinklersOn,
                          icon: Wind,
                          onClick: toggleSprinklers,
                        },
                        {
                          label: 'Greenhouse Vent',
                          active: controls.greenhouseVentOn,
                          icon: Fan,
                          onClick: () => toggleControl('greenhouseVentOn'),
                        },
                        {
                          label: 'Water Recycling',
                          active: controls.waterRecyclingOn,
                          icon: Recycle,
                          onClick: () => toggleControl('waterRecyclingOn'),
                        },
                      ] as const
                    ).map((ctrl) => {
                      const Icon = ctrl.icon;
                      return (
                        <button
                          key={ctrl.label}
                          type="button"
                          onClick={ctrl.onClick}
                          aria-pressed={ctrl.active}
                          className={`px-2.5 py-2 rounded-lg border text-left transition-colors flex items-center justify-between gap-1.5 ${
                            ctrl.active
                              ? 'bg-[#2D6A4F] text-white border-[#1B4332]'
                              : 'bg-[#F5F3E7] text-[#1B4332] border-[#95D5B2]/80 hover:bg-[#e8e3d0]'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 text-xs font-semibold truncate">
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{ctrl.label}</span>
                          </span>
                          <span
                            className={`text-[10px] font-mono font-bold uppercase shrink-0 ${
                              ctrl.active ? 'text-[#95D5B2]' : 'text-[#D9822B]'
                            }`}
                          >
                            {ctrl.active ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Secondary Fine-Tuning Row: Solar Tilt + Time of Day + Sensor Links */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#2D6A4F] whitespace-nowrap">
                        Solar Tilt
                      </span>
                      <input
                        type="range"
                        min={10}
                        max={45}
                        value={controls.solarTiltDeg}
                        onChange={(e) =>
                          setControls((prev) => ({
                            ...prev,
                            solarTiltDeg: Number(e.target.value),
                          }))
                        }
                        className="w-24 accent-[#2D6A4F]"
                        aria-label="Solar panel tilt angle"
                      />
                      <span className="font-mono tabular-nums font-bold text-[#1B4332] w-8">
                        {controls.solarTiltDeg}°
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[#2D6A4F] mr-1">Sunlight</span>
                      {(
                        [
                          { id: 'morning', label: 'Morning' },
                          { id: 'noon', label: 'Noon' },
                          { id: 'golden', label: 'Golden Hour' },
                        ] as { id: TimeOfDayPreset; label: string }[]
                      ).map((tod) => (
                        <button
                          key={tod.id}
                          type="button"
                          onClick={() =>
                            setControls((prev) => ({ ...prev, timeOfDay: tod.id }))
                          }
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border whitespace-nowrap ${
                            controls.timeOfDay === tod.id
                              ? 'bg-[#D9822B] text-white border-[#D9822B]'
                              : 'bg-white text-[#1B4332] border-[#95D5B2]/80 hover:bg-[#F5F3E7]'
                          }`}
                        >
                          {tod.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleControl('showSensorLinks')}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1 whitespace-nowrap ${
                        controls.showSensorLinks
                          ? 'bg-[#40916C] text-white border-[#2D6A4F]'
                          : 'bg-white text-[#1B4332] border-[#95D5B2]'
                      }`}
                    >
                      <Radio className="w-3 h-3" />
                      <span>Sensor Links: {controls.showSensorLinks ? 'ON' : 'OFF'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 2: 7 PREDEFINED CAMERA MODES */}
              {dockTab === 'cameras' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {CAMERA_MODES.map((mode) => {
                    const active = activeCamera === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => handleSelectCamera(mode.id)}
                        title={mode.description}
                        className={`px-3 py-2 rounded-lg text-xs font-semibold border whitespace-nowrap transition-colors ${
                          active
                            ? 'bg-[#1B4332] text-white border-[#1B4332]'
                            : 'bg-[#F5F3E7] text-[#1B4332] border-[#95D5B2]/80 hover:bg-[#e8e3d0]'
                        }`}
                      >
                        {mode.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* TAB 3: 4-STAGE CROP GROWTH DEMONSTRATION */}
              {dockTab === 'crops' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {GROWTH_STAGE_ORDER.map((stage) => {
                      const meta = CROP_STAGE_META[stage];
                      const active = controls.cropGrowthStage === stage;
                      return (
                        <button
                          key={stage}
                          type="button"
                          onClick={() =>
                            setControls((prev) => ({ ...prev, cropGrowthStage: stage }))
                          }
                          className={`p-2.5 rounded-lg border text-left transition-colors ${
                            active
                              ? 'bg-[#1B4332] text-white border-[#1B4332]'
                              : 'bg-[#F5F3E7] text-[#1B4332] border-[#95D5B2]/80 hover:bg-[#e8e3d0]'
                          }`}
                        >
                          <div className="text-xs font-bold">
                            {meta.index}. {meta.label}
                          </div>
                          <div
                            className={`text-[11px] mt-0.5 ${
                              active ? 'text-[#95D5B2]' : 'text-[#2D6A4F]'
                            }`}
                          >
                            {meta.daysLabel}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-[#2D6A4F]">{stageMeta.description}</p>
                </div>
              )}

              {/* TAB 4: SIMULATED SOLAR, WATER & SENSOR TELEMETRY */}
              {dockTab === 'telemetry' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-xs">
                  <div className="bg-[#F5F3E7] rounded-lg p-2.5">
                    <span className="text-[11px] text-[#2D6A4F] block">Solar Output</span>
                    <strong className="font-mono tabular-nums text-sm text-[#1B4332]">
                      {telemetry.solarGenerationW} W
                    </strong>
                  </div>
                  <div className="bg-[#F5F3E7] rounded-lg p-2.5">
                    <span className="text-[11px] text-[#2D6A4F] block">Power Draw</span>
                    <strong className="font-mono tabular-nums text-sm text-[#1B4332]">
                      {telemetry.energyConsumptionW} W
                    </strong>
                  </div>
                  <div className="bg-[#F5F3E7] rounded-lg p-2.5">
                    <span className="text-[11px] text-[#2D6A4F] block">Battery Bank</span>
                    <strong className="font-mono tabular-nums text-sm text-[#1B4332]">
                      {telemetry.batteryChargePct}% ({telemetry.batteryFlowState})
                    </strong>
                  </div>
                  <div className="bg-[#F5F3E7] rounded-lg p-2.5">
                    <span className="text-[11px] text-[#2D6A4F] block">Irrigation Power</span>
                    <strong className="font-mono tabular-nums text-sm text-[#1B4332]">
                      {telemetry.energyToIrrigationW} W
                    </strong>
                  </div>
                  <div className="bg-[#F5F3E7] rounded-lg p-2.5">
                    <span className="text-[11px] text-[#2D6A4F] block">Water Reservoir</span>
                    <strong className="font-mono tabular-nums text-sm text-[#1B4332]">
                      {telemetry.reservoirLevelPct}% · {telemetry.waterFlowLpm} L/m
                    </strong>
                  </div>
                  <div className="bg-[#F5F3E7] rounded-lg p-2.5">
                    <span className="text-[11px] text-[#2D6A4F] block">Recycled Water</span>
                    <strong className="font-mono tabular-nums text-sm text-[#1B4332]">
                      {telemetry.recycledFlowLpm} L/min
                    </strong>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Below-Viewport Live Simulation Dashboard (Zero clutter over the 3D scene!) */}
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Card 1: Solar & Battery Simulation */}
          <div className="bg-white border border-[#95D5B2]/70 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#2D6A4F]">
              <span className="flex items-center gap-1.5">
                <Sun className="w-4 h-4 text-[#D9822B]" />
                Solar Power System
              </span>
              <span className="font-mono text-[11px]">
                {controls.solarPowerOn ? 'GENERATING' : 'OFFLINE'}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums text-[#1B4332]">
                {telemetry.solarGenerationW} W
              </span>
              <span className="text-xs font-mono tabular-nums text-[#2D6A4F]">
                Load: {telemetry.energyConsumptionW} W
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#2D6A4F] flex items-center gap-1">
                  <BatteryCharging className="w-3.5 h-3.5 text-[#40916C]" />
                  Battery Charge
                </span>
                <span className="font-mono font-bold tabular-nums text-[#1B4332]">
                  {telemetry.batteryChargePct}% · {telemetry.batteryFlowState}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#F5F3E7] overflow-hidden">
                <div
                  className="h-full bg-[#40916C] transition-all duration-300"
                  style={{ width: `${telemetry.batteryChargePct}%` }}
                />
              </div>
            </div>
            <p className="text-[11px] text-[#2D6A4F]">
              Irrigation power draw: <strong className="font-mono tabular-nums">{telemetry.energyToIrrigationW} W</strong> (Simulated)
            </p>
          </div>

          {/* Card 2: Water Circulation & Irrigation */}
          <div className="bg-white border border-[#95D5B2]/70 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#2D6A4F]">
              <span className="flex items-center gap-1.5">
                <Droplets className="w-4 h-4 text-[#2D6A4F]" />
                Water & Irrigation
              </span>
              <span
                className={`font-mono text-[11px] font-bold ${
                  telemetry.irrigationStatus === 'ACTIVE' ? 'text-[#1B4332]' : 'text-[#D9822B]'
                }`}
              >
                {telemetry.irrigationStatus}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-2xl font-bold font-mono tabular-nums text-[#1B4332]">
                {telemetry.waterFlowLpm} L/min
              </span>
              <span className="text-xs font-mono tabular-nums text-[#2D6A4F]">
                Pump: {telemetry.pumpStatus}
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#2D6A4F]">Reservoir Level</span>
                <span className="font-mono font-bold tabular-nums text-[#1B4332]">
                  {telemetry.reservoirLevelPct}%
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#F5F3E7] overflow-hidden">
                <div
                  className="h-full bg-[#2D6A4F] transition-all duration-300"
                  style={{ width: `${telemetry.reservoirLevelPct}%` }}
                />
              </div>
            </div>
            <p className="text-[11px] text-[#2D6A4F]">
              Biofilter recycled return:{' '}
              <strong className="font-mono tabular-nums">{telemetry.recycledFlowLpm} L/min</strong>
            </p>
          </div>

          {/* Card 3: Smart Climate & Greenhouse Sensors */}
          <div className="bg-white border border-[#95D5B2]/70 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#2D6A4F]">
              <span className="flex items-center gap-1.5">
                <Thermometer className="w-4 h-4 text-[#D9822B]" />
                Smart Climate Sensors
              </span>
              <span className="font-mono text-[11px]">SIMULATED</span>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs pt-0.5">
              <div className="bg-[#F5F3E7] rounded-lg p-2">
                <span className="text-[11px] text-[#2D6A4F] block">Ambient Air</span>
                <strong className="font-mono tabular-nums text-sm text-[#1B4332]">
                  {telemetry.ambientTempC}°C · {telemetry.humidityPct}%
                </strong>
              </div>
              <div className="bg-[#F5F3E7] rounded-lg p-2">
                <span className="text-[11px] text-[#2D6A4F] block">Greenhouse</span>
                <strong className="font-mono tabular-nums text-sm text-[#1B4332]">
                  {telemetry.greenhouseTempC}°C
                </strong>
              </div>
              <div className="bg-[#F5F3E7] rounded-lg p-2">
                <span className="text-[11px] text-[#2D6A4F] block">Avg Soil VWC</span>
                <strong className="font-mono tabular-nums text-sm text-[#1B4332]">
                  {telemetry.soilMoistureAvgPct}%
                </strong>
              </div>
              <div className="bg-[#F5F3E7] rounded-lg p-2">
                <span className="text-[11px] text-[#2D6A4F] block">Pond Dissolved O₂</span>
                <strong className="font-mono tabular-nums text-sm text-[#1B4332]">
                  {telemetry.pondDissolvedO2MgL} mg/L
                </strong>
              </div>
            </div>
          </div>

          {/* Card 4: Quick Inspect Farm Zones */}
          <div className="bg-white border border-[#95D5B2]/70 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#2D6A4F]">
              <span className="flex items-center gap-1.5">
                <Fish className="w-4 h-4 text-[#40916C]" />
                Inspect Farm Sectors
              </span>
              <span className="text-[11px]">Click to Focus</span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {(
                [
                  { id: 'farmhouse_hub', label: 'Farmhouse Hub' },
                  { id: 'solar_station', label: 'Solar Array' },
                  { id: 'pump_station', label: 'Pump House' },
                  { id: 'water_reservoir', label: 'Water Tanks' },
                  { id: 'fish_pond', label: 'Fish Ponds' },
                  { id: 'vegetable_garden', label: 'Vegetables' },
                  { id: 'rice_field', label: 'Rice Paddy' },
                  { id: 'maize_field', label: 'Maize' },
                  { id: 'wheat_field', label: 'Wheat' },
                  { id: 'fruit_orchard', label: 'Orchard' },
                  { id: 'greenhouse', label: 'Greenhouse' },
                  { id: 'livestock_paddock', label: 'Livestock' },
                  { id: 'weather_station', label: 'Weather Mast' },
                ] as const
              ).map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => handleInspectZone(z.id)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                    selectedZoneId === z.id
                      ? 'bg-[#1B4332] text-white border-[#1B4332]'
                      : 'bg-[#F5F3E7] text-[#1B4332] border-[#95D5B2]/70 hover:bg-[#e8e3d0]'
                  }`}
                >
                  {z.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
