import zlib from 'node:zlib';
import { fromUrl } from 'geotiff';
import { GoogleGenAI } from '@google/genai';
import { buildStrictMultilingualInstruction, normalizeLanguageCode } from './language-utils.ts';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface RasterOverlay {
  dataUrl: string;
  bounds: [[number, number], [number, number]]; // [[south, west], [north, east]]
  width: number;
  height: number;
  resolutionMeters: number;
}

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

export interface SceneMetadata {
  tileId: string;
  collection: 'sentinel-2-l2a' | 'landsat-c2-l2';
  dataSource: string;
  platform: string;
  observationDate: string;
  formattedDate: string;
  processingDate: string | null;
  spatialResolutionMeters: number;
  sceneCloudCover: number;
  processingBaseline?: string;
  thumbnailUrl?: string;
  dataAvailabilityStatus: 'AVAILABLE' | 'PARTIAL_CLOUD' | 'UNAVAILABLE';
}

export interface ScenePixelGrid {
  tileId: string;
  observationDate: string;
  width: number;
  height: number;
  bounds: [[number, number], [number, number]];
  ndvi: Array<number | null>;
  evi: Array<number | null>;
  ndwi: Array<number | null>;
  ndmi: Array<number | null>;
  insideMask: boolean[];
}

export interface ExtractedSceneMetrics {
  metadata: SceneMetadata;
  dataQuality: 'GOOD' | 'LIMITED' | 'UNAVAILABLE';
  qualityReason?: string;
  validCoveragePercent: number;
  cloudMaskedPercent: number;
  validPixelCount: number;
  insidePixelCount: number;
  meanNDVI: number;
  minNDVI: number;
  maxNDVI: number;
  meanEVI: number;
  minEVI: number;
  maxEVI: number;
  meanNDWI: number;
  minNDWI: number;
  maxNDWI: number;
  meanNDMI: number;
  minNDMI: number;
  maxNDMI: number;
  healthDistribution: {
    veryLow: number;
    low: number;
    moderate: number;
    healthy: number;
    veryHealthy: number;
  };
  stressAreaPercentage: number;
  stressZones: Array<{
    id: string;
    name: string;
    bounds: [number, number][];
    avgNdvi: number;
    areaPercent: number;
    status: 'Critical Stress' | 'Moderate Stress';
    advisory: string;
  }>;
  quadrantZones: FieldQuadrantZone[];
  trueColorOverlay: RasterOverlay | null;
  ndviOverlay: RasterOverlay | null;
  eviOverlay: RasterOverlay | null;
  ndwiOverlay: RasterOverlay | null;
  ndmiOverlay: RasterOverlay | null;
  pixelGrid: ScenePixelGrid;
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
  answer: string;
  groundedMetricsUsed: string[];
  uncertaintyNotes: string;
  suggestedInspectionSteps: string[];
  suggestedQuestions: string[];
  modelUsed: string;
  timestamp: string;
}

export const DOCUMENTED_HEALTH_THRESHOLDS = [
  {
    label: 'Healthy-looking vegetation' as FieldHealthLabel,
    rule: 'Mean NDVI >= 0.50, usable cloud-free coverage >= 50%, and low-vigor area < 25%.',
  },
  {
    label: 'Moderate vegetation variation' as FieldHealthLabel,
    rule: 'Mean NDVI between 0.30 and 0.49, OR localized low-vigor variation between 15% and 24%.',
  },
  {
    label: 'Areas requiring inspection' as FieldHealthLabel,
    rule: 'Mean NDVI < 0.30, OR low-vigor area >= 25% of valid field pixels.',
  },
  {
    label: 'Insufficient satellite information' as FieldHealthLabel,
    rule: 'Usable cloud-free pixel coverage < 25% of field area or heavy cloud/shadow obstruction.',
  },
];

export const VEGETATION_INDEX_DEFINITIONS = {
  ndvi: {
    name: 'NDVI (Normalized Difference Vegetation Index)',
    formula: '(NIR - Red) / (NIR + Red)',
    bands: 'Sentinel-2 B08 (842 nm) & B04 (665 nm) at 10 m resolution',
    limitation:
      'Measures canopy greenness and photosynthetic vigor. Cannot diagnose specific pests or diseases on its own and may drop naturally near harvest.',
  },
  evi: {
    name: 'EVI (Enhanced Vegetation Index)',
    formula: '2.5 × (NIR - Red) / (NIR + 6×Red - 7.5×Blue + 1)',
    bands: 'Sentinel-2 B08 (NIR), B04 (Red), B02 (Blue) BOA surface reflectance at 10 m',
    limitation:
      'Reduces atmospheric haze and soil-background sensitivity in dense canopies. Still requires on-ground verification for stress causes.',
  },
  ndwi: {
    name: 'NDWI (McFeeters Surface Water Index)',
    formula: '(Green - NIR) / (Green + NIR)',
    bands: 'Sentinel-2 B03 (560 nm) & B08 (842 nm) at 10 m resolution',
    limitation:
      'Detects open surface water, standing irrigation water, or wet bare soil. It is NOT a direct measurement of root-zone soil moisture.',
  },
  ndmi: {
    name: 'NDMI / Gao NDWI (Canopy Water Content Index)',
    formula: '(NIR - SWIR1) / (NIR + SWIR1)',
    bands: 'Sentinel-2 B08 (842 nm, 10 m) & B11 (1610 nm, 20 m)',
    limitation:
      'Reflects leaf canopy water content, not direct root-zone soil moisture. Always inspect soil depth physically before scheduling irrigation.',
  },
};

// Cache pixel grids for fast two-date comparisons
const pixelGridCache = new Map<string, { grid: ScenePixelGrid; expiresAt: number }>();
const GRID_CACHE_TTL_MS = 2 * 60 * 60 * 1000;

export function getCachedPixelGrid(key: string): ScenePixelGrid | null {
  const hit = pixelGridCache.get(key);
  if (hit && hit.expiresAt > Date.now()) return hit.grid;
  return null;
}

export function setCachedPixelGrid(key: string, grid: ScenePixelGrid): void {
  if (pixelGridCache.size > 150) {
    const firstKey = pixelGridCache.keys().next().value;
    if (firstKey) pixelGridCache.delete(firstKey);
  }
  pixelGridCache.set(key, { grid, expiresAt: Date.now() + GRID_CACHE_TTL_MS });
}

// Pure-Node PNG encoder
export function createPngDataUrl(width: number, height: number, rgbaBuffer: Buffer): string {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function crc32(buf: Buffer): number {
    let c = -1;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i];
      for (let j = 0; j < 8; j++) {
        c = (c >>> 1) ^ (-(c & 1) & 0xedb88320);
      }
    }
    return (c ^ -1) >>> 0;
  }

  function makeChunk(type: string, data: Buffer): Buffer {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crc = crc32(Buffer.concat([typeBuf, data]));
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc, 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc(height * (stride + 1));
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgbaBuffer.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw);
  const pngBuffer = Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);

  return `data:image/png;base64,${pngBuffer.toString('base64')}`;
}

export function ndviToRgba(ndvi: number | null, show: boolean): [number, number, number, number] {
  if (!show || ndvi === null || Number.isNaN(ndvi)) return [0, 0, 0, 0];
  if (ndvi < 0.15) return [185, 28, 28, 215]; // Deep terracotta/red
  if (ndvi < 0.3) return [217, 119, 6, 220]; // Amber
  if (ndvi < 0.45) return [132, 204, 22, 225]; // Lime
  if (ndvi < 0.65) return [22, 163, 74, 230]; // Vibrant green
  return [20, 83, 45, 235]; // Deep canopy green
}

export function eviToRgba(evi: number | null, show: boolean): [number, number, number, number] {
  if (!show || evi === null || Number.isNaN(evi)) return [0, 0, 0, 0];
  if (evi < 0.12) return [180, 83, 9, 215];
  if (evi < 0.25) return [234, 179, 8, 220];
  if (evi < 0.4) return [101, 163, 13, 225];
  if (evi < 0.58) return [16, 185, 129, 230];
  return [6, 95, 70, 235];
}

export function ndwiToRgba(ndwi: number | null, show: boolean): [number, number, number, number] {
  if (!show || ndwi === null || Number.isNaN(ndwi)) return [0, 0, 0, 0];
  // McFeeters NDWI: negative = vegetation/dry soil, near 0 = moist/bare, > 0.1 = standing water
  if (ndwi < -0.45) return [15, 118, 110, 205]; // Dense canopy (low surface water)
  if (ndwi < -0.2) return [161, 98, 7, 215]; // Dry surface / low water
  if (ndwi < 0.0) return [14, 165, 233, 220]; // Damp surface
  if (ndwi < 0.2) return [2, 132, 199, 230]; // Wet / flooded
  return [29, 78, 216, 240]; // Standing water
}

