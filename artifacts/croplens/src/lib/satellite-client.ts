export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface RasterOverlay {
  dataUrl: string;
  bounds: [[number, number], [number, number]];
  width: number;
  height: number;
  resolutionMeters: number;
}

export type SatelliteMapLayer = 'trueColor' | 'ndvi' | 'evi' | 'ndwi' | 'ndmi' | 'change';

export type FieldHealthLabel =
  | 'Healthy-looking vegetation'
  | 'Moderate vegetation variation'
  | 'Areas requiring inspection'
  | 'Insufficient satellite information';

export interface FieldQuadrantZone {
  id: 'NW' | 'NE' | 'SW' | 'SE';
  label: string;
  meanNDVI: number | null;
  meanEVI: number | null;
  meanNDWI: number | null;
  meanNDMI: number | null;
  validPixels: number;
  totalPixels: number;
  status: FieldHealthLabel;
}

export interface CropStressIndicator {
  id: string;
  category:
    | 'Potential water stress'
    | 'Uneven canopy growth'
    | 'Possible nutrient-related vigor drop'
    | 'Sudden vegetation change'
    | 'Reduced canopy cover';
  level: 'Low' | 'Moderate' | 'Elevated';
  summary: string;
  basis: string[];
  disclaimer: string;
  fieldInspectionSteps: string[];
}

export interface FarmAnalysisRequest {
  farmId?: string;
  userId?: string;
  polygon?: GeoPoint[];
  center?: GeoPoint;
  radiusMeters?: number;
  cropType?: string;
  farmName?: string;
  language?: string;
  dateRangeDays?: number;
  plantingDate?: string;
  growthStage?: string;
}

export interface StressZone {
  id: string;
  name: string;
  bounds: [number, number][];
  avgNdvi: number;
  areaPercent: number;
  status: 'Critical Stress' | 'Moderate Stress';
  advisory: string;
}

export interface SpatialChangeZone {
  id: string;
  category: 'Improved' | 'Stable' | 'Declined' | 'Insufficient Data';
  previousNdvi: number;
  currentNdvi: number;
  ndviDifference: number;
  approxLocation: string;
  bounds: [number, number][];
  statusNote: string;
}

export interface HistoricalObservation {
  id: string;
  observationDate: string;
  formattedDate: string;
  processingDate?: string | null;
  tileId: string;
  dataSource?: string;
  platform: string;
  spatialResolutionMeters?: number;
  sceneCloudCover: number;
  dataQuality: 'GOOD' | 'LIMITED' | 'UNAVAILABLE';
  qualityReason?: string;
  healthLabel?: FieldHealthLabel;
  meanNDVI: number;
  minNDVI: number;
  maxNDVI: number;
  meanEVI?: number;
  minEVI?: number;
  maxEVI?: number;
  meanNDWI?: number;
  minNDWI?: number;
  maxNDWI?: number;
  validCoveragePercent: number;
  stressAreaPercentage: number;
  meanNDMI: number;
  minNDMI: number;
  maxNDMI: number;
  moistureCondition: 'Lower moisture indicator' | 'Moderate moisture indicator' | 'Higher moisture indicator';
  weatherAroundObservation?: {
    sevenDayRainfallMm: number;
    avgTempC: number;
    condition: string;
  };
}

export interface IntervalComparisonSummary {
  windowLabel: '7-Day' | '15-Day' | '30-Day' | 'Seasonal';
  available: boolean;
  reason?: string;
  observationA?: {
    id: string;
    formattedDate: string;
    meanNDVI: number;
    meanEVI?: number;
    meanNDWI?: number;
    meanNDMI: number;
    sceneCloudCover: number;
  };
  observationB?: {
    id: string;
    formattedDate: string;
    meanNDVI: number;
    meanEVI?: number;
    meanNDWI?: number;
    meanNDMI: number;
    sceneCloudCover: number;
  };
  daysApart?: number;
  ndviDifference?: number;
  eviDifference?: number;
  ndwiDifference?: number;
  ndmiDifference?: number;
  cloudCaveat?: string;
}

