import React, { useRef, useState } from 'react';
import {
  Box,
  Download,
  FileCode2,
  FileText,
  Info,
  Layers,
  PenTool,
  Printer,
} from 'lucide-react';
import {
  CadExportFormat,
  EcoFarmViewportHandle,
  EcoFarmXViewport3D,
} from './EcoFarmXViewport3D';
import { EcoFarmXDrawings2D } from './EcoFarmXDrawings2D';
import { EcoFarmXTechReport } from './EcoFarmXTechReport';
import { generateTechReportMarkdown } from './ecofarm-spec';
import { SmartEcoFarmSimulator } from '../smart-eco-farm/SmartEcoFarmSimulator';

type StudioTab = 'eco_simulator' | '3d_model' | '2d_drawings' | 'tech_report' | 'exports';

export function EcoFarmXStudio() {
  const [activeTab, setActiveTab] = useState<StudioTab>('eco_simulator');
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const viewportRef = useRef<EcoFarmViewportHandle | null>(null);

  const handleExport3D = async (fmt: CadExportFormat) => {
    if (!viewportRef.current) return;
    await viewportRef.current.exportModel(fmt);
  };

  const handleDownloadReportMd = () => {
    const md = generateTechReportMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'krishi-ecofarm-x-technical-report-and-bom.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1200);
    setExportStatus('Downloaded Technical Report & BOM (.md).');
    window.setTimeout(() => setExportStatus(null), 3000);
  };

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Studio Engineering Header */}
      <header className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 text-xs font-mono font-semibold text-teal-700">
            <span>KRISHI ECOFARM X</span>
            <span className="text-slate-300">·</span>
            <span>2D & 3D AGRICULTURAL ENGINEERING STUDIO</span>
            <span className="text-slate-300">·</span>
            <span className="text-amber-700">CONCEPTUAL MODEL (PRELIMINARY EST.)</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 tracking-tight">
            Autonomous Renewable-Energy Smart Farm — EcoRail AquaMotion
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-1">
            24.0 m × 16.0 m modular unit · 4 raised beds · Hybrid gravity drip + dual-rail overhead
            EcoRail gantry · 2.4 kWp solar catchment canopy · 9-sensor IP65 automation.
          </p>
        </div>

        {/* Clean 4-Tab Navigation */}
        <nav className="flex flex-wrap items-center gap-1.5" aria-label="EcoFarm X workspace tabs">
          {(
            [
              { id: 'eco_simulator', label: '3D Smart Eco-Farm Sim', icon: Layers },
              { id: '3d_model', label: 'EcoRail CAD & 10-Scene', icon: Box },
              { id: '2d_drawings', label: '2D CAD Drawings (A–G)', icon: PenTool },
              { id: 'tech_report', label: 'Technical Report & BOM', icon: FileText },
              { id: 'exports', label: 'Export Center', icon: Download },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 border whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* Export Feedback Strip */}
      {exportStatus && (
        <div className="bg-teal-50 border border-teal-200 text-teal-900 rounded-lg px-4 py-2 text-xs font-medium">
          {exportStatus}
        </div>
      )}

      {/* Tab 0: Realistic Interactive 3D Smart Eco-Farm Simulator */}
      {activeTab === 'eco_simulator' && (
        <div className="rounded-xl overflow-hidden border border-[#95D5B2]/70">
          <SmartEcoFarmSimulator />
        </div>
      )}

      {/* Keep EcoRail 3D Viewport mounted (hidden via CSS when on other tabs) so Exports tab can export the live Three.js mesh instantly without reloading WebGL */}
      <div className={activeTab === '3d_model' ? 'block space-y-4' : 'hidden'}>
        <EcoFarmXViewport3D ref={viewportRef} onExportStatus={setExportStatus} />

        {/* Concise Key Subsystems Quick-Jump Bar beneath the 3D viewport */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-mono font-semibold text-teal-700">
              HYBRID IRRIGATION ARCHITECTURE
            </div>
            <h3 className="text-sm font-bold text-slate-900 mt-1">
              Gravity Drip Primary + EcoRail Secondary
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Primary root-zone drip runs passively from the 2,000 L elevated gravity tank beneath
              straw mulch. EcoRail AquaMotion provides selective targeted misting only — never
              configured for automated chemical pesticide spraying.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-mono font-semibold text-amber-700">
              DUAL EXPLODED CAD ASSEMBLIES
            </div>
            <h3 className="text-sm font-bold text-slate-900 mt-1">
              Inspect 19 Mechanical & Utility Sub-Assemblies
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Use the Explode controls in the dock above to smoothly separate EcoRail AquaMotion (11
              parts) or the Solar-Water Station (8 parts), then click any component to read its
              material and safety spec.
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => viewportRef.current?.setExplodeState('ecorail', 0.9)}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 flex items-center gap-1"
              >
                <Layers className="w-3 h-3" />
                <span>Explode EcoRail</span>
              </button>
              <button
                type="button"
                onClick={() => viewportRef.current?.setExplodeState('solar_water', 0.9)}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 flex items-center gap-1"
              >
                <Layers className="w-3 h-3" />
                <span>Explode Solar-Water</span>
              </button>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-mono font-semibold text-slate-600">
              FAIL-SAFE AUTOMATION & WATER SAFETY
            </div>
            <h3 className="text-sm font-bold text-slate-900 mt-1">
              9-Sensor Loop · E-Stop · Tested Drainage Only
            </h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              IP65 Smart Controller CT-01 ingests soil moisture (×4), soil temp (×2), weather mast,
              level, flow, and pressure sensors with hard-wired Auto/Manual Override, E-Stop, and
              fail-closed NC valves. Drainage sump SW-09 stays isolated pending water-quality testing.
            </p>
          </div>
        </div>
      </div>

      {/* Tab 2: 7 Vector 2D Engineering Drawings (A–G) */}
      {activeTab === '2d_drawings' && <EcoFarmXDrawings2D />}

      {/* Tab 3: Complete 14-Section Technical Report & Preliminary BOM */}
      {activeTab === 'tech_report' && <EcoFarmXTechReport />}

      {/* Tab 4: Honest Browser-Generated Export Center */}
      {activeTab === 'exports' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Real 3D CAD Mesh & Render Exports */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-teal-700 font-mono text-xs font-semibold">
                <Box className="w-4 h-4" />
                <span>REAL 3D CAD MESH & RENDER EXPORTS</span>
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Export Live KRISHI ECOFARM X 3D Assembly
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Generated directly from the active Three.js scene graph with full named sub-assembly
                hierarchy (EcoRail AquaMotion, Solar-Water Station, Crop Beds, Sensors, Controller,
                Compost & Nursery).
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
                {(
                  [
                    { fmt: 'glb', title: 'Binary glTF (.glb)', note: 'Blender / Web / CAD' },
                    { fmt: 'gltf', title: 'JSON glTF (.gltf)', note: 'Inspectable scene' },
                    { fmt: 'obj', title: 'Wavefront (.obj)', note: 'Universal 3D mesh' },
                    { fmt: 'stl', title: 'STL Mesh (.stl)', note: '3D Print / FreeCAD' },
                    { fmt: 'png', title: 'High-Res Render (.png)', note: 'Current 3D viewport' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.fmt}
                    type="button"
                    onClick={() => handleExport3D(item.fmt)}
                    className="p-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-teal-50 hover:border-teal-400 text-left transition-colors"
                  >
                    <div className="text-xs font-bold text-slate-900 flex items-center justify-between">
                      <span>{item.title}</span>
                      <Download className="w-3.5 h-3.5 text-teal-700" />
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{item.note}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* 2D Engineering Drawings & Technical Docs Exports */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <div className="flex items-center gap-2 text-slate-700 font-mono text-xs font-semibold">
                <FileCode2 className="w-4 h-4" />
                <span>2D VECTOR DRAWINGS & DOCUMENTATION EXPORTS</span>
              </div>
              <h3 className="text-base font-bold text-slate-900">
                SVG Blueprints, Print/PDF Sheets & Specification
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Export crisp scalable vector engineering drawings (Drawings A–G) with ISO title
                blocks, or save the full 14-section technical report and preliminary BOM.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('2d_drawings')}
                  className="p-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-left"
                >
                  <div className="text-xs font-bold text-slate-900 flex items-center justify-between">
                    <span>Open 7× Vector Drawings (.svg)</span>
                    <PenTool className="w-3.5 h-3.5 text-slate-700" />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Download DWG-A through DWG-G individually or print PDF
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadReportMd}
                  className="p-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-teal-50 hover:border-teal-400 text-left"
                >
                  <div className="text-xs font-bold text-slate-900 flex items-center justify-between">
                    <span>Technical Report & BOM (.md)</span>
                    <Download className="w-3.5 h-3.5 text-teal-700" />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    14 engineering sections + full categorized BOM table
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('tech_report');
                    window.setTimeout(() => window.print(), 250);
                  }}
                  className="p-3 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-left sm:col-span-2"
                >
                  <div className="text-xs font-bold text-slate-900 flex items-center justify-between">
                    <span>Print / Save Full Report as PDF</span>
                    <Printer className="w-3.5 h-3.5 text-slate-700" />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Uses browser print engine to produce a clean multi-page PDF document
                  </div>
                </button>
              </div>
            </div>
          </div>

          {/* Transparent CAD Kernel Format Honesty Note */}
          <div className="bg-slate-50 border border-slate-300 rounded-xl p-4 flex items-start gap-3">
            <Info className="w-5 h-5 text-slate-700 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 leading-relaxed">
              <span className="font-bold text-slate-900">
                CAD Format Compatibility & Honesty Note (.STEP / .DXF):
              </span>{' '}
              This browser studio genuinely generates standard mesh and vector formats (
              <span className="font-mono font-semibold">.glb, .gltf, .obj, .stl, .png, .svg, .md</span>{' '}
              and print-to-PDF). Exact parametric B-Rep solid formats (<span className="font-mono">.step / .stp</span>)
              and native AutoCAD <span className="font-mono">.dxf</span> require a desktop solid
              modeling kernel (such as FreeCAD/OpenCASCADE or SolidWorks) and are intentionally not
              falsely claimed as direct browser exports. To perform downstream CNC/structural B-Rep
              detailing, import the exported <span className="font-mono">.stl</span> or{' '}
              <span className="font-mono">.obj</span> mesh and <span className="font-mono">.svg</span>{' '}
              orthographic sheets directly into FreeCAD.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
