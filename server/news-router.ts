import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  KARNATAKA_DISTRICTS,
  NEWS_CATEGORIES,
  type NewsCategoryId,
  type NewsQueryParams,
} from './news-types.ts';
import {
  getNewsArticleById,
  getNewsSourcesAndLogs,
  queryLiveNewsFeed,
  refreshLiveNewsFeed,
} from './news-service.ts';
import {
  explainNewsArticleWithGemini,
  translateNewsArticlesWithGemini,
} from './news-ai-service.ts';

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(payload));
}

async function parseJsonBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 512 * 1024) {
        req.destroy();
        reject(new Error('Request payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw.trim() ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

const VALID_CATEGORY_IDS = new Set<string>(NEWS_CATEGORIES.map((c) => c.id));

export async function handleNewsApiRoute(
  req: IncomingMessage,
  res: ServerResponse,
  pathname: string,
): Promise<boolean> {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return true;
  }

  try {
    const url = new URL(req.url || pathname, 'http://localhost');

    // 1. GET /api/news — Live aggregated feed with filters, search, sorting & personalization
    if ((pathname === '/api/news' || pathname === '/api/news/') && req.method === 'GET') {
      const sp = url.searchParams;
      const rawCat = (sp.get('category') || 'all').trim();
      const category = rawCat === 'all' || VALID_CATEGORY_IDS.has(rawCat)
        ? (rawCat as NewsCategoryId | 'all')
        : 'all';

      const rawTimeframe = (sp.get('timeframe') || 'all').trim();
      const timeframe = (['today', '7d', '30d', 'all'].includes(rawTimeframe)
        ? rawTimeframe
        : 'all') as NewsQueryParams['timeframe'];

      const rawSort = (sp.get('sort') || 'latest').trim();
      const sort = (['latest', 'relevant', 'category', 'location'].includes(rawSort)
        ? rawSort
        : 'latest') as NewsQueryParams['sort'];

      const prefCrops = (sp.get('prefCrops') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);

      const prefInterests = (sp.get('prefInterests') || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      const prefCategories = (sp.get('prefCategories') || '')
        .split(',')
        .map((s) => s.trim())
        .filter((s): s is NewsCategoryId => VALID_CATEGORY_IDS.has(s))
        .slice(0, 10);

      const feed = await queryLiveNewsFeed({
        q: (sp.get('q') || '').trim().slice(0, 140),
        category,
        state: (sp.get('state') || '').trim().slice(0, 60),
        district: (sp.get('district') || '').trim().slice(0, 60),
        sourceId: (sp.get('source') || 'all').trim().slice(0, 60),
        timeframe,
        sort,
        breakingOnly: sp.get('breakingOnly') === 'true',
        page: Math.max(1, parseInt(sp.get('page') || '1', 10) || 1),
        limit: Math.min(60, Math.max(6, parseInt(sp.get('limit') || '24', 10) || 24)),
        prefs: {
          state: (sp.get('prefState') || '').trim().slice(0, 60) || undefined,
          district: (sp.get('prefDistrict') || '').trim().slice(0, 60) || undefined,
          crops: prefCrops,
          interests: prefInterests,
          categories: prefCategories,
        },
      });

      sendJson(res, 200, feed);
      return true;
    }

    // 2. POST /api/news/refresh — Manual live feed refresh
    if (pathname === '/api/news/refresh' && req.method === 'POST') {
      const result = await refreshLiveNewsFeed(true);
      sendJson(res, 200, {
        success: true,
        ...result,
      });
      return true;
    }

    // 3. GET /api/news/sources — Configured sources & fetch logs
    if (pathname === '/api/news/sources' && req.method === 'GET') {
      sendJson(res, 200, {
        success: true,
        ...getNewsSourcesAndLogs(),
      });
      return true;
    }

    // 4. GET /api/news/categories — 10 category definitions & Karnataka districts
    if (pathname === '/api/news/categories' && req.method === 'GET') {
      sendJson(res, 200, {
        success: true,
        categories: NEWS_CATEGORIES,
        karnatakaDistricts: KARNATAKA_DISTRICTS,
      });
      return true;
    }

    // 5. POST /api/news/explain — KRISHI NEWS AI ("Explain with Krishi AI")
    if (pathname === '/api/news/explain' && req.method === 'POST') {
      if (!process.env.GEMINI_API_KEY) {
        sendJson(res, 503, {
          error: 'GEMINI_API_KEY is not configured on the server. Krishi News AI is temporarily unavailable.',
        });
        return true;
      }

      const body = await parseJsonBody(req);
      const articleId = typeof body.articleId === 'string' ? body.articleId.trim() : '';
      const language = typeof body.language === 'string' ? body.language.trim() : 'en';

      // Prefer authoritative cached article by ID; fall back to validated submitted fields from a bookmarked article
      const cached = articleId ? getNewsArticleById(articleId) : undefined;
      const articlePayload = cached
        ? cached
        : body.article && typeof body.article.title === 'string' && typeof body.article.canonicalUrl === 'string'
        ? {
            id: articleId || `saved_${Date.now()}`,
            title: String(body.article.title).slice(0, 320),
            summary: String(body.article.summary || '').slice(0, 1200),
            canonicalUrl: String(body.article.canonicalUrl).slice(0, 1000),
            sourceName: String(body.article.sourceName || 'Verified Agricultural Source').slice(0, 120),
            sourceAuthorityLabel: String(body.article.sourceAuthorityLabel || 'Verified Publisher').slice(0, 80),
            publishedAt: String(body.article.publishedAt || new Date().toISOString()),
            location: String(body.article.location || 'India').slice(0, 100),
            category: (VALID_CATEGORY_IDS.has(body.article.category)
              ? body.article.category
              : 'indian-agriculture') as NewsCategoryId,
            policyStatus: (['proposed', 'announced', 'implemented', 'general'].includes(body.article.policyStatus)
              ? body.article.policyStatus
              : 'general') as 'proposed' | 'announced' | 'implemented' | 'general',
            cropsMentioned: Array.isArray(body.article.cropsMentioned)
              ? body.article.cropsMentioned.map(String).slice(0, 8)
              : [],
            schemesMentioned: Array.isArray(body.article.schemesMentioned)
              ? body.article.schemesMentioned.map(String).slice(0, 6)
              : [],
          }
        : null;

      if (!articlePayload) {
        sendJson(res, 400, {
          error: 'A valid articleId or article metadata is required for Krishi News AI explanation.',
        });
        return true;
      }

      const explanation = await explainNewsArticleWithGemini({
        article: articlePayload,
        language,
      });

      sendJson(res, 200, {
        success: true,
        explanation,
      });
      return true;
    }

    // 6. POST /api/news/translate — 23-language AI News Translation
    if (pathname === '/api/news/translate' && req.method === 'POST') {
      if (!process.env.GEMINI_API_KEY) {
        sendJson(res, 503, {
          error: 'GEMINI_API_KEY is not configured on the server. News translation is unavailable.',
        });
        return true;
      }

      const body = await parseJsonBody(req);
      const targetLanguage = typeof body.targetLanguage === 'string' ? body.targetLanguage.trim() : 'en';
      const items = Array.isArray(body.articles) ? body.articles : [];

      const sanitized = items
        .slice(0, 12)
        .filter((it: any) => it && typeof it.id === 'string' && typeof it.title === 'string')
        .map((it: any) => ({
          id: String(it.id).slice(0, 120),
          title: String(it.title).slice(0, 320),
          summary: String(it.summary || '').slice(0, 800),
        }));

      if (sanitized.length === 0) {
        sendJson(res, 400, { error: 'At least one article item is required for translation.' });
        return true;
      }

      const result = await translateNewsArticlesWithGemini({
        articles: sanitized,
        targetLanguage,
      });

      sendJson(res, 200, {
        success: true,
        ...result,
      });
      return true;
    }
  } catch (err: any) {
    console.error('[News Router Error]:', err?.message || err);
    sendJson(res, 500, {
      success: false,
      error: err?.message || 'Agricultural news service encountered an error.',
    });
    return true;
  }

  return false;
}