export interface ObservationComparison {
  observationA: HistoricalObservation;
  observationB: HistoricalObservation;
  daysApart?: number;
  ndviDifference: number;
  eviDifference?: number;
  ndwiDifference?: number;
  percentageChange: number;
  stressAreaDifference: number;
  validCoverageDifference: number;
  ndmiDifference: number;
  cloudCoverA?: number;
  cloudCoverB?: number;
  cloudCaveat?: string;
  improvedPercent?: number;
  declinedPercent?: number;
  stablePercent?: number;
  summary: string;
  possibleCauses: string[];
  changeZones: SpatialChangeZone[];
  changeOverlay: {
    dataUrl: string;
    bounds: [[number, number], [number, number]];
    width: number;
    height: number;
  } | null;
}

export interface CompareObservationsRequest {
  polygon?: GeoPoint[];
  center?: GeoPoint;
  radiusMeters?: number;
  observationAId: string;
  observationBId: string;
}

export interface FarmAlert {
  id: string;
  type: 'VEGETATION STRESS' | 'MOISTURE CHANGE' | 'RAPID CHANGE' | 'DATA QUALITY WARNING';
  title: string;
  message: string;
  dateDetected: string;
  formattedDate: string;
  affectedPercentage: number;
  confidence: 'Low' | 'Medium' | 'High';
  confidenceReason: string;
  previousObservationDate?: string;
  currentObservationDate?: string;
  recommendedInspection: string;
}

export interface WeatherCorrelationPoint {
  date: string;
  formattedDate: string;
  ndvi?: number;
  ndmi?: number;
  hasSatelliteObservation: boolean;
  rainfallMm: number;
  maxTempC: number;
  minTempC: number;
  weatherCode: number;
  condition: string;
  correlationObservation?: string;
}

export interface MonitoringScore {
  score: number;
  rating: 'Optimal' | 'Stable' | 'Moderate Attention' | 'Action Recommended';
  breakdown: {
    vegetationVigor: number;
    moistureRetention: number;
    spatialStability: number;
    weatherResilience: number;
  };
  disclaimer: string;
}

export interface SatelliteAnalysisResult {
  success: boolean;
  farmName: string;
  center: GeoPoint;
  polygon: GeoPoint[];
  farmArea: {
    hectares: number;
    acres: number;
    squareMeters: number;
  };
  observationDate: string;
  formattedDate: string;
  processingDate?: string | null;
  dataSource: string;
  platform: string;
  tileId?: string;
  spatialResolutionMeters?: number;
  sceneCloudCover: number;
  cloudMaskedPercent?: number;
  thumbnailUrl?: string;
  dataAvailabilityStatus?: 'AVAILABLE' | 'PARTIAL_CLOUD' | 'UNAVAILABLE';
  dataQuality: 'GOOD' | 'LIMITED' | 'UNAVAILABLE';
  qualityReason?: string;
  healthLabel?: FieldHealthLabel;
  meanNDVI: number;
  minNDVI: number;
  maxNDVI: number;
  meanEVI?: number;
  minEVI?: number;
  maxEVI?: number;
  meanNDWI?: number;
  minNDWI?: number;
  maxNDWI?: number;
  validCoveragePercent: number;
  vegetationCondition: 'Very Low' | 'Low' | 'Moderate' | 'Healthy' | 'Very Healthy';
  conditionSummary: string;
  healthDistribution: {
    veryLow: number;
    low: number;
    moderate: number;
    healthy: number;
    veryHealthy: number;
  };
  stressAreaPercentage: number;
  stressZones: StressZone[];
  quadrantZones?: FieldQuadrantZone[];
  stressIndicators?: CropStressIndicator[];
  meanNDMI: number;
  minNDMI: number;
  maxNDMI: number;
  moistureCondition: 'Lower moisture indicator' | 'Moderate moisture indicator' | 'Higher moisture indicator';
  moistureSummary: string;
  cropTypeIfKnown?: string;
  growthStage?: string;
  aiAgronomicInsight?: string;
  trueColorOverlay?: RasterOverlay | null;
  ndviOverlay: RasterOverlay | null;
  eviOverlay?: RasterOverlay | null;
  ndwiOverlay?: RasterOverlay | null;
  ndmiOverlay: RasterOverlay | null;
  weatherContext?: {
    recent14DayRainfallMm: number;
    recent7DayRainfallMm: number;
    avgMaxTempC: number;
    source: string;
  };
  healthThresholds?: Record<string, string>;
  indexDefinitions?: Record<
    string,
    {
      name: string;
      formula: string;
      bands: string;
      resolution: string;
      meaning: string;
      limitation?: string;
    }
  >;
  monitoringScore?: MonitoringScore;
  timestamp: string;
}

