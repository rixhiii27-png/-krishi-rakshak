import type {
  AlertPreferences,
  CropCalendarEntry,
  CropObservation,
  FarmAlertItem,
  FarmCrop,
  FarmExpense,
  FarmProfile,
  FarmResource,
  IrrigationMethod,
  IrrigationRecord,
  SoilReport,
} from './smart-farm-types';
import type { WeatherForecast } from './weather-service';
import type { SavedSatelliteObservation } from './satellite-firestore';

export function addDaysToIso(isoDate: string, offsetDays: number): string {
  const base = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) {
    const now = new Date();
    now.setDate(now.getDate() + offsetDays);
    return now.toISOString().split('T')[0];
  }
  base.setDate(base.getDate() + offsetDays);
  return base.toISOString().split('T')[0];
}

export function computeCropProgress(crop: FarmCrop): {
  daysSinceSowing: number;
  daysRemaining: number;
  progressPercent: number;
  stageKey: 'germination' | 'vegetative' | 'flowering' | 'fruiting' | 'harvesting';
  stageLabel: string;
  expectedHarvestDate: string;
} {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const sown = new Date(`${crop.sowingDate}T00:00:00`);
  const diffDays = Number.isNaN(sown.getTime())
    ? 0
    : Math.max(0, Math.floor((today.getTime() - sown.getTime()) / (1000 * 60 * 60 * 24)));
  const duration = Math.max(20, crop.durationDays || 120);
  const pct = Math.min(100, Math.round((diffDays / duration) * 100));
  const remaining = Math.max(0, duration - diffDays);

  let stageKey: 'germination' | 'vegetative' | 'flowering' | 'fruiting' | 'harvesting' = 'germination';
  let stageLabel = 'Germination & Establishment';
  if (pct >= 85) {
    stageKey = 'harvesting';
    stageLabel = 'Maturity & Harvest Ready';
  } else if (pct >= 60) {
    stageKey = 'fruiting';
    stageLabel = 'Fruit / Grain Development';
  } else if (pct >= 38) {
    stageKey = 'flowering';
    stageLabel = 'Flowering & Pollination';
  } else if (pct >= 15) {
    stageKey = 'vegetative';
    stageLabel = 'Vegetative Growth';
  }

  return {
    daysSinceSowing: diffDays,
    daysRemaining: remaining,
    progressPercent: pct,
    stageKey,
    stageLabel,
    expectedHarvestDate: addDaysToIso(crop.sowingDate, duration),
  };
}

// Crop-specific 11-stage cultivation templates (distinct timelines per crop type)
interface StageTemplate {
  stageKey: CropCalendarEntry['stageKey'];
  pctOffset: number; // negative for pre-sowing days, 0..1 fraction of cycle
  fixedDays?: number;
  title: string;
  description: string;
}

