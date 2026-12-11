import { useState, useEffect, useRef, type FormEvent } from 'react';
import {
  Sparkles,
  Scale,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Volume2,
  Square,
  Send,
  ShieldAlert,
  RotateCcw,
  Building2,
  History,
  Award,
  Lightbulb,
  Database,
  Loader2,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useLocationService } from '@/components/location-context';
import { useFirebaseAuth } from '@/components/firebase-auth-context';
import { geminiClient, type MarketplaceAssistantResponse } from '@/lib/gemini-client';
import type { PriceRecord } from '@/lib/market-types';
import type { MarketplaceProduct } from '@/lib/marketplace-firestore';
import type { CatalogueCropItem } from './crop-catalogue-browser';
import { speakText, stopSpeaking } from '@/lib/voice';

interface AiPriceAssistantProps {
  selectedCrop: string;
  priceRecords: PriceRecord[];
  products: MarketplaceProduct[];
}

const UNITS = [
  { value: 'quintal', label: '₹ / quintal (100 kg)' },
  { value: 'kg', label: '₹ / kg' },
  { value: 'tonne', label: '₹ / tonne (1,000 kg)' },
  { value: 'crate', label: '₹ / crate (~25 kg)' },
  { value: 'bag', label: '₹ / bag (~50 kg)' },
  { value: 'dozen', label: '₹ / dozen' },
  { value: 'bundle', label: '₹ / bundle' },
] as const;

const QUALITIES = ['Export Quality', 'Grade A', 'Grade B', 'Grade C'] as const;

const SUGGESTED_MANDIS = [
  'Kolar APMC (Asia Tomato Terminal)',
  'Yeshwanthpur APMC Mega Market',
  'Mandya APMC Yard',
  'Mysuru Bandipalya APMC',
  'Hubballi-Dharwad APMC Amaragol',
  'Shivamogga APMC Yard',
  'Kalaburagi APMC Pulse Terminal',
  'Tumakuru APMC (Coconut Capital)',
  'Hassan APMC',
  'Belagavi APMC Market',
  'Lasalgaon APMC (Nashik)',
  'Pune Gultekdi APMC Yard',
  'Guntur APMC Yard',
  'Delhi Azadpur APMC',
];

