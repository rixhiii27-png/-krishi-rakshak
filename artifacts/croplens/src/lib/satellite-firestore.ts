import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type { GeoPoint, SatelliteAnalysisResult } from './satellite-client';

export type SatelliteAlertFrequency = 'off' | 'immediate' | 'weekly';

export interface SavedFarmField {
  id: string;
  userId: string;
  name: string;
  location: string;
  state: string;
  district: string;
  latitude: number;
  longitude: number;
  mode: 'point' | 'polygon';
  radiusMeters: number;
  polygon: GeoPoint[];
  sizeAcres: number;
  areaAcres: number;
  areaHectares: number;
  cropType: string;
  growthStage: string;
  alertFrequency: SatelliteAlertFrequency;
  lastObservationDate?: string;
  lastMeanNdvi?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SavedSatelliteObservation {
  id: string;
  userId: string;
  farmId: string;
  farmName: string;
  observationDate: string;
  formattedDate: string;
  dataSource: string;
  platform: string;
  spatialResolutionMeters: number;
  sceneCloudCover: number;
  validCoveragePercent: number;
  dataQuality: 'GOOD' | 'LIMITED' | 'UNAVAILABLE';
  healthLabel: string;
  meanNDVI: number;
  meanEVI: number;
  meanNDWI: number;
  meanNDMI: number;
  stressAreaPercentage: number;
  ndvi: number;
  ndmi: number;
  aiInsight?: string;
  createdAt: string;
}

const LOCAL_FIELDS_KEY = 'krishi_satellite_fields_v2';
const LOCAL_OBS_KEY = 'krishi_satellite_obs_v2';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 118);
  return cleaned || `fld_${Date.now()}`;
}

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, val));
}

function loadLocalFields(): SavedFarmField[] {
  try {
    const raw = localStorage.getItem(LOCAL_FIELDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 50) : [];
  } catch {
    return [];
  }
}

function saveLocalFields(fields: SavedFarmField[]): void {
  try {
    localStorage.setItem(LOCAL_FIELDS_KEY, JSON.stringify(fields.slice(0, 50)));
  } catch {
    // ignore quota
  }
}