export interface FarmHistoryRequest {
  farmId?: string;
  userId?: string;
  polygon?: GeoPoint[];
  center?: GeoPoint;
  radiusMeters?: number;
  cropType?: string;
  farmName?: string;
  language?: string;
  periodDays?: number;
  plantingDate?: string;
  growthStage?: string;
}

export interface FarmHistoryResult {
  success: boolean;
  farmName: string;
  center: GeoPoint;
  polygon: GeoPoint[];
  periodDays: number;
  observations: HistoricalObservation[];
  intervalComparisons?: {
    sevenDay: IntervalComparisonSummary;
    fifteenDay: IntervalComparisonSummary;
    thirtyDay: IntervalComparisonSummary;
    seasonal: IntervalComparisonSummary;
  };
  comparison: ObservationComparison | null;
  alerts: FarmAlert[];
  weatherTimeline?: WeatherCorrelationPoint[];
  weatherCorrelation?: WeatherCorrelationPoint[];
  weatherInsights?: string[];
  vegetationTrend?: 'Improving' | 'Stable' | 'Declining' | 'Insufficient Data';
  moistureTrend?: 'Moisture Improving' | 'Moisture Stable' | 'Moisture Declining' | 'Insufficient Data';
  monitoringScore?: MonitoringScore;
  aiAgronomicSynthesis?: string;
  satelliteApiStatus?: 'CONNECTED' | 'DISCONNECTED';
  diagnostics?: Record<string, string>;
  cropContext?: {
    cropType?: string;
    plantingDate?: string;
    growthStage?: string;
    interpretationGuidance: string;
  };
  monitoringEnabled?: boolean;
  timestamp?: string;
}

export type HistoricalAnalysisResult = FarmHistoryResult;

// ==========================================
// PHASE 3 PREDICTIVE FARM INTELLIGENCE TYPES
// ==========================================

export interface FarmBaseline {
  meanNdvi: number;
  medianNdvi: number;
  ndviRange: [number, number];
  meanNdmi: number;
  ndmiRange: [number, number];
  typicalStressPercent: number;
  observationCount: number;
  status: 'ESTABLISHED' | 'BUILDING';
  summaryNote: string;
}

export interface FarmAnomaly {
  id: string;
  type: 'NDVI_DEVIATION' | 'NDMI_DEVIATION' | 'SPATIAL_ANOMALY' | 'WEATHER_DEFICIT' | 'HEAT_SPIKE';
  severity: 'LOW' | 'MODERATE' | 'HIGH';
  deviationValue: number;
  description: string;
  detectedDate: string;
  evidenceLabel: string;
}

export interface VegetationForecast {
  outlook: 'Improving' | 'Stable' | 'Declining' | 'Insufficient Data';
  forecastWindowDays: number;
  estimatedNdviRange: [number, number];
  confidence: 'HIGH' | 'MODERATE' | 'LOW' | 'INSUFFICIENT DATA';
  basisExplanation: string;
  slopePerWeek: number;
}

