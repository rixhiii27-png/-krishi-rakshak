import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'wouter';
import {
  Satellite,
  Navigation,
  MapPin,
  Search,
  Pencil,
  AlertCircle,
  ArrowLeft,
  X,
  Loader2,
  RefreshCw,
  ChevronDown,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  ShieldCheck,
  Calendar,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useLocationService } from '@/components/location-context';
import { useFirebaseAuth } from '@/components/firebase-auth-context';
import {
  GeoPoint,
  SatelliteAnalysisResult,
  HistoricalAnalysisResult,
  PredictiveIntelligenceResult,
  ObservationComparison,
  SatelliteMapLayer,
  analyzeFarm,
  getFarmHistory,
  compareSatelliteObservations,
  fetchPredictiveIntelligence,
  searchFarmLocations,
  LocationSearchResult,
  calculateClientPolygonArea,
  toggleFarmMonitoring,
  INDIAN_STATES_COORDS,
  KARNATAKA_DISTRICTS_COORDS,
  CROP_GROWTH_STAGES,
} from '@/lib/satellite-client';
import {
  satelliteFirestore,
  type SavedFarmField,
  type SatelliteAlertFrequency,
} from '@/lib/satellite-firestore';
import { FarmMap } from '@/components/satellite/farm-map';
import { FarmDashboard } from '@/components/satellite/farm-dashboard';

const CROP_OPTIONS = [
  'Unknown / Unspecified',
  'Rice (Paddy)',
  'Ragi (Finger Millet)',
  'Sugarcane',
  'Maize (Corn)',
  'Wheat',
  'Cotton',
  'Groundnut',
  'Areca Nut',
  'Coconut',
  'Coffee',
  'Tomato',
  'Onion',
  'Potato',
  'Chilli',
  'Tur / Arhar Dal',
  'Soybean',
  'Sunflower',
  'Banana',
  'Mango',
  'Other Crop',
];

const LOADING_STEPS = [
  'Querying Copernicus Sentinel-2 L2A & Landsat STAC catalog...',
  'Applying real SCL / QA_PIXEL cloud & shadow masks...',
  'Computing BOA reflectance RGB, NDVI, EVI, NDWI & NDMI...',
  'Extracting multi-date historical satellite observations...',
  'Correlating Open-Meteo rainfall & temperature history...',
  'Synthesizing grounded Krishi Satellite AI interpretation...',
];

