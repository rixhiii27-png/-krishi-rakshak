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
import { auth, db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { computeSimulationMetrics } from './simulation';
import { CATALOG_BY_TYPE } from './catalog';
import type { FarmDesign } from './types';
import { createInstanceId } from './types';

const COLLECTION_NAME = 'farm_architect_designs';
const LOCAL_STORAGE_KEY = 'krishi_farm_architect_local_designs_v1';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 120);
  return cleaned.length >= 4 ? cleaned : createInstanceId('design');
}

function buildFirestorePayload(design: FarmDesign, userId: string, createdAtOverride?: string) {
  const now = new Date().toISOString();
  const payload: Record<string, unknown> = {
    id: sanitizeId(design.id),
    userId,
    farmName: (design.farmName || 'Untitled 3D Farm').trim().slice(0, 120),
    description: (design.description || '').trim().slice(0, 1200),
    terrain: design.terrain,
    landArea: Math.max(0.25, Math.min(25, Number(design.landArea) || 2)),
    landUnit: design.landUnit === 'hectares' ? 'hectares' : 'acres',
    plotWidthM: Math.max(20, Math.min(200, Number(design.plotWidthM) || 72)),
    plotDepthM: Math.max(20, Math.min(200, Number(design.plotDepthM) || 60)),
    objects: design.objects.slice(0, 80).map((o) => ({
      id: sanitizeId(o.id),
      type: o.type,
      label: (o.label || '').trim().slice(0, 60),
      position: {
        x: Math.round((Number(o.position.x) || 0) * 100) / 100,
        z: Math.round((Number(o.position.z) || 0) * 100) / 100,
      },
      dimensions: {
        width: Math.round((Number(o.dimensions.width) || 4) * 100) / 100,
        depth: Math.round((Number(o.dimensions.depth) || 4) * 100) / 100,
      },
      rotationDeg: Math.round(Number(o.rotationDeg) || 0),
      ...(o.notes ? { notes: o.notes.trim().slice(0, 240) } : {}),
    })),
    recommendations: (design.recommendations || [])
      .filter((r) => typeof r === 'string' && r.trim().length > 0)
      .map((r) => r.trim().slice(0, 240))
      .slice(0, 20),
    createdAt: (createdAtOverride || design.createdAt || now).slice(0, 40),
    updatedAt: now.slice(0, 40),
  };

  if (design.location && design.location.trim()) {
    payload.location = design.location.trim().slice(0, 140);
  }
  if (design.templateId && design.templateId.trim()) {
    payload.templateId = design.templateId.trim().slice(0, 80);
  }
  if (design.aiSummary && design.aiSummary.trim()) {
    payload.aiSummary = design.aiSummary.trim().slice(0, 1500);
  }
  return payload;
}

// ---------- Local Guest Storage Helpers ----------
export function listLocalDesigns(): FarmDesign[] {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalDesign(design: FarmDesign): FarmDesign {
  const now = new Date().toISOString();
  const updated: FarmDesign = {
    ...design,
    id: sanitizeId(design.id),
    updatedAt: now,
    createdAt: design.createdAt || now,
  };
  const list = listLocalDesigns().filter((d) => d.id !== updated.id);
  list.unshift(updated);
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list.slice(0, 25)));
  } catch {
    // ignore quota error
  }
  return updated;
}

export function deleteLocalDesign(id: string): void {
  const list = listLocalDesigns().filter((d) => d.id !== id);
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

// ---------- Authenticated Cloud Firestore Operations ----------
export async function listSavedDesigns(): Promise<FarmDesign[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    return listLocalDesigns();
  }
  try {
    const q = query(
      collection(db, COLLECTION_NAME),
      where('userId', '==', uid),
      limit(50),
    );
    const snap = await getDocs(q);
    const results: FarmDesign[] = snap.docs.map((d) => {
      const data = d.data() as Record<string, any>;
      return {
        id: String(data.id || d.id),
        farmName: String(data.farmName || 'Saved 3D Farm'),
        description: String(data.description || ''),
        terrain: data.terrain || 'flat',
        landArea: Number(data.landArea) || 2,
        landUnit: data.landUnit === 'hectares' ? 'hectares' : 'acres',
        plotWidthM: Number(data.plotWidthM) || 72,
        plotDepthM: Number(data.plotDepthM) || 60,
        location: data.location ? String(data.location) : undefined,
        templateId: data.templateId ? String(data.templateId) : undefined,
        objects: Array.isArray(data.objects) ? data.objects : [],
        recommendations: Array.isArray(data.recommendations) ? data.recommendations : [],
        aiSummary: data.aiSummary ? String(data.aiSummary) : undefined,
        createdAt: String(data.createdAt || new Date().toISOString()),
        updatedAt: String(data.updatedAt || new Date().toISOString()),
      };
    });
    results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, COLLECTION_NAME);
  }
}

