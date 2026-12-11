import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { buildStrictMultilingualInstruction, normalizeLanguageCode } from './language-utils.ts';

const ALLOWED_COMPONENT_TYPES = [
  'rice_paddy',
  'wheat_field',
  'vegetable_farm',
  'coconut_grove',
  'banana_plantation',
  'mango_orchard',
  'sugarcane_plot',
  'orchard',
  'greenhouse',
  'vertical_farm',
  'hydroponics',
  'agroforestry',
  'fish_pond',
  'breeding_tanks',
  'water_reservoir',
  'filtration_system',
  'aerator',
  'aquatic_vegetation',
  'duck_shelter',
  'poultry_house',
  'dairy_shed',
  'goat_shelter',
  'grazing_area',
  'solar_panels',
  'solar_pump',
  'battery_storage',
  'wind_turbine',
  'biogas_system',
  'farmhouse',
  'storage',
  'cold_storage',
  'composting',
  'irrigation_channel',
  'rainwater_harvesting',
  'farm_road',
  'iot_sensor',
  'soil_moisture_sensor',
  'weather_station',
  'automated_irrigation',
  'water_level_monitor',
] as const;

let architectAiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!architectAiClient) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured on the server.');
    }
    architectAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return architectAiClient;
}

function sanitizeInput(val: unknown, maxLen = 800): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, maxLen);
}

async function callGeminiStructuredJson(
  prompt: string,
  systemInstruction: string,
  responseSchema: any,
): Promise<{ data: any; model: string }> {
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
          responseSchema,
          ...(model === 'gemini-4-hydrogen'
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
      const text = (response.text || '').trim();
      if (!text) throw new Error(`Empty JSON response from ${model}`);
      return { data: JSON.parse(text), model };
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || err);
      if (
        msg.includes('404') ||
        msg.includes('NOT_FOUND') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('503')
      ) {
        continue;
      }
      throw err;
    }
  }
  throw lastError || new Error('Gemini Farm Architect request failed');
}

export interface GenerateFarmLayoutInput {
  prompt: string;
  landArea?: number;
  landUnit?: 'acres' | 'hectares';
  location?: string;
  language?: string;
}

const FARM_LAYOUT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    farmName: { type: Type.STRING },
    terrain: {
      type: Type.STRING,
      enum: ['flat', 'terraced', 'wetland_dyke', 'gentle_slope'],
    },
    landArea: { type: Type.NUMBER },
    landUnit: { type: Type.STRING, enum: ['acres', 'hectares'] },
    location: { type: Type.STRING },
    explanation: { type: Type.STRING },
    zones: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, enum: [...ALLOWED_COMPONENT_TYPES] },
          label: { type: Type.STRING },
          position: {
            type: Type.OBJECT,
            properties: {
              x: { type: Type.NUMBER },
              z: { type: Type.NUMBER },
            },
            required: ['x', 'z'],
          },
          dimensions: {
            type: Type.OBJECT,
            properties: {
              width: { type: Type.NUMBER },
              depth: { type: Type.NUMBER },
            },
            required: ['width', 'depth'],
          },
          rotationDeg: { type: Type.NUMBER },
          notes: { type: Type.STRING },
        },
        required: ['type', 'label', 'position', 'dimensions'],
      },
    },
    recommendations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: ['farmName', 'terrain', 'landArea', 'landUnit', 'explanation', 'zones', 'recommendations'],
};

