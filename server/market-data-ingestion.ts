import { findCropByIdOrName } from './crop-catalogue-service.ts';
import { upsertNeonMarketPrices, type StoredMarketPriceRow } from './neon-db.ts';

export interface NormalizedMarketPrice {
  id: string;
  cropId: string;
  crop: string;
  variety: string;
  marketId: string;
  marketName: string;
  district: string;
  state: string;
  date: string; // ISO YYYY-MM-DD or display
  isoDate: string;
  minimumPrice: number;
  maximumPrice: number;
  modalPrice: number;
  unit: string;
  arrivalQuantityQuintals?: number;
  source: string;
  sourceType: 'live_api' | 'historical_reference';
  lastUpdatedTimestamp: number;
}

export interface IngestionStatus {
  agmarknetApiKeyConfigured: boolean;
  activeEnvKeyName: 'MARKET_DATA_API_KEY' | 'DATA_GOV_IN_API_KEY' | null;
  cacheEntries: number;
  lastLiveSyncTimestamp: number | null;
  lastLiveRecordCount: number;
  lastError: string | null;
}

interface CacheEntry {
  expiresAt: number;
  records: NormalizedMarketPrice[];
  source: string;
  isLive: boolean;
}

const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const priceCache = new Map<string, CacheEntry>();

let lastLiveSyncTimestamp: number | null = null;
let lastLiveRecordCount = 0;
let lastIngestionError: string | null = null;

function getAgmarknetApiKey(): { key: string; envName: 'MARKET_DATA_API_KEY' | 'DATA_GOV_IN_API_KEY' | null } {
  const mKey = (process.env.MARKET_DATA_API_KEY || '').trim();
  if (mKey.length >= 8) return { key: mKey, envName: 'MARKET_DATA_API_KEY' };
  const ogdKey = (process.env.DATA_GOV_IN_API_KEY || '').trim();
  if (ogdKey.length >= 8) return { key: ogdKey, envName: 'DATA_GOV_IN_API_KEY' };
  return { key: '', envName: null };
}

/**
 * Normalize unit prices to INR per Quintal (100 kg) when raw feeds vary
 */
export function normalizePriceToQuintal(rawPrice: number, rawUnit?: string): number {
  if (!Number.isFinite(rawPrice) || rawPrice <= 0) return 0;
  const u = (rawUnit || 'quintal').toLowerCase();
  if (u.includes('kg') && !u.includes('50') && !u.includes('100')) {
    return Math.round(rawPrice * 100);
  }
  if (u.includes('50kg') || u.includes('50 kg')) {
    return Math.round(rawPrice * 2);
  }
  if (u.includes('ton') || u.includes('mt')) {
    return Math.round(rawPrice / 10);
  }
  return Math.round(rawPrice);
}

/**
 * Normalize date strings (DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD) to ISO YYYY-MM-DD
 */
