import type { CropRecommendationItem, SmartFarmPlanReport } from './smart-farm-types';

async function postJson<T>(url: string, body: Record<string, any>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const smartFarmClient = {
  generateFarmPlan(payload: {
    farmName: string;
    locationName?: string;
    district?: string;
    state?: string;
    latitude?: number;
    longitude?: number;
    areaAcres: number;
    soilType?: string;
    waterAvailability?: string;
    irrigationType?: string;
    preferredCrops?: string[];
    farmingMethod?: string;
    availableResources?: string;
    previousCrop?: string;
    weatherSummary?: string;
    language: string;
  }): Promise<SmartFarmPlanReport> {
    return postJson<SmartFarmPlanReport>('/api/smart-farm/plan', payload);
  },

  getCropRecommendations(payload: {
    location?: string;
    state?: string;
    district?: string;
    soilType?: string;
    waterAvailability?: string;
    season?: string;
    rainfallMm?: number;
    temperatureC?: number;
    farmingMethod?: string;
    preferences?: string;
    categoryFilter?: string;
    language: string;
  }): Promise<{
    generatedAt: string;
    sourceType: string;
    recommendations: CropRecommendationItem[];
    cautionNote: string;
  }> {
    return postJson('/api/smart-farm/crop-recommendations', payload);
  },

  analyzeSoilAndNutrients(payload: {
    cropName?: string;
    growthStage?: string;
    farmingMethod?: string;
    existingApplications?: string;
    soilReport: {
      ph?: number | null;
      ec?: number | null;
      organicCarbon?: number | null;
      nitrogen?: number | null;
      phosphorus?: number | null;
      potassium?: number | null;
      soilTexture?: string;
      moisturePercent?: number | null;
      notes?: string;
    };
    language: string;
  }): Promise<{
    generatedAt: string;
    measuredCount: number;
    missingParameters: string[];
    analysis: {
      soilConditionExplanation: string;
      cropSuitabilityConsiderations: string[];
      nutrientIndicators: string[];
      applicationTimingGuidance: string[];
      organicAndCompostPlan: string[];
      soilImprovementAndConservation: string[];
      missingParametersWarning: string;
      expertVerificationNote: string;
    };
  }> {
    return postJson('/api/smart-farm/soil-analysis', payload);
  },

  askAssistant(payload: {
    question: string;
    language: string;
    farmContext: Record<string, any>;
    history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  }): Promise<{
    generatedAt: string;
    assistantName: string;
    language: string;
    answer: string;
  }> {
    return postJson('/api/smart-farm/assistant', payload);
  },

  async fetchMandiPriceEstimate(cropName: string, state?: string, district?: string): Promise<{
    pricePerQuintal: number;
    trend?: string;
    sourceLabel?: string;
  } | null> {
    try {
      const res = await fetch('/api/market/price-predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cropName,
          state: state || 'Karnataka',
          district: district || '',
        }),
      });
      if (!res.ok) return null;
      const data = await res.json();
      const price = Number(data?.currentPricePerQuintal || data?.predictedPricePerQuintal || data?.modalPrice);
      if (!Number.isFinite(price) || price <= 0) return null;
      return {
        pricePerQuintal: Math.round(price),
        trend: data?.trendDirection || data?.trend,
        sourceLabel: data?.dataSourceLabel || 'Krishi Marketplace Price Predictor',
      };
    } catch {
      return null;
    }
  },
};
