import crypto from 'node:crypto';
import {
  KARNATAKA_DISTRICTS,
  NEWS_CATEGORIES,
  type NewsArticle,
  type NewsCategoryId,
  type NewsFeedResponse,
  type NewsFetchLog,
  type NewsPersonalizationPrefs,
  type NewsPolicyStatus,
  type NewsQueryParams,
  type NewsSourceConfig,
} from './news-types.ts';
import { ALLOWED_FEED_HOSTS, NEWS_SOURCES } from './news-sources.ts';
import { logNeonNewsFetch, upsertNeonNewsArticles } from './neon-db.ts';

const REFRESH_TTL_MS = 15 * 60 * 1000; // 15-minute scheduled refresh
const MANUAL_REFRESH_COOLDOWN_MS = 20 * 1000; // 20s politeness cooldown for manual refresh
const PER_FEED_TIMEOUT_MS = 8500;
const MAX_STORED_ARTICLES = 320;
const BREAKING_MAX_AGE_MS = 48 * 60 * 60 * 1000; // Only recent (<48h) high-impact articles qualify

interface RawFeedItem {
  title: string;
  link: string;
  description: string;
  pubDate: string;
  imageUrl: string | null;
  publisherName?: string;
}

let cachedArticles: NewsArticle[] = [];
let fetchLogs: NewsFetchLog[] = [];
let lastSuccessfulRefresh: string | null = null;
let lastAttemptMs = 0;
let inFlightRefresh: Promise<void> | null = null;
let schedulerStarted = false;

// ---------------------------------------------------------------------------
// Safe URL validation & sanitization (blocks XSS / SSRF / non-HTTP schemes)
// ---------------------------------------------------------------------------
function isSafeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function canonicalizeArticleUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const trackingParams = [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_term',
      'utm_content',
      'fbclid',
      'gclid',
      'ref',
      'oc',
    ];
    for (const key of trackingParams) {
      u.searchParams.delete(key);
    }
    u.hash = '';
    return u.toString();
  } catch {
    return raw.trim();
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&rsquo;|&lsquo;/gi, "'")
    .replace(/&rdquo;|&ldquo;/gi, '"')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n < 65536 ? String.fromCharCode(n) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n < 65536 ? String.fromCharCode(n) : '';
    });
}