export interface EmergingRisk {
  id: string;
  riskType:
    | 'Vegetation Decline Risk'
    | 'Moisture Stress Risk'
    | 'Low Rainfall Risk'
    | 'Excess Rainfall Risk'
    | 'Heat Stress Risk'
    | 'Rapid Vegetation Change Risk'
    | 'Persistent Stress Risk'
    | 'Abnormal Farm Pattern Risk'
    | 'Potential pest/disease-related stress signal';
  riskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'INSUFFICIENT DATA';
  confidence: 'High' | 'Medium' | 'Low';
  evidence: string[];
  affectedAreaPercent: number;
  observationWindow: string;
  forecastWindow: string;
  recommendedInspection: string;
  dataQuality: 'GOOD' | 'LIMITED' | 'UNAVAILABLE';
}

export interface InspectionPriorityZone {
  id: string;
  name: string;
  priority: 'Check first' | 'Check soon' | 'Monitor' | 'No current concern detected';
  evidence: string;
  bounds: [number, number][];
  approxLocation: string;
  recommendedInspection: string;
  avgNdvi: number;
  avgNdmi: number;
}

export interface ExplainabilityFactor {
  title: string;
  direction: 'increasing_risk' | 'decreasing_risk' | 'neutral';
  detail: string;
  metricValue?: string;
}

export interface PredictionHistoryRecord {
  id: string;
  createdAt: string;
  overallRisk: string;
  vegetationOutlook: string;
  status: 'Reviewed' | 'Monitoring' | 'Resolved';
  notes: string;
}

export interface PredictiveIntelligenceResult {
  success: boolean;
  farmName: string;
  center: GeoPoint;
  polygon: GeoPoint[];
  modelVersion: string;
  algorithmVersion: string;
  createdAt: string;
  forecastWindow: string;
  inputObservationCount: number;
  dataQuality: 'GOOD' | 'LIMITED' | 'UNAVAILABLE';
  baseline: FarmBaseline;
  vegetationForecast: VegetationForecast;
  moistureRisk: {
    riskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'INSUFFICIENT DATA';
    outlook: string;
    explanation: string;
    ndmiTrend: string;
  };
  weatherRisk: {
    riskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'INSUFFICIENT DATA';
    rainfallContext: string;
    temperatureContext: string;
    forecastContext: string;
    next7DaysRainfallMm: number;
    maxForecastTempC: number;
  };
  overallRiskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'INSUFFICIENT DATA';
  overallRiskScore: number;
  emergingRisks: EmergingRisk[];
  anomalies: FarmAnomaly[];
  inspectionPriorities: InspectionPriorityZone[];
  explainabilityFactors: ExplainabilityFactor[];
  recommendedAction: string;
  nextMonitoringWindow: string;
  aiPredictiveSynthesis?: string;
  relatedSchemes?: {
    scheme_id: string;
    name: string;
    category: string;
    short_description: string;
    official_application_url?: string;
  }[];
  diagnostics?: Record<string, string>;
}

export interface FarmPredictiveRequest {
  farmId?: string;
  userId?: string;
  polygon?: GeoPoint[];
  center?: GeoPoint;
  radiusMeters?: number;
  cropType?: string;
  farmName?: string;
  language?: string;
  plantingDate?: string;
  growthStage?: string;
}

export interface AskPredictiveAiRequest {
  question: string;
  language?: string;
  predictiveData: Partial<PredictiveIntelligenceResult>;
}

export interface SatelliteAssistantRequest {
  question: string;
  language?: string;
  farmName?: string;
  locationLabel?: string;
  cropType?: string;
  growthStage?: string;
  analysis?: {
    observationDate?: string;
    formattedDate?: string;
    dataSource?: string;
    platform?: string;
    spatialResolutionMeters?: number;
    sceneCloudCover?: number;
    validCoveragePercent?: number;
    dataQuality?: string;
    healthLabel?: string;
    meanNDVI?: number;
    minNDVI?: number;
    maxNDVI?: number;
    meanEVI?: number;
    meanNDWI?: number;
    meanNDMI?: number;
    moistureCondition?: string;
    stressAreaPercentage?: number;
    stressIndicators?: Array<{ category: string; level: string; summary: string }>;
    quadrantZones?: Array<{ label: string; meanNDVI: number | null; status: string }>;
  };
  comparison?: {
    dateA?: string;
    dateB?: string;
    ndviDifference?: number;
    eviDifference?: number;
    ndwiDifference?: number;
    ndmiDifference?: number;
    cloudCoverA?: number;
    cloudCoverB?: number;
    summary?: string;
  } | null;
  weatherSummary?: {
    recent14DayRainfallMm?: number;
    recent7DayRainfallMm?: number;
    avgMaxTempC?: number;
    forecast7DayRainfallMm?: number;
  } | null;
}