const CROP_STAGE_TEMPLATES: Record<string, StageTemplate[]> = {
  paddy: [
    { stageKey: 'land_preparation', pctOffset: 0, fixedDays: -14, title: 'Nursery Bed & Main Field Puddling', description: 'Prepare raised nursery beds and level main paddy field with bunds for uniform water retention.' },
    { stageKey: 'seed_selection', pctOffset: 0, fixedDays: -10, title: 'Certified Seed Treatment', description: 'Select region-recommended paddy variety, test germination, and perform salt-water sorting/seed treatment.' },
    { stageKey: 'sowing', pctOffset: 0, fixedDays: 0, title: 'Transplanting / Direct Seeding', description: 'Transplant 21–25 day seedlings at 20×15 cm spacing (or direct-seed on leveled beds).' },
    { stageKey: 'germination', pctOffset: 0.08, title: 'Root Establishment & Gap Filling', description: 'Maintain shallow 2 cm water film; fill gaps within 7–10 days after transplanting.' },
    { stageKey: 'vegetative', pctOffset: 0.24, title: 'Active Tillering & Weed Control', description: 'Practice Alternate Wetting and Drying (AWD), weed mechanically, and inspect for stem borer.' },
    { stageKey: 'irrigation', pctOffset: 0.36, title: 'Panicle Initiation Water Management', description: 'Avoid moisture stress during panicle initiation; verify bunds and canal inflow.' },
    { stageKey: 'flowering', pctOffset: 0.56, title: 'Heading & Flowering Monitoring', description: 'Maintain steady shallow moisture; avoid spraying insecticides during morning pollination.' },
    { stageKey: 'monitoring', pctOffset: 0.68, title: 'Blast, BPH & Neck Blast Inspection', description: 'Inspect lower stems and panicles for Brown Planthopper and leaf/neck blast symptoms.' },
    { stageKey: 'fruiting', pctOffset: 0.78, title: 'Milky to Dough Grain Filling', description: 'Drain standing water 10–12 days prior to physiological maturity for uniform ripening.' },
    { stageKey: 'harvesting', pctOffset: 1.0, title: 'Harvesting at 80–85% Golden Panicles', description: 'Harvest when grain moisture approaches 20–22% to minimize shattering losses.' },
    { stageKey: 'post_harvest', pctOffset: 1.0, fixedDays: 5, title: 'Threshing & Safe Moisture Drying', description: 'Sun-dry paddy gradually to ~14% moisture before clean gunny/hermetic storage.' },
  ],
  wheat: [
    { stageKey: 'land_preparation', pctOffset: 0, fixedDays: -10, title: 'Fine Seedbed Tilth & Laser Leveling', description: 'Plough and harrow to fine tilth; incorporate well-decomposed FYM before pre-sowing moisture.' },
    { stageKey: 'seed_selection', pctOffset: 0, fixedDays: -5, title: 'Rust-Tolerant Certified Seed Selection', description: 'Choose zone-recommended wheat variety with proven yellow/brown rust tolerance.' },
    { stageKey: 'sowing', pctOffset: 0, fixedDays: 0, title: 'Line Sowing with Seed Drill', description: 'Sow at 20–22.5 cm row spacing and 4–5 cm depth when daytime temperatures cool.' },
    { stageKey: 'germination', pctOffset: 0.08, title: 'Emergence & Stand Count Check', description: 'Verify uniform germination across rows within 7–10 days of sowing.' },
    { stageKey: 'irrigation', pctOffset: 0.18, title: 'Crown Root Initiation (CRI) Irrigation', description: 'Critical first irrigation around 21 days after sowing; delay reduces tillering.' },
    { stageKey: 'vegetative', pctOffset: 0.34, title: 'Tillering, Weed & Nutrient Review', description: 'Scout for Phalaris minor weeds and follow Soil Health Card nitrogen split guidance.' },
    { stageKey: 'monitoring', pctOffset: 0.5, title: 'Jointing & Yellow Rust / Aphid Scouting', description: 'Inspect flag leaves for yellow rust stripes or aphid colonies after humid/cool spells.' },
    { stageKey: 'flowering', pctOffset: 0.62, title: 'Heading & Anthesis Moisture Support', description: 'Ensure light irrigation if topsoil is dry during ear emergence and flowering.' },
    { stageKey: 'fruiting', pctOffset: 0.78, title: 'Milk & Soft Dough Grain Filling', description: 'Protect against heat stress with light evening irrigation only if winds are calm (avoid lodging).' },
    { stageKey: 'harvesting', pctOffset: 1.0, title: 'Harvesting at Golden Maturity', description: 'Harvest when grains are hard and straw turns golden-yellow (~14–16% moisture).' },
    { stageKey: 'post_harvest', pctOffset: 1.0, fixedDays: 4, title: 'Cleaning, Drying & Pest-Free Storage', description: 'Dry grain to <=12% moisture and store in clean moisture-proof bins/sacks.' },
  ],
  tomato: [
    { stageKey: 'land_preparation', pctOffset: 0, fixedDays: -12, title: 'Raised Bed Preparation & Mulching', description: 'Form 90 cm raised beds, mix well-rotted compost/FYM, and lay drip lines or straw mulch.' },
    { stageKey: 'seed_selection', pctOffset: 0, fixedDays: -8, title: 'Virus-Tolerant Nursery Seedling Check', description: 'Select healthy, stocky 25-day seedlings free of leaf curl or damping-off symptoms.' },
    { stageKey: 'sowing', pctOffset: 0, fixedDays: 0, title: 'Evening Transplanting & Light Watering', description: 'Transplant seedlings in late afternoon at 60×45 cm spacing and irrigate immediately.' },
    { stageKey: 'germination', pctOffset: 0.09, title: 'Transplant Recovery & Gap Replacement', description: 'Check root establishment, replace weak seedlings, and install yellow sticky traps.' },
    { stageKey: 'vegetative', pctOffset: 0.25, title: 'Staking, Trellising & Lower Pruning', description: 'Install bamboo/wire stakes and remove lowest yellowing leaves to improve airflow.' },
    { stageKey: 'irrigation', pctOffset: 0.35, title: 'Consistent Drip Moisture Scheduling', description: 'Maintain uniform root-zone moisture to prevent blossom-end rot and fruit cracking.' },
    { stageKey: 'flowering', pctOffset: 0.46, title: 'First Truss Flowering & Pollination', description: 'Monitor flower set during high heat (>35°C) and avoid harsh sprays during bloom.' },
    { stageKey: 'monitoring', pctOffset: 0.58, title: 'Early/Late Blight & Fruit Borer Scouting', description: 'Inspect leaf undersides and green fruits weekly; log any suspect lesions in CropLens.' },
    { stageKey: 'fruiting', pctOffset: 0.72, title: 'Fruit Enlargement & Calcium/Potash Check', description: 'Support heavy clusters on trellis wires and maintain balanced moisture.' },
    { stageKey: 'harvesting', pctOffset: 0.92, title: 'Multi-Pick Breaker/Pink Stage Harvest', description: 'Pick mature fruits every 3–4 days in cool morning hours to maximize shelf life.' },
    { stageKey: 'post_harvest', pctOffset: 1.0, fixedDays: 2, title: 'Shade Grading & Ventilated Crate Packing', description: 'Sort by grade under shade and pack into ventilated plastic crates for mandi dispatch.' },
  ],
  cotton: [
    { stageKey: 'land_preparation', pctOffset: 0, fixedDays: -14, title: 'Deep Summer Ploughing & Ridge Forming', description: 'Expose soil-borne pupae via ploughing and form ridges/furrows for drainage.' },
    { stageKey: 'seed_selection', pctOffset: 0, fixedDays: -6, title: 'Refugia & Certified Seed Verification', description: 'Verify authentic packet seal, germination rate, and refuge seed border plan.' },
    { stageKey: 'sowing', pctOffset: 0, fixedDays: 0, title: 'Dibbling / Precision Sowing', description: 'Sow with onset of reliable monsoon or pre-sowing irrigation at recommended spacing.' },
    { stageKey: 'germination', pctOffset: 0.08, title: 'Thinning & Gap Filling', description: 'Thin to 1–2 vigorous seedlings per hill 12–15 days after emergence.' },
    { stageKey: 'vegetative', pctOffset: 0.24, title: 'Inter-Cultivation & Square Formation Prep', description: 'Control early weeds and monitor for jassids, thrips, and whitefly.' },
    { stageKey: 'irrigation', pctOffset: 0.38, title: 'Critical Square & Boll-Set Moisture Check', description: 'Avoid waterlogging in black soils; provide supplemental irrigation during dry spells.' },
    { stageKey: 'flowering', pctOffset: 0.48, title: 'Square & Flowering Phase Pheromone Traps', description: 'Install pheromone traps to track Pink Bollworm moth counts early.' },
    { stageKey: 'monitoring', pctOffset: 0.62, title: 'Bollworm & Rosette Flower Scouting', description: 'Check 20 random plants for rosette flowers and sucking pests before any intervention.' },
    { stageKey: 'fruiting', pctOffset: 0.76, title: 'Boll Development & Maturation', description: 'Maintain clean inter-rows and reduce late excess nitrogen to prevent rank growth.' },
    { stageKey: 'harvesting', pctOffset: 0.95, title: 'Clean Dry-Boll Picking (Multiple Pickings)', description: 'Pick fully burst dry bolls after morning dew evaporates; keep clean cotton separate.' },
    { stageKey: 'post_harvest', pctOffset: 1.0, fixedDays: 5, title: 'Moisture Drying & Stalk Shredding', description: 'Dry kapas in clean shade and shred old stalks promptly to break bollworm carryover.' },
  ],
  generic: [
    { stageKey: 'land_preparation', pctOffset: 0, fixedDays: -10, title: 'Land Preparation & Organic Matter Incorporation', description: 'Prepare well-drained soil beds/ridges and mix decomposed farmyard manure or compost.' },
    { stageKey: 'seed_selection', pctOffset: 0, fixedDays: -5, title: 'Certified Seed & Variety Selection', description: 'Verify germination percentage and select varieties suited to local soil and rainfall.' },
    { stageKey: 'sowing', pctOffset: 0, fixedDays: 0, title: 'Sowing / Transplanting', description: 'Plant at recommended row/plant spacing and depth under suitable topsoil moisture.' },
    { stageKey: 'germination', pctOffset: 0.1, title: 'Germination & Crop Stand Check', description: 'Monitor uniform sprouting and perform gap filling if emergence is uneven.' },
    { stageKey: 'vegetative', pctOffset: 0.26, title: 'Vegetative Growth & Weeding', description: 'Keep field weed-free during early canopy establishment and review nutrient schedule.' },
    { stageKey: 'irrigation', pctOffset: 0.4, title: 'Mid-Season Irrigation Efficiency Check', description: 'Adjust watering intervals based on local rainfall forecast and topsoil moisture.' },
    { stageKey: 'flowering', pctOffset: 0.54, title: 'Flowering & Pollination Care', description: 'Avoid moisture stress and protect beneficial pollinators during peak bloom.' },
    { stageKey: 'monitoring', pctOffset: 0.66, title: 'Integrated Pest & Disease Field Walk', description: 'Scout leaf undersides, stems, and fruiting parts; photograph unusual symptoms in CropLens.' },
    { stageKey: 'fruiting', pctOffset: 0.78, title: 'Fruit / Grain Filling & Support', description: 'Ensure balanced potassium/moisture availability for uniform sizing and quality.' },
    { stageKey: 'harvesting', pctOffset: 1.0, title: 'Physiological Maturity & Harvesting', description: 'Harvest at optimal maturity during cool morning hours to protect produce quality.' },
    { stageKey: 'post_harvest', pctOffset: 1.0, fixedDays: 3, title: 'Post-Harvest Grading, Drying & Storage', description: 'Clean, shade-sort, dry to safe moisture, and plan mandi/direct-buyer dispatch.' },
  ],
};