export function ndmiToRgba(ndmi: number | null, show: boolean): [number, number, number, number] {
  if (!show || ndmi === null || Number.isNaN(ndmi)) return [0, 0, 0, 0];
  if (ndmi < -0.1) return [180, 83, 9, 215];
  if (ndmi < 0.05) return [217, 119, 6, 220];
  if (ndmi < 0.2) return [13, 148, 136, 225];
  if (ndmi < 0.35) return [2, 132, 199, 230];
  return [29, 78, 216, 235];
}

export function changeToRgba(diff: number | null, show: boolean): [number, number, number, number] {
  if (!show || diff === null || Number.isNaN(diff)) return [0, 0, 0, 0];
  if (diff >= 0.08) return [22, 163, 74, 230]; // Strong improvement
  if (diff >= 0.03) return [132, 204, 22, 205]; // Mild improvement
  if (diff <= -0.08) return [220, 38, 38, 235]; // Notable decline
  if (diff <= -0.03) return [245, 158, 11, 215]; // Mild decline
  return [148, 163, 184, 155]; // Stable
}

function reflectanceToSrgbByte(refl: number): number {
  // Brighten BOA reflectance (typical vegetation 0.02-0.30) with gentle gamma for natural True-Color RGB
  const stretched = Math.max(0, Math.min(1, refl / 0.32));
  const gamma = Math.pow(stretched, 1 / 1.85);
  return Math.max(0, Math.min(255, Math.round(gamma * 255)));
}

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

