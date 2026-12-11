import { searchCropKnowledge } from './crop-engine.ts';
import { insertNeonCrop } from './neon-db.ts';
import { INDIAN_AGRICULTURAL_CROP_CATALOGUE } from './indian-crop-catalogue-data.ts';

export type UniversalCropCategoryName =
  | 'Cereals and Millets'
  | 'Pulses and Legumes'
  | 'Vegetables'
  | 'Fruits'
  | 'Flowers'
  | 'Oilseeds'
  | 'Commercial Crops'
  | 'Plantation Crops'
  | 'Spices'
  | 'Medicinal and Aromatic'
  | 'Seeds and Seedlings'
  | 'Fodder and Agri Products';

export interface CropCategoryMeta {
  id: string;
  slug: string;
  name: UniversalCropCategoryName;
  kannadaName: string;
  hindiName: string;
  description: string;
  defaultUnit: 'quintal' | 'kg' | 'tonne' | 'crate' | 'dozen' | 'bag' | 'bundle' | 'sapling';
}

export interface UniversalCropItem {
  id: string;
  slug: string;
  name: string;
  scientificName: string;
  category: UniversalCropCategoryName;
  categoryId: string;
  kannadaName: string;
  regionalNames: {
    hi?: string;
    kn?: string;
    mr?: string;
    ta?: string;
    te?: string;
    ml?: string;
    gu?: string;
    bn?: string;
    pa?: string;
  };
  varieties: string[];
  defaultUnit: 'quintal' | 'kg' | 'tonne' | 'crate' | 'dozen' | 'bag' | 'bundle' | 'sapling';
  supportedUnits: Array<'quintal' | 'kg' | 'tonne' | 'crate' | 'dozen' | 'bag' | 'bundle' | 'sapling'>;
  packaging: string;
  imageUrl?: string;
  isKarnatakaSpecialty: boolean;
  seasons: string[];
  source: 'curated_indian_catalogue' | 'botanical_index_34k' | 'admin_added';
}

