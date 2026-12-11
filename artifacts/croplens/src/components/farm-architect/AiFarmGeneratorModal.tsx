import { useState } from 'react';
import { Loader2, Sparkles, X, AlertCircle, RotateCcw } from 'lucide-react';
import { requestAiFarmLayout } from './farm-architect-api';
import type { FarmDesign, LandUnit } from './types';

interface AiFarmGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  language: string;
  onGenerated: (design: FarmDesign) => void;
}

const EXAMPLE_PROMPTS = [
  'I have 2 acres in Karnataka. I want vegetable farming, a fish pond, duck farming, solar energy, rainwater harvesting and drip irrigation.',
  'Design a 3 acre circular mulberry-dyke fish-pond and dairy biogas farm in Tamil Nadu with compost bays, coconut border, and soil moisture sensors.',
  'Create a 1.5 acre solar-powered smart greenhouse farm in Maharashtra with hydroponics, vertical leafy greens, solar cold storage, and micro weather station.',
  'Plan a 4 acre integrated rice-fish-duck and mango orchard ecological farm in West Bengal with rainwater reservoir, Azolla beds, and farmhouse.',
];

export function AiFarmGeneratorModal({
  open,
  onClose,
  language,
  onGenerated,
}: AiFarmGeneratorModalProps) {
  const [prompt, setPrompt] = useState(EXAMPLE_PROMPTS[0]);
  const [landArea, setLandArea] = useState('2');
  const [landUnit, setLandUnit] = useState<LandUnit>('acres');
  const [location, setLocation] = useState('Karnataka, India');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleGenerate = async () => {
    const trimmed = prompt.trim();
    if (trimmed.length < 6) {
      setError('Please describe the crops, livestock, ponds, or energy systems you want on your farm.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const parsedArea = Number(landArea);
      const design = await requestAiFarmLayout({
        prompt: trimmed,
        landArea: Number.isFinite(parsedArea) && parsedArea > 0 ? parsedArea : undefined,
        landUnit,
        location: location.trim() || undefined,
        language,
      });
      onGenerated(design);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to generate your 3D farm layout right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-[#f6faf8]">
          <div>
            <h2 className="text-lg font-bold text-[#15352b] flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-emerald-700" />
              Generate My Farm with AI
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Describe your land, climate, crops, ponds, livestock, and energy goals. Gemini designs a validated 3D layout you can edit freely.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors"
            aria-label="Close AI Farm Generator"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Land Area</label>
              <input
                type="number"
                min={0.25}
                max={25}
                step={0.25}
                value={landArea}
                onChange={(e) => setLandArea(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Unit</label>
              <select
                value={landUnit}
                onChange={(e) => setLandUnit(e.target.value as LandUnit)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="acres">Acres</option>
                <option value="hectares">Hectares</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Region / State</label>
              <input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g., Karnataka, Punjab..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Describe Your Ideal Farm
            </label>
            <textarea
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Example: I have 2 acres in Karnataka. I want vegetable farming, a fish pond, duck farming, solar energy, rainwater harvesting and drip irrigation."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 bg-white text-slate-900 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">Quick Starting Briefs</p>
            <div className="grid grid-cols-1 gap-2">
              {EXAMPLE_PROMPTS.map((ex, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setPrompt(ex)}
                  className="text-left text-xs text-slate-700 px-3 py-2 rounded-lg border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 transition-colors"
                >
                  {ex}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-semibold">Generation Failed</p>
                <p className="mt-0.5 text-red-700">{error}</p>
              </div>
              <button
                type="button"
                onClick={handleGenerate}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white border border-red-300 text-red-800 font-semibold hover:bg-red-100 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200 bg-slate-50">
          <span className="text-[11px] text-slate-500">
            Validated structured JSON layout · Safe 3D coordinates · Fully editable
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Designing 3D Farm...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Generate 3D Farm
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
