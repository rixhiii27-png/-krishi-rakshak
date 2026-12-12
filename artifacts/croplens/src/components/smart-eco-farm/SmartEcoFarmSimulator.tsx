import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Droplets,
  Home,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Sprout,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildSceneControlsState,
  computeSimplifiedStatus,
  MAIN_SECTION_ORDER,
  MAIN_SECTIONS,
  SEVEN_STEP_DEMO_SEQUENCE,
} from './farm-data';
import {
  SmartEcoFarmViewport3D,
  SmartEcoFarmViewportHandle,
} from './SmartEcoFarmViewport3D';
import { CropGrowthStage, MainSectionId } from './types';

export function SmartEcoFarmSimulator() {
  const viewportRef = useRef<SmartEcoFarmViewportHandle | null>(null);
  const presentationRootRef = useRef<HTMLDivElement | null>(null);

  // Simple Navigation & Info Panel State
  const [activeSection, setActiveSection] = useState<MainSectionId>('overview');
  const [showSectionCard, setShowSectionCard] = useState<boolean>(false);

  // Only Two Simple Manual Simulation Controls
  const [manualSolarOn, setManualSolarOn] = useState<boolean>(true);
  const [manualWaterOn, setManualWaterOn] = useState<boolean>(true);

  // Live Simulated Storage Levels (clearly labeled as simulated values)
  const [batteryPct, setBatteryPct] = useState<number>(80);
  const [reservoirPct, setReservoirPct] = useState<number>(84);

  // One-Click 7-Step Automatic Demonstration State
  const [demoRunning, setDemoRunning] = useState<boolean>(false);
  const [demoPaused, setDemoPaused] = useState<boolean>(false);
  const [demoStepIdx, setDemoStepIdx] = useState<number>(0);

  // Exhibition Presentation Mode State
  const [presentationMode, setPresentationMode] = useState<boolean>(false);

  const currentDemoStep = SEVEN_STEP_DEMO_SEQUENCE[demoStepIdx];

  // Effective simulation state: Demo Mode controls the farm while active; manual controls apply otherwise
  const effectiveSolarOn = demoRunning ? currentDemoStep.solarOn : manualSolarOn;
  const effectiveWaterOn = demoRunning ? currentDemoStep.waterOn : manualWaterOn;
  const effectiveSprinklersOn = demoRunning ? currentDemoStep.sprinklersOn : manualWaterOn;
  const effectiveCropStage: CropGrowthStage = demoRunning
    ? currentDemoStep.cropStage
    : 'vegetative';

  const sceneControls = useMemo(
    () =>
      buildSceneControlsState({
        solarOn: effectiveSolarOn,
        waterOn: effectiveWaterOn,
        sprinklersOn: effectiveSprinklersOn,
        cropStage: effectiveCropStage,
      }),
    [effectiveSolarOn, effectiveWaterOn, effectiveSprinklersOn, effectiveCropStage]
  );

  const statusCards = useMemo(
    () =>
      computeSimplifiedStatus({
        solarOn: effectiveSolarOn,
        waterOn: effectiveWaterOn,
        sprinklersOn: effectiveSprinklersOn,
        batteryPct,
        demoRunning,
        demoPaused,
        demoStepNumber: currentDemoStep.stepNumber,
      }),
    [
      effectiveSolarOn,
      effectiveWaterOn,
      effectiveSprinklersOn,
      batteryPct,
      demoRunning,
      demoPaused,
      currentDemoStep.stepNumber,
    ]
  );

  // Gentle simulated battery & water-tank animation updates (1s interval, lightweight)
  useEffect(() => {
    const id = window.setInterval(() => {
      setBatteryPct((prev) => {
        const delta = effectiveSolarOn ? (effectiveWaterOn ? 0.4 : 1.1) : effectiveWaterOn ? -0.9 : -0.15;
        return Math.max(15, Math.min(100, prev + delta));
      });
      setReservoirPct((prev) => {
        const delta = effectiveWaterOn ? -0.35 : 0.45;
        return Math.max(30, Math.min(96, prev + delta));
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [effectiveSolarOn, effectiveWaterOn]);

  // Apply a specific step of the 7-step exhibition demo
  const goToDemoStep = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(SEVEN_STEP_DEMO_SEQUENCE.length - 1, idx));
    const step = SEVEN_STEP_DEMO_SEQUENCE[clamped];
    setDemoStepIdx(clamped);
    setActiveSection(step.sectionId);
    if (step.stepNumber === 1 || step.stepNumber === 7) {
      viewportRef.current?.goHome();
    } else {
      viewportRef.current?.flyTo(step.cameraPosition, step.cameraTarget);
    }
  }, []);

  // Auto-advance timer for the 7-step automatic farm demonstration (~105s total)
  useEffect(() => {
    if (!demoRunning || demoPaused) return;
    const step = SEVEN_STEP_DEMO_SEQUENCE[demoStepIdx];
    const timer = window.setTimeout(() => {
      if (demoStepIdx < SEVEN_STEP_DEMO_SEQUENCE.length - 1) {
        goToDemoStep(demoStepIdx + 1);
      } else {
        // Complete demo smoothly and rest on final complete farm overview
        setDemoRunning(false);
        setDemoPaused(false);
        setActiveSection('overview');
        setShowSectionCard(false);
      }
    }, step.durationSec * 1000);
    return () => window.clearTimeout(timer);
  }, [demoRunning, demoPaused, demoStepIdx, goToDemoStep]);

  // Reusable Demo Mode Actions
  const startFarmDemo = useCallback(() => {
    setDemoRunning(true);
    setDemoPaused(false);
    setShowSectionCard(false);
    goToDemoStep(0);
  }, [goToDemoStep]);

  const pauseOrResumeDemo = useCallback(() => {
    if (!demoRunning) return;
    setDemoPaused((prev) => !prev);
  }, [demoRunning]);

  const restartFarmDemo = useCallback(() => {
    setDemoRunning(true);
    setDemoPaused(false);
    goToDemoStep(0);
  }, [goToDemoStep]);

  const exitFarmDemo = useCallback(() => {
    setDemoRunning(false);
    setDemoPaused(false);
    setActiveSection('overview');
    setShowSectionCard(false);
    viewportRef.current?.goHome();
  }, []);

  // Reusable Main Section Navigation Action
  const handleSelectSection = useCallback((sectionId: MainSectionId) => {
    // Selecting a section exits running demo cleanly if user explicitly clicks a nav button
    setDemoRunning(false);
    setDemoPaused(false);
    setActiveSection(sectionId);

    if (sectionId === 'overview') {
      setShowSectionCard(false);
      viewportRef.current?.goHome();
    } else {
      const preset = MAIN_SECTIONS[sectionId];
      setShowSectionCard(true);
      viewportRef.current?.flyTo(preset.cameraPosition, preset.cameraTarget);
    }
  }, []);

  // Reusable Simple Camera Actions
  const handleHome = useCallback(() => {
    setDemoRunning(false);
    setDemoPaused(false);
    setActiveSection('overview');
    setShowSectionCard(false);
    viewportRef.current?.goHome();
  }, []);

  const handleResetView = useCallback(() => {
    if (demoRunning && !demoPaused) {
      setDemoPaused(true);
    }
    setActiveSection('overview');
    setShowSectionCard(false);
    viewportRef.current?.resetView();
  }, [demoRunning, demoPaused]);

  const handleZoomIn = useCallback(() => {
    viewportRef.current?.zoomIn();
  }, []);

  const handleZoomOut = useCallback(() => {
    viewportRef.current?.zoomOut();
  }, []);

  // Reusable Presentation Mode Actions + ESC Key Handling
  const enterPresentationMode = useCallback(async () => {
    setPresentationMode(true);
    try {
      if (presentationRootRef.current && !document.fullscreenElement) {
        await presentationRootRef.current.requestFullscreen();
      }
    } catch {
      // CSS fixed full-viewport presentation fallback works everywhere (including iframes)
    }
  }, []);

  const exitPresentationMode = useCallback(async () => {
    setPresentationMode(false);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement && presentationMode) {
        setPresentationMode(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && presentationMode) {
        exitPresentationMode();
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [presentationMode, exitPresentationMode]);

  const highlightZoneId = demoRunning
    ? currentDemoStep.highlightZoneId
    : showSectionCard
      ? MAIN_SECTIONS[activeSection].highlightZoneId
      : null;

  const activePreset = MAIN_SECTIONS[activeSection];
  const demoProgressPct = Math.round(
    (currentDemoStep.stepNumber / currentDemoStep.totalSteps) * 100
  );

  // Subtle status tag for the small section info panel
  const sectionStatusLabel =
    activeSection === 'solar'
      ? statusCards.solarLabel
      : activeSection === 'water'
        ? `Water ${statusCards.waterLabel} · Irrigation ${statusCards.irrigationLabel}`
        : activeSection === 'smart_farming'
          ? statusCards.irrigationActive
            ? 'Irrigating & Monitoring Active'
            : 'Monitoring Active · Irrigation Paused'
          : statusCards.farmStatusLabel;

  const sectionIcons: Record<MainSectionId, typeof LayoutGrid> = {
    overview: LayoutGrid,
    solar: Sun,
    water: Droplets,
    smart_farming: Sprout,
  };

  return (
    <div
      ref={presentationRootRef}
      className={
        presentationMode
          ? 'fixed inset-0 z-50 bg-[#081C15] text-white flex flex-col overflow-hidden'
          : 'min-h-screen bg-[#D8F3DC]/45 text-[#081C15]'
      }
    >
      <div
        className={
          presentationMode
            ? 'flex-1 flex flex-col w-full h-full p-2.5 sm:p-4 gap-2.5'
            : 'max-w-[1400px] mx-auto px-3 sm:px-5 py-4 space-y-4'
        }
      >
        {/* Clean Exhibition Header Bar */}
        <header
          className={`rounded-xl px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3 ${
            presentationMode
              ? 'bg-[#1B4332] border border-[#40916C] text-white'
              : 'bg-white border border-[#B7E4C7] text-[#081C15] shadow-xs'
          }`}
        >
          <div className="min-w-0">
            <div
              className={`text-xs font-semibold ${
                presentationMode ? 'text-[#95D5B2]' : 'text-[#2D6A4F]'
              }`}
            >
              KRISHI RAKSHAK 2.0 · Interactive 3D Exhibition Model
            </div>
            <h1
              className={`text-lg sm:text-2xl font-bold tracking-tight leading-tight ${
                presentationMode ? 'text-white' : 'text-[#081C15]'
              }`}
            >
              Smart Eco-Farm Demonstration
            </h1>
          </div>

          {/* Primary Exhibition Actions: START FARM DEMO + PRESENTATION MODE */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={demoRunning ? exitFarmDemo : startFarmDemo}
              className={`min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 whitespace-nowrap transition-colors shadow-xs ${
                demoRunning
                  ? 'bg-[#2D6A4F] hover:bg-[#40916C] text-white'
                  : 'bg-[#1B4332] hover:bg-[#2D6A4F] text-white border border-[#52B788]'
              }`}
            >
              {demoRunning ? <X className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{demoRunning ? 'EXIT FARM DEMO' : 'START FARM DEMO'}</span>
            </button>

            <button
              type="button"
              onClick={presentationMode ? exitPresentationMode : enterPresentationMode}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 whitespace-nowrap border transition-colors ${
                presentationMode
                  ? 'bg-white text-[#081C15] border-white hover:bg-[#D8F3DC]'
                  : 'bg-[#D8F3DC] text-[#1B4332] border-[#74C69D] hover:bg-[#B7E4C7]'
              }`}
            >
              {presentationMode ? (
                <>
                  <Minimize2 className="w-4 h-4" />
                  <span>EXIT PRESENTATION (ESC)</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-4 h-4" />
                  <span>PRESENTATION MODE</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Centerpiece 3D Interactive Stage */}
        <section
          className={`relative w-full rounded-2xl overflow-hidden border bg-[#cde4f2] ${
            presentationMode
              ? 'flex-1 min-h-0 border-[#40916C]'
              : 'h-[68vh] min-h-[460px] max-h-[760px] border-[#95D5B2] shadow-sm'
          }`}
        >
          {/* Isolated Three.js Canvas */}
          <SmartEcoFarmViewport3D
            ref={viewportRef}
            controls={sceneControls}
            batteryChargePct={batteryPct}
            reservoirLevelPct={reservoirPct}
            highlightZoneId={highlightZoneId}
            interactionLocked={demoRunning && !demoPaused}
            onSelectSection={handleSelectSection}
          />

          {/* TOP-LEFT: Compact Demo Narration Card OR Small Section Info Card */}
          <div className="absolute top-3 left-3 z-20 max-w-[340px] sm:max-w-[380px] pointer-events-auto">
            {demoRunning ? (
              <div className="bg-[#081C15] text-white border border-[#52B788] rounded-xl shadow-lg p-3.5 sm:p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#95D5B2]">
                  <span className="font-mono tabular-nums">
                    STEP {currentDemoStep.stepNumber} OF {currentDemoStep.totalSteps}
                  </span>
                  <span>{demoPaused ? 'Paused' : 'Automatic Demo'}</span>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-1.5 rounded-full bg-[#1B4332] overflow-hidden">
                  <div
                    className="h-full bg-[#52B788] transition-all duration-300"
                    style={{ width: `${demoProgressPct}%` }}
                  />
                </div>

                <div>
                  <h2 className="text-base font-bold text-white leading-snug">
                    {currentDemoStep.heading}
                  </h2>
                  <p className="text-xs sm:text-sm text-[#D8F3DC] leading-relaxed mt-1">
                    {currentDemoStep.description}
                  </p>
                </div>

                {/* Demo Playback Controls: PAUSE/RESUME · RESTART · EXIT */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={pauseOrResumeDemo}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#52B788] hover:bg-[#74C69D] text-[#081C15] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {demoPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    <span>{demoPaused ? 'RESUME' : 'PAUSE'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={restartFarmDemo}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#1B4332] hover:bg-[#2D6A4F] text-white border border-[#40916C] text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>RESTART</span>
                  </button>
                  <button
                    type="button"
                    onClick={exitFarmDemo}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#D8F3DC] text-xs font-semibold whitespace-nowrap"
                  >
                    EXIT DEMO
                  </button>
                </div>
              </div>
            ) : showSectionCard ? (
              <div className="bg-white border border-[#74C69D] rounded-xl shadow-lg p-3.5 sm:p-4 text-[#081C15]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold text-[#2D6A4F]">
                      {sectionStatusLabel}
                    </div>
                    <h2 className="text-base font-bold text-[#081C15] leading-snug mt-0.5">
                      {activePreset.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowSectionCard(false)}
                    className="p-1.5 rounded-lg hover:bg-[#D8F3DC] text-[#1B4332]"
                    aria-label="Close information panel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs sm:text-sm text-[#1B4332] leading-relaxed mt-1.5">
                  {activePreset.description}
                </p>
              </div>
            ) : null}
          </div>

          {/* TOP-RIGHT: Only 4 Simple Camera Controls (HOME · ZOOM IN · ZOOM OUT · RESET VIEW) */}
          <div className="absolute top-3 right-3 z-20 flex flex-wrap justify-end gap-1.5 pointer-events-auto">
            <button
              type="button"
              onClick={handleHome}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white hover:bg-[#D8F3DC] text-[#1B4332] border border-[#95D5B2] shadow-sm text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
              title="Return to complete farm overview"
            >
              <Home className="w-4 h-4" />
              <span>HOME</span>
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white hover:bg-[#D8F3DC] text-[#1B4332] border border-[#95D5B2] shadow-sm text-xs font-bold flex items-center gap-1 whitespace-nowrap"
              aria-label="Zoom In"
              title="Zoom closer to the farm"
            >
              <ZoomIn className="w-4 h-4" />
              <span className="hidden sm:inline">ZOOM IN</span>
            </button>
            <button
              type="button"
              onClick={handleZoomOut}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white hover:bg-[#D8F3DC] text-[#1B4332] border border-[#95D5B2] shadow-sm text-xs font-bold flex items-center gap-1 whitespace-nowrap"
              aria-label="Zoom Out"
              title="Zoom farther away"
            >
              <ZoomOut className="w-4 h-4" />
              <span className="hidden sm:inline">ZOOM OUT</span>
            </button>
            <button
              type="button"
              onClick={handleResetView}
              className="min-h-[42px] px-3 py-2 rounded-xl bg-white hover:bg-[#D8F3DC] text-[#1B4332] border border-[#95D5B2] shadow-sm text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
              title="Restore default isometric camera position"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="hidden md:inline">RESET VIEW</span>
            </button>
          </div>

          {/* BOTTOM CONTROL BAR: 5 Main Buttons + 2 Simple Manual ON/OFF Controls */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 w-[min(1080px,96%)] bg-white border border-[#95D5B2] rounded-2xl shadow-xl p-2.5 sm:p-3">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
              {/* Exactly 5 Main Interaction Buttons */}
              <nav
                aria-label="Smart farm sections"
                className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 flex-1"
              >
                {MAIN_SECTION_ORDER.map((sectionId) => {
                  const preset = MAIN_SECTIONS[sectionId];
                  const Icon = sectionIcons[sectionId];
                  const isActive = !demoRunning && activeSection === sectionId;
                  return (
                    <button
                      key={sectionId}
                      type="button"
                      onClick={() => handleSelectSection(sectionId)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 border whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-[#1B4332] text-white border-[#1B4332]'
                          : 'bg-[#D8F3DC]/65 text-[#081C15] border-[#B7E4C7] hover:bg-[#B7E4C7]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}

                {/* 5th Main Button: Demo Mode */}
                <button
                  type="button"
                  onClick={demoRunning ? pauseOrResumeDemo : startFarmDemo}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 border whitespace-nowrap transition-colors col-span-2 sm:col-span-1 ${
                    demoRunning
                      ? 'bg-[#40916C] text-white border-[#2D6A4F]'
                      : 'bg-[#2D6A4F] text-white border-[#1B4332] hover:bg-[#1B4332]'
                  }`}
                >
                  {demoRunning && !demoPaused ? (
                    <Pause className="w-4 h-4 shrink-0" />
                  ) : (
                    <Play className="w-4 h-4 shrink-0" />
                  )}
                  <span>{demoRunning ? (demoPaused ? 'Resume Demo' : 'Demo Running') : 'Demo Mode'}</span>
                </button>
              </nav>

              {/* Divider on Desktop */}
              <div className="hidden lg:block w-px h-9 bg-[#B7E4C7]" />

              {/* Only Two Simple Manual Simulation Controls: SOLAR POWER & WATER SYSTEM */}
              <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
                {demoRunning ? (
                  <div className="text-xs font-semibold text-[#2D6A4F] bg-[#D8F3DC] border border-[#95D5B2] rounded-xl px-3 py-2.5">
                    Demo Mode is controlling Solar &amp; Water · Exit Demo to use manual switches
                  </div>
                ) : (
                  <>
                    {/* SOLAR POWER ON / OFF */}
                    <div className="flex items-center gap-1.5 bg-[#D8F3DC]/60 border border-[#B7E4C7] rounded-xl px-2.5 py-1.5">
                      <Sun className="w-4 h-4 text-[#1B4332] shrink-0" />
                      <span className="text-xs font-bold text-[#081C15] whitespace-nowrap mr-1">
                        Solar
                      </span>
                      <button
                        type="button"
                        onClick={() => setManualSolarOn(true)}
                        aria-pressed={manualSolarOn}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition-colors ${
                          manualSolarOn
                            ? 'bg-[#1B4332] text-white'
                            : 'bg-white text-[#2D6A4F] border border-[#B7E4C7] hover:bg-[#B7E4C7]/50'
                        }`}
                      >
                        ON
                      </button>
                      <button
                        type="button"
                        onClick={() => setManualSolarOn(false)}
                        aria-pressed={!manualSolarOn}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition-colors ${
                          !manualSolarOn
                            ? 'bg-[#081C15] text-white'
                            : 'bg-white text-[#2D6A4F] border border-[#B7E4C7] hover:bg-[#B7E4C7]/50'
                        }`}
                      >
                        OFF
                      </button>
                    </div>

                    {/* WATER SYSTEM ON / OFF */}
                    <div className="flex items-center gap-1.5 bg-[#D8F3DC]/60 border border-[#B7E4C7] rounded-xl px-2.5 py-1.5">
                      <Droplets className="w-4 h-4 text-[#1B4332] shrink-0" />
                      <span className="text-xs font-bold text-[#081C15] whitespace-nowrap mr-1">
                        Water
                      </span>
                      <button
                        type="button"
                        onClick={() => setManualWaterOn(true)}
                        aria-pressed={manualWaterOn}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition-colors ${
                          manualWaterOn
                            ? 'bg-[#1B4332] text-white'
                            : 'bg-white text-[#2D6A4F] border border-[#B7E4C7] hover:bg-[#B7E4C7]/50'
                        }`}
                      >
                        ON
                      </button>
                      <button
                        type="button"
                        onClick={() => setManualWaterOn(false)}
                        aria-pressed={!manualWaterOn}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition-colors ${
                          !manualWaterOn
                            ? 'bg-[#081C15] text-white'
                            : 'bg-white text-[#2D6A4F] border border-[#B7E4C7] hover:bg-[#B7E4C7]/50'
                        }`}
                      >
                        OFF
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Only 4 Small Status Cards (Hidden automatically in Presentation Mode) */}
        {!presentationMode && (
          <section aria-label="Simulated farm status">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* 1. SOLAR POWER */}
              <div className="bg-white border border-[#B7E4C7] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#2D6A4F]">Solar Power</div>
                <div className="text-lg font-bold font-mono tabular-nums text-[#081C15] mt-1">
                  {statusCards.solarLabel}
                </div>
                <div className="text-xs text-[#2D6A4F] mt-1">{statusCards.solarDetail}</div>
              </div>

              {/* 2. WATER SYSTEM */}
              <div className="bg-white border border-[#B7E4C7] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#2D6A4F]">Water System</div>
                <div className="text-lg font-bold font-mono tabular-nums text-[#081C15] mt-1">
                  {statusCards.waterLabel}
                </div>
                <div className="text-xs text-[#2D6A4F] mt-1">{statusCards.waterDetail}</div>
              </div>

              {/* 3. IRRIGATION */}
              <div className="bg-white border border-[#B7E4C7] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#2D6A4F]">Irrigation</div>
                <div className="text-lg font-bold font-mono tabular-nums text-[#081C15] mt-1">
                  {statusCards.irrigationLabel}
                </div>
                <div className="text-xs text-[#2D6A4F] mt-1">{statusCards.irrigationDetail}</div>
              </div>

              {/* 4. FARM STATUS */}
              <div className="bg-white border border-[#B7E4C7] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#2D6A4F]">Farm Status</div>
                <div className="text-lg font-bold text-[#081C15] mt-1">
                  {statusCards.farmStatusLabel}
                </div>
                <div className="text-xs text-[#2D6A4F] mt-1">{statusCards.farmStatusDetail}</div>
              </div>
            </div>

            <p className="text-[11px] text-[#2D6A4F] mt-2 text-right">
              All power, battery, and water flow readings above are simulated demonstration values,
              not live hardware measurements.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