export const UNIVERSAL_CROP_CATEGORIES: CropCategoryMeta[] = [
  {
    id: 'cat-cereals-millets',
    slug: 'cereals-and-millets',
    name: 'Cereals and Millets',
    kannadaName: 'ಧಾನ್ಯಗಳು ಮತ್ತು ಸಿರಿಧಾನ್ಯಗಳು',
    hindiName: 'अनाज और मोटे अनाज',
    description: 'Paddy, wheat, maize, ragi, jowar, bajra, foxtail & regional Indian millets',
    defaultUnit: 'quintal',
  },
  {
    id: 'cat-pulses-legumes',
    slug: 'pulses-and-legumes',
    name: 'Pulses and Legumes',
    kannadaName: 'ದ್ವಿದಳ ಧಾನ್ಯಗಳು',
    hindiName: 'दालें और दलहन',
    description: 'Toor dal, chana, moong, urad, horse gram, cowpea, field beans & lentils',
    defaultUnit: 'quintal',
  },
  {
    id: 'cat-vegetables',
    slug: 'vegetables',
    name: 'Vegetables',
    kannadaName: 'ತರಕಾರಿಗಳು',
    hindiName: 'सब्जियां',
    description: 'Tomato, onion, potato, brinjal, beans, capsicum, leafy greens & gourds',
    defaultUnit: 'quintal',
  },
  {
    id: 'cat-fruits',
    slug: 'fruits',
    name: 'Fruits',
    kannadaName: 'ಹಣ್ಣುಗಳು',
    hindiName: 'फल',
    description: 'Mango, banana, grapes, pomegranate, papaya, guava, sapota & citrus',
    defaultUnit: 'crate',
  },
  {
    id: 'cat-flowers',
    slug: 'flowers',
    name: 'Flowers',
    kannadaName: 'ಹೂವುಗಳು',
    hindiName: 'फूल',
    description: 'Jasmine (Mallige), marigold, chrysanthemum, tuberose, rose & crossandra',
    defaultUnit: 'kg',
  },
  {
    id: 'cat-oilseeds',
    slug: 'oilseeds',
    name: 'Oilseeds',
    kannadaName: 'ಎಣ್ಣೆಕಾಳುಗಳು',
    hindiName: 'तिलहन',
    description: 'Groundnut, sunflower, soybean, mustard, sesame, safflower & castor',
    defaultUnit: 'quintal',
  },
  {
    id: 'cat-commercial',
    slug: 'commercial-crops',
    name: 'Commercial Crops',
    kannadaName: 'ವಾಣಿಜ್ಯ ಬೆಳೆಗಳು',
    hindiName: 'वाणिज्यिक फसलें',
    description: 'Sugarcane, cotton, mulberry silk cocoon, jute & commercial fibres',
    defaultUnit: 'tonne',
  },
  {
    id: 'cat-plantation',
    slug: 'plantation-crops',
    name: 'Plantation Crops',
    kannadaName: 'ತೋಟಗಾರಿಕೆ ಬೆಳೆಗಳು',
    hindiName: 'बागान फसलें',
    description: 'Coconut, arecanut, coffee, tea, cocoa, cashew, rubber & betel leaf',
    defaultUnit: 'quintal',
  },
  {
    id: 'cat-spices',
    slug: 'spices',
    name: 'Spices',
    kannadaName: 'ಮಸಾಲೆ ಪದಾರ್ಥಗಳು',
    hindiName: 'मसाले',
    description: 'Byadagi chilli, turmeric, ginger, black pepper, cardamom, garlic & cumin',
    defaultUnit: 'quintal',
  },
  {
    id: 'cat-medicinal',
    slug: 'medicinal-and-aromatic',
    name: 'Medicinal and Aromatic',
    kannadaName: 'ಔಷಧೀಯ ಮತ್ತು ಸುಗಂಧ ಸಸ್ಯಗಳು',
    hindiName: 'औषधीय और सुಗಂಧित पौधे',
    description: 'Ashwagandha, tulsi, aloe vera, lemongrass, coleus, stevia & vetiver',
    defaultUnit: 'kg',
  },
  {
    id: 'cat-seeds-seedlings',
    slug: 'seeds-and-seedlings',
    name: 'Seeds and Seedlings',
    kannadaName: 'ಬೀಜಗಳು ಮತ್ತು ಸಸಿಗಳು',
    hindiName: 'बीज और पौधे',
    description: 'Certified foundation seeds, grafted fruit saplings & vegetable nursery trays',
    defaultUnit: 'sapling',
  },
  {
    id: 'cat-fodder-agri',
    slug: 'fodder-and-agri-products',
    name: 'Fodder and Agri Products',
    kannadaName: 'ಮೇವು ಮತ್ತು ಕೃಷಿ ಉತ್ಪನ್ನಗಳು',
    hindiName: 'चारा और कृषि उत्पाद',
    description: 'Super Napier fodder, maize silage, organic jaggery, honey & vermicompost',
    defaultUnit: 'bag',
  },
];

const CATEGORY_ID_MAP = new Map<UniversalCropCategoryName, string>(
  UNIVERSAL_CROP_CATEGORIES.map((c) => [c.name, c.id]),
);

function normalizeText(value: string): string {
  return value.toLowerCase().trim().replace(/\s+/g, ' ');
}

// Build strictly deduplicated curated Indian agricultural catalogue (220+ crops, zero AI product images)
const CURATED_UNIVERSAL_CROPS: UniversalCropItem[] = (() => {
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const result: UniversalCropItem[] = [];

  for (const raw of INDIAN_AGRICULTURAL_CROP_CATALOGUE) {
    const cleanId = raw.id.toLowerCase().trim();
    const cleanNameKey = normalizeText(raw.name);
    if (!cleanId || !cleanNameKey || seenIds.has(cleanId) || seenNames.has(cleanNameKey)) {
      continue;
    }
    seenIds.add(cleanId);
    seenNames.add(cleanNameKey);

    const units: UniversalCropItem['supportedUnits'] =
      raw.supportedUnits && raw.supportedUnits.length > 0
        ? Array.from(new Set(raw.supportedUnits))
        : ['quintal', 'kg'];

    result.push({
      id: cleanId,
      slug: cleanId,
      name: raw.name.trim(),
      scientificName: (raw.scientificName || '').trim(),
      category: raw.category,
      categoryId: CATEGORY_ID_MAP.get(raw.category) || 'cat-vegetables',
      kannadaName: (raw.kannadaName || '').trim(),
      regionalNames: {
        kn: (raw.kannadaName || '').trim() || undefined,
        ...raw.regionalNames,
      },
      varieties: raw.varieties && raw.varieties.length > 0 ? raw.varieties : ['Standard Local'],
      defaultUnit: units[0],
      supportedUnits: units,
      packaging: (raw.packaging || 'Standard agricultural lot').trim(),
      // Intentionally omit AI-generated product images; real seller photos live on individual listings
      imageUrl: undefined,
      isKarnatakaSpecialty: Boolean(raw.isKarnatakaSpecialty),
      seasons: raw.seasons && raw.seasons.length > 0 ? raw.seasons : ['Kharif', 'Rabi'],
      source: 'curated_indian_catalogue',
    });
  }

  return result;
})();

