import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { buildStrictMultilingualInstruction, normalizeLanguageCode } from './language-utils.ts';
import { INDIAN_AGRICULTURAL_CROP_CATALOGUE as INDIAN_CROP_CATALOGUE } from './indian-crop-catalogue-data.ts';
import { generateCropPricePrediction } from './price-predictor.ts';

let smartFarmAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!smartFarmAiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is not configured');
    }
    smartFarmAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return smartFarmAiClient;
}

async function callGeminiJson(prompt: string, systemInstruction: string, responseSchema?: any): Promise<any> {
  const ai = getAiClient();
  const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastError: unknown = null;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          ...(responseSchema ? { responseSchema } : {}),
          ...(model === 'gemini-4-hydrogen' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        },
      });
      const text = (response.text || '').trim();
      if (!text) throw new Error(`Empty JSON response from ${model}`);
      return JSON.parse(text);
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || err);
      if (msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        continue;
      }
      throw err;
    }
  }
  throw lastError || new Error('Gemini Smart Farm request failed');
}

async function callGeminiText(prompt: string, systemInstruction: string): Promise<string> {
  const ai = getAiClient();
  const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  let lastError: unknown = null;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction,
          ...(model === 'gemini-4-hydrogen' ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        },
      });
      const text = (response.text || '').trim();
      if (text) return text;
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || err);
      if (msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        continue;
      }
      throw err;
    }
  }
  throw lastError || new Error('Gemini Smart Farm text request failed');
}

function sanitizeText(val: unknown, maxLen = 400): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export interface SmartFarmPlanInput {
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
  language?: string;
}