export function generateDynamicCropCalendar(crop: FarmCrop, userId: string): CropCalendarEntry[] {
  const lower = crop.cropName.toLowerCase();
  let templateKey: keyof typeof CROP_STAGE_TEMPLATES = 'generic';
  if (lower.includes('paddy') || lower.includes('rice')) templateKey = 'paddy';
  else if (lower.includes('wheat') || lower.includes('barley') || lower.includes('oat')) templateKey = 'wheat';
  else if (lower.includes('tomato') || lower.includes('chilli') || lower.includes('brinjal') || lower.includes('capsicum')) templateKey = 'tomato';
  else if (lower.includes('cotton')) templateKey = 'cotton';

  const duration = Math.max(30, crop.durationDays || 120);
  const template = CROP_STAGE_TEMPLATES[templateKey];
  const nowIso = new Date().toISOString();

  return template.map((step, idx) => {
    const dayOffset =
      step.fixedDays !== undefined
        ? step.pctOffset === 1.0 && step.fixedDays > 0
          ? duration + step.fixedDays
          : step.fixedDays
        : Math.round(duration * step.pctOffset);

    return {
      id: `cal_${crop.id}_${idx + 1}`,
      userId,
      farmCropId: crop.id,
      stageKey: step.stageKey,
      title: step.title,
      description: step.description,
      dueDate: addDaysToIso(crop.sowingDate, dayOffset),
      dayOffset,
      completed: false,
      isCustom: false,
      reminderEnabled: true,
      createdAt: nowIso,
    };
  });
}

// Module 3: FAO-56 Inspired Smart Irrigation Intelligence Calculator
export interface IrrigationAdvisory {
  dataSourceMode: 'sensor_assisted' | 'weather_model_estimate';
  recommendedAction: 'irrigate_today' | 'irrigate_soon' | 'delay_for_rain' | 'hold_moisture_adequate';
  summaryTitle: string;
  explanation: string;
  estimatedLitersPerAcre: number;
  totalEstimatedLiters: number;
  recommendedIntervalDays: number;
  nextSuggestedDate: string;
  rainExpected3DaysMm: number;
  et0EstimateMmDay: number;
  kcFactor: number;
  efficiencyPercent: number;
  conservationTips: string[];
  hardwareNotice: string;
}