// Runtime dynamic additions (from POST /api/market/crops)
const customAddedCrops: UniversalCropItem[] = [];

function mapBotanicalCategory(rawCat?: string): UniversalCropCategoryName {
  const c = (rawCat || '').toLowerCase();
  if (c.includes('cereal') || c.includes('millet') || c.includes('grain')) return 'Cereals and Millets';
  if (c.includes('pulse') || c.includes('legume') || c.includes('bean')) return 'Pulses and Legumes';
  if (c.includes('fruit') || c.includes('berry') || c.includes('citrus')) return 'Fruits';
  if (c.includes('flower') || c.includes('ornamental')) return 'Flowers';
  if (c.includes('oil')) return 'Oilseeds';
  if (c.includes('spice') || c.includes('condiment')) return 'Spices';
  if (c.includes('plantation') || c.includes('palm') || c.includes('beverage') || c.includes('nut')) return 'Plantation Crops';
  if (c.includes('medicinal') || c.includes('herb') || c.includes('aromatic')) return 'Medicinal and Aromatic';
  if (c.includes('fiber') || c.includes('fibre') || c.includes('sugar') || c.includes('commercial') || c.includes('cash')) return 'Commercial Crops';
  if (c.includes('fodder') || c.includes('forage')) return 'Fodder and Agri Products';
  if (c.includes('seed')) return 'Seeds and Seedlings';
  return 'Vegetables';
}

export function getAllCuratedCrops(): UniversalCropItem[] {
  return [...customAddedCrops, ...CURATED_UNIVERSAL_CROPS];
}

export function getCategoryCounts(): Array<CropCategoryMeta & { count: number }> {
  const all = getAllCuratedCrops();
  return UNIVERSAL_CROP_CATEGORIES.map((cat) => ({
    ...cat,
    count: all.filter((item) => item.category === cat.name).length,
  }));
}

export interface CropCatalogueQueryResult {
  crops: UniversalCropItem[];
  page: number;
  limit: number;
  total: number;
  curatedTotal: number;
  hasMore: boolean;
  availableLetters: string[];
  categories: Array<CropCategoryMeta & { count: number }>;
}

