/**
 * KRISHI RAKSHAK 2.0 — Agriculture News Intelligence Platform
 * Shared domain types for live news aggregation, categorization,
 * personalization, Krishi News AI explanations, and 23-language translation.
 */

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

export interface NewsCategoryDefinition {
  id: NewsCategoryId;
  shortLabel: string;
  label: string;
  description: string;
  accentTone: string;
}

export interface NewsSourceConfig {
  id: string;
  name: string;
  publisherDomain: string;
  authority: NewsSourceAuthority;
  authorityLabel: string;
  feedUrl: string;
  region: 'India' | 'Karnataka' | 'Global';
  defaultCategory: NewsCategoryId;
  language: string;
  /** When true, only articles matching agricultural keywords are retained (used for general regional feeds like The Hindu Karnataka) */
  requireAgriFilter?: boolean;
  enabled: boolean;
}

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
  publishedAt: string; // ISO 8601
  retrievedAt: string; // ISO 8601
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

export interface NewsPersonalizationPrefs {
  state?: string;
  district?: string;
  crops?: string[];
  interests?: string[];
  categories?: NewsCategoryId[];
}

export interface NewsQueryParams {
  q?: string;
  category?: NewsCategoryId | 'all';
  state?: string;
  district?: string;
  sourceId?: string;
  timeframe?: 'today' | '7d' | '30d' | 'all';
  sort?: 'latest' | 'relevant' | 'category' | 'location';
  breakingOnly?: boolean;
  page?: number;
  limit?: number;
  prefs?: NewsPersonalizationPrefs;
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

export const NEWS_CATEGORIES: NewsCategoryDefinition[] = [
  {
    id: 'indian-agriculture',
    shortLabel: 'India',
    label: 'Indian Agriculture News',
    description: 'National crop production, farmer welfare, agri-exports, rural infrastructure & trade policy.',
    accentTone: 'emerald',
  },
  {
    id: 'karnataka-agriculture',
    shortLabel: 'Karnataka',
    label: 'Karnataka Agriculture News',
    description: 'Karnataka district farming, Raitha updates, APMC yards, irrigation & state horticulture.',
    accentTone: 'forest',
  },
  {
    id: 'international-agriculture',
    shortLabel: 'Global',
    label: 'International Agriculture News',
    description: 'Global food security, UN FAO updates, world commodity trade & international innovations.',
    accentTone: 'slate',
  },
  {
    id: 'mandi-markets',
    shortLabel: 'Markets',
    label: 'Mandi & Market News',
    description: 'APMC arrivals, crop prices, e-NAM, AGMARKNET trends, exports & demand-supply updates.',
    accentTone: 'amber',
  },
  {
    id: 'government-policy',
    shortLabel: 'Government',
    label: 'Government & Policy News',
    description: 'PM-KISAN, PMFBY, MSP announcements, subsidies, farm loans & central/state agri budgets.',
    accentTone: 'teal',
  },
  {
    id: 'weather-climate',
    shortLabel: 'Weather',
    label: 'Weather & Climate News',
    description: 'IMD monsoon forecasts, rainfall alerts, drought/flood warnings, heatwaves & climate advisories.',
    accentTone: 'sky',
  },
  {
    id: 'agritech',
    shortLabel: 'Technology',
    label: 'Agricultural Technology News',
    description: 'Agri-AI, farm drones, robotics, IoT irrigation, satellite monitoring & digital agriculture.',
    accentTone: 'indigo',
  },
  {
    id: 'research-innovation',
    shortLabel: 'Research',
    label: 'Research & Innovation',
    description: 'ICAR & university breakthroughs, pest-resistant seeds, new varieties, soil & bio-fertilizers.',
    accentTone: 'violet',
  },
  {
    id: 'horticulture-allied',
    shortLabel: 'Horticulture',
    label: 'Horticulture & Allied Agriculture',
    description: 'Fruits, vegetables, floriculture, dairy, poultry, fisheries, sericulture & plantations.',
    accentTone: 'lime',
  },
  {
    id: 'organic-sustainable',
    shortLabel: 'Organic',
    label: 'Organic & Sustainable Farming',
    description: 'Natural farming, soil & water conservation, composting, IPM & regenerative practices.',
    accentTone: 'green',
  },
];

export const KARNATAKA_DISTRICTS: string[] = [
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