export function computeSmartIrrigationAdvisory(params: {
  crop: FarmCrop | null;
  areaAcres: number;
  soilType: string;
  method: IrrigationMethod;
  weather: WeatherForecast | null;
  latestSoilMoistureSensor?: number | null;
  lastIrrigationDate?: string | null;
}): IrrigationAdvisory {
  const area = Math.max(0.1, params.areaAcres || 1);
  const progress = params.crop ? computeCropProgress(params.crop) : null;
  const stageKey = progress?.stageKey || 'vegetative';

  // FAO-56 approximate stage Kc
  const kcMap: Record<string, number> = {
    germination: 0.45,
    vegetative: 0.8,
    flowering: 1.15,
    fruiting: 1.05,
    harvesting: 0.55,
  };
  const kcFactor = kcMap[stageKey] || 0.85;

  // Estimate ET0 from live Open-Meteo temperature & humidity (Hargreaves/Penman proxy)
  const today = params.weather?.days?.[0];
  const tempMax = today?.maxTemperature ?? params.weather?.current?.temperature ?? 31;
  const tempMin = today?.minTemperature ?? Math.max(12, tempMax - 10);
  const humidity = params.weather?.current?.humidity ?? 55;
  const meanTemp = (tempMax + tempMin) / 2;
  const tempRange = Math.max(4, tempMax - tempMin);
  const rawEt0 = 0.0023 * (meanTemp + 17.8) * Math.sqrt(tempRange) * 14.5 * (humidity > 75 ? 0.82 : humidity < 40 ? 1.12 : 1);
  const et0EstimateMmDay = Math.max(2.0, Math.min(8.5, Number(rawEt0.toFixed(1))));

  // Next 3-day forecasted rainfall from Open-Meteo
  const next3Days = (params.weather?.days || []).slice(0, 3);
  const rainExpected3DaysMm = Number(
    next3Days.reduce((acc, d) => acc + (Number(d.rainfall) || 0), 0).toFixed(1),
  );
  const maxRainProb = Math.max(0, ...next3Days.map((d) => d.rainProbability || 0));

  // Method efficiency
  const efficiencyMap: Record<IrrigationMethod, number> = {
    drip: 90,
    sprinkler: 75,
    surface: 55,
    manual: 65,
    rainfed: 60,
  };
  const efficiencyPercent = efficiencyMap[params.method] || 70;

  // Soil water holding factor -> interval
  const soilNorm = (params.soilType || '').toLowerCase();
  const baseInterval = soilNorm.includes('sandy')
    ? 3
    : soilNorm.includes('clay') || soilNorm.includes('black')
      ? 7
      : 5;
  const methodInterval =
    params.method === 'drip'
      ? Math.max(1, Math.round(baseInterval / 2.5))
      : params.method === 'sprinkler'
        ? Math.max(2, Math.round(baseInterval * 0.75))
        : baseInterval;

  // Daily crop water need in mm -> 1 mm over 1 acre = 4046.86 liters
  const cropNeedMmPerDay = et0EstimateMmDay * kcFactor;
  const cycleNeedMm = Math.max(0, cropNeedMmPerDay * methodInterval - rainExpected3DaysMm * 0.8);
  const grossMm = cycleNeedMm / (efficiencyPercent / 100);
  const estimatedLitersPerAcre = Math.round(grossMm * 4046.86);
  const totalEstimatedLiters = Math.round(estimatedLitersPerAcre * area);

  const hasSensor = typeof params.latestSoilMoistureSensor === 'number' && Number.isFinite(params.latestSoilMoistureSensor);
  const dataSourceMode = hasSensor ? 'sensor_assisted' : 'weather_model_estimate';

  let recommendedAction: IrrigationAdvisory['recommendedAction'] = 'irrigate_soon';
  let summaryTitle = 'Schedule Planned Irrigation';
  let explanation = `Estimated crop evapotranspiration is ~${(et0EstimateMmDay * kcFactor).toFixed(1)} mm/day during ${progress?.stageLabel || 'active growth'}.`;

  if (rainExpected3DaysMm >= 12 || maxRainProb >= 70) {
    recommendedAction = 'delay_for_rain';
    summaryTitle = 'Delay Irrigation — Rain Forecasted';
    explanation = `Open-Meteo forecasts ~${rainExpected3DaysMm} mm rainfall (up to ${maxRainProb}% chance) over the next 3 days. Pause irrigation and inspect field drainage after rain.`;
  } else if (hasSensor && (params.latestSoilMoistureSensor as number) >= 58) {
    recommendedAction = 'hold_moisture_adequate';
    summaryTitle = 'Hold Watering — Sensor Moisture Adequate';
    explanation = `Recorded soil moisture is ${params.latestSoilMoistureSensor}%, which is within a healthy root-zone band. Re-check moisture in 24–48 hours.`;
  } else if (hasSensor && (params.latestSoilMoistureSensor as number) < 35) {
    recommendedAction = 'irrigate_today';
    summaryTitle = 'Irrigate Today — Low Recorded Soil Moisture';
    explanation = `Recorded soil moisture (${params.latestSoilMoistureSensor}%) is low during ${progress?.stageLabel || 'growth'}. Apply early-morning or evening irrigation to reduce evaporation.`;
  } else if (stageKey === 'harvesting') {
    recommendedAction = 'hold_moisture_adequate';
    summaryTitle = 'Taper Irrigation Before Harvest';
    explanation = 'Crop is approaching maturity. Reducing irrigation helps uniform ripening and prevents fungal rot or lodging.';
  } else if (params.lastIrrigationDate) {
    const last = new Date(`${params.lastIrrigationDate}T00:00:00`);
    const daysSince = Number.isNaN(last.getTime())
      ? methodInterval
      : Math.floor((Date.now() - last.getTime()) / (1000 * 60 * 60 * 24));
    if (daysSince >= methodInterval) {
      recommendedAction = 'irrigate_today';
      summaryTitle = 'Irrigation Window Due';
      explanation = `It has been ${daysSince} days since your last logged irrigation (target interval ~${methodInterval} days for ${params.method} on ${params.soilType || 'your soil'}).`;
    } else {
      recommendedAction = 'hold_moisture_adequate';
      summaryTitle = `Next Irrigation in ~${Math.max(1, methodInterval - daysSince)} Days`;
      explanation = `Last irrigation was logged ${daysSince} day(s) ago. Check topsoil at 5–8 cm depth before watering again.`;
    }
  }

  const todayIso = new Date().toISOString().split('T')[0];
  const nextSuggestedDate =
    recommendedAction === 'irrigate_today'
      ? todayIso
      : recommendedAction === 'delay_for_rain'
        ? addDaysToIso(todayIso, 3)
        : addDaysToIso(todayIso, Math.max(1, methodInterval));

  const conservationTips: string[] = [
    'Irrigate between 5:30–8:30 AM or after 5:00 PM to reduce wind and solar evaporation loss by 15–25%.',
    params.method === 'surface'
      ? 'Consider alternate-furrow irrigation or switching high-value rows to drip irrigation (PMKSY subsidy eligible).'
      : 'Check emitters, nozzles, and joints weekly for leaks or pressure drops.',
    'Apply 5–7 cm organic straw or crop-residue mulching around beds to preserve topsoil moisture.',
  ];

  const hardwareNotice = hasSensor
    ? 'Calculation incorporates your manually entered/connected soil moisture reading. Krishi Rakshak provides scheduling guidance only and does NOT automatically trigger valves or pumps.'
    : 'Estimate based on Open-Meteo weather forecast, crop stage, soil texture, and irrigation efficiency (no live soil moisture sensor connected). Always verify topsoil moisture physically before irrigating.';

  return {
    dataSourceMode,
    recommendedAction,
    summaryTitle,
    explanation,
    estimatedLitersPerAcre,
    totalEstimatedLiters,
    recommendedIntervalDays: methodInterval,
    nextSuggestedDate,
    rainExpected3DaysMm,
    et0EstimateMmDay,
    kcFactor,
    efficiencyPercent,
    conservationTips,
    hardwareNotice,
  };
}

// Module 4: ICAR Soil Health Card Reference Classification (Never fabricates missing values)
export interface SoilMetricEvaluation {
  key: string;
  label: string;
  valueDisplay: string;
  status: 'low' | 'optimal' | 'high' | 'not_measured';
  note: string;
}

