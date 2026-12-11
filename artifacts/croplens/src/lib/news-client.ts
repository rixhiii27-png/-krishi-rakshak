import type { AppLanguage } from './i18n';

export type NewsCategoryId =
  | 'indian-agriculture'
  | 'karnataka-agriculture'
  | 'international-agriculture'
  | 'mandi-markets'
  | 'government-policy'
  | 'weather-climate'
  | 'agritech'
  | 'research-innovation'
  | 'horticulture-allied'
  | 'organic-sustainable';

export type NewsPolicyStatus = 'proposed' | 'announced' | 'implemented' | 'general';

export type NewsSourceAuthority =
  | 'government'
  | 'international_org'
  | 'meteorological'
  | 'research_university'
  | 'agri_publisher'
  | 'national_press';

export interface NewsArticle {
  id: string;
  canonicalUrl: string;
  title: string;
  summary: string;
  imageUrl: string | null;
  category: NewsCategoryId;
  secondaryCategories: NewsCategoryId[];
  sourceId: string;
  sourceName: string;
  sourceAuthority: NewsSourceAuthority;
  sourceAuthorityLabel: string;
  publishedAt: string;
  retrievedAt: string;
  language: string;
  location: string;
  state: string | null;
  district: string | null;
  regionScope: 'Karnataka' | 'India' | 'Global';
  cropsMentioned: string[];
  schemesMentioned: string[];
  policyStatus: NewsPolicyStatus;
  isBreaking: boolean;
  breakingReason?: string;
  status: 'active';
  relevanceScore?: number;
  matchReasons?: string[];
}

export interface NewsFetchLog {
  sourceId: string;
  sourceName: string;
  authority: NewsSourceAuthority;
  status: 'ok' | 'partial' | 'error';
  fetchedCount: number;
  retainedCount: number;
  durationMs: number;
  fetchedAt: string;
  error?: string;
}

