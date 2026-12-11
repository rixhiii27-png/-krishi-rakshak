import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  AlertPreferences,
  CropCalendarEntry,
  CropObservation,
  FarmActivityLog,
  FarmCrop,
  FarmExpense,
  FarmLayoutZone,
  FarmProfile,
  FarmResource,
  IrrigationRecord,
  SmartFarmPlanReport,
  SoilReport,
  YieldEstimateRecord,
} from './smart-farm-types';
import { generateDynamicCropCalendar } from './smart-farm-agronomy';

const STORAGE_KEYS = {
  profile: 'krishi_sf_profile_v1',
  crops: 'krishi_sf_crops_v1',
  calendar: 'krishi_sf_calendar_v1',
  soil: 'krishi_sf_soil_v1',
  irrigation: 'krishi_sf_irrigation_v1',
  resources: 'krishi_sf_resources_v1',
  expenses: 'krishi_sf_expenses_v1',
  observations: 'krishi_sf_observations_v1',
  yields: 'krishi_sf_yields_v1',
  activities: 'krishi_sf_activities_v1',
  alertPrefs: 'krishi_sf_alert_prefs_v1',
  lastPlan: 'krishi_sf_last_plan_v1',
  dismissedAlerts: 'krishi_sf_dismissed_alerts_v1',
};

function getDefaultSowingDate(daysAgo = 35): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().split('T')[0];
}

export const DEFAULT_LAYOUT_ZONES: FarmLayoutZone[] = [
  { id: 'z_main', name: 'Main Crop Plot A', zoneType: 'crop', cropName: 'Wheat (Sharbati)', irrigationType: 'drip', x: 5, y: 8, width: 52, height: 52, areaAcres: 2.0, color: '#22c55e' },
  { id: 'z_veg', name: 'Vegetable Plot B', zoneType: 'crop', cropName: 'Tomato', irrigationType: 'drip', x: 61, y: 8, width: 34, height: 42, areaAcres: 1.0, color: '#16a34a' },
  { id: 'z_pond', name: 'Farm Pond & Pump', zoneType: 'water_storage', x: 61, y: 55, width: 34, height: 22, areaAcres: 0.25, color: '#0ea5e9' },
  { id: 'z_gh', name: 'Nursery / Polyhouse', zoneType: 'greenhouse', cropName: 'Seedlings', irrigationType: 'sprinkler', x: 5, y: 65, width: 30, height: 27, areaAcres: 0.25, color: '#14b8a6' },
  { id: 'z_path', name: 'Main Access Path', zoneType: 'path', x: 39, y: 65, width: 18, height: 27, areaAcres: 0, color: '#a8a29e' },
];

export const DEFAULT_ALERT_PREFS: AlertPreferences = {
  irrigation: true,
  activity: true,
  harvest: true,
  weather: true,
  satellite: true,
  soil_test: true,
  inspection: true,
  low_stock: true,
};

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota
  }
}

