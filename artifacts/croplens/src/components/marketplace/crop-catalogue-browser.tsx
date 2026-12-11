import { useState, useEffect } from 'react';
import {
  Search,
  Sprout,
  TrendingUp,
  ShoppingBag,
  PlusCircle,
  CheckCircle2,
  Sparkles,
  X,
} from 'lucide-react';
import type { CustomCatalogueCrop, UniversalProductCategory } from '@/lib/marketplace-firestore';
import { CropVisual } from './crop-visual';
import { useI18n } from '@/components/i18n-context';
import { getLocalizedCropName } from '@/lib/dynamic-translator';

export interface CatalogueCropItem {
  id: string;
  slug: string;
  name: string;
  scientificName: string;
  category: UniversalProductCategory;
  kannadaName: string;
  regionalNames: Record<string, string | undefined>;
  varieties: string[];
  defaultUnit: string;
  supportedUnits: string[];
  packaging: string;
  imageUrl?: string;
  isKarnatakaSpecialty: boolean;
  seasons?: string[];
  source: string;
}

interface CategoryCountItem {
  id: string;
  name: UniversalProductCategory;
  kannadaName: string;
  hindiName: string;
  description: string;
  count: number;
}

interface CropCatalogueBrowserProps {
  customFirestoreCrops: CustomCatalogueCrop[];
  onBrowseListingsForCrop: (cropName: string, category: UniversalProductCategory) => void;
  onPredictCropPrice: (cropName: string) => void;
  onAskAiPriceAssistant?: (cropName: string, defaultUnit?: string) => void;
  onSellThisCrop: (crop: CatalogueCropItem) => void;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function CropCatalogueBrowser({
  customFirestoreCrops,
  onBrowseListingsForCrop,
  onPredictCropPrice,
  onAskAiPriceAssistant,
  onSellThisCrop,
}: CropCatalogueBrowserProps) {
  const { t, language } = useI18n();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | UniversalProductCategory>('All');
  const [selectedLetter, setSelectedLetter] = useState<string>('');
  const [karnatakaOnly, setKarnatakaOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [crops, setCrops] = useState<CatalogueCropItem[]>([]);
  const [categories, setCategories] = useState<CategoryCountItem[]>([]);
  const [availableLetters, setAvailableLetters] = useState<string[]>(ALPHABET);
  const [total, setTotal] = useState(0);
  const [curatedTotal, setCuratedTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);

  // Autocomplete suggestions dropdown state
  const [autocompleteItems, setAutocompleteItems] = useState<CatalogueCropItem[]>([]);
  const [showAutocomplete, setShowAutocomplete] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [search, selectedCategory, selectedLetter, karnatakaOnly]);

  // Fast autocomplete query as the user types
  useEffect(() => {
    const q = search.trim();
    if (q.length < 1) {
      setAutocompleteItems([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({
          search: q,
          autocomplete: 'true',
          limit: '8',
        });
        if (selectedCategory !== 'All') params.set('category', selectedCategory);
        const res = await fetch(`/api/market/crops?${params.toString()}`);
        if (!res.ok || !active) return;
        const data = await res.json();
        if (active && Array.isArray(data.crops)) {
          setAutocompleteItems(data.crops);
        }
      } catch {
        // non-blocking
      }
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, selectedCategory]);

  // Paginated catalogue query
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: '24',
        });
        if (search.trim()) params.set('search', search.trim());
        if (selectedCategory !== 'All') params.set('category', selectedCategory);
        if (selectedLetter) params.set('letter', selectedLetter);
        if (karnatakaOnly) params.set('karnatakaOnly', 'true');

        const res = await fetch(`/api/market/crops?${params.toString()}`);
        if (!res.ok || !active) return;
        const data = await res.json();
        if (!active) return;

        const apiCrops: CatalogueCropItem[] = Array.isArray(data.crops) ? data.crops : [];
        if (page === 1) {
          // Merge any Firestore admin-added crops on page 1 without duplicating
          const q = search.trim().toLowerCase();
          const fsMatches: CatalogueCropItem[] = customFirestoreCrops
            .filter((fc) => {
              if (selectedCategory !== 'All' && fc.category !== selectedCategory) return false;
              if (karnatakaOnly && !fc.isKarnatakaSpecialty) return false;
              if (selectedLetter && fc.name.trim().charAt(0).toUpperCase() !== selectedLetter) {
                return false;
              }
              if (!q) return true;
              return `${fc.name} ${fc.kannadaName || ''} ${fc.hindiName || ''} ${fc.category}`
                .toLowerCase()
                .includes(q);
            })
            .filter((fc) => !apiCrops.some((ac) => ac.name.toLowerCase() === fc.name.toLowerCase()))
            .map((fc) => ({
              id: fc.id,
              slug: fc.id,
              name: fc.name,
              scientificName: fc.scientificName || '',
              category: fc.category,
              kannadaName: fc.kannadaName || '',
              regionalNames: { kn: fc.kannadaName, hi: fc.hindiName },
              varieties: fc.varieties || ['Standard Local'],
              defaultUnit: fc.supportedUnits?.[0] || 'quintal',
              supportedUnits: fc.supportedUnits || ['quintal', 'kg'],
              packaging: fc.packaging || 'Standard market lot',
              isKarnatakaSpecialty: Boolean(fc.isKarnatakaSpecialty),
              source: 'admin_added',
            }));
          setCrops([...fsMatches, ...apiCrops]);
        } else {
          setCrops((prev) => {
            const seen = new Set(prev.map((c) => c.id));
            return [...prev, ...apiCrops.filter((c) => !seen.has(c.id))];
          });
        }

        if (Array.isArray(data.categories)) setCategories(data.categories);
        if (Array.isArray(data.availableLetters)) setAvailableLetters(data.availableLetters);
        setTotal(Number(data.total) || apiCrops.length);
        setCuratedTotal(Number(data.curatedTotal) || 0);
        setHasMore(Boolean(data.hasMore));
      } finally {
        if (active) setLoading(false);
      }
    }, 140);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [search, selectedCategory, selectedLetter, karnatakaOnly, page, customFirestoreCrops]);

  const totalCategoryCount = categories.reduce((s, c) => s + c.count, 0) || curatedTotal || total;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wider text-[#176B4D] uppercase">
              {t('predictor.catalogueTitle')} · {totalCategoryCount}+
            </p>
            <h2 className="mt-0.5 text-xl font-bold text-[#14261E]">
              {t('predictor.catalogueTitle')}
            </h2>
            <p className="mt-1 text-xs text-[#556B60]">
              {t('predictor.catalogueSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setKarnatakaOnly((v) => !v)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
              karnatakaOnly
                ? 'border-[#176B4D] bg-[#176B4D] text-white'
                : 'border-[#DCE5DD] bg-[#F7F5ED] text-[#14261E] hover:bg-white'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Karnataka Priority
          </button>
        </div>

        {/* Search Input with Live Autocomplete */}
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5E7469]" />
          <input
            type="search"
            value={search}
            onFocus={() => setShowAutocomplete(true)}
            onBlur={() => window.setTimeout(() => setShowAutocomplete(false), 180)}
            onChange={(e) => {
              setSearch(e.target.value);
              setShowAutocomplete(true);
            }}
            placeholder={t('mkt.searchPlaceholder')}
            className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] pr-10 pl-10 text-sm text-[#14261E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded-md p-1 text-[#5E7469] hover:bg-[#EAF1EB]"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {showAutocomplete && search.trim().length > 0 && autocompleteItems.length > 0 && (
            <div className="absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-[#DCE5DD] bg-white shadow-lg">
              {autocompleteItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onMouseDown={() => {
                    setSearch(item.name);
                    setSelectedLetter('');
                    setShowAutocomplete(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 border-b border-[#F1F5F2] px-3.5 py-2.5 text-left text-xs last:border-b-0 hover:bg-[#F4FAF6]"
                >
                  <div className="min-w-0">
                    <strong className="block truncate text-[#14261E]">
                      {language !== 'en' ? (item.regionalNames?.[language] || getLocalizedCropName(item.name, language)) : item.name}
                    </strong>
                    <span className="text-[11px] text-[#5E7469]">
                      {item.category}
                      {item.kannadaName ? ` · ${item.kannadaName}` : ''}
                      {item.regionalNames?.hi ? ` · ${item.regionalNames.hi}` : ''}
                    </span>
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-[#176B4D]">
                    {item.defaultUnit}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 12 Universal Categories Bar */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('All');
              setSelectedLetter('');
            }}
            className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
              selectedCategory === 'All'
                ? 'bg-[#176B4D] text-white'
                : 'bg-[#F7F5ED] text-[#395146] hover:bg-[#EAF1EB]'
            }`}
          >
            All Categories ({totalCategoryCount})
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => {
                setSelectedCategory(cat.name);
                setSelectedLetter('');
              }}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                selectedCategory === cat.name
                  ? 'bg-[#176B4D] text-white'
                  : 'bg-[#F7F5ED] text-[#395146] hover:bg-[#EAF1EB]'
              }`}
            >
              {cat.name} ({cat.count})
            </button>
          ))}
        </div>

        {/* Alphabetical A-Z Index Strip */}
        <div className="mt-3 flex items-center gap-1 overflow-x-auto border-t border-[#E9EFEA] pt-3 pb-0.5">
          <span className="mr-1 shrink-0 text-[11px] font-semibold text-[#5E7469] uppercase">
            A–Z:
          </span>
          <button
            type="button"
            onClick={() => setSelectedLetter('')}
            className={`min-h-[30px] shrink-0 rounded-md px-2.5 text-xs font-semibold transition-colors ${
              selectedLetter === ''
                ? 'bg-[#176B4D] text-white'
                : 'bg-[#FAFBF9] text-[#395146] hover:bg-[#EAF1EB]'
            }`}
          >
            All
          </button>
          {ALPHABET.map((letter) => {
            const hasCrops = availableLetters.includes(letter);
            return (
              <button
                key={letter}
                type="button"
                disabled={!hasCrops}
                onClick={() => setSelectedLetter((prev) => (prev === letter ? '' : letter))}
                className={`flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-md text-xs font-semibold transition-colors ${
                  selectedLetter === letter
                    ? 'bg-[#176B4D] text-white'
                    : hasCrops
                    ? 'bg-[#FAFBF9] text-[#14261E] hover:bg-[#EAF5EF] hover:text-[#176B4D]'
                    : 'cursor-not-allowed bg-transparent text-[#C2CFC7]'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      </section>

      {/* Active Result Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#556B60]">
        <span className="tabular-nums">
          Showing <strong className="text-[#14261E]">{crops.length}</strong> of{' '}
          <strong className="text-[#14261E]">{total}</strong> matching agricultural products
          {selectedCategory !== 'All' ? ` in ${selectedCategory}` : ''}
          {selectedLetter ? ` starting with "${selectedLetter}"` : ''}
        </span>
        {(search || selectedCategory !== 'All' || selectedLetter || karnatakaOnly) && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSelectedCategory('All');
              setSelectedLetter('');
              setKarnatakaOnly(false);
            }}
            className="font-semibold text-[#176B4D] hover:underline"
          >
            Reset catalogue filters
          </button>
        )}
      </div>

      {/* Crop Cards Grid */}
      {loading && crops.length === 0 ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-48 animate-pulse rounded-2xl bg-[#EEF3EF]" />
          ))}
        </div>
      ) : crops.length === 0 ? (
        <div className="rounded-2xl border border-[#DCE5DD] bg-white p-8 text-center">
          <Sprout className="mx-auto h-9 w-9 text-[#5E7469]" />
          <p className="mt-2 text-sm font-medium text-[#395146]">
            No crops matched your current filters. Try another English, Kannada, or Hindi name, or add a new crop in Seller Studio.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {crops.map((crop) => (
              <article
                key={crop.id}
                className="flex flex-col rounded-2xl border border-[#DCE5DD] bg-white p-4 transition-colors hover:border-[#176B4D]/50"
              >
                <div className="flex items-start gap-3">
                  <CropVisual
                    name={crop.name}
                    category={crop.category}
                    variant="catalogue"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[11px] font-semibold text-[#176B4D]">
                      {crop.category}
                      {crop.isKarnatakaSpecialty ? ' · Karnataka' : ''}
                    </p>
                    <h3 className="mt-0.5 text-base leading-snug font-bold text-[#14261E]">
                      {crop.name}
                    </h3>
                    {(crop.kannadaName || crop.regionalNames?.hi) && (
                      <p className="mt-0.5 truncate text-xs font-medium text-[#556B60]">
                        {crop.kannadaName}
                        {crop.kannadaName && crop.regionalNames?.hi ? ' · ' : ''}
                        {crop.regionalNames?.hi || ''}
                      </p>
                    )}
                    {crop.scientificName && (
                      <p className="truncate text-[11px] italic text-[#6B7E74]">
                        {crop.scientificName}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-3 space-y-1 text-xs text-[#395146]">
                  <p className="line-clamp-1">
                    <strong className="text-[#14261E]">Varieties:</strong>{' '}
                    {crop.varieties.slice(0, 3).join(', ')}
                  </p>
                  <p className="line-clamp-1">
                    <strong className="text-[#14261E]">Units:</strong>{' '}
                    {crop.supportedUnits.join(', ')} · {crop.packaging}
                  </p>
                </div>

                <div className="mt-auto grid grid-cols-2 gap-1.5 border-t border-[#E9EFEA] pt-3 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => onBrowseListingsForCrop(crop.name, crop.category)}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#DCE5DD] bg-[#FAFBF9] px-2 text-[11px] font-semibold text-[#14261E] hover:bg-[#EAF5EF]"
                  >
                    <ShoppingBag className="h-3 w-3" /> Buy
                  </button>
                  <button
                    type="button"
                    onClick={() => onPredictCropPrice(crop.name)}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#DCE5DD] bg-[#FAFBF9] px-2 text-[11px] font-semibold text-[#176B4D] hover:bg-[#EAF5EF]"
                  >
                    <TrendingUp className="h-3 w-3" /> Predict
                  </button>
                  {onAskAiPriceAssistant && (
                    <button
                      type="button"
                      onClick={() => onAskAiPriceAssistant(crop.name, crop.defaultUnit)}
                      className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg border border-[#DCE5DD] bg-[#FAFBF9] px-2 text-[11px] font-semibold text-[#176B4D] hover:bg-[#EAF5EF]"
                    >
                      <Sparkles className="h-3 w-3" /> Ask AI
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSellThisCrop(crop)}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1 rounded-lg bg-[#176B4D] px-2 text-[11px] font-semibold text-white hover:bg-[#12563E]"
                  >
                    <PlusCircle className="h-3 w-3" /> Sell
                  </button>
                </div>
              </article>
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => setPage((p) => p + 1)}
                className="min-h-[44px] rounded-xl border border-[#176B4D] bg-white px-6 text-xs font-semibold text-[#176B4D] hover:bg-[#EAF5EF] disabled:opacity-50"
              >
                {loading
                  ? 'Loading more crops...'
                  : `Load More Crops (Showing ${crops.length} of ${total})`}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