export async function generateAiFarmLayout(input: GenerateFarmLayoutInput) {
  const userBrief = sanitizeInput(input.prompt, 1000);
  if (userBrief.length < 6) {
    throw new Error('Please describe your farm requirements in at least a few words.');
  }

  const lang = normalizeLanguageCode(input.language || 'en');
  const langRule = buildStrictMultilingualInstruction(lang);

  const areaHint =
    typeof input.landArea === 'number' && Number.isFinite(input.landArea) && input.landArea > 0
      ? Math.max(0.25, Math.min(25, input.landArea))
      : undefined;
  const unitHint = input.landUnit === 'hectares' ? 'hectares' : 'acres';
  const locHint = sanitizeInput(input.location, 100);

  const systemInstruction = `You are a senior agricultural infrastructure architect and precision farming planner for KRISHI RAKSHAK.
Design practical, spatially coherent, non-overlapping 3D farm layouts strictly using ONLY the allowed component types.

COORDINATE SYSTEM RULES:
- The farm plot is centered at (x=0, z=0).
- For a 1–3 acre farm, keep all zones cleanly arranged within x in [-30, +30] and z in [-25, +25] meters.
- For larger farms (4+ acres), use x in [-44, +44] and z in [-36, +36] meters.
- CRITICAL: Place zones with generous aisles (2–4 meters) between adjacent footprints so buildings, ponds, crop beds, and solar arrays do NOT overlap each other.
- Place complementary infrastructure logically near each other:
  * Put solar_pump and automated_irrigation near water_reservoir or fish_pond.
  * Put duck_shelter next to fish_pond or rice_paddy.
  * Put biogas_system and composting near dairy_shed / poultry_house.
  * Put solar_panels and battery_storage together in an unshaded area (away from tall trees on the south side).
  * Include 8 to 16 well-chosen components matching the farmer's brief plus essential supporting infrastructure (like farm_road, composting, soil_moisture_sensor, or rainwater_harvesting where helpful).
- Never invent real-world guaranteed yields or profits; frame recommendations honestly as agronomic planning guidance.
- Keep "type" and "terrain" and "landUnit" strictly in their English enum values. Write "farmName", "label", "notes", "explanation", and "recommendations" following this language rule:
${langRule}`;

  const prompt = `Farmer's Farm Brief: "${userBrief}"
${areaHint ? `Preferred Land Size: ${areaHint} ${unitHint}` : 'Infer land size from the brief (default to 2 acres if unmentioned).'}
${locHint ? `Region/Location: ${locHint}` : ''}

Produce a complete, well-spaced, non-overlapping 3D agricultural farm layout JSON with clear zone labels, practical spatial layout, design explanation, and 4–6 actionable recommendations tailored to the region and requested farming components.`;

  const { data, model } = await callGeminiStructuredJson(prompt, systemInstruction, FARM_LAYOUT_SCHEMA);

  // Server-side defensive de-overlapping nudge pass if Gemini placed two large zones too close
  if (Array.isArray(data?.zones)) {
    const placed: Array<{ x: number; z: number; w: number; d: number }> = [];
    for (const z of data.zones) {
      if (!z?.position || !z?.dimensions) continue;
      let x = Number(z.position.x) || 0;
      let zz = Number(z.position.z) || 0;
      const w = Math.max(2, Math.min(34, Number(z.dimensions.width) || 8));
      const d = Math.max(2, Math.min(28, Number(z.dimensions.depth) || 6));

      // Skip overlap nudging for thin roads/channels
      const isLinear = z.type === 'farm_road' || z.type === 'irrigation_channel';
      if (!isLinear) {
        for (let attempt = 0; attempt < 6; attempt++) {
          const hit = placed.find(
            (p) => Math.abs(x - p.x) < (w + p.w) * 0.48 && Math.abs(zz - p.z) < (d + p.d) * 0.48,
          );
          if (!hit) break;
          if (attempt % 2 === 0) {
            x += (x >= hit.x ? 1 : -1) * Math.max(4, (w + hit.w) * 0.28);
          } else {
            zz += (zz >= hit.z ? 1 : -1) * Math.max(4, (d + hit.d) * 0.28);
          }
        }
        placed.push({ x, z: zz, w, d });
      }
      z.position.x = Math.round(x * 2) / 2;
      z.position.z = Math.round(zz * 2) / 2;
    }
  }

  return {
    ...data,
    sourceModel: model,
  };
}

export interface ComponentAdviceInput {
  componentType: string;
  componentLabel: string;
  dimensions: { width: number; depth: number };
  farmName?: string;
  landArea?: number;
  landUnit?: string;
  location?: string;
  neighboringTypes?: string[];
  language?: string;
}

const COMPONENT_ADVICE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    synergyNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
    placementFeedback: { type: Type.STRING },
    seasonalActions: { type: Type.ARRAY, items: { type: Type.STRING } },
    cautionNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
  },
  required: ['summary', 'synergyNotes', 'placementFeedback', 'seasonalActions', 'cautionNotes'],
};

export async function generateComponentAdvice(input: ComponentAdviceInput) {
  const type = sanitizeInput(input.componentType, 60);
  const label = sanitizeInput(input.componentLabel, 80);
  if (!type) {
    throw new Error('componentType is required.');
  }

  const lang = normalizeLanguageCode(input.language || 'en');
  const langRule = buildStrictMultilingualInstruction(lang);

  const neighbors = Array.isArray(input.neighboringTypes)
    ? input.neighboringTypes.map((n) => sanitizeInput(n, 40)).filter(Boolean).slice(0, 20)
    : [];

  const systemInstruction = `You are KRISHI RAKSHAK's AI Agricultural Advisor.
Give practical, grounded, realistic agronomic and engineering guidance for the selected farm zone inside the farmer's 3D farm design.
Clearly distinguish planning recommendations from guaranteed field outcomes. Never fabricate exact profit figures.
${langRule}`;

  const prompt = `Selected Component: ${label || type} (type: ${type})
Dimensions: ${Number(input.dimensions?.width || 8)}m × ${Number(input.dimensions?.depth || 6)}m
Farm Name: ${sanitizeInput(input.farmName, 80) || 'Integrated Farm'}
Total Farm Area: ${Number(input.landArea || 2)} ${sanitizeInput(input.landUnit, 20) || 'acres'}
Region: ${sanitizeInput(input.location, 80) || 'India (General Tropical/Subtropical)'}
Other Components Present on This Farm: ${neighbors.length > 0 ? neighbors.join(', ') : 'None yet'}

Provide tailored advice covering:
1. A concise role summary for this component at its current size.
2. Specific ecological/operational synergies with the other components present on this farm (or what to add next).
3. Placement & engineering feedback (sunlight, slope, water access, or buffer distance).
4. 3 practical seasonal management actions.
5. 2 honest environmental or maintenance cautions.`;

  const { data, model } = await callGeminiStructuredJson(prompt, systemInstruction, COMPONENT_ADVICE_SCHEMA);
  return {
    ...data,
    sourceModel: model,
  };
}