export function createDefaultProfile(userId = 'local_farmer'): FarmProfile {
  // Migrate from existing legacy tracker config if present
  let legacyName = 'Main Farm (East Field)';
  let legacyArea = 3.5;
  try {
    const legacyRaw = localStorage.getItem('croplens-farm-tracker-data');
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (parsed?.farmName) legacyName = String(parsed.farmName);
      if (parsed?.fieldArea) {
        const num = parseFloat(String(parsed.fieldArea));
        if (Number.isFinite(num) && num > 0) legacyArea = num;
      }
    }
  } catch {
    // ignore
  }
  const now = new Date().toISOString();
  return {
    id: 'profile_primary',
    userId,
    farmName: legacyName,
    locationName: '',
    district: '',
    state: '',
    areaAcres: legacyArea,
    soilType: 'Red Loamy Soil',
    waterAvailability: 'Moderate (Borewell + Rain)',
    irrigationType: 'drip',
    farmingMethod: 'integrated',
    preferredCrops: ['Wheat (Sharbati)', 'Tomato'],
    availableResources: 'Drip kit, Knapsack sprayer, Borewell pump',
    previousCrop: 'Green Gram (Moong)',
    layoutZones: DEFAULT_LAYOUT_ZONES,
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultCrop(userId = 'local_farmer', profileId = 'profile_primary'): FarmCrop {
  let cropName = 'Wheat (Sharbati)';
  let sowingDate = getDefaultSowingDate(38);
  let durationDays = 120;
  let areaAcres = 3.5;

  try {
    const preselected = sessionStorage.getItem('croplens-tracker-crop');
    if (preselected) {
      cropName = preselected;
      sessionStorage.removeItem('croplens-tracker-crop');
    } else {
      const legacyRaw = localStorage.getItem('croplens-farm-tracker-data');
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw);
        if (parsed?.cropName) cropName = String(parsed.cropName);
        if (parsed?.plantingDate) sowingDate = String(parsed.plantingDate);
        if (parsed?.totalDays) durationDays = Number(parsed.totalDays) || 120;
        if (parsed?.fieldArea) {
          const num = parseFloat(String(parsed.fieldArea));
          if (Number.isFinite(num) && num > 0) areaAcres = num;
        }
      }
    }
  } catch {
    // ignore
  }

  const now = new Date().toISOString();
  return {
    id: 'crop_primary',
    userId,
    farmProfileId: profileId,
    cropName,
    scientificName: cropName.toLowerCase().includes('wheat') ? 'Triticum aestivum' : undefined,
    variety: '',
    category: 'Cereals',
    areaAcres,
    sowingDate,
    durationDays,
    season: 'Rabi / Current Season',
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}

function sanitizeDocId(raw: string, prefix: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 118);
  return clean || `${prefix}_${Date.now()}`;
}

function stripUndefined<T extends Record<string, any>>(obj: T): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export interface SmartFarmStateSnapshot {
  profile: FarmProfile;
  crops: FarmCrop[];
  calendar: CropCalendarEntry[];
  soilReports: SoilReport[];
  irrigationRecords: IrrigationRecord[];
  resources: FarmResource[];
  expenses: FarmExpense[];
  observations: CropObservation[];
  yieldEstimates: YieldEstimateRecord[];
  activities: FarmActivityLog[];
  alertPrefs: AlertPreferences;
  lastPlan: SmartFarmPlanReport | null;
  dismissedAlerts: string[];
}