export function evaluateSoilReportICAR(report: SoilReport | null): {
  measuredCount: number;
  totalParameters: number;
  metrics: SoilMetricEvaluation[];
} {
  if (!report) {
    return { measuredCount: 0, totalParameters: 7, metrics: [] };
  }

  const metrics: SoilMetricEvaluation[] = [];
  let measuredCount = 0;

  // 1. pH
  if (typeof report.ph === 'number' && Number.isFinite(report.ph)) {
    measuredCount++;
    const status = report.ph < 6.0 ? 'low' : report.ph > 7.8 ? 'high' : 'optimal';
    metrics.push({
      key: 'ph',
      label: 'Soil pH',
      valueDisplay: `${report.ph.toFixed(1)}`,
      status,
      note:
        status === 'low'
          ? 'Acidic (<6.0) — agricultural lime & organic compost help buffer acidity.'
          : status === 'high'
            ? 'Alkaline (>7.8) — gypsum (per lab recommendation) and organic manure aid reclamation.'
            : 'Near-neutral (6.0–7.8) — optimal nutrient availability for most Indian crops.',
    });
  } else {
    metrics.push({ key: 'ph', label: 'Soil pH', valueDisplay: 'Not measured', status: 'not_measured', note: 'Enter pH from Soil Health Card.' });
  }

  // 2. EC (dS/m)
  if (typeof report.ec === 'number' && Number.isFinite(report.ec)) {
    measuredCount++;
    const status = report.ec <= 1.0 ? 'optimal' : report.ec <= 2.0 ? 'low' : 'high';
    metrics.push({
      key: 'ec',
      label: 'Electrical Conductivity (EC)',
      valueDisplay: `${report.ec.toFixed(2)} dS/m`,
      status: report.ec > 2.0 ? 'high' : 'optimal',
      note:
        report.ec <= 1.0
          ? 'Normal non-saline soil (<1.0 dS/m).'
          : report.ec <= 2.0
            ? 'Slightly elevated salinity (1.0–2.0 dS/m); sensitive seedlings may be affected.'
            : 'Saline (>2.0 dS/m) — improve drainage, leach salts, and select salt-tolerant varieties.',
    });
  } else {
    metrics.push({ key: 'ec', label: 'Electrical Conductivity (EC)', valueDisplay: 'Not measured', status: 'not_measured', note: 'Measures soluble salts (dS/m).' });
  }

  // 3. Organic Carbon (%)
  if (typeof report.organicCarbon === 'number' && Number.isFinite(report.organicCarbon)) {
    measuredCount++;
    const status = report.organicCarbon < 0.5 ? 'low' : report.organicCarbon <= 0.75 ? 'optimal' : 'high';
    metrics.push({
      key: 'oc',
      label: 'Organic Carbon (OC)',
      valueDisplay: `${report.organicCarbon.toFixed(2)}%`,
      status,
      note:
        status === 'low'
          ? 'Low (<0.50% ICAR band) — prioritize FYM, vermicompost, green manuring (Dhaincha/Sunhemp), and crop residue mulching.'
          : status === 'optimal'
            ? 'Medium (0.50–0.75%) — maintain annual organic compost additions.'
            : 'High (>0.75%) — strong soil organic matter and microbial capacity.',
    });
  } else {
    metrics.push({ key: 'oc', label: 'Organic Carbon (OC)', valueDisplay: 'Not measured', status: 'not_measured', note: 'Key indicator of soil fertility and water holding.' });
  }

  // 4. Available Nitrogen (kg/ha) — ICAR <280 Low, 280–560 Medium, >560 High
  if (typeof report.nitrogen === 'number' && Number.isFinite(report.nitrogen)) {
    measuredCount++;
    const status = report.nitrogen < 280 ? 'low' : report.nitrogen <= 560 ? 'optimal' : 'high';
    metrics.push({
      key: 'n',
      label: 'Available Nitrogen (N)',
      valueDisplay: `${report.nitrogen} kg/ha`,
      status,
      note:
        status === 'low'
          ? 'Low (<280 kg/ha) — consider legume rotation, Rhizobium/Azotobacter bio-fertilizers, and split N application per KVK.'
          : status === 'optimal'
            ? 'Medium (280–560 kg/ha) — apply standard split crop requirement.'
            : 'High (>560 kg/ha) — avoid excessive nitrogen to prevent lodging and pest surge.',
    });
  } else {
    metrics.push({ key: 'n', label: 'Available Nitrogen (N)', valueDisplay: 'Not measured', status: 'not_measured', note: 'ICAR standard range: 280–560 kg/ha.' });
  }

  // 5. Available Phosphorus (kg/ha) — ICAR <10 Low, 10–25 Medium, >25 High
  if (typeof report.phosphorus === 'number' && Number.isFinite(report.phosphorus)) {
    measuredCount++;
    const status = report.phosphorus < 10 ? 'low' : report.phosphorus <= 25 ? 'optimal' : 'high';
    metrics.push({
      key: 'p',
      label: 'Available Phosphorus (P)',
      valueDisplay: `${report.phosphorus} kg/ha`,
      status,
      note:
        status === 'low'
          ? 'Low (<10 kg/ha) — incorporate PSB bio-fertilizer and basal phosphorus per Soil Health Card.'
          : status === 'optimal'
            ? 'Medium (10–25 kg/ha) — maintenance basal application supports root growth.'
            : 'High (>25 kg/ha) — reduce basal P to save input cost and avoid zinc lock-up.',
    });
  } else {
    metrics.push({ key: 'p', label: 'Available Phosphorus (P)', valueDisplay: 'Not measured', status: 'not_measured', note: 'ICAR standard range: 10–25 kg/ha.' });
  }

  // 6. Available Potassium (kg/ha) — ICAR <108 Low, 108–280 Medium, >280 High
  if (typeof report.potassium === 'number' && Number.isFinite(report.potassium)) {
    measuredCount++;
    const status = report.potassium < 108 ? 'low' : report.potassium <= 280 ? 'optimal' : 'high';
    metrics.push({
      key: 'k',
      label: 'Available Potassium (K)',
      valueDisplay: `${report.potassium} kg/ha`,
      status,
      note:
        status === 'low'
          ? 'Low (<108 kg/ha) — potassium supports drought resilience and fruit/grain quality.'
          : status === 'optimal'
            ? 'Medium (108–280 kg/ha) — balanced maintenance nutrition.'
            : 'High (>280 kg/ha) — naturally potassium-rich soil.',
    });
  } else {
    metrics.push({ key: 'k', label: 'Available Potassium (K)', valueDisplay: 'Not measured', status: 'not_measured', note: 'ICAR standard range: 108–280 kg/ha.' });
  }

  // 7. Moisture
  if (typeof report.moisturePercent === 'number' && Number.isFinite(report.moisturePercent)) {
    measuredCount++;
    const status = report.moisturePercent < 25 ? 'low' : report.moisturePercent > 75 ? 'high' : 'optimal';
    metrics.push({
      key: 'moisture',
      label: 'Soil Moisture',
      valueDisplay: `${report.moisturePercent}%`,
      status,
      note:
        status === 'low'
          ? 'Dry topsoil (<25%) — check root-zone moisture before next irrigation.'
          : status === 'high'
            ? 'Saturated (>75%) — ensure surface drainage to protect roots.'
            : 'Balanced field moisture range (25–75%).',
    });
  } else {
    metrics.push({ key: 'moisture', label: 'Soil Moisture', valueDisplay: 'Not measured', status: 'not_measured', note: 'Optional gravimetric or sensor moisture %.' });
  }

  return { measuredCount, totalParameters: 7, metrics };
}