function wgs84ToUtm(lat: number, lon: number, forceZone?: number): { x: number; y: number; zone: number } {
  const zone = forceZone ?? Math.floor((lon + 180) / 6) + 1;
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
          ((61 - 58 * T + T * T + 600 * C - 330 * (e2 / (1 - e2))) * A * A * A * A * A * A) / 720));

  if (lat < 0) y += 10000000;
  return { x, y, zone };
}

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
    (a * (1.0 - (e * e) / 4.0 - (3.0 * e * e * e * e) / 64.0 - (5.0 * e * e * e * e * e * e) / 256.0));

  const phi1Rad =
    mu +
    ((3.0 * e1) / 2.0 - (27.0 * e1 * e1 * e1) / 32.0) * Math.sin(2.0 * mu) +
    ((21.0 * e1 * e1) / 16.0 - (55.0 * e1 * e1 * e1 * e1) / 32.0) * Math.sin(4.0 * mu) +
    ((151.0 * e1 * e1 * e1) / 96.0) * Math.sin(6.0 * mu);

  const N1 = a / Math.sqrt(1.0 - e * e * Math.sin(phi1Rad) * Math.sin(phi1Rad));
  const T1 = Math.tan(phi1Rad) * Math.tan(phi1Rad);
  const C1 = (e * e * Math.cos(phi1Rad) * Math.cos(phi1Rad)) / (1.0 - e * e);
  const R1 =
    (a * (1.0 - e * e)) / Math.pow(1.0 - e * e * Math.sin(phi1Rad) * Math.sin(phi1Rad), 1.5);
  const D = x / (N1 * k0);

  const latRad =
    phi1Rad -
    ((N1 * Math.tan(phi1Rad)) / R1) *
      ((D * D) / 2.0 -
        ((5.0 + 3.0 * T1 + 10.0 * C1 - 4.0 * C1 * C1 - 9.0 * ((e * e) / (1.0 - e * e))) *
          D *
          D *
          D *
          D) /
          24.0 +
        ((61.0 +
          90.0 * T1 +
          298.0 * C1 +
          45.0 * T1 * T1 -
          252.0 * ((e * e) / (1.0 - e * e)) -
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
      ((5.0 -
        2.0 * C1 +
        28.0 * T1 -
        3.0 * C1 * C1 +
        8.0 * ((e * e) / (1.0 - e * e)) +
        24.0 * T1 * T1) *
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

function getUtmZoneFromEpsg(epsg?: number, fallbackLng = 76.9): number {
  if (typeof epsg === 'number') {
    if (epsg >= 32601 && epsg <= 32660) return epsg - 32600;
    if (epsg >= 32701 && epsg <= 32760) return epsg - 32700;
  }
  return Math.floor((fallbackLng + 180) / 6) + 1;
}

function formatPlatformName(platform?: string, collection?: string): string {
  const p = (platform || '').toLowerCase();
  if (p === 'sentinel-2a') return 'Sentinel-2A';
  if (p === 'sentinel-2b') return 'Sentinel-2B';
  if (p === 'sentinel-2c') return 'Sentinel-2C';
  if (p.includes('landsat-9')) return 'Landsat 9';
  if (p.includes('landsat-8')) return 'Landsat 8';
  return collection === 'landsat-c2-l2' ? 'Landsat 8/9' : 'Sentinel-2';
}

function getBandScaleOffset(
  asset: any,
  collection: 'sentinel-2-l2a' | 'landsat-c2-l2',
  processingBaseline?: string
): { scale: number; offset: number } {
  const bandMeta = Array.isArray(asset?.['raster:bands']) ? asset['raster:bands'][0] : null;
  if (bandMeta && typeof bandMeta.scale === 'number') {
    return {
      scale: bandMeta.scale,
      offset: typeof bandMeta.offset === 'number' ? bandMeta.offset : 0,
    };
  }
  if (collection === 'landsat-c2-l2') {
    return { scale: 0.0000275, offset: -0.2 };
  }
  const baselineNum = processingBaseline ? parseFloat(processingBaseline) : 0;
  return {
    scale: 0.0001,
    offset: baselineNum >= 4.0 ? -0.1 : 0,
  };
}

// Query Element84 Earth Search STAC (Copernicus Sentinel-2 L2A primary + Landsat 8/9 C2-L2 fallback)
export async function searchSatelliteSTAC(
  bbox: [number, number, number, number],
  options: {
    collection?: 'sentinel-2-l2a' | 'landsat-c2-l2';
    maxCloud?: number;
    daysBack?: number;
    limit?: number;
  } = {}
): Promise<any[]> {
  const collection = options.collection || 'sentinel-2-l2a';
  const maxCloud = options.maxCloud ?? 40;
  const daysBack = options.daysBack ?? 90;
  const limit = options.limit ?? 15;

  try {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - daysBack * 24 * 60 * 60 * 1000);
    const datetime = `${startDate.toISOString()}/${endDate.toISOString()}`;

    const res = await fetch('https://earth-search.aws.element84.com/v1/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/geo+json',
      },
      body: JSON.stringify({
        collections: [collection],
        bbox,
        datetime,
        limit,
        sortby: [{ field: 'properties.datetime', direction: 'desc' }],
        query: {
          'eo:cloud_cover': { lt: maxCloud },
        },
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      console.warn(`[Satellite COG] STAC ${collection} HTTP ${res.status}`);
      return [];
    }
    const data = await res.json();
    return Array.isArray(data.features) ? data.features : [];
  } catch (err: any) {
    console.warn(`[Satellite COG] STAC ${collection} error:`, err?.message);
    return [];
  }
}

export async function searchBestAvailableScenes(
  bbox: [number, number, number, number],
  daysBack = 75
): Promise<{ collection: 'sentinel-2-l2a' | 'landsat-c2-l2'; scenes: any[] }> {
  // 1. Primary: Copernicus Sentinel-2 L2A (< 30% cloud)
  let s2 = await searchSatelliteSTAC(bbox, {
    collection: 'sentinel-2-l2a',
    maxCloud: 30,
    daysBack,
    limit: 6,
  });
  if (s2.length > 0) return { collection: 'sentinel-2-l2a', scenes: s2 };

  // 2. Relaxed Sentinel-2 L2A (< 60% cloud, up to 120d)
  s2 = await searchSatelliteSTAC(bbox, {
    collection: 'sentinel-2-l2a',
    maxCloud: 60,
    daysBack: Math.max(daysBack, 120),
    limit: 6,
  });
  if (s2.length > 0) return { collection: 'sentinel-2-l2a', scenes: s2 };

  // 3. Fallback: NASA/USGS Landsat 8/9 Collection 2 Level-2 (< 40% cloud)
  const landsat = await searchSatelliteSTAC(bbox, {
    collection: 'landsat-c2-l2',
    maxCloud: 40,
    daysBack: Math.max(daysBack, 120),
    limit: 4,
  });
  if (landsat.length > 0) return { collection: 'landsat-c2-l2', scenes: landsat };

  // 4. Last-resort Sentinel-2 with higher cloud to honestly report cloud obstruction
  s2 = await searchSatelliteSTAC(bbox, {
    collection: 'sentinel-2-l2a',
    maxCloud: 95,
    daysBack: 180,
    limit: 4,
  });
  return { collection: 'sentinel-2-l2a', scenes: s2 };
}

export function classifyFieldHealth(
  meanNDVI: number,
  validCoveragePercent: number,
  stressAreaPercentage: number,
  sceneCloudCover: number
): {
  healthLabel: FieldHealthLabel;
  vegetationCondition: 'Very Low' | 'Low' | 'Moderate' | 'Healthy' | 'Very Healthy';
  conditionSummary: string;
} {
  if (validCoveragePercent < 25) {
    return {
      healthLabel: 'Insufficient satellite information',
      vegetationCondition: 'Low',
      conditionSummary: `Only ${validCoveragePercent.toFixed(0)}% of the field had cloud-free satellite pixels (scene cloud cover ${sceneCloudCover}%). Wait for the next clear satellite pass and verify conditions on the ground.`,
    };
  }

  let vegetationCondition: 'Very Low' | 'Low' | 'Moderate' | 'Healthy' | 'Very Healthy' = 'Moderate';
  if (meanNDVI < 0.2) vegetationCondition = 'Very Low';
  else if (meanNDVI < 0.35) vegetationCondition = 'Low';
  else if (meanNDVI < 0.5) vegetationCondition = 'Moderate';
  else if (meanNDVI < 0.7) vegetationCondition = 'Healthy';
  else vegetationCondition = 'Very Healthy';

  if (meanNDVI < 0.3 || stressAreaPercentage >= 25) {
    return {
      healthLabel: 'Areas requiring inspection',
      vegetationCondition,
      conditionSummary:
        'Satellite reflectance shows notable low-vegetation zones or sparse canopy cover. This is an indicator—not a disease diagnosis—and warrants physical inspection for irrigation gaps, crop stage, soil variation, or biotic stress.',
    };
  }

  if (meanNDVI < 0.5 || stressAreaPercentage >= 15 || validCoveragePercent < 50) {
    return {
      healthLabel: 'Moderate vegetation variation',
      vegetationCondition,
      conditionSummary:
        'Moderate canopy greenness with localized variation across the boundary. Compare with your current crop growth stage and inspect lower-vigor patches directly.',
    };
  }

  return {
    healthLabel: 'Healthy-looking vegetation',
    vegetationCondition,
    conditionSummary:
      'Uniform, active photosynthetic canopy greenness detected across cloud-free field pixels. Continue routine field monitoring and physical scouting.',
  };
}

// Read real COG GeoTIFF bands for a single STAC scene and compute true BOA indices + overlays
export async function extractSceneReflectance(
  scene: any,
  collection: 'sentinel-2-l2a' | 'landsat-c2-l2',
  polygon: GeoPoint[],
  center: GeoPoint,
  options: {
    maxGridDim?: number;
    generateOverlays?: boolean;
  } = {}
): Promise<ExtractedSceneMetrics> {
  const maxGridDim = options.maxGridDim ?? 64;
  const generateOverlays = options.generateOverlays ?? true;

  const lats = polygon.map((p) => p.lat);
  const lngs = polygon.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const observationDate = scene.properties?.datetime || new Date().toISOString();
  const formattedDate = new Date(observationDate).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const processingDate = scene.properties?.updated || scene.properties?.created || null;
  const sceneCloudCover = Number((scene.properties?.['eo:cloud_cover'] ?? 10).toFixed(1));
  const processingBaseline = scene.properties?.['s2:processing_baseline'];
  const platform = formatPlatformName(scene.properties?.platform, collection);
  const spatialResolutionMeters = collection === 'landsat-c2-l2' ? 30 : 10;
  const dataSource =
    collection === 'landsat-c2-l2'
      ? 'NASA/USGS Landsat Collection-2 Level-2'
      : 'Copernicus Sentinel-2 Level-2A';

  const metadata: SceneMetadata = {
    tileId: scene.id || (collection === 'landsat-c2-l2' ? 'LANDSAT-L2' : 'S2-L2A'),
    collection,
    dataSource,
    platform,
    observationDate,
    formattedDate,
    processingDate,
    spatialResolutionMeters,
    sceneCloudCover,
    processingBaseline,
    thumbnailUrl: scene.assets?.thumbnail?.href,
    dataAvailabilityStatus: 'AVAILABLE',
  };

  const redAsset = scene.assets?.red;
  const nirAsset = collection === 'landsat-c2-l2' ? scene.assets?.nir08 : scene.assets?.nir;
  const greenAsset = scene.assets?.green;
  const blueAsset = scene.assets?.blue;
  const swirAsset = scene.assets?.swir16 || scene.assets?.swir22;
  const maskAsset = collection === 'landsat-c2-l2' ? scene.assets?.qa_pixel : scene.assets?.scl;

  if (!redAsset?.href || !nirAsset?.href) {
    throw new Error('Selected satellite scene is missing required Red/NIR spectral assets.');
  }

  const redScale = getBandScaleOffset(redAsset, collection, processingBaseline);
  const nirScale = getBandScaleOffset(nirAsset, collection, processingBaseline);
  const greenScale = greenAsset
    ? getBandScaleOffset(greenAsset, collection, processingBaseline)
    : redScale;
  const blueScale = blueAsset
    ? getBandScaleOffset(blueAsset, collection, processingBaseline)
    : redScale;
  const swirScale = swirAsset
    ? getBandScaleOffset(swirAsset, collection, processingBaseline)
    : redScale;

  // Open primary Red & NIR COGs
  const [redTiff, nirTiff] = await Promise.all([fromUrl(redAsset.href), fromUrl(nirAsset.href)]);
  const [redImg, nirImg] = await Promise.all([redTiff.getImage(), nirTiff.getImage()]);

  const redBbox = redImg.getBoundingBox();
  const redWidth = redImg.getWidth();
  const redHeight = redImg.getHeight();

  const epsgCode =
    scene.properties?.['proj:epsg'] ||
    (redImg.geoKeys?.ProjectedCSTypeGeoKey as number | undefined);
  const utmZone = getUtmZoneFromEpsg(epsgCode, center.lng);

  const nwUtm = wgs84ToUtm(maxLat, minLng, utmZone);
  const seUtm = wgs84ToUtm(minLat, maxLng, utmZone);
  const utmMinX = Math.min(nwUtm.x, seUtm.x) - spatialResolutionMeters;
  const utmMaxX = Math.max(nwUtm.x, seUtm.x) + spatialResolutionMeters;
  const utmMinY = Math.min(nwUtm.y, seUtm.y) - spatialResolutionMeters;
  const utmMaxY = Math.max(nwUtm.y, seUtm.y) + spatialResolutionMeters;

  const resX = (redBbox[2] - redBbox[0]) / redWidth;
  const resY = (redBbox[3] - redBbox[1]) / redHeight;

  const px0 = Math.max(0, Math.floor((utmMinX - redBbox[0]) / resX));
  const px1 = Math.min(redWidth, Math.ceil((utmMaxX - redBbox[0]) / resX));
  const py0 = Math.max(0, Math.floor((redBbox[3] - utmMaxY) / resY));
  const py1 = Math.min(redHeight, Math.ceil((redBbox[3] - utmMinY) / resY));

  const rawW = Math.max(4, px1 - px0);
  const rawH = Math.max(4, py1 - py0);
  const gridWidth = Math.min(rawW, maxGridDim);
  const gridHeight = Math.min(rawH, maxGridDim);
  const windowBox: [number, number, number, number] = [px0, py0, Math.min(redWidth, px0 + rawW), Math.min(redHeight, py0 + rawH)];

  // Helper to read secondary band resampled to exact [gridWidth, gridHeight]
  const readBandResampled = async (href?: string): Promise<ArrayLike<number> | null> => {
    if (!href) return null;
    try {
      const tiff = await fromUrl(href);
      const img = await tiff.getImage();
      const scaleX = img.getWidth() / redWidth;
      const scaleY = img.getHeight() / redHeight;
      const bx0 = Math.max(0, Math.floor(windowBox[0] * scaleX));
      const by0 = Math.max(0, Math.floor(windowBox[1] * scaleY));
      const bx1 = Math.min(img.getWidth(), Math.max(bx0 + 1, Math.ceil(windowBox[2] * scaleX)));
      const by1 = Math.min(img.getHeight(), Math.max(by0 + 1, Math.ceil(windowBox[3] * scaleY)));
      const rasters = await img.readRasters({
        window: [bx0, by0, bx1, by1],
        width: gridWidth,
        height: gridHeight,
      });
      return rasters[0] as ArrayLike<number>;
    } catch (err: any) {
      console.warn('[Satellite COG] Secondary band read warning:', err?.message);
      return null;
    }
  };

  // Read all bands in parallel (fast HTTP range requests on COGs)
  const [redRasters, nirRasters, greenData, blueData, swirData, maskData] = await Promise.all([
    redImg.readRasters({ window: windowBox, width: gridWidth, height: gridHeight }),
    nirImg.readRasters({ window: windowBox, width: gridWidth, height: gridHeight }),
    readBandResampled(greenAsset?.href),
    readBandResampled(blueAsset?.href),
    readBandResampled(swirAsset?.href),
    readBandResampled(maskAsset?.href),
  ]);

  const redData = redRasters[0] as ArrayLike<number>;
  const nirData = nirRasters[0] as ArrayLike<number>;

  const cellSpanX = (windowBox[2] - windowBox[0]) / gridWidth;
  const cellSpanY = (windowBox[3] - windowBox[1]) / gridHeight;

  const ndviArr: Array<number | null> = new Array(gridWidth * gridHeight).fill(null);
  const eviArr: Array<number | null> = new Array(gridWidth * gridHeight).fill(null);
  const ndwiArr: Array<number | null> = new Array(gridWidth * gridHeight).fill(null);
  const ndmiArr: Array<number | null> = new Array(gridWidth * gridHeight).fill(null);
  const insideMask: boolean[] = new Array(gridWidth * gridHeight).fill(false);

  const trueColorBuf = generateOverlays ? Buffer.alloc(gridWidth * gridHeight * 4) : null;
  const ndviBuf = generateOverlays ? Buffer.alloc(gridWidth * gridHeight * 4) : null;
  const eviBuf = generateOverlays ? Buffer.alloc(gridWidth * gridHeight * 4) : null;
  const ndwiBuf = generateOverlays ? Buffer.alloc(gridWidth * gridHeight * 4) : null;
  const ndmiBuf = generateOverlays ? Buffer.alloc(gridWidth * gridHeight * 4) : null;

  let insideCount = 0;
  let validCount = 0;
  let cloudMaskedCount = 0;

  let sumNDVI = 0;
  let minNDVI = 1;
  let maxNDVI = -1;

  let sumEVI = 0;
  let minEVI = 1;
  let maxEVI = -1;
  let eviCount = 0;

  let sumNDWI = 0;
  let minNDWI = 1;
  let maxNDWI = -1;
  let ndwiCount = 0;

  let sumNDMI = 0;
  let minNDMI = 1;
  let maxNDMI = -1;
  let ndmiCount = 0;

  let veryLowCount = 0;
  let lowCount = 0;
  let moderateCount = 0;
  let healthyCount = 0;
  let veryHealthyCount = 0;

  const stressPixels: Array<{ lat: number; lng: number; ndvi: number }> = [];

  const quadAccum: Record<
    'NW' | 'NE' | 'SW' | 'SE',
    {
      label: string;
      ndviSum: number;
      eviSum: number;
      eviCnt: number;
      ndwiSum: number;
      ndwiCnt: number;
      ndmiSum: number;
      ndmiCnt: number;
      valid: number;
      total: number;
    }
  > = {
    NW: { label: 'North-West Sector', ndviSum: 0, eviSum: 0, eviCnt: 0, ndwiSum: 0, ndwiCnt: 0, ndmiSum: 0, ndmiCnt: 0, valid: 0, total: 0 },
    NE: { label: 'North-East Sector', ndviSum: 0, eviSum: 0, eviCnt: 0, ndwiSum: 0, ndwiCnt: 0, ndmiSum: 0, ndmiCnt: 0, valid: 0, total: 0 },
    SW: { label: 'South-West Sector', ndviSum: 0, eviSum: 0, eviCnt: 0, ndwiSum: 0, ndwiCnt: 0, ndmiSum: 0, ndmiCnt: 0, valid: 0, total: 0 },
    SE: { label: 'South-East Sector', ndviSum: 0, eviSum: 0, eviCnt: 0, ndwiSum: 0, ndwiCnt: 0, ndmiSum: 0, ndmiCnt: 0, valid: 0, total: 0 },
  };

  for (let y = 0; y < gridHeight; y++) {
    for (let x = 0; x < gridWidth; x++) {
      const idx = y * gridWidth + x;

      const utmX = redBbox[0] + (windowBox[0] + (x + 0.5) * cellSpanX) * resX;
      const utmY = redBbox[3] - (windowBox[1] + (y + 0.5) * cellSpanY) * resY;
      const geoPt = utmToWgs84(utmX, utmY, utmZone, center.lat >= 0);

      const isInside = isPointInPolygon(geoPt, polygon);
      insideMask[idx] = isInside;
      if (isInside) insideCount++;

      const quadKey: 'NW' | 'NE' | 'SW' | 'SE' =
        geoPt.lat >= center.lat
          ? geoPt.lng <= center.lng
            ? 'NW'
            : 'NE'
          : geoPt.lng <= center.lng
          ? 'SW'
          : 'SE';
      if (isInside) quadAccum[quadKey].total++;

      const rawRed = Number(redData[idx] ?? 0);
      const rawNir = Number(nirData[idx] ?? 0);
      const rawGreen = greenData ? Number(greenData[idx] ?? 0) : 0;
      const rawBlue = blueData ? Number(blueData[idx] ?? 0) : 0;
      const rawSwir = swirData ? Number(swirData[idx] ?? 0) : 0;
      const maskVal = maskData ? Number(maskData[idx] ?? 0) : -1;

      // Real Cloud/Shadow/NoData Masking via Sentinel-2 SCL or Landsat QA_PIXEL
      let isCloudOrInvalid = rawRed <= 0 || rawNir <= 0;
      if (!isCloudOrInvalid && maskData) {
        if (collection === 'sentinel-2-l2a') {
          // SCL: 0=NoData, 1=Saturated/Defective, 3=CloudShadow, 8=CloudMed, 9=CloudHigh, 10=ThinCirrus, 11=Snow
          if (
            maskVal === 0 ||
            maskVal === 1 ||
            maskVal === 3 ||
            maskVal === 8 ||
            maskVal === 9 ||
            maskVal === 10 ||
            maskVal === 11
          ) {
            isCloudOrInvalid = true;
          }
        } else {
          // Landsat C2 QA_PIXEL bits: 0=Fill, 1=DilatedCloud, 2=Cirrus, 3=Cloud, 4=CloudShadow
          if ((maskVal & 0b00011111) !== 0) {
            isCloudOrInvalid = true;
          }
        }
      }

      if (isInside && isCloudOrInvalid) {
        cloudMaskedCount++;
      }

      // Compute BOA surface reflectance [0..1]
      const redRefl = Math.max(0.0001, Math.min(1, rawRed * redScale.scale + redScale.offset));
      const nirRefl = Math.max(0.0001, Math.min(1, rawNir * nirScale.scale + nirScale.offset));
      const greenRefl =
        rawGreen > 0
          ? Math.max(0.0001, Math.min(1, rawGreen * greenScale.scale + greenScale.offset))
          : null;
      const blueRefl =
        rawBlue > 0
          ? Math.max(0.0001, Math.min(1, rawBlue * blueScale.scale + blueScale.offset))
          : null;
      const swirRefl =
        rawSwir > 0
          ? Math.max(0.0001, Math.min(1, rawSwir * swirScale.scale + swirScale.offset))
          : null;

      let ndvi: number | null = null;
      let evi: number | null = null;
      let ndwi: number | null = null;
      let ndmi: number | null = null;

      if (!isCloudOrInvalid && nirRefl + redRefl > 0.0002) {
        ndvi = Math.max(-0.5, Math.min(1.0, (nirRefl - redRefl) / (nirRefl + redRefl)));
        ndviArr[idx] = ndvi;

        // EVI = 2.5 * (NIR - Red) / (NIR + 6*Red - 7.5*Blue + 1)
        if (blueRefl !== null) {
          const denom = nirRefl + 6 * redRefl - 7.5 * blueRefl + 1;
          if (Math.abs(denom) > 0.05) {
            const rawEvi = (2.5 * (nirRefl - redRefl)) / denom;
            evi = Math.max(-0.5, Math.min(1.0, rawEvi));
            eviArr[idx] = evi;
          }
        }

        // McFeeters Surface Water NDWI = (Green - NIR) / (Green + NIR)
        if (greenRefl !== null && greenRefl + nirRefl > 0.0002) {
          ndwi = Math.max(-1.0, Math.min(1.0, (greenRefl - nirRefl) / (greenRefl + nirRefl)));
          ndwiArr[idx] = ndwi;
        }

        // Gao Canopy Water NDMI = (NIR - SWIR1) / (NIR + SWIR1)
        if (swirRefl !== null && nirRefl + swirRefl > 0.0002) {
          ndmi = Math.max(-1.0, Math.min(1.0, (nirRefl - swirRefl) / (nirRefl + swirRefl)));
          ndmiArr[idx] = ndmi;
        }
      }

      if (isInside && ndvi !== null) {
        validCount++;
        sumNDVI += ndvi;
        if (ndvi < minNDVI) minNDVI = ndvi;
        if (ndvi > maxNDVI) maxNDVI = ndvi;

        if (ndvi < 0.2) veryLowCount++;
        else if (ndvi < 0.35) lowCount++;
        else if (ndvi < 0.5) moderateCount++;
        else if (ndvi < 0.7) healthyCount++;
        else veryHealthyCount++;

        if (ndvi < 0.32) {
          stressPixels.push({ lat: geoPt.lat, lng: geoPt.lng, ndvi });
        }

        quadAccum[quadKey].valid++;
        quadAccum[quadKey].ndviSum += ndvi;

        if (evi !== null) {
          sumEVI += evi;
          eviCount++;
          if (evi < minEVI) minEVI = evi;
          if (evi > maxEVI) maxEVI = evi;
          quadAccum[quadKey].eviSum += evi;
          quadAccum[quadKey].eviCnt++;
        }

        if (ndwi !== null) {
          sumNDWI += ndwi;
          ndwiCount++;
          if (ndwi < minNDWI) minNDWI = ndwi;
          if (ndwi > maxNDWI) maxNDWI = ndwi;
          quadAccum[quadKey].ndwiSum += ndwi;
          quadAccum[quadKey].ndwiCnt++;
        }

        if (ndmi !== null) {
          sumNDMI += ndmi;
          ndmiCount++;
          if (ndmi < minNDMI) minNDMI = ndmi;
          if (ndmi > maxNDMI) maxNDMI = ndmi;
          quadAccum[quadKey].ndmiSum += ndmi;
          quadAccum[quadKey].ndmiCnt++;
        }
      }

      if (generateOverlays) {
        const bIdx = idx * 4;
        const showInside = isInside && ndvi !== null;

        // True-Color RGB (real B04/B03/B02 satellite pixel inside farm polygon, even if hazy)
        if (trueColorBuf) {
          if (isInside && rawRed > 0 && greenRefl !== null && blueRefl !== null) {
            trueColorBuf[bIdx] = reflectanceToSrgbByte(redRefl);
            trueColorBuf[bIdx + 1] = reflectanceToSrgbByte(greenRefl);
            trueColorBuf[bIdx + 2] = reflectanceToSrgbByte(blueRefl);
            trueColorBuf[bIdx + 3] = 240;
          } else {
            trueColorBuf[bIdx + 3] = 0;
          }
        }

        if (ndviBuf) {
          const [r, g, b, a] = ndviToRgba(ndvi, showInside);
          ndviBuf[bIdx] = r;
          ndviBuf[bIdx + 1] = g;
          ndviBuf[bIdx + 2] = b;
          ndviBuf[bIdx + 3] = a;
        }
        if (eviBuf) {
          const [r, g, b, a] = eviToRgba(evi, showInside && evi !== null);
          eviBuf[bIdx] = r;
          eviBuf[bIdx + 1] = g;
          eviBuf[bIdx + 2] = b;
          eviBuf[bIdx + 3] = a;
        }
        if (ndwiBuf) {
          const [r, g, b, a] = ndwiToRgba(ndwi, showInside && ndwi !== null);
          ndwiBuf[bIdx] = r;
          ndwiBuf[bIdx + 1] = g;
          ndwiBuf[bIdx + 2] = b;
          ndwiBuf[bIdx + 3] = a;
        }
        if (ndmiBuf) {
          const [r, g, b, a] = ndmiToRgba(ndmi, showInside && ndmi !== null);
          ndmiBuf[bIdx] = r;
          ndmiBuf[bIdx + 1] = g;
          ndmiBuf[bIdx + 2] = b;
          ndmiBuf[bIdx + 3] = a;
        }
      }
    }
  }

  // Compute exact overlay geographic bounds from actual raster window edges
  const swGeo = utmToWgs84(
    redBbox[0] + windowBox[0] * resX,
    redBbox[3] - windowBox[3] * resY,
    utmZone,
    center.lat >= 0
  );
  const neGeo = utmToWgs84(
    redBbox[0] + windowBox[2] * resX,
    redBbox[3] - windowBox[1] * resY,
    utmZone,
    center.lat >= 0
  );
  const overlayBounds: [[number, number], [number, number]] = [
    [swGeo.lat, swGeo.lng],
    [neGeo.lat, neGeo.lng],
  ];

  const totalBoundaryPixels = insideCount > 0 ? insideCount : gridWidth * gridHeight;
  const validCoveragePercent = Number(((validCount / totalBoundaryPixels) * 100).toFixed(1));
  const cloudMaskedPercent = Number(((cloudMaskedCount / totalBoundaryPixels) * 100).toFixed(1));

  const meanNDVI = validCount > 0 ? Number((sumNDVI / validCount).toFixed(3)) : 0;
  const finalMinNDVI = validCount > 0 ? Number(minNDVI.toFixed(3)) : 0;
  const finalMaxNDVI = validCount > 0 ? Number(maxNDVI.toFixed(3)) : 0;

  const meanEVI = eviCount > 0 ? Number((sumEVI / eviCount).toFixed(3)) : 0;
  const finalMinEVI = eviCount > 0 ? Number(minEVI.toFixed(3)) : 0;
  const finalMaxEVI = eviCount > 0 ? Number(maxEVI.toFixed(3)) : 0;

  const meanNDWI = ndwiCount > 0 ? Number((sumNDWI / ndwiCount).toFixed(3)) : 0;
  const finalMinNDWI = ndwiCount > 0 ? Number(minNDWI.toFixed(3)) : 0;
  const finalMaxNDWI = ndwiCount > 0 ? Number(maxNDWI.toFixed(3)) : 0;

  const meanNDMI = ndmiCount > 0 ? Number((sumNDMI / ndmiCount).toFixed(3)) : 0;
  const finalMinNDMI = ndmiCount > 0 ? Number(minNDMI.toFixed(3)) : 0;
  const finalMaxNDMI = ndmiCount > 0 ? Number(maxNDMI.toFixed(3)) : 0;

  let dataQuality: 'GOOD' | 'LIMITED' | 'UNAVAILABLE' = 'GOOD';
  let qualityReason: string | undefined;
  if (validCoveragePercent < 25 || validCount === 0) {
    dataQuality = 'UNAVAILABLE';
    metadata.dataAvailabilityStatus = 'UNAVAILABLE';
    qualityReason = `Cloud/shadow masking excluded ${(100 - validCoveragePercent).toFixed(0)}% of field pixels (scene cloud cover: ${sceneCloudCover}%).`;
  } else if (validCoveragePercent < 65 || sceneCloudCover > 35) {
    dataQuality = 'LIMITED';
    metadata.dataAvailabilityStatus = 'PARTIAL_CLOUD';
    qualityReason = `Partial cloud or shadow masking reduced usable field coverage to ${validCoveragePercent.toFixed(0)}% (scene cloud cover: ${sceneCloudCover}%).`;
  }

  const healthDistribution = {
    veryLow: validCount > 0 ? Number(((veryLowCount / validCount) * 100).toFixed(1)) : 0,
    low: validCount > 0 ? Number(((lowCount / validCount) * 100).toFixed(1)) : 0,
    moderate: validCount > 0 ? Number(((moderateCount / validCount) * 100).toFixed(1)) : 0,
    healthy: validCount > 0 ? Number(((healthyCount / validCount) * 100).toFixed(1)) : 0,
    veryHealthy: validCount > 0 ? Number(((veryHealthyCount / validCount) * 100).toFixed(1)) : 0,
  };

  const stressAreaPercentage =
    validCount > 0 ? Number(((stressPixels.length / validCount) * 100).toFixed(1)) : 0;

  const stressZones: ExtractedSceneMetrics['stressZones'] = [];
  if (stressPixels.length >= 2 && stressAreaPercentage >= 5) {
    const sLats = stressPixels.map((p) => p.lat);
    const sLngs = stressPixels.map((p) => p.lng);
    const avgStressNdvi =
      stressPixels.reduce((s, p) => s + p.ndvi, 0) / stressPixels.length;
    stressZones.push({
      id: 'inspection-zone-1',
      name: 'Lower-Vigor Inspection Zone',
      bounds: [
        [Math.min(...sLats), Math.min(...sLngs)],
        [Math.max(...sLats), Math.min(...sLngs)],
        [Math.max(...sLats), Math.max(...sLngs)],
        [Math.min(...sLats), Math.max(...sLngs)],
      ],
      avgNdvi: Number(avgStressNdvi.toFixed(3)),
      areaPercent: stressAreaPercentage,
      status: avgStressNdvi < 0.22 ? 'Critical Stress' : 'Moderate Stress',
      advisory:
        'Lower vegetation reflectance detected in this section. Inspect directly on the ground for irrigation distribution, soil variability, nutrient gaps, crop stage, or pest/disease signs.',
    });
  }

  const quadrantZones: FieldQuadrantZone[] = (['NW', 'NE', 'SW', 'SE'] as const).map((qKey) => {
    const q = quadAccum[qKey];
    const qMeanNdvi = q.valid > 0 ? Number((q.ndviSum / q.valid).toFixed(3)) : null;
    const qCov = q.total > 0 ? (q.valid / q.total) * 100 : 0;
    const status =
      qMeanNdvi === null || qCov < 25
        ? 'Insufficient satellite information'
        : classifyFieldHealth(qMeanNdvi, qCov, qMeanNdvi < 0.32 ? 30 : 5, sceneCloudCover)
            .healthLabel;
    return {
      id: qKey,
      label: q.label,
      meanNDVI: qMeanNdvi,
      meanEVI: q.eviCnt > 0 ? Number((q.eviSum / q.eviCnt).toFixed(3)) : null,
      meanNDWI: q.ndwiCnt > 0 ? Number((q.ndwiSum / q.ndwiCnt).toFixed(3)) : null,
      meanNDMI: q.ndmiCnt > 0 ? Number((q.ndmiSum / q.ndmiCnt).toFixed(3)) : null,
      validPixels: q.valid,
      totalPixels: q.total,
      status,
    };
  });

  const pixelGrid: ScenePixelGrid = {
    tileId: metadata.tileId,
    observationDate,
    width: gridWidth,
    height: gridHeight,
    bounds: overlayBounds,
    ndvi: ndviArr,
    evi: eviArr,
    ndwi: ndwiArr,
    ndmi: ndmiArr,
    insideMask,
  };

  return {
    metadata,
    dataQuality,
    qualityReason,
    validCoveragePercent,
    cloudMaskedPercent,
    validPixelCount: validCount,
    insidePixelCount: insideCount,
    meanNDVI,
    minNDVI: finalMinNDVI,
    maxNDVI: finalMaxNDVI,
    meanEVI,
    minEVI: finalMinEVI,
    maxEVI: finalMaxEVI,
    meanNDWI,
    minNDWI: finalMinNDWI,
    maxNDWI: finalMaxNDWI,
    meanNDMI,
    minNDMI: finalMinNDMI,
    maxNDMI: finalMaxNDMI,
    healthDistribution,
    stressAreaPercentage,
    stressZones,
    quadrantZones,
    trueColorOverlay:
      generateOverlays && trueColorBuf
        ? {
            dataUrl: createPngDataUrl(gridWidth, gridHeight, trueColorBuf),
            bounds: overlayBounds,
            width: gridWidth,
            height: gridHeight,
            resolutionMeters: spatialResolutionMeters,
          }
        : null,
    ndviOverlay:
      generateOverlays && ndviBuf
        ? {
            dataUrl: createPngDataUrl(gridWidth, gridHeight, ndviBuf),
            bounds: overlayBounds,
            width: gridWidth,
            height: gridHeight,
            resolutionMeters: spatialResolutionMeters,
          }
        : null,
    eviOverlay:
      generateOverlays && eviBuf
        ? {
            dataUrl: createPngDataUrl(gridWidth, gridHeight, eviBuf),
            bounds: overlayBounds,
            width: gridWidth,
            height: gridHeight,
            resolutionMeters: spatialResolutionMeters,
          }
        : null,
    ndwiOverlay:
      generateOverlays && ndwiBuf
        ? {
            dataUrl: createPngDataUrl(gridWidth, gridHeight, ndwiBuf),
            bounds: overlayBounds,
            width: gridWidth,
            height: gridHeight,
            resolutionMeters: spatialResolutionMeters,
          }
        : null,
    ndmiOverlay:
      generateOverlays && ndmiBuf
        ? {
            dataUrl: createPngDataUrl(gridWidth, gridHeight, ndmiBuf),
            bounds: overlayBounds,
            width: gridWidth,
            height: gridHeight,
            resolutionMeters: collection === 'landsat-c2-l2' ? 30 : 20,
          }
        : null,
    pixelGrid,
  };
}

// Compute REAL pixel-by-pixel NDVI difference map between two retrieved observations
export function buildRealChangeOverlay(
  gridA: ScenePixelGrid | null,
  gridB: ScenePixelGrid | null,
  fallbackBounds: [[number, number], [number, number]]
): {
  overlay: {
    dataUrl: string;
    bounds: [[number, number], [number, number]];
    width: number;
    height: number;
  } | null;
  improvedPercent: number;
  declinedPercent: number;
  stablePercent: number;
} {
  if (!gridA || !gridB || gridA.width === 0 || gridB.width === 0) {
    return { overlay: null, improvedPercent: 0, declinedPercent: 0, stablePercent: 0 };
  }

  const width = gridB.width;
  const height = gridB.height;
  const rgba = Buffer.alloc(width * height * 4);

  let compared = 0;
  let improved = 0;
  let declined = 0;
  let stable = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idxB = y * width + x;
      const ax = Math.min(gridA.width - 1, Math.floor((x / width) * gridA.width));
      const ay = Math.min(gridA.height - 1, Math.floor((y / height) * gridA.height));
      const idxA = ay * gridA.width + ax;

      const inside = gridB.insideMask[idxB];
      const valA = gridA.ndvi[idxA];
      const valB = gridB.ndvi[idxB];

      const bIdx = idxB * 4;
      if (inside && valA !== null && valB !== null) {
        const diff = valB - valA;
        compared++;
        if (diff >= 0.05) improved++;
        else if (diff <= -0.05) declined++;
        else stable++;
        const [r, g, b, a] = changeToRgba(diff, true);
        rgba[bIdx] = r;
        rgba[bIdx + 1] = g;
        rgba[bIdx + 2] = b;
        rgba[bIdx + 3] = a;
      } else {
        rgba[bIdx + 3] = 0;
      }
    }
  }

  if (compared === 0) {
    return { overlay: null, improvedPercent: 0, declinedPercent: 0, stablePercent: 0 };
  }

  return {
    overlay: {
      dataUrl: createPngDataUrl(width, height, rgba),
      bounds: gridB.bounds || fallbackBounds,
      width,
      height,
    },
    improvedPercent: Number(((improved / compared) * 100).toFixed(1)),
    declinedPercent: Number(((declined / compared) * 100).toFixed(1)),
    stablePercent: Number(((stable / compared) * 100).toFixed(1)),
  };
}

// Module 5: Crop Stress Screening combining indices + rainfall + temp + crop + growth stage
export function screenCropStressIndicators(params: {
  dataQuality: 'GOOD' | 'LIMITED' | 'UNAVAILABLE';
  validCoveragePercent: number;
  meanNDVI: number;
  meanEVI: number;
  meanNDWI: number;
  meanNDMI: number;
  stressAreaPercentage: number;
  quadrantZones: FieldQuadrantZone[];
  recent14DayRainfallMm: number | null;
  avgMaxTempC: number | null;
  cropType?: string;
  growthStage?: string;
  ndviChangeDelta?: number | null;
}): CropStressIndicator[] {
  const disclaimer =
    'Satellite stress screening identifies reflectance patterns only—it is not a confirmed disease, pest, or soil diagnosis. Always inspect your crop in person before applying inputs.';

  if (params.dataQuality === 'UNAVAILABLE' || params.validCoveragePercent < 25) {
    return [];
  }

  const indicators: CropStressIndicator[] = [];
  const stageLower = (params.growthStage || '').toLowerCase();
  const isEarlyOrHarvest =
    stageLower.includes('germination') ||
    stageLower.includes('sowing') ||
    stageLower.includes('maturity') ||
    stageLower.includes('harvest');

  // 1. Potential Water Stress
  const dryRain = params.recent14DayRainfallMm !== null && params.recent14DayRainfallMm < 12;
  const hotTemp = params.avgMaxTempC !== null && params.avgMaxTempC >= 34;
  if (params.meanNDMI < 0.08 || (dryRain && params.meanNDMI < 0.16)) {
    const basis: string[] = [
      `Canopy Water Index (NDMI): ${params.meanNDMI.toFixed(3)}`,
      `Surface Water Index (NDWI): ${params.meanNDWI.toFixed(3)}`,
    ];
    if (params.recent14DayRainfallMm !== null) {
      basis.push(`14-day cumulative rainfall: ${params.recent14DayRainfallMm.toFixed(1)} mm`);
    }
    if (params.avgMaxTempC !== null) {
      basis.push(`Recent average daytime peak temperature: ${params.avgMaxTempC.toFixed(1)} °C`);
    }
    indicators.push({
      id: 'stress-water',
      category: 'Potential water stress',
      level: params.meanNDMI < 0.0 && (dryRain || hotTemp) ? 'Elevated' : 'Moderate',
      summary:
        'Canopy water reflectance is on the lower side alongside local weather conditions. Check root-zone moisture before adjusting irrigation.',
      basis,
      disclaimer,
      fieldInspectionSteps: [
        'Check soil moisture at 10–15 cm root depth across at least 3 spots in the field.',
        'Inspect drip emitters, sprinklers, or furrow channels for uneven flow or blockages.',
        'Observe crop leaves at midday for curling or wilting.',
      ],
    });
  }

  // 2. Uneven Canopy Growth (spatial spread across 4 field quadrants)
  const validQuads = params.quadrantZones.filter((q) => q.meanNDVI !== null && q.validPixels >= 2);
  if (validQuads.length >= 2) {
    const qVals = validQuads.map((q) => q.meanNDVI as number);
    const spread = Math.max(...qVals) - Math.min(...qVals);
    if (spread >= 0.12) {
      const lowestQuad = validQuads.reduce((a, b) => ((a.meanNDVI ?? 1) < (b.meanNDVI ?? 1) ? a : b));
      indicators.push({
        id: 'stress-uneven',
        category: 'Uneven canopy growth',
        level: spread >= 0.22 ? 'Elevated' : 'Moderate',
        summary: `Canopy greenness varies by ${spread.toFixed(2)} NDVI across field sectors, with the ${lowestQuad.label} showing the lowest reflectance (${lowestQuad.meanNDVI?.toFixed(2)}).`,
        basis: validQuads.map((q) => `${q.label}: NDVI ${q.meanNDVI?.toFixed(2)}`),
        disclaimer,
        fieldInspectionSteps: [
          `Walk the ${lowestQuad.label} first and compare plant height and leaf density against greener sectors.`,
          'Check for low-lying waterlogged spots, compaction, or uneven land leveling.',
        ],
      });
    }
  }

  // 3. Possible Nutrient-Related Vigor Drop
  if (
    !isEarlyOrHarvest &&
    params.meanNDVI >= 0.25 &&
    params.meanNDVI < 0.48 &&
    params.meanEVI < 0.35 &&
    params.meanNDMI >= 0.08
  ) {
    indicators.push({
      id: 'stress-nutrient',
      category: 'Possible nutrient-related vigor drop',
      level: params.meanNDVI < 0.36 ? 'Moderate' : 'Low',
      summary: `Canopy vigor (NDVI ${params.meanNDVI.toFixed(2)}, EVI ${params.meanEVI.toFixed(2)}) is moderate-to-low even though canopy moisture reflectance is fair (NDMI ${params.meanNDMI.toFixed(2)}).`,
      basis: [
        `Mean NDVI: ${params.meanNDVI.toFixed(3)}`,
        `Mean EVI: ${params.meanEVI.toFixed(3)}`,
        `Mean NDMI: ${params.meanNDMI.toFixed(3)}`,
        params.cropType ? `Crop: ${params.cropType}${params.growthStage ? ` (${params.growthStage})` : ''}` : 'General crop',
      ],
      disclaimer,
      fieldInspectionSteps: [
        'Inspect older vs. younger leaves for uniform yellowing (chlorosis) or purplish discoloration.',
        'Consult a soil test or local Krishi Vigyan Kendra before applying top-dress fertilizers.',
      ],
    });
  }

  // 4. Reduced Canopy Cover
  if (params.meanNDVI < 0.32 || params.stressAreaPercentage >= 20) {
    indicators.push({
      id: 'stress-cover',
      category: 'Reduced canopy cover',
      level: params.meanNDVI < 0.22 || params.stressAreaPercentage >= 35 ? 'Elevated' : 'Moderate',
      summary: isEarlyOrHarvest
        ? `Low canopy cover detected (NDVI ${params.meanNDVI.toFixed(2)}), which can be normal during ${params.growthStage}. Confirm stand density in the field.`
        : `Approx. ${params.stressAreaPercentage}% of valid field pixels show sparse vegetation activity (NDVI < 0.32).`,
      basis: [
        `Mean NDVI: ${params.meanNDVI.toFixed(3)}`,
        `Low-vigor area: ${params.stressAreaPercentage}% of field`,
        params.growthStage ? `Reported growth stage: ${params.growthStage}` : 'Growth stage not specified',
      ],
      disclaimer,
      fieldInspectionSteps: [
        'Verify plant stand spacing, germination gaps, or weed/harvest clearing in low-NDVI zones.',
        'Photograph any spotted or damaged foliage using CropLens for closer leaf-level screening.',
      ],
    });
  }

  // 5. Sudden Vegetation Change
  if (params.ndviChangeDelta !== null && params.ndviChangeDelta !== undefined && params.ndviChangeDelta <= -0.07) {
    indicators.push({
      id: 'stress-sudden',
      category: 'Sudden vegetation change',
      level: params.ndviChangeDelta <= -0.14 ? 'Elevated' : 'Moderate',
      summary: `Mean NDVI dropped by ${Math.abs(params.ndviChangeDelta).toFixed(3)} compared to the prior clear satellite observation.`,
      basis: [`Measured NDVI delta: ${params.ndviChangeDelta.toFixed(3)}`],
      disclaimer,
      fieldInspectionSteps: [
        'Confirm whether harvesting, pruning, or inter-cultivation occurred between the two dates.',
        'If no field clearing occurred, inspect immediately for sudden water stress, lodging, or localized pest damage.',
      ],
    });
  }

  return indicators;
}

// Upgraded Gemini SDK helper using current non-deprecated models
export async function callGeminiSatellite(
  prompt: string
): Promise<{ text: string | null; modelUsed: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return { text: null, modelUsed: 'unavailable-no-key' };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
      });
      const text = response.text?.trim();
      if (text) {
        return { text, modelUsed: model };
      }
    } catch (err: any) {
      console.warn(`[Satellite Gemini] Model ${model} failed:`, err?.message);
    }
  }

  return { text: null, modelUsed: 'fallback-deterministic' };
}