export interface SatelliteAssistantResponse {
  success?: boolean;
  answer: string;
  groundedMetricsUsed: string[];
  disclaimer: string;
  suggestedQuestions: string[];
  modelUsed: string;
}

export interface LocationSearchResult {
  display_name: string;
  lat: string;
  lon: string;
  type?: string;
}

// Manual State + District lookup coordinates for GPS-free fallback (Module 1)
export const INDIAN_STATES_COORDS: Record<string, GeoPoint> = {
  Karnataka: { lat: 12.9716, lng: 77.5946 },
  Maharashtra: { lat: 19.7515, lng: 75.7139 },
  'Tamil Nadu': { lat: 11.1271, lng: 78.6569 },
  'Andhra Pradesh': { lat: 15.9129, lng: 79.74 },
  Telangana: { lat: 17.8495, lng: 79.1151 },
  Kerala: { lat: 10.8505, lng: 76.2711 },
  Punjab: { lat: 31.1471, lng: 75.3412 },
  Haryana: { lat: 29.0588, lng: 76.0856 },
  'Uttar Pradesh': { lat: 26.8467, lng: 80.9462 },
  'Madhya Pradesh': { lat: 22.9734, lng: 78.6569 },
  Gujarat: { lat: 22.2587, lng: 71.1924 },
  Rajasthan: { lat: 27.0238, lng: 74.2179 },
  Bihar: { lat: 25.0961, lng: 85.3131 },
  'West Bengal': { lat: 22.9868, lng: 87.855 },
  Odisha: { lat: 20.9517, lng: 85.0985 },
  Assam: { lat: 26.2006, lng: 92.9376 },
  Chhattisgarh: { lat: 21.2787, lng: 81.8661 },
  Jharkhand: { lat: 23.6102, lng: 85.2799 },
};

export const KARNATAKA_DISTRICTS_COORDS: Record<string, GeoPoint> = {
  Mandya: { lat: 12.5234, lng: 76.8972 },
  Mysuru: { lat: 12.2958, lng: 76.6394 },
  'Bengaluru Rural': { lat: 13.2846, lng: 77.6078 },
  Belagavi: { lat: 15.8497, lng: 74.4977 },
  Ballari: { lat: 15.1394, lng: 76.9214 },
  Bidar: { lat: 17.9104, lng: 77.5199 },
  Chamarajanagar: { lat: 11.9261, lng: 76.9437 },
  Chikkaballapur: { lat: 13.4355, lng: 77.7315 },
  Chikkamagaluru: { lat: 13.3161, lng: 75.772 },
  Chitradurga: { lat: 14.2251, lng: 76.398 },
  'Dakshina Kannada': { lat: 12.8438, lng: 75.2479 },
  Davanagere: { lat: 14.4644, lng: 75.9218 },
  Dharwad: { lat: 15.4589, lng: 75.0078 },
  Gadag: { lat: 15.4315, lng: 75.6355 },
  Hassan: { lat: 13.0072, lng: 76.0962 },
  Haveri: { lat: 14.7951, lng: 75.3991 },
  Kalaburagi: { lat: 17.3297, lng: 76.8343 },
  Kodagu: { lat: 12.3375, lng: 75.8069 },
  Kolar: { lat: 13.1362, lng: 78.1291 },
  Koppal: { lat: 15.3458, lng: 76.1548 },
  Raichur: { lat: 16.212, lng: 77.3439 },
  Ramanagara: { lat: 12.7209, lng: 77.2799 },
  Shivamogga: { lat: 13.9299, lng: 75.5681 },
  Tumakuru: { lat: 13.3379, lng: 77.1173 },
  Udupi: { lat: 13.3409, lng: 74.7421 },
  'Uttara Kannada': { lat: 14.7937, lng: 74.6869 },
  Vijayapura: { lat: 16.8302, lng: 75.71 },
  Yadgir: { lat: 16.77, lng: 77.1376 },
};