// Module 11: Scientific Benchmark Indian Yield Range Estimator (Model-based, Honest Uncertainty)
const ICAR_YIELD_BENCHMARKS_Q_PER_ACRE: Array<{ match: string; min: number; likely: number; max: number; unit: string }> = [
  { match: 'wheat', min: 13, likely: 18, max: 23, unit: 'quintals' },
  { match: 'paddy', min: 16, likely: 22, max: 28, unit: 'quintals' },
  { match: 'rice', min: 16, likely: 22, max: 28, unit: 'quintals' },
  { match: 'maize', min: 14, likely: 20, max: 27, unit: 'quintals' },
  { match: 'tomato', min: 80, likely: 120, max: 165, unit: 'quintals' },
  { match: 'potato', min: 70, likely: 100, max: 135, unit: 'quintals' },
  { match: 'onion', min: 55, likely: 85, max: 115, unit: 'quintals' },
  { match: 'cotton', min: 6, likely: 9.5, max: 13, unit: 'quintals' },
  { match: 'sugarcane', min: 260, likely: 350, max: 450, unit: 'quintals' },
  { match: 'soybean', min: 5.5, likely: 8, max: 11, unit: 'quintals' },
  { match: 'mustard', min: 5, likely: 7.5, max: 10, unit: 'quintals' },
  { match: 'tur', min: 4.5, likely: 6.5, max: 9, unit: 'quintals' },
  { match: 'pigeon pea', min: 4.5, likely: 6.5, max: 9, unit: 'quintals' },
  { match: 'chilli', min: 18, likely: 28, max: 40, unit: 'quintals' },
  { match: 'groundnut', min: 6, likely: 9, max: 12.5, unit: 'quintals' },
  { match: 'ragi', min: 7, likely: 10, max: 14, unit: 'quintals' },
  { match: 'banana', min: 110, likely: 160, max: 220, unit: 'quintals' },
  { match: 'turmeric', min: 65, likely: 95, max: 130, unit: 'quintals' },
];

export interface YieldEstimationResult {
  cropName: string;
  areaAcres: number;
  minQuintals: number;
  likelyQuintals: number;
  maxQuintals: number;
  perAcreRangeLabel: string;
  expectedHarvestWindow: string;
  confidence: 'low' | 'moderate' | 'high';
  influencingFactors: string[];
  missingInformation: string[];
  disclaimer: string;
}

export function computeYieldEstimate(params: {
  crop: FarmCrop;
  soilReport: SoilReport | null;
  weather: WeatherForecast | null;
  latestSatellite: SavedSatelliteObservation | null;
  observations: CropObservation[];
  historicalYieldPerAcre?: number | null;
}): YieldEstimationResult {
  const area = Math.max(0.1, params.crop.areaAcres || 1);
  const lower = params.crop.cropName.toLowerCase();
  const bench =
    ICAR_YIELD_BENCHMARKS_Q_PER_ACRE.find((b) => lower.includes(b.match)) || {
      match: 'general',
      min: 8,
      likely: 12,
      max: 16,
      unit: 'quintals',
    };

  let modifier = 1.0;
  const factors: string[] = [
    `Baseline Indian agronomic reference for ${params.crop.cropName}: ~${bench.min}–${bench.max} quintals/acre.`,
  ];
  const missing: string[] = [];

  // Optional farmer historical average weighting
  let baseMin = bench.min;
  let baseLikely = bench.likely;
  let baseMax = bench.max;
  if (params.historicalYieldPerAcre && params.historicalYieldPerAcre > 0) {
    baseLikely = (bench.likely + params.historicalYieldPerAcre) / 2;
    baseMin = baseLikely * 0.78;
    baseMax = baseLikely * 1.18;
    factors.push(`Blended with your farm's historical yield input (${params.historicalYieldPerAcre} q/acre).`);
  } else {
    missing.push('Previous season actual harvest yield for this plot');
  }

  // Soil report factor
  if (params.soilReport && (params.soilReport.ph !== undefined || params.soilReport.organicCarbon !== undefined)) {
    if (params.soilReport.ph !== undefined && (params.soilReport.ph < 5.5 || params.soilReport.ph > 8.2)) {
      modifier *= 0.9;
      factors.push(`Entered soil pH (${params.soilReport.ph}) is outside optimal neutral band — mild downward adjustment.`);
    } else if (params.soilReport.organicCarbon !== undefined && params.soilReport.organicCarbon >= 0.6) {
      modifier *= 1.05;
      factors.push(`Healthy Soil Organic Carbon (${params.soilReport.organicCarbon}%) supports steady yield potential.`);
    } else {
      factors.push('Soil test record included in model context.');
    }
  } else {
    missing.push('Laboratory Soil Health Card test values (pH, Organic Carbon, N-P-K)');
  }

  // Satellite NDVI factor
  if (params.latestSatellite && params.latestSatellite.dataQuality !== 'UNAVAILABLE') {
    const ndvi = params.latestSatellite.meanNDVI;
    if (ndvi >= 0.6) {
      modifier *= 1.04;
      factors.push(`Latest Sentinel-2 canopy NDVI (${ndvi.toFixed(2)} on ${params.latestSatellite.observationDate}) indicates strong vegetative vigor.`);
    } else if (ndvi < 0.35) {
      modifier *= 0.88;
      factors.push(`Latest Sentinel-2 NDVI (${ndvi.toFixed(2)}) is low for dense canopy — widened uncertainty range.`);
    }
  } else {
    missing.push('Recent cloud-free Satellite NDVI observation for this field');
  }

  // Field health observations
  const highSeverityIssues = params.observations.filter(
    (o) => o.severity === 'high' && o.status !== 'resolved',
  );
  if (highSeverityIssues.length > 0) {
    modifier *= 0.87;
    factors.push(`${highSeverityIssues.length} unresolved high-severity pest/symptom log(s) factored as downside risk.`);
  }

  // Weather heat/rainfall check
  if (params.weather?.days?.length) {
    const peakTemp = Math.max(...params.weather.days.map((d) => d.maxTemperature));
    if (peakTemp >= 41) {
      modifier *= 0.92;
      factors.push(`High forecasted temperature (${Math.round(peakTemp)}°C) adds potential heat-stress risk.`);
    } else {
      factors.push(`Live Open-Meteo 7-day forecast (${Math.round(params.weather.current.temperature)}°C) incorporated.`);
    }
  } else {
    missing.push('Location-specific weather forecast');
  }

  const progress = computeCropProgress(params.crop);
  const harvestStart = addDaysToIso(progress.expectedHarvestDate, -7);
  const harvestEnd = addDaysToIso(progress.expectedHarvestDate, 7);

  const minQuintals = Number((baseMin * modifier * area).toFixed(1));
  const likelyQuintals = Number((baseLikely * modifier * area).toFixed(1));
  const maxQuintals = Number((baseMax * modifier * area).toFixed(1));

  const confidence: YieldEstimationResult['confidence'] =
    missing.length <= 1 ? 'high' : missing.length === 2 ? 'moderate' : 'low';

  return {
    cropName: params.crop.cropName,
    areaAcres: area,
    minQuintals,
    likelyQuintals,
    maxQuintals,
    perAcreRangeLabel: `${(minQuintals / area).toFixed(1)}–${(maxQuintals / area).toFixed(1)} q/acre`,
    expectedHarvestWindow: `${harvestStart} to ${harvestEnd}`,
    confidence,
    influencingFactors: factors,
    missingInformation: missing,
    disclaimer:
      'Model-based agricultural estimate derived from Indian reference ranges and available farm inputs. Actual harvest production depends on weather, pests, seed vigor, and field management — never guaranteed.',
  };
}