// Module 7: KRISHI SATELLITE AI — Grounded Interactive Satellite Assistant
export async function askKrishiSatelliteAssistant(
  request: SatelliteAssistantRequest
): Promise<SatelliteAssistantResponse> {
  const q = (request.question || '').trim().slice(0, 1000);
  const lang = normalizeLanguageCode(request.language);
  const a = request.analysis;
  const comp = request.comparison;
  const wx = request.weatherSummary;

  const suggestedQuestions = [
    'Why is NDVI lower in part of my field?',
    'What does the difference between NDVI, EVI, and NDWI mean for my crop?',
    'Does low NDWI/NDMI mean I need to irrigate immediately?',
    'What should I physically check in my field first?',
    'How could recent rainfall and temperature affect these satellite indices?',
  ];

  const groundedMetricsUsed: string[] = [];
  if (a?.formattedDate) groundedMetricsUsed.push(`Observation date: ${a.formattedDate}`);
  if (a?.dataSource) groundedMetricsUsed.push(`Source: ${a.dataSource} (${a.platform || 'Satellite'})`);
  if (typeof a?.meanNDVI === 'number') groundedMetricsUsed.push(`Mean NDVI: ${a.meanNDVI.toFixed(3)}`);
  if (typeof a?.meanEVI === 'number') groundedMetricsUsed.push(`Mean EVI: ${a.meanEVI.toFixed(3)}`);
  if (typeof a?.meanNDWI === 'number') groundedMetricsUsed.push(`Surface Water NDWI: ${a.meanNDWI.toFixed(3)}`);
  if (typeof a?.meanNDMI === 'number') groundedMetricsUsed.push(`Canopy Water NDMI: ${a.meanNDMI.toFixed(3)}`);
  if (typeof a?.sceneCloudCover === 'number') groundedMetricsUsed.push(`Scene Cloud Cover: ${a.sceneCloudCover}%`);
  if (typeof a?.validCoveragePercent === 'number')
    groundedMetricsUsed.push(`Cloud-Free Field Coverage: ${a.validCoveragePercent}%`);
  if (comp && comp.dateA && comp.dateB && typeof comp.ndviDifference === 'number') {
    groundedMetricsUsed.push(
      `Comparison (${comp.dateA} -> ${comp.dateB}): NDVI ${comp.ndviDifference >= 0 ? '+' : ''}${comp.ndviDifference.toFixed(3)}`
    );
  }
  if (wx && typeof wx.recent14DayRainfallMm === 'number') {
    groundedMetricsUsed.push(`14-Day Rainfall: ${wx.recent14DayRainfallMm.toFixed(1)} mm`);
  }

  const uncertaintyNotes =
    a?.dataQuality === 'UNAVAILABLE'
      ? 'Satellite coverage for this field is severely limited by cloud cover. Rely on direct on-ground inspection until the next clear satellite pass.'
      : a?.dataQuality === 'LIMITED'
      ? `Partial cloud cover (${a.sceneCloudCover ?? 'N/A'}% scene cloud, ${a.validCoveragePercent ?? 'N/A'}% usable field pixels) reduces certainty. Verify observations physically in the field.`
      : 'Optical satellite indices measure surface and canopy light reflectance, not direct soil moisture or confirmed crop diseases. Always confirm on the ground before applying water or inputs.';

  const defaultInspectionSteps = [
    'Walk to the lowest-NDVI sector shown on the map and compare leaf color and plant height against greener areas.',
    'Check root-zone soil moisture at 10–15 cm depth before changing your irrigation schedule.',
    'Inspect leaf undersides and stems for pests or lesions, and use CropLens to photograph any visible leaf symptoms.',
  ];

  const langDirective = buildStrictMultilingualInstruction(lang, 'satellite remote-sensing farm advisory');

  const prompt = `You are KRISHI SATELLITE AI, an agricultural remote-sensing advisor inside KRISHI RAKSHAK 2.0.
Answer the farmer's question in clear, practical, honest language using ONLY the retrieved measurements provided below.

${langDirective}

STRICT GROUNDING & SCIENTIFIC SAFETY RULES (MANDATORY):
1. NEVER invent, guess, or fabricate any NDVI, EVI, NDWI, NDMI, date, rainfall, cloud cover, or yield number not explicitly listed in RETRIEVED DATA below.
2. If a metric is missing or data quality is LIMITED/UNAVAILABLE, state that transparently.
3. NEVER diagnose a specific crop disease or pest with certainty from satellite indices alone.
4. Distinguish clearly between satellite indicators and confirmed on-ground causes.
5. Do NOT claim NDWI or NDMI is a direct soil-moisture probe measurement.
6. Return STRICT JSON ONLY (no markdown code fences) with these exact keys (all text values written strictly in the requested language):
{
  "answer": "Concise 3-5 sentence farmer-friendly answer grounded in the numbers below",
  "uncertaintyNotes": "1-2 sentence honest optical satellite limitation / cloud-cover note",
  "suggestedInspectionSteps": ["Step 1", "Step 2", "Step 3"],
  "suggestedQuestions": ["Short follow-up question 1", "Short follow-up question 2", "Short follow-up question 3"]
}

RETRIEVED DATA FOR THIS FIELD:
- Field Name: ${request.farmName || 'Saved Field'}
- Location: ${request.locationLabel || 'Not specified'}
- Crop: ${request.cropType || 'Not specified'}
- Growth Stage: ${request.growthStage || 'Not specified'}
- Satellite Source & Platform: ${a?.dataSource || 'Unavailable'} (${a?.platform || 'N/A'}), Resolution: ${a?.spatialResolutionMeters ? `${a.spatialResolutionMeters} m` : 'N/A'}
- Observation Date: ${a?.formattedDate || 'No observation retrieved yet'}
- Scene Cloud Cover: ${typeof a?.sceneCloudCover === 'number' ? `${a.sceneCloudCover}%` : 'N/A'}
- Usable Cloud-Free Field Coverage: ${typeof a?.validCoveragePercent === 'number' ? `${a.validCoveragePercent}%` : 'N/A'}
- Data Quality: ${a?.dataQuality || 'UNKNOWN'}
- Documented Health Status: ${a?.healthLabel || 'Not evaluated'}
- NDVI: mean=${typeof a?.meanNDVI === 'number' ? a.meanNDVI.toFixed(3) : 'N/A'}, range=${typeof a?.minNDVI === 'number' ? a.minNDVI.toFixed(3) : 'N/A'} to ${typeof a?.maxNDVI === 'number' ? a.maxNDVI.toFixed(3) : 'N/A'}
- EVI: mean=${typeof a?.meanEVI === 'number' ? a.meanEVI.toFixed(3) : 'N/A'}
- Surface Water NDWI (McFeeters): mean=${typeof a?.meanNDWI === 'number' ? a.meanNDWI.toFixed(3) : 'N/A'}
- Canopy Water NDMI (Gao): mean=${typeof a?.meanNDMI === 'number' ? a.meanNDMI.toFixed(3) : 'N/A'} (${a?.moistureCondition || 'N/A'})
- Low-Vigor Area (<0.32 NDVI): ${typeof a?.stressAreaPercentage === 'number' ? `${a.stressAreaPercentage}%` : 'N/A'}
- Sector Breakdown: ${a?.quadrantZones ? a.quadrantZones.map((z) => `${z.label}=${z.meanNDVI !== null ? z.meanNDVI.toFixed(2) : 'N/A'}`).join(', ') : 'N/A'}
- Stress Screening Indicators: ${a?.stressIndicators && a.stressIndicators.length > 0 ? a.stressIndicators.map((s) => `${s.category} (${s.level})`).join('; ') : 'None flagged'}
- Historical Comparison: ${comp ? `${comp.dateA} -> ${comp.dateB}, NDVI change ${comp.ndviDifference?.toFixed(3) ?? 'N/A'}, NDMI change ${comp.ndmiDifference?.toFixed(3) ?? 'N/A'} (Cloud ${comp.cloudCoverA ?? 'N/A'}% vs ${comp.cloudCoverB ?? 'N/A'}%)` : 'No two-date comparison selected'}
- Local Weather Context: ${wx ? `14-day rain=${wx.recent14DayRainfallMm ?? 'N/A'} mm, 7-day rain=${wx.recent7DayRainfallMm ?? 'N/A'} mm, avg max temp=${wx.avgMaxTempC ?? 'N/A'} °C, 7-day forecast rain=${wx.forecast7DayRainfallMm ?? 'N/A'} mm` : 'Not loaded'}

FARMER'S QUESTION:
"${q}"`;

  const { text, modelUsed } = await callGeminiSatellite(prompt);

  if (text) {
    try {
      const cleaned = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleaned);
      if (parsed && typeof parsed.answer === 'string' && parsed.answer.trim()) {
        return {
          answer: parsed.answer.trim(),
          groundedMetricsUsed,
          uncertaintyNotes:
            typeof parsed.uncertaintyNotes === 'string' && parsed.uncertaintyNotes.trim()
              ? parsed.uncertaintyNotes.trim()
              : uncertaintyNotes,
          suggestedInspectionSteps:
            Array.isArray(parsed.suggestedInspectionSteps) && parsed.suggestedInspectionSteps.length > 0
              ? parsed.suggestedInspectionSteps.map(String)
              : defaultInspectionSteps,
          suggestedQuestions:
            Array.isArray(parsed.suggestedQuestions) && parsed.suggestedQuestions.length > 0
              ? parsed.suggestedQuestions.map(String)
              : suggestedQuestions,
          modelUsed,
          timestamp: new Date().toISOString(),
        };
      }
    } catch {
      // Plain text response fallback
      return {
        answer: text,
        groundedMetricsUsed,
        uncertaintyNotes,
        suggestedInspectionSteps: defaultInspectionSteps,
        suggestedQuestions,
        modelUsed,
        timestamp: new Date().toISOString(),
      };
    }
  }

  // Deterministic grounded fallback when Gemini API key is missing or temporarily unreachable
  const fallbackAnswer = a?.formattedDate
    ? `Based on the ${a.formattedDate} ${a.platform || 'Sentinel-2'} pass (${a.validCoveragePercent ?? 0}% cloud-free field coverage), your field's mean NDVI is ${a.meanNDVI?.toFixed(2) ?? 'N/A'}, EVI is ${a.meanEVI?.toFixed(2) ?? 'N/A'}, surface water NDWI is ${a.meanNDWI?.toFixed(2) ?? 'N/A'}, and canopy water NDMI is ${a.meanNDMI?.toFixed(2) ?? 'N/A'} (${a.healthLabel || 'evaluated'}). Because optical satellite data reflects canopy light patterns rather than confirming a single ground cause, please inspect any lower-vigor sector directly for soil moisture, irrigation uniformity, crop stage, or visible leaf symptoms.`
    : 'No satellite observation has been analyzed for this field yet. Please select or draw your field boundary and run a satellite scan so I can interpret actual Copernicus Sentinel-2 measurements for your farm.';

  return {
    answer: fallbackAnswer,
    groundedMetricsUsed,
    uncertaintyNotes,
    suggestedInspectionSteps: defaultInspectionSteps,
    suggestedQuestions,
    modelUsed,
    timestamp: new Date().toISOString(),
  };
}