export function queryUniversalCropCatalogue(params: {
  search?: string;
  category?: string;
  letter?: string;
  karnatakaOnly?: boolean;
  page?: number;
  limit?: number;
  autocomplete?: boolean;
}): CropCatalogueQueryResult {
  const q = normalizeText(params.search || '');
  const categoryFilter = (params.category || '').trim();
  const letterFilter = (params.letter || '').trim().toUpperCase().slice(0, 1);
  const hasValidLetter = /^[A-Z]$/.test(letterFilter);
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(params.limit) || (params.autocomplete ? 12 : 24)));

  const curatedPool = getAllCuratedCrops();

  // Compute available A-Z letters for the active category / Karnataka filter before letter slicing
  const preLetterPool = curatedPool.filter((crop) => {
    if (params.karnatakaOnly && !crop.isKarnatakaSpecialty) return false;
    if (categoryFilter && categoryFilter !== 'All') {
      const normCat = categoryFilter.toLowerCase();
      if (
        crop.category.toLowerCase() !== normCat &&
        crop.categoryId.toLowerCase() !== normCat &&
        !crop.category.toLowerCase().includes(normCat)
      ) {
        return false;
      }
    }
    return true;
  });

  const letterSet = new Set<string>();
  for (const crop of preLetterPool) {
    const ch = crop.name.trim().charAt(0).toUpperCase();
    if (/^[A-Z]$/.test(ch)) letterSet.add(ch);
  }
  const availableLetters = Array.from(letterSet).sort();

  let matched: UniversalCropItem[] = preLetterPool.filter((crop) => {
    if (hasValidLetter) {
      if (crop.name.trim().charAt(0).toUpperCase() !== letterFilter) return false;
    }
    if (!q) return true;

    const searchable = [
      crop.name,
      crop.scientificName,
      crop.category,
      crop.kannadaName,
      ...Object.values(crop.regionalNames || {}),
      ...crop.varieties,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return searchable.includes(q);
  });

  if (q) {
    matched.sort((a, b) => {
      const aExact = a.name.toLowerCase() === q || a.kannadaName.toLowerCase() === q ? 0 : 1;
      const bExact = b.name.toLowerCase() === q || b.kannadaName.toLowerCase() === q ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aStarts = a.name.toLowerCase().startsWith(q) || a.kannadaName.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.name.toLowerCase().startsWith(q) || b.kannadaName.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.name.localeCompare(b.name);
    });

    // Bridge to the 34,196-record botanical engine when user searches beyond the 240+ curated staples
    try {
      const botanicalHits = searchCropKnowledge(q, 24);
      const existingNames = new Set(matched.map((c) => normalizeText(c.name)));
      const existingIds = new Set(matched.map((c) => c.id.toLowerCase()));

      for (const hit of botanicalHits) {
        const hitName = (hit.commonName || '').trim();
        const hitNorm = normalizeText(hitName);
        if (!hitName || existingNames.has(hitNorm) || existingIds.has(hit.id.toLowerCase())) {
          continue;
        }
        if (hasValidLetter && hitName.charAt(0).toUpperCase() !== letterFilter) {
          continue;
        }
        const mappedCategory = mapBotanicalCategory(hit.category);
        if (categoryFilter && categoryFilter !== 'All' && mappedCategory.toLowerCase() !== categoryFilter.toLowerCase()) {
          continue;
        }
        existingNames.add(hitNorm);
        matched.push({
          id: `bot-${hit.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)}`,
          slug: hit.id,
          name: hitName,
          scientificName: hit.scientificName || '',
          category: mappedCategory,
          categoryId: CATEGORY_ID_MAP.get(mappedCategory) || 'cat-vegetables',
          kannadaName: '',
          regionalNames: {},
          varieties: ['Local Regional Variety', 'Improved Hybrid'],
          defaultUnit: mappedCategory === 'Flowers' || mappedCategory === 'Medicinal and Aromatic' ? 'kg' : 'quintal',
          supportedUnits: ['kg', 'quintal', 'bag'],
          packaging: 'Standard agricultural market lot',
          isKarnatakaSpecialty: false,
          seasons: ['Kharif', 'Rabi'],
          source: 'botanical_index_34k',
        });
      }
    } catch {
      // Botanical bridge is additive; curated catalogue always works
    }
  } else {
    // Default clean alphabetical sorting when browsing A-Z or by category
    matched.sort((a, b) => a.name.localeCompare(b.name));
  }

  const total = matched.length;
  const start = (page - 1) * limit;
  const paged = matched.slice(start, start + limit);

  return {
    crops: paged,
    page,
    limit,
    total,
    curatedTotal: curatedPool.length,
    hasMore: start + limit < total,
    availableLetters,
    categories: getCategoryCounts(),
  };
}

export function findCropByIdOrName(idOrName: string): UniversalCropItem | null {
  const norm = normalizeText(idOrName);
  if (!norm) return null;
  const pool = getAllCuratedCrops();
  return (
    pool.find((c) => c.id.toLowerCase() === norm || c.slug.toLowerCase() === norm) ||
    pool.find((c) => normalizeText(c.name) === norm) ||
    pool.find(
      (c) =>
        c.name.toLowerCase().includes(norm) ||
        norm.includes(c.id.replace(/-/g, ' ')) ||
        (c.kannadaName && c.kannadaName.toLowerCase().includes(norm)),
    ) ||
    null
  );
}

