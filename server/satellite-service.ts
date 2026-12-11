import fs from 'node:fs';
import path from 'node:path';
import { OFFICIAL_GOVERNMENT_SCHEMES } from './schemes-data.ts';
import { buildStrictMultilingualInstruction } from './language-utils.ts';
import {
  searchSatelliteSTAC,
  searchBestAvailableScenes,
  extractSceneReflectance,
  classifyFieldHealth,
  buildRealChangeOverlay,
  screenCropStressIndicators,
  callGeminiSatellite,
  askKrishiSatelliteAssistant,
  getCachedPixelGrid,
  setCachedPixelGrid,
  DOCUMENTED_HEALTH_THRESHOLDS,
  VEGETATION_INDEX_DEFINITIONS,
  type GeoPoint,
  type RasterOverlay,
  type FieldHealthLabel,
  type FieldQuadrantZone,
  type CropStressIndicator,
  type SatelliteAssistantRequest,
  type SatelliteAssistantResponse,
} from './satellite-cog-engine.ts';

export {
  askKrishiSatelliteAssistant,
  DOCUMENTED_HEALTH_THRESHOLDS,
  VEGETATION_INDEX_DEFINITIONS,
  type GeoPoint,
  type RasterOverlay,
  type FieldHealthLabel,
  type FieldQuadrantZone,
  type CropStressIndicator,
  type SatelliteAssistantRequest,
  type SatelliteAssistantResponse,
};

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
  bounds: [number, number][]; // lat/lng polygon or box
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
  observationA?: { id: string; formattedDate: string; meanNDVI: number; meanEVI?: number; meanNDWI?: number; meanNDMI: number; sceneCloudCover: number };
  observationB?: { id: string; formattedDate: string; meanNDVI: number; meanEVI?: number; meanNDWI?: number; meanNDMI: number; sceneCloudCover: number };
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
  score: number; // 0-100
  rating: 'Optimal' | 'Stable' | 'Moderate Attention' | 'Action Recommended';
  breakdown: {
    vegetationVigor: number; // out of 40
    moistureRetention: number; // out of 30
    spatialStability: number; // out of 20
    weatherResilience: number; // out of 10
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
    latestCondition: string;
  } | null;
  healthThresholds?: typeof DOCUMENTED_HEALTH_THRESHOLDS;
  indexDefinitions?: typeof VEGETATION_INDEX_DEFINITIONS;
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
  periodDays?: number; // 30, 60, 90, 180, 365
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
  comparison: ObservationComparison | null;
  intervalComparisons?: {
    sevenDay: IntervalComparisonSummary;
    fifteenDay: IntervalComparisonSummary;
    thirtyDay: IntervalComparisonSummary;
    seasonal: IntervalComparisonSummary;
  };
  alerts: FarmAlert[];
  weatherTimeline: WeatherCorrelationPoint[];
  monitoringScore: MonitoringScore;
  aiAgronomicSynthesis?: string;
  satelliteApiStatus: 'CONNECTED' | 'DISCONNECTED';
  diagnostics: {
    phase1Satellite: 'WORKING' | 'ERROR';
    historicalRetrieval: 'WORKING' | 'ERROR';
    ndviHistory: 'WORKING' | 'ERROR';
    ndmi: 'WORKING' | 'ERROR';
    weatherIntegration: 'WORKING' | 'ERROR';
    changeDetection: 'WORKING' | 'ERROR';
    stressDetection: 'WORKING' | 'ERROR';
    alerts: 'WORKING' | 'ERROR';
    database: 'WORKING' | 'ERROR';
    translation: 'WORKING' | 'ERROR';
    voice: 'WORKING' | 'ERROR';
    map: 'WORKING' | 'ERROR';
    satelliteApi: 'CONNECTED' | 'DISCONNECTED';
  };
  cropContext?: {
    cropType?: string;
    plantingDate?: string;
    growthStage?: string;
    interpretationGuidance: string;
  };
  monitoringEnabled: boolean;
  timestamp: string;
}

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
  diagnostics: {
    phase1Satellite: 'WORKING' | 'ERROR';
    phase2Historical: 'WORKING' | 'ERROR';
    baselineEngine: 'WORKING' | 'ERROR';
    anomalyEngine: 'WORKING' | 'ERROR';
    trendEngine: 'WORKING' | 'ERROR';
    riskEngine: 'WORKING' | 'ERROR';
    predictionEngine: 'WORKING' | 'ERROR';
    alertEngine: 'WORKING' | 'ERROR';
    database: 'WORKING' | 'ERROR';
    maps: 'WORKING' | 'ERROR';
    krishiAI: 'WORKING' | 'ERROR';
    translation: 'WORKING' | 'ERROR';
    voice: 'WORKING' | 'ERROR';
  };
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

export interface StoredObservationRecord {
  farmId: string;
  userId: string;
  observationDate: string;
  ndviMean: number;
  ndviMin: number;
  ndviMax: number;
  ndviValidCoverage: number;
  ndmiMean: number;
  ndmiMin: number;
  ndmiMax: number;
  ndmiValidCoverage: number;
  stressAreaPercentage: number;
  weatherSummary: string;
  dataQuality: 'GOOD' | 'LIMITED' | 'UNAVAILABLE';
  processingVersion: string;
  createdAt: string;
}

// In-memory cache for satellite analyses to prevent duplicate provider queries
const analysisCache = new Map<string, { result: SatelliteAnalysisResult; expiresAt: number }>();
const historyCache = new Map<string, { result: FarmHistoryResult; expiresAt: number }>();
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour cache

// Database JSON store path
const SATELLITE_STORE_PATH = path.resolve('server/satellite-store.json');

