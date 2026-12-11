import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Calendar,
  Check,
  CloudSun,
  Compass,
  Droplets,
  Edit3,
  FlaskConical,
  IndianRupee,
  Loader2,
  MapPin,
  Package,
  Satellite,
  Save,
  ShieldAlert,
  Sparkles,
  Sprout,
  TrendingUp,
  X,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useLocationService } from '@/components/location-context';
import { ALL_INDIAN_AGRICULTURAL_DISTRICTS } from '@/lib/location-service';
import type {
  CropCalendarEntry,
  FarmAlertItem,
  FarmCrop,
  FarmExpense,
  FarmingMethod,
  FarmProfile,
  IrrigationMethod,
  SmartFarmTab,
  SoilReport,
} from '@/lib/smart-farm-types';
import { computeCropProgress, type IrrigationAdvisory } from '@/lib/smart-farm-agronomy';
import type { SavedSatelliteObservation } from '@/lib/satellite-firestore';

const SOIL_TYPES = [
  'Alluvial Soil',
  'Black Cotton Soil (Regur)',
  'Red Loamy Soil',
  'Laterite Soil',
  'Sandy Loam',
  'Clay Loam',
  'Saline / Alkaline Soil',
  'Mountain / Forest Soil',
];

const WATER_SOURCES = [
  'Abundant (Canal / Perennial Borewell)',
  'Moderate (Borewell + Rain)',
  'Limited (Seasonal Well / Pond)',
  'Rainfed Only',
];

interface SmartFarmOverviewProps {
  profile: FarmProfile;
  crops: FarmCrop[];
  activeCrop: FarmCrop | null;
  calendarEntries: CropCalendarEntry[];
  expenses: FarmExpense[];
  soilReports: SoilReport[];
  irrigationAdvisory: IrrigationAdvisory | null;
  alerts: FarmAlertItem[];
  latestSatellite: SavedSatelliteObservation | null;
  onSaveProfile: (next: FarmProfile) => Promise<void>;
  onSelectActiveCrop: (cropId: string) => void;
  onNavigateTab: (tab: SmartFarmTab) => void;
}

