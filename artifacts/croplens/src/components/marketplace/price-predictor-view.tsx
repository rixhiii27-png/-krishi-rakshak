import { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Sparkles,
  AlertCircle,
  Search,
  BarChart3,
  ShieldAlert,
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  Database,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Link } from 'wouter';
import { useI18n } from '@/components/i18n-context';
import { useLocationService } from '@/components/location-context';
import { marketService } from '@/lib/market-service';
import { geminiClient, type ForecastExplanationResponse } from '@/lib/gemini-client';

interface ModelComparisonRow {
  modelName: string;
  mae: number;
  mapePct: number;
  rmse: number;
  selected: boolean;
}

interface PredictionApiResult {
  status: 'ok' | 'insufficient_data';
  message?: string;
  cropId: string;
  cropName: string;
  marketId: string;
  marketName: string;
  district: string;
  state: string;
  unit: string;
  horizonDays: 7 | 15 | 30;
  dataOrigin: 'verified_neon_historical' | 'historical_reference_benchmark';
  dataTransparencyNotice: string;
  trainingPoints: number;
  holdoutPoints: number;
  latestObservedPrice: number;
  predictedEndPrice: number;
  predictedRange: { min: number; max: number };
  trendDirection: 'upward' | 'downward' | 'stable';
  expectedChangePct: number;
  selectedModel: string;
  modelComparison: ModelComparisonRow[];
  influencingFactors: string[];
  historicalSeries: Array<{ date: string; label: string; modalPrice: number; arrivalTonnes: number }>;
  forecastSeries: Array<{
    date: string;
    label: string;
    predictedModalPrice: number;
    lowerBound: number;
    upperBound: number;
  }>;
  disclaimer: string;
  generatedAt: string;
}

interface AutocompleteCrop {
  id: string;
  name: string;
  category: string;
  kannadaName?: string;
}

interface PricePredictorViewProps {
  initialCrop?: string;
  initialMarketId?: string;
  standalonePage?: boolean;
}

const QUICK_CROPS = [
  'Tomato',
  'Onion',
  'Potato',
  'Ragi (Finger Millet)',
  'Rice (Paddy)',
  'Maize (Corn)',
  'Dry Red Chilli',
  'Arecanut (Supari / Adike)',
  'Coffee (Arabica & Robusta)',
  'Coconut (Dry Copra & Tender)',
  'Turmeric (Haldi / Arishina)',
  'Groundnut (Peanut)',
];

