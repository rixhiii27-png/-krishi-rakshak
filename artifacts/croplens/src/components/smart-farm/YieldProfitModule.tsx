import { useState } from 'react';
import { Link } from 'wouter';
import {
  ArrowUpRight,
  IndianRupee,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Scale,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import type {
  CropObservation,
  ExpenseCategory,
  FarmCrop,
  FarmExpense,
  FarmProfile,
  SoilReport,
  YieldEstimateRecord,
} from '@/lib/smart-farm-types';
import {
  computeFarmEconomics,
  computeYieldEstimate,
} from '@/lib/smart-farm-agronomy';
import { smartFarmClient } from '@/lib/smart-farm-client';
import type { WeatherForecast } from '@/lib/weather-service';
import type { SavedSatelliteObservation } from '@/lib/satellite-firestore';

interface YieldProfitModuleProps {
  mode: 'yield' | 'profit';
  profile: FarmProfile;
  activeCrop: FarmCrop | null;
  soilReports: SoilReport[];
  weather: WeatherForecast | null;
  latestSatellite: SavedSatelliteObservation | null;
  observations: CropObservation[];
  expenses: FarmExpense[];
  yieldEstimates: YieldEstimateRecord[];
  onSaveYieldEstimate: (rec: Omit<YieldEstimateRecord, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  onAddExpense: (exp: Omit<FarmExpense, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  onDeleteExpense: (id: string) => Promise<void>;
}

const EXPENSE_CATEGORIES: Array<{ value: ExpenseCategory; label: string }> = [
  { value: 'seeds', label: 'Seeds & Planting Material' },
  { value: 'fertilizer', label: 'Fertilizers / Manure / Compost' },
  { value: 'irrigation', label: 'Irrigation & Electricity / Diesel' },
  { value: 'labour', label: 'Labour Wages' },
  { value: 'equipment', label: 'Tractor / Equipment Hire' },
  { value: 'transportation', label: 'Transport & Mandi Handling' },
  { value: 'other', label: 'Other Cultivation Costs' },
];

export function YieldProfitModule({
  mode,
  profile,
  activeCrop,
  soilReports,
  weather,
  latestSatellite,
  observations,
  expenses,
  yieldEstimates,
  onSaveYieldEstimate,
  onAddExpense,
  onDeleteExpense,
}: YieldProfitModuleProps) {
  const { t, formatNumber, formatCurrencyINR, formatDate } = useI18n();

  // Yield Estimator state
  const [historicalYield, setHistoricalYield] = useState('');
  const [savingYield, setSavingYield] = useState(false);

  // Profit Analyzer state
  const [mandiPrice, setMandiPrice] = useState('2450');
  const [priceSourceNote, setPriceSourceNote] = useState('Manual reference price (₹/quintal)');
  const [fetchingPrice, setFetchingPrice] = useState(false);

  // Add Expense form
  const [expDate, setExpDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('seeds');
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');

  // Multi-crop Scenario Comparator
  const [altCropBName, setAltCropBName] = useState('Chickpea (Chana)');
  const [altCropBYield, setAltCropBYield] = useState('7.5');
  const [altCropBPrice, setAltCropBPrice] = useState('5600');
  const [altCropBCost, setAltCropBCost] = useState('16000');

  const [altCropCName, setAltCropCName] = useState('Tomato');
  const [altCropCYield, setAltCropCYield] = useState('110');
  const [altCropCPrice, setAltCropCPrice] = useState('1400');
  const [altCropCCost, setAltCropCCost] = useState('58000');

  const fallbackCrop: FarmCrop = activeCrop || {
    id: 'crop_primary',
    userId: profile.userId,
    farmProfileId: profile.id,
    cropName: profile.preferredCrops?.[0] || 'Wheat',
    category: 'Cereals',
    areaAcres: profile.areaAcres || 2,
    sowingDate: new Date().toISOString().split('T')[0],
    durationDays: 120,
    season: 'Current Season',
    status: 'active',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const cropExpenses = expenses.filter((e) => !activeCrop || e.farmCropId === activeCrop.id);
  const cropObs = observations.filter((o) => !activeCrop || o.farmCropId === activeCrop.id);

  const parsedHist = historicalYield.trim() !== '' ? Number(historicalYield) : null;
  const yieldResult = computeYieldEstimate({
    crop: fallbackCrop,
    soilReport: soilReports[0] || null,
    weather,
    latestSatellite,
    observations: cropObs,
    historicalYieldPerAcre: parsedHist && parsedHist > 0 ? parsedHist : null,
  });

  const econ = computeFarmEconomics({
    expenses: cropExpenses,
    areaAcres: fallbackCrop.areaAcres,
    minQuintals: yieldResult.minQuintals,
    likelyQuintals: yieldResult.likelyQuintals,
    maxQuintals: yieldResult.maxQuintals,
    assumedPricePerQuintalInr: Number(mandiPrice) || 0,
  });

  const handleSaveYield = async () => {
    setSavingYield(true);
    try {
      await onSaveYieldEstimate({
        farmCropId: fallbackCrop.id,
        cropName: yieldResult.cropName,
        areaAcres: yieldResult.areaAcres,
        minQuintals: yieldResult.minQuintals,
        likelyQuintals: yieldResult.likelyQuintals,
        maxQuintals: yieldResult.maxQuintals,
        confidence: yieldResult.confidence,
        expectedHarvestWindow: yieldResult.expectedHarvestWindow,
      });
    } finally {
      setSavingYield(false);
    }
  };

  const handleFetchMandiPrice = async () => {
    setFetchingPrice(true);
    try {
      const est = await smartFarmClient.fetchMandiPriceEstimate(
        fallbackCrop.cropName,
        profile.state || 'Karnataka',
        profile.district || '',
      );
      if (est && est.pricePerQuintal > 0) {
        setMandiPrice(String(est.pricePerQuintal));
        setPriceSourceNote(
          `${est.sourceLabel || 'Krishi Marketplace Predictor'}${est.trend ? ` · Trend: ${est.trend}` : ''}`,
        );
      } else {
        setPriceSourceNote('Live predictor unavailable — enter your local mandi rate manually.');
      }
    } finally {
      setFetchingPrice(false);
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    await onAddExpense({
      farmCropId: fallbackCrop.id,
      date: expDate,
      category: expCategory,
      description: expDesc.trim() || expCategory,
      amountInr: Math.round(amt),
    });
    setExpDesc('');
    setExpAmount('');
  };

  if (mode === 'yield') {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
                {t('sf.yield.eyebrow' as never) || 'Module 11 · AI Yield Estimator'}
              </div>
              <h2 className="mt-0.5 text-xl font-bold text-stone-900">
                {fallbackCrop.cropName} — Expected Production Range ({fallbackCrop.areaAcres} Acres)
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                Blends ICAR Indian agronomic benchmarks with your actual soil report, live weather, Sentinel-2 NDVI, and field symptom logs.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveYield}
              disabled={savingYield}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {savingYield ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Snapshot
            </button>
          </div>

          <div className="max-w-sm">
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">
                Optional: Your Previous Season Actual Yield (Quintals / Acre)
              </span>
              <input
                type="number"
                step="0.5"
                min="0"
                value={historicalYield}
                onChange={(e) => setHistoricalYield(e.target.value)}
                placeholder="Leave blank to use ICAR reference only"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>

          {/* Min / Likely / Max Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-stone-200 p-4">
              <div className="text-xs text-stone-500">Conservative Minimum</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-stone-800">
                {formatNumber(yieldResult.minQuintals, { maximumFractionDigits: 1 })} q
              </div>
              <div className="text-xs text-stone-500">Total for {yieldResult.areaAcres} acres</div>
            </div>
            <div className="rounded-xl border border-emerald-600/40 bg-emerald-50/40 p-4">
              <div className="text-xs font-semibold text-emerald-800">Likely Model Estimate</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-emerald-900">
                {formatNumber(yieldResult.likelyQuintals, { maximumFractionDigits: 1 })} q
              </div>
              <div className="text-xs text-emerald-700 tabular-nums">
                {yieldResult.perAcreRangeLabel} · Confidence: <span className="uppercase font-semibold">{yieldResult.confidence}</span>
              </div>
            </div>
            <div className="rounded-xl border border-stone-200 p-4">
              <div className="text-xs text-stone-500">Favorable Upper Range</div>
              <div className="mt-1 text-2xl font-bold tabular-nums text-stone-800">
                {formatNumber(yieldResult.maxQuintals, { maximumFractionDigits: 1 })} q
              </div>
              <div className="text-xs text-stone-500 tabular-nums">
                Harvest Window: {yieldResult.expectedHarvestWindow}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-stone-200 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700 mb-2">
                Factors Used in Calculation
              </h3>
              <ul className="space-y-1.5 text-xs text-stone-700 list-disc pl-4">
                {yieldResult.influencingFactors.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-stone-200 p-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-800 mb-2">
                Missing Inputs Limiting Confidence
              </h3>
              {yieldResult.missingInformation.length === 0 ? (
                <p className="text-xs text-emerald-700 font-medium">
                  All primary soil, weather, satellite, and historical inputs are available.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-stone-700 list-disc pl-4">
                  {yieldResult.missingInformation.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <p className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-600">
            <strong>Estimation Notice:</strong> {yieldResult.disclaimer}
          </p>
        </section>

        {/* Saved Yield Snapshots */}
        {yieldEstimates.length > 0 && (
          <section className="rounded-2xl border border-stone-200 bg-white p-5">
            <h3 className="flex items-center gap-2 text-base font-bold text-stone-900 mb-3">
              <TrendingUp className="h-4 w-4 text-emerald-700" /> Saved Yield Snapshots ({yieldEstimates.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-stone-200 text-xs font-semibold text-stone-500">
                  <tr>
                    <th className="py-2 pr-3">Saved</th>
                    <th className="py-2 pr-3">Crop</th>
                    <th className="py-2 pr-3">Range (Quintals)</th>
                    <th className="py-2 pr-3">Harvest Window</th>
                    <th className="py-2">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {yieldEstimates.slice(0, 8).map((y) => (
                    <tr key={y.id}>
                      <td className="py-2 pr-3 tabular-nums text-stone-600">{formatDate(y.createdAt)}</td>
                      <td className="py-2 pr-3 font-semibold text-stone-900">{y.cropName}</td>
                      <td className="py-2 pr-3 tabular-nums text-stone-800">
                        {y.minQuintals} – <strong>{y.likelyQuintals}</strong> – {y.maxQuintals} q
                      </td>
                      <td className="py-2 pr-3 tabular-nums text-stone-600">{y.expectedHarvestWindow}</td>
                      <td className="py-2 uppercase text-xs font-semibold text-stone-600">{y.confidence}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </div>
    );
  }

  // PROFIT & ECONOMICS ANALYZER (Module 12)
  const area = Math.max(0.1, fallbackCrop.areaAcres || 1);
  const scenBProfit = Math.round(
    (Number(altCropBYield) || 0) * area * (Number(altCropBPrice) || 0) -
      (Number(altCropBCost) || 0) * area,
  );
  const scenCProfit = Math.round(
    (Number(altCropCYield) || 0) * area * (Number(altCropCPrice) || 0) -
      (Number(altCropCCost) || 0) * area,
  );

  return (
    <div className="space-y-6">
      {/* Economics KPI Summary */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.profit.eyebrow' as never) || 'Module 12 · Farm Profit & Economics Analyzer'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              {fallbackCrop.cropName} — Cost, Break-Even &amp; Margin Analysis
            </h2>
          </div>
          <Link
            href="/marketplace"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50"
          >
            Open Krishi Marketplace <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Assumed Selling Price Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block max-w-xs flex-1">
            <span className="text-xs font-semibold text-stone-700">
              Expected Selling Price (₹ / Quintal)
            </span>
            <input
              type="number"
              min="0"
              value={mandiPrice}
              onChange={(e) => {
                setMandiPrice(e.target.value);
                setPriceSourceNote('Farmer entered price (₹/quintal)');
              }}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums font-semibold"
            />
          </label>
          <button
            type="button"
            onClick={handleFetchMandiPrice}
            disabled={fetchingPrice}
            className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-700/30 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
          >
            {fetchingPrice ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Fetch Mandi Price Reference
          </button>
          <span className="text-xs text-stone-500 pb-2">{priceSourceNote}</span>
        </div>

        {/* 4 Financial KPIs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-stone-200 p-4">
            <div className="text-xs text-stone-500">Logged Cultivation Cost</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-stone-900">
              {formatCurrencyINR(econ.totalExpensesInr)}
            </div>
            <div className="text-xs text-stone-500 tabular-nums">
              {cropExpenses.length} expense entries
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 p-4">
            <div className="text-xs text-stone-500">Est. Revenue Range</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-stone-900">
              {formatCurrencyINR(econ.estimatedRevenueLikelyInr)}
            </div>
            <div className="text-xs text-stone-500 tabular-nums">
              {formatCurrencyINR(econ.estimatedRevenueLowInr)} – {formatCurrencyINR(econ.estimatedRevenueHighInr)}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 p-4">
            <div className="text-xs text-stone-500">Est. Net Profit (Likely)</div>
            <div
              className={`mt-1 text-xl font-bold tabular-nums ${
                econ.netProfitLikelyInr >= 0 ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {formatCurrencyINR(econ.netProfitLikelyInr)}
            </div>
            <div className="text-xs text-stone-500 tabular-nums">
              {formatCurrencyINR(econ.profitPerAcreLikelyInr)}/acre · {formatCurrencyINR(econ.profitPerHectareLikelyInr)}/ha
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 p-4">
            <div className="text-xs text-stone-500">Break-Even Price</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-stone-900">
              {formatCurrencyINR(econ.breakEvenPricePerQuintalInr)}/q
            </div>
            <div className="text-xs text-stone-500 tabular-nums">
              At {yieldResult.likelyQuintals} q likely yield
            </div>
          </div>
        </div>
      </section>

      {/* Expense Ledger + Add Expense */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="flex items-center gap-1.5 text-base font-bold text-stone-900 mb-3">
            <Plus className="h-4 w-4 text-emerald-700" /> Record Cultivation Expense
          </h3>
          <form onSubmit={handleCreateExpense} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Date</span>
                <input
                  type="date"
                  required
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Amount (₹) *</span>
                <input
                  type="number"
                  min="1"
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="e.g., 2500"
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Category</span>
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Description</span>
              <input
                type="text"
                value={expDesc}
                onChange={(e) => setExpDesc(e.target.value)}
                placeholder="e.g., Certified seeds 40 kg, tractor ploughing"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <button
              type="submit"
              className="w-full rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              Add Expense
            </button>
          </form>
        </section>

        <section className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="flex items-center gap-1.5 text-base font-bold text-stone-900 mb-3">
            <IndianRupee className="h-4 w-4 text-emerald-700" /> Itemized Expenses ({cropExpenses.length})
          </h3>
          {cropExpenses.length === 0 ? (
            <p className="text-sm text-stone-500">
              No expenses recorded for {fallbackCrop.cropName} yet. Log seed, fertilizer, irrigation, labour, and transport costs to compute accurate break-even pricing.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-stone-200 text-xs font-semibold text-stone-500">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 pr-3 text-right">Amount</th>
                    <th className="py-2 text-right">Del</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {cropExpenses.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 pr-3 tabular-nums text-xs text-stone-600 whitespace-nowrap">
                        {formatDate(e.date)}
                      </td>
                      <td className="py-2.5 pr-3 text-xs capitalize text-stone-600">{e.category}</td>
                      <td className="py-2.5 pr-3 text-stone-900">{e.description}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-stone-900 whitespace-nowrap">
                        {formatCurrencyINR(e.amountInr)}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(e.id)}
                          className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Interactive 3-Crop Scenario Comparator */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="mb-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <Scale className="h-4 w-4 text-emerald-700" />
            Crop Scenario Comparison ({area} Acres)
          </h3>
          <p className="text-xs text-stone-500">
            Compare your active crop estimate side-by-side with alternative seasonal crop scenarios. Estimates are illustrative — market prices fluctuate.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Active Crop */}
          <div className="rounded-xl border border-emerald-600/40 bg-emerald-50/30 p-4 space-y-2">
            <div className="text-xs font-semibold uppercase text-emerald-800">Active Plan</div>
            <div className="text-base font-bold text-stone-900">{fallbackCrop.cropName}</div>
            <div className="text-xs text-stone-600 tabular-nums">
              Likely Yield: {yieldResult.likelyQuintals} q · Rate: {formatCurrencyINR(Number(mandiPrice) || 0)}/q
            </div>
            <div className="border-t border-emerald-200 pt-2">
              <div className="text-xs text-stone-500">Est. Net Margin</div>
              <div className="text-xl font-bold tabular-nums text-emerald-900">
                {formatCurrencyINR(econ.netProfitLikelyInr)}
              </div>
            </div>
          </div>

          {/* Scenario B */}
          <div className="rounded-xl border border-stone-200 p-4 space-y-2">
            <div className="text-xs font-semibold uppercase text-stone-500">Alternative Scenario B</div>
            <input
              type="text"
              value={altCropBName}
              onChange={(e) => setAltCropBName(e.target.value)}
              className="w-full rounded-lg border border-stone-200 px-2.5 py-1 text-sm font-bold text-stone-900"
            />
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              <label>
                <span className="text-[10px] text-stone-500">q/acre</span>
                <input
                  type="number"
                  step="0.5"
                  value={altCropBYield}
                  onChange={(e) => setAltCropBYield(e.target.value)}
                  className="w-full rounded border border-stone-200 px-1.5 py-1 tabular-nums"
                />
              </label>
              <label>
                <span className="text-[10px] text-stone-500">₹/q</span>
                <input
                  type="number"
                  value={altCropBPrice}
                  onChange={(e) => setAltCropBPrice(e.target.value)}
                  className="w-full rounded border border-stone-200 px-1.5 py-1 tabular-nums"
                />
              </label>
              <label>
                <span className="text-[10px] text-stone-500">Cost/ac</span>
                <input
                  type="number"
                  value={altCropBCost}
                  onChange={(e) => setAltCropBCost(e.target.value)}
                  className="w-full rounded border border-stone-200 px-1.5 py-1 tabular-nums"
                />
              </label>
            </div>
            <div className="border-t border-stone-100 pt-2">
              <div className="text-xs text-stone-500">Est. Net Margin ({area} ac)</div>
              <div
                className={`text-xl font-bold tabular-nums ${
                  scenBProfit >= 0 ? 'text-stone-900' : 'text-red-700'
                }`}
              >
                {formatCurrencyINR(scenBProfit)}
              </div>
            </div>
          </div>

          {/* Scenario C */}
          <div className="rounded-xl border border-stone-200 p-4 space-y-2">
            <div className="text-xs font-semibold uppercase text-stone-500">Alternative Scenario C</div>
            <input
              type="text"
              value={altCropCName}
              onChange={(e) => setAltCropCName(e.target.value)}
              className="w-full rounded-lg border border-stone-200 px-2.5 py-1 text-sm font-bold text-stone-900"
            />
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              <label>
                <span className="text-[10px] text-stone-500">q/acre</span>
                <input
                  type="number"
                  step="1"
                  value={altCropCYield}
                  onChange={(e) => setAltCropCYield(e.target.value)}
                  className="w-full rounded border border-stone-200 px-1.5 py-1 tabular-nums"
                />
              </label>
              <label>
                <span className="text-[10px] text-stone-500">₹/q</span>
                <input
                  type="number"
                  value={altCropCPrice}
                  onChange={(e) => setAltCropCPrice(e.target.value)}
                  className="w-full rounded border border-stone-200 px-1.5 py-1 tabular-nums"
                />
              </label>
              <label>
                <span className="text-[10px] text-stone-500">Cost/ac</span>
                <input
                  type="number"
                  value={altCropCCost}
                  onChange={(e) => setAltCropCCost(e.target.value)}
                  className="w-full rounded border border-stone-200 px-1.5 py-1 tabular-nums"
                />
              </label>
            </div>
            <div className="border-t border-stone-100 pt-2">
              <div className="text-xs text-stone-500">Est. Net Margin ({area} ac)</div>
              <div
                className={`text-xl font-bold tabular-nums ${
                  scenCProfit >= 0 ? 'text-stone-900' : 'text-red-700'
                }`}
              >
                {formatCurrencyINR(scenCProfit)}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
