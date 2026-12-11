import { useState } from 'react';
import { Globe2, CheckCircle2, AlertTriangle, ArrowRight, X, Layers } from 'lucide-react';
import { WORLD_FARMING_TEMPLATES } from './templates';
import type { WorldFarmTemplate } from './types';

interface WorldTemplatesModalProps {
  open: boolean;
  onClose: () => void;
  onSelectTemplate: (template: WorldFarmTemplate) => void;
}

export function WorldTemplatesModal({ open, onClose, onSelectTemplate }: WorldTemplatesModalProps) {
  const [selectedId, setSelectedId] = useState<string>(WORLD_FARMING_TEMPLATES[0].id);

  if (!open) return null;

  const active = WORLD_FARMING_TEMPLATES.find((t) => t.id === selectedId) || WORLD_FARMING_TEMPLATES[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6">
      <div className="w-full max-w-5xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-[#f6faf8]">
          <div>
            <h2 className="text-lg font-bold text-[#15352b] flex items-center gap-2">
              <Globe2 className="w-5 h-5 text-emerald-700" />
              Explore World Farming Models
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Proven global circular and precision agriculture systems — load any model as an editable 3D scene with live resource simulation.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
            aria-label="Close World Farming Models"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Template list */}
          <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-slate-200 overflow-y-auto p-3 space-y-2 bg-slate-50/70 max-h-56 md:max-h-none">
            {WORLD_FARMING_TEMPLATES.map((tpl) => {
              const isSelected = tpl.id === active.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedId(tpl.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                    isSelected
                      ? 'bg-white border-emerald-600 shadow-sm'
                      : 'bg-white/70 border-slate-200 hover:border-slate-300 hover:bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{tpl.name}</span>
                    <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                      {tpl.landArea} {tpl.landUnit}
                    </span>
                  </div>
                  <p className="text-[11px] text-emerald-800 font-medium mt-0.5">{tpl.origin}</p>
                  <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{tpl.tagline}</p>
                </button>
              );
            })}
          </div>

          {/* Educational Detail Panel */}
          <div className="md:col-span-7 overflow-y-auto p-5 space-y-4">
            <div>
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                <span>{active.origin}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {active.landArea} {active.landUnit} ({active.plotWidthM}m × {active.plotDepthM}m)
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{active.objects.length} 3D zones</span>
              </div>
              <h3 className="text-xl font-bold text-[#15352b] mt-1">{active.name}</h3>
              <p className="text-sm text-slate-700 leading-relaxed mt-2">{active.howItWorks}</p>
            </div>

            <div className="p-4 rounded-xl bg-[#f5faf7] border border-emerald-200/80 space-y-2">
              <h4 className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-emerald-700" />
                Circular Resource Synergies
              </h4>
              <ul className="space-y-1.5">
                {active.keySynergies.map((s, idx) => (
                  <li key={idx} className="text-xs text-slate-700 flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <h4 className="text-xs font-bold text-slate-800 mb-1">Environmental Suitability</h4>
                <p className="text-xs text-slate-600 leading-relaxed">{active.environmentalSuitability}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80">
                <h4 className="text-xs font-bold text-amber-900 mb-1 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
                  Practical Limitations
                </h4>
                <ul className="space-y-1">
                  {active.limitations.map((lim, idx) => (
                    <li key={idx} className="text-xs text-amber-950/80 leading-snug">
                      • {lim}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500">
                All zones, dimensions, ponds, and crops remain 100% editable after loading.
              </span>
              <button
                type="button"
                onClick={() => {
                  onSelectTemplate(active);
                  onClose();
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Load Editable 3D Model
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