export function AiPriceAssistant({
  selectedCrop,
  priceRecords,
  products,
}: AiPriceAssistantProps) {
  const { t, language } = useI18n();
  const { location } = useLocationService();
  const { activeRole } = useFirebaseAuth();

  // Required & Optional Inputs
  const [cropName, setCropName] = useState(selectedCrop || 'Tomato');
  const [quotedPrice, setQuotedPrice] = useState('1850');
  const [unit, setUnit] = useState<string>('quintal');
  const [quality, setQuality] = useState<string>('Grade A');
  const [district, setDistrict] = useState(location?.district || 'Kolar');
  const [stateName, setStateName] = useState(location?.state || 'Karnataka');
  const [mandi, setMandi] = useState('');
  const [question, setQuestion] = useState('');

  // Catalogue autocomplete for Crop Name
  const [cropSuggestions, setCropSuggestions] = useState<CatalogueCropItem[]>([]);
  const [showCropDropdown, setShowCropDropdown] = useState(false);

  // Submission & Report state
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [apiError, setApiError] = useState('');
  const [result, setResult] = useState<MarketplaceAssistantResponse | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const inFlightRef = useRef(false);

  // Sync crop when user clicks "Ask AI" from the Crop Catalogue tab
  useEffect(() => {
    if (selectedCrop && selectedCrop.trim()) {
      setCropName(selectedCrop);
    }
  }, [selectedCrop]);

  // Sync location when GPS / district changes (only if user hasn't typed custom values)
  useEffect(() => {
    if (location?.district) setDistrict(location.district);
    if (location?.state) setStateName(location.state);
  }, [location?.district, location?.state]);

  // Live Universal Crop Catalogue autocomplete
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ autocomplete: 'true', limit: '8' });
        if (cropName.trim()) params.set('search', cropName.trim());
        const res = await fetch(`/api/market/crops?${params.toString()}`);
        if (!res.ok || !active) return;
        const json = await res.json();
        if (active && Array.isArray(json.crops)) {
          setCropSuggestions(json.crops);
        }
      } catch {
        // non-blocking
      }
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [cropName]);

  const mandiOptions = Array.from(
    new Set([
      ...priceRecords.map((p) => p.marketName).filter(Boolean),
      ...SUGGESTED_MANDIS,
    ]),
  );

  const quickQuestions = [
    `Should I sell locally in ${district || 'my district'} or transport to a larger APMC terminal?`,
    `How much price difference should I expect between Grade A and Grade B for ${cropName || 'this crop'}?`,
    `What payment and weighment terms should I confirm before closing this deal?`,
  ];

  const runAnalysis = async (overrideQuestion?: string) => {
    if (inFlightRef.current) return;

    const cleanCrop = cropName.trim();
    const numericPrice = Number(quotedPrice);
    const cleanDistrict = district.trim();
    const cleanState = stateName.trim();
    const cleanMandi = mandi.trim();
    const cleanQuestion = (overrideQuestion !== undefined ? overrideQuestion : question).trim();

    // Client-side validation
    if (cleanCrop.length < 2) {
      setValidationError('Please enter or select a valid crop name (at least 2 characters).');
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
      setValidationError('Please enter a valid quoted price greater than ₹0.');
      return;
    }
    if (!cleanDistrict) {
      setValidationError('Please enter your district for accurate market comparison.');
      return;
    }
    if (!cleanState) {
      setValidationError('Please enter your state for accurate market comparison.');
      return;
    }

    setValidationError('');
    setApiError('');
    setLoading(true);
    inFlightRef.current = true;
    stopSpeaking();
    setSpeaking(false);

    try {
      const response = await geminiClient.askMarketplaceAssistant({
        cropName: cleanCrop,
        quotedPrice: numericPrice,
        unit,
        quality,
        district: cleanDistrict,
        state: cleanState,
        mandi: cleanMandi || undefined,
        question: cleanQuestion || undefined,
        userRole: activeRole,
        language,
        listingsSummary: products.slice(0, 6).map((p) => ({
          name: p.name,
          pricePerUnit: p.pricePerUnit,
          unit: p.unit,
          district: p.district,
          qualityGrade: p.qualityGrade,
        })),
      });
      setResult(response);
    } catch (err: any) {
      setApiError(
        err?.message ||
          'Unable to complete AI price analysis right now. Please check your connection and try again.',
      );
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runAnalysis();
  };

  const toggleSpeak = () => {
    if (!result) return;
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
      return;
    }
    const text = [
      result.quotedPriceAnalysis.summary,
      result.availableMandiComparison.comparisonSummary,
      result.historicalPriceContext.summary,
      ...result.sellingSuggestions,
      result.dataSourceAndLastUpdated.disclaimer,
    ].join('. ');
    const started = speakText(text, language, {
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    });
    if (!started) setSpeaking(false);
  };

  const verdictBadge = (v: MarketplaceAssistantResponse['priceVerdict']) => {
    if (v === 'competitive') {
      return {
        text: t('mkt.verdictCompetitive'),
        cls: 'text-[#176B4D] bg-[#EAF5EF] border-[#BFE0CE]',
      };
    }
    if (v === 'below_benchmark') {
      return {
        text: t('mkt.verdictBelow'),
        cls: 'text-[#9A5B13] bg-[#FDF6E9] border-[#F0D6A8]',
      };
    }
    if (v === 'above_benchmark') {
      return {
        text: t('mkt.verdictAbove'),
        cls: 'text-[#1D4E89] bg-[#EEF4FB] border-[#C5DAF2]',
      };
    }
    return {
      text: t('mkt.verdictInsufficient'),
      cls: 'text-[#4B5E54] bg-[#F3F5F3] border-[#DCE5DD]',
    };
  };

  const formatTimestamp = (iso: string) => {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return new Intl.DateTimeFormat('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(d);
    } catch {
      return iso;
    }
  };

  return (
    <div className="space-y-5">
      {/* Input Form Card */}
      <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EDF2EE] pb-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#176B4D] uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              KRISHI RAKSHAK · GEMINI PRICE INTELLIGENCE
            </p>
            <h2 className="mt-1 text-xl font-bold text-[#14261E]">
              {t('mkt.aiAssistantTitle')}
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-[#556B60]">
              Enter your crop, quoted price, quality, and location to evaluate offers against available mandi data, historical context, quality factors, and transport economics.
            </p>
          </div>
          <span className="rounded-lg border border-[#DCE5DD] bg-[#F7F5ED] px-2.5 py-1 text-xs font-semibold text-[#2A4237]">
            {activeRole === 'farmer'
              ? t('mkt.roleFarmer')
              : activeRole === 'wholesaler'
              ? t('mkt.roleWholesaler')
              : t('mkt.roleBuyer')}
          </span>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          {/* Row 1: Crop Name, Quoted Price, Measurement Unit, Crop Quality */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Crop Name *
              </label>
              <input
                type="text"
                required
                value={cropName}
                onFocus={() => setShowCropDropdown(true)}
                onBlur={() => window.setTimeout(() => setShowCropDropdown(false), 180)}
                onChange={(e) => {
                  setCropName(e.target.value);
                  setShowCropDropdown(true);
                  setValidationError('');
                }}
                placeholder="Tomato, Ragi, Arecanut, Onion..."
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm text-[#14261E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
              />
              {showCropDropdown && cropSuggestions.length > 0 && (
                <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-[#DCE5DD] bg-white shadow-lg">
                  {cropSuggestions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={() => {
                        setCropName(item.name);
                        if (item.defaultUnit && UNITS.some((u) => u.value === item.defaultUnit)) {
                          setUnit(item.defaultUnit);
                        }
                        setShowCropDropdown(false);
                        setValidationError('');
                      }}
                      className="block w-full border-b border-[#F1F5F2] px-3 py-2 text-left text-xs last:border-b-0 hover:bg-[#EAF5EF]"
                    >
                      <strong className="block text-[#14261E]">{item.name}</strong>
                      <span className="text-[11px] text-[#5E7469]">
                        {item.category}
                        {item.kannadaName ? ` · ${item.kannadaName}` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Quoted Price (₹) *
              </label>
              <input
                type="number"
                required
                min="1"
                step="any"
                value={quotedPrice}
                onChange={(e) => {
                  setQuotedPrice(e.target.value);
                  setValidationError('');
                }}
                placeholder="e.g. 1850"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm text-[#14261E] tabular-nums focus:border-[#176B4D] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Measurement Unit *
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm text-[#14261E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
              >
                {UNITS.map((u) => (
                  <option key={u.value} value={u.value}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Crop Quality *
              </label>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm text-[#14261E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
              >
                {QUALITIES.map((q) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: District, State, Mandi / Market */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                District *
              </label>
              <input
                type="text"
                required
                value={district}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  setValidationError('');
                }}
                placeholder="e.g. Kolar, Mandya, Nashik"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm text-[#14261E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                State *
              </label>
              <input
                type="text"
                required
                value={stateName}
                onChange={(e) => {
                  setStateName(e.target.value);
                  setValidationError('');
                }}
                placeholder="e.g. Karnataka, Maharashtra"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm text-[#14261E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Mandi or Market (Optional)
              </label>
              <input
                type="text"
                list="krishi-mandi-suggestions"
                value={mandi}
                onChange={(e) => setMandi(e.target.value)}
                placeholder="e.g. Kolar APMC, Yeshwanthpur APMC"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm text-[#14261E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
              />
              <datalist id="krishi-mandi-suggestions">
                {mandiOptions.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
          </div>

          {/* Row 3: Optional Farmer Question */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#395146]">
              Specific Question (Optional — leave blank for full standard price analysis)
            </label>
            <textarea
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g. A local trader offered ₹1,850/quintal at farm gate. Should I sell now or transport 45 km to Kolar APMC?"
              className="w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] p-3 text-sm text-[#14261E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
            />
          </div>

          {validationError && (
            <div className="flex items-start gap-2 rounded-xl border border-[#F2C6B8] bg-[#FFF5F2] p-3 text-xs font-medium text-[#992F1A]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Quick prompts + Submit */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap gap-1.5">
              {quickQuestions.map((qp, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setQuestion(qp);
                    runAnalysis(qp);
                  }}
                  className="rounded-lg border border-[#DCE5DD] bg-[#F7F5ED] px-2.5 py-1.5 text-left text-xs font-medium text-[#2A4237] transition-colors hover:border-[#176B4D] hover:bg-white disabled:opacity-50"
                >
                  {qp.length > 64 ? `${qp.slice(0, 64)}…` : qp}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#176B4D] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#12563E] disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t('mkt.aiAnalyzing')}</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>Analyze with AI</span>
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {/* Real API / Network Error Box */}
      {apiError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F2C6B8] bg-[#FFF5F2] p-4 text-sm text-[#992F1A]">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{apiError}</span>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => runAnalysis()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#D98B75] bg-white px-3.5 text-xs font-semibold text-[#992F1A] hover:bg-[#FFF5F2]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Retry Analysis
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <section className="space-y-3 rounded-2xl border border-[#DCE5DD] bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#176B4D]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>
              Checking available mandi data for {cropName} in {district}, {stateName} and generating structured AI analysis...
            </span>
          </div>
          <div className="h-20 w-full animate-pulse rounded-xl bg-[#F3F6F3]" />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="h-28 animate-pulse rounded-xl bg-[#F3F6F3]" />
            <div className="h-28 animate-pulse rounded-xl bg-[#F3F6F3]" />
          </div>
        </section>
      )}

      {/* 7-Section Structured AI Price Report */}
      {result && !loading && (
        <section className="space-y-4 rounded-2xl border border-[#DCE5DD] bg-white p-5 shadow-xs">
          {/* Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E9EFEA] pb-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                  verdictBadge(result.quotedPriceAnalysis.verdict).cls
                }`}
              >
                <Scale className="h-3.5 w-3.5" />
                {verdictBadge(result.quotedPriceAnalysis.verdict).text}
              </span>
              <span className="text-xs font-semibold text-[#14261E] tabular-nums">
                {result.analyzedInput.cropName} · ₹
                {result.analyzedInput.quotedPrice.toLocaleString('en-IN')}/
                {result.analyzedInput.unit} · {result.analyzedInput.quality}
              </span>
              <span className="text-xs text-[#5E7469]">
                {result.analyzedInput.mandi
                  ? `${result.analyzedInput.mandi}, `
                  : ''}
                {result.analyzedInput.district}, {result.analyzedInput.state}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleSpeak}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#DCE5DD] bg-[#F7F5ED] px-3 text-xs font-semibold text-[#1B3328] hover:bg-white"
              >
                {speaking ? <Square className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {t('mkt.aiListen')}
              </button>
              <button
                type="button"
                onClick={() => runAnalysis()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#176B4D] bg-white px-3 text-xs font-semibold text-[#176B4D] hover:bg-[#EAF5EF]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Re-analyze
              </button>
            </div>
          </div>

          {/* SECTION 1: Quoted Price Analysis */}
          <div className="rounded-xl border border-[#D4E6DC] bg-[#F4FAF6] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#176B4D] uppercase">
                <Scale className="h-4 w-4" />
                1. Quoted Price Analysis (AI Explanation)
              </h3>
              {result.quotedPriceAnalysis.normalizedPerQuintalInr !== null && (
                <span className="text-xs font-semibold text-[#144D38] tabular-nums">
                  ≈ ₹{result.quotedPriceAnalysis.normalizedPerQuintalInr.toLocaleString('en-IN')} / quintal equivalent
                </span>
              )}
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[#14261E]">
              {result.quotedPriceAnalysis.summary}
            </p>
          </div>

          {/* SECTION 2: Available Mandi Comparison (Verified Data vs Historical Reference clearly labelled) */}
          <div className="rounded-xl border border-[#DCE5DD] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#14261E] uppercase">
                <Building2 className="h-4 w-4 text-[#176B4D]" />
                2. Available Mandi Comparison
              </h3>
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  result.availableMandiComparison.verifiedLiveAvailable
                    ? 'bg-[#EAF5EF] text-[#144D38]'
                    : 'bg-[#FDF6E9] text-[#8A5A14]'
                }`}
              >
                {result.availableMandiComparison.verifiedLiveAvailable
                  ? 'Verified Live AGMARKNET Data'
                  : 'Live Mandi Data Not Confirmed · Reference Only'}
              </span>
            </div>

            <p className="mt-2 text-sm leading-relaxed text-[#395146]">
              {result.availableMandiComparison.comparisonSummary}
            </p>

            {result.availableMandiComparison.records.length > 0 ? (
              <div className="mt-3 overflow-x-auto rounded-lg border border-[#E9EFEA]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAFBF9] text-[11px] font-semibold text-[#5E7469] uppercase">
                    <tr>
                      <th className="px-3 py-2">Mandi / District</th>
                      <th className="px-3 py-2 text-right">Min</th>
                      <th className="px-3 py-2 text-right">Modal</th>
                      <th className="px-3 py-2 text-right">Max</th>
                      <th className="px-3 py-2 text-right">Type / Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF2EE]">
                    {result.availableMandiComparison.records.map((rec, i) => (
                      <tr key={`${rec.marketName}-${i}`}>
                        <td className="px-3 py-2">
                          <strong className="block text-[#14261E]">{rec.marketName}</strong>
                          <span className="text-[11px] text-[#5E7469]">
                            {rec.district}, {rec.state} · {rec.variety}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-[#395146]">
                          ₹{rec.minimumPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-[#176B4D]">
                          ₹{rec.modalPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-[#395146]">
                          ₹{rec.maximumPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-2 text-right text-[11px] text-[#5E7469]">
                          {rec.date}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="mt-2.5 rounded-lg border border-[#E6DFC8] bg-[#FCFBF6] p-3 text-xs text-[#5B4B2A]">
                No verified live or stored historical mandi records were found for "{result.analyzedInput.cropName}". Please verify today&apos;s spot auction rate directly with your nearest APMC yard or e-NAM portal.
              </p>
            )}
          </div>

          {/* SECTION 3: Historical Price Context */}
          <div className="rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#2A4237] uppercase">
              <History className="h-4 w-4 text-[#176B4D]" />
              3. Historical Price Context
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-[#2A4237]">
              {result.historicalPriceContext.summary}
            </p>
            {result.historicalPriceContext.seasonalFactors.length > 0 && (
              <ul className="mt-2.5 space-y-1.5 text-xs text-[#395146]">
                {result.historicalPriceContext.seasonalFactors.map((item, i) => (
                  <li key={i}>• {item}</li>
                ))}
              </ul>
            )}
          </div>

          {/* SECTIONS 4 & 5: Quality Considerations & Transportation Considerations */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-[#E5ECE6] bg-white p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#2A4237] uppercase">
                <Award className="h-4 w-4 text-[#176B4D]" />
                4. Quality Considerations (AI Advisory)
              </h3>
              <ul className="mt-2.5 space-y-2 text-sm text-[#395146]">
                {result.qualityConsiderations.map((item, i) => (
                  <li key={i} className="leading-snug">
                    • {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-[#E5ECE6] bg-white p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#2A4237] uppercase">
                <Truck className="h-4 w-4 text-[#176B4D]" />
                5. Transportation Considerations (AI Advisory)
              </h3>
              <ul className="mt-2.5 space-y-2 text-sm text-[#395146]">
                {result.transportationConsiderations.map((item, i) => (
                  <li key={i} className="leading-snug">
                    • {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* SECTION 6: Selling Suggestions */}
          <div className="rounded-xl border border-[#E6DFC8] bg-[#FCFBF6] p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#8A5A14] uppercase">
              <Lightbulb className="h-4 w-4" />
              6. Selling Suggestions (AI Advisory)
            </h3>
            <ul className="mt-2.5 space-y-2 text-sm text-[#3A2E1A]">
              {result.sellingSuggestions.map((tip, i) => (
                <li key={i} className="flex items-start gap-2 leading-snug">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#176B4D]" />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* SECTION 7: Data Source and Last Updated */}
          <div className="rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] p-4 text-xs text-[#395146]">
            <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-[#14261E] uppercase">
              <Database className="h-3.5 w-3.5 text-[#176B4D]" />
              7. Data Source and Last Updated
            </h3>
            <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              <p>
                <strong>Market Data Source:</strong> {result.dataSourceAndLastUpdated.source}
              </p>
              <p>
                <strong>Last Updated:</strong>{' '}
                {formatTimestamp(result.dataSourceAndLastUpdated.lastUpdated)}
              </p>
            </div>
            <div className="mt-2.5 flex items-start gap-2 border-t border-[#E6DFC8] pt-2.5 text-[#5B4B2A]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#9A6B22]" />
              <span>{result.dataSourceAndLastUpdated.disclaimer}</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
