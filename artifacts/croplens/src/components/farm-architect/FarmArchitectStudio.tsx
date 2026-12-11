import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Camera,
  ChevronDown,
  ChevronUp,
  Copy,
  Crosshair,
  Download,
  Droplets,
  Eye,
  FileJson,
  FileText,
  FolderOpen,
  Globe2,
  Grid3X3,
  Layers,
  List,
  Loader2,
  Magnet,
  Move,
  MousePointer2,
  Plus,
  Recycle,
  Redo2,
  RotateCw,
  Save,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sprout,
  Trash2,
  Undo2,
  X,
  Zap,
  AlertCircle,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useFirebaseAuth } from '@/components/firebase-auth-context';
import { CATALOG_BY_TYPE, searchCatalog } from './catalog';
import { WORLD_FARMING_TEMPLATES, instantiateTemplateDesign } from './templates';
import { computeFlowLinks, computeSimulationMetrics } from './simulation';
import { FarmArchitectViewport3D, type FarmViewportHandle } from './FarmArchitectViewport3D';
import { AiFarmGeneratorModal } from './AiFarmGeneratorModal';
import { WorldTemplatesModal } from './WorldTemplatesModal';
import { SavedProjectsModal } from './SavedProjectsModal';
import { requestComponentAiAdvice, type ComponentAiAdvice } from './farm-architect-api';
import {
  downloadPreviewDataUrl,
  exportDesignAsJson,
  exportDesignSummaryReport,
  saveFarmDesign,
} from './farm-architect-firestore';
import {
  CATEGORY_LABELS,
  computePlotDimensionsFromArea,
  createInstanceId,
  type CameraPreset,
  type FarmCategory,
  type FarmComponentType,
  type FarmDesign,
  type FarmObjectInstance,
  type LandUnit,
  type SimulationLayer,
  type SimulationState,
  type TerrainType,
  type WorldFarmTemplate,
} from './types';

const CATEGORIES: Array<FarmCategory | 'all'> = [
  'all',
  'agriculture',
  'aquaculture',
  'livestock',
  'renewable_energy',
  'infrastructure',
  'smart_farming',
];

const INITIAL_DESIGN: FarmDesign = instantiateTemplateDesign(WORLD_FARMING_TEMPLATES[1]); // Mulberry-Dyke Fish-Pond System