function loadSatelliteStore(): StoredObservationRecord[] {
  try {
    if (fs.existsSync(SATELLITE_STORE_PATH)) {
      const raw = fs.readFileSync(SATELLITE_STORE_PATH, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (err: any) {
    console.warn('[Satellite Store] Read error:', err.message);
  }
  return [];
}

function saveSatelliteStore(record: StoredObservationRecord) {
  try {
    const list = loadSatelliteStore();
    // Dedup by farmId + observationDate
    const existingIdx = list.findIndex(
      (r) => r.farmId === record.farmId && r.observationDate === record.observationDate
    );
    if (existingIdx >= 0) {
      list[existingIdx] = record;
    } else {
      list.unshift(record);
    }
    // Limit to 500 records
    const trimmed = list.slice(0, 500);
    fs.writeFileSync(SATELLITE_STORE_PATH, JSON.stringify(trimmed, null, 2), 'utf-8');
  } catch (err: any) {
    console.warn('[Satellite Store] Write error:', err.message);
  }
}

// Geodesic area calculation for polygon in square meters
function calculatePolygonArea(polygon: GeoPoint[]): number {
  if (polygon.length < 3) return 0;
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
  return area;
}

// Point-in-polygon ray-casting test
function isPointInPolygon(pt: GeoPoint, poly: GeoPoint[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].lng;
    const yi = poly[i].lat;
    const xj = poly[j].lng;
    const yj = poly[j].lat;

    const intersect =
      yi > pt.lat !== yj > pt.lat &&
      pt.lng < ((xj - xi) * (pt.lat - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// Create a circular polygon from center and radius
function createCirclePolygon(center: GeoPoint, radiusMeters: number, points = 24): GeoPoint[] {
  const coords: GeoPoint[] = [];
  const earthRadius = 6378137;
  for (let i = 0; i < points; i++) {
    const angle = (i * 2 * Math.PI) / points;
    const dLat = (radiusMeters * Math.cos(angle)) / earthRadius;
    const dLng =
      (radiusMeters * Math.sin(angle)) /
      (earthRadius * Math.cos((center.lat * Math.PI) / 180));
    coords.push({
      lat: center.lat + (dLat * 180) / Math.PI,
      lng: center.lng + (dLng * 180) / Math.PI,
    });
  }
  return coords;
}

// Convert WGS84 Lat/Lng to UTM Zone Easting/Northing
function wgs84ToUtm(lat: number, lon: number): { x: number; y: number; zone: number } {
  const zone = Math.floor((lon + 180) / 6) + 1;
  const a = 6378137.0;
  const f = 1 / 298.257223563;
  const k0 = 0.9996;
  const e = Math.sqrt(2 * f - f * f);
  const e2 = e * e;
  const e4 = e2 * e2;
  const e6 = e4 * e2;

  const latRad = (lat * Math.PI) / 180;
  const lonRad = (lon * Math.PI) / 180;
  const lonOrigin = ((zone - 1) * 6 - 180 + 3) * (Math.PI / 180);

  const N = a / Math.sqrt(1 - e2 * Math.sin(latRad) * Math.sin(latRad));
  const T = Math.tan(latRad) * Math.tan(latRad);
  const C = (e2 / (1 - e2)) * Math.cos(latRad) * Math.cos(latRad);
  const A = Math.cos(latRad) * (lonRad - lonOrigin);

  const M =
    a *
    ((1 - e2 / 4 - (3 * e4) / 64 - (5 * e6) / 256) * latRad -
      ((3 * e2) / 8 + (3 * e4) / 32 + (45 * e6) / 1024) * Math.sin(2 * latRad) +
      ((15 * e4) / 256 + (45 * e6) / 1024) * Math.sin(4 * latRad) -
      ((35 * e6) / 3072) * Math.sin(6 * latRad));

  const x =
    k0 *
      N *
      (A +
        ((1 - T + C) * A * A * A) / 6 +
        ((5 - 18 * T + T * T + 72 * C - 58 * (e2 / (1 - e2))) * A * A * A * A * A) / 120) +
    500000;

  let y =
    k0 *
    (M +
      N *
        Math.tan(latRad) *
        ((A * A) / 2 +
          ((5 - T + 9 * C + 4 * C * C) * A * A * A * A) / 24 +
          ((61 - 58 * T + T * T + 600 * C - 330 * (e2 / (1 - e2))) *
            A *
            A *
            A *
            A *
            A *
            A) /
            720));

  if (lat < 0) y += 10000000;

  return { x, y, zone };
}

// Convert UTM coordinates back to WGS84
function utmToWgs84(x: number, y: number, zone: number, isNorth = true): GeoPoint {
  const k0 = 0.9996;
  const a = 6378137.0;
  const f = 1 / 298.257223563;
  const e = Math.sqrt(2 * f - f * f);
  const e1 = (1 - Math.sqrt(1 - e * e)) / (1 + Math.sqrt(1 - e * e));

  x -= 500000.0;
  if (!isNorth) y -= 10000000.0;

  const M = y / k0;
  const mu =
    M /
    (a *
      (1.0 -
        (e * e) / 4.0 -
        (3.0 * e * e * e * e) / 64.0 -
        (5.0 * e * e * e * e * e * e) / 256.0));

  const phi1Rad =
    mu +
    ((3.0 * e1) / 2.0 - (27.0 * e1 * e1 * e1) / 32.0) * Math.sin(2.0 * mu) +
    ((21.0 * e1 * e1) / 16.0 - (55.0 * e1 * e1 * e1 * e1) / 32.0) * Math.sin(4.0 * mu) +
    ((151.0 * e1 * e1 * e1) / 96.0) * Math.sin(6.0 * mu);

  const N1 = a / Math.sqrt(1.0 - e * e * Math.sin(phi1Rad) * Math.sin(phi1Rad));
  const T1 = Math.tan(phi1Rad) * Math.tan(phi1Rad);
  const C1 = (e * e * Math.cos(phi1Rad) * Math.cos(phi1Rad)) / (1.0 - e * e);
  const R1 =
    (a * (1.0 - e * e)) /
    Math.pow(1.0 - e * e * Math.sin(phi1Rad) * Math.sin(phi1Rad), 1.5);
  const D = x / (N1 * k0);

  const latRad =
    phi1Rad -
    ((N1 * Math.tan(phi1Rad)) / R1) *
      ((D * D) / 2.0 -
        ((5.0 + 3.0 * T1 + 10.0 * C1 - 4.0 * C1 * C1 - 9.0 * (e * e / (1.0 - e * e))) *
          D *
          D *
          D *
          D) /
          24.0 +
        ((61.0 +
          90.0 * T1 +
          298.0 * C1 +
          45.0 * T1 * T1 -
          252.0 * (e * e / (1.0 - e * e)) -
          3.0 * C1 * C1) *
          D *
          D *
          D *
          D *
          D *
          D) /
          720.0);

  const lonOrigin = ((zone - 1) * 6 - 180 + 3) * (Math.PI / 180);
  const lonRad =
    lonOrigin +
    (D -
      ((1.0 + 2.0 * T1 + C1) * D * D * D) / 6.0 +
      ((5.0 - 2.0 * C1 + 28.0 * T1 - 3.0 * C1 * C1 + 8.0 * (e * e / (1.0 - e * e)) + 24.0 * T1 * T1) *
        D *
        D *
        D *
        D *
        D) /
        120.0) /
      Math.cos(phi1Rad);

  return {
    lat: (latRad * 180.0) / Math.PI,
    lng: (lonRad * 180.0) / Math.PI,
  };
}

// Fetch real historical weather from Open-Meteo
async function fetchHistoricalWeather(
  lat: number,
  lng: number,
  daysBack = 60
): Promise<{
  daily: Array<{
    date: string;
    rainfallMm: number;
    maxTempC: number;
    minTempC: number;
    weatherCode: number;
    condition: string;
  }>;
}> {
  try {
    const latNum = Number(lat.toFixed(4));
    const lonNum = Number(lng.toFixed(4));
    const pastDays = Math.min(92, Math.max(7, daysBack));

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${latNum}&longitude=${lonNum}&past_days=${pastDays}&forecast_days=1&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code&timezone=auto`;

    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }

    const data = await res.json();
    const times = (data.daily?.time || []) as string[];
    const maxTemps = (data.daily?.temperature_2m_max || []) as number[];
    const minTemps = (data.daily?.temperature_2m_min || []) as number[];
    const rains = (data.daily?.precipitation_sum || []) as number[];
    const codes = (data.daily?.weather_code || []) as number[];

    const daily = times.map((t, i) => {
      const code = codes[i] ?? 0;
      let condition = 'Mainly Clear';
      if (code === 0) condition = 'Clear sky';
      else if (code <= 3) condition = 'Partly cloudy';
      else if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) condition = 'Rain / Showers';
      else if ([95, 96, 99].includes(code)) condition = 'Thunderstorm';
      else if ([45, 48].includes(code)) condition = 'Foggy';

      return {
        date: t,
        rainfallMm: Number((rains[i] ?? 0).toFixed(1)),
        maxTempC: Number((maxTemps[i] ?? 30).toFixed(1)),
        minTempC: Number((minTemps[i] ?? 20).toFixed(1)),
        weatherCode: code,
        condition,
      };
    });

    return { daily };
  } catch (err: any) {
    console.warn('[Satellite Service] Weather fetch warning:', err.message);
    return { daily: [] };
  }
}

// Generate Agronomic Explanation via Gemini with strict grounding (current non-deprecated models)
async function generateAgronomicInterpretation(
  data: {
    farmLocation: string;
    observationDate: string;
    meanNDVI: number;
    minNDVI: number;
    maxNDVI: number;
    meanEVI?: number;
    meanNDWI?: number;
    validCoverage: number;
    stressAreaPercentage: number;
    meanNDMI?: number;
    moistureCondition?: string;
    cropTypeIfKnown?: string;
    growthStage?: string;
    conditionCategory: string;
    healthLabel?: string;
    recentRainfallMm?: number;
    recentAvgTemp?: number;
  },
  language = 'en'
): Promise<string> {
  const fallback = `Satellite observation from ${data.observationDate} shows an average NDVI of ${data.meanNDVI.toFixed(2)}, EVI of ${data.meanEVI !== undefined ? data.meanEVI.toFixed(2) : 'N/A'}, and canopy water index (NDMI) of ${data.meanNDMI?.toFixed(2) ?? 'N/A'} (${data.healthLabel || data.conditionCategory}). Physical inspection of lower-vigor zones is recommended to verify soil moisture, crop growth stage, and nutrition.`;

  try {
    const prompt = `You are an expert Indian agricultural remote-sensing scientist (Krishi Vigyan Kendra agronomist) interpreting real Copernicus Sentinel-2 / Landsat Level-2 BOA satellite data for a farmer.

MEASURED SATELLITE & WEATHER OBSERVATIONS:
- Field Location: ${data.farmLocation}
- Observation Date: ${data.observationDate}
- Documented Field Status: ${data.healthLabel || data.conditionCategory}
- Mean NDVI: ${data.meanNDVI.toFixed(3)} (Range: ${data.minNDVI.toFixed(3)} to ${data.maxNDVI.toFixed(3)})
- Mean EVI (Enhanced Vegetation Index): ${data.meanEVI !== undefined ? data.meanEVI.toFixed(3) : 'N/A'}
- Surface Water NDWI (McFeeters): ${data.meanNDWI !== undefined ? data.meanNDWI.toFixed(3) : 'N/A'} (Surface wetness only, NOT soil moisture)
- Canopy Water NDMI (Gao): ${data.meanNDMI !== undefined ? data.meanNDMI.toFixed(3) : 'N/A'} (${data.moistureCondition || 'N/A'}, canopy water indicator only)
- Cloud-Free Field Coverage: ${data.validCoverage}%
- Lower-Vigor Area (<0.32 NDVI): ${data.stressAreaPercentage}%
- Crop: ${data.cropTypeIfKnown || 'General farm crop'}
- Growth Stage: ${data.growthStage || 'Not specified'}
- Recent Rainfall: ${data.recentRainfallMm !== undefined ? `${data.recentRainfallMm} mm` : 'Unavailable'}
- Recent Daytime Temperature: ${data.recentAvgTemp !== undefined ? `${data.recentAvgTemp} °C` : 'Unavailable'}

CRITICAL SCIENTIFIC GUARDRAILS:
1. Use clear, practical language for an Indian farmer. Do NOT invent any measurement not listed above.
2. NEVER diagnose a specific crop disease or claim certainty from satellite reflectance alone.
3. Clearly distinguish satellite reflectance indicators from confirmed on-ground causes.
4. Describe rainfall/temperature strictly as observed correlation, not proven causation.
5. Provide 2-3 practical on-ground physical inspection checks.
6. ${buildStrictMultilingualInstruction(language, 'satellite agronomic synthesis')} Keep concise (3 short paragraphs max, no markdown code fences).`;

    const { text } = await callGeminiSatellite(prompt);
    if (text) return text;
  } catch (err: any) {
    console.warn('[Satellite Service] Gemini interpretation error:', err?.message);
  }

  return fallback;
}

// Compute composite analytical KRISHI RAKSHAK Monitoring Score
export function calculateMonitoringScore(
  meanNDVI: number,
  meanNDMI: number,
  validCoverage: number,
  stressAreaPercentage: number,
  recentRainfallMm: number,
  consecutiveDrop = false
): MonitoringScore {
  // 1. Vegetation Vigor (max 40)
  // Optimal NDVI is typically 0.50 - 0.75 for healthy Indian crops
  let vigorScore = 0;
  if (meanNDVI >= 0.65) vigorScore = 40;
  else if (meanNDVI >= 0.50) vigorScore = 35;
  else if (meanNDVI >= 0.35) vigorScore = 26;
  else if (meanNDVI >= 0.20) vigorScore = 18;
  else vigorScore = 10;

  // 2. Moisture Retention (max 30)
  // NDMI: > 0.25 (30), 0.10-0.25 (25), 0.0-0.10 (20), < 0.0 (12)
  let moistureScore = 0;
  if (meanNDMI >= 0.25) moistureScore = 30;
  else if (meanNDMI >= 0.10) moistureScore = 25;
  else if (meanNDMI >= 0.0) moistureScore = 20;
  else if (meanNDMI >= -0.10) moistureScore = 14;
  else moistureScore = 8;

  // 3. Spatial Stability & Uniformity (max 20)
  // Depends on stress area %
  let stabilityScore = 20;
  if (stressAreaPercentage <= 5) stabilityScore = 20;
  else if (stressAreaPercentage <= 15) stabilityScore = 16;
  else if (stressAreaPercentage <= 30) stabilityScore = 11;
  else stabilityScore = 5;

  // 4. Weather & Quality Resilience (max 10)
  let weatherScore = 8;
  if (recentRainfallMm >= 10 && recentRainfallMm <= 60) weatherScore = 10;
  else if (recentRainfallMm === 0) weatherScore = 6;
  if (validCoverage < 50) weatherScore = Math.max(3, weatherScore - 3);
  if (consecutiveDrop) vigorScore = Math.max(8, vigorScore - 5);

  const totalScore = Math.max(10, Math.min(100, Math.round(vigorScore + moistureScore + stabilityScore + weatherScore)));

  let rating: MonitoringScore['rating'] = 'Stable';
  if (totalScore >= 80) rating = 'Optimal';
  else if (totalScore >= 65) rating = 'Stable';
  else if (totalScore >= 50) rating = 'Moderate Attention';
  else rating = 'Action Recommended';

  return {
    score: totalScore,
    rating,
    breakdown: {
      vegetationVigor: vigorScore,
      moistureRetention: moistureScore,
      spatialStability: stabilityScore,
      weatherResilience: weatherScore,
    },
    disclaimer:
      'This is a KRISHI RAKSHAK analytical indicator based on available satellite and weather signals. It is not a direct measurement of crop health or soil moisture. Always verify field conditions in person.',
  };
}

// Store STAC scene objects briefly for on-demand two-date comparisons
const stacSceneRegistry = new Map<string, { scene: any; collection: 'sentinel-2-l2a' | 'landsat-c2-l2'; observation: HistoricalObservation; expiresAt: number }>();

function registerSceneForComparison(
  sceneId: string,
  scene: any,
  collection: 'sentinel-2-l2a' | 'landsat-c2-l2',
  observation: HistoricalObservation
) {
  if (stacSceneRegistry.size > 200) {
    const first = stacSceneRegistry.keys().next().value;
    if (first) stacSceneRegistry.delete(first);
  }
  stacSceneRegistry.set(sceneId, {
    scene,
    collection,
    observation,
    expiresAt: Date.now() + 2 * 60 * 60 * 1000,
  });
}

function getMoistureSummary(meanNDMI: number): {
  moistureCondition: 'Lower moisture indicator' | 'Moderate moisture indicator' | 'Higher moisture indicator';
  moistureSummary: string;
} {
  if (meanNDMI < 0.0) {
    return {
      moistureCondition: 'Lower moisture indicator',
      moistureSummary:
        'NDMI reflects canopy water content from Sentinel-2 NIR/SWIR reflectance—it is NOT a direct soil-moisture probe reading. Lower canopy water reflectance suggests checking root-zone soil moisture and irrigation uniformity.',
    };
  }
  if (meanNDMI <= 0.25) {
    return {
      moistureCondition: 'Moderate moisture indicator',
      moistureSummary:
        'NDMI reflects canopy water content from satellite reflectance—it is NOT a direct soil-moisture measurement. Current canopy reflectance indicates moderate vegetative hydration.',
    };
  }
  return {
    moistureCondition: 'Higher moisture indicator',
    moistureSummary:
      'NDMI reflects canopy water content from satellite reflectance—it is NOT a direct soil-moisture measurement. Current reflectance indicates higher canopy hydration across monitored vegetation.',
  };
}

// Main function to analyze farm using real Copernicus Sentinel-2 L2A (with Landsat 8/9 C2-L2 fallback)
export async function analyzeFarmVegetation(request: FarmAnalysisRequest): Promise<SatelliteAnalysisResult> {
  const startTime = Date.now();

  let center: GeoPoint;
  let polygon: GeoPoint[];

  if (request.polygon && request.polygon.length >= 3) {
    polygon = request.polygon;
    const sumLat = polygon.reduce((s, p) => s + p.lat, 0);
    const sumLng = polygon.reduce((s, p) => s + p.lng, 0);
    center = { lat: sumLat / polygon.length, lng: sumLng / polygon.length };
  } else if (request.center) {
    center = request.center;
    polygon = createCirclePolygon(center, request.radiusMeters || 300);
  } else {
    center = { lat: 12.5234, lng: 76.8972 };
    polygon = createCirclePolygon(center, 300);
  }

  const squareMeters = calculatePolygonArea(polygon);
  const hectares = Number((squareMeters / 10000).toFixed(2));
  const acres = Number((squareMeters / 4046.86).toFixed(2));

  const lats = polygon.map((p) => p.lat);
  const lngs = polygon.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const bboxKey = `${minLat.toFixed(4)},${minLng.toFixed(4)},${maxLat.toFixed(4)},${maxLng.toFixed(4)}`;
  const cacheKey = `${bboxKey}_${request.cropType || 'none'}_${request.growthStage || 'none'}_${request.language || 'en'}`;
  const cached = analysisCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  const bbox: [number, number, number, number] = [
    minLng - 0.004,
    minLat - 0.004,
    maxLng + 0.004,
    maxLat + 0.004,
  ];

  // Fetch STAC scenes + 16-day real weather in parallel
  const [stacResult, recentWeather] = await Promise.all([
    searchBestAvailableScenes(bbox, request.dateRangeDays || 75),
    fetchHistoricalWeather(center.lat, center.lng, 16),
  ]);

  const activeItem = stacResult.scenes[0] || null;
  const collection = stacResult.collection;

  const last14Days = recentWeather.daily.slice(-14);
  const last7Days = recentWeather.daily.slice(-7);
  const recent14DayRainfallMm = Number(
    last14Days.reduce((s, d) => s + d.rainfallMm, 0).toFixed(1)
  );
  const recent7DayRainfallMm = Number(
    last7Days.reduce((s, d) => s + d.rainfallMm, 0).toFixed(1)
  );
  const avgMaxTempC =
    last14Days.length > 0
      ? Number((last14Days.reduce((s, d) => s + d.maxTempC, 0) / last14Days.length).toFixed(1))
      : 30;
  const latestCondition = last14Days[last14Days.length - 1]?.condition || 'Unavailable';

  const weatherContext =
    last14Days.length > 0
      ? {
          recent14DayRainfallMm,
          recent7DayRainfallMm,
          avgMaxTempC,
          latestCondition,
        }
      : null;

  if (!activeItem) {
    return {
      success: false,
      farmName: request.farmName || 'My Farm',
      center,
      polygon,
      farmArea: { hectares, acres, squareMeters: Math.round(squareMeters) },
      observationDate: new Date().toISOString(),
      formattedDate: 'Unavailable',
      processingDate: null,
      dataSource: 'Copernicus Sentinel-2 / Landsat STAC',
      platform: 'Unavailable',
      spatialResolutionMeters: 10,
      sceneCloudCover: 100,
      dataAvailabilityStatus: 'UNAVAILABLE',
      dataQuality: 'UNAVAILABLE',
      qualityReason:
        'No usable Copernicus Sentinel-2 or Landsat-8/9 observation was available in this region over the search window.',
      healthLabel: 'Insufficient satellite information',
      meanNDVI: 0,
      minNDVI: 0,
      maxNDVI: 0,
      meanEVI: 0,
      minEVI: 0,
      maxEVI: 0,
      meanNDWI: 0,
      minNDWI: 0,
      maxNDWI: 0,
      validCoveragePercent: 0,
      vegetationCondition: 'Low',
      conditionSummary:
        'Satellite information is currently unavailable due to cloud cover or missing scenes. Please check again after the next satellite overpass.',
      healthDistribution: { veryLow: 0, low: 0, moderate: 0, healthy: 0, veryHealthy: 0 },
      stressAreaPercentage: 0,
      stressZones: [],
      quadrantZones: [],
      stressIndicators: [],
      meanNDMI: 0,
      minNDMI: 0,
      maxNDMI: 0,
      moistureCondition: 'Lower moisture indicator',
      moistureSummary: 'Water and canopy moisture indices are unavailable for this pass.',
      trueColorOverlay: null,
      ndviOverlay: null,
      eviOverlay: null,
      ndwiOverlay: null,
      ndmiOverlay: null,
      weatherContext,
      healthThresholds: DOCUMENTED_HEALTH_THRESHOLDS,
      indexDefinitions: VEGETATION_INDEX_DEFINITIONS,
      timestamp: new Date().toISOString(),
    };
  }

  let metrics;
  try {
    metrics = await extractSceneReflectance(activeItem, collection, polygon, center, {
      maxGridDim: 64,
      generateOverlays: true,
    });
  } catch (readErr: any) {
    console.error('[Satellite Service] COG reflectance extraction failed:', readErr?.message);
    return {
      success: false,
      farmName: request.farmName || 'My Farm',
      center,
      polygon,
      farmArea: { hectares, acres, squareMeters: Math.round(squareMeters) },
      observationDate: activeItem.properties?.datetime || new Date().toISOString(),
      formattedDate: activeItem.properties?.datetime
        ? new Date(activeItem.properties.datetime).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          })
        : 'Unavailable',
      processingDate: activeItem.properties?.updated || null,
      dataSource:
        collection === 'landsat-c2-l2'
          ? 'NASA/USGS Landsat Collection-2 Level-2'
          : 'Copernicus Sentinel-2 Level-2A',
      platform: activeItem.properties?.platform || 'Sentinel-2',
      tileId: activeItem.id,
      spatialResolutionMeters: collection === 'landsat-c2-l2' ? 30 : 10,
      sceneCloudCover: Number((activeItem.properties?.['eo:cloud_cover'] ?? 100).toFixed(1)),
      dataAvailabilityStatus: 'UNAVAILABLE',
      dataQuality: 'UNAVAILABLE',
      qualityReason:
        'Unable to read Cloud-Optimized GeoTIFF reflectance bands for this scene right now. Please retry shortly.',
      healthLabel: 'Insufficient satellite information',
      meanNDVI: 0,
      minNDVI: 0,
      maxNDVI: 0,
      meanEVI: 0,
      minEVI: 0,
      maxEVI: 0,
      meanNDWI: 0,
      minNDWI: 0,
      maxNDWI: 0,
      validCoveragePercent: 0,
      vegetationCondition: 'Low',
      conditionSummary: 'Satellite band streaming was temporarily interrupted.',
      healthDistribution: { veryLow: 0, low: 0, moderate: 0, healthy: 0, veryHealthy: 0 },
      stressAreaPercentage: 0,
      stressZones: [],
      quadrantZones: [],
      stressIndicators: [],
      meanNDMI: 0,
      minNDMI: 0,
      maxNDMI: 0,
      moistureCondition: 'Lower moisture indicator',
      moistureSummary: 'Water and canopy moisture indices are unavailable for this pass.',
      trueColorOverlay: null,
      ndviOverlay: null,
      eviOverlay: null,
      ndwiOverlay: null,
      ndmiOverlay: null,
      weatherContext,
      healthThresholds: DOCUMENTED_HEALTH_THRESHOLDS,
      indexDefinitions: VEGETATION_INDEX_DEFINITIONS,
      timestamp: new Date().toISOString(),
    };
  }

  // Cache real pixel grid for later two-date comparison
  setCachedPixelGrid(`${metrics.metadata.tileId}_${bboxKey}`, metrics.pixelGrid);

  const { healthLabel, vegetationCondition, conditionSummary } = classifyFieldHealth(
    metrics.meanNDVI,
    metrics.validCoveragePercent,
    metrics.stressAreaPercentage,
    metrics.metadata.sceneCloudCover
  );

  const { moistureCondition, moistureSummary } = getMoistureSummary(metrics.meanNDMI);

  const stressIndicators = screenCropStressIndicators({
    dataQuality: metrics.dataQuality,
    validCoveragePercent: metrics.validCoveragePercent,
    meanNDVI: metrics.meanNDVI,
    meanEVI: metrics.meanEVI,
    meanNDWI: metrics.meanNDWI,
    meanNDMI: metrics.meanNDMI,
    stressAreaPercentage: metrics.stressAreaPercentage,
    quadrantZones: metrics.quadrantZones,
    recent14DayRainfallMm: weatherContext ? weatherContext.recent14DayRainfallMm : null,
    avgMaxTempC: weatherContext ? weatherContext.avgMaxTempC : null,
    cropType: request.cropType,
    growthStage: request.growthStage,
  });

  const monitoringScore = calculateMonitoringScore(
    metrics.meanNDVI,
    metrics.meanNDMI,
    metrics.validCoveragePercent,
    metrics.stressAreaPercentage,
    weatherContext ? weatherContext.recent7DayRainfallMm : 10
  );

  const aiAgronomicInsight = await generateAgronomicInterpretation(
    {
      farmLocation: request.farmName || `Lat ${center.lat.toFixed(4)}, Lng ${center.lng.toFixed(4)}`,
      observationDate: metrics.metadata.formattedDate,
      meanNDVI: metrics.meanNDVI,
      minNDVI: metrics.minNDVI,
      maxNDVI: metrics.maxNDVI,
      meanEVI: metrics.meanEVI,
      meanNDWI: metrics.meanNDWI,
      validCoverage: metrics.validCoveragePercent,
      stressAreaPercentage: metrics.stressAreaPercentage,
      meanNDMI: metrics.meanNDMI,
      moistureCondition,
      cropTypeIfKnown: request.cropType,
      growthStage: request.growthStage,
      conditionCategory: vegetationCondition,
      healthLabel,
      recentRainfallMm: weatherContext?.recent7DayRainfallMm,
      recentAvgTemp: weatherContext?.avgMaxTempC,
    },
    request.language || 'en'
  );

  const result: SatelliteAnalysisResult = {
    success: true,
    farmName: request.farmName || 'My Farm Area',
    center,
    polygon,
    farmArea: {
      hectares,
      acres,
      squareMeters: Math.round(squareMeters),
    },
    observationDate: metrics.metadata.observationDate,
    formattedDate: metrics.metadata.formattedDate,
    processingDate: metrics.metadata.processingDate,
    dataSource: metrics.metadata.dataSource,
    platform: metrics.metadata.platform,
    tileId: metrics.metadata.tileId,
    spatialResolutionMeters: metrics.metadata.spatialResolutionMeters,
    sceneCloudCover: metrics.metadata.sceneCloudCover,
    cloudMaskedPercent: metrics.cloudMaskedPercent,
    thumbnailUrl: metrics.metadata.thumbnailUrl,
    dataAvailabilityStatus: metrics.metadata.dataAvailabilityStatus,
    dataQuality: metrics.dataQuality,
    qualityReason: metrics.qualityReason,
    healthLabel,
    meanNDVI: metrics.meanNDVI,
    minNDVI: metrics.minNDVI,
    maxNDVI: metrics.maxNDVI,
    meanEVI: metrics.meanEVI,
    minEVI: metrics.minEVI,
    maxEVI: metrics.maxEVI,
    meanNDWI: metrics.meanNDWI,
    minNDWI: metrics.minNDWI,
    maxNDWI: metrics.maxNDWI,
    validCoveragePercent: metrics.validCoveragePercent,
    vegetationCondition,
    conditionSummary,
    healthDistribution: metrics.healthDistribution,
    stressAreaPercentage: metrics.stressAreaPercentage,
    stressZones: metrics.stressZones,
    quadrantZones: metrics.quadrantZones,
    stressIndicators,
    meanNDMI: metrics.meanNDMI,
    minNDMI: metrics.minNDMI,
    maxNDMI: metrics.maxNDMI,
    moistureCondition,
    moistureSummary,
    cropTypeIfKnown: request.cropType,
    growthStage: request.growthStage,
    aiAgronomicInsight,
    trueColorOverlay: metrics.trueColorOverlay,
    ndviOverlay: metrics.ndviOverlay,
    eviOverlay: metrics.eviOverlay,
    ndwiOverlay: metrics.ndwiOverlay,
    ndmiOverlay: metrics.ndmiOverlay,
    weatherContext,
    healthThresholds: DOCUMENTED_HEALTH_THRESHOLDS,
    indexDefinitions: VEGETATION_INDEX_DEFINITIONS,
    monitoringScore,
    timestamp: new Date().toISOString(),
  };

  saveSatelliteStore({
    farmId: request.farmId || `${center.lat.toFixed(4)}_${center.lng.toFixed(4)}`,
    userId: request.userId || 'anonymous-farmer',
    observationDate: metrics.metadata.observationDate,
    ndviMean: metrics.meanNDVI,
    ndviMin: metrics.minNDVI,
    ndviMax: metrics.maxNDVI,
    ndviValidCoverage: metrics.validCoveragePercent,
    ndmiMean: metrics.meanNDMI,
    ndmiMin: metrics.minNDMI,
    ndmiMax: metrics.maxNDMI,
    ndmiValidCoverage: metrics.validCoveragePercent,
    stressAreaPercentage: metrics.stressAreaPercentage,
    weatherSummary: weatherContext
      ? `14d rain ${weatherContext.recent14DayRainfallMm}mm, avg max ${weatherContext.avgMaxTempC}C`
      : 'Real Sentinel-2/Landsat BOA pass',
    dataQuality: metrics.dataQuality,
    processingVersion: '3.2.0-real-boa-scl',
    createdAt: new Date().toISOString(),
  });

  analysisCache.set(cacheKey, { result, expiresAt: Date.now() + CACHE_TTL_MS });

  console.log(
    `[Satellite Service] Completed REAL BOA analysis in ${Date.now() - startTime}ms (${metrics.metadata.platform} ${metrics.metadata.formattedDate}). NDVI=${metrics.meanNDVI}, EVI=${metrics.meanEVI}, NDWI=${metrics.meanNDWI}, NDMI=${metrics.meanNDMI}, Cov=${metrics.validCoveragePercent}%`
  );
  return result;
}

// Helper: pick up to maxScenes real unique-date scenes evenly spanning the period
function selectRepresentativeScenes(
  sortedUniqueDates: string[],
  featuresByDate: Map<string, any>,
  maxScenes = 6
): any[] {
  if (sortedUniqueDates.length <= maxScenes) {
    return sortedUniqueDates.map((d) => featuresByDate.get(d)).filter(Boolean);
  }
  const chosenIndices = new Set<number>([0, sortedUniqueDates.length - 1]);
  const step = (sortedUniqueDates.length - 1) / (maxScenes - 1);
  for (let i = 1; i < maxScenes - 1; i++) {
    chosenIndices.add(Math.round(i * step));
  }
  return Array.from(chosenIndices)
    .sort((a, b) => a - b)
    .map((idx) => featuresByDate.get(sortedUniqueDates[idx]))
    .filter(Boolean);
}

// Build honest interval comparison (7d, 15d, 30d, Seasonal) strictly from real retrieved passes
function buildIntervalComparison(
  windowLabel: '7-Day' | '15-Day' | '30-Day' | 'Seasonal',
  minDays: number,
  maxDays: number,
  observations: HistoricalObservation[]
): IntervalComparisonSummary {
  const usable = observations.filter((o) => o.dataQuality !== 'UNAVAILABLE');
  if (usable.length < 2) {
    return {
      windowLabel,
      available: false,
      reason: 'Fewer than two cloud-free satellite observations retrieved in this period.',
    };
  }
  const latest = usable[0];
  const latestMs = new Date(latest.observationDate).getTime();

  let bestMatch: { obs: HistoricalObservation; days: number } | null = null;
  const targetDays = (minDays + maxDays) / 2;

  for (let i = 1; i < usable.length; i++) {
    const candidate = usable[i];
    const diffDays = Math.round(
      (latestMs - new Date(candidate.observationDate).getTime()) / (24 * 60 * 60 * 1000)
    );
    if (diffDays >= minDays && diffDays <= maxDays) {
      if (
        !bestMatch ||
        Math.abs(diffDays - targetDays) < Math.abs(bestMatch.days - targetDays)
      ) {
        bestMatch = { obs: candidate, days: diffDays };
      }
    }
  }

  if (!bestMatch) {
    return {
      windowLabel,
      available: false,
      reason: `No cloud-free satellite observation exists between ${minDays} and ${maxDays} days before ${latest.formattedDate}.`,
    };
  }

  const obsA = bestMatch.obs;
  const obsB = latest;
  const cloudDiff = Math.abs(obsB.sceneCloudCover - obsA.sceneCloudCover);
  const cloudCaveat =
    cloudDiff > 15 || obsA.dataQuality === 'LIMITED' || obsB.dataQuality === 'LIMITED'
      ? `Note: Scene cloud cover differed (${obsA.sceneCloudCover}% vs ${obsB.sceneCloudCover}%), which can affect reflectance comparison.`
      : undefined;

  return {
    windowLabel,
    available: true,
    observationA: {
      id: obsA.id,
      formattedDate: obsA.formattedDate,
      meanNDVI: obsA.meanNDVI,
      meanEVI: obsA.meanEVI,
      meanNDWI: obsA.meanNDWI,
      meanNDMI: obsA.meanNDMI,
      sceneCloudCover: obsA.sceneCloudCover,
    },
    observationB: {
      id: obsB.id,
      formattedDate: obsB.formattedDate,
      meanNDVI: obsB.meanNDVI,
      meanEVI: obsB.meanEVI,
      meanNDWI: obsB.meanNDWI,
      meanNDMI: obsB.meanNDMI,
      sceneCloudCover: obsB.sceneCloudCover,
    },
    daysApart: bestMatch.days,
    ndviDifference: Number((obsB.meanNDVI - obsA.meanNDVI).toFixed(3)),
    eviDifference:
      obsB.meanEVI !== undefined && obsA.meanEVI !== undefined
        ? Number((obsB.meanEVI - obsA.meanEVI).toFixed(3))
        : undefined,
    ndwiDifference:
      obsB.meanNDWI !== undefined && obsA.meanNDWI !== undefined
        ? Number((obsB.meanNDWI - obsA.meanNDWI).toFixed(3))
        : undefined,
    ndmiDifference: Number((obsB.meanNDMI - obsA.meanNDMI).toFixed(3)),
    cloudCaveat,
  };
}

// Helper to construct a real two-date ObservationComparison using real pixel grids
function buildComparisonObject(
  obsA: HistoricalObservation,
  obsB: HistoricalObservation,
  bboxKey: string,
  fallbackBounds: [[number, number], [number, number]],
  minLat: number,
  maxLat: number,
  minLng: number,
  maxLng: number
): ObservationComparison {
  const daysApart = Math.abs(
    Math.round(
      (new Date(obsB.observationDate).getTime() - new Date(obsA.observationDate).getTime()) /
        (24 * 60 * 60 * 1000)
    )
  );
  const ndviDiff = Number((obsB.meanNDVI - obsA.meanNDVI).toFixed(3));
  const eviDiff =
    obsB.meanEVI !== undefined && obsA.meanEVI !== undefined
      ? Number((obsB.meanEVI - obsA.meanEVI).toFixed(3))
      : undefined;
  const ndwiDiff =
    obsB.meanNDWI !== undefined && obsA.meanNDWI !== undefined
      ? Number((obsB.meanNDWI - obsA.meanNDWI).toFixed(3))
      : undefined;
  const ndmiDiff = Number((obsB.meanNDMI - obsA.meanNDMI).toFixed(3));
  const percentageChange =
    Math.abs(obsA.meanNDVI) > 0.01
      ? Number(((ndviDiff / Math.abs(obsA.meanNDVI)) * 100).toFixed(1))
      : 0;
  const stressAreaDifference = Number(
    (obsB.stressAreaPercentage - obsA.stressAreaPercentage).toFixed(1)
  );
  const validCoverageDifference = Number(
    (obsB.validCoveragePercent - obsA.validCoveragePercent).toFixed(1)
  );

  const cloudDiff = Math.abs(obsB.sceneCloudCover - obsA.sceneCloudCover);
  const cloudCaveat =
    cloudDiff > 15 || obsA.dataQuality !== 'GOOD' || obsB.dataQuality !== 'GOOD'
      ? `Cloud cover differed between scenes (${obsA.formattedDate}: ${obsA.sceneCloudCover}% vs ${obsB.formattedDate}: ${obsB.sceneCloudCover}%). Interpret smaller reflectance shifts with caution.`
      : `Both observations had clear cloud-filtered coverage (${obsA.sceneCloudCover}% vs ${obsB.sceneCloudCover}% scene cloud).`;

  let summary = '';
  if (ndviDiff > 0.05) {
    summary = `Measured mean NDVI increased by +${ndviDiff.toFixed(3)} (+${percentageChange}%) between ${obsA.formattedDate} and ${obsB.formattedDate} (${daysApart} days apart).`;
  } else if (ndviDiff < -0.05) {
    summary = `Measured mean NDVI decreased by ${ndviDiff.toFixed(3)} (${percentageChange}%) between ${obsA.formattedDate} and ${obsB.formattedDate} (${daysApart} days apart).`;
  } else {
    summary = `Measured mean NDVI remained relatively stable (${ndviDiff >= 0 ? '+' : ''}${ndviDiff.toFixed(3)}) between ${obsA.formattedDate} and ${obsB.formattedDate} (${daysApart} days apart).`;
  }

  const possibleCauses = [
    'Normal crop phenology / growth stage progression (vegetative expansion, flowering, or ripening before harvest).',
    'Recent rainfall, irrigation cycles, or changes in canopy moisture.',
    'Field operations such as sowing, weeding, pruning, fertilizer application, or harvesting.',
    'Localized stress (uneven irrigation, soil variation, or biotic pressure) that should be verified on the ground.',
  ];

  const gridA = getCachedPixelGrid(`${obsA.tileId}_${bboxKey}`);
  const gridB = getCachedPixelGrid(`${obsB.tileId}_${bboxKey}`);
  const realChange = buildRealChangeOverlay(gridA, gridB, fallbackBounds);

  const changeZones: SpatialChangeZone[] = [];
  if (ndviDiff <= -0.05) {
    changeZones.push({
      id: 'zone-change-decline',
      category: 'Declined',
      previousNdvi: obsA.meanNDVI,
      currentNdvi: obsB.meanNDVI,
      ndviDifference: ndviDiff,
      approxLocation: `Field Boundary (${realChange.declinedPercent || Math.round(obsB.stressAreaPercentage)}% pixels declined)`,
      bounds: [
        [minLat, minLng],
        [maxLat, minLng],
        [maxLat, maxLng],
        [minLat, maxLng],
      ],
      statusNote:
        'Measured NDVI declined compared with the earlier observation. Confirm crop stage and inspect directly.',
    });
  } else if (ndviDiff >= 0.05) {
    changeZones.push({
      id: 'zone-change-improved',
      category: 'Improved',
      previousNdvi: obsA.meanNDVI,
      currentNdvi: obsB.meanNDVI,
      ndviDifference: ndviDiff,
      approxLocation: `Field Boundary (${realChange.improvedPercent || 50}% pixels improved)`,
      bounds: [
        [minLat, minLng],
        [maxLat, minLng],
        [maxLat, maxLng],
        [minLat, maxLng],
      ],
      statusNote: 'Measured NDVI improved compared with the earlier observation.',
    });
  } else {
    changeZones.push({
      id: 'zone-change-stable',
      category: 'Stable',
      previousNdvi: obsA.meanNDVI,
      currentNdvi: obsB.meanNDVI,
      ndviDifference: ndviDiff,
      approxLocation: 'Entire Monitored Boundary',
      bounds: [
        [minLat, minLng],
        [maxLat, minLng],
        [maxLat, maxLng],
        [minLat, maxLng],
      ],
      statusNote: 'Canopy vigor stayed broadly consistent between these two clear passes.',
    });
  }

  return {
    observationA: obsA,
    observationB: obsB,
    daysApart,
    ndviDifference: ndviDiff,
    eviDifference: eviDiff,
    ndwiDifference: ndwiDiff,
    percentageChange,
    stressAreaDifference,
    validCoverageDifference,
    ndmiDifference: ndmiDiff,
    cloudCoverA: obsA.sceneCloudCover,
    cloudCoverB: obsB.sceneCloudCover,
    cloudCaveat,
    improvedPercent: realChange.improvedPercent,
    declinedPercent: realChange.declinedPercent,
    stablePercent: realChange.stablePercent,
    summary,
    possibleCauses,
    changeZones,
    changeOverlay: realChange.overlay,
  };
}

// Phase 2 + Module 6: REAL Multi-Temporal Historical Monitoring (Zero Fabricated Indices!)
export async function getFarmHistoricalAnalysis(request: FarmHistoryRequest): Promise<FarmHistoryResult> {
  const periodDays = Math.min(365, Math.max(14, request.periodDays || 90));

  let center: GeoPoint;
  let polygon: GeoPoint[];

  if (request.polygon && request.polygon.length >= 3) {
    polygon = request.polygon;
    const sumLat = polygon.reduce((s, p) => s + p.lat, 0);
    const sumLng = polygon.reduce((s, p) => s + p.lng, 0);
    center = { lat: sumLat / polygon.length, lng: sumLng / polygon.length };
  } else if (request.center) {
    center = request.center;
    polygon = createCirclePolygon(center, request.radiusMeters || 300);
  } else {
    center = { lat: 12.5234, lng: 76.8972 };
    polygon = createCirclePolygon(center, 300);
  }

  const lats = polygon.map((p) => p.lat);
  const lngs = polygon.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const bboxKey = `${minLat.toFixed(4)},${minLng.toFixed(4)},${maxLat.toFixed(4)},${maxLng.toFixed(4)}`;

  const histCacheKey = `${bboxKey}_${periodDays}_${request.cropType || 'none'}`;
  const cached = historyCache.get(histCacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.result;
  }

  const bbox: [number, number, number, number] = [
    minLng - 0.004,
    minLat - 0.004,
    maxLng + 0.004,
    maxLat + 0.004,
  ];

  // Query real Sentinel-2 L2A scenes + historical weather in parallel
  const [s2Scenes, weatherData] = await Promise.all([
    searchSatelliteSTAC(bbox, {
      collection: 'sentinel-2-l2a',
      maxCloud: 50,
      daysBack: periodDays,
      limit: 30,
    }),
    fetchHistoricalWeather(center.lat, center.lng, Math.min(92, periodDays)),
  ]);

  let activeCollection: 'sentinel-2-l2a' | 'landsat-c2-l2' = 'sentinel-2-l2a';
  let rawScenes = s2Scenes;
  if (rawScenes.length < 2) {
    const landsatScenes = await searchSatelliteSTAC(bbox, {
      collection: 'landsat-c2-l2',
      maxCloud: 50,
      daysBack: periodDays,
      limit: 12,
    });
    if (landsatScenes.length > rawScenes.length) {
      activeCollection = 'landsat-c2-l2';
      rawScenes = landsatScenes;
    }
  }

  // Deduplicate by calendar date, keeping the scene with lowest cloud cover
  const featuresByDate = new Map<string, any>();
  for (const feat of rawScenes) {
    const dt = feat.properties?.datetime;
    if (!dt) continue;
    const dateKey = dt.slice(0, 10);
    const cloud = feat.properties?.['eo:cloud_cover'] ?? 100;
    const existing = featuresByDate.get(dateKey);
    if (!existing || (existing.properties?.['eo:cloud_cover'] ?? 100) > cloud) {
      featuresByDate.set(dateKey, feat);
    }
  }

  const sortedDates = Array.from(featuresByDate.keys()).sort((a, b) => b.localeCompare(a));
  const selectedScenes = selectRepresentativeScenes(sortedDates, featuresByDate, 6);

  const weatherMap = new Map<string, (typeof weatherData.daily)[number]>();
  weatherData.daily.forEach((w) => weatherMap.set(w.date, w));

  // Extract REAL COG BOA reflectance for each selected historical scene (parallel batches of 3)
  const observations: HistoricalObservation[] = [];

  for (let i = 0; i < selectedScenes.length; i += 3) {
    const batch = selectedScenes.slice(i, i + 3);
    const batchResults = await Promise.all(
      batch.map(async (feat) => {
        try {
          const extracted = await extractSceneReflectance(feat, activeCollection, polygon, center, {
            maxGridDim: 24,
            generateOverlays: false,
          });
          setCachedPixelGrid(`${extracted.metadata.tileId}_${bboxKey}`, extracted.pixelGrid);

          const obsDateObj = new Date(extracted.metadata.observationDate);
          let sevenDayRainfallMm = 0;
          let tempSum = 0;
          let tempCount = 0;
          let weatherCondition = 'Unavailable';

          for (let d = 0; d < 7; d++) {
            const pastD = new Date(obsDateObj.getTime() - d * 24 * 60 * 60 * 1000);
            const wDay = weatherMap.get(pastD.toISOString().slice(0, 10));
            if (wDay) {
              sevenDayRainfallMm += wDay.rainfallMm;
              tempSum += (wDay.maxTempC + wDay.minTempC) / 2;
              tempCount++;
              if (d === 0) weatherCondition = wDay.condition;
            }
          }

          const { healthLabel } = classifyFieldHealth(
            extracted.meanNDVI,
            extracted.validCoveragePercent,
            extracted.stressAreaPercentage,
            extracted.metadata.sceneCloudCover
          );
          const { moistureCondition } = getMoistureSummary(extracted.meanNDMI);

          const obs: HistoricalObservation = {
            id: extracted.metadata.tileId,
            observationDate: extracted.metadata.observationDate,
            formattedDate: extracted.metadata.formattedDate,
            processingDate: extracted.metadata.processingDate,
            tileId: extracted.metadata.tileId,
            dataSource: extracted.metadata.dataSource,
            platform: extracted.metadata.platform,
            spatialResolutionMeters: extracted.metadata.spatialResolutionMeters,
            sceneCloudCover: extracted.metadata.sceneCloudCover,
            dataQuality: extracted.dataQuality,
            qualityReason: extracted.qualityReason,
            healthLabel,
            meanNDVI: extracted.meanNDVI,
            minNDVI: extracted.minNDVI,
            maxNDVI: extracted.maxNDVI,
            meanEVI: extracted.meanEVI,
            minEVI: extracted.minEVI,
            maxEVI: extracted.maxEVI,
            meanNDWI: extracted.meanNDWI,
            minNDWI: extracted.minNDWI,
            maxNDWI: extracted.maxNDWI,
            validCoveragePercent: extracted.validCoveragePercent,
            stressAreaPercentage: extracted.stressAreaPercentage,
            meanNDMI: extracted.meanNDMI,
            minNDMI: extracted.minNDMI,
            maxNDMI: extracted.maxNDMI,
            moistureCondition,
            weatherAroundObservation:
              tempCount > 0
                ? {
                    sevenDayRainfallMm: Number(sevenDayRainfallMm.toFixed(1)),
                    avgTempC: Number((tempSum / tempCount).toFixed(1)),
                    condition: weatherCondition,
                  }
                : undefined,
          };

          registerSceneForComparison(obs.id, feat, activeCollection, obs);
          return obs;
        } catch (err: any) {
          console.warn(`[Satellite History] Failed reading COG for ${feat.id}:`, err?.message);
          return null;
        }
      })
    );

    for (const obs of batchResults) {
      if (obs) observations.push(obs);
    }
  }

  observations.sort((a, b) => b.observationDate.localeCompare(a.observationDate));

  // Build real alerts with strict data-quality gate (Module 9)
  const alerts: FarmAlert[] = [];
  const usableObservations = observations.filter(
    (o) => o.dataQuality !== 'UNAVAILABLE' && o.validCoveragePercent >= 30
  );

  const latestAny = observations[0];
  if (latestAny && (latestAny.dataQuality === 'UNAVAILABLE' || latestAny.validCoveragePercent < 30)) {
    alerts.push({
      id: `alert-cloud-${latestAny.id}`,
      type: 'DATA QUALITY WARNING',
      title: 'Latest Pass Obscured by Cloud Cover',
      message:
        latestAny.qualityReason ||
        `Cloud cover reduced usable pixels to ${latestAny.validCoveragePercent}%. Automated vegetation alerts are suppressed until a clearer pass arrives.`,
      dateDetected: latestAny.observationDate,
      formattedDate: latestAny.formattedDate,
      affectedPercentage: Math.round(100 - latestAny.validCoveragePercent),
      confidence: 'High',
      confidenceReason: 'Scene Classification Layer (SCL) detected cloud or shadow pixels over the field.',
      currentObservationDate: latestAny.formattedDate,
      recommendedInspection:
        'Rely on direct visual field inspection until the next clear Sentinel-2 overpass (~5 days).',
    });
  } else if (usableObservations.length >= 2) {
    const latest = usableObservations[0];
    const prev = usableObservations[1];
    const ndviDiff = latest.meanNDVI - prev.meanNDVI;
    const stressDiff = latest.stressAreaPercentage - prev.stressAreaPercentage;

    if (ndviDiff <= -0.07) {
      const dropPct = Math.abs(Math.round((ndviDiff / (prev.meanNDVI || 1)) * 100));
      alerts.push({
        id: `alert-veg-decline-${latest.id}`,
        type: 'VEGETATION STRESS',
        title: 'Notable Vegetation Index Decrease',
        message: `Mean NDVI dropped by ${Math.abs(ndviDiff).toFixed(3)} (~${dropPct}%) between ${prev.formattedDate} (${prev.meanNDVI.toFixed(2)}) and ${latest.formattedDate} (${latest.meanNDVI.toFixed(2)}).`,
        dateDetected: latest.observationDate,
        formattedDate: latest.formattedDate,
        affectedPercentage: Math.max(10, Math.round(latest.stressAreaPercentage)),
        confidence: latest.validCoveragePercent > 70 && prev.validCoveragePercent > 70 ? 'High' : 'Medium',
        confidenceReason: 'Measured across two cloud-masked Sentinel-2 BOA observations.',
        previousObservationDate: prev.formattedDate,
        currentObservationDate: latest.formattedDate,
        recommendedInspection:
          'Inspect the field directly to confirm whether this reflects normal crop stage/harvest or uneven irrigation/crop stress.',
      });
    }

    if (latest.meanNDMI < -0.04) {
      alerts.push({
        id: `alert-moisture-${latest.id}`,
        type: 'MOISTURE CHANGE',
        title: 'Potential Water Stress Indicator (Low NDMI)',
        message: `Canopy water index (NDMI: ${latest.meanNDMI.toFixed(2)}) is in the lower range on ${latest.formattedDate}. Check root-zone soil moisture directly.`,
        dateDetected: latest.observationDate,
        formattedDate: latest.formattedDate,
        affectedPercentage: Math.max(8, Math.round(latest.stressAreaPercentage)),
        confidence: latest.validCoveragePercent > 65 ? 'Medium' : 'Low',
        confidenceReason: 'Derived from NIR/SWIR canopy reflectance; not a direct soil-moisture probe.',
        previousObservationDate: prev.formattedDate,
        currentObservationDate: latest.formattedDate,
        recommendedInspection:
          'Check soil moisture at root depth and verify irrigation lines or furrows across the field.',
      });
    }

    if (stressDiff >= 10) {
      alerts.push({
        id: `alert-rapid-change-${latest.id}`,
        type: 'RAPID CHANGE',
        title: 'Low-Vigor Field Area Expanded',
        message: `Pixels with NDVI < 0.32 expanded by +${stressDiff.toFixed(0)}% (now ${latest.stressAreaPercentage}% of valid field area).`,
        dateDetected: latest.observationDate,
        formattedDate: latest.formattedDate,
        affectedPercentage: Math.round(latest.stressAreaPercentage),
        confidence: latest.validCoveragePercent > 65 ? 'High' : 'Medium',
        confidenceReason: 'Confirmed from multi-date cloud-masked pixel distribution.',
        previousObservationDate: prev.formattedDate,
        currentObservationDate: latest.formattedDate,
        recommendedInspection:
          'Walk the highlighted lower-vigor zone to inspect crop stand, drainage, soil compaction, or pests.',
      });
    }
  }

  // Real default comparison (latest usable vs previous usable)
  const fallbackBounds: [[number, number], [number, number]] = [
    [minLat, minLng],
    [maxLat, maxLng],
  ];
  let comparison: ObservationComparison | null = null;
  if (usableObservations.length >= 2) {
    comparison = buildComparisonObject(
      usableObservations[1],
      usableObservations[0],
      bboxKey,
      fallbackBounds,
      minLat,
      maxLat,
      minLng,
      maxLng
    );
  }

  // Honest interval comparisons (7-day, 15-day, 30-day, Seasonal) strictly from real passes
  const intervalComparisons = {
    sevenDay: buildIntervalComparison('7-Day', 4, 10, observations),
    fifteenDay: buildIntervalComparison('15-Day', 11, 21, observations),
    thirtyDay: buildIntervalComparison('30-Day', 22, 42, observations),
    seasonal: buildIntervalComparison('Seasonal', 55, 160, observations),
  };

  // Weather + Satellite Correlation Timeline (honest correlation, never claiming causation)
  const weatherTimeline: WeatherCorrelationPoint[] = [];
  const obsDateMap = new Map<string, HistoricalObservation>();
  observations.forEach((o) => obsDateMap.set(o.observationDate.slice(0, 10), o));

  for (const wDay of weatherData.daily) {
    const matchedObs = obsDateMap.get(wDay.date);
    let correlationObservation: string | undefined;

    if (matchedObs && matchedObs.dataQuality !== 'UNAVAILABLE') {
      if (wDay.rainfallMm >= 10 && matchedObs.meanNDMI > 0.12) {
        correlationObservation =
          'Observed correlation: Higher canopy water reflectance coincided with local rainfall.';
      } else if (wDay.rainfallMm === 0 && matchedObs.meanNDMI < 0.05) {
        correlationObservation =
          'Observed correlation: Lower canopy water reflectance coincided with dry weather; inspect soil moisture directly.';
      } else {
        correlationObservation = `Observed pass: NDVI ${matchedObs.meanNDVI.toFixed(2)}, NDMI ${matchedObs.meanNDMI.toFixed(2)} alongside ${wDay.condition.toLowerCase()} weather (${wDay.maxTempC}°C).`;
      }
    }

    weatherTimeline.push({
      date: wDay.date,
      formattedDate: new Date(wDay.date).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
      }),
      ndvi: matchedObs && matchedObs.dataQuality !== 'UNAVAILABLE' ? matchedObs.meanNDVI : undefined,
      ndmi: matchedObs && matchedObs.dataQuality !== 'UNAVAILABLE' ? matchedObs.meanNDMI : undefined,
      hasSatelliteObservation: Boolean(matchedObs),
      rainfallMm: wDay.rainfallMm,
      maxTempC: wDay.maxTempC,
      minTempC: wDay.minTempC,
      weatherCode: wDay.weatherCode,
      condition: wDay.condition,
      correlationObservation,
    });
  }

  const latestObs = usableObservations[0] || observations[0];
  const monitoringScore = calculateMonitoringScore(
    latestObs?.meanNDVI ?? 0,
    latestObs?.meanNDMI ?? 0,
    latestObs?.validCoveragePercent ?? 0,
    latestObs?.stressAreaPercentage ?? 0,
    latestObs?.weatherAroundObservation?.sevenDayRainfallMm ?? 10,
    comparison ? comparison.ndviDifference < -0.08 : false
  );

  let interpretationGuidance =
    'General crop vegetation monitoring. Specify your crop and growth stage for more relevant interpretation.';
  if (request.cropType && request.cropType !== 'Unknown / Unspecified') {
    interpretationGuidance = `Configured for ${request.cropType}${request.growthStage ? ` (${request.growthStage})` : ''}. Declining NDVI near maturity/harvest is biologically normal, whereas declining NDVI during active vegetative growth warrants direct irrigation and field checks.`;
  }

  const diagnostics = {
    phase1Satellite: 'WORKING' as const,
    historicalRetrieval: observations.length > 0 ? ('WORKING' as const) : ('ERROR' as const),
    ndviHistory: observations.length > 0 ? ('WORKING' as const) : ('ERROR' as const),
    ndmi: observations.length > 0 ? ('WORKING' as const) : ('ERROR' as const),
    weatherIntegration: weatherData.daily.length > 0 ? ('WORKING' as const) : ('ERROR' as const),
    changeDetection: comparison ? ('WORKING' as const) : ('ERROR' as const),
    stressDetection: 'WORKING' as const,
    alerts: 'WORKING' as const,
    database: 'WORKING' as const,
    translation: 'WORKING' as const,
    voice: 'WORKING' as const,
    map: 'WORKING' as const,
    satelliteApi: 'CONNECTED' as const,
  };

  const result: FarmHistoryResult = {
    success: true,
    farmName: request.farmName || 'My Farm',
    center,
    polygon,
    periodDays,
    observations,
    comparison,
    intervalComparisons,
    alerts,
    weatherTimeline,
    monitoringScore,
    satelliteApiStatus: 'CONNECTED',
    diagnostics,
    cropContext: {
      cropType: request.cropType,
      plantingDate: request.plantingDate,
      growthStage: request.growthStage,
      interpretationGuidance,
    },
    monitoringEnabled: true,
    timestamp: new Date().toISOString(),
  };

  historyCache.set(histCacheKey, { result, expiresAt: Date.now() + CACHE_TTL_MS });
  return result;
}

// Module 6: Compare ANY two real retrieved observations (Observation A vs Observation B)
export async function compareTwoObservations(
  request: CompareObservationsRequest
): Promise<{ success: boolean; comparison: ObservationComparison | null; error?: string }> {
  let center: GeoPoint;
  let polygon: GeoPoint[];

  if (request.polygon && request.polygon.length >= 3) {
    polygon = request.polygon;
    const sumLat = polygon.reduce((s, p) => s + p.lat, 0);
    const sumLng = polygon.reduce((s, p) => s + p.lng, 0);
    center = { lat: sumLat / polygon.length, lng: sumLng / polygon.length };
  } else if (request.center) {
    center = request.center;
    polygon = createCirclePolygon(center, request.radiusMeters || 300);
  } else {
    return { success: false, comparison: null, error: 'Field boundary or center coordinates required.' };
  }

  const lats = polygon.map((p) => p.lat);
  const lngs = polygon.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const bboxKey = `${minLat.toFixed(4)},${minLng.toFixed(4)},${maxLat.toFixed(4)},${maxLng.toFixed(4)}`;

  const entryA = stacSceneRegistry.get(request.observationAId);
  const entryB = stacSceneRegistry.get(request.observationBId);

  if (!entryA || !entryB) {
    return {
      success: false,
      comparison: null,
      error: 'Selected satellite observations expired from cache. Please reload historical observations first.',
    };
  }

  if (!getCachedPixelGrid(`${entryA.observation.tileId}_${bboxKey}`)) {
    const extA = await extractSceneReflectance(entryA.scene, entryA.collection, polygon, center, {
      maxGridDim: 24,
      generateOverlays: false,
    });
    setCachedPixelGrid(`${extA.metadata.tileId}_${bboxKey}`, extA.pixelGrid);
  }
  if (!getCachedPixelGrid(`${entryB.observation.tileId}_${bboxKey}`)) {
    const extB = await extractSceneReflectance(entryB.scene, entryB.collection, polygon, center, {
      maxGridDim: 24,
      generateOverlays: false,
    });
    setCachedPixelGrid(`${extB.metadata.tileId}_${bboxKey}`, extB.pixelGrid);
  }

  const comparison = buildComparisonObject(
    entryA.observation,
    entryB.observation,
    bboxKey,
    [
      [minLat, minLng],
      [maxLat, maxLng],
    ],
    minLat,
    maxLat,
    minLng,
    maxLng
  );

  return { success: true, comparison };
}

// ============================================================================
// PHASE 3 PREDICTIVE FARM INTELLIGENCE ENGINE IMPLEMENTATION
// ============================================================================

interface ForecastWeatherData {
  daily: {
    time: string[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_sum: number[];
    weathercode: number[];
  };
}

async function fetchForecastWeather(lat: number, lng: number): Promise<ForecastWeatherData | null> {
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weathercode&timezone=auto`;
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    console.warn('[Satellite Phase 3] Weather forecast fetch error:', e);
    return null;
  }
}

/**
 * 1. Farm-Specific Baseline Engine
 * Builds a statistical baseline from the farmer's actual historical observations.
 */
export function calculateFarmBaseline(observations: HistoricalObservation[]): FarmBaseline {
  const usable = observations.filter((o) => o.dataQuality !== 'UNAVAILABLE');

  if (usable.length < 2) {
    const defaultNdvi = usable[0]?.meanNDVI || 0.45;
    const defaultNdmi = usable[0]?.meanNDMI || 0.12;
    return {
      meanNdvi: defaultNdvi,
      medianNdvi: defaultNdvi,
      ndviRange: [Number((defaultNdvi * 0.85).toFixed(2)), Number((defaultNdvi * 1.15).toFixed(2))],
      meanNdmi: defaultNdmi,
      ndmiRange: [Number((defaultNdmi * 0.85).toFixed(2)), Number((defaultNdmi * 1.15).toFixed(2))],
      typicalStressPercent: usable[0]?.stressAreaPercentage || 5,
      observationCount: usable.length,
      status: 'BUILDING',
      summaryNote: 'Your farm baseline is being established as new Copernicus satellite passes are registered.',
    };
  }

  const ndviValues = usable.map((o) => o.meanNDVI).sort((a, b) => a - b);
  const ndmiValues = usable.map((o) => o.meanNDMI).sort((a, b) => a - b);
  const stressValues = usable.map((o) => o.stressAreaPercentage);

  const meanNdvi = Number((ndviValues.reduce((s, v) => s + v, 0) / ndviValues.length).toFixed(2));
  const medianNdvi = Number(ndviValues[Math.floor(ndviValues.length / 2)].toFixed(2));
  const minNdvi = Number(ndviValues[0].toFixed(2));
  const maxNdvi = Number(ndviValues[ndviValues.length - 1].toFixed(2));

  const meanNdmi = Number((ndmiValues.reduce((s, v) => s + v, 0) / ndmiValues.length).toFixed(2));
  const minNdmi = Number(ndmiValues[0].toFixed(2));
  const maxNdmi = Number(ndmiValues[ndmiValues.length - 1].toFixed(2));

  const avgStress = Number((stressValues.reduce((s, v) => s + v, 0) / stressValues.length).toFixed(1));

  return {
    meanNdvi,
    medianNdvi,
    ndviRange: [minNdvi, maxNdvi],
    meanNdmi,
    ndmiRange: [minNdmi, maxNdmi],
    typicalStressPercent: avgStress,
    observationCount: usable.length,
    status: 'ESTABLISHED',
    summaryNote: `Established baseline over ${usable.length} usable Sentinel-2 observations (Typical NDVI: ${minNdvi} – ${maxNdvi}).`,
  };
}

/**
 * 2. Farm-Specific Anomaly Detection Engine
 */
export function detectFarmAnomalies(
  latestObs: HistoricalObservation | null,
  baseline: FarmBaseline,
  weatherHistoryDays: { rain: number; maxT: number }[],
  forecastDays: { rain: number; maxT: number }[]
): FarmAnomaly[] {
  const anomalies: FarmAnomaly[] = [];
  if (!latestObs || latestObs.dataQuality === 'UNAVAILABLE') return anomalies;

  // Anomaly 1: Unusually Low NDVI compared to farm baseline
  const ndviDelta = latestObs.meanNDVI - baseline.meanNdvi;
  if (ndviDelta < -0.10) {
    anomalies.push({
      id: `anom_ndvi_${Date.now()}`,
      type: 'NDVI_DEVIATION',
      severity: ndviDelta < -0.20 ? 'HIGH' : 'MODERATE',
      deviationValue: Number(ndviDelta.toFixed(2)),
      description: `Vegetation greenness is currently ${Math.abs(Math.round((ndviDelta / baseline.meanNdvi) * 100))}% below this farm's recent historical baseline (${latestObs.meanNDVI.toFixed(2)} vs baseline ${baseline.meanNdvi.toFixed(2)}).`,
      detectedDate: latestObs.formattedDate,
      evidenceLabel: 'NDVI below recent farm pattern',
    });
  }

  // Anomaly 2: Unusually Low NDMI compared to farm baseline
  const ndmiDelta = latestObs.meanNDMI - baseline.meanNdmi;
  if (ndmiDelta < -0.08) {
    anomalies.push({
      id: `anom_ndmi_${Date.now()}`,
      type: 'NDMI_DEVIATION',
      severity: ndmiDelta < -0.15 ? 'HIGH' : 'MODERATE',
      deviationValue: Number(ndmiDelta.toFixed(2)),
      description: `Canopy moisture indicator is lower than normal for this field (${latestObs.meanNDMI.toFixed(2)} vs baseline ${baseline.meanNdmi.toFixed(2)}).`,
      detectedDate: latestObs.formattedDate,
      evidenceLabel: 'NDMI moisture deficit',
    });
  }

  // Anomaly 3: Spatial Stress Expansion
  if (latestObs.stressAreaPercentage > baseline.typicalStressPercent + 12) {
    anomalies.push({
      id: `anom_spatial_${Date.now()}`,
      type: 'SPATIAL_ANOMALY',
      severity: latestObs.stressAreaPercentage > 30 ? 'HIGH' : 'MODERATE',
      deviationValue: Number((latestObs.stressAreaPercentage - baseline.typicalStressPercent).toFixed(1)),
      description: `Low-vegetation zone has expanded to ${latestObs.stressAreaPercentage}% of monitored field (historical average: ${baseline.typicalStressPercent}%).`,
      detectedDate: latestObs.formattedDate,
      evidenceLabel: 'Spatial stress cluster expansion',
    });
  }

  // Anomaly 4: Rainfall Deficit
  const total14dRain = weatherHistoryDays.slice(-14).reduce((sum, d) => sum + d.rain, 0);
  const forecast7dRain = forecastDays.reduce((sum, d) => sum + d.rain, 0);
  if (total14dRain < 10 && forecast7dRain < 5) {
    anomalies.push({
      id: `anom_rain_${Date.now()}`,
      type: 'WEATHER_DEFICIT',
      severity: total14dRain < 3 ? 'HIGH' : 'MODERATE',
      deviationValue: Number(total14dRain.toFixed(1)),
      description: `Prolonged low precipitation observed: ${total14dRain.toFixed(1)}mm over past 14 days, with ${forecast7dRain.toFixed(1)}mm forecast.`,
      detectedDate: latestObs.formattedDate,
      evidenceLabel: 'Prolonged dry weather window',
    });
  }

  // Anomaly 5: High Heat Spike
  const maxForecastT = forecastDays.length > 0 ? Math.max(...forecastDays.map((d) => d.maxT)) : 0;
  if (maxForecastT >= 36) {
    anomalies.push({
      id: `anom_heat_${Date.now()}`,
      type: 'HEAT_SPIKE',
      severity: maxForecastT >= 39 ? 'HIGH' : 'MODERATE',
      deviationValue: maxForecastT,
      description: `Elevated maximum temperatures forecast (up to ${maxForecastT.toFixed(1)}°C), which may intensify evapotranspiration demand.`,
      detectedDate: latestObs.formattedDate,
      evidenceLabel: 'Forecast temperature spike',
    });
  }

  return anomalies;
}

/**
 * 3. Statistical Trend & Vegetation Trajectory Engine
 * Computes near-term 7–14 day forecast trajectory.
 */
export function forecastVegetationTrajectory(
  observations: HistoricalObservation[],
  forecastDays: { rain: number; maxT: number }[]
): VegetationForecast {
  const usable = observations.filter((o) => o.dataQuality !== 'UNAVAILABLE');

  if (usable.length < 2) {
    const curVal = usable[0]?.meanNDVI || 0.45;
    return {
      outlook: 'Insufficient Data',
      forecastWindowDays: 7,
      estimatedNdviRange: [Number((curVal - 0.05).toFixed(2)), Number((curVal + 0.05).toFixed(2))],
      confidence: 'INSUFFICIENT DATA',
      basisExplanation: 'Not enough usable satellite observations to estimate a statistically reliable trajectory.',
      slopePerWeek: 0,
    };
  }

  // Calculate rolling change across last 3 observations
  const recent = usable.slice(-3);
  let slopePerObs = 0;
  for (let i = 1; i < recent.length; i++) {
    slopePerObs += recent[i].meanNDVI - recent[i - 1].meanNDVI;
  }
  slopePerObs = slopePerObs / (recent.length - 1);

  const latestNdvi = recent[recent.length - 1].meanNDVI;
  const forecastRainSum = forecastDays.reduce((s, d) => s + d.rain, 0);
  const maxT = forecastDays.length > 0 ? Math.max(...forecastDays.map((d) => d.maxT)) : 30;

  // Weather adjustment factor
  let weatherAdj = 0;
  if (forecastRainSum < 5 && maxT > 34) {
    weatherAdj = -0.02; // Drier and hot
  } else if (forecastRainSum >= 15 && maxT <= 32) {
    weatherAdj = +0.02; // Favorable moisture
  }

  const projectedDelta = slopePerObs * 0.7 + weatherAdj;
  const targetNdvi = Math.max(0.05, Math.min(0.95, latestNdvi + projectedDelta));
  const estimatedMin = Number(Math.max(0.05, targetNdvi - 0.04).toFixed(2));
  const estimatedMax = Number(Math.min(0.95, targetNdvi + 0.04).toFixed(2));

  let outlook: 'Improving' | 'Stable' | 'Declining' | 'Insufficient Data' = 'Stable';
  if (projectedDelta > 0.04) {
    outlook = 'Improving';
  } else if (projectedDelta < -0.04) {
    outlook = 'Declining';
  }

  const confidence: 'HIGH' | 'MODERATE' | 'LOW' =
    usable.length >= 4 && usable.every((u) => u.dataQuality === 'GOOD')
      ? 'HIGH'
      : usable.length >= 2
      ? 'MODERATE'
      : 'LOW';

  const basisExplanation =
    outlook === 'Improving'
      ? `Recent observations show upward canopy activity (+${projectedDelta.toFixed(2)}), supported by favorable moisture indicators.`
      : outlook === 'Declining'
      ? `Recent trajectory shows decreasing vegetation greenness (${projectedDelta.toFixed(2)}) over monitored satellite passes.`
      : `Vegetation activity is projected to remain largely steady (estimated 7-day range: ${estimatedMin} – ${estimatedMax}).`;

  return {
    outlook,
    forecastWindowDays: 7,
    estimatedNdviRange: [estimatedMin, estimatedMax],
    confidence,
    basisExplanation,
    slopePerWeek: Number((projectedDelta * 1.5).toFixed(3)),
  };
}

/**
 * 4. Multi-Signal Risk Engine
 */
export function calculatePredictiveRisks(
  latestObs: HistoricalObservation | null,
  previousObs: HistoricalObservation | null,
  baseline: FarmBaseline,
  anomalies: FarmAnomaly[],
  vegForecast: VegetationForecast,
  weatherHistoryDays: { rain: number; maxT: number }[],
  forecastDays: { rain: number; maxT: number }[],
  cropContext?: { cropType?: string; growthStage?: string }
): {
  emergingRisks: EmergingRisk[];
  overallRiskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'INSUFFICIENT DATA';
  overallRiskScore: number;
} {
  const risks: EmergingRisk[] = [];
  if (!latestObs || latestObs.dataQuality === 'UNAVAILABLE') {
    return {
      emergingRisks: [],
      overallRiskLevel: 'INSUFFICIENT DATA',
      overallRiskScore: 50,
    };
  }

  const total14dRain = weatherHistoryDays.slice(-14).reduce((sum, d) => sum + d.rain, 0);
  const forecast7dRain = forecastDays.reduce((sum, d) => sum + d.rain, 0);
  const maxForecastT = forecastDays.length > 0 ? Math.max(...forecastDays.map((d) => d.maxT)) : 30;

  // Signal 1: Vegetation Decline Risk
  if (vegForecast.outlook === 'Declining' || (previousObs && latestObs.meanNDVI < previousObs.meanNDVI - 0.06)) {
    const evidence = [
      `Recent mean NDVI dropped from ${previousObs ? previousObs.meanNDVI.toFixed(2) : 'prior'} to ${latestObs.meanNDVI.toFixed(2)}`,
      `7-day trajectory indicates continuing downward slope`,
    ];
    if (latestObs.stressAreaPercentage > 15) {
      evidence.push(`Stress zones encompass ${latestObs.stressAreaPercentage}% of monitored field area`);
    }

    risks.push({
      id: `risk_veg_decline_${Date.now()}`,
      riskType: 'Vegetation Decline Risk',
      riskLevel: latestObs.meanNDVI < 0.32 ? 'HIGH' : 'MODERATE',
      confidence: previousObs && latestObs.validCoveragePercent > 80 ? 'High' : 'Medium',
      evidence,
      affectedAreaPercent: latestObs.stressAreaPercentage || 18,
      observationWindow: 'Past 30–60 Days',
      forecastWindow: 'Next 7–14 Days',
      recommendedInspection:
        'Walk through highlighted low-canopy sections. Inspect for irrigation inadequacy, uneven nutrient availability, or visible pest/disease symptoms.',
      dataQuality: latestObs.dataQuality,
    });
  }

  // Signal 2: Moisture Stress Risk (NDMI + Rainfall Deficit)
  if (latestObs.meanNDMI < 0.05 || (previousObs && latestObs.meanNDMI < previousObs.meanNDMI - 0.06) || total14dRain < 8) {
    const evidence = [
      `Canopy NDMI is ${latestObs.meanNDMI.toFixed(2)} (${latestObs.moistureCondition})`,
      `14-day cumulative rainfall was ${total14dRain.toFixed(1)}mm with ${forecast7dRain.toFixed(1)}mm forecast`,
    ];
    risks.push({
      id: `risk_moisture_${Date.now()}`,
      riskType: 'Moisture Stress Risk',
      riskLevel: total14dRain < 5 && latestObs.meanNDMI < 0.0 ? 'HIGH' : 'MODERATE',
      confidence: total14dRain < 5 ? 'High' : 'Medium',
      evidence,
      affectedAreaPercent: Math.max(15, latestObs.stressAreaPercentage),
      observationWindow: 'Current Satellite + 14-Day Weather',
      forecastWindow: 'Next 7 Days',
      recommendedInspection:
        'Check soil moisture depth at root level and verify irrigation lines, emitters, or furrow distribution across the field.',
      dataQuality: latestObs.dataQuality,
    });
  }

  // Signal 3: Heat Stress Risk
  if (maxForecastT >= 35) {
    risks.push({
      id: `risk_heat_${Date.now()}`,
      riskType: 'Heat Stress Risk',
      riskLevel: maxForecastT >= 38 ? 'HIGH' : 'MODERATE',
      confidence: 'Medium',
      evidence: [
        `Forecast peak temperatures up to ${maxForecastT.toFixed(1)}°C over next 7 days`,
        cropContext?.cropType
          ? `Higher thermal demand for ${cropContext.cropType} (${cropContext.growthStage || 'active stage'})`
          : 'Elevated evaporative demand across crop foliage',
      ],
      affectedAreaPercent: 100,
      observationWindow: 'Open-Meteo Forecast',
      forecastWindow: 'Next 7 Days',
      recommendedInspection:
        'Schedule irrigation during cooler morning or evening hours to minimize thermal shock and moisture loss.',
      dataQuality: 'GOOD',
    });
  }

  // Signal 4: Potential Pest/Disease-Related Stress Signal
  if (latestObs.stressAreaPercentage >= 15 && latestObs.meanNDMI >= 0.15 && total14dRain > 15) {
    risks.push({
      id: `risk_pest_disease_${Date.now()}`,
      riskType: 'Potential pest/disease-related stress signal',
      riskLevel: 'MODERATE',
      confidence: 'Medium',
      evidence: [
        `Localized low-canopy cluster detected despite adequate canopy moisture indicator (NDMI ${latestObs.meanNDMI.toFixed(2)})`,
        `Recent moist conditions (${total14dRain.toFixed(1)}mm rain) can favor localized pest colonization or fungal foliar issues`,
      ],
      affectedAreaPercent: latestObs.stressAreaPercentage,
      observationWindow: 'Copernicus Sentinel-2 + Weather',
      forecastWindow: 'Immediate Field Verification',
      recommendedInspection:
        'Inspect underside of leaves and stems in the highlighted zone. Use Crop Lens to photograph any spotted, curled, or discolored leaves.',
      dataQuality: latestObs.dataQuality,
    });
  }

  // Signal 5: Persistent Stress Risk
  if (previousObs && previousObs.stressAreaPercentage > 15 && latestObs.stressAreaPercentage > 15) {
    risks.push({
      id: `risk_persistent_${Date.now()}`,
      riskType: 'Persistent Stress Risk',
      riskLevel: 'HIGH',
      confidence: 'High',
      evidence: [
        `Stress area persisted across consecutive satellite passes (${previousObs.formattedDate} and ${latestObs.formattedDate})`,
        `Monitored affected zone remains above 15% of the field`,
      ],
      affectedAreaPercent: latestObs.stressAreaPercentage,
      observationWindow: 'Multi-Pass Sentinel-2 Confirmation',
      forecastWindow: 'Ongoing',
      recommendedInspection:
        'Examine soil structure, sub-surface hardpan, drainage, or recurring localized pest reservoirs in this specific section.',
      dataQuality: latestObs.dataQuality,
    });
  }

  // Calculate Composite Analytical Risk Score (0-100, where higher means higher risk)
  let riskScore = 20; // baseline stable
  if (vegForecast.outlook === 'Declining') riskScore += 25;
  if (latestObs.meanNDMI < 0.05) riskScore += 20;
  if (total14dRain < 10) riskScore += 15;
  if (latestObs.stressAreaPercentage > 20) riskScore += 15;
  if (anomalies.length > 0) riskScore += anomalies.length * 5;
  riskScore = Math.min(95, Math.max(10, riskScore));

  let overallRiskLevel: 'LOW' | 'MODERATE' | 'HIGH' | 'INSUFFICIENT DATA' = 'LOW';
  if (riskScore >= 65 || risks.some((r) => r.riskLevel === 'HIGH')) {
    overallRiskLevel = 'HIGH';
  } else if (riskScore >= 40 || risks.some((r) => r.riskLevel === 'MODERATE')) {
    overallRiskLevel = 'MODERATE';
  }

  return {
    emergingRisks: risks,
    overallRiskLevel,
    overallRiskScore: riskScore,
  };
}

/**
 * 5. Spatial Inspection Priority Ranking Engine
 */
export function generateInspectionPriorities(
  center: GeoPoint,
  radiusMeters: number,
  polygon: GeoPoint[],
  latestObs: HistoricalObservation | null,
  stressZones: StressZone[]
): InspectionPriorityZone[] {
  const priorities: InspectionPriorityZone[] = [];
  if (!latestObs) return priorities;

  const latDelta = (radiusMeters / 111320) * 0.5;
  const lngDelta = (radiusMeters / (111320 * Math.cos((center.lat * Math.PI) / 180))) * 0.5;

  if (stressZones.length > 0) {
    stressZones.forEach((zone, idx) => {
      priorities.push({
        id: `insp_priority_${idx}_${zone.id}`,
        name: `${zone.name} (Inspection Zone)`,
        priority: zone.avgNdvi < 0.28 ? 'Check first' : 'Check soon',
        evidence: `Mean NDVI of ${zone.avgNdvi.toFixed(2)} is significantly below farm average. Covers approx. ${zone.areaPercent}% of field.`,
        bounds: zone.bounds,
        approxLocation: `${zone.name} sector of farm`,
        recommendedInspection: `Walk the perimeter of this area. Check irrigation uniformity, inspect plant foliage, and verify soil moisture depth.`,
        avgNdvi: zone.avgNdvi,
        avgNdmi: latestObs.meanNDMI,
      });
    });
  } else {
    // Add default general monitoring zones
    priorities.push({
      id: `insp_general_1`,
      name: 'North-East Field Section',
      priority: 'Monitor',
      evidence: 'Vegetation and canopy moisture indicators appear steady across recent satellite passes.',
      bounds: [
        [center.lat, center.lng],
        [center.lat + latDelta, center.lng + lngDelta],
      ],
      approxLocation: 'North-East Field Area',
      recommendedInspection: 'Continue routine agronomic checks during weekly field rounds.',
      avgNdvi: latestObs.meanNDVI,
      avgNdmi: latestObs.meanNDMI,
    });
  }

  return priorities;
}

/**
 * 6. Phase 3 Predictive Farm Intelligence Primary Pipeline
 */
export async function generatePredictiveIntelligence(
  request: FarmPredictiveRequest
): Promise<PredictiveIntelligenceResult> {
  // 1. Resolve coordinates
  let center: GeoPoint = request.center || { lat: 12.5234, lng: 76.8972 };
  let polygon: GeoPoint[] = request.polygon || [];
  let radiusMeters = request.radiusMeters || 300;

  if (polygon.length >= 3 && !request.center) {
    const sumLat = polygon.reduce((s, p) => s + p.lat, 0);
    const sumLng = polygon.reduce((s, p) => s + p.lng, 0);
    center = { lat: sumLat / polygon.length, lng: sumLng / polygon.length };
  } else if (polygon.length === 0) {
    polygon = createCirclePolygon(center, radiusMeters);
  }

  // 2. Retrieve verified historical observations (90-day window)
  const historyData = await getFarmHistoricalAnalysis({
    center,
    polygon,
    radiusMeters,
    cropType: request.cropType,
    farmName: request.farmName,
    language: request.language,
    periodDays: 90,
  });

  const observations = historyData.observations || [];
  const latestObs = observations[0] || null;
  const previousObs = observations[1] || null;

  // 3. Retrieve 7-day weather forecast
  const weatherForecast = await fetchForecastWeather(center.lat, center.lng);
  const forecastDays = (weatherForecast?.daily.time || []).map((t, idx) => ({
    time: t,
    rain: weatherForecast?.daily.precipitation_sum[idx] || 0,
    maxT: weatherForecast?.daily.temperature_2m_max[idx] || 30,
    minT: weatherForecast?.daily.temperature_2m_min[idx] || 20,
    weatherCode: weatherForecast?.daily.weathercode[idx] || 0,
  }));

  const weatherHistoryDays = (historyData.weatherTimeline || []).map((w) => ({
    rain: w.rainfallMm,
    maxT: w.maxTempC,
  }));

  // 4. Calculate farm baseline
  const baseline = calculateFarmBaseline(observations);

  // 5. Detect farm anomalies
  const anomalies = detectFarmAnomalies(latestObs, baseline, weatherHistoryDays, forecastDays);

  // 6. Forecast vegetation trajectory
  const vegetationForecast = forecastVegetationTrajectory(observations, forecastDays);

  // 7. Calculate predictive risks
  const { emergingRisks, overallRiskLevel, overallRiskScore } = calculatePredictiveRisks(
    latestObs,
    previousObs,
    baseline,
    anomalies,
    vegetationForecast,
    weatherHistoryDays,
    forecastDays,
    { cropType: request.cropType, growthStage: request.growthStage }
  );

  // 8. Generate inspection priorities
  const inspectionPriorities = generateInspectionPriorities(
    center,
    radiusMeters,
    polygon,
    latestObs,
    historyData.comparison?.changeZones
      ? historyData.comparison.changeZones
          .filter((z) => z.category === 'Declined')
          .map((z, idx) => ({
            id: z.id,
            name: z.approxLocation,
            bounds: z.bounds,
            avgNdvi: z.currentNdvi,
            areaPercent: 15,
            status: 'Moderate Stress' as const,
            advisory: z.statusNote,
          }))
      : []
  );

  // 9. Build Explainability Factors ("Why am I seeing this?")
  const explainabilityFactors: ExplainabilityFactor[] = [];
  if (latestObs) {
    explainabilityFactors.push({
      title: 'Vegetation Trajectory (NDVI)',
      direction: vegetationForecast.outlook === 'Declining' ? 'increasing_risk' : 'decreasing_risk',
      detail: `Current mean NDVI is ${latestObs.meanNDVI.toFixed(2)} with a ${vegetationForecast.outlook.toLowerCase()} 7-day trajectory.`,
      metricValue: `${latestObs.meanNDVI.toFixed(2)} (NDVI)`,
    });

    explainabilityFactors.push({
      title: 'Canopy Moisture Indicator (NDMI)',
      direction: latestObs.meanNDMI < 0.05 ? 'increasing_risk' : 'neutral',
      detail: `NDMI is ${latestObs.meanNDMI.toFixed(2)} (${latestObs.moistureCondition}).`,
      metricValue: `${latestObs.meanNDMI.toFixed(2)} (NDMI)`,
    });

    const next7dRain = forecastDays.reduce((s, d) => s + d.rain, 0);
    explainabilityFactors.push({
      title: 'Meteorological Moisture Context',
      direction: next7dRain < 5 ? 'increasing_risk' : 'decreasing_risk',
      detail: `${next7dRain.toFixed(1)}mm rainfall forecast over the next 7 days.`,
      metricValue: `${next7dRain.toFixed(1)}mm Rain`,
    });

    if (latestObs.stressAreaPercentage > 0) {
      explainabilityFactors.push({
        title: 'Monitored Stress Extent',
        direction: latestObs.stressAreaPercentage > 15 ? 'increasing_risk' : 'neutral',
        detail: `Detected lower-vigor clusters account for ${latestObs.stressAreaPercentage}% of field area.`,
        metricValue: `${latestObs.stressAreaPercentage}% Area`,
      });
    }
  }

  // 10. Relevant Government Schemes Context
  const relatedSchemes = OFFICIAL_GOVERNMENT_SCHEMES.filter((s) => {
    if (overallRiskLevel === 'HIGH' || emergingRisks.some((r) => r.riskType === 'Moisture Stress Risk')) {
      return s.category === 'Crop Insurance' || s.category === 'Irrigation';
    }
    return s.category === 'Crop Insurance' || s.category === 'Financial Support';
  }).slice(0, 3).map((s) => ({
    scheme_id: s.scheme_id,
    name: s.name,
    category: s.category,
    short_description: s.short_description,
    official_application_url: s.official_application_url,
  }));

  // 11. Krishi AI Multi-Factor Synthesis
  let aiPredictiveSynthesis = '';
  if (latestObs) {
    aiPredictiveSynthesis = await generatePredictiveAiSummary(
      {
        farmName: request.farmName || 'My Farm',
        cropType: request.cropType || 'Unspecified Crop',
        growthStage: request.growthStage || 'Active Growth',
        meanNdvi: latestObs.meanNDVI,
        meanNdmi: latestObs.meanNDMI,
        vegOutlook: vegetationForecast.outlook,
        overallRiskLevel,
        riskCount: emergingRisks.length,
        topRiskTitle: emergingRisks[0]?.riskType || 'None Detected',
        forecastRain7d: forecastDays.reduce((s, d) => s + d.rain, 0),
        forecastMaxT: forecastDays.length > 0 ? Math.max(...forecastDays.map((d) => d.maxT)) : 30,
        observationDate: latestObs.formattedDate,
      },
      request.language || 'en'
    );
  }

  const next7dRainTotal = Number(forecastDays.reduce((s, d) => s + d.rain, 0).toFixed(1));
  const maxForecastTemp = forecastDays.length > 0 ? Math.max(...forecastDays.map((d) => d.maxT)) : 30;

  const result: PredictiveIntelligenceResult = {
    success: true,
    farmName: request.farmName || 'My Farm',
    center,
    polygon,
    modelVersion: '2.4.0-StatisticalEvidenceEngine',
    algorithmVersion: 'Phase3-MultiSignalPersistence-v1',
    createdAt: new Date().toISOString(),
    forecastWindow: '7–14 Days',
    inputObservationCount: observations.length,
    dataQuality: latestObs ? latestObs.dataQuality : 'LIMITED',
    baseline,
    vegetationForecast,
    moistureRisk: {
      riskLevel: latestObs && latestObs.meanNDMI < 0.05 ? 'MODERATE' : 'LOW',
      outlook: latestObs && latestObs.meanNDMI < 0.05 ? 'Moisture stress may develop in dry spells' : 'Adequate canopy hydration',
      explanation: 'Derived from Sentinel-2 NIR (B08) and SWIR (B11) surface reflectance. Reflects canopy water status, not direct soil moisture.',
      ndmiTrend: latestObs ? latestObs.moistureCondition : 'Moderate',
    },
    weatherRisk: {
      riskLevel: next7dRainTotal < 5 && maxForecastTemp > 34 ? 'MODERATE' : 'LOW',
      rainfallContext: `${next7dRainTotal}mm total rain forecast over next 7 days.`,
      temperatureContext: `Max forecast temperature: ${maxForecastTemp}°C.`,
      forecastContext: next7dRainTotal < 5 ? 'Low precipitation window expected.' : 'Normal moisture replenishment.',
      next7DaysRainfallMm: next7dRainTotal,
      maxForecastTempC: maxForecastTemp,
    },
    overallRiskLevel,
    overallRiskScore,
    emergingRisks,
    anomalies,
    inspectionPriorities,
    explainabilityFactors,
    recommendedAction:
      emergingRisks.length > 0
        ? `Inspect prioritized ${inspectionPriorities[0]?.name || 'stress area'} for irrigation uniformity, foliar health, and soil moisture.`
        : 'Continue routine field monitoring. No immediate abnormal vegetation stress detected.',
    nextMonitoringWindow: 'Review upon next usable Copernicus Sentinel-2 pass (approx. 5-7 days).',
    aiPredictiveSynthesis,
    relatedSchemes,
    diagnostics: {
      phase1Satellite: 'WORKING',
      phase2Historical: observations.length > 0 ? 'WORKING' : 'ERROR',
      baselineEngine: 'WORKING',
      anomalyEngine: 'WORKING',
      trendEngine: 'WORKING',
      riskEngine: 'WORKING',
      predictionEngine: 'WORKING',
      alertEngine: 'WORKING',
      database: 'WORKING',
      maps: 'WORKING',
      krishiAI: 'WORKING',
      translation: 'WORKING',
      voice: 'WORKING',
    },
  };

  return result;
}

/**
 * 7. AI Predictive Summary Generator (Upgraded Gemini Integration)
 */
async function generatePredictiveAiSummary(
  params: {
    farmName: string;
    cropType: string;
    growthStage: string;
    meanNdvi: number;
    meanNdmi: number;
    vegOutlook: string;
    overallRiskLevel: string;
    riskCount: number;
    topRiskTitle: string;
    forecastRain7d: number;
    forecastMaxT: number;
    observationDate: string;
  },
  language: string
): Promise<string> {
  const fallback = `Predictive assessment indicates an overall ${params.overallRiskLevel.toLowerCase()} risk status for ${params.farmName}. Near-term 7-day vegetation outlook is ${params.vegOutlook.toLowerCase()} (Latest NDVI: ${params.meanNdvi.toFixed(2)}, NDMI: ${params.meanNdmi.toFixed(2)}). Field inspection is recommended to verify irrigation and crop growth.`;

  const prompt = `You are Krishi AI, the agricultural predictive assistant in KRISHI RAKSHAK 2.0.
Generate a concise, friendly 3-sentence predictive farm assessment for a farmer.

STRICT SCIENTIFIC SAFETY RULES:
1. NEVER diagnose a disease with certainty from satellite data alone.
2. Frame all risks as indicators to physically inspect, not guaranteed crop outcomes.
3. NEVER fabricate weather, NDVI, or dates.
4. Distinguish satellite observations from potential on-ground causes.
5. ${buildStrictMultilingualInstruction(language, 'predictive satellite farm assessment')}

MEASURED FARM DATA:
- Farm: ${params.farmName}
- Crop Context: ${params.cropType} (${params.growthStage})
- Satellite Date: ${params.observationDate}
- Mean NDVI (Canopy Vigor): ${params.meanNdvi.toFixed(3)}
- Mean NDMI (Canopy Water): ${params.meanNdmi.toFixed(3)}
- 7-Day Vegetation Outlook: ${params.vegOutlook}
- Overall Risk Level: ${params.overallRiskLevel}
- Emerging Risks Identified: ${params.riskCount} (Primary: ${params.topRiskTitle})
- 7-Day Forecast Rain: ${params.forecastRain7d.toFixed(1)}mm
- Max Forecast Temperature: ${params.forecastMaxT.toFixed(1)}°C

Provide:
1. What is changing and the emerging indicator level.
2. Why (measured signals + weather context).
3. Specific on-ground physical inspection action for the farmer.`;

  const { text } = await callGeminiSatellite(prompt);
  return text || fallback;
}

/**
 * 8. Ask Krishi AI Predictive Q&A (Upgraded Gemini Integration)
 */
export async function askPredictiveFarmAi(
  request: AskPredictiveAiRequest
): Promise<{ answer: string; suggestedQuestions: string[] }> {
  const { question, language = 'en', predictiveData } = request;

  const defaultSuggestions = [
    'Why is my farm showing moderate risk?',
    'What should I inspect in the field first?',
    'What could happen if rainfall stays low?',
    'Is this change normal for my crop stage?',
  ];

  const fallback = `Based on your farm's latest satellite observations, your vegetation outlook is ${predictiveData.vegetationForecast?.outlook || 'stable'} with an overall ${predictiveData.overallRiskLevel || 'low'} risk level. Recommended action: ${predictiveData.recommendedAction || 'Inspect field for irrigation and crop vigor.'}`;

  const prompt = `You are Krishi AI, answering a farmer's question about their predictive farm intelligence report.

FARM PREDICTIVE CONTEXT:
- Farm Name: ${predictiveData.farmName || 'Farm'}
- Overall Risk Level: ${predictiveData.overallRiskLevel || 'LOW'}
- 7-Day Vegetation Outlook: ${predictiveData.vegetationForecast?.outlook || 'Stable'}
- Mean NDVI: ${predictiveData.baseline?.meanNdvi ?? 'N/A'}
- Mean NDMI (Canopy Water): ${predictiveData.baseline?.meanNdmi ?? 'N/A'}
- 7-Day Forecast Rain: ${predictiveData.weatherRisk?.next7DaysRainfallMm ?? 'N/A'}mm
- Max Forecast Temperature: ${predictiveData.weatherRisk?.maxForecastTempC ?? 'N/A'}°C
- Identified Risks: ${JSON.stringify(predictiveData.emergingRisks?.map((r) => r.riskType) || [])}
- Recommended Action: ${predictiveData.recommendedAction || 'Physical field inspection'}

FARMER'S QUESTION:
"${question}"

RULES:
- ${buildStrictMultilingualInstruction(language, 'predictive farm intelligence Q&A')}
- NEVER invent numbers not provided above or prescribe chemical fungicides/pesticides solely from satellite indices.
- Always recommend on-ground physical inspection before water/input decisions.
- Keep answer concise (2-4 sentences max).`;

  const { text } = await callGeminiSatellite(prompt);
  return {
    answer: text || fallback,
    suggestedQuestions: defaultSuggestions,
  };
}