export interface NewsFeedResponse {
  success: boolean;
  articles: NewsArticle[];
  breakingNews: NewsArticle[];
  karnatakaHighlights: NewsArticle[];
  marketHighlights: NewsArticle[];
  recommendedArticles: NewsArticle[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
  categoryCounts: Record<string, number>;
  availableSources: Array<{
    id: string;
    name: string;
    authority: NewsSourceAuthority;
    authorityLabel: string;
    region: string;
    articleCount: number;
  }>;
  lastSuccessfulRefresh: string | null;
  nextScheduledRefresh: string | null;
  isLiveData: boolean;
  activeSourceCount: number;
  totalSourceCount: number;
  fetchWarnings: string[];
}

export interface NewsAiExplanation {
  articleId: string;
  simpleHeadline: string;
  easySummary: string;
  mainDevelopment: string;
  whoIsAffected: string;
  potentialImpactOnFarmers: string;
  relevantCropsAndRegions: string[];
  importantDates: string[];
  confirmedFacts: string[];
  uncertainOrSpeculative: string[];
  policyClarityNote: string;
  articleDateNote: string;
  originalSourceName: string;
  originalSourceUrl: string;
  language: string;
  modelUsed: string;
  generatedAt: string;
}

export interface NewsArticleTranslation {
  articleId: string;
  language: string;
  title: string;
  summary: string;
  cached: boolean;
}

export interface NewsPersonalizationPrefs {
  state: string;
  district: string;
  crops: string[];
  interests: string[];
  categories: NewsCategoryId[];
  notificationsEnabled: boolean;
  subscribedCategories: NewsCategoryId[];
}

export const NEWS_CATEGORY_LIST: Array<{
  id: 'all' | NewsCategoryId;
  shortLabel: string;
  fullLabel: string;
}> = [
  { id: 'all', shortLabel: 'All News', fullLabel: 'All Agriculture News' },
  { id: 'indian-agriculture', shortLabel: 'India', fullLabel: 'Indian Agriculture' },
  { id: 'karnataka-agriculture', shortLabel: 'Karnataka', fullLabel: 'Karnataka Agriculture' },
  { id: 'international-agriculture', shortLabel: 'Global', fullLabel: 'International Agriculture' },
  { id: 'mandi-markets', shortLabel: 'Markets', fullLabel: 'Mandi & Market News' },
  { id: 'government-policy', shortLabel: 'Government', fullLabel: 'Government & Policy' },
  { id: 'weather-climate', shortLabel: 'Weather', fullLabel: 'Weather & Climate' },
  { id: 'agritech', shortLabel: 'Technology', fullLabel: 'Agricultural Technology' },
  { id: 'research-innovation', shortLabel: 'Research', fullLabel: 'Research & Innovation' },
  { id: 'horticulture-allied', shortLabel: 'Horticulture', fullLabel: 'Horticulture & Allied' },
  { id: 'organic-sustainable', shortLabel: 'Organic', fullLabel: 'Organic & Sustainable' },
];

export const NEWS_CATEGORY_LOCALIZATIONS: Record<
  'all' | NewsCategoryId,
  Partial<Record<AppLanguage, string>>
> = {
  all: { en: 'All News', hi: 'सभी समाचार', kn: 'ಎಲ್ಲಾ ಸುದ್ದಿಗಳು', ta: 'அனைத்து செய்திகள்', te: 'అన్ని వార్తలు', mr: 'सर्व बातम्या', bn: 'সব খবর', gu: 'બધા સમાચાર', ml: 'എല്ലാ വാർത്തകളും', pa: 'ਸਾਰੀਆਂ ਖ਼ਬਰਾਂ', or: 'ସମସ୍ତ ଖବର', ur: 'تمام خبریں' },
  'indian-agriculture': { en: 'India', hi: 'भारत कृषि', kn: 'ಭಾರತ ಕೃಷಿ', ta: 'இந்திய வேளாண்மை', te: 'భారత వ్యవసాయం', mr: 'भारतीय शेती', bn: 'ভারতীয় কৃষি', gu: 'ભારતીય કૃષિ', ml: 'ഇന്ത്യൻ കൃഷി', pa: 'ਭਾਰਤੀ ਖੇਤੀਬਾੜੀ', or: 'ଭାରତୀୟ କୃଷି', ur: 'ہندوستانی زراعت' },
  'karnataka-agriculture': { en: 'Karnataka', hi: 'कर्नाटक कृषि', kn: 'ಕರ್ನಾಟಕ ಕೃಷಿ', ta: 'கர்நாடகா', te: 'కర్ణాటక వ్యవసాయం', mr: 'कर्नाटक शेती', bn: 'কর্ণাটক কৃষি', gu: 'કર્ણાટક કૃષિ', ml: 'കർണാടക കൃഷി', pa: 'ਕਰਨਾਟਕ ਖੇਤੀਬਾੜੀ', or: 'କର୍ଣ୍ଣାଟକ କୃଷି', ur: 'کرناٹک زراعت' },
  'international-agriculture': { en: 'Global', hi: 'अंतर्राष्ट्रीय', kn: 'ಅಂತರರಾಷ್ಟ್ರೀಯ', ta: 'உலகளாவிய', te: 'అంతర్జాతీయ', mr: 'जागतिक शेती', bn: 'আন্তর্জাতিক', gu: 'વૈશ્વિક કૃષિ', ml: 'അന്താരാഷ്ട്രം', pa: 'ਅੰਤਰਰਾਸ਼ਟਰੀ', or: 'ଅନ୍ତର୍ଜାତୀୟ', ur: 'عالمی زراعت' },
  'mandi-markets': { en: 'Markets', hi: 'मंडी व बाज़ार', kn: 'ಮಂಡಿ ಮತ್ತು ಮಾರುಕಟ್ಟೆ', ta: 'சந்தை விலை', te: 'మార్కెట్ వార్తలు', mr: 'बाजारभाव व मंडी', bn: 'মান্ডি ও বাজার', gu: 'મંડી અને બજાર', ml: 'വിപണി വാർത്തകൾ', pa: 'ਮੰਡੀ ਤੇ ਬਾਜ਼ਾਰ', or: 'ମଣ୍ଡି ଓ ବଜାର', ur: 'منڈی اور بازار' },
  'government-policy': { en: 'Government', hi: 'सरकारी योजनाएं', kn: 'ಸರ್ಕಾರಿ ನೀತಿಗಳು', ta: 'அரசு திட்டங்கள்', te: 'ప్రభుత్వ పథకాలు', mr: 'शासकीय योजना', bn: 'সরকারি নীতি', gu: 'સરકારી યોજનાઓ', ml: 'സർക്കാർ നയങ്ങൾ', pa: 'ਸਰਕਾਰੀ ਨੀਤੀਆਂ', or: 'ସରକାରୀ ଯୋଜନା', ur: 'سرکاری پالیسی' },
  'weather-climate': { en: 'Weather', hi: 'मौसम व जलवायु', kn: 'ಹವಾಮಾನ', ta: 'வானிலை', te: 'వాతావరణం', mr: 'हवामान', bn: 'আবহাওয়া', gu: 'હવામાન', ml: 'കാലാവസ്ഥ', pa: 'ਮੌਸਮ', or: 'ପାଣିପାଗ', ur: 'موسم اور آب و ہوا' },
  agritech: { en: 'Technology', hi: 'कृषि तकनीक', kn: 'ಕೃಷಿ ತಂತ್ರಜ್ಞಾನ', ta: 'வேளாண் தொழில்நுட்பம்', te: 'వ్యవసాయ సాంకేతికత', mr: 'कृषी तंत्रज्ञान', bn: 'কৃষি প্রযুক্তি', gu: 'કૃષિ ટેકનોલોજી', ml: 'കൃഷി സാങ്കേതികവിദ്യ', pa: 'ਖੇਤੀ ਤਕਨਾਲੋਜੀ', or: 'କୃଷି ପ୍ରଯୁକ୍ତି', ur: 'زرعی ٹیکنالوجی' },
  'research-innovation': { en: 'Research', hi: 'शोध व नवाचार', kn: 'ಸಂಶೋಧನೆ', ta: 'ஆராய்ச்சி', te: 'పరిశోధన', mr: 'संशोधन', bn: 'গবেষণা', gu: 'સંશોધન', ml: 'ഗവേഷണം', pa: 'ਖੋਜ ਤੇ ਨਵੀਨਤਾ', or: 'ଗବେଷଣା', ur: 'تحقیق و جدت' },
  'horticulture-allied': { en: 'Horticulture', hi: 'बागवानी व डेयरी', kn: 'ತೋಟಗಾರಿಕೆ ಮತ್ತು ಹೈನುಗಾರಿಕೆ', ta: 'தோட்டக்கலை', te: 'ఉద్యానవనం', mr: 'फलोत्पादन व दुग्ध', bn: 'উদ্যানপালন', gu: 'બાગાયત અને ડેરી', ml: 'ഹോർട്ടികൾച്ചർ', pa: 'ਬਾਗਬਾਨੀ', or: 'ଉଦ୍ୟାନ କୃଷି', ur: 'باغبانی اور ڈیری' },
  'organic-sustainable': { en: 'Organic', hi: 'जैविक खेती', kn: 'ಸಾವಯವ ಕೃಷಿ', ta: 'இயற்கை விவசாயம்', te: 'సేంద్రీయ వ్యవసాయం', mr: 'सेंद्रिय शेती', bn: 'জৈব চাষ', gu: 'સજીવ ખેતી', ml: 'ജൈവ കൃഷി', pa: 'ਜੈਵਿਕ ਖੇਤੀ', or: 'ଜୈବିକ ଚାଷ', ur: 'نامیاتی زراعت' },
};

export function getLocalizedNewsCategory(id: 'all' | NewsCategoryId, lang: AppLanguage): string {
  const entry = NEWS_CATEGORY_LOCALIZATIONS[id];
  if (entry && entry[lang]) return entry[lang]!;
  return NEWS_CATEGORY_LIST.find((c) => c.id === id)?.shortLabel || id;
}

export const KARNATAKA_DISTRICTS_LIST: string[] = [
  'Bengaluru Rural',
  'Bengaluru Urban',
  'Kolar',
  'Chikkaballapura',
  'Tumakuru',
  'Mandya',
  'Mysuru',
  'Hassan',
  'Ramanagara',
  'Chamarajanagar',
  'Kodagu',
  'Chikkamagaluru',
  'Shivamogga',
  'Davanagere',
  'Chitradurga',
  'Dharwad',
  'Belagavi',
  'Haveri',
  'Gadag',
  'Bagalkot',
  'Vijayapura',
  'Kalaburagi',
  'Raichur',
  'Ballari',
  'Vijayanagara',
  'Koppal',
  'Bidar',
  'Yadgir',
  'Dakshina Kannada',
  'Udupi',
  'Uttara Kannada',
];

export const INDIAN_STATES_LIST: string[] = [
  'All India',
  'Karnataka',
  'Maharashtra',
  'Tamil Nadu',
  'Andhra Pradesh',
  'Telangana',
  'Kerala',
  'Punjab',
  'Haryana',
  'Uttar Pradesh',
  'Madhya Pradesh',
  'Rajasthan',
  'Gujarat',
  'Bihar',
  'West Bengal',
  'Odisha',
  'Assam',
  'Chhattisgarh',
  'Jharkhand',
  'Himachal Pradesh',
  'Uttarakhand',
  'Goa',
];

export const POPULAR_FARMING_CROPS = [
  'Tomato',
  'Onion',
  'Rice / Paddy',
  'Ragi (Finger Millet)',
  'Arecanut',
  'Coffee',
  'Coconut',
  'Sugarcane',
  'Toor / Tur Dal',
  'Cotton',
  'Chilli',
  'Mango',
  'Banana',
  'Grapes',
  'Pomegranate',
  'Wheat',
  'Maize',
  'Groundnut',
  'Turmeric',
  'Black Pepper',
  'Dairy / Milk',
  'Silk / Sericulture',
];

export const FARMING_INTEREST_TOPICS = [
  'MSP & Procurement',
  'PM-KISAN & Subsidies',
  'Monsoon & IMD Alerts',
  'APMC Mandi Rates',
  'Drip Irrigation',
  'Agri Drones & AI',
  'Organic & Natural Farming',
  'Crop Insurance (PMFBY)',
  'Seed Varieties & ICAR',
  'Exports & Trade',
];

export interface FetchNewsFeedOptions {
  q?: string;
  category?: 'all' | NewsCategoryId;
  state?: string;
  district?: string;
  source?: string;
  timeframe?: 'today' | '7d' | '30d' | 'all';
  sort?: 'latest' | 'relevant' | 'category' | 'location';
  breakingOnly?: boolean;
  page?: number;
  limit?: number;
  prefs?: Partial<NewsPersonalizationPrefs>;
}

export async function fetchLiveNewsFeed(options: FetchNewsFeedOptions = {}): Promise<NewsFeedResponse> {
  const sp = new URLSearchParams();
  if (options.q) sp.set('q', options.q);
  if (options.category && options.category !== 'all') sp.set('category', options.category);
  if (options.state && options.state !== 'All India') sp.set('state', options.state);
  if (options.district && options.district !== 'All') sp.set('district', options.district);
  if (options.source && options.source !== 'all') sp.set('source', options.source);
  if (options.timeframe && options.timeframe !== 'all') sp.set('timeframe', options.timeframe);
  if (options.sort) sp.set('sort', options.sort);
  if (options.breakingOnly) sp.set('breakingOnly', 'true');
  if (options.page) sp.set('page', String(options.page));
  if (options.limit) sp.set('limit', String(options.limit));

  if (options.prefs?.state && options.prefs.state !== 'All India') {
    sp.set('prefState', options.prefs.state);
  }
  if (options.prefs?.district) {
    sp.set('prefDistrict', options.prefs.district);
  }
  if (options.prefs?.crops?.length) {
    sp.set('prefCrops', options.prefs.crops.join(','));
  }
  if (options.prefs?.interests?.length) {
    sp.set('prefInterests', options.prefs.interests.join(','));
  }
  if (options.prefs?.categories?.length) {
    sp.set('prefCategories', options.prefs.categories.join(','));
  }

  const res = await fetch(`/api/news?${sp.toString()}`);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Unable to load agricultural news feed.');
  }
  return data as NewsFeedResponse;
}