export async function addDynamicCropToCatalogue(input: {
  name: string;
  scientificName?: string;
  category: string;
  kannadaName?: string;
  hindiName?: string;
  varieties?: string[];
  supportedUnits?: string[];
  packaging?: string;
  imageUrl?: string;
  isKarnatakaSpecialty?: boolean;
}): Promise<{ ok: boolean; crop?: UniversalCropItem; error?: string }> {
  const cleanName = (input.name || '').trim();
  if (cleanName.length < 2 || cleanName.length > 140) {
    return { ok: false, error: 'Crop name must be between 2 and 140 characters.' };
  }

  const validCategory = UNIVERSAL_CROP_CATEGORIES.find(
    (c) => c.name.toLowerCase() === (input.category || '').trim().toLowerCase(),
  );
  if (!validCategory) {
    return {
      ok: false,
      error: `Category must be one of the 12 universal categories (${UNIVERSAL_CROP_CATEGORIES.map((c) => c.name).join(', ')}).`,
    };
  }

  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80);

  // Prevent duplicates
  const duplicate = getAllCuratedCrops().find(
    (c) => c.slug === slug || normalizeText(c.name) === normalizeText(cleanName),
  );
  if (duplicate) {
    return { ok: false, error: `Crop "${duplicate.name}" already exists in the catalogue.` };
  }

  const allowedUnits = new Set(['quintal', 'kg', 'tonne', 'crate', 'dozen', 'bag', 'bundle', 'sapling']);
  const units = (Array.isArray(input.supportedUnits) ? input.supportedUnits : [validCategory.defaultUnit, 'kg'])
    .map((u) => String(u).toLowerCase().trim())
    .filter((u) => allowedUnits.has(u)) as UniversalCropItem['supportedUnits'];

  const finalUnits: UniversalCropItem['supportedUnits'] =
    units.length > 0 ? Array.from(new Set(units)) : [validCategory.defaultUnit, 'kg'];

  const varieties = (Array.isArray(input.varieties) ? input.varieties : [])
    .map((v) => String(v).trim())
    .filter(Boolean)
    .slice(0, 12);

  const newCrop: UniversalCropItem = {
    id: `custom-${slug}`,
    slug,
    name: cleanName,
    scientificName: (input.scientificName || '').trim().slice(0, 160),
    category: validCategory.name,
    categoryId: validCategory.id,
    kannadaName: (input.kannadaName || '').trim().slice(0, 120),
    regionalNames: {
      kn: (input.kannadaName || '').trim().slice(0, 120) || undefined,
      hi: (input.hindiName || '').trim().slice(0, 120) || undefined,
    },
    varieties: varieties.length > 0 ? varieties : ['Standard Local'],
    defaultUnit: finalUnits[0],
    supportedUnits: finalUnits,
    packaging: (input.packaging || 'Standard graded market lot').trim().slice(0, 160),
    imageUrl: (input.imageUrl || '').trim().slice(0, 500) || undefined,
    isKarnatakaSpecialty: Boolean(input.isKarnatakaSpecialty),
    seasons: ['Kharif', 'Rabi'],
    source: 'admin_added',
  };

  customAddedCrops.unshift(newCrop);

  // Persist to Neon PostgreSQL if configured
  await insertNeonCrop({
    id: newCrop.id,
    slug: newCrop.slug,
    commonName: newCrop.name,
    scientificName: newCrop.scientificName,
    categoryId: newCrop.categoryId,
    defaultUnit: newCrop.defaultUnit,
    supportedUnits: newCrop.supportedUnits,
    packaging: newCrop.packaging,
    imageUrl: newCrop.imageUrl,
    isKarnatakaSpecialty: newCrop.isKarnatakaSpecialty,
    varieties: newCrop.varieties,
    regionalNames: {
      kn: newCrop.kannadaName,
      hi: newCrop.regionalNames.hi || '',
    },
  });

  return { ok: true, crop: newCrop };
}