export const SatellitePage: React.FC = () => {
  const { t, language } = useI18n();
  const { user } = useFirebaseAuth();
  const { location: deviceLocation } = useLocationService();

  // Saved multi-field state
  const [savedFields, setSavedFields] = useState<SavedFarmField[]>([]);
  const [activeFieldId, setActiveFieldId] = useState<string | null>(null);
  const [isSavingField, setIsSavingField] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  // Field geometry & metadata
  const [center, setCenter] = useState<GeoPoint>(() => {
    if (deviceLocation && !isNaN(deviceLocation.latitude) && !isNaN(deviceLocation.longitude)) {
      return { lat: deviceLocation.latitude, lng: deviceLocation.longitude };
    }
    return KARNATAKA_DISTRICTS_COORDS.Mandya;
  });

  const [farmName, setFarmName] = useState<string>(
    () => deviceLocation?.placeName || deviceLocation?.district || 'Mandya Agricultural Field',
  );
  const [selectedState, setSelectedState] = useState<string>('Karnataka');
  const [selectedDistrict, setSelectedDistrict] = useState<string>('Mandya');
  const [mode, setMode] = useState<'polygon' | 'point'>('point');
  const [polygon, setPolygon] = useState<GeoPoint[]>([]);
  const [radiusMeters, setRadiusMeters] = useState<number>(300);
  const [selectedCrop, setSelectedCrop] = useState<string>('Unknown / Unspecified');
  const [growthStage, setGrowthStage] = useState<string>('Not specified');
  const [dateRangeDays, setDateRangeDays] = useState<number>(75);
  const [selectedPeriod, setSelectedPeriod] = useState<number>(90);
  const [alertFrequency, setAlertFrequency] = useState<SatelliteAlertFrequency>('off');
  const [isMonitoringEnabled, setIsMonitoringEnabled] = useState<boolean>(false);

  // Map overlay layer
  const [activeMapLayer, setActiveMapLayer] = useState<SatelliteMapLayer>('ndvi');

  // Location search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSearchResult[]>([]);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);

  // Analysis, History, Comparison & Predictive state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isComparing, setIsComparing] = useState(false);
  const [loadingStepIndex, setLoadingStepIndex] = useState(0);
  const [analysisResult, setAnalysisResult] = useState<SatelliteAnalysisResult | null>(null);
  const [historyResult, setHistoryResult] = useState<HistoricalAnalysisResult | null>(null);
  const [activeComparison, setActiveComparison] = useState<ObservationComparison | null>(null);
  const [predictiveResult, setPredictiveResult] = useState<PredictiveIntelligenceResult | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const mapSectionRef = useRef<HTMLDivElement>(null);

  // Load saved fields from Firestore (or local storage when signed out)
  useEffect(() => {
    let active = true;
    satelliteFirestore
      .listSavedFields(user?.uid)
      .then((fields) => {
        if (!active) return;
        setSavedFields(fields);
        if (fields.length > 0 && !activeFieldId) {
          applyFieldToEditor(fields[0]);
        }
      })
      .catch((err) => {
        console.warn('[SatellitePage] Could not load saved fields:', err);
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  // Search debounce
  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      const results = await searchFarmLocations(searchQuery);
      setSearchResults(results);
      setShowSearchDropdown(true);
    }, 380);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Loading step progression
  useEffect(() => {
    if (!isAnalyzing) {
      setLoadingStepIndex(0);
      return;
    }
    const interval = setInterval(() => {
      setLoadingStepIndex((prev) => (prev < LOADING_STEPS.length - 1 ? prev + 1 : prev));
    }, 1700);
    return () => clearInterval(interval);
  }, [isAnalyzing]);

  const applyFieldToEditor = (field: SavedFarmField) => {
    setActiveFieldId(field.id);
    setFarmName(field.name);
    setSelectedState(field.state || 'Karnataka');
    setSelectedDistrict(field.district || '');
    setCenter({ lat: field.latitude, lng: field.longitude });
    setMode(field.mode === 'polygon' && field.polygon.length >= 3 ? 'polygon' : 'point');
    setPolygon(field.polygon || []);
    setRadiusMeters(field.radiusMeters || 300);
    setSelectedCrop(field.cropType || 'Unknown / Unspecified');
    setGrowthStage(field.growthStage || 'Not specified');
    setAlertFrequency(field.alertFrequency || 'off');
    setIsMonitoringEnabled(field.alertFrequency !== 'off');
    setErrorMessage(null);
  };

  const handleStartNewField = () => {
    setActiveFieldId(null);
    setFarmName('New Agricultural Field');
    setPolygon([]);
    setMode('polygon');
    setSelectedCrop('Unknown / Unspecified');
    setGrowthStage('Not specified');
    setAlertFrequency('off');
    setAnalysisResult(null);
    setHistoryResult(null);
    setActiveComparison(null);
    setPredictiveResult(null);
    setSaveFeedback('Ready to mark your new field boundary on the map.');
  };

  // Explicit Device GPS detection with graceful fallback
  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setErrorMessage('Device GPS is not supported in this browser. Please choose your State & District or search your village below.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const pt = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setCenter(pt);
        setPolygon([]);
        setMode('point');
        setFarmName('My GPS Field');
        setErrorMessage(null);
      },
      () => {
        setErrorMessage('Location permission was declined or timed out. Use the State & District selector, village search, or tap the map directly.');
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };

  const handleStateChange = (stateName: string) => {
    setSelectedState(stateName);
    if (stateName !== 'Karnataka') {
      setSelectedDistrict('');
      const coords = INDIAN_STATES_COORDS[stateName];
      if (coords) {
        setCenter(coords);
        setPolygon([]);
        setFarmName(`${stateName} Field`);
      }
    } else {
      const dist = selectedDistrict || 'Mandya';
      setSelectedDistrict(dist);
      const coords = KARNATAKA_DISTRICTS_COORDS[dist] || INDIAN_STATES_COORDS.Karnataka;
      setCenter(coords);
      setPolygon([]);
      setFarmName(`${dist} Field`);
    }
  };

  const handleDistrictChange = (districtName: string) => {
    setSelectedDistrict(districtName);
    const coords = KARNATAKA_DISTRICTS_COORDS[districtName];
    if (coords) {
      setCenter(coords);
      setPolygon([]);
      setFarmName(`${districtName} Field`);
    }
  };

  const handleSelectSearchResult = (res: LocationSearchResult) => {
    const lat = parseFloat(res.lat);
    const lng = parseFloat(res.lon);
    if (!isNaN(lat) && !isNaN(lng)) {
      setCenter({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
      setPolygon([]);
      setFarmName(res.display_name.split(',')[0] || 'Selected Field');
      setShowSearchDropdown(false);
      setSearchQuery('');
      setErrorMessage(null);
    }
  };

  const calculatedArea =
    mode === 'polygon' && polygon.length >= 3
      ? calculateClientPolygonArea(polygon)
      : {
          hectares: Number(((Math.PI * radiusMeters * radiusMeters) / 10000).toFixed(2)),
          acres: Number(((Math.PI * radiusMeters * radiusMeters) / 4046.86).toFixed(2)),
        };

  const locationLabel = [selectedDistrict, selectedState].filter(Boolean).join(', ') || 'India';

  // Save Field to Firestore (owner-isolated) / local fallback
  const handleSaveField = async (): Promise<SavedFarmField | null> => {
    setIsSavingField(true);
    setSaveFeedback(null);
    try {
      const existing = activeFieldId ? savedFields.find((f) => f.id === activeFieldId) : undefined;
      const saved = await satelliteFirestore.saveField(user?.uid, {
        id: activeFieldId || undefined,
        name: farmName.trim() || 'My Agricultural Field',
        location: locationLabel,
        state: selectedState,
        district: selectedDistrict,
        latitude: center.lat,
        longitude: center.lng,
        mode: mode === 'polygon' && polygon.length >= 3 ? 'polygon' : 'point',
        radiusMeters,
        polygon: mode === 'polygon' ? polygon : [],
        areaAcres: calculatedArea.acres,
        areaHectares: calculatedArea.hectares,
        cropType: selectedCrop,
        growthStage,
        alertFrequency,
        lastObservationDate: analysisResult?.formattedDate || existing?.lastObservationDate,
        lastMeanNdvi: analysisResult?.meanNDVI ?? existing?.lastMeanNdvi,
        createdAt: existing?.createdAt,
      });

      setActiveFieldId(saved.id);
      setSavedFields((prev) => [saved, ...prev.filter((f) => f.id !== saved.id)]);
      setSaveFeedback(
        user?.uid
          ? 'Field boundary saved privately to your Krishi Rakshak account.'
          : 'Field saved on this device. Sign in to sync across devices.',
      );
      return saved;
    } catch (err: any) {
      setErrorMessage(err.message || 'Could not save field.');
      return null;
    } finally {
      setIsSavingField(false);
    }
  };

  const handleDeleteField = async (fieldId: string) => {
    try {
      await satelliteFirestore.deleteField(user?.uid, fieldId);
      const remaining = savedFields.filter((f) => f.id !== fieldId);
      setSavedFields(remaining);
      if (activeFieldId === fieldId) {
        if (remaining.length > 0) {
          applyFieldToEditor(remaining[0]);
        } else {
          setActiveFieldId(null);
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Could not delete field.');
    }
  };

  // Run Real Satellite Analysis + Historical Multi-Date + Predictive
  const handleAnalyzeFarm = async (periodOverride?: number) => {
    setIsAnalyzing(true);
    setErrorMessage(null);
    setSaveFeedback(null);
    abortControllerRef.current = new AbortController();

    const period = periodOverride || selectedPeriod;
    const cropClean = selectedCrop === 'Unknown / Unspecified' ? undefined : selectedCrop;
    const stageClean = growthStage === 'Not specified' ? undefined : growthStage;

    try {
      const farmPayload = {
        farmId: activeFieldId || undefined,
        center,
        polygon: mode === 'polygon' && polygon.length >= 3 ? polygon : undefined,
        radiusMeters: mode === 'point' ? radiusMeters : undefined,
        cropType: cropClean,
        growthStage: stageClean,
        farmName,
        language,
        dateRangeDays,
      };

      const res = await analyzeFarm(farmPayload, abortControllerRef.current.signal);
      setAnalysisResult(res);
      setActiveMapLayer(res.ndviOverlay ? 'ndvi' : res.trueColorOverlay ? 'trueColor' : 'ndvi');

      if (res.dataQuality === 'UNAVAILABLE') {
        setErrorMessage(
          res.qualityReason ||
            'No cloud-free Copernicus Sentinel-2 or Landsat observation was found within the selected window. Try expanding the window to 90 days.',
        );
      } else if (activeFieldId) {
        // Persist real observation record and update field metadata
        satelliteFirestore
          .saveObservationSnapshot(user?.uid, activeFieldId, res)
          .catch((e) => console.warn('[Satellite] Snapshot save skipped:', e));
        satelliteFirestore
          .updateFieldLastObservation(user?.uid, activeFieldId, res.formattedDate, res.meanNDVI)
          .catch(() => {});
        setSavedFields((prev) =>
          prev.map((f) =>
            f.id === activeFieldId
              ? { ...f, lastObservationDate: res.formattedDate, lastMeanNdvi: res.meanNDVI }
              : f,
          ),
        );
      }

      // Fetch real historical observations & weather correlation
      try {
        const hist = await getFarmHistory(
          { ...farmPayload, periodDays: period },
          abortControllerRef.current.signal,
        );
        if (hist && hist.success) {
          setHistoryResult(hist);
          setActiveComparison(hist.comparison || null);
        }
      } catch (histErr) {
        console.warn('[Satellite Page] History retrieval warning:', histErr);
      }

      // Fetch Phase 3 Predictive Outlook
      try {
        const pred = await fetchPredictiveIntelligence(farmPayload, abortControllerRef.current.signal);
        if (pred && pred.success) {
          setPredictiveResult(pred);
        }
      } catch (predErr) {
        console.warn('[Satellite Page] Predictive outlook warning:', predErr);
      }
    } catch (err: any) {
      if (err.name === 'AbortError') return;
      setErrorMessage(err.message || 'Satellite processing is temporarily unavailable. Please try again.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handlePeriodChange = async (days: number) => {
    setSelectedPeriod(days);
    if (!analysisResult) return;
    try {
      const cropClean = selectedCrop === 'Unknown / Unspecified' ? undefined : selectedCrop;
      const stageClean = growthStage === 'Not specified' ? undefined : growthStage;
      const hist = await getFarmHistory({
        center,
        polygon: mode === 'polygon' && polygon.length >= 3 ? polygon : undefined,
        radiusMeters: mode === 'point' ? radiusMeters : undefined,
        cropType: cropClean,
        growthStage: stageClean,
        farmName,
        language,
        periodDays: days,
      });
      if (hist && hist.success) {
        setHistoryResult(hist);
        setActiveComparison(hist.comparison || null);
      }
    } catch (e) {
      console.error('Failed to reload history for period:', e);
    }
  };

  const handleCompareObservations = async (obsAId: string, obsBId: string) => {
    setIsComparing(true);
    setErrorMessage(null);
    try {
      const res = await compareSatelliteObservations({
        center,
        polygon: mode === 'polygon' && polygon.length >= 3 ? polygon : undefined,
        radiusMeters: mode === 'point' ? radiusMeters : undefined,
        observationAId: obsAId,
        observationBId: obsBId,
      });
      if (res.success && res.comparison) {
        setActiveComparison(res.comparison);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Could not compare those two observations.');
    } finally {
      setIsComparing(false);
    }
  };

  const handleSelectMapLayer = (layer: SatelliteMapLayer) => {
    setActiveMapLayer(layer);
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleAlertFrequencyChange = async (freq: SatelliteAlertFrequency) => {
    setAlertFrequency(freq);
    setIsMonitoringEnabled(freq !== 'off');
    if (activeFieldId) {
      await satelliteFirestore.updateFieldAlertFrequency(user?.uid, activeFieldId, freq).catch(() => {});
      setSavedFields((prev) =>
        prev.map((f) => (f.id === activeFieldId ? { ...f, alertFrequency: freq } : f)),
      );
    }
  };

  const handleToggleMonitoring = async (enabled: boolean) => {
    setIsMonitoringEnabled(enabled);
    try {
      await toggleFarmMonitoring(
        activeFieldId || `farm_${center.lat.toFixed(3)}_${center.lng.toFixed(3)}`,
        enabled,
      );
    } catch (e) {
      console.error('Monitoring toggle error:', e);
    }
  };

  const handleCancelAnalysis = () => {
    abortControllerRef.current?.abort();
    setIsAnalyzing(false);
  };

  const currentChangeOverlay = activeComparison?.changeOverlay ?? historyResult?.comparison?.changeOverlay ?? null;

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-12">
      {/* 1. HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#176B4D] dark:text-emerald-400">
            <Satellite className="w-4 h-4" />
            <span>{t('sat.eyebrow')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mt-0.5">
            {t('sat.title')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
            {t('sat.subtitle')}
          </p>
        </div>

        <Link
          href="/"
          className="ghost-button header-action self-start sm:self-auto"
          data-testid="link-back-home"
        >
          <ArrowLeft size={16} /> <span>{t('common.backHome')}</span>
        </Link>
      </div>

      {/* 2. MY SAVED FIELDS BAR (Multi-Field Manager) */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <span>{t('sat.myFields')} ({savedFields.length})</span>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#176B4D] dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                <ShieldCheck className="w-3 h-3" /> {t('sat.coordinates')}
              </span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {t('sat.noFieldSelected')}
            </p>
          </div>

          <button
            type="button"
            onClick={handleStartNewField}
            className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-[#176B4D] dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-1.5"
            data-testid="btn-add-new-field"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('sat.addField')}</span>
          </button>
        </div>

        {savedFields.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {savedFields.map((field) => {
              const isActive = activeFieldId === field.id;
              return (
                <div
                  key={field.id}
                  onClick={() => applyFieldToEditor(field)}
                  className={`p-3 rounded-xl border cursor-pointer transition-colors flex flex-col justify-between gap-2 ${
                    isActive
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-[#176B4D]'
                      : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                        {field.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {field.location} &bull; {field.cropType !== 'Unknown / Unspecified' ? field.cropType : 'Crop unspecified'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteField(field.id);
                      }}
                      className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      title="Delete saved field"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-600 dark:text-slate-300 border-t border-slate-200/80 dark:border-slate-700/80 pt-1.5">
                    <span>
                      {field.areaAcres} ac ({field.mode === 'polygon' ? `${field.polygon.length} pts` : `${field.radiusMeters}m`})
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-400" />
                      {field.lastObservationDate ? field.lastObservationDate : 'Not scanned yet'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. FIELD LOCATION & BOUNDARY SETUP */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3.5">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {/* GPS Detect */}
          <button
            type="button"
            onClick={handleUseMyLocation}
            className="px-4 py-2.5 rounded-xl bg-[#176B4D] hover:bg-emerald-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm"
            data-testid="btn-use-my-location"
          >
            <Navigation className="w-4 h-4 shrink-0" />
            <span>{t('sat.detectGps')}</span>
          </button>

          {/* Draw Polygon Toggle */}
          <button
            type="button"
            onClick={() => setMode(mode === 'polygon' ? 'point' : 'polygon')}
            className={`px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 border transition-colors ${
              mode === 'polygon'
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-200'
            }`}
            data-testid="btn-select-farm-polygon"
          >
            <Pencil className="w-4 h-4 shrink-0" />
            <span>{t('sat.drawField')}</span>
          </button>

          {/* Village / Farm Search */}
          <div className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchResults.length > 0 && setShowSearchDropdown(true)}
              placeholder={t('sat.searchVillage')}
              className="w-full pl-9 pr-8 py-2.5 text-xs sm:text-sm rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#176B4D]"
              data-testid="input-search-farm"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchResults([]);
                }}
                className="absolute right-2.5 top-3 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {showSearchDropdown && searchResults.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-[500] max-h-60 overflow-y-auto">
                {searchResults.map((res, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectSearchResult(res)}
                    className="w-full text-left p-2.5 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 border-b border-slate-100 dark:border-slate-800 last:border-b-0 text-xs text-slate-800 dark:text-slate-200 flex items-start gap-2"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[#176B4D] shrink-0 mt-0.5" />
                    <span className="line-clamp-2">{res.display_name}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Manual State, District & Field Name Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
              {t('sat.fieldName')}
            </label>
            <input
              type="text"
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              placeholder={t('sat.fieldName')}
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#176B4D]"
              data-testid="input-field-name"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
              {t('predictor.selectState')}
            </label>
            <div className="relative">
              <select
                value={selectedState}
                onChange={(e) => handleStateChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white appearance-none"
              >
                {Object.keys(INDIAN_STATES_COORDS).map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 block mb-1">
              District {selectedState === 'Karnataka' ? '(Karnataka)' : '(Optional)'}
            </label>
            {selectedState === 'Karnataka' ? (
              <div className="relative">
                <select
                  value={selectedDistrict}
                  onChange={(e) => handleDistrictChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white appearance-none"
                >
                  {Object.keys(KARNATAKA_DISTRICTS_COORDS).map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-2.5 pointer-events-none" />
              </div>
            ) : (
              <input
                type="text"
                value={selectedDistrict}
                onChange={(e) => setSelectedDistrict(e.target.value)}
                placeholder="Enter district name"
                className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white"
              />
            )}
          </div>
        </div>

        {/* Selected Coordinates & Area Strip */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600 dark:text-slate-300 font-mono tabular-nums">
            <span className="font-sans font-bold text-slate-900 dark:text-white flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#176B4D]" />
              <span>{locationLabel}</span>
            </span>
            <span>
              {t('sat.coordinates')}: <strong>{center.lat.toFixed(4)}, {center.lng.toFixed(4)}</strong>
            </span>
            <span>
              {t('sat.approxArea')}: <strong>{calculatedArea.acres} {t('unit.acre')}</strong> ({calculatedArea.hectares} {t('unit.hectare')})
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {mode === 'point' && (
              <div className="flex items-center gap-1 text-slate-500">
                <span className="text-[11px] font-semibold">Radius:</span>
                {[150, 300, 500, 1000].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRadiusMeters(r)}
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold font-mono ${
                      radiusMeters === r
                        ? 'bg-[#176B4D] text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {r >= 1000 ? '1km' : `${r}m`}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={isSavingField}
              onClick={handleSaveField}
              className="px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 text-xs font-bold flex items-center gap-1.5"
              data-testid="btn-save-field"
            >
              {isSavingField ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{t('common.save')}</span>
            </button>
          </div>
        </div>

        {saveFeedback && (
          <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#176B4D] shrink-0" />
            <span>{saveFeedback}</span>
          </div>
        )}
      </div>

      {/* 4. INTERACTIVE SATELLITE MAP */}
      <div ref={mapSectionRef}>
        <FarmMap
          center={center}
          polygon={polygon}
          radiusMeters={radiusMeters}
          mode={mode}
          onLocationSelect={(pt) => {
            setCenter(pt);
            setErrorMessage(null);
          }}
          onPolygonChange={(newPoly) => {
            setPolygon(newPoly);
            if (newPoly.length >= 3) {
              setMode('polygon');
              const avgLat = newPoly.reduce((s, p) => s + p.lat, 0) / newPoly.length;
              const avgLng = newPoly.reduce((s, p) => s + p.lng, 0) / newPoly.length;
              setCenter({ lat: Number(avgLat.toFixed(6)), lng: Number(avgLng.toFixed(6)) });
            }
          }}
          analysisResult={analysisResult}
          activeLayerType={activeMapLayer}
          onLayerTypeChange={setActiveMapLayer}
          changeOverlayUrl={currentChangeOverlay?.dataUrl || null}
          changeOverlayBounds={currentChangeOverlay?.bounds || null}
        />
      </div>

      {/* 5. CROP, GROWTH STAGE & OBSERVATION WINDOW */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
            {t('sat.cropType')} ({t('common.optional')})
          </label>
          <div className="relative">
            <select
              value={selectedCrop}
              onChange={(e) => setSelectedCrop(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white appearance-none"
            >
              {CROP_OPTIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
            {t('sat.growthStage')} ({t('common.optional')})
          </label>
          <div className="relative">
            <select
              value={growthStage}
              onChange={(e) => setGrowthStage(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white appearance-none"
            >
              {CROP_GROWTH_STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
          </div>
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
            {t('sat.lastObservation')}
          </label>
          <div className="relative">
            <select
              value={dateRangeDays}
              onChange={(e) => setDateRangeDays(parseInt(e.target.value, 10))}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-semibold text-slate-900 dark:text-white appearance-none"
            >
              <option value={30}>30 {t('predictor.days30')}</option>
              <option value={60}>60</option>
              <option value={75}>75</option>
              <option value={90}>90</option>
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-3 top-3 pointer-events-none" />
          </div>
        </div>
      </div>

      {/* 6. PRIMARY ANALYZE ACTION */}
      {!isAnalyzing ? (
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <button
            type="button"
            onClick={() => handleAnalyzeFarm()}
            className="w-full sm:flex-1 py-4 px-6 rounded-2xl bg-[#176B4D] hover:bg-emerald-700 text-white font-black text-sm sm:text-base shadow-md transition-colors flex items-center justify-center gap-2.5"
            data-testid="btn-analyze-farm"
          >
            <Satellite className="w-5 h-5" />
            <span>{t('sat.runScan')}</span>
          </button>

          {analysisResult && (
            <button
              type="button"
              onClick={() => handleAnalyzeFarm()}
              className="w-full sm:w-auto px-5 py-4 rounded-2xl bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-sm flex items-center justify-center gap-2 border border-slate-200 dark:border-slate-700"
            >
              <RefreshCw className="w-4 h-4" />
              <span>{t('common.refresh')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="p-5 rounded-2xl bg-slate-900 text-white border border-emerald-500/40 shadow-md space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
              <div>
                <h3 className="text-sm sm:text-base font-black text-white">
                  {t('sat.analyzingSatellite')}
                </h3>
                <p className="text-xs text-emerald-300 font-medium">
                  {LOADING_STEPS[loadingStepIndex]}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCancelAnalysis}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-rose-600 text-slate-200 text-xs font-bold border border-slate-700"
            >
              {t('common.cancel')}
            </button>
          </div>

          <div className="grid grid-cols-6 gap-2">
            {LOADING_STEPS.map((_, idx) => (
              <div
                key={idx}
                className={`h-1.5 rounded-full transition-colors ${
                  idx <= loadingStepIndex ? 'bg-emerald-400' : 'bg-slate-800'
                }`}
              />
            ))}
          </div>
        </div>
      )}

      {/* 7. ERROR / NOTICE BANNER */}
      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-950 dark:text-rose-200 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="flex-1 text-xs leading-relaxed">
            <strong className="block text-rose-800 dark:text-rose-300 mb-0.5">Notice</strong>
            {errorMessage}
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-500 hover:text-rose-700 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 8. COMPLETE GEOSPATIAL INTELLIGENCE DASHBOARD */}
      {analysisResult && analysisResult.success && (
        <FarmDashboard
          data={analysisResult}
          historyData={historyResult}
          predictiveData={predictiveResult}
          activeComparison={activeComparison}
          locationLabel={locationLabel}
          growthStage={growthStage}
          onRefresh={() => handleAnalyzeFarm()}
          selectedPeriod={selectedPeriod}
          onPeriodChange={handlePeriodChange}
          onCompareObservations={handleCompareObservations}
          isComparing={isComparing}
          onSelectMapLayer={handleSelectMapLayer}
          isMonitoringEnabled={isMonitoringEnabled}
          onToggleMonitoring={handleToggleMonitoring}
          alertFrequency={alertFrequency}
          onAlertFrequencyChange={handleAlertFrequencyChange}
        />
      )}
    </div>
  );
};