export function SmartFarmOverview({
  profile,
  crops,
  activeCrop,
  calendarEntries,
  expenses,
  soilReports,
  irrigationAdvisory,
  alerts,
  latestSatellite,
  onSaveProfile,
  onSelectActiveCrop,
  onNavigateTab,
}: SmartFarmOverviewProps) {
  const { t, formatNumber, formatCurrencyINR, formatDate } = useI18n();
  const { location, weather, requestLocation, status: locStatus } = useLocationService();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<FarmProfile>(profile);
  const [preferredText, setPreferredText] = useState((profile.preferredCrops || []).join(', '));
  const [gpsDetecting, setGpsDetecting] = useState(false);

  const progress = activeCrop ? computeCropProgress(activeCrop) : null;
  const upcomingTasks = calendarEntries
    .filter((e) => !e.completed && (!activeCrop || e.farmCropId === activeCrop.id))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const totalExpenses = expenses.reduce((sum, e) => sum + (Number(e.amountInr) || 0), 0);

  const openEditor = () => {
    setDraft(profile);
    setPreferredText((profile.preferredCrops || []).join(', '));
    setEditing(true);
  };

  const handleDetectGps = async () => {
    setGpsDetecting(true);
    try {
      const detected = await requestLocation({ forceFresh: true });
      if (detected) {
        setDraft((prev) => ({
          ...prev,
          locationName: detected.placeName || detected.formattedAddress || prev.locationName,
          district: detected.district || prev.district,
          state: detected.state || prev.state,
          latitude: detected.latitude,
          longitude: detected.longitude,
        }));
      }
    } finally {
      setGpsDetecting(false);
    }
  };

  const handleDistrictPreset = (districtKey: string) => {
    const match = ALL_INDIAN_AGRICULTURAL_DISTRICTS.find(
      (d) => `${d.district}|${d.state}` === districtKey,
    );
    if (!match) return;
    setDraft((prev) => ({
      ...prev,
      locationName: match.placeName,
      district: match.district,
      state: match.state,
      latitude: match.latitude,
      longitude: match.longitude,
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const preferredCrops = preferredText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await onSaveProfile({
        ...draft,
        preferredCrops,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const quickModules: Array<{
    tab: SmartFarmTab;
    labelKey: string;
    fallback: string;
    detail: string;
    icon: typeof Sprout;
  }> = [
    {
      tab: 'planner',
      labelKey: 'sf.tab.planner',
      fallback: 'AI Smart Farm Planner',
      detail: 'Generate personalized 10-section seasonal farm blueprint',
      icon: Compass,
    },
    {
      tab: 'crops',
      labelKey: 'sf.tab.crops',
      fallback: 'Crop Selection Engine',
      detail: 'Search 25,250+ crops & get climate + mandi suitability',
      icon: Sprout,
    },
    {
      tab: 'irrigation',
      labelKey: 'sf.tab.irrigation',
      fallback: 'Smart Irrigation',
      detail: irrigationAdvisory?.summaryTitle || 'Weather-linked watering guidance',
      icon: Droplets,
    },
    {
      tab: 'soil',
      labelKey: 'sf.tab.soil',
      fallback: 'Soil & Nutrients',
      detail: soilReports.length > 0 ? `Latest test: ${soilReports[0].sampleDate}` : 'Enter Soil Health Card lab report',
      icon: FlaskConical,
    },
    {
      tab: 'calendar',
      labelKey: 'sf.tab.calendar',
      fallback: 'Smart Crop Calendar',
      detail: `${upcomingTasks.length} upcoming stage tasks`,
      icon: Calendar,
    },
    {
      tab: 'health',
      labelKey: 'sf.tab.health',
      fallback: 'Crop Health & Pests',
      detail: 'Log field symptoms, photos & link CropLens scans',
      icon: ShieldAlert,
    },
    {
      tab: 'satellite_weather',
      labelKey: 'sf.tab.satelliteWeather',
      fallback: 'Satellite & Weather',
      detail: latestSatellite ? `NDVI ${latestSatellite.meanNDVI.toFixed(2)} · ${latestSatellite.observationDate}` : 'Sentinel-2 field health & 7-day spray/sow windows',
      icon: Satellite,
    },
    {
      tab: 'resources',
      labelKey: 'sf.tab.resources',
      fallback: 'Resource Inventory',
      detail: 'Track seeds, manure, water, equipment & low-stock alerts',
      icon: Package,
    },
    {
      tab: 'yield',
      labelKey: 'sf.tab.yield',
      fallback: 'AI Yield Estimator',
      detail: 'Min / likely / max quintal range with harvest window',
      icon: TrendingUp,
    },
    {
      tab: 'profit',
      labelKey: 'sf.tab.profit',
      fallback: 'Profit & Economics',
      detail: `Logged expenses: ${formatCurrencyINR(totalExpenses)}`,
      icon: IndianRupee,
    },
    {
      tab: 'farm3d',
      labelKey: 'sf.tab.farm3d',
      fallback: '2D / 3D Farm Layout',
      detail: 'Interactive schematic zones, irrigation & water pond',
      icon: Box,
    },
    {
      tab: 'ai',
      labelKey: 'sf.tab.ai',
      fallback: 'Krishi Smart Farm AI',
      detail: 'Ask farm-specific questions grounded in your records',
      icon: Sparkles,
    },
  ];

  const locationDisplay =
    [profile.locationName, profile.district, profile.state].filter(Boolean).join(', ') ||
    (location ? [location.placeName, location.district, location.state].filter(Boolean).join(', ') : 'Set farm location');

  return (
    <div className="space-y-6">
      {/* Farm Identity Header + Profile Editor */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.overview.farmProfile' as never) || 'Farm Profile'}
            </div>
            <h2 className="mt-1 text-xl font-bold text-stone-900 sm:text-2xl truncate">
              {profile.farmName}
            </h2>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-stone-600">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-emerald-700" />
                {locationDisplay}
              </span>
              <span>·</span>
              <span className="tabular-nums font-medium text-stone-800">
                {formatNumber(profile.areaAcres, { maximumFractionDigits: 2 })} Acres
              </span>
              <span>·</span>
              <span>{profile.soilType || 'Soil not set'}</span>
              <span>·</span>
              <span className="capitalize">{profile.irrigationType} irrigation</span>
              <span>·</span>
              <span className="capitalize">{profile.farmingMethod}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openEditor}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              <Edit3 className="h-4 w-4" />
              {t('sf.overview.editFarm' as never) || 'Edit Farm Profile'}
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('planner')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <Compass className="h-4 w-4" />
              {t('sf.overview.openPlanner' as never) || 'AI Farm Planner'}
            </button>
          </div>
        </div>

        {/* Inline Edit Drawer */}
        {editing && (
          <div className="mt-5 border-t border-stone-200 pt-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-stone-900">
                Update Farm Details & Location
              </h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg p-1 text-stone-500 hover:bg-stone-100"
                aria-label="Close editor"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Farm Name</span>
                <input
                  type="text"
                  value={draft.farmName}
                  onChange={(e) => setDraft({ ...draft, farmName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                  placeholder="e.g., Green Valley Plot"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Total Farm Area (Acres)</span>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={draft.areaAcres}
                  onChange={(e) => setDraft({ ...draft, areaAcres: parseFloat(e.target.value) || 0.5 })}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums text-stone-900 focus:border-emerald-600 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Quick District Preset</span>
                <select
                  value={`${draft.district}|${draft.state}`}
                  onChange={(e) => handleDistrictPreset(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="|">Select Indian District...</option>
                  {ALL_INDIAN_AGRICULTURAL_DISTRICTS.map((d) => (
                    <option key={`${d.district}-${d.state}`} value={`${d.district}|${d.state}`}>
                      {d.district}, {d.state}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Village / Town</span>
                <input
                  type="text"
                  value={draft.locationName}
                  onChange={(e) => setDraft({ ...draft, locationName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                  placeholder="Village or town name"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">District</span>
                <input
                  type="text"
                  value={draft.district}
                  onChange={(e) => setDraft({ ...draft, district: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">State</span>
                <input
                  type="text"
                  value={draft.state}
                  onChange={(e) => setDraft({ ...draft, state: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Soil Type</span>
                <select
                  value={draft.soilType}
                  onChange={(e) => setDraft({ ...draft, soilType: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                >
                  {SOIL_TYPES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Water Availability</span>
                <select
                  value={draft.waterAvailability}
                  onChange={(e) => setDraft({ ...draft, waterAvailability: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                >
                  {WATER_SOURCES.map((w) => (
                    <option key={w} value={w}>{w}</option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Irrigation Method</span>
                <select
                  value={draft.irrigationType}
                  onChange={(e) => setDraft({ ...draft, irrigationType: e.target.value as IrrigationMethod })}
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
                <span className="text-xs font-semibold text-stone-700">Farming Method</span>
                <select
                  value={draft.farmingMethod}
                  onChange={(e) => setDraft({ ...draft, farmingMethod: e.target.value as FarmingMethod })}
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                >
                  <option value="integrated">Integrated (INM / IPM)</option>
                  <option value="organic">Organic</option>
                  <option value="natural">Natural Farming</option>
                  <option value="conventional">Conventional</option>
                  <option value="protected">Protected / Polyhouse</option>
                </select>
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Previous Season Crop</span>
                <input
                  type="text"
                  value={draft.previousCrop}
                  onChange={(e) => setDraft({ ...draft, previousCrop: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                  placeholder="e.g., Soybean, Moong"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold text-stone-700">Preferred Crops (comma-separated)</span>
                <input
                  type="text"
                  value={preferredText}
                  onChange={(e) => setPreferredText(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-600 focus:outline-none"
                  placeholder="Wheat, Tomato, Onion"
                />
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleDetectGps}
                disabled={gpsDetecting || locStatus === 'detecting'}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-700/30 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
              >
                {gpsDetecting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
                Use Device GPS (Optional Permission)
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save Farm Profile
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Top 4 KPI Metric Strip (Single-Elevation, Tabular Numerals) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            {t('sf.kpi.activeCrops' as never) || 'Active Crops'}
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-stone-900">
            {formatNumber(crops.filter((c) => c.status === 'active').length)}
          </div>
          <div className="mt-1 text-xs text-stone-500 truncate">
            {activeCrop ? `${activeCrop.cropName} · ${progress?.progressPercent ?? 0}%` : 'No crop selected'}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            {t('sf.kpi.irrigationStatus' as never) || 'Irrigation Status'}
          </div>
          <div className="mt-1.5 text-base font-bold text-stone-900 leading-snug line-clamp-1">
            {irrigationAdvisory?.summaryTitle || 'Review Schedule'}
          </div>
          <div className="mt-1 text-xs text-stone-500 tabular-nums">
            {irrigationAdvisory
              ? `Next: ${formatDate(irrigationAdvisory.nextSuggestedDate)} · 3d rain ${irrigationAdvisory.rainExpected3DaysMm} mm`
              : 'Open Irrigation module'}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            {t('sf.kpi.weatherSatellite' as never) || 'Weather & NDVI'}
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-stone-900">
            {weather ? `${Math.round(weather.current.temperature)}°C` : '--'}
            {latestSatellite && (
              <span className="ml-2 text-sm font-semibold text-emerald-700">
                NDVI {latestSatellite.meanNDVI.toFixed(2)}
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-stone-500 truncate">
            {weather
              ? `Humidity ${Math.round(weather.current.humidity)}% · Wind ${Math.round(weather.current.windSpeed)} km/h`
              : 'Set location for live Open-Meteo'}
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-4">
          <div className="text-xs font-medium text-stone-500">
            {t('sf.kpi.expensesAlerts' as never) || 'Logged Expenses & Alerts'}
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-stone-900">
            {formatCurrencyINR(totalExpenses)}
          </div>
          <div className="mt-1 text-xs text-stone-500 tabular-nums">
            {alerts.length} active alert{alerts.length === 1 ? '' : 's'} · {upcomingTasks.length} pending tasks
          </div>
        </div>
      </div>

      {/* Active Crop Lifecycle & Priority Alerts Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Active Crop Progress + Selector */}
        <section className="lg:col-span-7 rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Active Crop Monitor
              </div>
              <h3 className="mt-0.5 text-lg font-bold text-stone-900">
                {activeCrop ? activeCrop.cropName : 'No Active Crop'}
              </h3>
            </div>
            {crops.length > 1 && (
              <select
                value={activeCrop?.id || ''}
                onChange={(e) => onSelectActiveCrop(e.target.value)}
                className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800"
              >
                {crops.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.cropName} ({c.areaAcres} ac)
                  </option>
                ))}
              </select>
            )}
          </div>

          {activeCrop && progress ? (
            <div className="mt-4 space-y-4">
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-stone-600 mb-1.5">
                  <span>{progress.stageLabel}</span>
                  <span className="tabular-nums font-semibold text-emerald-700">
                    Day {progress.daysSinceSowing} of {activeCrop.durationDays} ({progress.progressPercent}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all"
                    style={{ width: `${progress.progressPercent}%` }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 tabular-nums">
                  <span>Sown: {formatDate(activeCrop.sowingDate)}</span>
                  <span>Est. Harvest: {formatDate(progress.expectedHarvestDate)} ({progress.daysRemaining} days left)</span>
                </div>
              </div>

              <div className="border-t border-stone-100 pt-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                    Next Scheduled Tasks
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigateTab('calendar')}
                    className="text-xs font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                  >
                    Full Calendar <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                {upcomingTasks.length === 0 ? (
                  <p className="text-sm text-stone-500 flex items-center gap-1.5">
                    <Check className="h-4 w-4 text-emerald-600" /> All scheduled stage tasks completed.
                  </p>
                ) : (
                  <ul className="divide-y divide-stone-100">
                    {upcomingTasks.slice(0, 3).map((task) => (
                      <li key={task.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                        <div className="min-w-0">
                          <div className="font-medium text-stone-800 truncate">{task.title}</div>
                          <div className="text-xs text-stone-500 line-clamp-1">{task.description}</div>
                        </div>
                        <span className="shrink-0 text-xs font-semibold tabular-nums text-stone-600">
                          {formatDate(task.dueDate)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-4 text-sm text-stone-600">
              Add your first crop in the Crop Calendar or Crop Selection Engine to start tracking growth stages.
            </div>
          )}
        </section>

        {/* Right: Priority Data-Driven Alerts */}
        <section className="lg:col-span-5 rounded-2xl border border-stone-200 bg-white p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-stone-500">
                Actionable Farm Alerts
              </div>
              <h3 className="mt-0.5 text-lg font-bold text-stone-900">
                Live Advisories ({alerts.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('alerts')}
              className="text-xs font-semibold text-emerald-700 hover:underline"
            >
              Manage Alerts
            </button>
          </div>

          {alerts.length === 0 ? (
            <div className="rounded-xl border border-stone-100 bg-stone-50 p-4 text-sm text-stone-600">
              No urgent alerts right now. Weather, irrigation, calendar, and stock thresholds are monitored automatically.
            </div>
          ) : (
            <ul className="divide-y divide-stone-100">
              {alerts.slice(0, 4).map((al) => (
                <li key={al.id} className="py-2.5 first:pt-0 last:pb-0">
                  <button
                    type="button"
                    onClick={() => al.actionTab && onNavigateTab(al.actionTab)}
                    className="w-full text-left group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-stone-900 group-hover:text-emerald-700">
                        <AlertTriangle
                          className={`h-3.5 w-3.5 shrink-0 ${
                            al.severity === 'attention'
                              ? 'text-amber-600'
                              : al.severity === 'advisory'
                                ? 'text-emerald-700'
                                : 'text-stone-400'
                          }`}
                        />
                        {al.title}
                      </span>
                      <span className="text-[11px] font-medium text-stone-400 shrink-0">
                        {al.sourceLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-stone-600 line-clamp-2 pl-5">{al.message}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* All Smart Farming Modules Directory */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-wider text-stone-600">
            {t('sf.overview.modulesHeading' as never) || 'Smart Farming Intelligence Modules'}
          </h3>
          <span className="text-xs text-stone-500">
            <CloudSun className="mr-1 inline h-3.5 w-3.5" />
            Synced with Weather, Satellite & Marketplace
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {quickModules.map((mod) => {
            const Icon = mod.icon;
            return (
              <button
                key={mod.tab}
                type="button"
                onClick={() => onNavigateTab(mod.tab)}
                className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-4 text-left transition-colors hover:border-emerald-500/60 hover:bg-emerald-50/30"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <Icon className="h-4 w-4" />
                  </div>
                  <ArrowRight className="h-4 w-4 text-stone-400" />
                </div>
                <div className="mt-3">
                  <div className="text-sm font-bold text-stone-900">
                    {t(mod.labelKey as never) || mod.fallback}
                  </div>
                  <p className="mt-1 text-xs text-stone-600 line-clamp-2">{mod.detail}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