// Module 12: Farm Profit & Economics Calculator
export interface ProfitEconomicsResult {
  totalExpensesInr: number;
  expenseByCategory: Record<string, number>;
  estimatedRevenueLowInr: number;
  estimatedRevenueLikelyInr: number;
  estimatedRevenueHighInr: number;
  netProfitLowInr: number;
  netProfitLikelyInr: number;
  netProfitHighInr: number;
  breakEvenPricePerQuintalInr: number;
  profitPerAcreLikelyInr: number;
  profitPerHectareLikelyInr: number;
}

export function computeFarmEconomics(params: {
  expenses: FarmExpense[];
  areaAcres: number;
  minQuintals: number;
  likelyQuintals: number;
  maxQuintals: number;
  assumedPricePerQuintalInr: number;
}): ProfitEconomicsResult {
  const area = Math.max(0.1, params.areaAcres || 1);
  const expenseByCategory: Record<string, number> = {};
  let totalExpensesInr = 0;

  for (const exp of params.expenses) {
    const amt = Math.max(0, Number(exp.amountInr) || 0);
    totalExpensesInr += amt;
    expenseByCategory[exp.category] = (expenseByCategory[exp.category] || 0) + amt;
  }

  const price = Math.max(0, Number(params.assumedPricePerQuintalInr) || 0);
  const estimatedRevenueLowInr = Math.round(params.minQuintals * price);
  const estimatedRevenueLikelyInr = Math.round(params.likelyQuintals * price);
  const estimatedRevenueHighInr = Math.round(params.maxQuintals * price);

  const netProfitLowInr = estimatedRevenueLowInr - totalExpensesInr;
  const netProfitLikelyInr = estimatedRevenueLikelyInr - totalExpensesInr;
  const netProfitHighInr = estimatedRevenueHighInr - totalExpensesInr;

  const breakEvenPricePerQuintalInr =
    params.likelyQuintals > 0 ? Math.round(totalExpensesInr / params.likelyQuintals) : 0;
  const profitPerAcreLikelyInr = Math.round(netProfitLikelyInr / area);
  const profitPerHectareLikelyInr = Math.round(profitPerAcreLikelyInr * 2.47105);

  return {
    totalExpensesInr: Math.round(totalExpensesInr),
    expenseByCategory,
    estimatedRevenueLowInr,
    estimatedRevenueLikelyInr,
    estimatedRevenueHighInr,
    netProfitLowInr,
    netProfitLikelyInr,
    netProfitHighInr,
    breakEvenPricePerQuintalInr,
    profitPerAcreLikelyInr,
    profitPerHectareLikelyInr,
  };
}