function loadLocalObservations(farmId?: string): SavedSatelliteObservation[] {
  try {
    const raw = localStorage.getItem(LOCAL_OBS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return farmId ? parsed.filter((o: SavedSatelliteObservation) => o.farmId === farmId) : parsed;
  } catch {
    return [];
  }
}

function saveLocalObservation(obs: SavedSatelliteObservation): void {
  try {
    const current = loadLocalObservations().filter((o) => o.id !== obs.id);
    localStorage.setItem(LOCAL_OBS_KEY, JSON.stringify([obs, ...current].slice(0, 40)));
  } catch {
    // ignore quota
  }
}

export const satelliteFirestore = {
  /**
   * Lists owner-scoped saved agricultural fields (bounded to 50).
   * Falls back cleanly to local device storage when signed out.
   */
  async listSavedFields(userId?: string | null): Promise<SavedFarmField[]> {
    if (!userId || !auth.currentUser) {
      return loadLocalFields();
    }
    const path = 'farms';
    try {
      const q = query(collection(db, path), where('userId', '==', userId), limit(50));
      const snap = await getDocs(q);
      const docs = snap.docs.map((d) => {
        const raw = d.data() as Partial<SavedFarmField>;
        return {
          id: raw.id || d.id,
          userId: raw.userId || userId,
          name: raw.name || 'Saved Field',
          location: raw.location || [raw.district, raw.state].filter(Boolean).join(', ') || 'India',
          state: raw.state || 'Karnataka',
          district: raw.district || '',
          latitude: typeof raw.latitude === 'number' ? raw.latitude : 12.5234,
          longitude: typeof raw.longitude === 'number' ? raw.longitude : 76.8972,
          mode: raw.mode === 'polygon' && Array.isArray(raw.polygon) && raw.polygon.length >= 3 ? 'polygon' : 'point',
          radiusMeters: typeof raw.radiusMeters === 'number' ? raw.radiusMeters : 300,
          polygon: Array.isArray(raw.polygon)
            ? raw.polygon
                .filter((p) => p && typeof p.lat === 'number' && typeof p.lng === 'number')
                .slice(0, 100)
            : [],
          sizeAcres: typeof raw.sizeAcres === 'number' ? raw.sizeAcres : (raw.areaAcres ?? 0),
          areaAcres: typeof raw.areaAcres === 'number' ? raw.areaAcres : (raw.sizeAcres ?? 0),
          areaHectares: typeof raw.areaHectares === 'number' ? raw.areaHectares : Number(((raw.sizeAcres ?? 0) * 0.4047).toFixed(2)),
          cropType: raw.cropType || 'Unknown / Unspecified',
          growthStage: raw.growthStage || 'Not specified',
          alertFrequency: raw.alertFrequency === 'immediate' || raw.alertFrequency === 'weekly' ? raw.alertFrequency : 'off',
          lastObservationDate: raw.lastObservationDate,
          lastMeanNdvi: typeof raw.lastMeanNdvi === 'number' ? raw.lastMeanNdvi : undefined,
          createdAt: raw.createdAt || new Date().toISOString(),
          updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
        } satisfies SavedFarmField;
      });
      docs.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
      saveLocalFields(docs);
      return docs;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  /**
   * Saves a new agricultural field or updates an existing owner-scoped field.
   */
  async saveField(
    userId: string | null | undefined,
    input: {
      id?: string;
      name: string;
      location: string;
      state: string;
      district: string;
      latitude: number;
      longitude: number;
      mode: 'point' | 'polygon';
      radiusMeters: number;
      polygon: GeoPoint[];
      areaAcres: number;
      areaHectares: number;
      cropType: string;
      growthStage: string;
      alertFrequency: SatelliteAlertFrequency;
      lastObservationDate?: string;
      lastMeanNdvi?: number;
      createdAt?: string;
    },
  ): Promise<SavedFarmField> {
    const now = new Date().toISOString();
    const id = sanitizeId(input.id || `farm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    const ownerId = sanitizeId(userId || 'local_farmer');
    const cleanedPolygon = (input.polygon || [])
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng))
      .slice(0, 100)
      .map((p) => ({
        lat: Number(clamp(p.lat, -90, 90).toFixed(6)),
        lng: Number(clamp(p.lng, -180, 180).toFixed(6)),
      }));

    const fieldDoc: SavedFarmField = {
      id,
      userId: ownerId,
      name: (input.name || 'My Farm Field').trim().slice(0, 150),
      location: (input.location || [input.district, input.state].filter(Boolean).join(', ') || 'India')
        .trim()
        .slice(0, 200),
      state: (input.state || 'Karnataka').trim().slice(0, 80),
      district: (input.district || '').trim().slice(0, 80),
      latitude: Number(clamp(input.latitude, -90, 90).toFixed(6)),
      longitude: Number(clamp(input.longitude, -180, 180).toFixed(6)),
      mode: input.mode === 'polygon' && cleanedPolygon.length >= 3 ? 'polygon' : 'point',
      radiusMeters: Math.round(clamp(input.radiusMeters || 300, 30, 5000)),
      polygon: cleanedPolygon,
      sizeAcres: Number(clamp(input.areaAcres || 0, 0, 100000).toFixed(2)),
      areaAcres: Number(clamp(input.areaAcres || 0, 0, 100000).toFixed(2)),
      areaHectares: Number(clamp(input.areaHectares || 0, 0, 50000).toFixed(2)),
      cropType: (input.cropType || 'Unknown / Unspecified').slice(0, 100),
      growthStage: (input.growthStage || 'Not specified').slice(0, 80),
      alertFrequency: input.alertFrequency || 'off',
      ...(input.lastObservationDate ? { lastObservationDate: input.lastObservationDate.slice(0, 40) } : {}),
      ...(typeof input.lastMeanNdvi === 'number' && Number.isFinite(input.lastMeanNdvi)
        ? { lastMeanNdvi: Number(clamp(input.lastMeanNdvi, -1, 1).toFixed(3)) }
        : {}),
      createdAt: (input.createdAt || now).slice(0, 40),
      updatedAt: now.slice(0, 40),
    };

    // Always keep local fallback updated
    const existingLocal = loadLocalFields().filter((f) => f.id !== id);
    saveLocalFields([fieldDoc, ...existingLocal]);

    if (!userId || !auth.currentUser) {
      return fieldDoc;
    }

    const path = `farms/${id}`;
    try {
      await setDoc(doc(db, 'farms', id), fieldDoc);
      return fieldDoc;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async updateFieldAlertFrequency(
    userId: string | null | undefined,
    farmId: string,
    alertFrequency: SatelliteAlertFrequency,
  ): Promise<void> {
    const now = new Date().toISOString();
    const updatedLocal = loadLocalFields().map((f) =>
      f.id === farmId ? { ...f, alertFrequency, updatedAt: now } : f,
    );
    saveLocalFields(updatedLocal);

    if (!userId || !auth.currentUser) return;
    const path = `farms/${farmId}`;
    try {
      await updateDoc(doc(db, 'farms', farmId), {
        alertFrequency,
        updatedAt: now,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  async updateFieldLastObservation(
    userId: string | null | undefined,
    farmId: string,
    observationDate: string,
    meanNdvi: number,
  ): Promise<void> {
    const now = new Date().toISOString();
    const safeNdvi = Number(clamp(meanNdvi, -1, 1).toFixed(3));
    const safeDate = observationDate.slice(0, 40);
    const updatedLocal = loadLocalFields().map((f) =>
      f.id === farmId
        ? { ...f, lastObservationDate: safeDate, lastMeanNdvi: safeNdvi, updatedAt: now }
        : f,
    );
    saveLocalFields(updatedLocal);

    if (!userId || !auth.currentUser) return;
    const path = `farms/${farmId}`;
    try {
      await updateDoc(doc(db, 'farms', farmId), {
        lastObservationDate: safeDate,
        lastMeanNdvi: safeNdvi,
        updatedAt: now,
      });
    } catch (error) {
      // Non-fatal if field hasn't been explicitly saved yet
      console.warn('[Satellite Firestore] Last observation metadata sync skipped:', error);
    }
  },

  async deleteField(userId: string | null | undefined, farmId: string): Promise<void> {
    saveLocalFields(loadLocalFields().filter((f) => f.id !== farmId));
    if (!userId || !auth.currentUser) return;
    const path = `farms/${farmId}`;
    try {
      await deleteDoc(doc(db, 'farms', farmId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  /**
   * Persists a real satellite observation snapshot to `satellite_field_records`.
   * Deterministic ID (`sat_${farmId}_${obsDate}`) deduplicates identical scene passes.
   */
  async saveObservationSnapshot(
    userId: string | null | undefined,
    farmId: string,
    analysis: SatelliteAnalysisResult,
  ): Promise<SavedSatelliteObservation | null> {
    if (!analysis.success || !analysis.observationDate) return null;
    const dateSlug = analysis.observationDate.slice(0, 10).replace(/[^0-9]/g, '');
    const recordId = sanitizeId(`sat_${farmId.slice(0, 32)}_${dateSlug}`);
    const ownerId = sanitizeId(userId || 'local_farmer');

    const record: SavedSatelliteObservation = {
      id: recordId,
      userId: ownerId,
      farmId: sanitizeId(farmId),
      farmName: (analysis.farmName || 'My Field').slice(0, 150),
      observationDate: analysis.observationDate.slice(0, 40),
      formattedDate: (analysis.formattedDate || analysis.observationDate.slice(0, 10)).slice(0, 60),
      dataSource: (analysis.dataSource || 'Copernicus Sentinel-2 L2A').slice(0, 120),
      platform: (analysis.platform || 'Sentinel-2').slice(0, 80),
      spatialResolutionMeters: clamp(analysis.spatialResolutionMeters ?? 10, 1, 500),
      sceneCloudCover: clamp(analysis.sceneCloudCover ?? 0, 0, 100),
      validCoveragePercent: clamp(analysis.validCoveragePercent ?? 0, 0, 100),
      dataQuality: analysis.dataQuality,
      healthLabel: (analysis.healthLabel || analysis.vegetationCondition || 'Insufficient satellite information').slice(0, 80),
      meanNDVI: Number(clamp(analysis.meanNDVI ?? 0, -1, 1).toFixed(3)),
      meanEVI: Number(clamp(analysis.meanEVI ?? 0, -2, 2).toFixed(3)),
      meanNDWI: Number(clamp(analysis.meanNDWI ?? 0, -1, 1).toFixed(3)),
      meanNDMI: Number(clamp(analysis.meanNDMI ?? 0, -1, 1).toFixed(3)),
      stressAreaPercentage: Number(clamp(analysis.stressAreaPercentage ?? 0, 0, 100).toFixed(1)),
      ndvi: Number(clamp(analysis.meanNDVI ?? 0, -1, 1).toFixed(3)),
      ndmi: Number(clamp(analysis.meanNDMI ?? 0, -1, 1).toFixed(3)),
      ...(analysis.aiAgronomicInsight ? { aiInsight: analysis.aiAgronomicInsight.slice(0, 1900) } : {}),
      createdAt: new Date().toISOString().slice(0, 40),
    };

    saveLocalObservation(record);

    if (!userId || !auth.currentUser) {
      return record;
    }

    const path = `satellite_field_records/${recordId}`;
    try {
      await setDoc(doc(db, 'satellite_field_records', recordId), record);
      return record;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  async listFieldObservations(
    userId: string | null | undefined,
    farmId: string,
  ): Promise<SavedSatelliteObservation[]> {
    if (!userId || !auth.currentUser) {
      return loadLocalObservations(farmId);
    }
    const path = 'satellite_field_records';
    try {
      const q = query(
        collection(db, path),
        where('userId', '==', userId),
        where('farmId', '==', sanitizeId(farmId)),
        limit(30),
      );
      const snap = await getDocs(q);
      const docs = snap.docs.map((d) => d.data() as SavedSatelliteObservation);
      docs.sort((a, b) => Date.parse(b.observationDate || b.createdAt) - Date.parse(a.observationDate || a.createdAt));
      return docs;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },
};
