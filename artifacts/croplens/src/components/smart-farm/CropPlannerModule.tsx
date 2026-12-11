import { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  IndianRupee,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Sprout,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useLocationService } from '@/components/location-context';
import {
  searchCropsKnowledge,
  type SearchMatchSummary,
} from '@/lib/crop-knowledge-client';
import { smartFarmClient } from '@/lib/smart-farm-client';
import type { CropRecommendationItem, FarmProfile } from '@/lib/smart-farm-types';

interface CropPlannerModuleProps {
  profile: FarmProfile;
  onAddCropToFarm: (crop: {
    cropName: string;
    scientificName?: string;
    category?: string;
    season?: string;
    durationDays?: number;
  }) => Promise<void>;
}

const SEASONS = ['Kharif (Monsoon)', 'Rabi (Winter)', 'Zaid (Summer)', 'Perennial / Year-Round'];
const CATEGORIES = [
  'all',
  'Cereals & Grains',
  'Pulses & Legumes',
  'Vegetables',
  'Fruits & Nuts',
  'Oilseeds',
  'Spices & Condiments',
  'Commercial & Plantation',
];

export function CropPlannerModule({ profile, onAddCropToFarm }: CropPlannerModuleProps) {
  const { language, t, formatCurrencyINR } = useI18n();
  const { location, weather } = useLocationService();

  // AI Recommendation controls
  const [season, setSeason] = useState(SEASONS[0]);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [preferences, setPreferences] = useState((profile.preferredCrops || []).join(', '));
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<CropRecommendationItem[]>([]);
  const [cautionNote, setCautionNote] = useState<string>('');

  // Offline 25,250+ Crop Knowledge Library search
  const [searchQuery, setSearchQuery] = useState('');
  const [catalogCategory, setCatalogCategory] = useState('all');
  const [catalogResults, setCatalogResults] = useState<SearchMatchSummary[]>([]);
  const [catalogTotal, setCatalogTotal] = useState(0);
  const [addedName, setAddedName] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      void searchCropsKnowledge({
        q: searchQuery,
        category: catalogCategory,
        language,
        onlyCrops: true,
        limit: 12,
      }).then((res) => {
        if (!active) return;
        setCatalogResults(res.results);
        setCatalogTotal(res.total);
      });
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [searchQuery, catalogCategory, language]);

  const handleFetchRecommendations = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const rainfall3d = weather?.days
        ? weather.days.slice(0, 7).reduce((acc, d) => acc + (d.rainfall || 0), 0)
        : undefined;
      const res = await smartFarmClient.getCropRecommendations({
        location: profile.locationName || location?.placeName || '',
        state: profile.state || location?.state || 'Karnataka',
        district: profile.district || location?.district || '',
        soilType: profile.soilType,
        waterAvailability: profile.waterAvailability,
        season,
        rainfallMm: rainfall3d,
        temperatureC: weather?.current?.temperature,
        farmingMethod: profile.farmingMethod,
        preferences: preferences.trim() || undefined,
        categoryFilter: categoryFilter === 'all' ? undefined : categoryFilter,
        language,
      });
      setRecommendations(res.recommendations || []);
      setCautionNote(res.cautionNote || '');
    } catch (err: any) {
      setAiError(err?.message || 'Unable to generate crop recommendations right now.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleAdd = async (payload: {
    cropName: string;
    scientificName?: string;
    category?: string;
    season?: string;
    durationDays?: number;
  }) => {
    await onAddCropToFarm(payload);
    setAddedName(payload.cropName);
    setTimeout(() => setAddedName(null), 2600);
  };

  return (
    <div className="space-y-6">
      {/* Section A: AI Crop Suitability & Market Intelligence */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
          {t('sf.crops.eyebrow' as never) || 'Module 2 · AI Crop Planning & Selection'}
        </div>
        <h2 className="mt-0.5 text-xl font-bold text-stone-900">
          {t('sf.crops.title' as never) || 'Climate, Soil & Market-Aware Crop Recommendations'}
        </h2>
        <p className="mt-1 text-sm text-stone-600">
          Evaluates your saved farm soil ({profile.soilType}), water ({profile.waterAvailability}), local weather, and Krishi Marketplace mandi references.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-semibold text-stone-700">Target Season</span>
            <select
              value={season}
              onChange={(e) => setSeason(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
            >
              {SEASONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-stone-700">Crop Category Focus</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c === 'all' ? 'All Agricultural Categories' : c}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs font-semibold text-stone-700">Farmer Preference / Goal</span>
            <input
              type="text"
              value={preferences}
              onChange={(e) => setPreferences(e.target.value)}
              placeholder="e.g., short duration, drought tolerant"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-stone-500">
            Location: {[profile.district || location?.district, profile.state || location?.state].filter(Boolean).join(', ') || 'India'}
            {weather ? ` · Live Temp ${Math.round(weather.current.temperature)}°C` : ''}
          </span>
          <button
            type="button"
            onClick={handleFetchRecommendations}
            disabled={aiLoading}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {aiLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {aiLoading ? 'Analyzing Suitability...' : 'Recommend Suitable Crops'}
          </button>
        </div>

        {aiError && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{aiError}</span>
          </div>
        )}

        {recommendations.length > 0 && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {recommendations.map((rec, idx) => (
                <div
                  key={`${rec.cropName}-${idx}`}
                  className="flex flex-col justify-between rounded-xl border border-stone-200 p-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-stone-900">{rec.cropName}</h3>
                        {rec.scientificName && (
                          <div className="text-xs italic text-stone-500">{rec.scientificName}</div>
                        )}
                      </div>
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 whitespace-nowrap">
                        {rec.suitabilityLevel}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 tabular-nums">
                      <span>{rec.category}</span>
                      <span>·</span>
                      <span>~{rec.durationDays} days</span>
                      {rec.marketReference?.pricePerQuintal ? (
                        <>
                          <span>·</span>
                          <span className="inline-flex items-center font-semibold text-stone-800">
                            <IndianRupee className="h-3 w-3 mr-0.5" />
                            {formatCurrencyINR(rec.marketReference.pricePerQuintal)}/q
                            {rec.marketReference.trend ? ` (${rec.marketReference.trend})` : ''}
                          </span>
                        </>
                      ) : null}
                    </div>

                    <p className="text-xs text-stone-700 leading-relaxed">{rec.whySuitable}</p>

                    <dl className="grid grid-cols-1 gap-1.5 border-t border-stone-100 pt-2 text-xs">
                      <div>
                        <dt className="font-semibold text-stone-700 inline">Growing Conditions: </dt>
                        <dd className="text-stone-600 inline">{rec.growingConditions}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-stone-700 inline">Water & Soil: </dt>
                        <dd className="text-stone-600 inline">
                          {rec.waterConsiderations} · {rec.soilRequirements}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-amber-700 inline">Key Risks: </dt>
                        <dd className="text-stone-600 inline">{rec.importantRisks}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-stone-700 inline">Market Notes: </dt>
                        <dd className="text-stone-600 inline">{rec.marketConsiderations}</dd>
                      </div>
                    </dl>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      handleAdd({
                        cropName: rec.cropName,
                        scientificName: rec.scientificName,
                        category: rec.category,
                        season,
                        durationDays: rec.durationDays,
                      })
                    }
                    className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    {addedName === rec.cropName ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Added to My Farm
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" /> Add Crop & Build Calendar
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
            {cautionNote && (
              <p className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-xs text-stone-600">
                {cautionNote}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Section B: Integrated 25,250+ Crop Knowledge Library Instant Search */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
              <BookOpen className="h-4 w-4 text-emerald-700" />
              Browse Verified Crop Knowledge Library
            </h3>
            <p className="text-xs text-stone-500 tabular-nums">
              Instant offline search across {catalogTotal.toLocaleString()} agricultural crop records (ICAR / Kew POWO / FAO).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 mb-4">
          <div className="sm:col-span-2 relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search any crop in English, Hindi, scientific name (e.g., Wheat, धान, Tomato, Triticum)..."
              className="w-full rounded-xl border border-stone-300 pl-9 pr-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <select
            value={catalogCategory}
            onChange={(e) => setCatalogCategory(e.target.value)}
            className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === 'all' ? 'All Categories' : c}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {catalogResults.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 px-3.5 py-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Sprout className="h-3.5 w-3.5 text-emerald-700 shrink-0" />
                  <span className="font-semibold text-sm text-stone-900 truncate">
                    {item.localNameInRequestedLanguage || item.commonName}
                  </span>
                </div>
                <div className="text-xs italic text-stone-500 truncate">{item.scientificName}</div>
                <div className="text-[11px] text-stone-400 truncate">{item.category}</div>
              </div>
              <button
                type="button"
                onClick={() =>
                  handleAdd({
                    cropName: item.commonName,
                    scientificName: item.scientificName,
                    category: item.category,
                    season,
                    durationDays: 115,
                  })
                }
                className="shrink-0 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-stone-800 hover:border-emerald-600 hover:text-emerald-700"
              >
                {addedName === item.commonName ? 'Added' : '+ Track'}
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