export function PricePredictorView({
  initialCrop = 'Tomato',
  initialMarketId = '',
  standalonePage = false,
}: PricePredictorViewProps) {
  const { t, language, formatCurrencyINR } = useI18n();
  const { location } = useLocationService();

  const [cropInput, setCropInput] = useState(initialCrop);
  const [selectedCrop, setSelectedCrop] = useState(initialCrop);
  const [suggestions, setSuggestions] = useState<AutocompleteCrop[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const [horizonDays, setHorizonDays] = useState<7 | 15 | 30>(15);
  const [selectedMarketId, setSelectedMarketId] = useState(initialMarketId);
  const [prediction, setPrediction] = useState<PredictionApiResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [explanation, setExplanation] = useState<ForecastExplanationResponse | null>(null);
  const [explaining, setExplaining] = useState(false);

  useEffect(() => {
    if (initialCrop) {
      setCropInput(initialCrop);
      setSelectedCrop(initialCrop);
    }
  }, [initialCrop]);

  // Nearby APMCs sorted by distance from user's GPS / selected district
  const sortedMandis = useMemo(() => {
    const lat = location?.latitude ?? 13.0238;
    const lng = location?.longitude ?? 77.5529;
    return marketService.getNearbyMarkets(lat, lng, { radiusKm: 2500 }).slice(0, 20);
  }, [location?.latitude, location?.longitude]);

  useEffect(() => {
    if (!selectedMarketId && sortedMandis.length > 0) {
      setSelectedMarketId(sortedMandis[0].marketId);
    }
  }, [sortedMandis, selectedMarketId]);

  // Live crop autocomplete from Universal Crop Catalogue API
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/market/crops?autocomplete=true&limit=10&search=${encodeURIComponent(cropInput.trim())}`,
        );
        if (!res.ok || !active) return;
        const json = await res.json();
        if (active && Array.isArray(json.crops)) {
          setSuggestions(json.crops);
        }
      } catch {
        // ignore transient network errors
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [cropInput]);

  // Fetch statistical price forecast
  const runForecast = async (cropName: string, marketId: string, horizon: 7 | 15 | 30) => {
    setLoading(true);
    setError(null);
    setExplanation(null);
    try {
      const mandi = sortedMandis.find((m) => m.marketId === marketId);
      const res = await fetch('/api/market/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          crop: cropName,
          marketId: mandi?.marketId || marketId,
          district: mandi?.district || location?.district,
          state: mandi?.state || location?.state,
          horizonDays: horizon,
        }),
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `Forecast server returned ${res.status}`);
      }
      const data: PredictionApiResult = await res.json();
      setPrediction(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to compute statistical forecast right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedCrop && selectedMarketId) {
      runForecast(selectedCrop, selectedMarketId, horizonDays);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCrop, selectedMarketId, horizonDays]);

  const handleExplainWithGemini = async () => {
    if (!prediction || prediction.status !== 'ok') return;
    setExplaining(true);
    try {
      const winner = prediction.modelComparison.find((m) => m.selected);
      const res = await geminiClient.explainPriceForecast({
        cropName: prediction.cropName,
        marketName: prediction.marketName,
        district: prediction.district,
        state: prediction.state,
        horizonDays: prediction.horizonDays,
        latestObservedPrice: prediction.latestObservedPrice,
        predictedEndPrice: prediction.predictedEndPrice,
        predictedRange: prediction.predictedRange,
        trendDirection: prediction.trendDirection,
        expectedChangePct: prediction.expectedChangePct,
        selectedModel: prediction.selectedModel,
        dataOrigin: prediction.dataOrigin,
        influencingFactors: prediction.influencingFactors,
        holdoutMapePct: winner?.mapePct,
        language,
      });
      setExplanation(res);
    } catch {
      // Fallback handled cleanly
    } finally {
      setExplaining(false);
    }
  };

  // Merge historical + forecast points for Recharts visualization
  const chartData = useMemo(() => {
    if (!prediction || prediction.status !== 'ok') return [];
    const hist = prediction.historicalSeries.slice(-21).map((h) => ({
      label: h.label,
      date: h.date,
      observed: h.modalPrice,
      predicted: null as number | null,
      bandRange: null as [number, number] | null,
      lowerBound: null as number | null,
      upperBound: null as number | null,
    }));

    // Bridge last observed point cleanly into forecast line
    const lastHist = hist[hist.length - 1];
    if (lastHist) {
      lastHist.predicted = lastHist.observed;
    }

    const fc = prediction.forecastSeries.map((f) => ({
      label: f.label,
      date: f.date,
      observed: null as number | null,
      predicted: f.predictedModalPrice,
      bandRange: [f.lowerBound, f.upperBound] as [number, number],
      lowerBound: f.lowerBound,
      upperBound: f.upperBound,
    }));

    return [...hist, ...fc];
  }, [prediction]);

  const splitLabel = prediction?.historicalSeries?.[prediction.historicalSeries.length - 1]?.label;

  return (
    <div className={standalonePage ? 'mx-auto w-full max-w-6xl space-y-5 px-3 pt-3 pb-20 sm:px-5' : 'space-y-5'}>
      {standalonePage && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE5DD] bg-white p-5">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#176B4D] uppercase">
              {t('predictor.eyebrow')}
            </p>
            <h1 className="mt-0.5 text-2xl font-bold text-[#14261E]">
              {t('predictor.title')}
            </h1>
            <p className="mt-1 text-sm text-[#556B60]">
              {t('predictor.subtitle')}
            </p>
          </div>
          <Link
            href="/marketplace"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] px-4 text-xs font-semibold text-[#14261E] hover:bg-white"
          >
            <ArrowLeft className="h-4 w-4" /> {t('nav.marketplace')}
          </Link>
        </div>
      )}

      {/* Control Bar: Crop Autocomplete + Mandi + Horizon */}
      <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          {/* Crop Search with Autocomplete */}
          <div className="relative md:col-span-5">
            <label className="mb-1 block text-xs font-semibold text-[#395146]">
              {t('predictor.selectCrop')}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5E7469]" />
              <input
                type="text"
                value={cropInput}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => window.setTimeout(() => setShowSuggestions(false), 180)}
                onChange={(e) => setCropInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && cropInput.trim()) {
                    setSelectedCrop(cropInput.trim());
                    setShowSuggestions(false);
                  }
                }}
                placeholder={t('predictor.selectCrop')}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] pr-3 pl-9 text-sm text-[#14261E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
              />
            </div>
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-[#DCE5DD] bg-white shadow-lg">
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={() => {
                      setCropInput(item.name);
                      setSelectedCrop(item.name);
                      setShowSuggestions(false);
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs hover:bg-[#EAF5EF]"
                  >
                    <div>
                      <strong className="block text-[#14261E]">{item.name}</strong>
                      <span className="text-[11px] text-[#5E7469]">
                        {item.category}
                        {item.kannadaName ? ` · ${item.kannadaName}` : ''}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Mandi Selector */}
          <div className="md:col-span-4">
            <label className="mb-1 block text-xs font-semibold text-[#395146]">
              {t('predictor.selectDistrict')}
            </label>
            <select
              value={selectedMarketId}
              onChange={(e) => setSelectedMarketId(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm text-[#14261E]"
            >
              {sortedMandis.map((m) => (
                <option key={m.marketId} value={m.marketId}>
                  {m.marketName} ({m.district}
                  {typeof m.distanceKm === 'number' ? ` · ${Math.round(m.distanceKm)} km` : ''})
                </option>
              ))}
            </select>
          </div>

          {/* Forecast Horizon Selector */}
          <div className="md:col-span-3">
            <label className="mb-1 block text-xs font-semibold text-[#395146]">
              {t('predictor.forecastHorizon')}
            </label>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] p-1">
              {([7, 15, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setHorizonDays(days)}
                  className={`min-h-[34px] rounded-lg text-xs font-semibold transition-colors ${
                    horizonDays === days
                      ? 'bg-[#176B4D] text-white'
                      : 'text-[#2A4237] hover:bg-white'
                  }`}
                >
                  {days === 7 ? t('predictor.days7') : days === 15 ? t('predictor.days15') : t('predictor.days30')}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Quick Karnataka & Indian Crop Shortcuts */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-[#E9EFEA] pt-3 text-xs">
          <span className="font-semibold text-[#5E7469]">{t('predictor.runForecast')}:</span>
          {QUICK_CROPS.map((crop) => (
            <button
              key={crop}
              type="button"
              onClick={() => {
                setCropInput(crop);
                setSelectedCrop(crop);
              }}
              className={`font-medium underline-offset-2 hover:underline ${
                selectedCrop === crop ? 'font-bold text-[#176B4D] underline' : 'text-[#395146]'
              }`}
            >
              {crop.split(' (')[0]}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-[#F2C6B8] bg-[#FFF5F2] p-4 text-sm text-[#992F1A]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <div className="space-y-3 rounded-2xl border border-[#DCE5DD] bg-white p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#176B4D]">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Running walk-forward holdout validation across 3 statistical models...
          </div>
          <div className="h-56 animate-pulse rounded-xl bg-[#F3F6F3]" />
        </div>
      )}

      {!loading && prediction && prediction.status === 'insufficient_data' && (
        <section className="rounded-2xl border border-[#E6DFC8] bg-[#FCFBF6] p-6">
          <div className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#9A5B13]" />
            <div>
              <h3 className="text-base font-bold text-[#14261E]">
                Insufficient Historical Observations
              </h3>
              <p className="mt-1 text-sm text-[#5B4B2A]">{prediction.message}</p>
              <p className="mt-2 text-xs text-[#6B5B3E]">{prediction.disclaimer}</p>
            </div>
          </div>
        </section>
      )}

      {!loading && prediction && prediction.status === 'ok' && (
        <>
          {/* Data Transparency Banner */}
          <div
            className={`flex flex-wrap items-start gap-2.5 rounded-2xl border p-4 text-xs ${
              prediction.dataOrigin === 'verified_neon_historical'
                ? 'border-[#BFE0CE] bg-[#EAF5EF] text-[#144D38]'
                : 'border-[#E6DFC8] bg-[#FCFBF6] text-[#5B4B2A]'
            }`}
          >
            <Database className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="space-y-0.5">
              <strong className="block">
                {prediction.dataOrigin === 'verified_neon_historical'
                  ? 'Verified Neon PostgreSQL Historical Series'
                  : 'Seasonal Historical Reference Benchmark (Live Neon DB history not yet populated)'}
              </strong>
              <span>{prediction.dataTransparencyNotice}</span>
            </div>
          </div>

          {/* 4 Forecast KPI Summary Cards */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
              <span className="text-[11px] font-semibold text-[#5E7469] uppercase">
                {t('predictor.latestPrice')}
              </span>
              <p className="mt-1 text-2xl font-bold text-[#14261E] tabular-nums">
                {formatCurrencyINR(prediction.latestObservedPrice)}
              </p>
              <span className="text-xs text-[#556B60]">{prediction.unit}</span>
            </div>

            <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
              <span className="text-[11px] font-semibold text-[#5E7469] uppercase">
                {t('predictor.predictedPrice')}
              </span>
              <p className="mt-1 text-2xl font-bold text-[#176B4D] tabular-nums">
                {formatCurrencyINR(prediction.predictedEndPrice)}
              </p>
              <span className="text-xs text-[#556B60]">{prediction.selectedModel.split(' ')[0]}</span>
            </div>

            <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
              <span className="text-[11px] font-semibold text-[#5E7469] uppercase">
                {t('predictor.forecastHorizon')}
              </span>
              <p
                className={`mt-1 flex items-center gap-1.5 text-2xl font-bold tabular-nums ${
                  prediction.trendDirection === 'upward'
                    ? 'text-[#176B4D]'
                    : prediction.trendDirection === 'downward'
                    ? 'text-[#B44127]'
                    : 'text-[#6B5B3E]'
                }`}
              >
                {prediction.trendDirection === 'upward' ? (
                  <TrendingUp className="h-5 w-5" />
                ) : prediction.trendDirection === 'downward' ? (
                  <TrendingDown className="h-5 w-5" />
                ) : (
                  <Minus className="h-5 w-5" />
                )}
                <span>
                  {prediction.expectedChangePct >= 0 ? '+' : ''}
                  {prediction.expectedChangePct}%
                </span>
              </p>
              <span className="text-xs text-[#556B60]">
                {prediction.trendDirection === 'upward'
                  ? t('predictor.trendUp')
                  : prediction.trendDirection === 'downward'
                  ? t('predictor.trendDown')
                  : t('predictor.trendStable')}
              </span>
            </div>

            <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
              <span className="text-[11px] font-semibold text-[#5E7469] uppercase">
                {t('predictor.expectedRange')}
              </span>
              <p className="mt-1 text-lg font-bold text-[#14261E] tabular-nums">
                {formatCurrencyINR(prediction.predictedRange.min)} – {formatCurrencyINR(prediction.predictedRange.max)}
              </p>
              <span className="text-xs text-[#556B60]">
                {t('predictor.modelUsed')}
              </span>
            </div>
          </div>

          {/* Historical + Forecast Chart with 80% Uncertainty Interval */}
          <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E9EFEA] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#14261E]">
                  {prediction.cropName} · {prediction.horizonDays}-Day Statistical Price Projection
                </h2>
                <p className="text-xs text-[#556B60]">
                  {prediction.marketName} ({prediction.district}, {prediction.state}) · Solid line = observed, dashed = forecast, shaded = 80% range
                </p>
              </div>
              <span className="text-xs font-semibold text-[#176B4D]">
                Selected: {prediction.selectedModel}
              </span>
            </div>

            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 16, left: 6, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E6EDE7" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#556B60' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#556B60' }}
                    tickFormatter={(v) => `₹${v}`}
                    domain={['auto', 'auto']}
                  />
                  <Tooltip
                    formatter={(value: any, name: string) => {
                      if (Array.isArray(value)) {
                        return [`₹${value[0].toLocaleString('en-IN')} – ₹${value[1].toLocaleString('en-IN')}`, '80% Uncertainty Range'];
                      }
                      return [`₹${Number(value).toLocaleString('en-IN')}`, name];
                    }}
                  />
                  {splitLabel && (
                    <ReferenceLine
                      x={splitLabel}
                      stroke="#9A5B13"
                      strokeDasharray="4 4"
                      label={{ value: 'Today', position: 'top', fill: '#9A5B13', fontSize: 11 }}
                    />
                  )}
                  <Area
                    type="monotone"
                    dataKey="bandRange"
                    fill="#176B4D"
                    fillOpacity={0.14}
                    stroke="none"
                    name="80% Band"
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="observed"
                    stroke="#14261E"
                    strokeWidth={2.5}
                    dot={false}
                    name="Observed Modal"
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="predicted"
                    stroke="#176B4D"
                    strokeWidth={2.5}
                    strokeDasharray="6 4"
                    dot={false}
                    name="Predicted Modal"
                    connectNulls={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Walk-Forward Model Evaluation Table + Influencing Factors */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
              <div className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[#176B4D]" />
                <h3 className="text-sm font-bold text-[#14261E]">
                  Walk-Forward Holdout Validation ({prediction.holdoutPoints}-Day Test Split)
                </h3>
              </div>
              <p className="mt-1 text-xs text-[#556B60]">
                All 3 models are trained on the first {prediction.trainingPoints} days and evaluated out-of-sample. Lowest RMSE wins automatically.
              </p>

              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5ECE6] text-[11px] font-semibold text-[#5E7469] uppercase">
                    <tr>
                      <th className="py-2 pr-2">Model</th>
                      <th className="px-2 py-2 text-right">MAE (₹)</th>
                      <th className="px-2 py-2 text-right">MAPE (%)</th>
                      <th className="pl-2 py-2 text-right">RMSE (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3EF]">
                    {prediction.modelComparison.map((row) => (
                      <tr key={row.modelName} className={row.selected ? 'bg-[#EAF5EF]/70 font-semibold' : ''}>
                        <td className="py-2.5 pr-2 text-[#14261E]">
                          {row.selected && (
                            <CheckCircle2 className="mr-1.5 inline h-3.5 w-3.5 text-[#176B4D]" />
                          )}
                          {row.modelName}
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums">₹{row.mae}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums">{row.mapePct}%</td>
                        <td className="pl-2 py-2.5 text-right tabular-nums">₹{row.rmse}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
              <h3 className="text-sm font-bold text-[#14261E]">
                Measured Market Drivers & Statistical Signals
              </h3>
              <ul className="mt-3 space-y-2 text-xs text-[#395146]">
                {prediction.influencingFactors.map((factor, i) => (
                  <li key={i} className="rounded-xl border border-[#E9EFEA] bg-[#FAFBF9] p-3 leading-relaxed">
                    {factor}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* Gemini Plain-Language Explanation Panel */}
          <section className="rounded-2xl border border-[#176B4D]/30 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 text-base font-bold text-[#14261E]">
                  <Sparkles className="h-4 w-4 text-[#176B4D]" />
                  {t('predictor.aiExplanation')}
                </h3>
                <p className="mt-0.5 text-xs text-[#556B60]">
                  {t('predictor.disclaimer')}
                </p>
              </div>
              <button
                type="button"
                onClick={handleExplainWithGemini}
                disabled={explaining}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#176B4D] px-4 text-xs font-semibold text-white hover:bg-[#12563E] disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {explaining ? t('common.loading') : t('predictor.aiExplanation')}
              </button>
            </div>

            {explanation && (
              <div className="mt-4 space-y-3 border-t border-[#E9EFEA] pt-4 text-sm text-[#14261E]">
                <p className="rounded-xl bg-[#F4FAF6] p-3.5 leading-relaxed font-medium text-[#144D38]">
                  {explanation.plainLanguageSummary}
                </p>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-3.5">
                    <h4 className="text-xs font-bold text-[#14261E] uppercase">Key Drivers</h4>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#395146]">
                      {explanation.keyDrivers.map((k, idx) => (
                        <li key={idx}>{k}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-3.5">
                    <h4 className="text-xs font-bold text-[#14261E] uppercase">
                      Practical Selling Considerations
                    </h4>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#395146]">
                      {explanation.practicalSellingConsiderations.map((tip, idx) => (
                        <li key={idx}>{tip}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <p className="text-xs text-[#556B60]">
                  <strong>Uncertainty & Risk:</strong> {explanation.risksAndUncertainty}
                </p>
                <p className="text-[11px] text-[#6B7E74]">{explanation.disclaimer}</p>
              </div>
            )}
          </section>

          <p className="text-xs text-[#5E7469]">{prediction.disclaimer}</p>
        </>
      )}
    </div>
  );
}
