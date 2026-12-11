import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Box,
  Calendar,
  CloudCheck,
  Compass,
  Droplets,
  FlaskConical,
  IndianRupee,
  LayoutDashboard,
  Package,
  Satellite,
  ShieldAlert,
  Sparkles,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useFirebaseAuth } from '@/components/firebase-auth-context';
import { useLocationService } from '@/components/location-context';
import {
  satelliteFirestore,
  type SavedFarmField,
  type SavedSatelliteObservation,
} from '@/lib/satellite-firestore';
import {
  computeCropProgress,
  computeSmartIrrigationAdvisory,
  generateDynamicCropCalendar,
  generateSmartFarmAlerts,
} from '@/lib/smart-farm-agronomy';
import { smartFarmStore } from '@/lib/smart-farm-store';
import type {
  AlertPreferences,
  CropCalendarEntry,
  CropObservation,
  FarmActivityLog,
  FarmAlertType,
  FarmCrop,
  FarmExpense,
  FarmLayoutZone,
  FarmProfile,
  FarmResource,
  IrrigationRecord,
  SmartFarmPlanReport,
  SmartFarmTab,
  SoilReport,
  YieldEstimateRecord,
} from '@/lib/smart-farm-types';
import { SmartFarmOverview } from '@/components/smart-farm/SmartFarmOverview';
import { FarmPlannerModule } from '@/components/smart-farm/FarmPlannerModule';
import { CropPlannerModule } from '@/components/smart-farm/CropPlannerModule';
import { CropCalendarModule } from '@/components/smart-farm/CropCalendarModule';
import { IrrigationModule } from '@/components/smart-farm/IrrigationModule';
import { SoilNutrientModule } from '@/components/smart-farm/SoilNutrientModule';
import { CropHealthModule } from '@/components/smart-farm/CropHealthModule';
import { SatelliteWeatherHub } from '@/components/smart-farm/SatelliteWeatherHub';
import { ResourcesModule } from '@/components/smart-farm/ResourcesModule';
import { YieldProfitModule } from '@/components/smart-farm/YieldProfitModule';
import { AlertsModule } from '@/components/smart-farm/AlertsModule';
import { FarmLayoutVisualizer } from '@/components/smart-farm/FarmLayoutVisualizer';
import { SmartFarmAssistant } from '@/components/smart-farm/SmartFarmAssistant';

export interface FarmCropConfig {
  farmName: string;
  cropName: string;
  plantingDate: string;
  totalDays: number;
  fieldArea: string;
}

const TABS: Array<{
  id: SmartFarmTab;
  labelKey: string;
  fallback: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', labelKey: 'sf.tab.overview', fallback: 'My Farm', icon: LayoutDashboard },
  { id: 'planner', labelKey: 'sf.tab.planner', fallback: 'Farm Planner', icon: Compass },
  { id: 'crops', labelKey: 'sf.tab.crops', fallback: 'Crop Planner', icon: Sprout },
  { id: 'irrigation', labelKey: 'sf.tab.irrigation', fallback: 'Smart Irrigation', icon: Droplets },
  { id: 'soil', labelKey: 'sf.tab.soil', fallback: 'Soil & Nutrients', icon: FlaskConical },
  { id: 'calendar', labelKey: 'sf.tab.calendar', fallback: 'Crop Calendar', icon: Calendar },
  { id: 'health', labelKey: 'sf.tab.health', fallback: 'Crop Health', icon: ShieldAlert },
  { id: 'satellite_weather', labelKey: 'sf.tab.satelliteWeather', fallback: 'Satellite & Weather', icon: Satellite },
  { id: 'resources', labelKey: 'sf.tab.resources', fallback: 'Resources', icon: Package },
  { id: 'yield', labelKey: 'sf.tab.yield', fallback: 'Yield Estimator', icon: TrendingUp },
  { id: 'profit', labelKey: 'sf.tab.profit', fallback: 'Profit Analyzer', icon: IndianRupee },
  { id: 'alerts', labelKey: 'sf.tab.alerts', fallback: 'Alerts', icon: Bell },
  { id: 'farm3d', labelKey: 'sf.tab.farm3d', fallback: '3D Farm View', icon: Box },
  { id: 'ai', labelKey: 'sf.tab.ai', fallback: 'Smart Farm AI', icon: Sparkles },
];