export async function saveFarmDesign(design: FarmDesign): Promise<{ saved: FarmDesign; cloudSynced: boolean }> {
  const uid = auth.currentUser?.uid;
  const cleanId = sanitizeId(design.id);
  const now = new Date().toISOString();
  const normalized: FarmDesign = {
    ...design,
    id: cleanId,
    createdAt: design.createdAt || now,
    updatedAt: now,
  };

  if (!uid) {
    return { saved: saveLocalDesign(normalized), cloudSynced: false };
  }

  const docPath = `${COLLECTION_NAME}/${cleanId}`;
  try {
    const payload = buildFirestorePayload(normalized, uid, normalized.createdAt);
    await setDoc(doc(db, COLLECTION_NAME, cleanId), payload);
    return { saved: normalized, cloudSynced: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function duplicateFarmDesign(design: FarmDesign): Promise<{ saved: FarmDesign; cloudSynced: boolean }> {
  const now = new Date().toISOString();
  const copy: FarmDesign = {
    ...design,
    id: createInstanceId('design'),
    farmName: `${design.farmName} (Copy)`.slice(0, 120),
    objects: design.objects.map((o) => ({
      ...o,
      id: createInstanceId('obj'),
      position: { ...o.position },
      dimensions: { ...o.dimensions },
    })),
    createdAt: now,
    updatedAt: now,
  };
  return saveFarmDesign(copy);
}

export async function deleteFarmDesign(designId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    deleteLocalDesign(designId);
    return;
  }
  const cleanId = sanitizeId(designId);
  const docPath = `${COLLECTION_NAME}/${cleanId}`;
  try {
    await deleteDoc(doc(db, COLLECTION_NAME, cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

// ---------- Export Utilities ----------
export function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportDesignAsJson(design: FarmDesign) {
  const slug = design.farmName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'farm-design';
  downloadBlob(JSON.stringify(design, null, 2), `${slug}-krishi-3d.json`, 'application/json');
}

export function exportDesignSummaryReport(design: FarmDesign) {
  const metrics = computeSimulationMetrics(design);
  const lines: string[] = [
    `KRISHI RAKSHAK — AI 3D FARM ARCHITECT DESIGN SUMMARY`,
    `====================================================`,
    `Farm Name: ${design.farmName}`,
    `Location: ${design.location || 'Not specified'}`,
    `Land Area: ${design.landArea} ${design.landUnit} (${design.plotWidthM}m × ${design.plotDepthM}m visual plot)`,
    `Terrain: ${design.terrain}`,
    `Last Updated: ${new Date(design.updatedAt).toLocaleString()}`,
    ``,
    `OVERVIEW`,
    `${design.description || 'Custom 3D integrated farm layout.'}`,
    ``,
    `PLANNED ESTIMATES (ASSUMPTION-BASED PLANNING FIGURES)`,
    `- Land Utilization: ${metrics.landUtilizationPct}% (${metrics.occupiedAreaSqm} m² / ${metrics.plotAreaSqm} m²)`,
    `- Est. Water Demand: ${metrics.dailyWaterDemandLiters.toLocaleString()} L/day`,
    `- Est. Water Storage Capacity: ${metrics.waterStorageCapacityLiters.toLocaleString()} L (${metrics.storageDaysBuffer} days buffer)`,
    `- Est. Energy Demand: ${metrics.dailyEnergyDemandKwh} kWh/day`,
    `- Est. Renewable Generation: ${metrics.dailyRenewableGenKwh} kWh/day (${metrics.energySelfSufficiencyPct}% offset)`,
    `- Est. Irrigation Capacity: ${metrics.irrigationCapacityLph.toLocaleString()} L/hr (~${metrics.irrigationCoveragePct}% crop zone coverage)`,
    `- Circular Resource Connections: ${metrics.nutrientCycleLinks}`,
    ``,
    `COMPONENTS & ZONES (${design.objects.length})`,
    ...design.objects.map((o, idx) => {
      const def = CATALOG_BY_TYPE[o.type];
      return `${idx + 1}. ${o.label} [${def?.name || o.type}] — ${o.dimensions.width}m × ${o.dimensions.depth}m @ (X:${o.position.x}m, Z:${o.position.z}m), Rot ${o.rotationDeg}°${o.notes ? ` · ${o.notes}` : ''}`;
    }),
    ``,
    `RECOMMENDATIONS`,
    ...(design.recommendations.length > 0
      ? design.recommendations.map((r, i) => `${i + 1}. ${r}`)
      : ['1. Add soil moisture sensors and rainwater harvesting to increase drought resilience.']),
    ``,
    `ASSUMPTIONS & DISCLAIMER`,
    ...metrics.assumptions.map((a) => `- ${a}`),
  ];

  const slug = design.farmName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'farm-design';
  downloadBlob(lines.join('\n'), `${slug}-design-summary.txt`, 'text/plain;charset=utf-8');
}

export function downloadPreviewDataUrl(dataUrl: string, farmName: string) {
  const slug = farmName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'farm-design';
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${slug}-3d-preview.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
