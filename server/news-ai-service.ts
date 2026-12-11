import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type {
  NewsAiExplanation,
  NewsArticle,
  NewsArticleTranslation,
} from './news-types.ts';
import { getNeonArticleTranslation, saveNeonArticleTranslation } from './neon-db.ts';
import { buildStrictMultilingualInstruction } from './language-utils.ts';

const NEWS_GEMINI_MODELS = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
const GEMINI_TIMEOUT_MS = 22_000;

const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  hi: 'Hindi (हिन्दी)',
  kn: 'Kannada (ಕನ್ನಡ)',
  ta: 'Tamil (தமிழ்)',
  te: 'Telugu (తెలుగు)',
  mr: 'Marathi (मराठी)',
  bn: 'Bengali (বাংলা)',
  gu: 'Gujarati (ગુજરાતી)',
  ml: 'Malayalam (മലയാളം)',
  pa: 'Punjabi (ਪੰਜਾਬੀ)',
  or: 'Odia (ଓଡ଼ିଆ)',
  as: 'Assamese (অসমীয়া)',
  ur: 'Urdu (اردو)',
  mai: 'Maithili (मैथिली)',
  sa: 'Sanskrit (संस्कृतम्)',
  kok: 'Konkani (कोंकणी)',
  ne: 'Nepali (नेपाली)',
  sd: 'Sindhi (سنڌي)',
  doi: 'Dogri (डोगरी)',
  mni: 'Manipuri (মৈতৈলোন্)',
  brx: 'Bodo (बड़ो)',
  sat: 'Santali (ᱥᱟᱱᱛᱟᱲᱤ)',
  ks: 'Kashmiri (کٲشُر)',
};

let aiClient: GoogleGenAI | null = null;
const explanationCache = new Map<string, NewsAiExplanation>();
const translationCache = new Map<string, { title: string; summary: string }>();

function getNewsGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

async function callWithTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function getLanguageDisplayName(code: string): string {
  return LANGUAGE_LABELS[code] || LANGUAGE_LABELS.en;
}

