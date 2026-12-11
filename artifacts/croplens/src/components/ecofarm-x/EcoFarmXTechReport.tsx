import React, { useMemo, useState } from 'react';
import { Download, Printer, ShieldAlert } from 'lucide-react';
import {
  generateTechReportMarkdown,
  PRELIMINARY_BOM,
  TECHNICAL_REPORT_SECTIONS,
} from './ecofarm-spec';

export function EcoFarmXTechReport() {
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');

  const categories = useMemo(() => {
    const uniq = Array.from(new Set(PRELIMINARY_BOM.map((b) => b.category)));
    return ['ALL', ...uniq];
  }, []);

  const filteredBom = useMemo(() => {
    if (selectedCategory === 'ALL') return PRELIMINARY_BOM;
    return PRELIMINARY_BOM.filter((b) => b.category === selectedCategory);
  }, [selectedCategory]);

  const downloadMarkdown = () => {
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
  };

  return (
    <div className="space-y-6">
      {/* Header & Actions */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <div className="text-xs font-mono font-semibold text-teal-700 tracking-wide">
            ENGINEERING SPECIFICATION · REV 1.0 · 14 SECTIONS + PRELIMINARY BOM
          </div>
          <h2 className="text-xl font-bold text-slate-900 mt-1">
            KRISHI ECOFARM X — Technical Design Report
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            Autonomous Renewable-Energy Smart Farm · 24.0 m × 16.0 m Modular Unit · Hybrid
            Root-Zone Drip + EcoRail AquaMotion Overhead System.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={downloadMarkdown}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Download Report (.md)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Print / Save PDF</span>
          </button>
        </div>
      </div>

      {/* Engineering Integrity Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="text-xs text-amber-900 leading-relaxed">
          <span className="font-bold">Conceptual Engineering Notice:</span> All structural spans,
          solar array wattages, LiFePO4 capacities, cistern volumes, pump flow ratings, and BOM
          quantities below are <span className="font-semibold">preliminary engineering assumptions</span>{' '}
          for feasibility and architectural modeling. Perform site-specific geotechnical, wind-load,
          electrical code, and water-quality verification before physical construction. EcoRail
          AquaMotion is never configured for automated pesticide spraying, and drainage sump water
          requires formal quality testing and treatment prior to reuse.
        </div>
      </div>

      {/* 14 Technical Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {TECHNICAL_REPORT_SECTIONS.map((sec) => (
          <section
            key={sec.number}
            className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="font-mono text-xs font-bold text-teal-700 tabular-nums">
                  {sec.number}
                </span>
                <h3 className="text-base font-bold text-slate-900">{sec.title}</h3>
              </div>
              <p className="text-sm text-slate-700 mt-2 leading-relaxed">{sec.summary}</p>
              <ul className="mt-3 space-y-1.5 text-xs text-slate-600 list-disc pl-4 leading-relaxed">
                {sec.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            </div>

            {sec.table && (
              <div className="mt-4 overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200">
                    <tr>
                      {sec.table.headers.map((h) => (
                        <th key={h} className="px-2.5 py-2 font-semibold text-slate-700">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {sec.table.rows.map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`px-2.5 py-1.5 text-slate-700 ${
                              cIdx === 0 ? 'font-mono font-semibold text-slate-900' : 'tabular-nums'
                            }`}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ))}
      </div>

      {/* Preliminary Bill of Materials (BOM) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Preliminary Bill of Materials (BOM)
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              {filteredBom.length} line items shown · Categorized across all 7 electromechanical and
              eco-farm subsystems
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border whitespace-nowrap ${
                  selectedCategory === cat
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {cat === 'ALL' ? `All (${PRELIMINARY_BOM.length})` : cat}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-4 py-3 font-semibold">Code</th>
                <th className="px-4 py-3 font-semibold">Subsystem</th>
                <th className="px-4 py-3 font-semibold">Component</th>
                <th className="px-4 py-3 font-semibold">Preliminary Specification</th>
                <th className="px-4 py-3 font-semibold">Qty</th>
                <th className="px-4 py-3 font-semibold">Material</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredBom.map((item) => (
                <tr key={item.code} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2.5 font-mono font-bold text-teal-800 whitespace-nowrap">
                    {item.code}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{item.category}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{item.item}</td>
                  <td className="px-4 py-2.5 text-slate-700 tabular-nums">{item.specification}</td>
                  <td className="px-4 py-2.5 font-mono text-slate-900 tabular-nums whitespace-nowrap">
                    {item.qty}
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{item.material}</td>
                  <td className="px-4 py-2.5 font-mono text-[11px] text-amber-800 whitespace-nowrap">
                    {item.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