export function FarmArchitectStudio() {
  const { language } = useI18n();
  const { user } = useFirebaseAuth();

  const viewportRef = useRef<FarmViewportHandle | null>(null);

  // History-managed Farm Design state (Undo / Redo)
  const [history, setHistory] = useState<{
    past: FarmDesign[];
    present: FarmDesign;
    future: FarmDesign[];
  }>({
    past: [],
    present: INITIAL_DESIGN,
    future: [],
  });

  const design = history.present;

  const commitDesign = useCallback((next: FarmDesign) => {
    setHistory((prev) => ({
      past: [...prev.past.slice(-39), prev.present],
      present: { ...next, updatedAt: new Date().toISOString() },
      future: [],
    }));
  }, []);

  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      return {
        past: prev.past.slice(0, -1),
        present: previous,
        future: [prev.present, ...prev.future.slice(0, 39)],
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setHistory((prev) => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      return {
        past: [...prev.past.slice(-39), prev.present],
        present: next,
        future: prev.future.slice(1),
      };
    });
  }, []);

  // Editor state
  const [selectedId, setSelectedId] = useState<string | null>(INITIAL_DESIGN.objects[0]?.id ?? null);
  const [interactionMode, setInteractionMode] = useState<'select' | 'move'>('select');
  const [placingType, setPlacingType] = useState<FarmComponentType | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const [simulations, setSimulations] = useState<SimulationState>(
    WORLD_FARMING_TEMPLATES[1].defaultSimulations,
  );

  // Component library state
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<FarmCategory | 'all'>('all');

  // Panels & Modals
  const [rightTab, setRightTab] = useState<'inspector' | 'simulate' | 'outline'>('inspector');
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'library' | 'inspector'>('none');
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Save & Toast feedback
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Per-component Gemini AI Advisor state
  const [aiAdviceMap, setAiAdviceMap] = useState<Record<string, ComponentAiAdvice>>({});
  const [adviceLoading, setAdviceLoading] = useState(false);
  const [adviceError, setAdviceError] = useState<string | null>(null);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => setNotice(null), 3500);
    return () => window.clearTimeout(t);
  }, [notice]);

  // Keyboard shortcuts (Ctrl+Z, Ctrl+Y, Delete/Backspace, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape') {
        setPlacingType(null);
        setInteractionMode('select');
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        commitDesign({
          ...design,
          objects: design.objects.filter((o) => o.id !== selectedId),
        });
        setSelectedId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, selectedId, design, commitDesign]);

  const filteredCatalog = useMemo(
    () => searchCatalog(searchQuery, activeCategory),
    [searchQuery, activeCategory],
  );

  const selectedObject = useMemo(
    () => design.objects.find((o) => o.id === selectedId) || null,
    [design.objects, selectedId],
  );

  const selectedDef = selectedObject ? CATALOG_BY_TYPE[selectedObject.type] : null;

  const metrics = useMemo(() => computeSimulationMetrics(design), [design]);
  const flowLinks = useMemo(() => computeFlowLinks(design.objects), [design.objects]);

  // ---------- Object Manipulation Handlers ----------
  const addComponentAt = useCallback(
    (type: FarmComponentType, x: number, z: number) => {
      const def = CATALOG_BY_TYPE[type];
      if (!def) return;
      const halfW = design.plotWidthM / 2;
      const halfD = design.plotDepthM / 2;
      const w = def.defaultDimensions.width;
      const d = def.defaultDimensions.depth;
      const clampedX = Math.max(-halfW + w / 2 + 1, Math.min(halfW - w / 2 - 1, Math.round(x)));
      const clampedZ = Math.max(-halfD + d / 2 + 1, Math.min(halfD - d / 2 - 1, Math.round(z)));
      const newObj: FarmObjectInstance = {
        id: createInstanceId('obj'),
        type,
        label: def.name,
        position: { x: clampedX, z: clampedZ },
        dimensions: { width: w, depth: d },
        rotationDeg: 0,
      };
      commitDesign({
        ...design,
        objects: [...design.objects, newObj],
      });
      setSelectedId(newObj.id);
      setPlacingType(null);
      setRightTab('inspector');
      showNotice(`Placed ${def.name} on the farm`);
    },
    [design, commitDesign, showNotice],
  );

  const quickAddComponent = useCallback(
    (type: FarmComponentType) => {
      const offset = (design.objects.length % 7) * 3 - 9;
      addComponentAt(type, offset, ((design.objects.length % 5) - 2) * 4);
      setMobileDrawer('none');
    },
    [design.objects.length, addComponentAt],
  );

  const updateSelectedObject = useCallback(
    (patch: Partial<FarmObjectInstance>) => {
      if (!selectedId) return;
      commitDesign({
        ...design,
        objects: design.objects.map((o) => (o.id === selectedId ? { ...o, ...patch } : o)),
      });
    },
    [selectedId, design, commitDesign],
  );

  const handleMoveObject = useCallback(
    (id: string, x: number, z: number) => {
      commitDesign({
        ...design,
        objects: design.objects.map((o) =>
          o.id === id ? { ...o, position: { x, z } } : o,
        ),
      });
    },
    [design, commitDesign],
  );

  const handleRotateSelected = useCallback(
    (deltaDeg: number) => {
      if (!selectedObject) return;
      const nextRot = ((selectedObject.rotationDeg + deltaDeg) % 360 + 360) % 360;
      updateSelectedObject({ rotationDeg: nextRot });
    },
    [selectedObject, updateSelectedObject],
  );

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedObject) return;
    const copy: FarmObjectInstance = {
      ...selectedObject,
      id: createInstanceId('dup'),
      label: `${selectedObject.label} 2`.slice(0, 60),
      position: {
        x: Math.min(design.plotWidthM / 2 - selectedObject.dimensions.width / 2 - 1, selectedObject.position.x + 4),
        z: Math.min(design.plotDepthM / 2 - selectedObject.dimensions.depth / 2 - 1, selectedObject.position.z + 4),
      },
      dimensions: { ...selectedObject.dimensions },
    };
    commitDesign({
      ...design,
      objects: [...design.objects, copy],
    });
    setSelectedId(copy.id);
    showNotice(`Duplicated ${selectedObject.label}`);
  }, [selectedObject, design, commitDesign, showNotice]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedObject) return;
    commitDesign({
      ...design,
      objects: design.objects.filter((o) => o.id !== selectedObject.id),
    });
    showNotice(`Removed ${selectedObject.label}`);
    setSelectedId(null);
  }, [selectedObject, design, commitDesign, showNotice]);

  // ---------- Farm Plot & Template Handlers ----------
  const handleUpdatePlotArea = (newArea: number, newUnit: LandUnit) => {
    const safeArea = Math.max(0.25, Math.min(25, newArea));
    const { plotWidthM, plotDepthM } = computePlotDimensionsFromArea(safeArea, newUnit);
    const halfW = plotWidthM / 2;
    const halfD = plotDepthM / 2;
    // Clamp existing objects safely inside the resized boundary
    const clampedObjects = design.objects.map((o) => ({
      ...o,
      position: {
        x: Math.max(-halfW + o.dimensions.width / 2 + 1, Math.min(halfW - o.dimensions.width / 2 - 1, o.position.x)),
        z: Math.max(-halfD + o.dimensions.depth / 2 + 1, Math.min(halfD - o.dimensions.depth / 2 - 1, o.position.z)),
      },
    }));
    commitDesign({
      ...design,
      landArea: safeArea,
      landUnit: newUnit,
      plotWidthM,
      plotDepthM,
      objects: clampedObjects,
    });
  };

  const handleLoadTemplate = (template: WorldFarmTemplate) => {
    const fresh = instantiateTemplateDesign(template);
    commitDesign(fresh);
    setSimulations({ ...template.defaultSimulations });
    setSelectedId(fresh.objects[0]?.id ?? null);
    setAiAdviceMap({});
    showNotice(`Loaded editable model: ${template.name}`);
    setTimeout(() => viewportRef.current?.setCameraPreset('perspective'), 60);
  };

  const handleStartBlankFarm = () => {
    const { plotWidthM, plotDepthM } = computePlotDimensionsFromArea(design.landArea, design.landUnit);
    const now = new Date().toISOString();
    commitDesign({
      id: createInstanceId('design'),
      farmName: 'My Custom 3D Farm',
      description: 'Custom agricultural layout designed from scratch.',
      terrain: 'flat',
      landArea: design.landArea,
      landUnit: design.landUnit,
      plotWidthM,
      plotDepthM,
      location: design.location,
      objects: [],
      recommendations: [],
      createdAt: now,
      updatedAt: now,
    });
    setSelectedId(null);
    showNotice('Cleared canvas — add components from the library or generate with AI');
  };

  const handleAiGenerated = (generated: FarmDesign) => {
    commitDesign(generated);
    setSimulations({ water: true, energy: true, irrigation: true, resourceCycle: true });
    setSelectedId(generated.objects[0]?.id ?? null);
    setAiAdviceMap({});
    setRightTab('inspector');
    showNotice(`AI designed "${generated.farmName}" with ${generated.objects.length} zones`);
    setTimeout(() => viewportRef.current?.setCameraPreset('perspective'), 80);
  };

  // ---------- Save, Export & AI Advisor Handlers ----------
  const handleSaveDesign = async () => {
    setSaving(true);
    try {
      const { saved, cloudSynced } = await saveFarmDesign(design);
      setHistory((prev) => ({ ...prev, present: saved }));
      showNotice(
        cloudSynced
          ? `Saved "${saved.farmName}" to your Firebase account`
          : `Saved "${saved.farmName}" on this device (sign in to cloud sync)`,
      );
    } catch (err: any) {
      showNotice(err?.message || 'Unable to save design right now.');
    } finally {
      setSaving(false);
    }
  };

  const handleCapturePng = () => {
    const dataUrl = viewportRef.current?.capturePreviewPng();
    if (!dataUrl) {
      showNotice('Unable to capture 3D preview right now.');
      return;
    }
    downloadPreviewDataUrl(dataUrl, design.farmName);
    showNotice('Downloaded 3D farm preview image (PNG)');
    setExportMenuOpen(false);
  };

  const handleAskComponentAdvisor = async () => {
    if (!selectedObject) return;
    setAdviceLoading(true);
    setAdviceError(null);
    try {
      const neighbors = Array.from(
        new Set(design.objects.filter((o) => o.id !== selectedObject.id).map((o) => o.type)),
      );
      const advice = await requestComponentAiAdvice({
        componentType: selectedObject.type,
        componentLabel: selectedObject.label,
        dimensions: selectedObject.dimensions,
        farmName: design.farmName,
        landArea: design.landArea,
        landUnit: design.landUnit,
        location: design.location,
        neighboringTypes: neighbors,
        language,
      });
      setAiAdviceMap((prev) => ({ ...prev, [selectedObject.id]: advice }));
    } catch (err: any) {
      setAdviceError(err?.message || 'Could not load AI advice. Please retry.');
    } finally {
      setAdviceLoading(false);
    }
  };

  const toggleSimulation = (layer: SimulationLayer) => {
    setSimulations((prev) => ({ ...prev, [layer]: !prev[layer] }));
  };

  // Reusable Component Library Panel JSX
  const renderLibraryContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-200 space-y-2.5 bg-[#f7faf8]">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search crops, ponds, solar, IoT..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {cat === 'all' ? 'All (40)' : CATEGORY_LABELS[cat]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {filteredCatalog.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">
            No components match "{searchQuery}".
          </p>
        ) : (
          filteredCatalog.map((item) => {
            const isPlacing = placingType === item.type;
            return (
              <div
                key={item.type}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('application/x-krishi-farm-component', item.type);
                  e.dataTransfer.effectAllowed = 'copy';
                }}
                className={`group flex items-start gap-2.5 p-2.5 rounded-xl border transition-colors cursor-grab active:cursor-grabbing ${
                  isPlacing
                    ? 'border-emerald-600 bg-emerald-50/70'
                    : 'border-slate-200 bg-white hover:border-emerald-400 hover:bg-[#f7fbf9]'
                }`}
              >
                <span
                  className="w-2.5 h-8 rounded-sm shrink-0 mt-0.5"
                  style={{ backgroundColor: item.accentHex }}
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => {
                    setPlacingType(isPlacing ? null : item.type);
                    setMobileDrawer('none');
                    if (!isPlacing) {
                      showNotice(`Tap anywhere on the 3D ground to place ${item.name}`);
                    }
                  }}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-900 truncate">{item.name}</span>
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
                      {item.defaultDimensions.width}×{item.defaultDimensions.depth}m
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5 leading-snug">
                    {item.shortDesc}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => quickAddComponent(item.type)}
                  className="p-1.5 rounded-lg border border-slate-200 text-emerald-700 hover:bg-emerald-700 hover:text-white transition-colors shrink-0"
                  title={`Quick add ${item.name}`}
                  aria-label={`Quick add ${item.name}`}
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="px-3 py-2 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500">
        Drag onto 3D ground, click to tap-place, or press + to add immediately.
      </div>
    </div>
  );

  // Reusable Right Panel (Inspector + AI Advisor + Simulation + Outline)
  const renderInspectorContent = () => {
    const activeAdvice = selectedObject ? aiAdviceMap[selectedObject.id] : undefined;

    return (
      <div className="flex flex-col h-full">
        <div className="grid grid-cols-3 border-b border-slate-200 bg-[#f7faf8] p-1 gap-1">
          <button
            type="button"
            onClick={() => setRightTab('inspector')}
            className={`py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              rightTab === 'inspector' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Inspector & AI
          </button>
          <button
            type="button"
            onClick={() => setRightTab('simulate')}
            className={`py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              rightTab === 'simulate' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Simulation
          </button>
          <button
            type="button"
            onClick={() => setRightTab('outline')}
            className={`py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              rightTab === 'outline' ? 'bg-white text-emerald-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Zones ({design.objects.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {/* TAB 1: INSPECTOR & AI AGRICULTURAL ADVISOR */}
          {rightTab === 'inspector' && selectedObject && selectedDef && (
            <>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-slate-500">
                      {CATEGORY_LABELS[selectedDef.category]} · {selectedDef.name}
                    </p>
                    <input
                      type="text"
                      value={selectedObject.label}
                      onChange={(e) => updateSelectedObject({ label: e.target.value.slice(0, 60) })}
                      className="mt-1 w-full text-sm font-bold text-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>

                {/* Quick Transform Actions */}
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setInteractionMode(interactionMode === 'move' ? 'select' : 'move')}
                    className={`flex flex-col items-center justify-center gap-1 py-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                      interactionMode === 'move'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Move className="w-3.5 h-3.5" />
                    Move
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRotateSelected(45)}
                    className="flex flex-col items-center justify-center gap-1 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-semibold"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    +45°
                  </button>
                  <button
                    type="button"
                    onClick={handleDuplicateSelected}
                    className="flex flex-col items-center justify-center gap-1 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-[11px] font-semibold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSelected}
                    className="flex flex-col items-center justify-center gap-1 py-2 rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50 text-[11px] font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>

                {/* Dimensions & Rotation Controls */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">Width</span>
                    <span className="font-mono text-slate-900 tabular-nums">{selectedObject.dimensions.width} m</span>
                  </div>
                  <input
                    type="range"
                    min={selectedDef.minDimensions.width}
                    max={selectedDef.maxDimensions.width}
                    step={0.5}
                    value={selectedObject.dimensions.width}
                    onChange={(e) =>
                      updateSelectedObject({
                        dimensions: { ...selectedObject.dimensions, width: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-emerald-700"
                  />

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-semibold text-slate-700">Depth</span>
                    <span className="font-mono text-slate-900 tabular-nums">{selectedObject.dimensions.depth} m</span>
                  </div>
                  <input
                    type="range"
                    min={selectedDef.minDimensions.depth}
                    max={selectedDef.maxDimensions.depth}
                    step={0.5}
                    value={selectedObject.dimensions.depth}
                    onChange={(e) =>
                      updateSelectedObject({
                        dimensions: { ...selectedObject.dimensions, depth: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-emerald-700"
                  />

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="font-semibold text-slate-700">Rotation</span>
                    <span className="font-mono text-slate-900 tabular-nums">{selectedObject.rotationDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={345}
                    step={15}
                    value={selectedObject.rotationDeg}
                    onChange={(e) => updateSelectedObject({ rotationDeg: Number(e.target.value) })}
                    className="w-full accent-emerald-700"
                  />

                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    <label className="block">
                      <span className="text-[11px] text-slate-500">Pos X (m)</span>
                      <input
                        type="number"
                        step={1}
                        value={selectedObject.position.x}
                        onChange={(e) =>
                          handleMoveObject(selectedObject.id, Number(e.target.value) || 0, selectedObject.position.z)
                        }
                        className="mt-0.5 w-full px-2 py-1 rounded border border-slate-300 bg-white font-mono text-xs tabular-nums"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[11px] text-slate-500">Pos Z (m)</span>
                      <input
                        type="number"
                        step={1}
                        value={selectedObject.position.z}
                        onChange={(e) =>
                          handleMoveObject(selectedObject.id, selectedObject.position.x, Number(e.target.value) || 0)
                        }
                        className="mt-0.5 w-full px-2 py-1 rounded border border-slate-300 bg-white font-mono text-xs tabular-nums"
                      />
                    </label>
                  </div>

                  <button
                    type="button"
                    onClick={() => viewportRef.current?.focusSelected()}
                    className="w-full py-1.5 text-xs font-semibold text-emerald-800 bg-white border border-emerald-200 hover:bg-emerald-50 rounded-lg inline-flex items-center justify-center gap-1.5"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    Focus Camera on Zone
                  </button>
                </div>

                {/* Component Agronomic Knowledge */}
                <div className="space-y-2.5 pt-2 border-t border-slate-200">
                  <h4 className="text-xs font-bold text-[#15352b]">Agricultural Profile</h4>
                  <p className="text-xs text-slate-700 leading-relaxed">{selectedDef.purpose}</p>

                  <div>
                    <p className="text-[11px] font-semibold text-slate-700">Suitable Crops / Species</p>
                    <p className="text-xs text-slate-600 mt-0.5">{selectedDef.suitableSpecies.join(' · ')}</p>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-slate-700">Operating Requirements</p>
                    <ul className="mt-1 space-y-1 text-xs text-slate-600">
                      {selectedDef.operatingRequirements.map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-slate-700">Environmental Considerations</p>
                    <ul className="mt-1 space-y-1 text-xs text-slate-600">
                      {selectedDef.environmentalConsiderations.map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold text-slate-700">Maintenance Recommendations</p>
                    <ul className="mt-1 space-y-1 text-xs text-slate-600">
                      {selectedDef.maintenanceTips.map((r, i) => (
                        <li key={i}>• {r}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Gemini AI Agricultural Advisor */}
                <div className="p-3.5 rounded-xl bg-[#f3faf6] border border-emerald-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-700" />
                      AI Agricultural Advisor
                    </h4>
                  </div>
                  <p className="text-[11px] text-emerald-900/80">
                    Analyze how this {selectedDef.name.toLowerCase()} interacts with your neighboring zones and regional climate.
                  </p>
                  <button
                    type="button"
                    onClick={handleAskComponentAdvisor}
                    disabled={adviceLoading}
                    className="w-full py-2 px-3 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    {adviceLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Analyzing Farm Synergy...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        {activeAdvice ? 'Refresh AI Advice' : 'Get Tailored AI Advice'}
                      </>
                    )}
                  </button>

                  {adviceError && (
                    <p className="text-xs text-red-700 flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      {adviceError}
                    </p>
                  )}

                  {activeAdvice && (
                    <div className="space-y-2.5 pt-2 border-t border-emerald-200 text-xs text-slate-800">
                      <p className="leading-relaxed font-medium">{activeAdvice.summary}</p>
                      {activeAdvice.placementFeedback && (
                        <div>
                          <p className="text-[11px] font-bold text-emerald-900">Placement Feedback</p>
                          <p className="text-slate-700 mt-0.5">{activeAdvice.placementFeedback}</p>
                        </div>
                      )}
                      {activeAdvice.synergyNotes.length > 0 && (
                        <div>
                          <p className="text-[11px] font-bold text-emerald-900">Farm Synergies</p>
                          <ul className="mt-0.5 space-y-1 text-slate-700">
                            {activeAdvice.synergyNotes.map((s, i) => (
                              <li key={i}>• {s}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {activeAdvice.seasonalActions.length > 0 && (
                        <div>
                          <p className="text-[11px] font-bold text-emerald-900">Seasonal Actions</p>
                          <ul className="mt-0.5 space-y-1 text-slate-700">
                            {activeAdvice.seasonalActions.map((s, i) => (
                              <li key={i}>• {s}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {activeAdvice.cautionNotes.length > 0 && (
                        <div>
                          <p className="text-[11px] font-bold text-amber-900">Cautions & Risks</p>
                          <ul className="mt-0.5 space-y-1 text-amber-900/90">
                            {activeAdvice.cautionNotes.map((s, i) => (
                              <li key={i}>• {s}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* TAB 1 FALLBACK: FARM SETTINGS WHEN NO OBJECT SELECTED */}
          {rightTab === 'inspector' && !selectedObject && (
            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-bold text-[#15352b]">Farm Plot Settings</h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Click any 3D object in the scene to inspect, resize, rotate, or get AI advice.
                </p>
              </div>

              <div className="space-y-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">Farm Name</span>
                  <input
                    type="text"
                    value={design.farmName}
                    onChange={(e) => commitDesign({ ...design, farmName: e.target.value.slice(0, 120) })}
                    className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-700">Land Area</span>
                    <input
                      type="number"
                      min={0.25}
                      max={25}
                      step={0.25}
                      value={design.landArea}
                      onChange={(e) => handleUpdatePlotArea(Number(e.target.value) || 1, design.landUnit)}
                      className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold text-slate-700">Unit</span>
                    <select
                      value={design.landUnit}
                      onChange={(e) => handleUpdatePlotArea(design.landArea, e.target.value as LandUnit)}
                      className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                    >
                      <option value="acres">Acres</option>
                      <option value="hectares">Hectares</option>
                    </select>
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">Terrain Profile</span>
                  <select
                    value={design.terrain}
                    onChange={(e) => commitDesign({ ...design, terrain: e.target.value as TerrainType })}
                    className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  >
                    <option value="flat">Flat Alluvial Plain</option>
                    <option value="wetland_dyke">Wetland & Raised Dykes</option>
                    <option value="gentle_slope">Gentle Catchment Slope</option>
                    <option value="terraced">Terraced Hillside</option>
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-semibold text-slate-700">Region / Location</span>
                  <input
                    type="text"
                    value={design.location || ''}
                    onChange={(e) => commitDesign({ ...design, location: e.target.value.slice(0, 120) })}
                    placeholder="e.g., Mandya, Karnataka"
                    className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white"
                  />
                </label>

                <div className="pt-1 flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>Visual Boundary: {design.plotWidthM}m × {design.plotDepthM}m</span>
                  <button
                    type="button"
                    onClick={handleStartBlankFarm}
                    className="text-red-600 hover:underline font-semibold"
                  >
                    Clear Canvas
                  </button>
                </div>
              </div>

              {design.description && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-bold text-slate-800">Design Overview</h4>
                  <p className="text-xs text-slate-600 leading-relaxed">{design.description}</p>
                </div>
              )}

              {design.recommendations.length > 0 && (
                <div className="p-3.5 rounded-xl bg-[#f5faf7] border border-emerald-200 space-y-1.5">
                  <h4 className="text-xs font-bold text-emerald-950">Design Recommendations</h4>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {design.recommendations.map((rec, i) => (
                      <li key={i} className="leading-snug">
                        • {rec}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LIVE SIMULATION ESTIMATES */}
          {rightTab === 'simulate' && (
            <div className="space-y-3.5">
              <div>
                <h4 className="text-xs font-bold text-[#15352b]">Live Farm Simulation</h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Toggle 3D flow layers below to visualize water, solar energy, irrigation, and circular nutrient cycles.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { key: 'water', label: 'Water Flow', icon: Droplets, activeClass: 'bg-sky-600 text-white border-sky-600' },
                    { key: 'energy', label: 'Energy Flow', icon: Zap, activeClass: 'bg-amber-600 text-white border-amber-600' },
                    { key: 'irrigation', label: 'Irrigation', icon: Sprout, activeClass: 'bg-emerald-700 text-white border-emerald-700' },
                    { key: 'resourceCycle', label: 'Resource Cycle', icon: Recycle, activeClass: 'bg-lime-700 text-white border-lime-700' },
                  ] as const
                ).map(({ key, label, icon: Icon, activeClass }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleSimulation(key)}
                    className={`flex items-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                      simulations[key]
                        ? activeClass
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>

              {/* Estimated Metrics Grid */}
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500">Land Utilization</p>
                  <p className="text-base font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                    {metrics.landUtilizationPct}%
                  </p>
                  <p className="text-[10px] text-slate-500 tabular-nums">
                    {metrics.occupiedAreaSqm.toLocaleString()} / {metrics.plotAreaSqm.toLocaleString()} m²
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500">Est. Water Demand</p>
                  <p className="text-base font-bold text-sky-800 font-mono tabular-nums mt-0.5">
                    {metrics.dailyWaterDemandLiters.toLocaleString()} L/d
                  </p>
                  <p className="text-[10px] text-slate-500 tabular-nums">
                    Storage: {Math.round(metrics.waterStorageCapacityLiters / 1000).toLocaleString()} kL ({metrics.storageDaysBuffer}d)
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500">Est. Energy Balance</p>
                  <p className="text-base font-bold text-amber-800 font-mono tabular-nums mt-0.5">
                    {metrics.dailyRenewableGenKwh} / {metrics.dailyEnergyDemandKwh} kWh
                  </p>
                  <p className="text-[10px] text-slate-500 tabular-nums">
                    Renewable offset: {metrics.energySelfSufficiencyPct}%
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] text-slate-500">Irrigation Capacity</p>
                  <p className="text-base font-bold text-emerald-800 font-mono tabular-nums mt-0.5">
                    {metrics.irrigationCapacityLph.toLocaleString()} L/h
                  </p>
                  <p className="text-[10px] text-slate-500 tabular-nums">
                    Crop coverage: ~{metrics.irrigationCoveragePct}%
                  </p>
                </div>
              </div>

              {/* Active Flow Connections */}
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-slate-800">
                  Active Flow Pathways ({flowLinks.filter((l) => simulations[l.layer]).length})
                </p>
                <div className="max-h-40 overflow-y-auto space-y-1 pr-1">
                  {flowLinks.filter((l) => simulations[l.layer]).length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Enable a simulation layer or add water/solar/compost units to see connected flows.
                    </p>
                  ) : (
                    flowLinks
                      .filter((l) => simulations[l.layer])
                      .slice(0, 14)
                      .map((link) => (
                        <div
                          key={link.id}
                          className="text-[11px] text-slate-700 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80"
                        >
                          {link.label}
                        </div>
                      ))
                  )}
                </div>
              </div>

              {/* Transparent Planning Assumptions Notice */}
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                <p className="text-[11px] font-bold text-amber-950">Estimates & Planning Assumptions</p>
                {metrics.assumptions.map((a, idx) => (
                  <p key={idx} className="text-[11px] text-amber-900/85 leading-snug">
                    • {a}
                  </p>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: SCENE ZONES OUTLINE */}
          {rightTab === 'outline' && (
            <div className="space-y-2">
              {design.objects.length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500">
                  No 3D zones placed yet. Use the Component Library or AI Farm Generator to begin.
                </div>
              ) : (
                design.objects.map((obj) => {
                  const def = CATALOG_BY_TYPE[obj.type];
                  const isSel = obj.id === selectedId;
                  return (
                    <button
                      key={obj.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(obj.id);
                        setRightTab('inspector');
                      }}
                      className={`w-full text-left flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors ${
                        isSel
                          ? 'border-emerald-600 bg-emerald-50/60'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: def?.accentHex || '#10b981' }}
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 truncate">{obj.label}</p>
                          <p className="text-[10px] text-slate-500 tabular-nums">
                            {obj.dimensions.width}×{obj.dimensions.depth}m · X:{obj.position.x} Z:{obj.position.z}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] text-emerald-700 font-semibold shrink-0">Edit</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col h-[calc(100vh-4rem)] min-h-[600px] w-full bg-[#f4f7f5] text-slate-900 overflow-hidden">
      {/* TOP STUDIO TOOLBAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 bg-white border-b border-slate-200 shrink-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0">
            <Box className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold text-[#15352b] truncate">
                AI 3D Farm Architect
              </h1>
              <span className="hidden lg:inline text-xs text-slate-500 truncate">
                · Imagine Your Farm. Design It. Grow Smarter.
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate tabular-nums">
              {design.farmName} · {design.landArea} {design.landUnit} · {design.objects.length} zones
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <div className="hidden sm:flex items-center gap-1 mr-1">
            <button
              type="button"
              onClick={handleUndo}
              disabled={!canUndo}
              className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleRedo}
              disabled={!canRedo}
              className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-40"
              title="Redo (Ctrl+Y)"
              aria-label="Redo"
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTemplatesModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <Globe2 className="w-3.5 h-3.5 text-emerald-700" />
            <span className="hidden md:inline">Explore World Models</span>
            <span className="md:hidden">Models</span>
          </button>

          <button
            type="button"
            onClick={() => setAiModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shadow-sm"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Generate My Farm with AI</span>
            <span className="sm:hidden">AI Farm</span>
          </button>

          <button
            type="button"
            onClick={() => setProjectsModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
            title="Saved Projects"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Projects</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveDesign()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 rounded-lg whitespace-nowrap"
            title={user ? 'Save to Firebase Cloud' : 'Save locally'}
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Save</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
              aria-label="Export options"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Export</span>
            </button>
            {exportMenuOpen && (
              <div className="absolute right-0 mt-1.5 w-52 rounded-xl bg-white border border-slate-200 shadow-xl py-1.5 z-40">
                <button
                  type="button"
                  onClick={() => {
                    exportDesignAsJson(design);
                    showNotice('Exported 3D farm layout as JSON');
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <FileJson className="w-4 h-4 text-emerald-700" />
                  Export Layout JSON
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportDesignSummaryReport(design);
                    showNotice('Downloaded Farm Design Summary');
                    setExportMenuOpen(false);
                  }}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <FileText className="w-4 h-4 text-emerald-700" />
                  Download Design Summary
                </button>
                <button
                  type="button"
                  onClick={handleCapturePng}
                  className="w-full text-left px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Camera className="w-4 h-4 text-emerald-700" />
                  Capture 3D Preview (PNG)
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MAIN 3-PANE DESKTOP / FULL-VIEWPORT MOBILE WORKSPACE */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* LEFT PANEL (Desktop): Farm Component Library */}
        <aside className="hidden lg:flex flex-col w-72 shrink-0 bg-white border-r border-slate-200 z-10">
          {renderLibraryContent()}
        </aside>

        {/* CENTER: UNOBSTRUCTED 3D VIEWPORT */}
        <section className="flex-1 relative min-w-0 min-h-0">
          <FarmArchitectViewport3D
            ref={viewportRef}
            design={design}
            selectedId={selectedId}
            onSelect={(id) => {
              setSelectedId(id);
              if (id) setRightTab('inspector');
            }}
            onMoveObject={handleMoveObject}
            onDropComponent={addComponentAt}
            simulations={simulations}
            showGrid={showGrid}
            snapToGrid={snapToGrid}
            interactionMode={interactionMode}
            placingType={placingType}
            onPlacedTap={addComponentAt}
          />

          {/* Subtle Mode Banner (Top-Left) only when actively placing or moving */}
          {(placingType || (interactionMode === 'move' && selectedObject)) && (
            <div className="absolute top-3 left-3 z-10 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#15352b] text-white text-xs font-medium shadow-lg">
              {placingType ? (
                <>
                  <span>Tap anywhere on the terrain to place {CATALOG_BY_TYPE[placingType]?.name}</span>
                  <button
                    type="button"
                    onClick={() => setPlacingType(null)}
                    className="p-0.5 rounded hover:bg-white/20"
                    aria-label="Cancel placement"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <>
                  <span>Drag {selectedObject?.label} on the terrain to reposition</span>
                  <button
                    type="button"
                    onClick={() => setInteractionMode('select')}
                    className="px-2 py-0.5 rounded bg-emerald-500 text-slate-950 font-bold text-[11px]"
                  >
                    Done
                  </button>
                </>
              )}
            </div>
          )}

          {/* Non-blocking Notice Toast */}
          {notice && (
            <div className="absolute top-3 right-3 z-20 px-3.5 py-2 rounded-xl bg-[#15352b] text-white text-xs font-medium shadow-lg max-w-xs">
              {notice}
            </div>
          )}

          {/* Mobile Quick Selection Floating Bar */}
          {selectedObject && (
            <div className="lg:hidden absolute top-3 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white/95 border border-slate-300 shadow-lg">
              <span className="text-[11px] font-bold text-slate-900 px-1.5 max-w-[110px] truncate">
                {selectedObject.label}
              </span>
              <button
                type="button"
                onClick={() => setInteractionMode(interactionMode === 'move' ? 'select' : 'move')}
                className={`p-2 rounded-lg text-xs ${interactionMode === 'move' ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-800'}`}
                aria-label="Move object"
              >
                <Move className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleRotateSelected(45)}
                className="p-2 rounded-lg bg-slate-100 text-slate-800"
                aria-label="Rotate object"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setRightTab('inspector');
                  setMobileDrawer('inspector');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-[11px] font-semibold whitespace-nowrap"
              >
                Inspect
              </button>
              <button
                type="button"
                onClick={handleDeleteSelected}
                className="p-2 rounded-lg bg-red-50 text-red-600"
                aria-label="Delete object"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* COLLAPSIBLE BOTTOM DOCK (Camera, Editing Mode & Live Simulations — Zero backdrop-blur over WebGL) */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[96%]">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-t-lg bg-white/95 border border-b-0 border-slate-300 text-[11px] font-semibold text-slate-700 hover:text-slate-950 shadow-sm"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Show Controls
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Hide Controls
                </>
              )}
            </button>

            {!dockCollapsed && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-2 rounded-2xl bg-white/95 border border-slate-300 shadow-lg">
                {/* Camera Presets */}
                <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200">
                  {(
                    [
                      { id: 'perspective', label: '3D' },
                      { id: 'top', label: 'Top' },
                      { id: 'isometric', label: 'Iso' },
                      { id: 'front', label: 'Front' },
                    ] as Array<{ id: CameraPreset; label: string }>
                  ).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => viewportRef.current?.setCameraPreset(cam.id)}
                      className="px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800 rounded-md whitespace-nowrap"
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>

                {/* Interaction & Grid Tools */}
                <div className="flex items-center gap-1 pr-1.5 border-r border-slate-200">
                  <button
                    type="button"
                    onClick={() => setInteractionMode('select')}
                    className={`p-1.5 rounded-md ${interactionMode === 'select' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                    title="Select tool"
                    aria-label="Select tool"
                  >
                    <MousePointer2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setInteractionMode('move')}
                    className={`p-1.5 rounded-md ${interactionMode === 'move' ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                    title="Drag-move selected object"
                    aria-label="Move tool"
                  >
                    <Move className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowGrid((v) => !v)}
                    className={`p-1.5 rounded-md ${showGrid ? 'bg-emerald-100 text-emerald-800' : 'text-slate-500 hover:bg-slate-100'}`}
                    title="Toggle measurement grid"
                    aria-label="Toggle measurement grid"
                  >
                    <Grid3X3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSnapToGrid((v) => !v)}
                    className={`p-1.5 rounded-md ${snapToGrid ? 'bg-emerald-100 text-emerald-800' : 'text-slate-500 hover:bg-slate-100'}`}
                    title="Snap to 1m grid"
                    aria-label="Toggle grid snap"
                  >
                    <Magnet className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Live Simulation Toggles */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleSimulation('water')}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                      simulations.water ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Droplets className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Water</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSimulation('energy')}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                      simulations.energy ? 'bg-amber-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Energy</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSimulation('irrigation')}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                      simulations.irrigation ? 'bg-emerald-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Sprout className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Irrigation</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleSimulation('resourceCycle')}
                    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold whitespace-nowrap ${
                      simulations.resourceCycle ? 'bg-lime-700 text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Recycle className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Cycle</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANEL (Desktop): Properties, Simulation Metrics & AI Advisor */}
        <aside className="hidden lg:flex flex-col w-80 shrink-0 bg-white border-l border-slate-200 z-10">
          {renderInspectorContent()}
        </aside>
      </div>

      {/* MOBILE BOTTOM ACTION BAR (Compact, Touch-Friendly) */}
      <div className="lg:hidden grid grid-cols-4 border-t border-slate-200 bg-white shrink-0 z-20">
        <button
          type="button"
          onClick={() => setMobileDrawer(mobileDrawer === 'library' ? 'none' : 'library')}
          className={`flex flex-col items-center justify-center py-2 text-[11px] font-semibold ${
            mobileDrawer === 'library' ? 'text-emerald-700 bg-emerald-50/70' : 'text-slate-600'
          }`}
        >
          <Layers className="w-4 h-4 mb-0.5" />
          Add Items
        </button>
        <button
          type="button"
          onClick={() => {
            setRightTab('inspector');
            setMobileDrawer(mobileDrawer === 'inspector' && rightTab === 'inspector' ? 'none' : 'inspector');
          }}
          className={`flex flex-col items-center justify-center py-2 text-[11px] font-semibold ${
            mobileDrawer === 'inspector' && rightTab === 'inspector' ? 'text-emerald-700 bg-emerald-50/70' : 'text-slate-600'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4 mb-0.5" />
          Inspector
        </button>
        <button
          type="button"
          onClick={() => {
            setRightTab('simulate');
            setMobileDrawer(mobileDrawer === 'inspector' && rightTab === 'simulate' ? 'none' : 'inspector');
          }}
          className={`flex flex-col items-center justify-center py-2 text-[11px] font-semibold ${
            mobileDrawer === 'inspector' && rightTab === 'simulate' ? 'text-emerald-700 bg-emerald-50/70' : 'text-slate-600'
          }`}
        >
          <Eye className="w-4 h-4 mb-0.5" />
          Simulate
        </button>
        <button
          type="button"
          onClick={() => {
            setRightTab('outline');
            setMobileDrawer(mobileDrawer === 'inspector' && rightTab === 'outline' ? 'none' : 'inspector');
          }}
          className={`flex flex-col items-center justify-center py-2 text-[11px] font-semibold ${
            mobileDrawer === 'inspector' && rightTab === 'outline' ? 'text-emerald-700 bg-emerald-50/70' : 'text-slate-600'
          }`}
        >
          <List className="w-4 h-4 mb-0.5" />
          Zones ({design.objects.length})
        </button>
      </div>

      {/* MOBILE SLIDE-UP DRAWER */}
      {mobileDrawer !== 'none' && (
        <div className="lg:hidden fixed inset-x-0 bottom-14 z-30 h-[62vh] bg-white border-t border-slate-300 shadow-2xl rounded-t-2xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-[#f6faf8]">
            <span className="text-xs font-bold text-[#15352b]">
              {mobileDrawer === 'library' ? 'Farm Component Library' : 'Properties, Simulation & AI Advisor'}
            </span>
            <button
              type="button"
              onClick={() => setMobileDrawer('none')}
              className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-200"
              aria-label="Close drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-hidden">
            {mobileDrawer === 'library' ? renderLibraryContent() : renderInspectorContent()}
          </div>
        </div>
      )}

      {/* MODALS */}
      <AiFarmGeneratorModal
        open={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        language={language}
        onGenerated={handleAiGenerated}
      />

      <WorldTemplatesModal
        open={templatesModalOpen}
        onClose={() => setTemplatesModalOpen(false)}
        onSelectTemplate={handleLoadTemplate}
      />

      <SavedProjectsModal
        open={projectsModalOpen}
        onClose={() => setProjectsModalOpen(false)}
        currentDesignId={design.id}
        onLoadDesign={(loaded) => {
          commitDesign(loaded);
          setSelectedId(loaded.objects[0]?.id ?? null);
          showNotice(`Opened "${loaded.farmName}"`);
          setTimeout(() => viewportRef.current?.setCameraPreset('perspective'), 60);
        }}
        onNotice={showNotice}
      />
    </div>
  );
}
