import pg from 'pg';

const { Pool } = pg;

let neonPool: pg.Pool | null = null;
let lastConnectionError: string | null = null;

function getConnectionString(): string {
  return (process.env.DATABASE_URL || process.env.NEON_DATABASE_URL || '').trim();
}

export function getNeonPool(): pg.Pool | null {
  const url = getConnectionString();
  if (!url || url.length < 12) {
    return null;
  }
  if (!neonPool) {
    try {
      const requiresSsl =
        url.includes('neon.tech') ||
        url.includes('sslmode=require') ||
        process.env.NODE_ENV === 'production';

      neonPool = new Pool({
        connectionString: url,
        max: 8,
        idleTimeoutMillis: 20_000,
        connectionTimeoutMillis: 7_000,
        ssl: requiresSsl ? { rejectUnauthorized: false } : undefined,
      });

      neonPool.on('error', (err) => {
        lastConnectionError = err.message;
        console.warn('[NeonDB] Pool idle client error:', err.message);
      });
    } catch (err: any) {
      lastConnectionError = err?.message || 'Failed to initialize PostgreSQL pool';
      neonPool = null;
    }
  }
  return neonPool;
}

export interface NeonDbStatus {
  configured: boolean;
  connected: boolean;
  provider: 'neon_postgresql' | 'fallback_memory_and_firestore';
  message: string;
  schemaTables: string[];
  lastError?: string | null;
}

const EXPECTED_TABLES = [
  'crop_categories',
  'crops',
  'crop_varieties',
  'crop_translations',
  'agricultural_markets',
  'market_data_sources',
  'market_prices',
  'price_predictions',
  'seller_profiles',
  'marketplace_products',
];

export async function getNeonDbStatus(): Promise<NeonDbStatus> {
  const pool = getNeonPool();
  if (!pool) {
    return {
      configured: false,
      connected: false,
      provider: 'fallback_memory_and_firestore',
      message:
        'DATABASE_URL is not configured. Marketplace uses Firestore for live listings/orders and the built-in 34,196-record catalogue index. Configure DATABASE_URL (Neon PostgreSQL) in server environment variables to enable relational historical price storage.',
      schemaTables: EXPECTED_TABLES,
      lastError: lastConnectionError,
    };
  }

  try {
    const res = await pool.query('SELECT NOW() AS server_time');
    lastConnectionError = null;
    return {
      configured: true,
      connected: Boolean(res.rows?.[0]),
      provider: 'neon_postgresql',
      message: 'Connected to Neon PostgreSQL relational market intelligence store.',
      schemaTables: EXPECTED_TABLES,
      lastError: null,
    };
  } catch (err: any) {
    lastConnectionError = err?.message || 'Database ping failed';
    return {
      configured: true,
      connected: false,
      provider: 'fallback_memory_and_firestore',
      message: `Neon PostgreSQL configured but unreachable (${lastConnectionError}). Using safe fallback.`,
      schemaTables: EXPECTED_TABLES,
      lastError: lastConnectionError,
    };
  }
}

export interface StoredMarketPriceRow {
  cropId: string;
  marketId: string;
  variety: string;
  priceDate: string; // YYYY-MM-DD
  minPriceInr: number;
  modalPriceInr: number;
  maxPriceInr: number;
  arrivalTonnes?: number | null;
  sourceType: string;
}

export async function upsertNeonMarketPrices(rows: StoredMarketPriceRow[]): Promise<number> {
  const pool = getNeonPool();
  if (!pool || rows.length === 0) return 0;

  let persisted = 0;
  for (const row of rows.slice(0, 100)) {
    try {
      await pool.query(
        `INSERT INTO market_prices (
           crop_id, market_id, variety, price_date, min_price_inr, modal_price_inr, max_price_inr, arrival_tonnes, source_type
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (crop_id, market_id, price_date, variety)
         DO UPDATE SET
           min_price_inr = EXCLUDED.min_price_inr,
           modal_price_inr = EXCLUDED.modal_price_inr,
           max_price_inr = EXCLUDED.max_price_inr,
           arrival_tonnes = COALESCE(EXCLUDED.arrival_tonnes, market_prices.arrival_tonnes),
           ingested_at = NOW()`,
        [
          row.cropId,
          row.marketId,
          row.variety || 'Standard',
          row.priceDate,
          row.minPriceInr,
          row.modalPriceInr,
          row.maxPriceInr,
          row.arrivalTonnes ?? null,
          row.sourceType,
        ],
      );
      persisted++;
    } catch {
      // Schema may not be migrated yet on a fresh Neon DB; fail safely without crashing API
      break;
    }
  }
  return persisted;
}