// Module 13: Real Data-Driven Configurable Smart Farm Alerts
export function generateSmartFarmAlerts(params: {
  prefs: AlertPreferences;
  activeCrop: FarmCrop | null;
  calendarEntries: CropCalendarEntry[];
  weather: WeatherForecast | null;
  irrigationAdvisory: IrrigationAdvisory | null;
  soilReports: SoilReport[];
  resources: FarmResource[];
  observations: CropObservation[];
  satelliteObs: SavedSatelliteObservation[];
  profile: FarmProfile;
}): FarmAlertItem[] {
  const alerts: FarmAlertItem[] = [];
  const todayIso = new Date().toISOString().split('T')[0];

  // 1. Weather alert (only on real forecasted thresholds)
  if (params.prefs.weather && params.weather?.days?.length) {
    const next2 = params.weather.days.slice(0, 2);
    const heavyRain = next2.find((d) => d.rainfall >= 15 || d.rainProbability >= 75);
    if (heavyRain) {
      alerts.push({
        id: `al_weather_rain_${heavyRain.date}`,
        alertType: 'weather',
        title: `Heavy Rain Forecast (${Math.round(heavyRain.rainfall)} mm · ${heavyRain.rainProbability}%)`,
        message: `Forecasted on ${heavyRain.date}. Pause irrigation, check field drainage channels, and cover stored produce.`,
        severity: 'attention',
        sourceLabel: 'Open-Meteo Forecast',
        actionTab: 'satellite_weather',
      });
    }
    const heatDay = next2.find((d) => d.maxTemperature >= 40);
    if (heatDay) {
      alerts.push({
        id: `al_weather_heat_${heatDay.date}`,
        alertType: 'weather',
        title: `High Heat Advisory (${Math.round(heatDay.maxTemperature)}°C)`,
        message: `Avoid daytime spraying on ${heatDay.date}. Schedule field work and watering for early morning.`,
        severity: 'advisory',
        sourceLabel: 'Open-Meteo Forecast',
        actionTab: 'satellite_weather',
      });
    }
  }

  // 2. Irrigation alert
  if (params.prefs.irrigation && params.irrigationAdvisory) {
    if (params.irrigationAdvisory.recommendedAction === 'irrigate_today') {
      alerts.push({
        id: 'al_irrigation_due',
        alertType: 'irrigation',
        title: params.irrigationAdvisory.summaryTitle,
        message: params.irrigationAdvisory.explanation,
        severity: 'advisory',
        sourceLabel: params.irrigationAdvisory.dataSourceMode === 'sensor_assisted' ? 'Soil Moisture Entry' : 'Weather Estimate',
        actionTab: 'irrigation',
      });
    }
  }

  // 3. Upcoming Crop Calendar Activity (within next 5 days)
  if (params.prefs.activity) {
    const dueSoon = params.calendarEntries.filter((e) => {
      if (e.completed || !e.reminderEnabled) return false;
      const diff =
        (new Date(`${e.dueDate}T00:00:00`).getTime() - new Date(`${todayIso}T00:00:00`).getTime()) /
        (1000 * 60 * 60 * 24);
      return diff >= -3 && diff <= 5;
    });
    for (const item of dueSoon.slice(0, 3)) {
      alerts.push({
        id: `al_act_${item.id}`,
        alertType: 'activity',
        title: `Upcoming Activity: ${item.title}`,
        message: `Scheduled for ${item.dueDate}. ${item.description}`,
        severity: item.dueDate < todayIso ? 'attention' : 'info',
        sourceLabel: 'Your Crop Calendar',
        actionTab: 'calendar',
      });
    }
  }

  // 4. Harvest planning window
  if (params.prefs.harvest && params.activeCrop) {
    const prog = computeCropProgress(params.activeCrop);
    if (prog.daysRemaining <= 14) {
      alerts.push({
        id: `al_harvest_${params.activeCrop.id}`,
        alertType: 'harvest',
        title: `Harvest Window Approaching (~${prog.daysRemaining} days)`,
        message: `Prepare labour, drying space, clean crates/bags, and check local mandi prices for ${params.activeCrop.cropName}.`,
        severity: 'advisory',
        sourceLabel: 'Crop Cycle Schedule',
        actionTab: 'profit',
      });
    }
  }

  // 5. Soil test reminder
  if (params.prefs.soil_test) {
    if (params.soilReports.length === 0) {
      alerts.push({
        id: 'al_soil_missing',
        alertType: 'soil_test',
        title: 'No Soil Test Recorded Yet',
        message: 'Enter your Soil Health Card lab report (pH, Organic Carbon, N-P-K) to unlock accurate nutrient and crop suitability guidance.',
        severity: 'info',
        sourceLabel: 'Soil Intelligence',
        actionTab: 'soil',
      });
    } else {
      const latest = params.soilReports[0];
      const ageDays = Math.floor(
        (Date.now() - new Date(`${latest.sampleDate}T00:00:00`).getTime()) / (1000 * 60 * 60 * 24),
      );
      if (Number.isFinite(ageDays) && ageDays > 365) {
        alerts.push({
          id: 'al_soil_aged',
          alertType: 'soil_test',
          title: 'Annual Soil Test Due',
          message: `Your last soil test (${latest.sampleDate}) is over 1 year old. Schedule a fresh lab test before next season.`,
          severity: 'info',
          sourceLabel: 'Soil Intelligence',
          actionTab: 'soil',
        });
      }
    }
  }

  // 6. Low stock resource reminders
  if (params.prefs.low_stock) {
    const lowItems = params.resources.filter((r) => r.quantity <= r.lowStockThreshold);
    for (const r of lowItems.slice(0, 3)) {
      alerts.push({
        id: `al_stock_${r.id}`,
        alertType: 'low_stock',
        title: `Low Stock: ${r.name}`,
        message: `Remaining quantity is ${r.quantity} ${r.unit} (threshold: ${r.lowStockThreshold} ${r.unit}).`,
        severity: 'advisory',
        sourceLabel: 'Farm Inventory',
        actionTab: 'resources',
      });
    }
  }

  // 7. Crop inspection / unresolved high-severity symptoms
  if (params.prefs.inspection) {
    const unresolved = params.observations.filter((o) => o.status !== 'resolved');
    if (unresolved.length > 0) {
      const top = unresolved[0];
      alerts.push({
        id: `al_obs_${top.id}`,
        alertType: 'inspection',
        title: `Follow-up Crop Inspection (${top.cropName})`,
        message: `Logged symptom on ${top.date}: "${top.symptoms.slice(0, 120)}". Compare progression or escalate to an expert.`,
        severity: top.severity === 'high' ? 'attention' : 'advisory',
        sourceLabel: 'Crop Health Log',
        actionTab: 'health',
      });
    }
  }

  // 8. Satellite observation available
  if (params.prefs.satellite && params.satelliteObs.length > 0) {
    const latestSat = params.satelliteObs[0];
    alerts.push({
      id: `al_sat_${latestSat.id}`,
      alertType: 'satellite',
      title: `Satellite Pass Available (${latestSat.observationDate})`,
      message: `${latestSat.farmName}: Mean NDVI ${latestSat.meanNDVI.toFixed(2)} (${latestSat.healthLabel}). Open Satellite Intelligence for full field map.`,
      severity: latestSat.stressAreaPercentage > 25 ? 'advisory' : 'info',
      sourceLabel: latestSat.platform || 'Sentinel-2',
      actionTab: 'satellite_weather',
    });
  }

  return alerts;
}