export const CROP_GROWTH_STAGES = [
  'Not specified',
  'Land preparation / Bare soil',
  'Sowing / Emergence',
  'Early vegetative',
  'Active vegetative / Tillering',
  'Flowering / Heading / Fruiting',
  'Grain filling / Ripening',
  'Maturity / Pre-harvest',
  'Post-harvest / Fallow',
];

// 1. Server-side real Copernicus Sentinel-2 / Landsat COG analysis
export async function analyzeFarm(
  request: FarmAnalysisRequest,
  signal?: AbortSignal,
): Promise<SatelliteAnalysisResult> {
  const response = await fetch('/api/satellite/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    let errMsg = 'Satellite service processing error.';
    try {
      const errJson = await response.json();
      if (errJson.message) errMsg = errJson.message;
    } catch {
      // fallback
    }
    throw new Error(errMsg);
  }

  return response.json();
}

// 2. Server-side Historical multi-date real COG analysis
export async function fetchFarmHistory(
  request: FarmHistoryRequest,
  signal?: AbortSignal,
): Promise<FarmHistoryResult> {
  const response = await fetch('/api/satellite/history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    let errMsg = 'Unable to retrieve historical satellite observations.';
    try {
      const errJson = await response.json();
      if (errJson.message) errMsg = errJson.message;
    } catch {
      // fallback
    }
    throw new Error(errMsg);
  }

  return response.json();
}

export const getFarmHistory = fetchFarmHistory;

// 2b. On-demand two-date real pixel comparison (Module 6)
export async function compareSatelliteObservations(
  request: CompareObservationsRequest,
  signal?: AbortSignal,
): Promise<{ success: boolean; comparison: ObservationComparison }> {
  const response = await fetch('/api/satellite/compare', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    let errMsg = 'Unable to compare the two selected satellite observations.';
    try {
      const errJson = await response.json();
      if (errJson.message) errMsg = errJson.message;
    } catch {
      // fallback
    }
    throw new Error(errMsg);
  }

  return response.json();
}

// 2c. KRISHI SATELLITE AI grounded Q&A assistant (Module 7)
export async function askKrishiSatelliteAi(
  request: SatelliteAssistantRequest,
  signal?: AbortSignal,
): Promise<SatelliteAssistantResponse> {
  const response = await fetch('/api/satellite/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    let errMsg = 'Unable to reach Krishi Satellite AI right now.';
    try {
      const errJson = await response.json();
      if (errJson.message) errMsg = errJson.message;
    } catch {
      // fallback
    }
    throw new Error(errMsg);
  }

  return response.json();
}

// 3. Server-side Phase 3 Predictive Farm Intelligence
export async function fetchPredictiveIntelligence(
  request: FarmPredictiveRequest,
  signal?: AbortSignal,
): Promise<PredictiveIntelligenceResult> {
  const response = await fetch('/api/satellite/predictive', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    let errMsg = 'Unable to generate predictive farm intelligence.';
    try {
      const errJson = await response.json();
      if (errJson.message) errMsg = errJson.message;
    } catch {
      // fallback
    }
    throw new Error(errMsg);
  }

  return response.json();
}

// 4. Ask Krishi AI Predictive Q&A
export async function askPredictiveAi(
  request: AskPredictiveAiRequest,
  signal?: AbortSignal,
): Promise<{ answer: string; suggestedQuestions: string[] }> {
  const response = await fetch('/api/satellite/predictive/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    let errMsg = 'Unable to process predictive question.';
    try {
      const errJson = await response.json();
      if (errJson.message) errMsg = errJson.message;
    } catch {
      // fallback
    }
    throw new Error(errMsg);
  }

  return response.json();
}