export function TrackerPage() {
  const { t } = useI18n();
  const { user } = useFirebaseAuth();
  const { location, weather, weatherLoading, refreshWeather } = useLocationService();

  const initial = useMemo(() => smartFarmStore.loadLocalSnapshot(), []);

  const [activeTab, setActiveTab] = useState<SmartFarmTab>('overview');
  const [profile, setProfile] = useState<FarmProfile>(initial.profile);
  const [crops, setCrops] = useState<FarmCrop[]>(initial.crops);
  const [activeCropId, setActiveCropId] = useState<string>(initial.crops[0]?.id || '');
  const [calendar, setCalendar] = useState<CropCalendarEntry[]>(initial.calendar);
  const [soilReports, setSoilReports] = useState<SoilReport[]>(initial.soilReports);
  const [irrigationRecords, setIrrigationRecords] = useState<IrrigationRecord[]>(initial.irrigationRecords);
  const [resources, setResources] = useState<FarmResource[]>(initial.resources);
  const [expenses, setExpenses] = useState<FarmExpense[]>(initial.expenses);
  const [observations, setObservations] = useState<CropObservation[]>(initial.observations);
  const [yieldEstimates, setYieldEstimates] = useState<YieldEstimateRecord[]>(initial.yieldEstimates);
  const [activities, setActivities] = useState<FarmActivityLog[]>(initial.activities);
  const [alertPrefs, setAlertPrefs] = useState<AlertPreferences>(initial.alertPrefs);
  const [lastPlan, setLastPlan] = useState<SmartFarmPlanReport | null>(initial.lastPlan);
  const [dismissedAlerts, setDismissedAlerts] = useState<string[]>(initial.dismissedAlerts);

  const [savedFields, setSavedFields] = useState<SavedFarmField[]>([]);
  const [satelliteObs, setSatelliteObs] = useState<SavedSatelliteObservation[]>([]);
  const [cloudSynced, setCloudSynced] = useState(false);

  const activeCrop = useMemo(
    () => crops.find((c) => c.id === activeCropId) || crops[0] || null,
    [crops, activeCropId],
  );

  // Hydrate Smart Farming collections from Firestore when signed in
  useEffect(() => {
    let mounted = true;
    if (!user?.uid) {
      setCloudSynced(false);
      return;
    }
    void smartFarmStore.hydrateFromFirestore().then((hydrated) => {
      if (!mounted || !hydrated) return;
      if (hydrated.profile) setProfile(hydrated.profile);
      if (hydrated.crops && hydrated.crops.length > 0) {
        setCrops(hydrated.crops);
        setActiveCropId((prev) =>
          hydrated.crops!.some((c) => c.id === prev) ? prev : hydrated.crops![0].id,
        );
      }
      if (hydrated.calendar) setCalendar(hydrated.calendar);
      if (hydrated.soilReports) setSoilReports(hydrated.soilReports);
      if (hydrated.irrigationRecords) setIrrigationRecords(hydrated.irrigationRecords);
      if (hydrated.resources) setResources(hydrated.resources);
      if (hydrated.expenses) setExpenses(hydrated.expenses);
      if (hydrated.observations) setObservations(hydrated.observations);
      if (hydrated.yieldEstimates) setYieldEstimates(hydrated.yieldEstimates);
      if (hydrated.activities) setActivities(hydrated.activities);
      setCloudSynced(true);
    });
    return () => {
      mounted = false;
    };
  }, [user?.uid]);

  // Load saved satellite fields & recent observations (reusing Satellite Monitoring module directly)
  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const fields = await satelliteFirestore.listSavedFields(user?.uid);
        if (!mounted) return;
        setSavedFields(fields);
        if (fields.length > 0) {
          const allObsArrays = await Promise.all(
            fields.slice(0, 4).map((f) => satelliteFirestore.listFieldObservations(user?.uid, f.id)),
          );
          if (!mounted) return;
          const merged = allObsArrays
            .flat()
            .sort((a, b) => Date.parse(b.observationDate || b.createdAt) - Date.parse(a.observationDate || a.createdAt));
          setSatelliteObs(merged);
        } else {
          setSatelliteObs([]);
        }
      } catch {
        // Non-fatal fallback
      }
    })();
    return () => {
      mounted = false;
    };
  }, [user?.uid]);

  // Keep HomeTrackerSummary legacy widget synced with active farm & crop
  useEffect(() => {
    if (activeCrop) {
      smartFarmStore.syncLegacyHomeTracker(profile, activeCrop);
    }
  }, [profile, activeCrop]);

  const latestSatellite = satelliteObs[0] || null;

  const latestLoggedMoisture = useMemo(() => {
    const rec = irrigationRecords.find(
      (r) => (!activeCrop || r.farmCropId === activeCrop.id) && typeof r.soilMoistureReading === 'number',
    );
    return rec?.soilMoistureReading ?? null;
  }, [irrigationRecords, activeCrop]);

  const irrigationAdvisory = useMemo(
    () =>
      computeSmartIrrigationAdvisory({
        crop: activeCrop,
        areaAcres: activeCrop?.areaAcres || profile.areaAcres,
        soilType: profile.soilType,
        method: profile.irrigationType,
        weather,
        latestSoilMoistureSensor: latestLoggedMoisture,
        lastIrrigationDate:
          irrigationRecords.find((r) => !activeCrop || r.farmCropId === activeCrop.id)?.date || null,
      }),
    [activeCrop, profile, weather, latestLoggedMoisture, irrigationRecords],
  );

  const activeAlerts = useMemo(() => {
    const all = generateSmartFarmAlerts({
      prefs: alertPrefs,
      activeCrop,
      calendarEntries: calendar,
      weather,
      irrigationAdvisory,
      soilReports,
      resources,
      observations,
      satelliteObs,
      profile,
    });
    return all.filter((a) => !dismissedAlerts.includes(a.id));
  }, [
    alertPrefs,
    activeCrop,
    calendar,
    weather,
    irrigationAdvisory,
    soilReports,
    resources,
    observations,
    satelliteObs,
    profile,
    dismissedAlerts,
  ]);

  // Grounded context snapshot for Krishi Smart Farm AI (Module 15)
  const farmContextForAI = useMemo(() => {
    const prog = activeCrop ? computeCropProgress(activeCrop) : null;
    const totalExp = expenses
      .filter((e) => !activeCrop || e.farmCropId === activeCrop.id)
      .reduce((acc, e) => acc + (Number(e.amountInr) || 0), 0);
    return {
      farmProfile: {
        farmName: profile.farmName,
        location: [profile.locationName, profile.district, profile.state].filter(Boolean).join(', ') || location?.formattedAddress || 'Not specified',
        areaAcres: profile.areaAcres,
        soilType: profile.soilType,
        waterAvailability: profile.waterAvailability,
        irrigationType: profile.irrigationType,
        farmingMethod: profile.farmingMethod,
        previousCrop: profile.previousCrop,
      },
      activeCrop: activeCrop
        ? {
            cropName: activeCrop.cropName,
            scientificName: activeCrop.scientificName,
            areaAcres: activeCrop.areaAcres,
            sowingDate: activeCrop.sowingDate,
            durationDays: activeCrop.durationDays,
            stage: prog?.stageLabel,
            daysSinceSowing: prog?.daysSinceSowing,
            daysRemaining: prog?.daysRemaining,
          }
        : null,
      latestSoilReport: soilReports[0]
        ? {
            sampleDate: soilReports[0].sampleDate,
            ph: soilReports[0].ph ?? 'Not measured',
            ec: soilReports[0].ec ?? 'Not measured',
            organicCarbon: soilReports[0].organicCarbon ?? 'Not measured',
            nitrogen: soilReports[0].nitrogen ?? 'Not measured',
            phosphorus: soilReports[0].phosphorus ?? 'Not measured',
            potassium: soilReports[0].potassium ?? 'Not measured',
            moisturePercent: soilReports[0].moisturePercent ?? 'Not measured',
          }
        : 'No soil lab report entered',
      liveWeather: weather
        ? {
            source: 'Open-Meteo forecast',
            temperatureC: Math.round(weather.current.temperature),
            humidityPercent: Math.round(weather.current.humidity),
            windKmh: Math.round(weather.current.windSpeed),
            next3DayRainMm: irrigationAdvisory.rainExpected3DaysMm,
          }
        : 'Not available',
      irrigationAdvisory: {
        mode: irrigationAdvisory.dataSourceMode,
        recommendation: irrigationAdvisory.summaryTitle,
        nextDate: irrigationAdvisory.nextSuggestedDate,
        estimatedLitersTotal: irrigationAdvisory.totalEstimatedLiters,
      },
      latestSatelliteObservation: latestSatellite
        ? {
            date: latestSatellite.observationDate,
            meanNDVI: latestSatellite.meanNDVI,
            meanNDMI: latestSatellite.meanNDMI,
            stressAreaPercent: latestSatellite.stressAreaPercentage,
            healthLabel: latestSatellite.healthLabel,
          }
        : 'No Sentinel-2 observation recorded',
      unresolvedHealthObservations: observations
        .filter((o) => o.status !== 'resolved')
        .slice(0, 3)
        .map((o) => ({ date: o.date, crop: o.cropName, symptoms: o.symptoms, severity: o.severity })),
      lowStockResources: resources
        .filter((r) => r.quantity <= r.lowStockThreshold)
        .map((r) => `${r.name}: ${r.quantity} ${r.unit}`),
      loggedExpensesInr: totalExp,
    };
  }, [
    profile,
    location,
    activeCrop,
    soilReports,
    weather,
    irrigationAdvisory,
    latestSatellite,
    observations,
    resources,
    expenses,
  ]);

  // Mutations
  const uid = user?.uid || 'local_farmer';

  const handleSaveProfile = useCallback(async (next: FarmProfile) => {
    const saved = await smartFarmStore.saveProfile(next);
    setProfile(saved);
  }, []);

  const handleSavePlan = useCallback((plan: SmartFarmPlanReport) => {
    setLastPlan(plan);
    smartFarmStore.saveLocalOnly('lastPlan', plan);
  }, []);

  const handleAddCrop = useCallback(
    async (input: {
      cropName: string;
      scientificName?: string;
      variety?: string;
      category?: string;
      areaAcres?: number;
      sowingDate?: string;
      durationDays?: number;
      season?: string;
    }) => {
      const now = new Date().toISOString();
      const newCrop: FarmCrop = {
        id: `crop_${Date.now()}`,
        userId: uid,
        farmProfileId: profile.id,
        cropName: input.cropName.slice(0, 140),
        scientificName: input.scientificName,
        variety: input.variety,
        category: input.category || 'Agricultural Crop',
        areaAcres: input.areaAcres || Math.max(0.5, Number((profile.areaAcres / 2).toFixed(1))),
        sowingDate: input.sowingDate || new Date().toISOString().split('T')[0],
        durationDays: input.durationDays || 115,
        season: input.season || 'Current Season',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      };
      const nextCrops = [newCrop, ...crops];
      setCrops(nextCrops);
      setActiveCropId(newCrop.id);
      await smartFarmStore.saveDoc('farm_crops', 'crops', nextCrops, newCrop);

      // Generate dynamic 11-stage crop calendar immediately
      const stages = generateDynamicCropCalendar(newCrop, uid);
      const nextCal = [...stages, ...calendar];
      setCalendar(nextCal);
      smartFarmStore.saveLocalOnly('calendar', nextCal);
      if (user?.uid) {
        await Promise.all(
          stages.map((st) => smartFarmStore.saveDoc('crop_calendars', 'calendar', nextCal, st)),
        );
      }
    },
    [uid, profile.id, profile.areaAcres, crops, calendar, user?.uid],
  );

  const handleDeleteCrop = useCallback(
    async (cropId: string) => {
      const remaining = crops.filter((c) => c.id !== cropId);
      setCrops(remaining);
      if (activeCropId === cropId) {
        setActiveCropId(remaining[0]?.id || '');
      }
      await smartFarmStore.removeDoc('farm_crops', 'crops', remaining, cropId);
    },
    [crops, activeCropId],
  );

  const handleToggleCalendarComplete = useCallback(
    async (entry: CropCalendarEntry) => {
      const updated: CropCalendarEntry = {
        ...entry,
        completed: !entry.completed,
        completedAt: !entry.completed ? new Date().toISOString() : undefined,
      };
      const next = calendar.map((c) => (c.id === entry.id ? updated : c));
      setCalendar(next);
      await smartFarmStore.saveDoc('crop_calendars', 'calendar', next, updated);
    },
    [calendar],
  );

  const handleToggleCalendarReminder = useCallback(
    async (entry: CropCalendarEntry) => {
      const updated: CropCalendarEntry = { ...entry, reminderEnabled: !entry.reminderEnabled };
      const next = calendar.map((c) => (c.id === entry.id ? updated : c));
      setCalendar(next);
      await smartFarmStore.saveDoc('crop_calendars', 'calendar', next, updated);
    },
    [calendar],
  );

  const handleAddCustomCalendarEntry = useCallback(
    async (input: { farmCropId: string; title: string; description: string; dueDate: string }) => {
      const targetCrop = crops.find((c) => c.id === input.farmCropId);
      const diff = targetCrop
        ? Math.round(
            (new Date(`${input.dueDate}T00:00:00`).getTime() -
              new Date(`${targetCrop.sowingDate}T00:00:00`).getTime()) /
              (1000 * 60 * 60 * 24),
          )
        : 0;
      const item: CropCalendarEntry = {
        id: `cal_custom_${Date.now()}`,
        userId: uid,
        farmCropId: input.farmCropId,
        stageKey: 'custom',
        title: input.title,
        description: input.description,
        dueDate: input.dueDate,
        dayOffset: Number.isFinite(diff) ? diff : 0,
        completed: false,
        isCustom: true,
        reminderEnabled: true,
        createdAt: new Date().toISOString(),
      };
      const next = [...calendar, item];
      setCalendar(next);
      await smartFarmStore.saveDoc('crop_calendars', 'calendar', next, item);
    },
    [crops, uid, calendar],
  );

  const handleDeleteCalendarEntry = useCallback(
    async (entryId: string) => {
      const remaining = calendar.filter((c) => c.id !== entryId);
      setCalendar(remaining);
      await smartFarmStore.removeDoc('crop_calendars', 'calendar', remaining, entryId);
    },
    [calendar],
  );

  const handleRegenerateCalendar = useCallback(
    async (crop: FarmCrop) => {
      const others = calendar.filter((c) => c.farmCropId !== crop.id || c.isCustom);
      const fresh = generateDynamicCropCalendar(crop, uid);
      const next = [...fresh, ...others];
      setCalendar(next);
      smartFarmStore.saveLocalOnly('calendar', next);
      if (user?.uid) {
        await Promise.all(
          fresh.map((st) => smartFarmStore.saveDoc('crop_calendars', 'calendar', next, st)),
        );
      }
    },
    [calendar, uid, user?.uid],
  );

  const handleLogActivity = useCallback(
    async (input: {
      farmCropId: string;
      date: string;
      category: string;
      title: string;
      notes: string;
    }) => {
      const item: FarmActivityLog = {
        id: `act_${Date.now()}`,
        userId: uid,
        ...input,
        createdAt: new Date().toISOString(),
      };
      const next = [item, ...activities];
      setActivities(next);
      await smartFarmStore.saveDoc('farm_activity_logs', 'activities', next, item);
    },
    [uid, activities],
  );

  const handleAddIrrigation = useCallback(
    async (input: {
      farmCropId: string;
      date: string;
      method: 'drip' | 'sprinkler' | 'surface' | 'manual';
      durationMinutes: number;
      estimatedLiters: number;
      soilMoistureReading?: number;
      notes: string;
    }) => {
      const item: IrrigationRecord = {
        id: `irr_${Date.now()}`,
        userId: uid,
        ...input,
        createdAt: new Date().toISOString(),
      };
      const next = [item, ...irrigationRecords].sort((a, b) => b.date.localeCompare(a.date));
      setIrrigationRecords(next);
      await smartFarmStore.saveDoc('irrigation_records', 'irrigation', next, item);
    },
    [uid, irrigationRecords],
  );

  const handleDeleteIrrigation = useCallback(
    async (id: string) => {
      const remaining = irrigationRecords.filter((r) => r.id !== id);
      setIrrigationRecords(remaining);
      await smartFarmStore.removeDoc('irrigation_records', 'irrigation', remaining, id);
    },
    [irrigationRecords],
  );

  const handleSaveSoilReport = useCallback(
    async (input: Omit<SoilReport, 'id' | 'userId' | 'createdAt'>) => {
      const item: SoilReport = {
        id: `soil_${Date.now()}`,
        userId: uid,
        ...input,
        createdAt: new Date().toISOString(),
      };
      const next = [item, ...soilReports].sort((a, b) => b.sampleDate.localeCompare(a.sampleDate));
      setSoilReports(next);
      await smartFarmStore.saveDoc('soil_reports', 'soil', next, item);
    },
    [uid, soilReports],
  );

  const handleDeleteSoilReport = useCallback(
    async (id: string) => {
      const remaining = soilReports.filter((r) => r.id !== id);
      setSoilReports(remaining);
      await smartFarmStore.removeDoc('soil_reports', 'soil', remaining, id);
    },
    [soilReports],
  );

  const handleAddObservation = useCallback(
    async (input: Omit<CropObservation, 'id' | 'userId' | 'createdAt'>) => {
      const item: CropObservation = {
        id: `obs_${Date.now()}`,
        userId: uid,
        ...input,
        createdAt: new Date().toISOString(),
      };
      const next = [item, ...observations];
      setObservations(next);
      // Keep local photoDataUrl on device only so Firestore docs stay lightweight & compliant
      await smartFarmStore.saveDoc('crop_observations', 'observations', next, item, ['photoDataUrl']);
    },
    [uid, observations],
  );

  const handleUpdateObservationStatus = useCallback(
    async (obs: CropObservation, status: CropObservation['status']) => {
      const updated: CropObservation = { ...obs, status };
      const next = observations.map((o) => (o.id === obs.id ? updated : o));
      setObservations(next);
      await smartFarmStore.saveDoc('crop_observations', 'observations', next, updated, ['photoDataUrl']);
    },
    [observations],
  );

  const handleDeleteObservation = useCallback(
    async (id: string) => {
      const remaining = observations.filter((o) => o.id !== id);
      setObservations(remaining);
      await smartFarmStore.removeDoc('crop_observations', 'observations', remaining, id);
    },
    [observations],
  );

  const handleSaveResource = useCallback(
    async (item: Omit<FarmResource, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => {
      const now = new Date().toISOString();
      const rec: FarmResource = {
        id: `res_${Date.now()}`,
        userId: uid,
        ...item,
        createdAt: now,
        updatedAt: now,
      };
      const next = [rec, ...resources];
      setResources(next);
      await smartFarmStore.saveDoc('farm_resources', 'resources', next, rec);
    },
    [uid, resources],
  );

  const handleUpdateResourceQuantity = useCallback(
    async (res: FarmResource, delta: number) => {
      const updated: FarmResource = {
        ...res,
        quantity: Math.max(0, Number((res.quantity + delta).toFixed(2))),
        updatedAt: new Date().toISOString(),
      };
      const next = resources.map((r) => (r.id === res.id ? updated : r));
      setResources(next);
      await smartFarmStore.saveDoc('farm_resources', 'resources', next, updated);
    },
    [resources],
  );

  const handleDeleteResource = useCallback(
    async (id: string) => {
      const remaining = resources.filter((r) => r.id !== id);
      setResources(remaining);
      await smartFarmStore.removeDoc('farm_resources', 'resources', remaining, id);
    },
    [resources],
  );

  const handleSaveYieldEstimate = useCallback(
    async (rec: Omit<YieldEstimateRecord, 'id' | 'userId' | 'createdAt'>) => {
      const item: YieldEstimateRecord = {
        id: `yld_${Date.now()}`,
        userId: uid,
        ...rec,
        createdAt: new Date().toISOString(),
      };
      const next = [item, ...yieldEstimates];
      setYieldEstimates(next);
      await smartFarmStore.saveDoc('yield_estimates', 'yields', next, item);
    },
    [uid, yieldEstimates],
  );

  const handleAddExpense = useCallback(
    async (exp: Omit<FarmExpense, 'id' | 'userId' | 'createdAt'>) => {
      const item: FarmExpense = {
        id: `exp_${Date.now()}`,
        userId: uid,
        ...exp,
        createdAt: new Date().toISOString(),
      };
      const next = [item, ...expenses].sort((a, b) => b.date.localeCompare(a.date));
      setExpenses(next);
      await smartFarmStore.saveDoc('farm_expenses', 'expenses', next, item);
    },
    [uid, expenses],
  );

  const handleDeleteExpense = useCallback(
    async (id: string) => {
      const remaining = expenses.filter((e) => e.id !== id);
      setExpenses(remaining);
      await smartFarmStore.removeDoc('farm_expenses', 'expenses', remaining, id);
    },
    [expenses],
  );

  const handleToggleAlertPref = useCallback(
    (key: FarmAlertType) => {
      const next = { ...alertPrefs, [key]: !alertPrefs[key] };
      setAlertPrefs(next);
      smartFarmStore.saveLocalOnly('alertPrefs', next);
    },
    [alertPrefs],
  );

  const handleDismissAlert = useCallback(
    (id: string) => {
      const next = Array.from(new Set([...dismissedAlerts, id]));
      setDismissedAlerts(next);
      smartFarmStore.saveLocalOnly('dismissedAlerts', next);
    },
    [dismissedAlerts],
  );

  const handleRestoreDismissedAlerts = useCallback(() => {
    setDismissedAlerts([]);
    smartFarmStore.saveLocalOnly('dismissedAlerts', []);
  }, []);

  const handleUpdateZones = useCallback(
    async (zones: FarmLayoutZone[]) => {
      const saved = await smartFarmStore.saveProfile({ ...profile, layoutZones: zones });
      setProfile(saved);
    },
    [profile],
  );

  return (
    <div className="page-wrap space-y-5 pb-16">
      {/* Top Smart Farming Intelligence Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-700">
            {t('sf.eyebrow' as never) || 'KRISHI RAKSHAK 2.0 · SMART FARMING INTELLIGENCE'}
          </span>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl">
            {t('sf.title' as never) || 'Smart Farming Command Center'}
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            {t('sf.subtitle' as never) ||
              'Plan crops, schedule weather-linked irrigation, analyze soil tests, track costs, and monitor field health.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
          {cloudSynced && (
            <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 font-semibold text-emerald-800">
              <CloudCheck className="h-3.5 w-3.5" /> Cloud Synced
            </span>
          )}
          {activeAlerts.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('alerts')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100 tabular-nums"
            >
              <Bell className="h-3.5 w-3.5" /> {activeAlerts.length} Alert{activeAlerts.length === 1 ? '' : 's'}
            </button>
          )}
        </div>
      </header>

      {/* Scrollable Single-Line Navigation Bar for All 14 Smart Farming Modules */}
      <nav
        aria-label="Smart Farming Modules"
        className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-1"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                isActive
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-stone-200 bg-white text-stone-700 hover:border-emerald-600/40 hover:bg-emerald-50/40'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{t(tab.labelKey as never) || tab.fallback}</span>
              {tab.id === 'alerts' && activeAlerts.length > 0 && (
                <span
                  className={`ml-0.5 tabular-nums text-[11px] font-bold ${
                    isActive ? 'text-emerald-100' : 'text-amber-700'
                  }`}
                >
                  ({activeAlerts.length})
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Active Module Viewport */}
      <main>
        {activeTab === 'overview' && (
          <SmartFarmOverview
            profile={profile}
            crops={crops}
            activeCrop={activeCrop}
            calendarEntries={calendar}
            expenses={expenses}
            soilReports={soilReports}
            irrigationAdvisory={irrigationAdvisory}
            alerts={activeAlerts}
            latestSatellite={latestSatellite}
            onSaveProfile={handleSaveProfile}
            onSelectActiveCrop={setActiveCropId}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'planner' && (
          <FarmPlannerModule
            profile={profile}
            savedPlan={lastPlan}
            onSaveProfile={handleSaveProfile}
            onSavePlan={handleSavePlan}
            onAddCropFromPlan={handleAddCrop}
          />
        )}

        {activeTab === 'crops' && (
          <CropPlannerModule
            profile={profile}
            onAddCropToFarm={handleAddCrop}
          />
        )}

        {activeTab === 'irrigation' && (
          <IrrigationModule
            profile={profile}
            activeCrop={activeCrop}
            weather={weather}
            records={irrigationRecords}
            onAddRecord={handleAddIrrigation}
            onDeleteRecord={handleDeleteIrrigation}
          />
        )}

        {activeTab === 'soil' && (
          <SoilNutrientModule
            profile={profile}
            activeCrop={activeCrop}
            soilReports={soilReports}
            onSaveSoilReport={handleSaveSoilReport}
            onDeleteSoilReport={handleDeleteSoilReport}
          />
        )}

        {activeTab === 'calendar' && (
          <CropCalendarModule
            crops={crops}
            activeCrop={activeCrop}
            calendarEntries={calendar}
            activities={activities}
            onSelectActiveCrop={setActiveCropId}
            onAddCrop={handleAddCrop}
            onDeleteCrop={handleDeleteCrop}
            onToggleEntryComplete={handleToggleCalendarComplete}
            onToggleEntryReminder={handleToggleCalendarReminder}
            onAddCustomEntry={handleAddCustomCalendarEntry}
            onDeleteEntry={handleDeleteCalendarEntry}
            onRegenerateCalendar={handleRegenerateCalendar}
            onLogActivity={handleLogActivity}
          />
        )}

        {activeTab === 'health' && (
          <CropHealthModule
            activeCrop={activeCrop}
            observations={observations}
            weather={weather}
            latestSatellite={latestSatellite}
            onAddObservation={handleAddObservation}
            onUpdateObservationStatus={handleUpdateObservationStatus}
            onDeleteObservation={handleDeleteObservation}
          />
        )}

        {activeTab === 'satellite_weather' && (
          <SatelliteWeatherHub
            savedFields={savedFields}
            satelliteObservations={satelliteObs}
            weather={weather}
            weatherLoading={weatherLoading}
            onRefreshWeather={refreshWeather}
          />
        )}

        {activeTab === 'resources' && (
          <ResourcesModule
            resources={resources}
            onSaveResource={handleSaveResource}
            onUpdateQuantity={handleUpdateResourceQuantity}
            onDeleteResource={handleDeleteResource}
          />
        )}

        {activeTab === 'yield' && (
          <YieldProfitModule
            mode="yield"
            profile={profile}
            activeCrop={activeCrop}
            soilReports={soilReports}
            weather={weather}
            latestSatellite={latestSatellite}
            observations={observations}
            expenses={expenses}
            yieldEstimates={yieldEstimates}
            onSaveYieldEstimate={handleSaveYieldEstimate}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        )}

        {activeTab === 'profit' && (
          <YieldProfitModule
            mode="profit"
            profile={profile}
            activeCrop={activeCrop}
            soilReports={soilReports}
            weather={weather}
            latestSatellite={latestSatellite}
            observations={observations}
            expenses={expenses}
            yieldEstimates={yieldEstimates}
            onSaveYieldEstimate={handleSaveYieldEstimate}
            onAddExpense={handleAddExpense}
            onDeleteExpense={handleDeleteExpense}
          />
        )}

        {activeTab === 'alerts' && (
          <AlertsModule
            alerts={activeAlerts}
            dismissedIds={dismissedAlerts}
            prefs={alertPrefs}
            onTogglePref={handleToggleAlertPref}
            onDismissAlert={handleDismissAlert}
            onRestoreDismissed={handleRestoreDismissedAlerts}
            onNavigateTab={setActiveTab}
          />
        )}

        {activeTab === 'farm3d' && (
          <FarmLayoutVisualizer
            profile={profile}
            onUpdateZones={handleUpdateZones}
          />
        )}

        {activeTab === 'ai' && (
          <SmartFarmAssistant farmContext={farmContextForAI} />
        )}
      </main>
    </div>
  );
}