export async function explainNewsArticleWithGemini(params: {
  article: Pick<
    NewsArticle,
    | 'id'
    | 'title'
    | 'summary'
    | 'canonicalUrl'
    | 'sourceName'
    | 'sourceAuthorityLabel'
    | 'publishedAt'
    | 'location'
    | 'category'
    | 'policyStatus'
    | 'cropsMentioned'
    | 'schemesMentioned'
  >;
  language?: string;
}): Promise<NewsAiExplanation> {
  const lang = params.language && LANGUAGE_LABELS[params.language] ? params.language : 'en';
  const cacheKey = `${params.article.id}:${lang}`;
  const cached = explanationCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const ai = getNewsGeminiClient();
  const langName = getLanguageDisplayName(lang);
  const pubDateFormatted = new Date(params.article.publishedAt).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const prompt = `You are KRISHI NEWS AI inside KRISHI RAKSHAK 2.0, helping Indian farmers understand real agricultural news clearly and accurately.

STRICT GROUNDING RULES (NON-NEGOTIABLE):
1. Use ONLY the retrieved article details below. NEVER invent facts, figures, dates, subsidy amounts, or government scheme eligibility criteria that are not stated in the retrieved text.
2. Preserve the exact original meaning, numbers, dates, crop names, and official scheme names.
3. Clearly distinguish confirmed facts from proposals, projections, or uncertain/unconfirmed details.
4. Do NOT present an older article as brand new — explicitly reflect its publication date (${pubDateFormatted}) in articleDateNote.
5. ${buildStrictMultilingualInstruction(lang, 'agricultural news explanation')}

RETRIEVED ARTICLE DATA:
- Headline: ${params.article.title}
- Retrieved Summary: ${params.article.summary}
- Publisher: ${params.article.sourceName} (${params.article.sourceAuthorityLabel})
- Published Date: ${params.article.publishedAt} (${pubDateFormatted})
- Region / Location: ${params.article.location}
- Category: ${params.article.category}
- Policy Stage Indicator: ${params.article.policyStatus}
- Mentioned Crops: ${params.article.cropsMentioned.join(', ') || 'Not explicitly specified'}
- Mentioned Schemes: ${params.article.schemesMentioned.join(', ') || 'None explicitly mentioned'}
- Original URL: ${params.article.canonicalUrl}

Return strictly valid JSON matching the required schema.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      simpleHeadline: {
        type: Type.STRING,
        description: `Clear, plain-language farmer-friendly headline in ${langName}`,
      },
      easySummary: {
        type: Type.STRING,
        description: `2-3 concise sentences explaining the article in simple ${langName}`,
      },
      mainDevelopment: {
        type: Type.STRING,
        description: `Core factual development reported by the source in ${langName}`,
      },
      whoIsAffected: {
        type: Type.STRING,
        description: `Which farmers, crop growers, districts, or agri-stakeholders are affected, in ${langName}`,
      },
      potentialImpactOnFarmers: {
        type: Type.STRING,
        description: `Practical, honest potential impact on farmers without exaggerating or inventing benefits, in ${langName}`,
      },
      relevantCropsAndRegions: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'List of relevant crops and regions explicitly grounded in the article',
      },
      importantDates: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Important dates or deadlines explicitly present in the article (empty array if none mentioned beyond publication date)',
      },
      confirmedFacts: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: `2-4 confirmed factual points from the retrieved text in ${langName}`,
      },
      uncertainOrSpeculative: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: `Details that are proposed, projected, unconfirmed, or require checking the full original report/official portal, in ${langName}`,
      },
      policyClarityNote: {
        type: Type.STRING,
        description: `Clarifies whether this is a proposed idea, official announcement, implemented scheme, or general news report, in ${langName}`,
      },
      articleDateNote: {
        type: Type.STRING,
        description: `Short transparent note citing the exact publication date (${pubDateFormatted}) so old news is never mistaken as breaking, in ${langName}`,
      },
    },
    required: [
      'simpleHeadline',
      'easySummary',
      'mainDevelopment',
      'whoIsAffected',
      'potentialImpactOnFarmers',
      'relevantCropsAndRegions',
      'importantDates',
      'confirmedFacts',
      'uncertainOrSpeculative',
      'policyClarityNote',
      'articleDateNote',
    ],
  };

  let lastError: any = null;
  for (const model of NEWS_GEMINI_MODELS) {
    try {
      const response = await callWithTimeout(
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema,
            thinkingConfig:
              model === 'gemini-3.1-flash-lite'
                ? { thinkingLevel: ThinkingLevel.MINIMAL }
                : { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        GEMINI_TIMEOUT_MS,
        `Krishi News AI (${model})`,
      );

      const rawText = (response.text || '').trim();
      if (!rawText) throw new Error(`Empty response from ${model}`);
      const parsed = JSON.parse(rawText);

      const result: NewsAiExplanation = {
        articleId: params.article.id,
        simpleHeadline: String(parsed.simpleHeadline || params.article.title),
        easySummary: String(parsed.easySummary || ''),
        mainDevelopment: String(parsed.mainDevelopment || ''),
        whoIsAffected: String(parsed.whoIsAffected || ''),
        potentialImpactOnFarmers: String(parsed.potentialImpactOnFarmers || ''),
        relevantCropsAndRegions: Array.isArray(parsed.relevantCropsAndRegions)
          ? parsed.relevantCropsAndRegions.map(String).filter(Boolean).slice(0, 8)
          : [],
        importantDates: Array.isArray(parsed.importantDates)
          ? parsed.importantDates.map(String).filter(Boolean).slice(0, 6)
          : [],
        confirmedFacts: Array.isArray(parsed.confirmedFacts)
          ? parsed.confirmedFacts.map(String).filter(Boolean).slice(0, 5)
          : [],
        uncertainOrSpeculative: Array.isArray(parsed.uncertainOrSpeculative)
          ? parsed.uncertainOrSpeculative.map(String).filter(Boolean).slice(0, 4)
          : [],
        policyClarityNote: String(parsed.policyClarityNote || ''),
        articleDateNote: String(parsed.articleDateNote || `Published ${pubDateFormatted}`),
        originalSourceName: params.article.sourceName,
        originalSourceUrl: params.article.canonicalUrl,
        language: lang,
        modelUsed: model,
        generatedAt: new Date().toISOString(),
      };

      // Cap in-memory explanation cache to 200 items
      if (explanationCache.size >= 200) {
        const firstKey = explanationCache.keys().next().value;
        if (firstKey) explanationCache.delete(firstKey);
      }
      explanationCache.set(cacheKey, result);
      return result;
    } catch (err: any) {
      lastError = err;
      const msg = err?.message || String(err);
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        throw err;
      }
    }
  }

  throw lastError || new Error('Krishi News AI could not explain this article right now. Please try again.');
}

export async function translateNewsArticlesWithGemini(params: {
  articles: Array<{ id: string; title: string; summary: string }>;
  targetLanguage: string;
}): Promise<{
  language: string;
  translations: NewsArticleTranslation[];
  modelUsed: string | null;
}> {
  const lang = params.targetLanguage && LANGUAGE_LABELS[params.targetLanguage] ? params.targetLanguage : 'en';
  const batch = params.articles.slice(0, 12);

  if (lang === 'en') {
    return {
      language: 'en',
      translations: batch.map((a) => ({
        articleId: a.id,
        language: 'en',
        title: a.title,
        summary: a.summary,
        cached: true,
      })),
      modelUsed: null,
    };
  }

  const results: NewsArticleTranslation[] = [];
  const pending: Array<{ id: string; title: string; summary: string }> = [];

  for (const item of batch) {
    const cacheKey = `${item.id}:${lang}`;
    const memHit = translationCache.get(cacheKey);
    if (memHit) {
      results.push({
        articleId: item.id,
        language: lang,
        title: memHit.title,
        summary: memHit.summary,
        cached: true,
      });
      continue;
    }

    const dbHit = await getNeonArticleTranslation(item.id, lang);
    if (dbHit) {
      translationCache.set(cacheKey, dbHit);
      results.push({
        articleId: item.id,
        language: lang,
        title: dbHit.title,
        summary: dbHit.summary,
        cached: true,
      });
      continue;
    }

    pending.push(item);
  }

  if (pending.length === 0) {
    return { language: lang, translations: results, modelUsed: null };
  }

  const ai = getNewsGeminiClient();
  const langName = getLanguageDisplayName(lang);

  const prompt = `Translate the following agricultural news headlines and summaries accurately into natural, farmer-friendly ${langName}.

${buildStrictMultilingualInstruction(lang, 'agricultural news translation')}

RULES:
- Preserve ALL numbers, percentages, currency values (₹, Rs, USD), dates, crop names, district/state names, and official scheme names (PM-KISAN, PMFBY, MSP, e-NAM, AGMARKNET, ICAR, IMD, FAO, PIB).
- Do NOT add or invent any extra facts. Preserve the exact factual meaning.
- Return a JSON array matching the exact articleId of every item.

ARTICLES TO TRANSLATE:
${JSON.stringify(pending)}`;

  const responseSchema = {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        articleId: { type: Type.STRING },
        title: { type: Type.STRING },
        summary: { type: Type.STRING },
      },
      required: ['articleId', 'title', 'summary'],
    },
  };

  let lastError: any = null;
  for (const model of NEWS_GEMINI_MODELS) {
    try {
      const response = await callWithTimeout(
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema,
            thinkingConfig:
              model === 'gemini-3.1-flash-lite'
                ? { thinkingLevel: ThinkingLevel.MINIMAL }
                : { thinkingLevel: ThinkingLevel.LOW },
          },
        }),
        GEMINI_TIMEOUT_MS,
        `News Translation (${model})`,
      );

      const raw = (response.text || '').trim();
      if (!raw) throw new Error(`Empty translation output from ${model}`);
      const translatedList = JSON.parse(raw) as Array<{ articleId: string; title: string; summary: string }>;
      const translatedById = new Map(translatedList.map((t) => [String(t.articleId), t]));

      for (const orig of pending) {
        const match = translatedById.get(orig.id);
        const translatedTitle = match?.title?.trim() || orig.title;
        const translatedSummary = match?.summary?.trim() || orig.summary;
        const cacheKey = `${orig.id}:${lang}`;
        if (translationCache.size >= 1000) {
          const firstKey = translationCache.keys().next().value;
          if (firstKey) translationCache.delete(firstKey);
        }
        translationCache.set(cacheKey, { title: translatedTitle, summary: translatedSummary });
        void saveNeonArticleTranslation({
          articleId: orig.id,
          language: lang,
          title: translatedTitle,
          summary: translatedSummary,
        });
        results.push({
          articleId: orig.id,
          language: lang,
          title: translatedTitle,
          summary: translatedSummary,
          cached: false,
        });
      }

      return { language: lang, translations: results, modelUsed: model };
    } catch (err: any) {
      lastError = err;
      const msg = err?.message || String(err);
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        throw err;
      }
    }
  }

  throw lastError || new Error('News translation service is temporarily unavailable.');
}