export async function generateSmartFarmPlan(input: SmartFarmPlanInput) {
  const lang = normalizeLanguageCode(input.language || 'en');
  const langRule = buildStrictMultilingualInstruction(lang);

  const area = clampNum(input.areaAcres, 0.1, 10000, 2);
  const systemInstruction = `You are a Principal Indian Agronomist and Precision Agriculture Planner for KRISHI RAKSHAK 2.0.
${langRule}
CRITICAL SCIENTIFIC RULES:
- Base all guidance on authentic Indian agronomy (ICAR, SAUs, FAO).
- NEVER claim a crop is guaranteed to succeed or guarantee profits/yields.
- Preserve scientific Latin crop names (e.g., Triticum aestivum, Oryza sativa), chemical symbols (N, P, K, pH), and numeric units (acres, mm, °C, ₹).
- If soil lab values are not provided, state clearly that estimates assume general soil texture and recommend a Soil Health Card test.
- Output ONLY valid JSON matching the exact schema.`;

  const prompt = `Create a personalized 10-part Smart Farm Planning Report for this Indian farm:
- Farm Name: ${sanitizeText(input.farmName, 120)}
- Location: ${sanitizeText(input.locationName || [input.district, input.state].filter(Boolean).join(', ') || 'Not specified', 160)}
- Coordinates: ${typeof input.latitude === 'number' && typeof input.longitude === 'number' ? `${input.latitude.toFixed(4)}, ${input.longitude.toFixed(4)}` : 'Not provided'}
- Farm Area: ${area} acres
- Soil Type: ${sanitizeText(input.soilType || 'Not specified', 80)}
- Water Availability: ${sanitizeText(input.waterAvailability || 'Moderate', 80)}
- Irrigation Method: ${sanitizeText(input.irrigationType || 'surface', 40)}
- Farming Method: ${sanitizeText(input.farmingMethod || 'conventional', 40)}
- Preferred Crops: ${(Array.isArray(input.preferredCrops) ? input.preferredCrops.slice(0, 8).map((c) => sanitizeText(c, 60)).join(', ') : '') || 'Open to suitable regional crops'}
- Previous Crop: ${sanitizeText(input.previousCrop || 'Not specified', 80)}
- Available Resources: ${sanitizeText(input.availableResources || 'Standard farm tools', 300)}
- Weather Context: ${sanitizeText(input.weatherSummary || 'Standard seasonal climate', 300)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      summary: { type: Type.STRING },
      suitableCropOptions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            cropName: { type: Type.STRING },
            scientificName: { type: Type.STRING },
            season: { type: Type.STRING },
            suitabilityNote: { type: Type.STRING },
            durationDays: { type: Type.INTEGER },
          },
        },
      },
      suggestedSeason: { type: Type.STRING },
      soilPreparation: { type: Type.ARRAY, items: { type: Type.STRING } },
      waterRequirements: { type: Type.STRING },
      cropCalendarOutline: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            phase: { type: Type.STRING },
            timing: { type: Type.STRING },
            action: { type: Type.STRING },
          },
        },
      },
      expectedActivities: { type: Type.ARRAY, items: { type: Type.STRING } },
      resourceRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
      potentialRisks: { type: Type.ARRAY, items: { type: Type.STRING } },
      estimatedExpenses: {
        type: Type.OBJECT,
        properties: {
          lowInr: { type: Type.NUMBER },
          highInr: { type: Type.NUMBER },
          breakdownNote: { type: Type.STRING },
        },
      },
      harvestPlanning: { type: Type.STRING },
      disclaimer: { type: Type.STRING },
    },
  };

  const report = await callGeminiJson(prompt, systemInstruction, schema);
  return {
    generatedAt: new Date().toISOString(),
    sourceType: 'ai_estimate_based_on_user_input',
    language: lang,
    report,
  };
}

export interface CropSelectionInput {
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
  language?: string;
}

export async function generateCropRecommendations(input: CropSelectionInput) {
  const lang = normalizeLanguageCode(input.language || 'en');
  const langRule = buildStrictMultilingualInstruction(lang);

  // Pull genuine crop candidates from the existing comprehensive Indian crop catalogue
  const catFilter = sanitizeText(input.categoryFilter || '', 60).toLowerCase();
  const cataloguePool = INDIAN_CROP_CATALOGUE.filter((c) => {
    if (!catFilter || catFilter === 'all') return true;
    return c.category.toLowerCase().includes(catFilter);
  }).slice(0, 60);

  const catalogueSummary = cataloguePool
    .map((c) => `${c.name} (${c.scientificName || 'sp.'}) [${c.category}]`)
    .join('; ');

  const systemInstruction = `You are an Indian Crop Selection Agronomist for KRISHI RAKSHAK 2.0.
${langRule}
RULES:
- Select 5 diverse, realistic crops suited to the farmer's Indian region, soil, water availability, season, and preferences from the comprehensive Indian crop catalogue provided.
- Never claim guaranteed success or guaranteed market price.
- Keep Latin scientific names untouched (e.g., Oryza sativa).
- For every crop explain suitability, growing conditions, approximate duration in days, water considerations, soil requirements, key risks, and market demand considerations.`;

  const prompt = `Farmer conditions:
- Region: ${sanitizeText(input.location || [input.district, input.state].filter(Boolean).join(', ') || 'India', 150)}
- Soil Type: ${sanitizeText(input.soilType || 'Loamy', 80)}
- Water Availability: ${sanitizeText(input.waterAvailability || 'Moderate', 80)}
- Season: ${sanitizeText(input.season || 'Current Indian Season', 60)}
- Recent/Expected Temp: ${typeof input.temperatureC === 'number' ? `${input.temperatureC}°C` : 'Seasonal average'}
- Rainfall Context: ${typeof input.rainfallMm === 'number' ? `${input.rainfallMm} mm forecast` : 'Regional normal'}
- Farming Method: ${sanitizeText(input.farmingMethod || 'integrated', 50)}
- Category Preference: ${sanitizeText(input.categoryFilter || 'All categories', 60)}
- Farmer Notes: ${sanitizeText(input.preferences || 'None', 200)}
- Reference Crop Catalogue Subset: ${catalogueSummary}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      recommendations: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            cropName: { type: Type.STRING },
            scientificName: { type: Type.STRING },
            category: { type: Type.STRING },
            suitabilityLevel: { type: Type.STRING },
            whySuitable: { type: Type.STRING },
            growingConditions: { type: Type.STRING },
            durationDays: { type: Type.INTEGER },
            waterConsiderations: { type: Type.STRING },
            soilRequirements: { type: Type.STRING },
            importantRisks: { type: Type.STRING },
            marketConsiderations: { type: Type.STRING },
          },
        },
      },
      cautionNote: { type: Type.STRING },
    },
  };

  const data = await callGeminiJson(prompt, systemInstruction, schema);

  // Enrich top recommendations with actual market price predictor reference where available
  const enriched = await Promise.all(
    (Array.isArray(data?.recommendations) ? data.recommendations : []).slice(0, 6).map(async (rec: any) => {
      try {
        const pred = await generateCropPricePrediction({
          cropName: String(rec.cropName || ''),
          state: sanitizeText(input.state || 'Karnataka', 60),
          district: sanitizeText(input.district || '', 60),
        });
        return {
          ...rec,
          marketReference: pred?.currentPricePerQuintal
            ? {
                pricePerQuintal: pred.currentPricePerQuintal,
                trend: pred.trendDirection,
                source: pred.dataSourceLabel || 'Mandi reference',
              }
            : null,
        };
      } catch {
        return { ...rec, marketReference: null };
      }
    }),
  );

  return {
    generatedAt: new Date().toISOString(),
    sourceType: 'catalogue_and_ai_agronomic_assessment',
    recommendations: enriched,
    cautionNote: data?.cautionNote || '',
  };
}

