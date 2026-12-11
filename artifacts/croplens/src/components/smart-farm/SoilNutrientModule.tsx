import { useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  FileText,
  FlaskConical,
  Leaf,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import type { FarmCrop, FarmProfile, SoilReport } from '@/lib/smart-farm-types';
import { computeCropProgress, evaluateSoilReportICAR } from '@/lib/smart-farm-agronomy';
import { smartFarmClient } from '@/lib/smart-farm-client';

interface SoilNutrientModuleProps {
  profile: FarmProfile;
  activeCrop: FarmCrop | null;
  soilReports: SoilReport[];
  onSaveSoilReport: (input: Omit<SoilReport, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  onDeleteSoilReport: (id: string) => Promise<void>;
}

export function SoilNutrientModule({
  profile,
  activeCrop,
  soilReports,
  onSaveSoilReport,
  onDeleteSoilReport,
}: SoilNutrientModuleProps) {
  const { language, t, formatDate } = useI18n();

  const [sampleDate, setSampleDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [labName, setLabName] = useState('');
  const [soilTexture, setSoilTexture] = useState(profile.soilType || 'Red Loamy Soil');
  const [ph, setPh] = useState('');
  const [ec, setEc] = useState('');
  const [organicCarbon, setOrganicCarbon] = useState('');
  const [nitrogen, setNitrogen] = useState('');
  const [phosphorus, setPhosphorus] = useState('');
  const [potassium, setPotassium] = useState('');
  const [moisturePercent, setMoisturePercent] = useState('');
  const [notes, setNotes] = useState('');

  // Module 6: AI Integrated Nutrient & Soil Analysis
  const [existingApps, setExistingApps] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<Awaited<
    ReturnType<typeof smartFarmClient.analyzeSoilAndNutrients>
  > | null>(null);

  const latestReport = soilReports[0] || null;
  const icarEval = evaluateSoilReportICAR(latestReport);

  const parseOptNum = (val: string): number | undefined => {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : undefined;
  };

  // Optional Soil Health Card text/CSV file import (extracts labeled numbers only if present)
  const handleLabTextFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const extract = (pattern: RegExp) => {
        const m = text.match(pattern);
        return m?.[1] || '';
      };
      const foundPh = extract(/pH\s*[:=,-]?\s*(\d+(?:\.\d+)?)/i);
      const foundEc = extract(/\bEC\s*[:=,-]?\s*(\d+(?:\.\d+)?)/i);
      const foundOc = extract(/(?:OC|Organic\s*Carbon)\s*[:=,-]?\s*(\d+(?:\.\d+)?)/i);
      const foundN = extract(/(?:Nitrogen|\bN\b)\s*[:=,-]?\s*(\d+(?:\.\d+)?)/i);
      const foundP = extract(/(?:Phosphorus|\bP\b)\s*[:=,-]?\s*(\d+(?:\.\d+)?)/i);
      const foundK = extract(/(?:Potassium|\bK\b)\s*[:=,-]?\s*(\d+(?:\.\d+)?)/i);
      if (foundPh) setPh(foundPh);
      if (foundEc) setEc(foundEc);
      if (foundOc) setOrganicCarbon(foundOc);
      if (foundN) setNitrogen(foundN);
      if (foundP) setPhosphorus(foundP);
      if (foundK) setPotassium(foundK);
      setNotes((prev) =>
        `${prev ? `${prev}\n` : ''}Imported text summary from ${file.name}. Verify extracted values against lab card.`.slice(
          0,
          900,
        ),
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSoilReport({
      farmProfileId: profile.id,
      sampleDate,
      labName: labName.trim() || 'Soil Health Card / Farmer Entry',
      ph: parseOptNum(ph),
      ec: parseOptNum(ec),
      organicCarbon: parseOptNum(organicCarbon),
      nitrogen: parseOptNum(nitrogen),
      phosphorus: parseOptNum(phosphorus),
      potassium: parseOptNum(potassium),
      soilTexture,
      moisturePercent: parseOptNum(moisturePercent),
      notes: notes.trim(),
    });
    setPh('');
    setEc('');
    setOrganicCarbon('');
    setNitrogen('');
    setPhosphorus('');
    setPotassium('');
    setMoisturePercent('');
    setNotes('');
  };

  const handleRunNutrientPlanner = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const progress = activeCrop ? computeCropProgress(activeCrop) : null;
      const reportSource = latestReport;
      const res = await smartFarmClient.analyzeSoilAndNutrients({
        cropName: activeCrop?.cropName || profile.preferredCrops?.[0] || 'Field Crop',
        growthStage: progress?.stageLabel || 'Pre-sowing / Vegetative',
        farmingMethod: profile.farmingMethod,
        existingApplications: existingApps.trim() || undefined,
        soilReport: {
          ph: reportSource?.ph ?? null,
          ec: reportSource?.ec ?? null,
          organicCarbon: reportSource?.organicCarbon ?? null,
          nitrogen: reportSource?.nitrogen ?? null,
          phosphorus: reportSource?.phosphorus ?? null,
          potassium: reportSource?.potassium ?? null,
          soilTexture: reportSource?.soilTexture || profile.soilType,
          moisturePercent: reportSource?.moisturePercent ?? null,
          notes: reportSource?.notes || '',
        },
        language,
      });
      setAiResult(res);
    } catch (err: any) {
      setAiError(err?.message || 'Unable to generate Soil & Nutrient guidance right now.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Module 4: Soil Test Entry Form */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.soil.eyebrow' as never) || 'Modules 4 & 6 · Soil Intelligence & Nutrient Planner'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              {t('sf.soil.title' as never) || 'Soil Health Card Entry & ICAR Reference Analysis'}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Enter only the parameters printed on your lab report. Leave untested fields blank — Krishi Rakshak never invents missing soil readings.
            </p>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50">
            <Upload className="h-3.5 w-3.5" />
            Import Lab TXT/CSV
            <input type="file" accept=".txt,.csv" onChange={handleLabTextFile} className="hidden" />
          </label>
        </div>

        <form onSubmit={handleSaveReport} className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Sample Date</span>
              <input
                type="date"
                required
                value={sampleDate}
                onChange={(e) => setSampleDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Lab / KVK Name</span>
              <input
                type="text"
                value={labName}
                onChange={(e) => setLabName(e.target.value)}
                placeholder="e.g., District Soil Lab"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Soil Texture</span>
              <input
                type="text"
                value={soilTexture}
                onChange={(e) => setSoilTexture(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Soil pH (0–14)</span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="14"
                value={ph}
                onChange={(e) => setPh(e.target.value)}
                placeholder="e.g., 6.8"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">EC (dS/m)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={ec}
                onChange={(e) => setEc(e.target.value)}
                placeholder="e.g., 0.45"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Organic Carbon (%)</span>
              <input
                type="number"
                step="0.01"
                min="0"
                value={organicCarbon}
                onChange={(e) => setOrganicCarbon(e.target.value)}
                placeholder="e.g., 0.62"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Nitrogen N (kg/ha)</span>
              <input
                type="number"
                min="0"
                value={nitrogen}
                onChange={(e) => setNitrogen(e.target.value)}
                placeholder="e.g., 260"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Phosphorus P (kg/ha)</span>
              <input
                type="number"
                min="0"
                value={phosphorus}
                onChange={(e) => setPhosphorus(e.target.value)}
                placeholder="e.g., 18"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Potassium K (kg/ha)</span>
              <input
                type="number"
                min="0"
                value={potassium}
                onChange={(e) => setPotassium(e.target.value)}
                placeholder="e.g., 210"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Moisture (%)</span>
              <input
                type="number"
                min="0"
                max="100"
                value={moisturePercent}
                onChange={(e) => setMoisturePercent(e.target.value)}
                placeholder="Optional"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block flex-1">
              <span className="text-xs font-semibold text-stone-700">Lab Notes / Micronutrients (Zinc, Boron, Sulphur)</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional remarks from Soil Health Card"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" /> Save Soil Test
            </button>
          </div>
        </form>
      </section>

      {/* Latest Soil Report ICAR Evaluation Table */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
              <FlaskConical className="h-4 w-4 text-emerald-700" />
              Latest Lab Record &amp; ICAR Band Evaluation
            </h3>
            {latestReport ? (
              <p className="text-xs text-stone-500 tabular-nums">
                Sampled {formatDate(latestReport.sampleDate)} · {latestReport.labName} · {icarEval.measuredCount}/{icarEval.totalParameters} parameters measured
              </p>
            ) : (
              <p className="text-xs text-stone-500">
                No Soil Health Card entered yet. Submit your lab values above to see ICAR classification.
              </p>
            )}
          </div>
          {latestReport && (
            <button
              type="button"
              onClick={() => onDeleteSoilReport(latestReport.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1 text-xs font-medium text-stone-500 hover:border-red-200 hover:text-red-600"
            >
              <Trash2 className="h-3.5 w-3.5" /> Remove Latest
            </button>
          )}
        </div>

        {latestReport && (
          <div className="overflow-x-auto rounded-xl border border-stone-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-stone-50 text-xs font-semibold text-stone-600">
                <tr>
                  <th className="px-3.5 py-2.5">Parameter</th>
                  <th className="px-3.5 py-2.5">Measured Value</th>
                  <th className="px-3.5 py-2.5">ICAR Status</th>
                  <th className="px-3.5 py-2.5">Agronomic Interpretation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {icarEval.metrics.map((m) => (
                  <tr key={m.key}>
                    <td className="px-3.5 py-2.5 font-medium text-stone-900 whitespace-nowrap">{m.label}</td>
                    <td className="px-3.5 py-2.5 tabular-nums font-semibold text-stone-800 whitespace-nowrap">
                      {m.valueDisplay}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold uppercase ${
                          m.status === 'optimal'
                            ? 'text-emerald-700'
                            : m.status === 'not_measured'
                              ? 'text-stone-400'
                              : 'text-amber-700'
                        }`}
                      >
                        {m.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs text-stone-600">{m.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Saved Soil History Strip */}
        {soilReports.length > 1 && (
          <div className="mt-4 border-t border-stone-100 pt-3">
            <div className="text-xs font-semibold text-stone-500 mb-2">
              Previous Soil Tests ({soilReports.length - 1})
            </div>
            <div className="flex flex-wrap gap-2">
              {soilReports.slice(1).map((r) => (
                <div
                  key={r.id}
                  className="inline-flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-1.5 text-xs text-stone-600 tabular-nums"
                >
                  <FileText className="h-3.5 w-3.5 text-stone-400" />
                  <span>{formatDate(r.sampleDate)}</span>
                  <span>· pH {r.ph ?? 'N/A'}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteSoilReport(r.id)}
                    className="text-stone-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Module 6: AI Integrated Nutrient & Organic Fertilizer Planner */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
              <Leaf className="h-4 w-4 text-emerald-700" />
              AI Integrated Nutrient Management (INM) &amp; Organic Plan
            </h3>
            <p className="mt-1 text-xs text-stone-600">
              Generates crop-stage nutrition timing, compost/FYM/green-manure options, and soil conservation steps using only your actual measured soil readings.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block flex-1">
            <span className="text-xs font-semibold text-stone-700">
              Fertilizers / Manure Already Applied This Season (Optional)
            </span>
            <input
              type="text"
              value={existingApps}
              onChange={(e) => setExistingApps(e.target.value)}
              placeholder="e.g., 2 trolleys FYM at ploughing, basal neem cake"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </label>
          <button
            type="button"
            onClick={handleRunNutrientPlanner}
            disabled={aiLoading}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {aiLoading ? 'Analyzing Soil & Nutrients...' : 'Generate Nutrient & Organic Plan'}
          </button>
        </div>

        {aiError && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}

        {aiResult?.analysis && (
          <div className="space-y-4 border-t border-stone-200 pt-4">
            <div className="text-xs text-stone-500">
              Based on {aiResult.measuredCount} measured parameter(s)
              {aiResult.missingParameters.length > 0
                ? ` · Not measured: ${aiResult.missingParameters.join(', ')}`
                : ''}
            </div>
            <p className="text-sm text-stone-800 leading-relaxed">
              {aiResult.analysis.soilConditionExplanation}
            </p>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                  Stage-Based Application Timing
                </h4>
                <ul className="space-y-1 text-xs text-stone-700 list-disc pl-4">
                  {(aiResult.analysis.applicationTimingGuidance || []).map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 mb-1.5">
                  Organic Manure, Compost &amp; Bio-Fertilizers
                </h4>
                <ul className="space-y-1 text-xs text-stone-700 list-disc pl-4">
                  {(aiResult.analysis.organicAndCompostPlan || []).map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                  Crop Suitability &amp; Nutrient Indicators
                </h4>
                <ul className="space-y-1 text-xs text-stone-700 list-disc pl-4">
                  {[
                    ...(aiResult.analysis.nutrientIndicators || []),
                    ...(aiResult.analysis.cropSuitabilityConsiderations || []),
                  ].map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-1.5">
                  Soil Conservation Practices
                </h4>
                <ul className="space-y-1 text-xs text-stone-700 list-disc pl-4">
                  {(aiResult.analysis.soilImprovementAndConservation || []).map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
            </div>

            {aiResult.analysis.missingParametersWarning && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <strong>Missing Soil Data Note:</strong> {aiResult.analysis.missingParametersWarning}
              </p>
            )}
            <p className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-600">
              <strong>KVK Verification Safety Note:</strong> {aiResult.analysis.expertVerificationNote}
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
