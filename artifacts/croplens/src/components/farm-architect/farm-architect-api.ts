import { validateAndSanitizeAiFarmResponse } from './catalog';
import type { FarmDesign, LandUnit } from './types';

export interface ComponentAiAdvice {
  summary: string;
  synergyNotes: string[];
  placementFeedback: string;
  seasonalActions: string[];
  cautionNotes: string[];
  sourceModel?: string;
}

export async function requestAiFarmLayout(params: {
  prompt: string;
  landArea?: number;
  landUnit?: LandUnit;
  location?: string;
  language?: string;
}): Promise<FarmDesign> {
  const res = await fetch('/api/farm-architect/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.ok || !payload?.layout) {
    throw new Error(
      payload?.error || 'Could not generate a farm layout from AI. Check your description and try again.',
    );
  }

  // Strictly validate and sanitize the JSON before building any 3D meshes
  return validateAndSanitizeAiFarmResponse(payload.layout);
}

export async function requestComponentAiAdvice(params: {
  componentType: string;
  componentLabel: string;
  dimensions: { width: number; depth: number };
  farmName: string;
  landArea: number;
  landUnit: LandUnit;
  location?: string;
  neighboringTypes: string[];
  language?: string;
}): Promise<ComponentAiAdvice> {
  const res = await fetch('/api/farm-architect/advise', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.ok || !payload?.advice) {
    throw new Error(payload?.error || 'Unable to fetch AI agricultural recommendations right now.');
  }

  const a = payload.advice;
  return {
    summary: typeof a.summary === 'string' ? a.summary : '',
    synergyNotes: Array.isArray(a.synergyNotes) ? a.synergyNotes.filter((x: unknown) => typeof x === 'string') : [],
    placementFeedback: typeof a.placementFeedback === 'string' ? a.placementFeedback : '',
    seasonalActions: Array.isArray(a.seasonalActions) ? a.seasonalActions.filter((x: unknown) => typeof x === 'string') : [],
    cautionNotes: Array.isArray(a.cautionNotes) ? a.cautionNotes.filter((x: unknown) => typeof x === 'string') : [],
    sourceModel: typeof a.sourceModel === 'string' ? a.sourceModel : undefined,
  };
}