export async function queryNeonHistoricalPrices(
  cropId: string,
  marketId?: string,
  limitDays = 90,
): Promise<Array<{ date: string; minPrice: number; modalPrice: number; maxPrice: number; arrivalTonnes: number }>> {
  const pool = getNeonPool();
  if (!pool) return [];

  try {
    const res = marketId
      ? await pool.query(
          `SELECT price_date::text AS date, min_price_inr, modal_price_inr, max_price_inr, COALESCE(arrival_tonnes, 0) AS arrival_tonnes
           FROM market_prices
           WHERE crop_id = $1 AND market_id = $2
           ORDER BY price_date DESC
           LIMIT $3`,
          [cropId, marketId, Math.min(365, Math.max(14, limitDays))],
        )
      : await pool.query(
          `SELECT price_date::text AS date,
                  ROUND(AVG(min_price_inr)::numeric, 2)::float AS min_price_inr,
                  ROUND(AVG(modal_price_inr)::numeric, 2)::float AS modal_price_inr,
                  ROUND(AVG(max_price_inr)::numeric, 2)::float AS max_price_inr,
                  COALESCE(SUM(arrival_tonnes), 0)::float AS arrival_tonnes
           FROM market_prices
           WHERE crop_id = $1
           GROUP BY price_date
           ORDER BY price_date DESC
           LIMIT $2`,
          [cropId, Math.min(365, Math.max(14, limitDays))],
        );

    return (res.rows || [])
      .map((r: any) => ({
        date: String(r.date).slice(0, 10),
        minPrice: Number(r.min_price_inr),
        modalPrice: Number(r.modal_price_inr),
        maxPrice: Number(r.max_price_inr),
        arrivalTonnes: Number(r.arrival_tonnes) || 0,
      }))
      .reverse();
  } catch {
    return [];
  }
}

export async function saveNeonPricePrediction(record: {
  cropId: string;
  marketId?: string | null;
  horizonDays: number;
  selectedModel: string;
  dataOrigin: string;
  trainingPoints: number;
  holdoutMae: number;
  holdoutMapePct: number;
  holdoutRmse: number;
  forecastPayload: unknown;
}): Promise<boolean> {
  const pool = getNeonPool();
  if (!pool) return false;
  try {
    await pool.query(
      `INSERT INTO price_predictions (
         crop_id, market_id, horizon_days, selected_model, data_origin,
         training_points, holdout_mae, holdout_mape_pct, holdout_rmse, forecast_payload
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)`,
      [
        record.cropId,
        record.marketId || null,
        record.horizonDays,
        record.selectedModel,
        record.dataOrigin,
        record.trainingPoints,
        record.holdoutMae,
        record.holdoutMapePct,
        record.holdoutRmse,
        JSON.stringify(record.forecastPayload),
      ],
    );
    return true;
  } catch {
    return false;
  }
}