export const smartFarmStore = {
  loadLocalSnapshot(): SmartFarmStateSnapshot {
    const uid = auth.currentUser?.uid || 'local_farmer';
    const profile = readLocal<FarmProfile>(STORAGE_KEYS.profile, createDefaultProfile(uid));
    if (!Array.isArray(profile.layoutZones) || profile.layoutZones.length === 0) {
      profile.layoutZones = DEFAULT_LAYOUT_ZONES;
    }

    let crops = readLocal<FarmCrop[]>(STORAGE_KEYS.crops, []);
    if (crops.length === 0) {
      crops = [createDefaultCrop(uid, profile.id)];
      writeLocal(STORAGE_KEYS.crops, crops);
    }

    // Check if Crop Guides sent a crop to track via sessionStorage
    try {
      const requestedCrop = sessionStorage.getItem('croplens-tracker-crop');
      if (requestedCrop && !crops.some((c) => c.cropName.toLowerCase() === requestedCrop.toLowerCase())) {
        const now = new Date().toISOString();
        const added: FarmCrop = {
          id: sanitizeDocId(`crop_${Date.now()}`, 'crop'),
          userId: uid,
          farmProfileId: profile.id,
          cropName: requestedCrop.slice(0, 140),
          category: 'Agricultural Crop',
          areaAcres: Math.max(0.5, Number((profile.areaAcres / 2).toFixed(1))),
          sowingDate: new Date().toISOString().split('T')[0],
          durationDays: 115,
          season: 'Current Season',
          status: 'active',
          createdAt: now,
          updatedAt: now,
        };
        crops = [added, ...crops];
        writeLocal(STORAGE_KEYS.crops, crops);
        sessionStorage.removeItem('croplens-tracker-crop');
      }
    } catch {
      // ignore
    }

    let calendar = readLocal<CropCalendarEntry[]>(STORAGE_KEYS.calendar, []);
    if (calendar.length === 0 && crops[0]) {
      calendar = generateDynamicCropCalendar(crops[0], uid);
      writeLocal(STORAGE_KEYS.calendar, calendar);
    }

    return {
      profile,
      crops,
      calendar,
      soilReports: readLocal<SoilReport[]>(STORAGE_KEYS.soil, []),
      irrigationRecords: readLocal<IrrigationRecord[]>(STORAGE_KEYS.irrigation, []),
      resources: readLocal<FarmResource[]>(STORAGE_KEYS.resources, []),
      expenses: readLocal<FarmExpense[]>(STORAGE_KEYS.expenses, []),
      observations: readLocal<CropObservation[]>(STORAGE_KEYS.observations, []),
      yieldEstimates: readLocal<YieldEstimateRecord[]>(STORAGE_KEYS.yields, []),
      activities: readLocal<FarmActivityLog[]>(STORAGE_KEYS.activities, []),
      alertPrefs: readLocal<AlertPreferences>(STORAGE_KEYS.alertPrefs, DEFAULT_ALERT_PREFS),
      lastPlan: readLocal<SmartFarmPlanReport | null>(STORAGE_KEYS.lastPlan, null),
      dismissedAlerts: readLocal<string[]>(STORAGE_KEYS.dismissedAlerts, []),
    };
  },

  syncLegacyHomeTracker(profile: FarmProfile, activeCrop?: FarmCrop): void {
    try {
      if (!activeCrop) return;
      localStorage.setItem(
        'croplens-farm-tracker-data',
        JSON.stringify({
          farmName: profile.farmName,
          cropName: activeCrop.cropName,
          plantingDate: activeCrop.sowingDate,
          totalDays: activeCrop.durationDays,
          fieldArea: `${activeCrop.areaAcres} Acres`,
        }),
      );
    } catch {
      // ignore
    }
  },

  async hydrateFromFirestore(): Promise<Partial<SmartFarmStateSnapshot> | null> {
    const uid = auth.currentUser?.uid;
    if (!uid) return null;

    const loadCol = async <T>(colName: string): Promise<T[]> => {
      try {
        const q = query(collection(db, colName), where('userId', '==', uid), limit(50));
        const snap = await getDocs(q);
        return snap.docs.map((d) => d.data() as T);
      } catch (err) {
        console.warn(`[SmartFarm Firestore] Read fallback for ${colName}:`, err);
        return [];
      }
    };

    const [
      profiles,
      crops,
      calendar,
      soilReports,
      irrigationRecords,
      resources,
      expenses,
      observations,
      yieldEstimates,
      activities,
    ] = await Promise.all([
      loadCol<FarmProfile>('farm_profiles'),
      loadCol<FarmCrop>('farm_crops'),
      loadCol<CropCalendarEntry>('crop_calendars'),
      loadCol<SoilReport>('soil_reports'),
      loadCol<IrrigationRecord>('irrigation_records'),
      loadCol<FarmResource>('farm_resources'),
      loadCol<FarmExpense>('farm_expenses'),
      loadCol<CropObservation>('crop_observations'),
      loadCol<YieldEstimateRecord>('yield_estimates'),
      loadCol<FarmActivityLog>('farm_activity_logs'),
    ]);

    const result: Partial<SmartFarmStateSnapshot> = {};
    if (profiles.length > 0) {
      result.profile = profiles[0];
      writeLocal(STORAGE_KEYS.profile, profiles[0]);
    }
    if (crops.length > 0) {
      result.crops = crops;
      writeLocal(STORAGE_KEYS.crops, crops);
    }
    if (calendar.length > 0) {
      result.calendar = calendar;
      writeLocal(STORAGE_KEYS.calendar, calendar);
    }
    if (soilReports.length > 0) {
      result.soilReports = soilReports.sort((a, b) => b.sampleDate.localeCompare(a.sampleDate));
      writeLocal(STORAGE_KEYS.soil, result.soilReports);
    }
    if (irrigationRecords.length > 0) {
      result.irrigationRecords = irrigationRecords.sort((a, b) => b.date.localeCompare(a.date));
      writeLocal(STORAGE_KEYS.irrigation, result.irrigationRecords);
    }
    if (resources.length > 0) {
      result.resources = resources;
      writeLocal(STORAGE_KEYS.resources, resources);
    }
    if (expenses.length > 0) {
      result.expenses = expenses.sort((a, b) => b.date.localeCompare(a.date));
      writeLocal(STORAGE_KEYS.expenses, result.expenses);
    }
    if (observations.length > 0) {
      result.observations = observations.sort((a, b) => b.date.localeCompare(a.date));
      writeLocal(STORAGE_KEYS.observations, result.observations);
    }
    if (yieldEstimates.length > 0) {
      result.yieldEstimates = yieldEstimates.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      writeLocal(STORAGE_KEYS.yields, result.yieldEstimates);
    }
    if (activities.length > 0) {
      result.activities = activities.sort((a, b) => b.date.localeCompare(a.date));
      writeLocal(STORAGE_KEYS.activities, result.activities);
    }
    return result;
  },

  async saveProfile(profile: FarmProfile): Promise<FarmProfile> {
    const uid = auth.currentUser?.uid || profile.userId || 'local_farmer';
    const clean: FarmProfile = {
      ...profile,
      id: sanitizeDocId(profile.id || 'profile_primary', 'profile'),
      userId: uid,
      farmName: profile.farmName.trim().slice(0, 150) || 'My Farm',
      locationName: (profile.locationName || '').slice(0, 200),
      district: (profile.district || '').slice(0, 100),
      state: (profile.state || '').slice(0, 100),
      areaAcres: Math.max(0.1, Math.min(100000, Number(profile.areaAcres) || 1)),
      soilType: (profile.soilType || '').slice(0, 80),
      waterAvailability: (profile.waterAvailability || '').slice(0, 80),
      preferredCrops: (profile.preferredCrops || []).slice(0, 20),
      availableResources: (profile.availableResources || '').slice(0, 500),
      previousCrop: (profile.previousCrop || '').slice(0, 120),
      layoutZones: (profile.layoutZones || DEFAULT_LAYOUT_ZONES).slice(0, 30),
      createdAt: profile.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    writeLocal(STORAGE_KEYS.profile, clean);

    if (auth.currentUser?.uid) {
      const path = `farm_profiles/${clean.id}`;
      try {
        await setDoc(doc(db, 'farm_profiles', clean.id), stripUndefined(clean));
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.WRITE, path);
        } catch {
          // Local copy preserved even if offline/rules rejected
        }
      }
    }
    return clean;
  },

  async saveDoc<T extends { id: string; userId: string; createdAt: string }>(
    colName: string,
    localKey: keyof typeof STORAGE_KEYS,
    allItems: T[],
    item: T,
    stripFields: string[] = [],
  ): Promise<void> {
    writeLocal(STORAGE_KEYS[localKey], allItems);
    if (!auth.currentUser?.uid) return;
    const payload = stripUndefined({
      ...item,
      id: sanitizeDocId(item.id, colName.slice(0, 6)),
      userId: auth.currentUser.uid,
    });
    for (const f of stripFields) delete payload[f];
    try {
      await setDoc(doc(db, colName, payload.id), payload);
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.WRITE, `${colName}/${payload.id}`);
      } catch {
        // Local copy preserved
      }
    }
  },

  async removeDoc<T>(
    colName: string,
    localKey: keyof typeof STORAGE_KEYS,
    remainingItems: T[],
    id: string,
  ): Promise<void> {
    writeLocal(STORAGE_KEYS[localKey], remainingItems);
    if (!auth.currentUser?.uid) return;
    try {
      await deleteDoc(doc(db, colName, id));
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `${colName}/${id}`);
      } catch {
        // Local deletion preserved
      }
    }
  },

  saveLocalOnly<K extends keyof typeof STORAGE_KEYS>(key: K, value: any): void {
    writeLocal(STORAGE_KEYS[key], value);
  },
};