export interface SoilNutrientInput {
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
  language?: string;
}

export async function generateSoilAndNutrientGuidance(input: SoilNutrientInput) {
  const lang = normalizeLanguageCode(input.language || 'en');
  const langRule = buildStrictMultilingualInstruction(lang);

  const sr = input.soilReport || {};
  const measuredEntries: string[] = [];
  const missingEntries: string[] = [];

  const checkParam = (label: string, val: unknown, unit = '') => {
    if (typeof val === 'number' && Number.isFinite(val)) {
      measuredEntries.push(`${label}: ${val}${unit}`);
    } else {
      missingEntries.push(label);
    }
  };

  checkParam('Soil pH', sr.ph);
  checkParam('Electrical Conductivity (EC)', sr.ec, ' dS/m');
  checkParam('Organic Carbon (OC)', sr.organicCarbon, '%');
  checkParam('Available Nitrogen (N)', sr.nitrogen, ' kg/ha');
  checkParam('Available Phosphorus (P)', sr.phosphorus, ' kg/ha');
  checkParam('Available Potassium (K)', sr.potassium, ' kg/ha');
  checkParam('Soil Moisture', sr.moisturePercent, '%');

  const systemInstruction = `You are an ICAR-aligned Soil Scientist and Integrated Nutrient Management (INM) Specialist for KRISHI RAKSHAK 2.0.
${langRule}
STRICT SAFETY & ACCURACY RULES:
- NEVER invent or assume soil test values that are marked as MISSING.
- Do NOT make definitive nutrient deficiency diagnoses if relevant lab readings are missing — clearly note what needs lab testing.
- Do NOT prescribe aggressive or unsupported chemical fertilizer dosage rates; keep chemical guidance strictly aligned to Soil Health Card / KVK / ICAR principles and emphasize split timing and local KVK verification.
- Provide practical organic nutrient options (FYM, vermicompost, green manuring, bio-fertilizers, mulching) and soil conservation practices.
- Preserve units (pH, dS/m, %, kg/ha) and chemical symbols (N, P, K, Zn, B).`;

  const prompt = `Interpret the farmer's soil test and provide an Integrated Nutrient Management plan:
- Target Crop: ${sanitizeText(input.cropName || 'General field crops', 120)}
- Current Growth Stage: ${sanitizeText(input.growthStage || 'Pre-sowing / Vegetative', 80)}
- Farming Method: ${sanitizeText(input.farmingMethod || 'integrated', 50)}
- Soil Texture: ${sanitizeText(sr.soilTexture || 'Not specified', 60)}
- Existing Nutrient Applications: ${sanitizeText(input.existingApplications || 'None logged', 300)}
- MEASURED Lab Parameters: ${measuredEntries.length > 0 ? measuredEntries.join(', ') : 'None measured yet'}
- MISSING Lab Parameters: ${missingEntries.length > 0 ? missingEntries.join(', ') : 'None'}
- Additional Soil Notes / Uploaded Lab Excerpt: ${sanitizeText(sr.notes || 'None', 800)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      soilConditionExplanation: { type: Type.STRING },
      cropSuitabilityConsiderations: { type: Type.ARRAY, items: { type: Type.STRING } },
      nutrientIndicators: { type: Type.ARRAY, items: { type: Type.STRING } },
      applicationTimingGuidance: { type: Type.ARRAY, items: { type: Type.STRING } },
      organicAndCompostPlan: { type: Type.ARRAY, items: { type: Type.STRING } },
      soilImprovementAndConservation: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingParametersWarning: { type: Type.STRING },
      expertVerificationNote: { type: Type.STRING },
    },
  };

  const analysis = await callGeminiJson(prompt, systemInstruction, schema);
  return {
    generatedAt: new Date().toISOString(),
    measuredCount: measuredEntries.length,
    missingParameters: missingEntries,
    analysis,
  };
}

export interface SmartFarmAssistantInput {
  question: string;
  language?: string;
  farmContext: Record<string, any>;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

export async function askSmartFarmAssistant(input: SmartFarmAssistantInput) {
  const lang = normalizeLanguageCode(input.language || 'en');
  const langRule = buildStrictMultilingualInstruction(lang);
  const question = sanitizeText(input.question, 1000);
  if (!question) {
    throw new Error('Question is required');
  }

  const safeContextStr = JSON.stringify(input.farmContext || {}).slice(0, 7000);
  const recentHistory = Array.isArray(input.history)
    ? input.history
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'Farmer' : 'KRISHI SMART FARM AI'}: ${sanitizeText(m.text, 400)}`)
        .join('\n')
    : '';

  const systemInstruction = `You are KRISHI SMART FARM AI, the dedicated precision agriculture decision-support assistant inside KRISHI RAKSHAK 2.0.
${langRule}
CRITICAL DATA INTEGRITY RULES:
1. Ground every answer in the real structured Farm Context JSON provided below.
2. NEVER invent missing sensor readings, soil lab numbers, weather values, satellite NDVI observations, or financial figures. If a piece of data is missing in the context, state explicitly that it is not yet recorded and guide the farmer on how to add it.
3. Explicitly distinguish in your response between:
   - Actual Measurements (e.g., live Open-Meteo weather, Sentinel-2 satellite NDVI, entered soil lab tests)
   - User-Entered Information (farm profile, expenses, sowing dates, resource stock, field observations)
   - AI Estimates (yield ranges, irrigation water estimates)
   - General Agricultural Recommendations (ICAR/FAO best practices)
4. Never claim automated irrigation hardware control or guaranteed crop yields/profits.
5. Never automatically prescribe hazardous chemical pesticides; advise confirming symptoms via CropLens or an agricultural expert first.
6. Preserve scientific Latin crop names and exact numeric measurements (₹, acres, mm, °C, pH, NDVI).
7. Be clear, practical, structured, and empathetic for Indian farmers.`;

  const prompt = `REAL FARM CONTEXT SNAPSHOT (JSON):
${safeContextStr}

${recentHistory ? `RECENT CONVERSATION:\n${recentHistory}\n` : ''}
FARMER QUESTION:
${question}`;

  const answer = await callGeminiText(prompt, systemInstruction);
  return {
    generatedAt: new Date().toISOString(),
    assistantName: 'KRISHI SMART FARM AI',
    language: lang,
    answer,
  };
}