function stripHtmlTags(raw: string): string {
  const decoded = decodeHtmlEntities(raw);
  return decoded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagContent(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function extractImageUrlFromItem(block: string, descriptionHtml: string): string | null {
  // 1. <media:content ... url="..." />
  const mediaMatches = [
    ...block.matchAll(/<media:(?:content|thumbnail)[^>]+url=["']([^"']+)["'][^>]*>/gi),
    ...block.matchAll(/<enclosure[^>]+type=["']image\/[^"']+["'][^>]+url=["']([^"']+)["'][^>]*>/gi),
    ...block.matchAll(/<enclosure[^>]+url=["']([^"']+)["'][^>]+type=["']image\/[^"']+["'][^>]*>/gi),
  ];
  for (const m of mediaMatches) {
    const safe = isSafeHttpUrl(decodeHtmlEntities(m[1]));
    if (safe && !safe.includes('news.google.com') && !safe.includes('gstatic.com/images/branding')) {
      return safe;
    }
  }

  // 2. Authentic publisher <img> inside description HTML (excluding Google News tiny tracker pixels)
  const decodedDesc = decodeHtmlEntities(descriptionHtml);
  const imgMatch = decodedDesc.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (imgMatch) {
    const safe = isSafeHttpUrl(imgMatch[1]);
    if (safe && !safe.includes('news.google.com') && !safe.includes('lh3.googleusercontent.com/J6_coFbogxhRI9iM864NL_liGXvsQp2AupsKei7z0cNNfDvGUmWUy20nuUhkREQyrpY4bEeIBuc')) {
      return safe;
    }
  }

  return null;
}

function parseRssOrAtomXml(xml: string): RawFeedItem[] {
  const items: RawFeedItem[] = [];
  const itemMatches = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  const entryMatches = itemMatches.length > 0 ? [] : xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  const blocks = itemMatches.length > 0 ? itemMatches : entryMatches;

  for (const block of blocks.slice(0, 45)) {
    const rawTitle = extractTagContent(block, 'title');
    let title = stripHtmlTags(rawTitle);
    if (!title || title.length < 10) continue;

    // Extract link (RSS <link> or Atom <link href="...">)
    let rawLink = extractTagContent(block, 'link');
    if (!rawLink) {
      const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (hrefMatch) rawLink = hrefMatch[1];
    }
    const link = isSafeHttpUrl(decodeHtmlEntities(rawLink).trim());
    if (!link) continue;

    const rawDesc =
      extractTagContent(block, 'description') ||
      extractTagContent(block, 'summary') ||
      extractTagContent(block, 'content:encoded') ||
      '';

    const rawSource = extractTagContent(block, 'source');
    let publisherName = rawSource ? stripHtmlTags(rawSource) : undefined;

    // Google News RSS titles often end with " - Publisher Name"
    if (publisherName && title.endsWith(` - ${publisherName}`)) {
      title = title.slice(0, -(` - ${publisherName}`).length).trim();
    } else if (!publisherName && link.includes('news.google.com')) {
      const dashIdx = title.lastIndexOf(' - ');
      if (dashIdx > 25 && title.length - dashIdx < 50) {
        publisherName = title.slice(dashIdx + 3).trim();
        title = title.slice(0, dashIdx).trim();
      }
    }

    let summary = stripHtmlTags(rawDesc);
    // Clean Google News boilerplate where description simply repeats title + publisher
    if (summary && (summary.toLowerCase().startsWith(title.toLowerCase().slice(0, 35)) || summary.length < 24)) {
      summary = '';
    }
    if (summary.length > 360) {
      summary = `${summary.slice(0, 357).replace(/\s+\S*$/, '')}...`;
    }

    const pubDate =
      extractTagContent(block, 'pubDate') ||
      extractTagContent(block, 'published') ||
      extractTagContent(block, 'updated') ||
      extractTagContent(block, 'dc:date') ||
      '';

    const imageUrl = extractImageUrlFromItem(block, rawDesc);

    items.push({
      title,
      link,
      description: summary,
      pubDate: stripHtmlTags(pubDate),
      imageUrl,
      publisherName,
    });
  }

  return items;
}

// ---------------------------------------------------------------------------
// Domain Intelligence: Categorization, Location, Crops, Policy & Breaking Gate
// ---------------------------------------------------------------------------
const AGRI_RELEVANCE_REGEX =
  /\b(agri|agriculture|agricultural|farmer|farmers|farming|raitha|rythu|kisan|crop|crops|harvest|sowing|kharif|rabi|zaid|monsoon|rainfall|drought|irrigation|reservoir|dam water|canal|borewell|apmc|mandi|msp|minimum support price|pm-kisan|pmfby|fasal bima|horticulture|sericulture|silkworm|dairy|milk union|kmf|nandini|poultry|fisheries|livestock|arecanut|coffee|pepper|cardamom|coconut|sugarcane|paddy|rice|wheat|ragi|millet|maize|jowar|toor|tur dal|pulses|tomato|onion|potato|chilli|mango|banana|grapes|pomegranate|cotton|groundnut|soybean|oilseed|fertilizer|urea|pesticide|seed|icar|uas|soil health|organic farming|natural farming|agritech|drone|e-nam|agmarknet|food security|fao)\b/i;

const TRACKED_CROPS: Array<{ name: string; regex: RegExp }> = [
  { name: 'Tomato', regex: /\btomato(?:es)?\b/i },
  { name: 'Onion', regex: /\bonion(?:s)?\b/i },
  { name: 'Potato', regex: /\bpotato(?:es)?\b/i },
  { name: 'Rice / Paddy', regex: /\b(?:rice|paddy|basmati)\b/i },
  { name: 'Wheat', regex: /\bwheat\b/i },
  { name: 'Ragi (Finger Millet)', regex: /\b(?:ragi|finger millet)\b/i },
  { name: 'Millets', regex: /\b(?:millet|millets|jowar|bajra|siri dhanya|shree anna)\b/i },
  { name: 'Maize', regex: /\b(?:maize|corn)\b/i },
  { name: 'Toor / Tur Dal', regex: /\b(?:toor|tur dal|arhar|red gram|pigeon pea)\b/i },
  { name: 'Pulses', regex: /\b(?:pulses|chana|gram|moong|urad|lentil|masoor)\b/i },
  { name: 'Arecanut', regex: /\b(?:arecanut|areca nut|supari|adike)\b/i },
  { name: 'Coffee', regex: /\bcoffee\b/i },
  { name: 'Coconut', regex: /\b(?:coconut|copra)\b/i },
  { name: 'Sugarcane', regex: /\b(?:sugarcane|sugar mill|frp)\b/i },
  { name: 'Cotton', regex: /\bcotton\b/i },
  { name: 'Chilli', regex: /\b(?:chilli|chillies|byadagi)\b/i },
  { name: 'Turmeric', regex: /\bturmeric\b/i },
  { name: 'Black Pepper', regex: /\b(?:black pepper|pepper)\b/i },
  { name: 'Cardamom', regex: /\bcardamom\b/i },
  { name: 'Ginger', regex: /\bginger\b/i },
  { name: 'Groundnut', regex: /\b(?:groundnut|peanut)\b/i },
  { name: 'Soybean', regex: /\bsoybean|soya\b/i },
  { name: 'Mustard', regex: /\bmustard\b/i },
  { name: 'Mango', regex: /\bmango(?:es)?\b/i },
  { name: 'Banana', regex: /\bbanana(?:s)?\b/i },
  { name: 'Grapes', regex: /\bgrapes?\b/i },
  { name: 'Pomegranate', regex: /\bpomegranate\b/i },
  { name: 'Silk / Sericulture', regex: /\b(?:silk|cocoon|sericulture|mulberry)\b/i },
  { name: 'Dairy / Milk', regex: /\b(?:dairy|milk|cattle|livestock|nandini|amul)\b/i },
  { name: 'Tea', regex: /\btea (?:estate|garden|grower|export|auction|price)\b/i },
];

const TRACKED_SCHEMES: Array<{ name: string; regex: RegExp }> = [
  { name: 'PM-KISAN', regex: /\bpm[\s-]?kisan\b/i },
  { name: 'PMFBY (Crop Insurance)', regex: /\b(?:pmfby|fasal bima|crop insurance)\b/i },
  { name: 'MSP (Minimum Support Price)', regex: /\b(?:msp|minimum support price|frp)\b/i },
  { name: 'e-NAM', regex: /\be[\s-]?nam\b/i },
  { name: 'Kisan Credit Card (KCC)', regex: /\b(?:kisan credit card|kcc)\b/i },
  { name: 'PMKSY (Micro Irrigation)', regex: /\b(?:pmksy|krishi sinchayee|drip irrigation subsidy)\b/i },
  { name: 'Raitha Siri / Karnataka Schemes', regex: /\b(?:raitha|krishi bhagya|yeshasvini|bhoomi|fruits id)\b/i },
  { name: 'Natural Farming Mission', regex: /\b(?:nmf|national mission on natural farming|natural farming)\b/i },
];

const INDIAN_STATES = [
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
  'Jammu and Kashmir',
  'Goa',
  'Delhi',
];

const KARNATAKA_ALIASES: Array<{ canonical: string; regex: RegExp }> = [
  ...KARNATAKA_DISTRICTS.map((d) => ({
    canonical: d,
    regex: new RegExp(`\\b${d.replace(/\s+/g, '\\s+')}\\b`, 'i'),
  })),
  { canonical: 'Bengaluru Rural', regex: /\b(?:bangalore rural|devanahalli|doddaballapur|hoskote|nelamangala)\b/i },
  { canonical: 'Bengaluru Urban', regex: /\b(?:bengaluru|bangalore|yeshwanthpur apmc|kr market)\b/i },
  { canonical: 'Mysuru', regex: /\bmysore\b/i },
  { canonical: 'Belagavi', regex: /\bbelgaum\b/i },
  { canonical: 'Shivamogga', regex: /\bshimoga\b/i },
  { canonical: 'Tumakuru', regex: /\btumkur\b/i },
  { canonical: 'Kalaburagi', regex: /\bgulbarga\b/i },
  { canonical: 'Vijayapura', regex: /\bbijapur\b/i },
  { canonical: 'Ballari', regex: /\bbellary\b/i },
  { canonical: 'Dakshina Kannada', regex: /\b(?:mangaluru|mangalore|puttur)\b/i },
  { canonical: 'Dharwad', regex: /\b(?:hubballi|hubli|dharwad)\b/i },
  { canonical: 'Haveri', regex: /\b(?:byadagi|haveri)\b/i },
  { canonical: 'Chikkamagaluru', regex: /\bchikmagalur\b/i },
  { canonical: 'Kodagu', regex: /\bcoorg\b/i },
];

function detectLocation(
  text: string,
  source: NewsSourceConfig,
): { location: string; state: string | null; district: string | null; regionScope: 'Karnataka' | 'India' | 'Global' } {
  // 1. Check Karnataka districts first (priority)
  for (const alias of KARNATAKA_ALIASES) {
    if (alias.regex.test(text)) {
      return {
        location: `${alias.canonical}, Karnataka`,
        state: 'Karnataka',
        district: alias.canonical,
        regionScope: 'Karnataka',
      };
    }
  }
  if (/\b(?:karnataka|malnad|kalyana karnataka|old mysuru|cauvery basin|tungabhadra|krishna basin|raitha)\b/i.test(text)) {
    return {
      location: 'Karnataka, India',
      state: 'Karnataka',
      district: null,
      regionScope: 'Karnataka',
    };
  }

  // 2. Check other Indian states
  for (const state of INDIAN_STATES) {
    if (new RegExp(`\\b${state}\\b`, 'i').test(text)) {
      return {
        location: `${state}, India`,
        state,
        district: null,
        regionScope: state === 'Karnataka' ? 'Karnataka' : 'India',
      };
    }
  }

  // 3. Global vs India fallback
  if (
    source.region === 'Global' &&
    !/\b(india|indian|new delhi|icar|pib|nabard|apmc|mandi|kisan|kharif|rabi)\b/i.test(text)
  ) {
    return {
      location: 'International / Global',
      state: null,
      district: null,
      regionScope: 'Global',
    };
  }

  if (source.region === 'Karnataka') {
    return {
      location: 'Karnataka, India',
      state: 'Karnataka',
      district: null,
      regionScope: 'Karnataka',
    };
  }

  return {
    location: 'India (National)',
    state: null,
    district: null,
    regionScope: 'India',
  };
}

function classifyCategories(
  text: string,
  source: NewsSourceConfig,
  regionScope: 'Karnataka' | 'India' | 'Global',
): { primary: NewsCategoryId; secondary: NewsCategoryId[] } {
  const scores: Record<NewsCategoryId, number> = {
    'indian-agriculture': 0,
    'karnataka-agriculture': 0,
    'international-agriculture': 0,
    'mandi-markets': 0,
    'government-policy': 0,
    'weather-climate': 0,
    agritech: 0,
    'research-innovation': 0,
    'horticulture-allied': 0,
    'organic-sustainable': 0,
  };

  // Baseline weight from source adapter
  scores[source.defaultCategory] += 2;

  if (regionScope === 'Karnataka') scores['karnataka-agriculture'] += 5;
  if (regionScope === 'Global') scores['international-agriculture'] += 5;
  if (regionScope === 'India') scores['indian-agriculture'] += 1;

  if (/\b(mandi|apmc|price|prices|rates|quintal|wholesale|e-nam|agmarknet|export|import|arrival|arrivals|commodity|futures|procurement price|onion price|tomato price|trade)\b/i.test(text)) {
    scores['mandi-markets'] += 4;
  }
  if (/\b(pm-kisan|pmfby|fasal bima|msp|minimum support price|subsidy|subsidies|ministry of agriculture|cabinet|budget|policy|scheme|schemes|loan waiver|kisan credit|pib|government|centre|state govt|welfare|compensation)\b/i.test(text)) {
    scores['government-policy'] += 4;
  }
  if (/\b(imd|monsoon|rainfall|rain|rains|drought|flood|floods|heatwave|cyclone|hailstorm|el nino|la nina|weather|climate|reservoir|water level|temperature)\b/i.test(text)) {
    scores['weather-climate'] += 5;
  }
  if (/\b(agritech|agri-tech|artificial intelligence|\bai\b|drone|drones|robotics|robot|iot|smart irrigation|satellite|precision farming|autonomous|tractor automation|digital agriculture|sensor|startup)\b/i.test(text)) {
    scores.agritech += 5;
  }
  if (/\b(icar|research|scientist|scientists|university|uas|new variety|seed variety|pest-resistant|drought-tolerant|biotechnology|genome|soil research|bio-fertilizer|nano urea|breakthrough|innovation|trial)\b/i.test(text)) {
    scores['research-innovation'] += 4;
  }
  if (/\b(horticulture|fruit|fruits|vegetable|vegetables|floriculture|flower|dairy|milk|poultry|fisheries|aquaculture|livestock|animal husbandry|sericulture|silkworm|cocoon|plantation|coffee|arecanut|coconut|mango|banana|grapes|pomegranate)\b/i.test(text)) {
    scores['horticulture-allied'] += 4;
  }
  if (/\b(organic|natural farming|zero budget|soil conservation|water conservation|sustainable|compost|vermicompost|biochar|integrated pest management|ipm|regenerative|agroforestry|world soil day)\b/i.test(text)) {
    scores['organic-sustainable'] += 5;
  }
  if (/\b(fao|global|world food|usda|international|europe|africa|brazil|china|global grain|worldwide|united nations|wfp)\b/i.test(text)) {
    scores['international-agriculture'] += 4;
  }

  const ranked = (Object.entries(scores) as Array<[NewsCategoryId, number]>)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);

  const primary = ranked[0]?.[0] || source.defaultCategory;
  const secondary = ranked
    .slice(1)
    .filter(([, score]) => score >= 4)
    .map(([cat]) => cat)
    .slice(0, 3);

  // Ensure Karnataka articles always also appear under Karnataka filter if regionScope === 'Karnataka'
  if (regionScope === 'Karnataka' && primary !== 'karnataka-agriculture' && !secondary.includes('karnataka-agriculture')) {
    secondary.unshift('karnataka-agriculture');
  }
  // Ensure national Indian agri articles also appear under Indian Agriculture filter
  if (regionScope === 'India' && primary !== 'indian-agriculture' && !secondary.includes('indian-agriculture')) {
    secondary.push('indian-agriculture');
  }

  return { primary, secondary };
}

function classifyPolicyStatus(text: string, primary: NewsCategoryId, secondary: NewsCategoryId[]): NewsPolicyStatus {
  const isPolicyArticle = primary === 'government-policy' || secondary.includes('government-policy');
  if (!isPolicyArticle) return 'general';

  if (/\b(implemented|launched|rolled out|disbursed|credited|released instalment|operational|underway|in force|started procurement|live on)\b/i.test(text)) {
    return 'implemented';
  }
  if (/\b(announced|approved|cleared by cabinet|hiked msp|notified|declared|sanctioned|unveiled|cabinet approves)\b/i.test(text)) {
    return 'announced';
  }
  if (/\b(proposed|proposal|draft|plans to|considering|likely to|mulls|recommended|panel suggests|seeks|demand for)\b/i.test(text)) {
    return 'proposed';
  }
  return 'announced';
}

function evaluateBreakingNews(
  title: string,
  summary: string,
  publishedIso: string,
  source: NewsSourceConfig,
): { isBreaking: boolean; reason?: string } {
  const publishedMs = Date.parse(publishedIso);
  if (!Number.isFinite(publishedMs)) return { isBreaking: false };
  const ageMs = Date.now() - publishedMs;
  if (ageMs < -6 * 3600 * 1000 || ageMs > BREAKING_MAX_AGE_MS) {
    return { isBreaking: false };
  }

  const text = `${title} ${summary}`;
  const isHighAuthority =
    source.authority === 'government' ||
    source.authority === 'meteorological' ||
    source.authority === 'international_org' ||
    source.authority === 'national_press';

  if (!isHighAuthority) return { isBreaking: false };

  if (/\b(red alert|orange alert|cyclone|severe flood|flash flood|drought declared|extreme heatwave|imd issues warning)\b/i.test(text)) {
    return { isBreaking: true, reason: 'Official Weather Alert' };
  }
  if (/\b(cabinet approves|msp hike|minimum support price|pm-kisan instalment|pm-kisan release|export ban|lifted ban|duty cut|crop insurance payout|relief package|compensation announced)\b/i.test(text)) {
    return { isBreaking: true, reason: 'Major Policy / MSP Update' };
  }
  if (/\b(emergency|locust|disease outbreak|bird flu|lumpy skin|crop damage compensation|price crash|record surge)\b/i.test(text)) {
    return { isBreaking: true, reason: 'Urgent Agricultural Update' };
  }

  return { isBreaking: false };
}

function normalizeTitleFingerprint(title: string): Set<string> {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'after', 'says', 'amid'].includes(w));
  return new Set(words);
}