// 5. Toggle Continuous Farm Monitoring
export async function toggleFarmMonitoring(
  farmId: string,
  enabled: boolean,
): Promise<{ success: boolean; monitoringEnabled: boolean; message: string }> {
  try {
    const res = await fetch('/api/satellite/monitoring/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ farmId, enabled }),
    });
    return await res.json();
  } catch (err: any) {
    return { success: false, monitoringEnabled: enabled, message: err.message };
  }
}

// 6. Health & Diagnostics check for satellite provider
export async function checkSatelliteHealth(): Promise<{
  status: string;
  service: string;
  version: string;
  indices: string[];
}> {
  try {
    const res = await fetch('/api/satellite/health');
    return await res.json();
  } catch {
    return {
      status: 'unavailable',
      service: 'Copernicus Sentinel-2 L2A + NASA/USGS Landsat 8/9 C2-L2',
      version: '3.0.0',
      indices: ['NDVI', 'EVI', 'NDWI', 'NDMI'],
    };
  }
}

// 7. Indian village / district / location search via Nominatim
export async function searchFarmLocations(query: string): Promise<LocationSearchResult[]> {
  if (!query || query.trim().length < 2) return [];

  try {
    const trimmed = query.trim();
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(
      trimmed,
    )}&format=json&countrycodes=in&limit=6&addressdetails=1`;

    const res = await fetch(url, {
      headers: { 'Accept-Language': 'en,hi' },
    });

    if (!res.ok) return [];
    return await res.json();
  } catch (err) {
    console.warn('[Satellite Client] Search error:', err);
    return [];
  }
}

// 8. Calculate polygon area in hectares and acres on client
export function calculateClientPolygonArea(polygon: GeoPoint[]): { hectares: number; acres: number } {
  if (polygon.length < 3) return { hectares: 0, acres: 0 };
  const earthRadius = 6378137;
  let area = 0;

  for (let i = 0; i < polygon.length; i++) {
    const j = (i + 1) % polygon.length;
    const p1 = polygon[i];
    const p2 = polygon[j];
    const lat1 = (p1.lat * Math.PI) / 180;
    const lat2 = (p2.lat * Math.PI) / 180;
    const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;
    area += dLng * (2 + Math.sin(lat1) + Math.sin(lat2));
  }

  area = Math.abs((area * earthRadius * earthRadius) / 2);
  return {
    hectares: Number((area / 10000).toFixed(2)),
    acres: Number((area / 4046.86).toFixed(2)),
  };
}

// 9. Create Inspection Tracker Task
export async function createInspectionTrackerTask(taskData: {
  farmName: string;
  zoneName: string;
  taskDescription: string;
  priority: string;
  coordinates?: { lat: number; lng: number };
}): Promise<{ success: boolean; taskId: string; message: string }> {
  const res = await fetch('/api/satellite/inspections/create', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(taskData),
  });
  if (!res.ok) {
    throw new Error('Failed to create inspection task');
  }
  return res.json();
}

// 10. Share Satellite Report with Expert Network
export async function shareSatelliteReportWithExpert(shareData: {
  farmName: string;
  observationDate: string;
  ndviMean: number;
  ndmiMean: number;
  riskLevel: string;
  notes?: string;
}): Promise<{ success: boolean; shareId: string; message: string }> {
  const res = await fetch('/api/satellite/reports/share', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(shareData),
  });
  if (!res.ok) {
    throw new Error('Failed to share report with expert network');
  }
  return res.json();
}

// 11. Fetch System Diagnostics
export async function fetchSatelliteDiagnostics(): Promise<{
  success: boolean;
  diagnostics: Array<{ name: string; status: string; note: string }>;
}> {
  const res = await fetch('/api/satellite/diagnostics');
  if (!res.ok) {
    throw new Error('Failed to fetch diagnostics');
  }
  return res.json();
}
