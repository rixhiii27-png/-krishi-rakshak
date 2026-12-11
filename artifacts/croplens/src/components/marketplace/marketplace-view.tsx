import { useState, useEffect, useMemo } from 'react';
import {
  Store,
  Search,
  MapPin,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  AlertCircle,
  Sparkles,
  ShoppingCart,
  Bell,
  Heart,
  Leaf,
  Truck,
  Layers,
  X,
  Sprout,
  Phone,
  Building2,
  SlidersHorizontal,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { getLocalizedCropName } from '@/lib/dynamic-translator';
import { useLocationService } from '@/components/location-context';
import { useFirebaseAuth, type MarketplaceRole, type SellerProfileDoc } from '@/components/firebase-auth-context';
import {
  ALL_INDIAN_AGRICULTURAL_DISTRICTS,
  type DistrictLocationEntry,
} from '@/lib/location-service';
import { marketService } from '@/lib/market-service';
import { AGRICULTURAL_CROPS, haversineDistanceKm } from '@/lib/market-data-registry';
import type { PriceRecord, Buyer } from '@/lib/market-types';
import { Link } from 'wouter';
import {
  marketplaceFirestore,
  REFERENCE_SAMPLE_PRODUCTS,
  UNIVERSAL_CATEGORIES_LIST,
  type MarketplaceProduct,
  type MarketplaceOrder,
  type MarketplaceNotification,
  type CartItem,
  type ProductCategory,
  type UniversalProductCategory,
  type CustomCatalogueCrop,
} from '@/lib/marketplace-firestore';
import { GeminiMarketCard } from '@/components/gemini-market-card';
import { MarketplaceMap } from './marketplace-map';
import { PriceTrendChart } from './price-trend-chart';
import { AiPriceAssistant } from './ai-price-assistant';
import { ProductDetailModal } from './product-detail-modal';
import { SellerDashboard } from './seller-dashboard';
import { OrdersCartPanel } from './orders-cart-panel';
import { PricePredictorView } from './price-predictor-view';
import { MarketIntelligencePanel } from './market-intelligence-panel';
import { CropCatalogueBrowser, type CatalogueCropItem } from './crop-catalogue-browser';
import { CropVisual } from './crop-visual';

type MarketplaceTab =
  | 'marketplace'
  | 'catalogue'
  | 'predictor'
  | 'intelligence'
  | 'prices'
  | 'radar'
  | 'assistant'
  | 'seller'
  | 'orders';

const CART_STORAGE_KEY = 'krishi_marketplace_cart_v2';

const TRENDING_CROPS = [
  'Ragi',
  'Tomato',
  'Onion',
  'Rice (Paddy)',
  'Arecanut',
  'Coffee',
  'Chilli',
  'Coconut',
  'Mango',
  'Turmeric',
];

const CATEGORIES: Array<'All' | UniversalProductCategory> = [
  'All',
  ...UNIVERSAL_CATEGORIES_LIST,
];

const GPS_RADIUS_PRESETS = [
  { value: 5, label: '5 km' },
  { value: 10, label: '10 km' },
  { value: 25, label: '25 km' },
  { value: 50, label: '50 km' },
  { value: 100, label: '100 km' },
  { value: 250, label: '250 km' },
  { value: 500, label: '500 km' },
  { value: 2500, label: 'All India' },
];

function matchesUniversalCategory(productCategory: ProductCategory, filter: 'All' | UniversalProductCategory): boolean {
  if (filter === 'All') return true;
  if (productCategory === filter) return true;
  const legacyBridge: Record<string, UniversalProductCategory> = {
    Vegetable: 'Vegetables',
    Fruit: 'Fruits',
    Grain: 'Cereals and Millets',
    Pulse: 'Pulses and Legumes',
    Spice: 'Spices',
    Oilseed: 'Oilseeds',
    Commercial: 'Commercial Crops',
  };
  return legacyBridge[productCategory] === filter;
}

function ProductCard({
  product,
  distanceKm,
  isFavorite,
  onToggleFavorite,
  onOpenDetail,
  onQuickAdd,
}: {
  product: MarketplaceProduct;
  distanceKm?: number;
  isFavorite: boolean;
  onToggleFavorite: (id: string) => void;
  onOpenDetail: (p: MarketplaceProduct) => void;
  onQuickAdd: (p: MarketplaceProduct) => void;
}) {
  const { t, language, formatCurrencyINR } = useI18n();

  return (
    <article className="group flex flex-col overflow-hidden rounded-2xl border border-[#DCE5DD] bg-white transition-all hover:border-[#176B4D]/55 hover:shadow-sm">
      <div
        onClick={() => onOpenDetail(product)}
        className="relative aspect-4/3 w-full cursor-pointer overflow-hidden border-b border-[#EDF2EE]"
      >
        <CropVisual
          imageUrl={product.images?.[0]}
          imageCount={product.images?.length || 0}
          name={product.name}
          category={product.category}
          variant="card"
        />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(product.id);
          }}
          aria-label={t('mkt.filterFavorites')}
          className="absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#2A4237] shadow-xs backdrop-blur-xs hover:bg-white"
        >
          <Heart className={`h-4 w-4 ${isFavorite ? 'fill-[#C83E2B] text-[#C83E2B]' : ''}`} />
        </button>

        {product.status === 'sold_out' && (
          <span className="absolute bottom-2.5 left-2.5 rounded-md bg-[#14261E]/85 px-2.5 py-1 text-[11px] font-semibold text-white">
            {t('mkt.soldOut')}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="truncate text-[11px] font-semibold tracking-wide text-[#5E7469]">
          {product.category} · {product.qualityGrade}
          {product.organicCertified ? ` · ${t('mkt.organicBadge')}` : ''}
          {product.isReferenceSample ? ` · ${t('mkt.referenceSample')}` : ''}
        </p>

        <h3
          onClick={() => onOpenDetail(product)}
          className="mt-1 line-clamp-2 cursor-pointer text-base leading-snug font-bold text-[#14261E] hover:text-[#176B4D]"
        >
          {language !== 'en' ? getLocalizedCropName(product.name, language) : product.name}
        </h3>

        <p className="mt-1.5 flex items-center gap-1 text-xs text-[#556B60]">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-[#176B4D]" />
          <span className="truncate">
            {product.district}, {product.state}
            {typeof distanceKm === 'number' ? ` · ${Math.round(distanceKm)} km` : ''}
          </span>
        </p>

        <div className="mt-1.5 flex items-center gap-1.5 text-xs text-[#395146]">
          <span className="truncate font-medium">{product.sellerName}</span>
          {product.sellerVerified && (
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#176B4D]" />
          )}
        </div>

        {product.suspiciousFlag && (
          <p className="mt-2 text-[11px] font-medium text-[#9A5B13]">
            ⚠ {t('mkt.suspiciousWarning')}
          </p>
        )}

        <div className="mt-auto pt-3">
          <div className="flex items-baseline justify-between gap-2 border-t border-[#E9EFEA] pt-3">
            <div className="min-w-0">
              <div className="flex items-baseline">
                <span className="text-lg font-bold text-[#176B4D] tabular-nums">
                  {formatCurrencyINR(product.pricePerUnit)}
                </span>
                <span className="ml-1 text-xs text-[#5E7469]">/ {product.unit}</span>
              </div>
              {product.wholesaleAvailable && product.wholesalePricePerUnit ? (
                <p className="truncate text-[11px] font-medium text-[#2A4237] tabular-nums">
                  {t('mkt.wholesaleBadge')}: {formatCurrencyINR(product.wholesalePricePerUnit)} ({product.minWholesaleQty || 10}+)
                </p>
              ) : null}
            </div>
            <span className="shrink-0 text-xs font-medium text-[#5E7469] tabular-nums">
              {product.quantityAvailable} {product.unit}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onOpenDetail(product)}
              className="min-h-[40px] rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-xs font-semibold text-[#14261E] hover:bg-[#F2F5F2]"
            >
              {t('mkt.viewDetails')}
            </button>
            <button
              type="button"
              disabled={product.status === 'sold_out'}
              onClick={() => onQuickAdd(product)}
              className="min-h-[40px] rounded-xl bg-[#176B4D] px-3 text-xs font-semibold text-white hover:bg-[#12563E] disabled:opacity-50"
            >
              {t('mkt.addToCart')}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}

export function MarketplaceView() {
  const { t } = useI18n();
  const {
    location,
    status: locationStatus,
    requestLocation,
    selectManualLocation,
  } = useLocationService();
  const { user, signingIn, signInWithGoogle, activeRole, setActiveRole } = useFirebaseAuth();

  const [activeTab, setActiveTab] = useState<MarketplaceTab>('marketplace');

  // Firestore real-time state
  const [liveProducts, setLiveProducts] = useState<MarketplaceProduct[]>([]);
  const [customFirestoreCrops, setCustomFirestoreCrops] = useState<CustomCatalogueCrop[]>([]);
  const [catalogueTotalCount, setCatalogueTotalCount] = useState<number>(240);
  const [mandiCropSearch, setMandiCropSearch] = useState('');
  const [mandiCropSuggestions, setMandiCropSuggestions] = useState<CatalogueCropItem[]>([]);
  const [showMandiCropPicker, setShowMandiCropPicker] = useState(false);
  const [preselectedCropToSell, setPreselectedCropToSell] = useState<CatalogueCropItem | null>(null);
  const [sellerProfiles, setSellerProfiles] = useState<SellerProfileDoc[]>([]);
  const [buyerOrders, setBuyerOrders] = useState<MarketplaceOrder[]>([]);
  const [sellerOrders, setSellerOrders] = useState<MarketplaceOrder[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<MarketplaceNotification[]>([]);
  const [showNotifPanel, setShowNotifPanel] = useState(false);

  // Shopping Cart persisted locally
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota
    }
  }, [cart]);

  // Subscribe to Firestore Marketplace Products, Custom Crop Catalogue & Seller Directory
  useEffect(() => {
    const unsub = marketplaceFirestore.subscribeProducts((items) => {
      setLiveProducts(items);
    });
    const unsubCrops = marketplaceFirestore.subscribeCustomCrops((items) => {
      setCustomFirestoreCrops(items);
    });
    marketplaceFirestore.getSellerProfiles().then(setSellerProfiles);
    fetch('/api/market/crops?limit=1')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && typeof d.curatedTotal === 'number' && d.curatedTotal > 0) {
          setCatalogueTotalCount(d.curatedTotal);
        }
      })
      .catch(() => {});
    return () => {
      unsub();
      unsubCrops();
    };
  }, []);

  // Search universal catalogue for Mandi Prices crop selector
  useEffect(() => {
    if (activeTab !== 'prices') return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ autocomplete: 'true', limit: '10' });
        if (mandiCropSearch.trim()) params.set('search', mandiCropSearch.trim());
        const res = await fetch(`/api/market/crops?${params.toString()}`);
        if (!res.ok || !active) return;
        const json = await res.json();
        if (active && Array.isArray(json.crops)) {
          setMandiCropSuggestions(json.crops);
        }
      } catch {
        // non-blocking
      }
    }, 140);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [activeTab, mandiCropSearch]);

  // Subscribe to Authenticated User's Orders, Favorites & Notifications
  useEffect(() => {
    if (!user?.uid) {
      setBuyerOrders([]);
      setSellerOrders([]);
      setSavedIds([]);
      setNotifications([]);
      return;
    }
    const unsubOrders = marketplaceFirestore.subscribeUserOrders(user.uid, (b, s) => {
      setBuyerOrders(b);
      setSellerOrders(s);
    });
    const unsubSaved = marketplaceFirestore.subscribeSavedProducts(user.uid, setSavedIds);
    const unsubNotifs = marketplaceFirestore.subscribeNotifications(user.uid, setNotifications);
    return () => {
      unsubOrders();
      unsubSaved();
      unsubNotifs();
    };
  }, [user?.uid]);

  const allProducts = useMemo(() => {
    return [...liveProducts, ...REFERENCE_SAMPLE_PRODUCTS];
  }, [liveProducts]);

  // Marketplace Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | UniversalProductCategory>('All');
  const [gradeFilter, setGradeFilter] = useState('All');
  const [maxPriceFilter, setMaxPriceFilter] = useState('');
  const [radiusKm, setRadiusKm] = useState<number>(2500);
  const [organicOnly, setOrganicOnly] = useState(false);
  const [wholesaleOnly, setWholesaleOnly] = useState(false);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<MarketplaceProduct | null>(null);

  // District selector modal
  const [showDistrictModal, setShowDistrictModal] = useState(false);
  const [districtSearch, setDistrictSearch] = useState('');

  // Mandi Prices & Radar state
  const [selectedCrop, setSelectedCrop] = useState('Tomato');
  const [priceRecords, setPriceRecords] = useState<PriceRecord[]>([]);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [priceSourceInfo, setPriceSourceInfo] = useState<{
    isLive: boolean;
    source: string;
    dataStatusLabel: string;
  }>({
    isLive: false,
    source: 'AGMARKNET Historical Reference Benchmark (DMI)',
    dataStatusLabel: 'Historical Reference Benchmark (Live AGMARKNET feed unavailable)',
  });
  const [selectedMarketId, setSelectedMarketId] = useState('');
  const [buyerStatusFilter, setBuyerStatusFilter] = useState<'all' | 'verified_only' | 'fpo_only'>('all');

  useEffect(() => {
    let active = true;
    setLoadingPrices(true);
    marketService
      .getMarketPrices({
        latitude: location?.latitude,
        longitude: location?.longitude,
        crop: selectedCrop,
        radiusKm,
      })
      .then((res) => {
        if (!active) return;
        setPriceRecords(res.prices);
        setPriceSourceInfo({
          isLive: res.isLive,
          source: res.source,
          dataStatusLabel: res.dataStatusLabel,
        });
        if (res.prices.length > 0) {
          setSelectedMarketId((prev) => prev || res.prices[0].marketId);
        }
      })
      .finally(() => {
        if (active) setLoadingPrices(false);
      });
    return () => {
      active = false;
    };
  }, [selectedCrop, location?.latitude, location?.longitude, radiusKm]);

  const nearbyMarkets = useMemo(() => {
    if (!location) return [];
    return marketService.getNearbyMarkets(location.latitude, location.longitude, {
      crop: selectedCrop,
      radiusKm,
    });
  }, [location, selectedCrop, radiusKm]);

  const verifiedBuyers: Buyer[] = useMemo(() => {
    return marketService.getBuyers({
      crop: selectedCrop,
      latitude: location?.latitude,
      longitude: location?.longitude,
      radiusKm,
      statusFilter: buyerStatusFilter,
    });
  }, [selectedCrop, location?.latitude, location?.longitude, radiusKm, buyerStatusFilter]);

  const marketInsight = useMemo(
    () => marketService.calculateMarketIntelligence(priceRecords, location?.district),
    [priceRecords, location?.district],
  );

  // Filtered Products with distance computation
  const enrichedProducts = useMemo(() => {
    return allProducts.map((p) => {
      const distanceKm =
        location && typeof p.approxLat === 'number' && typeof p.approxLng === 'number'
          ? haversineDistanceKm(location.latitude, location.longitude, p.approxLat, p.approxLng)
          : undefined;
      return { product: p, distanceKm };
    });
  }, [allProducts, location]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const maxP = maxPriceFilter ? Number(maxPriceFilter) : null;

    return enrichedProducts
      .filter(({ product, distanceKm }) => {
        if (!matchesUniversalCategory(product.category, categoryFilter)) return false;
        if (gradeFilter !== 'All' && product.qualityGrade !== gradeFilter) return false;
        if (organicOnly && !product.organicCertified) return false;
        if (wholesaleOnly && !product.wholesaleAvailable) return false;
        if (favoritesOnly && !savedIds.includes(product.id)) return false;
        if (maxP && Number.isFinite(maxP) && product.pricePerUnit > maxP) return false;
        if (radiusKm > 0 && radiusKm < 2000 && typeof distanceKm === 'number' && distanceKm > radiusKm) {
          return false;
        }
        if (q) {
          const hay = `${product.name} ${product.variety} ${product.category} ${product.district} ${product.state} ${product.sellerName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999));
  }, [
    enrichedProducts,
    searchQuery,
    categoryFilter,
    gradeFilter,
    maxPriceFilter,
    radiusKm,
    organicOnly,
    wholesaleOnly,
    favoritesOnly,
    savedIds,
  ]);

  const unreadNotifCount = notifications.filter((n) => !n.read).length;

  const handleToggleFavorite = async (productId: string) => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    const currently = savedIds.includes(productId);
    try {
      await marketplaceFirestore.toggleSavedProduct(productId, currently);
    } catch {
      // handled in helper
    }
  };

  const handleAddToCart = (
    product: MarketplaceProduct,
    quantity = 1,
    orderType: 'cod_order' | 'bulk_enquiry' = activeRole === 'wholesaler' ? 'bulk_enquiry' : 'cod_order',
  ) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + quantity, orderType };
        return copy;
      }
      return [...prev, { product, quantity, orderType }];
    });
  };

  const filteredDistricts = useMemo(() => {
    const q = districtSearch.trim().toLowerCase();
    if (!q) return ALL_INDIAN_AGRICULTURAL_DISTRICTS.slice(0, 24);
    return ALL_INDIAN_AGRICULTURAL_DISTRICTS.filter(
      (d) =>
        d.district.toLowerCase().includes(q) ||
        d.state.toLowerCase().includes(q),
    ).slice(0, 30);
  }, [districtSearch]);

  const selectedMarketRecord = priceRecords.find((p) => p.marketId === selectedMarketId) || priceRecords[0];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-3 pt-2 pb-20 sm:px-5">
      {/* Top Marketplace Header */}
      <header className="rounded-2xl border border-[#DCE5DD] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wider text-[#176B4D] uppercase">
              <Store className="h-4 w-4" />
              KRISHI RAKSHAK 2.0
            </p>
            <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[#14261E] sm:text-3xl">
              {t('mkt.title')}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#556B60]">{t('mkt.subtitle')}</p>
          </div>

          {/* Action cluster: Location + Notifications + Cart */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowDistrictModal(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] px-3 text-xs font-semibold text-[#14261E] hover:bg-white"
            >
              <MapPin className="h-4 w-4 text-[#176B4D]" />
              <span>{location ? `${location.district}, ${location.state}` : 'Select District'}</span>
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowNotifPanel((v) => !v)}
                aria-label={t('mkt.notifications')}
                className="relative inline-flex h-[42px] w-[42px] items-center justify-center rounded-xl border border-[#DCE5DD] bg-white text-[#14261E] hover:bg-[#F7F5ED]"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#C83E2B] px-1 text-[10px] font-bold text-white tabular-nums">
                    {unreadNotifCount}
                  </span>
                )}
              </button>

              {showNotifPanel && (
                <div className="absolute right-0 z-30 mt-2 w-80 rounded-2xl border border-[#DCE5DD] bg-white p-4 shadow-lg">
                  <div className="flex items-center justify-between border-b border-[#E5ECE6] pb-2">
                    <span className="text-xs font-bold text-[#14261E] uppercase">
                      {t('mkt.notifications')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowNotifPanel(false)}
                      className="text-[#556B60]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#5E7469]">
                        {t('mkt.noNotifications')}
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            marketplaceFirestore.markNotificationRead(n.id);
                            setShowNotifPanel(false);
                            setActiveTab(n.type === 'order_new' || n.type === 'enquiry_new' ? 'seller' : 'orders');
                          }}
                          className={`block w-full rounded-xl p-2.5 text-left text-xs ${
                            n.read ? 'bg-[#FAFBF9] text-[#556B60]' : 'bg-[#EAF5EF] text-[#14261E]'
                          }`}
                        >
                          <strong className="block">{n.title}</strong>
                          <span className="mt-0.5 block opacity-85">{n.message}</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#176B4D] px-3.5 text-xs font-semibold text-white hover:bg-[#12563E]"
            >
              <ShoppingCart className="h-4 w-4" />
              <span>{t('mkt.cart')}</span>
              <span className="rounded-md bg-white/20 px-1.5 py-0.5 tabular-nums">
                {cart.length}
              </span>
            </button>
          </div>
        </div>

        {/* Multi-Role Switcher + Optional Non-Blocking Sign-In */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E9EFEA] pt-4">
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] p-1">
            {(
              [
                ['farmer', t('mkt.roleFarmer')],
                ['buyer', t('mkt.roleBuyer')],
                ['wholesaler', t('mkt.roleWholesaler')],
              ] as Array<[MarketplaceRole, string]>
            ).map(([role, label]) => (
              <button
                key={role}
                type="button"
                onClick={() => setActiveRole(role)}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                  activeRole === role
                    ? 'bg-[#176B4D] text-white'
                    : 'text-[#2A4237] hover:bg-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!user ? (
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              disabled={signingIn}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-[#176B4D] bg-[#F4FAF6] px-3.5 text-xs font-semibold text-[#176B4D] hover:bg-[#EAF5EF]"
            >
              {t('mkt.signInBtn')}
            </button>
          ) : (
            <span className="text-xs font-medium text-[#395146]">
              Signed in as <strong className="text-[#14261E]">{user.displayName || user.email}</strong>
            </span>
          )}
        </div>

        {/* Main Marketplace Intelligence Navigation Tabs */}
        <nav className="mt-4 flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['marketplace', t('mkt.tabMarketplace'), Store],
              ['catalogue', `Crop Catalogue (${catalogueTotalCount}+)`, Sprout],
              ['predictor', 'AI Price Predictor', TrendingUp],
              ['intelligence', 'Market Intelligence', ShieldCheck],
              ['radar', 'Nearby GPS Map', MapPin],
              ['prices', t('mkt.tabPrices'), Building2],
              ['seller', t('mkt.tabSellerStudio'), Layers],
              ['assistant', t('mkt.tabAiAssistant'), Sparkles],
              ['orders', `${t('mkt.tabOrdersCart')}${cart.length > 0 ? ` (${cart.length})` : ''}`, ShoppingCart],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
                activeTab === id
                  ? 'border-[#176B4D] bg-[#176B4D] text-white'
                  : 'border-[#DCE5DD] bg-white text-[#2A4237] hover:bg-[#F7F5ED]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </header>

      {/* TAB 1: MARKETPLACE DASHBOARD */}
      {activeTab === 'marketplace' && (
        <div className="space-y-5">
          {/* Today's Market Highlights Strip */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
              <span className="text-[11px] font-semibold tracking-wide text-[#5E7469] uppercase">
                {t('mkt.highlightsTitle')} · {selectedCrop}
              </span>
              <p className="mt-1 text-xl font-bold text-[#176B4D] tabular-nums">
                {marketInsight.bestModalPrice
                  ? `₹${marketInsight.bestModalPrice.toLocaleString('en-IN')}`
                  : '—'}
                <span className="ml-1 text-xs font-normal text-[#556B60]">/ quintal</span>
              </p>
              <p className="mt-0.5 truncate text-xs text-[#556B60]">
                {marketInsight.bestMarketName || priceSourceInfo.dataStatusLabel}
              </p>
            </div>

            <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
              <span className="text-[11px] font-semibold tracking-wide text-[#5E7469] uppercase">
                {t('mkt.featuredListings')}
              </span>
              <p className="mt-1 text-xl font-bold text-[#14261E] tabular-nums">
                {filteredProducts.length}
              </p>
              <p className="mt-0.5 text-xs text-[#556B60]">
                {liveProducts.length} live Firestore · {REFERENCE_SAMPLE_PRODUCTS.length} {t('mkt.referenceSample').toLowerCase()}
              </p>
            </div>

            <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
              <span className="text-[11px] font-semibold tracking-wide text-[#5E7469] uppercase">
                {t('mkt.nearbySellers')}
              </span>
              <p className="mt-1 text-xl font-bold text-[#14261E] tabular-nums">
                {sellerProfiles.length + 4}
              </p>
              <p className="mt-0.5 text-xs text-[#556B60]">
                {location ? `${location.district}, ${location.state}` : 'Pan-India Agri Network'}
              </p>
            </div>
          </section>

          {/* Search & Multi-Facet Filter Bar */}
          <section className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#5E7469]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('mkt.searchPlaceholder')}
                  className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] pr-3 pl-10 text-sm text-[#14261E] focus:border-[#176B4D] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowFilters((v) => !v)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold ${
                  showFilters
                    ? 'border-[#176B4D] bg-[#EAF5EF] text-[#176B4D]'
                    : 'border-[#DCE5DD] bg-white text-[#2A4237]'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
              </button>

              <button
                type="button"
                onClick={() => setOrganicOnly((v) => !v)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                  organicOnly
                    ? 'border-[#176B4D] bg-[#176B4D] text-white'
                    : 'border-[#DCE5DD] bg-white text-[#2A4237]'
                }`}
              >
                <Leaf className="h-3.5 w-3.5" />
                {t('mkt.filterOrganic')}
              </button>

              <button
                type="button"
                onClick={() => setWholesaleOnly((v) => !v)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                  wholesaleOnly
                    ? 'border-[#176B4D] bg-[#176B4D] text-white'
                    : 'border-[#DCE5DD] bg-white text-[#2A4237]'
                }`}
              >
                <Truck className="h-3.5 w-3.5" />
                {t('mkt.filterWholesale')}
              </button>

              <button
                type="button"
                onClick={() => setFavoritesOnly((v) => !v)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                  favoritesOnly
                    ? 'border-[#C83E2B] bg-[#FFF5F2] text-[#C83E2B]'
                    : 'border-[#DCE5DD] bg-white text-[#2A4237]'
                }`}
              >
                <Heart className="h-3.5 w-3.5" />
                {t('mkt.filterFavorites')} ({savedIds.length})
              </button>
            </div>

            {/* Category Bar + Trending Crops */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                    categoryFilter === cat
                      ? 'bg-[#176B4D] text-white'
                      : 'bg-[#F7F5ED] text-[#395146] hover:bg-[#EAF1EB]'
                  }`}
                >
                  {cat === 'All' ? t('mkt.allCategories') : cat}
                </button>
              ))}
            </div>

            {showFilters && (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#E9EFEA] pt-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#395146]">
                    {t('mkt.filterMaxPrice')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={maxPriceFilter}
                    onChange={(e) => setMaxPriceFilter(e.target.value)}
                    placeholder="e.g. 3000"
                    className="min-h-[40px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#395146]">
                    {t('mkt.filterGrade')}
                  </label>
                  <select
                    value={gradeFilter}
                    onChange={(e) => setGradeFilter(e.target.value)}
                    className="min-h-[40px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
                  >
                    <option value="All">{t('mkt.allGrades')}</option>
                    <option value="Export Quality">Export Quality</option>
                    <option value="Grade A">Grade A</option>
                    <option value="Grade B">Grade B</option>
                    <option value="Grade C">Grade C</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#395146]">
                    {t('mkt.filterRadius')}
                  </label>
                  <select
                    value={radiusKm}
                    onChange={(e) => setRadiusKm(Number(e.target.value))}
                    className="min-h-[40px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
                  >
                    {GPS_RADIUS_PRESETS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.value >= 2000 ? 'All India' : `Within ${opt.label}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCategoryFilter('All');
                      setGradeFilter('All');
                      setMaxPriceFilter('');
                      setRadiusKm(2500);
                      setOrganicOnly(false);
                      setWholesaleOnly(false);
                      setFavoritesOnly(false);
                    }}
                    className="min-h-[40px] w-full rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] text-xs font-semibold text-[#14261E] hover:bg-white"
                  >
                    {t('mkt.clearFilters')}
                  </button>
                </div>
              </div>
            )}

            {/* Trending Crops Quick-Jump */}
            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E9EFEA] pt-3 text-xs">
              <span className="font-semibold text-[#5E7469]">{t('mkt.trendingCrops')}:</span>
              {TRENDING_CROPS.map((crop) => (
                <button
                  key={crop}
                  type="button"
                  onClick={() => {
                    setSelectedCrop(crop);
                    setSearchQuery(crop.split(' ')[0]);
                  }}
                  className="font-medium text-[#176B4D] underline-offset-2 hover:underline"
                >
                  {crop}
                </button>
              ))}
            </div>
          </section>

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE5DD] bg-white p-10 text-center">
              <Sprout className="mx-auto h-9 w-9 text-[#5E7469]" />
              <p className="mt-2 text-sm font-medium text-[#395146]">{t('mkt.noProductsFound')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredProducts.map(({ product, distanceKm }) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  distanceKm={distanceKm}
                  isFavorite={savedIds.includes(product.id)}
                  onToggleFavorite={handleToggleFavorite}
                  onOpenDetail={setSelectedProduct}
                  onQuickAdd={(p) => handleAddToCart(p, 1)}
                />
              ))}
            </div>
          )}

          {/* Registered Nearby Farmers & Sellers Strip */}
          {sellerProfiles.length > 0 && (
            <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
              <h3 className="text-base font-bold text-[#14261E]">{t('mkt.nearbySellers')}</h3>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {sellerProfiles.slice(0, 6).map((sp) => (
                  <div
                    key={sp.userId}
                    className="rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#14261E]">
                        {sp.businessName || sp.displayName}
                      </span>
                      {sp.verificationStatus === 'verified' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#176B4D]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {t('mkt.verifiedSeller')}
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#6B7E74]">
                          {t('mkt.unverifiedSeller')}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#556B60]">
                      {sp.district}, {sp.state} · {sp.role}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: MANDI PRICES & HISTORICAL TRENDS */}
      {activeTab === 'prices' && (
        <div className="space-y-5">
          {/* Transparent Data Source Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs ${
              priceSourceInfo.isLive
                ? 'border-[#BFE0CE] bg-[#EAF5EF] text-[#144D38]'
                : 'border-[#E6DFC8] bg-[#FCFBF6] text-[#5B4B2A]'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>
                {priceSourceInfo.isLive ? t('mkt.priceSourceLive') : priceSourceInfo.dataStatusLabel}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <input
                  type="text"
                  value={showMandiCropPicker ? mandiCropSearch : selectedCrop}
                  onFocus={() => {
                    setMandiCropSearch('');
                    setShowMandiCropPicker(true);
                  }}
                  onBlur={() => window.setTimeout(() => setShowMandiCropPicker(false), 180)}
                  onChange={(e) => {
                    setMandiCropSearch(e.target.value);
                    setShowMandiCropPicker(true);
                  }}
                  placeholder={`Search ${catalogueTotalCount}+ crops...`}
                  className="min-h-[38px] w-52 rounded-xl border border-[#DCE5DD] bg-white px-3 text-xs font-semibold text-[#14261E] focus:border-[#176B4D] focus:outline-none"
                />
                {showMandiCropPicker && (
                  <div className="absolute right-0 z-30 mt-1 max-h-60 w-64 overflow-y-auto rounded-xl border border-[#DCE5DD] bg-white shadow-lg">
                    {(mandiCropSuggestions.length > 0
                      ? mandiCropSuggestions
                      : AGRICULTURAL_CROPS.map((c) => ({
                          id: c.id,
                          name: c.name,
                          category: 'Vegetables' as UniversalProductCategory,
                          kannadaName: '',
                        }))
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onMouseDown={() => {
                          setSelectedCrop(item.name);
                          setMandiCropSearch(item.name);
                          setShowMandiCropPicker(false);
                        }}
                        className="block w-full border-b border-[#F1F5F2] px-3 py-2 text-left text-xs last:border-b-0 hover:bg-[#EAF5EF]"
                      >
                        <strong className="block text-[#14261E]">{item.name}</strong>
                        {item.kannadaName && (
                          <span className="text-[11px] text-[#5E7469]">{item.kannadaName}</span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => requestLocation()}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-[#DCE5DD] bg-white px-3 text-xs font-semibold text-[#14261E]"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${locationStatus === 'detecting' ? 'animate-spin' : ''}`} />
                GPS
              </button>
            </div>
          </div>

          {/* Historical Trend Chart */}
          <PriceTrendChart
            crop={selectedCrop}
            marketId={selectedMarketRecord?.marketId}
            marketName={selectedMarketRecord?.marketName}
          />

          {/* Mandi Comparison Table */}
          <section className="overflow-hidden rounded-2xl border border-[#DCE5DD] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5ECE6] px-5 py-3.5">
              <div>
                <h3 className="text-base font-bold text-[#14261E]">
                  {selectedCrop} · APMC Price Comparison ({priceRecords.length})
                </h3>
                {marketInsight.transportAdjustedRecommendation && (
                  <p className="mt-0.5 text-xs text-[#556B60]">
                    {marketInsight.transportAdjustedRecommendation}
                  </p>
                )}
              </div>
            </div>

            {loadingPrices ? (
              <div className="space-y-2 p-5">
                <div className="h-12 animate-pulse rounded-xl bg-[#F3F6F3]" />
                <div className="h-12 animate-pulse rounded-xl bg-[#F3F6F3]" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#E5ECE6] bg-[#FAFBF9] text-[11px] font-semibold text-[#5E7469] uppercase">
                    <tr>
                      <th className="px-4 py-3">Mandi / District</th>
                      <th className="px-4 py-3 text-right">{t('mkt.minPrice')}</th>
                      <th className="px-4 py-3 text-right">{t('mkt.modalPrice')}</th>
                      <th className="px-4 py-3 text-right">{t('mkt.maxPrice')}</th>
                      <th className="px-4 py-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E9EFEA]">
                    {priceRecords.map((rec) => (
                      <tr
                        key={rec.id}
                        onClick={() => setSelectedMarketId(rec.marketId)}
                        className={`cursor-pointer transition-colors hover:bg-[#F4FAF6] ${
                          selectedMarketId === rec.marketId ? 'bg-[#F4FAF6]' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <span className="block font-semibold text-[#14261E]">
                            {rec.marketName}
                          </span>
                          <span className="text-xs text-[#5E7469]">
                            {rec.district}, {rec.state} · {rec.variety}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-[#395146] tabular-nums">
                          ₹{rec.minimumPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-[#176B4D] tabular-nums">
                          ₹{rec.modalPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right font-medium text-[#395146] tabular-nums">
                          ₹{rec.maximumPrice.toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-3 text-right text-xs text-[#5E7469] tabular-nums">
                          {rec.date}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <GeminiMarketCard cropName={selectedCrop} prices={priceRecords.slice(0, 6)} />
        </div>
      )}

      {/* TAB: UNIVERSAL AGRICULTURAL CROP CATALOGUE */}
      {activeTab === 'catalogue' && (
        <CropCatalogueBrowser
          customFirestoreCrops={customFirestoreCrops}
          onBrowseListingsForCrop={(cropName, category) => {
            setSelectedCrop(cropName);
            setSearchQuery(cropName.split(' (')[0]);
            setCategoryFilter(category);
            setActiveTab('marketplace');
          }}
          onPredictCropPrice={(cropName) => {
            setSelectedCrop(cropName);
            setActiveTab('predictor');
          }}
          onAskAiPriceAssistant={(cropName) => {
            setSelectedCrop(cropName);
            setActiveTab('assistant');
          }}
          onSellThisCrop={(crop) => {
            setPreselectedCropToSell(crop);
            setActiveTab('seller');
          }}
        />
      )}

      {/* TAB: STATISTICAL AI CROP PRICE PREDICTOR */}
      {activeTab === 'predictor' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE5DD] bg-[#FAFBF9] px-4 py-3 text-xs">
            <span className="font-medium text-[#395146]">
              Dedicated standalone forecast workspace available at{' '}
              <strong className="text-[#176B4D]">/marketplace/price-predictor</strong>
            </span>
            <Link
              href="/marketplace/price-predictor"
              className="font-semibold text-[#176B4D] underline hover:text-[#12563E]"
            >
              Open Full-Page Predictor &rarr;
            </Link>
          </div>
          <PricePredictorView
            initialCrop={selectedCrop}
            initialMarketId={selectedMarketId}
          />
        </div>
      )}

      {/* TAB: KRISHI MARKET INTELLIGENCE */}
      {activeTab === 'intelligence' && (
        <MarketIntelligencePanel
          selectedCrop={selectedCrop}
          userLocation={
            location
              ? {
                  latitude: location.latitude,
                  longitude: location.longitude,
                  district: location.district,
                  state: location.state,
                }
              : null
          }
          priceRecords={priceRecords}
          nearbyMarkets={nearbyMarkets}
          buyers={verifiedBuyers}
          products={allProducts}
          onOpenPredictor={(crop, marketId) => {
            setSelectedCrop(crop);
            if (marketId) setSelectedMarketId(marketId);
            setActiveTab('predictor');
          }}
        />
      )}

      {/* TAB 3: AI PRICE ASSISTANT */}
      {activeTab === 'assistant' && (
        <AiPriceAssistant
          selectedCrop={selectedCrop}
          priceRecords={priceRecords}
          products={allProducts}
        />
      )}

      {/* TAB 4: ORDERS & CART */}
      {activeTab === 'orders' && (
        <OrdersCartPanel
          cart={cart}
          onUpdateQty={(productId, qty) =>
            setCart((prev) =>
              prev.map((item) => (item.product.id === productId ? { ...item, quantity: qty } : item)),
            )
          }
          onRemoveItem={(productId) =>
            setCart((prev) => prev.filter((item) => item.product.id !== productId))
          }
          onClearCart={() => setCart([])}
          buyerOrders={buyerOrders}
        />
      )}

      {/* TAB 5: SELLER STUDIO */}
      {activeTab === 'seller' && (
        <SellerDashboard
          allProducts={allProducts}
          sellerOrders={sellerOrders}
          preselectedCrop={preselectedCropToSell}
          onClearPreselectedCrop={() => setPreselectedCropToSell(null)}
        />
      )}

      {/* TAB 6: GPS NEARBY AGRICULTURAL MARKETPLACE MAP & VERIFIED BUYERS */}
      {activeTab === 'radar' && (
        <div className="space-y-5">
          {/* GPS Permission + Exact Distance Radius Filter Bar (5, 10, 25, 50, 100 km) */}
          <section className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#14261E]">
                  GPS-Based Nearby Agricultural Marketplace
                </h3>
                <p className="text-xs text-[#556B60]">
                  {location
                    ? `Centered on ${location.placeName || location.district}, ${location.state} · Showing ${nearbyMarkets.length} APMC mandis, ${filteredProducts.length} sellers & ${verifiedBuyers.length} buyers`
                    : 'Enable GPS or select your district to discover nearby sellers, mandis, and buyers'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => requestLocation()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#176B4D] px-3.5 text-xs font-semibold text-white hover:bg-[#12563E]"
                >
                  <RotateCcw className={`h-3.5 w-3.5 ${locationStatus === 'detecting' ? 'animate-spin' : ''}`} />
                  Detect Live GPS
                </button>
                <button
                  type="button"
                  onClick={() => setShowDistrictModal(true)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] px-3 text-xs font-semibold text-[#14261E]"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#176B4D]" /> Manual District
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#E9EFEA] pt-3">
              <span className="mr-1 text-xs font-semibold text-[#5E7469]">Distance Filter:</span>
              {GPS_RADIUS_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setRadiusKm(preset.value)}
                  className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                    radiusKm === preset.value
                      ? 'bg-[#176B4D] text-white'
                      : 'bg-[#F7F5ED] text-[#2A4237] hover:bg-[#EAF1EB]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </section>

          {location && (
            <MarketplaceMap
              userLocation={{
                latitude: location.latitude,
                longitude: location.longitude,
                placeName: location.placeName || location.district,
                district: location.district,
                state: location.state,
              }}
              nearbyMarkets={nearbyMarkets}
              priceRecords={priceRecords}
              buyers={verifiedBuyers}
              products={filteredProducts.map((ep) => ep.product)}
              radiusKm={radiusKm}
              selectedMarketId={selectedMarketId}
              onSelectMarket={(marketId) => setSelectedMarketId(marketId)}
              onSelectProduct={(p) => setSelectedProduct(p)}
              selectedCrop={selectedCrop}
            />
          )}

          <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#14261E]">
                  Institutional Buyers, FPOs & Processors ({verifiedBuyers.length})
                </h3>
                <p className="text-xs text-[#556B60]">
                  Bulk procurement directory for {selectedCrop}
                </p>
              </div>
              <div className="flex gap-1.5">
                {(
                  [
                    ['all', 'All'],
                    ['verified_only', 'Verified'],
                    ['fpo_only', 'FPOs'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setBuyerStatusFilter(val)}
                    className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold ${
                      buyerStatusFilter === val
                        ? 'bg-[#176B4D] text-white'
                        : 'bg-[#F7F5ED] text-[#2A4237]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {verifiedBuyers.map((buyer) => (
                <article
                  key={buyer.id}
                  className="rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-[#14261E]">{buyer.companyName}</h4>
                      <p className="text-xs text-[#556B60]">
                        <Building2 className="mr-1 inline h-3.5 w-3.5" />
                        {buyer.buyerType} · {buyer.location.district}, {buyer.location.state}
                      </p>
                    </div>
                    <span className="text-sm font-bold text-[#176B4D] tabular-nums">
                      {buyer.offeredPriceRange}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-[#395146]">
                    Wanted: <strong>{buyer.cropWanted}</strong> ({buyer.varietyPreference}) · Qty:{' '}
                    {buyer.requiredQuantity}
                  </p>
                  <p className="mt-1 text-xs text-[#5E7469]">Terms: {buyer.paymentTerms}</p>
                  {buyer.contactPhone && (
                    <a
                      href={`tel:${buyer.contactPhone}`}
                      className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#176B4D] bg-white px-3 text-xs font-semibold text-[#176B4D] hover:bg-[#EAF5EF]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      {buyer.contactPhone}
                    </a>
                  )}
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={selectedProduct}
        isFavorite={selectedProduct ? savedIds.includes(selectedProduct.id) : false}
        onToggleFavorite={handleToggleFavorite}
        onAddToCart={(p, q, orderType) => {
          handleAddToCart(p, q, orderType);
          setActiveTab('orders');
        }}
        onClose={() => setSelectedProduct(null)}
        distanceKm={
          selectedProduct &&
          location &&
          typeof selectedProduct.approxLat === 'number' &&
          typeof selectedProduct.approxLng === 'number'
            ? haversineDistanceKm(
                location.latitude,
                location.longitude,
                selectedProduct.approxLat,
                selectedProduct.approxLng,
              )
            : undefined
        }
      />

      {/* District Picker Modal */}
      {showDistrictModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1A14]/60 p-4 backdrop-blur-xs">
          <div className="max-h-[82vh] w-full max-w-md overflow-hidden rounded-2xl border border-[#DCE5DD] bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#E5ECE6] px-4 py-3">
              <h3 className="text-sm font-bold text-[#14261E]">Select Agricultural District</h3>
              <button
                type="button"
                onClick={() => setShowDistrictModal(false)}
                className="rounded-lg p-1.5 text-[#556B60]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4">
              <input
                type="search"
                value={districtSearch}
                onChange={(e) => setDistrictSearch(e.target.value)}
                placeholder="Search district or state..."
                className="min-h-[42px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
              <div className="mt-3 max-h-72 space-y-1 overflow-y-auto">
                {filteredDistricts.map((d: DistrictLocationEntry) => (
                  <button
                    key={`${d.district}-${d.state}`}
                    type="button"
                    onClick={() => {
                      selectManualLocation(d);
                      setShowDistrictModal(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm hover:bg-[#F4FAF6]"
                  >
                    <span className="font-semibold text-[#14261E]">{d.district}</span>
                    <span className="text-xs text-[#5E7469]">{d.state}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