function isNearDuplicateTitle(a: Set<string>, b: Set<string>): boolean {
  if (a.size < 3 || b.size < 3) return false;
  let overlap = 0;
  for (const w of a) {
    if (b.has(w)) overlap++;
  }
  const union = a.size + b.size - overlap;
  return union > 0 && overlap / union >= 0.72;
}

function buildArticleId(canonicalUrl: string): string {
  const hash = crypto.createHash('sha1').update(canonicalUrl).digest('hex').slice(0, 16);
  return `news_${hash}`;
}

async function fetchSingleSource(source: NewsSourceConfig): Promise<{ articles: NewsArticle[]; log: NewsFetchLog }> {
  const start = Date.now();
  const fetchedAt = new Date().toISOString();

  // SSRF / allowlist defense on configured feed URL
  const safeFeedUrl = isSafeHttpUrl(source.feedUrl);
  if (!safeFeedUrl || !ALLOWED_FEED_HOSTS.has(new URL(safeFeedUrl).hostname.toLowerCase())) {
    return {
      articles: [],
      log: {
        sourceId: source.id,
        sourceName: source.name,
        authority: source.authority,
        status: 'error',
        fetchedCount: 0,
        retainedCount: 0,
        durationMs: Date.now() - start,
        fetchedAt,
        error: 'Feed URL failed allowlist validation',
      },
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PER_FEED_TIMEOUT_MS);

  try {
    const response = await fetch(safeFeedUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'KrishiRakshakNewsAggregator/2.0 (+https://krishirakshak.in)',
        Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${source.name}`);
    }

    const xml = await response.text();
    const rawItems = parseRssOrAtomXml(xml);
    const articles: NewsArticle[] = [];

    for (const item of rawItems) {
      const combinedText = `${item.title} ${item.description}`;

      if (source.requireAgriFilter && !AGRI_RELEVANCE_REGEX.test(combinedText)) {
        continue;
      }

      const canonicalUrl = canonicalizeArticleUrl(item.link);
      const parsedDate = item.pubDate ? new Date(item.pubDate) : null;
      const validDate = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;
      if (!validDate) continue; // Strict: require valid publication date

      const publishedAt = validDate.toISOString();
      const loc = detectLocation(combinedText, source);
      const { primary, secondary } = classifyCategories(combinedText, source, loc.regionScope);
      const cropsMentioned = TRACKED_CROPS.filter((c) => c.regex.test(combinedText)).map((c) => c.name);
      const schemesMentioned = TRACKED_SCHEMES.filter((s) => s.regex.test(combinedText)).map((s) => s.name);
      const policyStatus = classifyPolicyStatus(combinedText, primary, secondary);
      const breaking = evaluateBreakingNews(item.title, item.description, publishedAt, source);

      const resolvedSourceName = item.publisherName
        ? `${item.publisherName}`
        : source.name;

      // Provide a clear, non-fabricated summary if RSS description was empty
      const cleanSummary =
        item.description ||
        `Published by ${resolvedSourceName} covering ${NEWS_CATEGORIES.find((c) => c.id === primary)?.label || 'agriculture'} (${loc.location}). Open the original report or tap Explain with Krishi AI for a plain-language breakdown.`;

      articles.push({
        id: buildArticleId(canonicalUrl),
        canonicalUrl,
        title: item.title,
        summary: cleanSummary,
        imageUrl: item.imageUrl,
        category: primary,
        secondaryCategories: secondary,
        sourceId: source.id,
        sourceName: resolvedSourceName,
        sourceAuthority: source.authority,
        sourceAuthorityLabel: source.authorityLabel,
        publishedAt,
        retrievedAt: fetchedAt,
        language: source.language,
        location: loc.location,
        state: loc.state,
        district: loc.district,
        regionScope: loc.regionScope,
        cropsMentioned,
        schemesMentioned,
        policyStatus,
        isBreaking: breaking.isBreaking,
        breakingReason: breaking.reason,
        status: 'active',
      });
    }

    const log: NewsFetchLog = {
      sourceId: source.id,
      sourceName: source.name,
      authority: source.authority,
      status: articles.length > 0 ? 'ok' : 'partial',
      fetchedCount: rawItems.length,
      retainedCount: articles.length,
      durationMs: Date.now() - start,
      fetchedAt,
    };

    return { articles, log };
  } catch (err: any) {
    return {
      articles: [],
      log: {
        sourceId: source.id,
        sourceName: source.name,
        authority: source.authority,
        status: 'error',
        fetchedCount: 0,
        retainedCount: 0,
        durationMs: Date.now() - start,
        fetchedAt,
        error: err?.name === 'AbortError' ? 'Feed request timed out' : err?.message || 'Fetch error',
      },
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function refreshLiveNewsFeed(force = false): Promise<{
  refreshed: boolean;
  totalArticles: number;
  lastSuccessfulRefresh: string | null;
  logs: NewsFetchLog[];
  cooldownRemainingSec?: number;
}> {
  const now = Date.now();
  if (!force && cachedArticles.length > 0 && lastSuccessfulRefresh) {
    const age = now - Date.parse(lastSuccessfulRefresh);
    if (age < REFRESH_TTL_MS) {
      return {
        refreshed: false,
        totalArticles: cachedArticles.length,
        lastSuccessfulRefresh,
        logs: fetchLogs,
      };
    }
  }

  if (force && lastAttemptMs > 0 && now - lastAttemptMs < MANUAL_REFRESH_COOLDOWN_MS && cachedArticles.length > 0) {
    return {
      refreshed: false,
      totalArticles: cachedArticles.length,
      lastSuccessfulRefresh,
      logs: fetchLogs,
      cooldownRemainingSec: Math.ceil((MANUAL_REFRESH_COOLDOWN_MS - (now - lastAttemptMs)) / 1000),
    };
  }

  if (inFlightRefresh) {
    await inFlightRefresh;
    return {
      refreshed: true,
      totalArticles: cachedArticles.length,
      lastSuccessfulRefresh,
      logs: fetchLogs,
    };
  }

  lastAttemptMs = now;
  inFlightRefresh = (async () => {
    const activeSources = NEWS_SOURCES.filter((s) => s.enabled);
    const results = await Promise.all(activeSources.map((src) => fetchSingleSource(src)));

    const newLogs: NewsFetchLog[] = results.map((r) => r.log);
    const rawCombined: NewsArticle[] = results.flatMap((r) => r.articles);

    // Sort newest first before deduplication so fresher/richer entries win
    // Prioritize entries with publisher images & higher authority when near-duplicates collide
    const authorityRank: Record<string, number> = {
      government: 6,
      meteorological: 5,
      international_org: 5,
      research_university: 4,
      national_press: 3,
      agri_publisher: 2,
    };

    rawCombined.sort((a, b) => {
      const timeDiff = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
      if (Math.abs(timeDiff) > 6 * 3600 * 1000) return timeDiff;
      const imgDiff = (b.imageUrl ? 1 : 0) - (a.imageUrl ? 1 : 0);
      if (imgDiff !== 0) return imgDiff;
      return (authorityRank[b.sourceAuthority] || 1) - (authorityRank[a.sourceAuthority] || 1);
    });

    const seenUrls = new Set<string>();
    const seenFingerprints: Set<string>[] = [];
    const deduped: NewsArticle[] = [];

    for (const article of rawCombined) {
      if (seenUrls.has(article.canonicalUrl)) continue;
      const fp = normalizeTitleFingerprint(article.title);
      if (seenFingerprints.some((existing) => isNearDuplicateTitle(fp, existing))) {
        continue;
      }
      seenUrls.add(article.canonicalUrl);
      seenFingerprints.push(fp);
      deduped.push(article);
      if (deduped.length >= MAX_STORED_ARTICLES) break;
    }

    // Final chronological sort
    deduped.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

    fetchLogs = newLogs;
    if (deduped.length > 0) {
      cachedArticles = deduped;
      lastSuccessfulRefresh = new Date().toISOString();

      // Best-effort async persistence to Neon PostgreSQL if configured
      void upsertNeonNewsArticles(deduped.slice(0, 80));
      void logNeonNewsFetch(newLogs);
    }
  })();

  try {
    await inFlightRefresh;
  } finally {
    inFlightRefresh = null;
  }

  return {
    refreshed: true,
    totalArticles: cachedArticles.length,
    lastSuccessfulRefresh,
    logs: fetchLogs,
  };
}

export function ensureNewsSchedulerStarted(): void {
  if (schedulerStarted) return;
  schedulerStarted = true;
  // Kick off background initial warmup without blocking server boot
  setTimeout(() => {
    void refreshLiveNewsFeed(false).catch((err) => {
      console.warn('[NewsScheduler] Initial warmup error:', err?.message);
    });
  }, 1500).unref();

  // Scheduled periodic refresh every 15 minutes
  setInterval(() => {
    void refreshLiveNewsFeed(false).catch((err) => {
      console.warn('[NewsScheduler] Periodic refresh error:', err?.message);
    });
  }, REFRESH_TTL_MS).unref();
}

function scoreArticleForPersonalization(
  article: NewsArticle,
  prefs?: NewsPersonalizationPrefs,
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];
  const searchable = `${article.title} ${article.summary} ${article.location} ${article.cropsMentioned.join(' ')} ${article.schemesMentioned.join(' ')}`.toLowerCase();

  // Recency boost (up to 30 pts)
  const ageHours = Math.max(0, (Date.now() - Date.parse(article.publishedAt)) / 3_600_000);
  score += Math.max(0, 30 - Math.min(30, ageHours * 0.25));

  // Source authority boost
  if (article.sourceAuthority === 'government' || article.sourceAuthority === 'meteorological') score += 8;
  else if (article.sourceAuthority === 'international_org' || article.sourceAuthority === 'research_university') score += 6;

  if (!prefs) {
    if (article.regionScope === 'Karnataka') score += 4;
    return { score: Math.round(score * 10) / 10, reasons };
  }

  if (prefs.district && prefs.district.trim()) {
    const dist = prefs.district.trim().toLowerCase();
    if (article.district?.toLowerCase() === dist || searchable.includes(dist)) {
      score += 40;
      reasons.push(`Matches ${prefs.district.trim()}`);
    }
  }

  if (prefs.state && prefs.state.trim() && prefs.state.toLowerCase() !== 'all india') {
    const st = prefs.state.trim().toLowerCase();
    if (article.state?.toLowerCase() === st || searchable.includes(st)) {
      score += 24;
      reasons.push(`Matches ${prefs.state.trim()}`);
    }
  }

  if (Array.isArray(prefs.crops)) {
    for (const crop of prefs.crops) {
      const c = crop.trim().toLowerCase();
      if (!c) continue;
      if (
        article.cropsMentioned.some((m) => m.toLowerCase().includes(c)) ||
        searchable.includes(c)
      ) {
        score += 32;
        reasons.push(`Crop: ${crop.trim()}`);
      }
    }
  }

  if (Array.isArray(prefs.categories) && prefs.categories.length > 0) {
    if (
      prefs.categories.includes(article.category) ||
      article.secondaryCategories.some((c) => prefs.categories!.includes(c))
    ) {
      score += 18;
      const catDef = NEWS_CATEGORIES.find((c) => c.id === article.category);
      if (catDef) reasons.push(`Topic: ${catDef.shortLabel}`);
    }
  }

  if (Array.isArray(prefs.interests)) {
    for (const interest of prefs.interests) {
      const term = interest.trim().toLowerCase();
      if (term && searchable.includes(term)) {
        score += 15;
        reasons.push(`Interest: ${interest.trim()}`);
      }
    }
  }

  return { score: Math.round(score * 10) / 10, reasons: Array.from(new Set(reasons)).slice(0, 3) };
}

export async function queryLiveNewsFeed(params: NewsQueryParams): Promise<NewsFeedResponse> {
  ensureNewsSchedulerStarted();

  // Ensure cache is populated on first request or stale TTL
  if (
    cachedArticles.length === 0 ||
    !lastSuccessfulRefresh ||
    Date.now() - Date.parse(lastSuccessfulRefresh) >= REFRESH_TTL_MS
  ) {
    await refreshLiveNewsFeed(false);
  }

  const allArticles = cachedArticles;

  // Compute category counts over full corpus
  const categoryCounts: Record<string, number> = { all: allArticles.length };
  for (const cat of NEWS_CATEGORIES) {
    categoryCounts[cat.id] = allArticles.filter(
      (a) => a.category === cat.id || a.secondaryCategories.includes(cat.id),
    ).length;
  }

  // Score every article for personalization
  const scoredAll = allArticles.map((article) => {
    const { score, reasons } = scoreArticleForPersonalization(article, params.prefs);
    return {
      ...article,
      relevanceScore: score,
      matchReasons: reasons,
    };
  });

  // Apply user filters
  let filtered = scoredAll;

  if (params.breakingOnly) {
    filtered = filtered.filter((a) => a.isBreaking);
  }

  if (params.category && params.category !== 'all') {
    filtered = filtered.filter(
      (a) => a.category === params.category || a.secondaryCategories.includes(params.category as NewsCategoryId),
    );
  }

  if (params.state && params.state.trim() && params.state.toLowerCase() !== 'all' && params.state.toLowerCase() !== 'all india') {
    const st = params.state.trim().toLowerCase();
    filtered = filtered.filter(
      (a) =>
        a.state?.toLowerCase() === st ||
        a.location.toLowerCase().includes(st) ||
        a.title.toLowerCase().includes(st) ||
        a.summary.toLowerCase().includes(st),
    );
  }

  if (params.district && params.district.trim() && params.district.toLowerCase() !== 'all') {
    const dist = params.district.trim().toLowerCase();
    filtered = filtered.filter(
      (a) =>
        a.district?.toLowerCase() === dist ||
        a.location.toLowerCase().includes(dist) ||
        a.title.toLowerCase().includes(dist) ||
        a.summary.toLowerCase().includes(dist),
    );
  }

  if (params.sourceId && params.sourceId !== 'all') {
    filtered = filtered.filter((a) => a.sourceId === params.sourceId);
  }

  if (params.timeframe && params.timeframe !== 'all') {
    const now = Date.now();
    const maxMs =
      params.timeframe === 'today'
        ? 36 * 3_600_000
        : params.timeframe === '7d'
        ? 7 * 24 * 3_600_000
        : 30 * 24 * 3_600_000;
    filtered = filtered.filter((a) => now - Date.parse(a.publishedAt) <= maxMs);
  }

  if (params.q && params.q.trim()) {
    const tokens = params.q
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    filtered = filtered.filter((a) => {
      const hay = `${a.title} ${a.summary} ${a.sourceName} ${a.location} ${a.state || ''} ${a.district || ''} ${a.cropsMentioned.join(' ')} ${a.schemesMentioned.join(' ')} ${a.category}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  }

  // Sort order
  const sort = params.sort || 'latest';
  if (sort === 'relevant') {
    filtered = [...filtered].sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0));
  } else if (sort === 'category') {
    filtered = [...filtered].sort((a, b) => {
      const cmp = a.category.localeCompare(b.category);
      return cmp !== 0 ? cmp : Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    });
  } else if (sort === 'location') {
    filtered = [...filtered].sort((a, b) => {
      const rank = (r: string) => (r === 'Karnataka' ? 0 : r === 'India' ? 1 : 2);
      const cmp = rank(a.regionScope) - rank(b.regionScope);
      if (cmp !== 0) return cmp;
      const locCmp = a.location.localeCompare(b.location);
      return locCmp !== 0 ? locCmp : Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    });
  } else {
    filtered = [...filtered].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  }

  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(60, Math.max(6, Number(params.limit) || 24));
  const offset = (page - 1) * limit;
  const pageItems = filtered.slice(offset, offset + limit);

  // Curated Home spotlight slices (always grounded in real retrieved articles)
  const breakingNews = scoredAll.filter((a) => a.isBreaking).slice(0, 6);
  const karnatakaHighlights = scoredAll
    .filter((a) => a.regionScope === 'Karnataka' || a.category === 'karnataka-agriculture')
    .slice(0, 6);
  const marketHighlights = scoredAll
    .filter((a) => a.category === 'mandi-markets' || a.secondaryCategories.includes('mandi-markets'))
    .slice(0, 6);

  const hasUserPrefs = Boolean(
    params.prefs &&
      (params.prefs.district ||
        (params.prefs.state && params.prefs.state !== 'All India') ||
        (params.prefs.crops && params.prefs.crops.length > 0) ||
        (params.prefs.categories && params.prefs.categories.length > 0) ||
        (params.prefs.interests && params.prefs.interests.length > 0)),
  );

  const recommendedArticles = hasUserPrefs
    ? [...scoredAll]
        .filter((a) => (a.matchReasons?.length || 0) > 0)
        .sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0))
        .slice(0, 6)
    : [];

  // Source counts
  const sourceCountMap = new Map<string, number>();
  for (const a of allArticles) {
    sourceCountMap.set(a.sourceId, (sourceCountMap.get(a.sourceId) || 0) + 1);
  }
  const availableSources = NEWS_SOURCES.filter((s) => s.enabled).map((s) => ({
    id: s.id,
    name: s.name,
    authority: s.authority,
    authorityLabel: s.authorityLabel,
    region: s.region,
    articleCount: sourceCountMap.get(s.id) || 0,
  }));

  const activeSourceCount = fetchLogs.filter((l) => l.status === 'ok').length;
  const fetchWarnings = fetchLogs
    .filter((l) => l.status === 'error')
    .map((l) => `${l.sourceName}: ${l.error || 'temporarily unavailable'}`);

  const nextScheduledRefresh = lastSuccessfulRefresh
    ? new Date(Date.parse(lastSuccessfulRefresh) + REFRESH_TTL_MS).toISOString()
    : null;

  return {
    success: true,
    articles: pageItems,
    breakingNews,
    karnatakaHighlights,
    marketHighlights,
    recommendedArticles,
    total: filtered.length,
    page,
    limit,
    hasMore: offset + pageItems.length < filtered.length,
    categoryCounts,
    availableSources,
    lastSuccessfulRefresh,
    nextScheduledRefresh,
    isLiveData: allArticles.length > 0 && activeSourceCount > 0,
    activeSourceCount,
    totalSourceCount: NEWS_SOURCES.filter((s) => s.enabled).length,
    fetchWarnings,
  };
}

export function getNewsArticleById(articleId: string): NewsArticle | undefined {
  return cachedArticles.find((a) => a.id === articleId);
}

export function getNewsSourcesAndLogs() {
  return {
    sources: NEWS_SOURCES,
    logs: fetchLogs,
    lastSuccessfulRefresh,
    nextScheduledRefresh: lastSuccessfulRefresh
      ? new Date(Date.parse(lastSuccessfulRefresh) + REFRESH_TTL_MS).toISOString()
      : null,
    cachedArticleCount: cachedArticles.length,
  };
}
