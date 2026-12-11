import { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Compass,
  Droplets,
  IndianRupee,
  Loader2,
  MapPin,
  Plus,
  ShieldAlert,
  Sparkles,
  Sprout,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useLocationService } from '@/components/location-context';
import { smartFarmClient } from '@/lib/smart-farm-client';
import type {
  FarmingMethod,
  FarmProfile,
  IrrigationMethod,
  SmartFarmPlanReport,
} from '@/lib/smart-farm-types';

interface FarmPlannerModuleProps {
  profile: FarmProfile;
  savedPlan: SmartFarmPlanReport | null;
  onSaveProfile: (next: FarmProfile) => Promise<void>;
  onSavePlan: (plan: SmartFarmPlanReport) => void;
  onAddCropFromPlan: (crop: {
    cropName: string;
    scientificName?: string;
    season: string;
    durationDays: number;
  }) => Promise<void>;
}

const SOIL_OPTIONS = [
  'Alluvial Soil',
  'Black Cotton Soil (Regur)',
  'Red Loamy Soil',
  'Laterite Soil',
  'Sandy Loam',
  'Clay Loam',
  'Saline / Alkaline Soil',
];

export function FarmPlannerModule({
  profile,
  savedPlan,
  onSaveProfile,
  onSavePlan,
  onAddCropFromPlan,
}: FarmPlannerModuleProps) {
  const { language, t, formatCurrencyINR, formatDate } = useI18n();
  const { location, weather, requestLocation } = useLocationService();

  const [farmName, setFarmName] = useState(profile.farmName || 'My Farm');
  const [locationName, setLocationName] = useState(
    profile.locationName || location?.placeName || '',
  );
  const [district, setDistrict] = useState(profile.district || location?.district || '');
  const [state, setState] = useState(profile.state || location?.state || '');
  const [areaAcres, setAreaAcres] = useState(String(profile.areaAcres || 2.5));
  const [soilType, setSoilType] = useState(profile.soilType || 'Red Loamy Soil');
  const [waterAvailability, setWaterAvailability] = useState(
    profile.waterAvailability || 'Moderate (Borewell + Rain)',
  );
  const [irrigationType, setIrrigationType] = useState<IrrigationMethod>(
    profile.irrigationType || 'drip',
  );
  const [farmingMethod, setFarmingMethod] = useState<FarmingMethod>(
    profile.farmingMethod || 'integrated',
  );
  const [preferredCrops, setPreferredCrops] = useState(
    (profile.preferredCrops || []).join(', '),
  );
  const [availableResources, setAvailableResources] = useState(
    profile.availableResources || 'Tractor on hire, sprayer, borewell pump',
  );
  const [previousCrop, setPreviousCrop] = useState(profile.previousCrop || '');

  const [loading, setLoading] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [addedCropName, setAddedCropName] = useState<string | null>(null);

  const handleUseGps = async () => {
    setGpsLoading(true);
    try {
      const detected = await requestLocation({ forceFresh: true });
      if (detected) {
        setLocationName(detected.placeName || detected.formattedAddress || locationName);
        setDistrict(detected.district || district);
        setState(detected.state || state);
      }
    } finally {
      setGpsLoading(false);
    }
  };

  const handleGeneratePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const parsedArea = Math.max(0.1, parseFloat(areaAcres) || 1);
      const preferredList = preferredCrops
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      // Persist updated farm inputs cleanly into the Farm Profile
      await onSaveProfile({
        ...profile,
        farmName: farmName.trim() || 'My Farm',
        locationName: locationName.trim(),
        district: district.trim(),
        state: state.trim(),
        latitude: location?.latitude ?? profile.latitude,
        longitude: location?.longitude ?? profile.longitude,
        areaAcres: parsedArea,
        soilType,
        waterAvailability,
        irrigationType,
        farmingMethod,
        preferredCrops: preferredList,
        availableResources: availableResources.trim(),
        previousCrop: previousCrop.trim(),
      });

      const weatherSummary = weather
        ? `Current ${Math.round(weather.current.temperature)}°C, humidity ${Math.round(weather.current.humidity)}%, next 3-day rainfall ~${weather.days
            .slice(0, 3)
            .reduce((acc, d) => acc + (d.rainfall || 0), 0)
            .toFixed(1)} mm`
        : undefined;

      const plan = await smartFarmClient.generateFarmPlan({
        farmName: farmName.trim() || 'My Farm',
        locationName: locationName.trim(),
        district: district.trim(),
        state: state.trim(),
        latitude: location?.latitude ?? profile.latitude,
        longitude: location?.longitude ?? profile.longitude,
        areaAcres: parsedArea,
        soilType,
        waterAvailability,
        irrigationType,
        farmingMethod,
        preferredCrops: preferredList,
        availableResources: availableResources.trim(),
        previousCrop: previousCrop.trim(),
        weatherSummary,
        language,
      });

      onSavePlan(plan);
    } catch (err: any) {
      setError(err?.message || 'Unable to generate Smart Farm Plan right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickAddCrop = async (opt: SmartFarmPlanReport['report']['suitableCropOptions'][number]) => {
    await onAddCropFromPlan({
      cropName: opt.cropName,
      scientificName: opt.scientificName,
      season: opt.season,
      durationDays: opt.durationDays || 115,
    });
    setAddedCropName(opt.cropName);
    setTimeout(() => setAddedCropName(null), 3000);
  };

  return (
    <div className="space-y-6">
      {/* 10-Field Smart Farm Planner Form */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.planner.eyebrow' as never) || 'Module 1 · AI Smart Farm Planner'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              {t('sf.planner.title' as never) || 'Personalized Seasonal Farm Blueprint'}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Enter your real farm conditions to generate a structured 10-part agronomic plan tailored to your soil, water, season, and crop rotation.
            </p>
          </div>
          <button
            type="button"
            onClick={handleUseGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-700/30 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
          >
            {gpsLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
            Detect GPS Location
          </button>
        </div>

        <form onSubmit={handleGeneratePlan} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">1. Farm Name</span>
              <input
                type="text"
                required
                value={farmName}
                onChange={(e) => setFarmName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                placeholder="e.g., East Plot"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">2. Village / District / State</span>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                  placeholder="District"
                />
                <input
                  type="text"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                  placeholder="State"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">3. Farm Area (Acres)</span>
              <input
                type="number"
                step="0.1"
                min="0.1"
                required
                value={areaAcres}
                onChange={(e) => setAreaAcres(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums text-stone-900 focus:border-emerald-600 focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">4. Soil Type</span>
              <select
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
              >
                {SOIL_OPTIONS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">5. Water Availability</span>
              <input
                type="text"
                value={waterAvailability}
                onChange={(e) => setWaterAvailability(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                placeholder="Borewell, Canal, Rainfed..."
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">6. Irrigation Type</span>
              <select
                value={irrigationType}
                onChange={(e) => setIrrigationType(e.target.value as IrrigationMethod)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
              >
                <option value="drip">Drip Irrigation</option>
                <option value="sprinkler">Sprinkler</option>
                <option value="surface">Surface / Furrow</option>
                <option value="manual">Manual</option>
                <option value="rainfed">Rainfed</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">7. Preferred Crops</span>
              <input
                type="text"
                value={preferredCrops}
                onChange={(e) => setPreferredCrops(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                placeholder="e.g., Wheat, Chickpea, Tomato"
              />
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">8. Farming Method</span>
              <select
                value={farmingMethod}
                onChange={(e) => setFarmingMethod(e.target.value as FarmingMethod)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
              >
                <option value="integrated">Integrated (INM / IPM)</option>
                <option value="organic">Organic Farming</option>
                <option value="natural">Natural Farming</option>
                <option value="conventional">Conventional</option>
                <option value="protected">Protected / Polyhouse</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-semibold text-stone-700">9. Previous Season Crop</span>
              <input
                type="text"
                value={previousCrop}
                onChange={(e) => setPreviousCrop(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                placeholder="For crop rotation planning"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-semibold text-stone-700">10. Available Resources & Equipment</span>
            <input
              type="text"
              value={availableResources}
              onChange={(e) => setAvailableResources(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
              placeholder="e.g., 5 HP borewell pump, drip laterals, compost pit, tractor hire"
            />
          </label>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-stone-500">
              AI-assisted seasonal planning guide. Never guarantees crop success or profits — verify locally with your KVK.
            </p>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading ? 'Generating Farm Plan...' : 'Generate 10-Section Smart Farm Plan'}
            </button>
          </div>
        </form>
      </section>

      {/* Generated 10-Section Farm Planning Report */}
      {savedPlan?.report && (
        <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-stone-200 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                <span className="font-semibold text-emerald-700">AI Smart Farm Planning Report</span>
                <span>·</span>
                <span>{savedPlan.sourceType || 'AI Agronomic Estimate'}</span>
                <span>·</span>
                <span className="tabular-nums">Generated {formatDate(savedPlan.generatedAt)}</span>
              </div>
              <h3 className="mt-1 text-lg font-bold text-stone-900">
                Suggested Season: {savedPlan.report.suggestedSeason}
              </h3>
              <p className="mt-1.5 text-sm text-stone-700 leading-relaxed">
                {savedPlan.report.summary}
              </p>
            </div>
          </div>

          {/* 1. Suitable Crop Options */}
          <div>
            <h4 className="flex items-center gap-2 text-sm font-bold text-stone-900 mb-3">
              <Sprout className="h-4 w-4 text-emerald-700" />
              Suitable Crop Options (One-Click Add to My Farm)
            </h4>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {(savedPlan.report.suitableCropOptions || []).map((opt, idx) => (
                <div
                  key={`${opt.cropName}-${idx}`}
                  className="flex flex-col justify-between rounded-xl border border-stone-200 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-stone-900">{opt.cropName}</div>
                        {opt.scientificName && (
                          <div className="text-xs italic text-stone-500">{opt.scientificName}</div>
                        )}
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-emerald-700 shrink-0">
                        ~{opt.durationDays}d
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-medium text-stone-500">{opt.season}</div>
                    <p className="mt-2 text-xs text-stone-700 leading-relaxed">{opt.suitabilityNote}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickAddCrop(opt)}
                    className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    {addedCropName === opt.cropName ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Added to Farm Calendar
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" /> Add to My Farm
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 2. Soil Preparation & Water Requirements */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <h4 className="text-sm font-bold text-stone-900 mb-2">Soil Preparation Steps</h4>
              <ul className="space-y-1.5 text-sm text-stone-700 list-disc pl-5">
                {(savedPlan.report.soilPreparation || []).map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-stone-900 mb-2">
                <Droplets className="h-4 w-4 text-sky-600" /> Water & Irrigation Strategy
              </h4>
              <p className="text-sm text-stone-700 leading-relaxed">
                {savedPlan.report.waterRequirements}
              </p>
              <div className="mt-4">
                <h4 className="flex items-center gap-1.5 text-sm font-bold text-stone-900 mb-1.5">
                  <IndianRupee className="h-4 w-4 text-emerald-700" /> Estimated Input Expense Range
                </h4>
                {savedPlan.report.estimatedExpenses && (
                  <div className="text-base font-bold tabular-nums text-stone-900">
                    {formatCurrencyINR(savedPlan.report.estimatedExpenses.lowInr)} –{' '}
                    {formatCurrencyINR(savedPlan.report.estimatedExpenses.highInr)}
                  </div>
                )}
                <p className="mt-1 text-xs text-stone-600">
                  {savedPlan.report.estimatedExpenses?.breakdownNote}
                </p>
              </div>
            </div>
          </div>

          {/* 3. Crop Calendar Outline */}
          {savedPlan.report.cropCalendarOutline?.length > 0 && (
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-stone-900 mb-2.5">
                <Calendar className="h-4 w-4 text-emerald-700" /> Seasonal Crop Calendar Outline
              </h4>
              <div className="overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full text-left text-sm">
                  <thead className="bg-stone-50 text-xs font-semibold text-stone-600">
                    <tr>
                      <th className="px-3.5 py-2.5">Phase</th>
                      <th className="px-3.5 py-2.5">Timing</th>
                      <th className="px-3.5 py-2.5">Recommended Field Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {savedPlan.report.cropCalendarOutline.map((row, idx) => (
                      <tr key={idx}>
                        <td className="px-3.5 py-2.5 font-semibold text-stone-900 whitespace-nowrap">{row.phase}</td>
                        <td className="px-3.5 py-2.5 text-stone-600 whitespace-nowrap tabular-nums">{row.timing}</td>
                        <td className="px-3.5 py-2.5 text-stone-700">{row.action}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. Activities, Resources, Risks, Harvest */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div>
              <h4 className="text-sm font-bold text-stone-900 mb-2">Expected Key Activities</h4>
              <ul className="space-y-1.5 text-xs text-stone-700 list-disc pl-4">
                {(savedPlan.report.expectedActivities || []).map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="text-sm font-bold text-stone-900 mb-2">Resource Requirements</h4>
              <ul className="space-y-1.5 text-xs text-stone-700 list-disc pl-4">
                {(savedPlan.report.resourceRequirements || []).map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-stone-900 mb-2">
                <ShieldAlert className="h-4 w-4 text-amber-600" /> Potential Risks
              </h4>
              <ul className="space-y-1.5 text-xs text-stone-700 list-disc pl-4">
                {(savedPlan.report.potentialRisks || []).map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="border-t border-stone-200 pt-4 space-y-2">
            <h4 className="flex items-center gap-1.5 text-sm font-bold text-stone-900">
              <Compass className="h-4 w-4 text-emerald-700" /> Harvest & Post-Harvest Planning
            </h4>
            <p className="text-sm text-stone-700">{savedPlan.report.harvestPlanning}</p>
            <p className="rounded-xl bg-stone-50 p-3 text-xs text-stone-600 border border-stone-200">
              <strong>Important Advisory Notice:</strong> {savedPlan.report.disclaimer}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