export function normalizeDateToIso(rawDate?: string): string {
  if (!rawDate) return new Date().toISOString().slice(0, 10);
  const trimmed = rawDate.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
  const dmy = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmy) {
    const day = dmy[1].padStart(2, '0');
    const month = dmy[2].padStart(2, '0');
    return `${dmy[3]}-${month}-${day}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

/**
 * Deduplicate normalized market price records by (cropId, marketId, isoDate, variety)
 */
export function deduplicateMarketPrices(records: NormalizedMarketPrice[]): NormalizedMarketPrice[] {
  const seen = new Map<string, NormalizedMarketPrice>();
  for (const r of records) {
    if (r.modalPrice <= 0) continue;
    const key = `${r.cropId}::${r.marketId}::${r.isoDate}::${r.variety.toLowerCase()}`;
    const existing = seen.get(key);
    if (!existing || r.lastUpdatedTimestamp >= existing.lastUpdatedTimestamp) {
      seen.set(key, r);
    }
  }
  return Array.from(seen.values());
}

export async function ingestLiveAgmarknetPrices(cropQuery: string): Promise<{
  isLive: boolean;
  source: string;
  records: NormalizedMarketPrice[];
}> {
  const cleanCrop = cropQuery.trim();
  const cacheKey = cleanCrop.toLowerCase();
  const cached = priceCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { isLive: cached.isLive, source: cached.source, records: cached.records };
  }

  const { key } = getAgmarknetApiKey();
  if (!key) {
    return {
      isLive: false,
      source: 'AGMARKNET API key not configured (MARKET_DATA_API_KEY / DATA_GOV_IN_API_KEY)',
      records: [],
    };
  }

  // Normalize commodity search keyword for AGMARKNET OGD API
  const agmarknetCommodity = cleanCrop.split('(')[0].trim();

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const params = new URLSearchParams({
      'api-key': key,
      format: 'json',
      limit: '50',
      'filters[commodity]': agmarknetCommodity,
    });

    const resp = await fetch(
      `https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070?${params.toString()}`,
      { signal: controller.signal },
    );
    clearTimeout(timer);

    if (!resp.ok) {
      lastIngestionError = `AGMARKNET OGD HTTP ${resp.status}`;
      return { isLive: false, source: lastIngestionError, records: [] };
    }

    const json = (await resp.json()) as { records?: any[] };
    const rawRecords = Array.isArray(json.records) ? json.records : [];
    const catalogCrop = findCropByIdOrName(cleanCrop);
    const cropId = catalogCrop?.id || agmarknetCommodity.toLowerCase().replace(/[^a-z0-9]+/g, '-');

    const normalizedRaw: NormalizedMarketPrice[] = rawRecords.map((rec, idx) => {
      const minPrice = normalizePriceToQuintal(Number(rec.min_price) || 0);
      const maxPrice = normalizePriceToQuintal(Number(rec.max_price) || 0);
      const modalPrice = normalizePriceToQuintal(
        Number(rec.modal_price) || Math.round((minPrice + maxPrice) / 2),
      );
      const marketLabel = String(rec.market || `APMC Yard ${idx + 1}`).trim();
      const marketId = `ogd-${marketLabel.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      const isoDate = normalizeDateToIso(rec.arrival_date);

      return {
        id: `agmarknet-${cropId}-${marketId}-${isoDate}`,
        cropId,
        crop: String(rec.commodity || catalogCrop?.name || cleanCrop),
        variety: String(rec.variety || 'Standard').trim(),
        marketId,
        marketName: marketLabel,
        district: String(rec.district || 'Regional').trim(),
        state: String(rec.state || 'India').trim(),
        date: rec.arrival_date || isoDate,
        isoDate,
        minimumPrice: minPrice || Math.round(modalPrice * 0.88),
        maximumPrice: maxPrice || Math.round(modalPrice * 1.12),
        modalPrice,
        unit: '₹ / quintal',
        source: 'AGMARKNET Live Open Government Data (data.gov.in)',
        sourceType: 'live_api',
        lastUpdatedTimestamp: Date.now(),
      };
    });

    const deduped = deduplicateMarketPrices(normalizedRaw);
    if (deduped.length > 0) {
      lastLiveSyncTimestamp = Date.now();
      lastLiveRecordCount = deduped.length;
      lastIngestionError = null;

      priceCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        records: deduped,
        source: 'AGMARKNET Live Open Government Data (data.gov.in)',
        isLive: true,
      });

      // Persist asynchronously into Neon PostgreSQL if configured
      const dbRows: StoredMarketPriceRow[] = deduped.map((r) => ({
        cropId: r.cropId,
        marketId: r.marketId,
        variety: r.variety,
        priceDate: r.isoDate,
        minPriceInr: r.minimumPrice,
        modalPriceInr: r.modalPrice,
        maxPriceInr: r.maximumPrice,
        arrivalTonnes: null,
        sourceType: 'live_api',
      }));
      upsertNeonMarketPrices(dbRows).catch(() => {
        /* non-blocking */
      });

      return {
        isLive: true,
        source: 'AGMARKNET Live Open Government Data (data.gov.in)',
        records: deduped,
      };
    }

    return { isLive: false, source: 'AGMARKNET returned 0 records for this commodity', records: [] };
  } catch (err: any) {
    lastIngestionError = err?.message || 'AGMARKNET network timeout';
    return { isLive: false, source: lastIngestionError, records: [] };
  }
}

export function getMarketIngestionStatus(): IngestionStatus {
  const { key, envName } = getAgmarknetApiKey();
  return {
    agmarknetApiKeyConfigured: Boolean(key),
    activeEnvKeyName: envName,
    cacheEntries: priceCache.size,
    lastLiveSyncTimestamp,
    lastLiveRecordCount,
    lastError: lastIngestionError,
  };
}