export async function triggerNewsRefresh(): Promise<{
  refreshed: boolean;
  totalArticles: number;
  lastSuccessfulRefresh: string | null;
  cooldownRemainingSec?: number;
}> {
  const res = await fetch('/api/news/refresh', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Refresh failed.');
  }
  return data;
}

export async function fetchNewsSourcesMeta(): Promise<{
  sources: Array<{
    id: string;
    name: string;
    authority: NewsSourceAuthority;
    authorityLabel: string;
    region: string;
    publisherDomain: string;
  }>;
  logs: NewsFetchLog[];
  lastSuccessfulRefresh: string | null;
  nextScheduledRefresh: string | null;
  cachedArticleCount: number;
}> {
  const res = await fetch('/api/news/sources');
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Could not fetch news sources.');
  return data;
}

export async function explainArticleWithKrishiAi(
  article: NewsArticle,
  language: AppLanguage,
): Promise<NewsAiExplanation> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 32_000);
  try {
    const res = await fetch('/api/news/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        articleId: article.id,
        language,
        article: {
          title: article.title,
          summary: article.summary,
          canonicalUrl: article.canonicalUrl,
          sourceName: article.sourceName,
          sourceAuthorityLabel: article.sourceAuthorityLabel,
          publishedAt: article.publishedAt,
          location: article.location,
          category: article.category,
          policyStatus: article.policyStatus,
          cropsMentioned: article.cropsMentioned,
          schemesMentioned: article.schemesMentioned,
        },
      }),
      signal: controller.signal,
    });
    const data = await res.json();
    if (!res.ok || !data?.explanation) {
      throw new Error(data?.error || 'Krishi News AI could not analyze this article right now.');
    }
    return data.explanation as NewsAiExplanation;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Krishi News AI timed out. Please try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function translateArticlesBatch(
  articles: Array<{ id: string; title: string; summary: string }>,
  targetLanguage: AppLanguage,
): Promise<NewsArticleTranslation[]> {
  if (targetLanguage === 'en' || articles.length === 0) {
    return articles.map((a) => ({
      articleId: a.id,
      language: 'en',
      title: a.title,
      summary: a.summary,
      cached: true,
    }));
  }

  const res = await fetch('/api/news/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      targetLanguage,
      articles: articles.slice(0, 12),
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || 'Article translation failed.');
  }
  return (data.translations || []) as NewsArticleTranslation[];
}

export function formatNewsTimestamp(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return '';
  const diffMs = Date.now() - ts;
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins >= 0 && diffMins < 60) {
    return diffMins <= 1 ? 'Just now' : `${diffMins}m ago`;
  }
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours >= 0 && diffHours < 24) {
    return `${diffHours}h ago`;
  }
  const date = new Date(ts);
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatExactDateTime(iso: string | null): string {
  if (!iso) return 'Not refreshed yet';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Not refreshed yet';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