export async function insertNeonCrop(crop: {
  id: string;
  slug: string;
  commonName: string;
  scientificName: string;
  categoryId: string;
  defaultUnit: string;
  supportedUnits: string[];
  packaging: string;
  imageUrl?: string;
  isKarnatakaSpecialty: boolean;
  varieties: string[];
  regionalNames: Record<string, string>;
}): Promise<boolean> {
  const pool = getNeonPool();
  if (!pool) return false;
  try {
    await pool.query(
      `INSERT INTO crops (
         id, slug, common_name, scientific_name, category_id, default_unit,
         supported_units, packaging, image_url, is_karnataka_specialty, source
       ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, 'admin_added')
       ON CONFLICT (id) DO NOTHING`,
      [
        crop.id,
        crop.slug,
        crop.commonName,
        crop.scientificName,
        crop.categoryId,
        crop.defaultUnit,
        JSON.stringify(crop.supportedUnits),
        crop.packaging,
        crop.imageUrl || null,
        crop.isKarnatakaSpecialty,
      ],
    );
    for (const v of crop.varieties.slice(0, 15)) {
      await pool.query(
        `INSERT INTO crop_varieties (crop_id, variety_name) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [crop.id, v],
      );
    }
    for (const [lang, locName] of Object.entries(crop.regionalNames)) {
      if (!locName) continue;
      await pool.query(
        `INSERT INTO crop_translations (crop_id, language_code, localized_name) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [crop.id, lang, locName],
      );
    }
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Optional Neon PostgreSQL News Intelligence Storage Helpers
// (Activates automatically when DATABASE_URL is configured; safe no-op otherwise)
// ---------------------------------------------------------------------------
export async function upsertNeonNewsArticles(
  articles: Array<{
    id: string;
    canonicalUrl: string;
    title: string;
    summary: string;
    imageUrl: string | null;
    category: string;
    sourceId: string;
    sourceName: string;
    publishedAt: string;
    retrievedAt: string;
    language: string;
    location: string;
    state: string | null;
    district: string | null;
    isBreaking: boolean;
    status: string;
  }>,
): Promise<number> {
  const pool = getNeonPool();
  if (!pool || articles.length === 0) return 0;

  let persisted = 0;
  for (const a of articles.slice(0, 80)) {
    try {
      await pool.query(
        `INSERT INTO news_articles (
           id, canonical_url, title, summary, image_url, category,
           source_id, source_name, published_at, retrieved_at, language,
           location, state, district, is_breaking, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         ON CONFLICT (canonical_url) DO UPDATE SET
           title = EXCLUDED.title,
           summary = EXCLUDED.summary,
           image_url = COALESCE(EXCLUDED.image_url, news_articles.image_url),
           retrieved_at = EXCLUDED.retrieved_at,
           is_breaking = EXCLUDED.is_breaking`,
        [
          a.id,
          a.canonicalUrl,
          a.title,
          a.summary,
          a.imageUrl,
          a.category,
          a.sourceId,
          a.sourceName,
          a.publishedAt,
          a.retrievedAt,
          a.language,
          a.location,
          a.state,
          a.district,
          a.isBreaking,
          a.status,
        ],
      );
      persisted++;
    } catch {
      // News schema may not be migrated on a fresh Neon DB; fail safely without affecting feed
      break;
    }
  }
  return persisted;
}

export async function logNeonNewsFetch(
  logs: Array<{
    sourceId: string;
    status: string;
    fetchedCount: number;
    retainedCount: number;
    durationMs: number;
    fetchedAt: string;
    error?: string;
  }>,
): Promise<void> {
  const pool = getNeonPool();
  if (!pool || logs.length === 0) return;

  for (const entry of logs) {
    try {
      await pool.query(
        `INSERT INTO news_fetch_logs (
           source_id, status, fetched_count, retained_count, duration_ms, error_message, fetched_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
        [
          entry.sourceId,
          entry.status,
          entry.fetchedCount,
          entry.retainedCount,
          entry.durationMs,
          entry.error || null,
          entry.fetchedAt,
        ],
      );
    } catch {
      break;
    }
  }
}

export async function getNeonArticleTranslation(
  articleId: string,
  language: string,
): Promise<{ title: string; summary: string } | null> {
  const pool = getNeonPool();
  if (!pool) return null;
  try {
    const res = await pool.query(
      `SELECT translated_title, translated_summary
       FROM article_translations
       WHERE article_id = $1 AND language_code = $2
       LIMIT 1`,
      [articleId, language],
    );
    const row = res.rows?.[0];
    if (!row) return null;
    return {
      title: String(row.translated_title),
      summary: String(row.translated_summary),
    };
  } catch {
    return null;
  }
}

export async function saveNeonArticleTranslation(record: {
  articleId: string;
  language: string;
  title: string;
  summary: string;
}): Promise<void> {
  const pool = getNeonPool();
  if (!pool) return;
  try {
    await pool.query(
      `INSERT INTO article_translations (article_id, language_code, translated_title, translated_summary)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (article_id, language_code) DO UPDATE SET
         translated_title = EXCLUDED.translated_title,
         translated_summary = EXCLUDED.translated_summary`,
      [record.articleId, record.language, record.title, record.summary],
    );
  } catch {
    // Fail safely when table is absent
  }
}

