import { useState, useEffect, type FormEvent, type ChangeEvent } from 'react';
import {
  Plus,
  Upload,
  Trash2,
  Edit3,
  ShieldCheck,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Package,
  Store,
  X,
  Truck,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useFirebaseAuth, type MarketplaceRole } from '@/components/firebase-auth-context';
import { useLocationService } from '@/components/location-context';
import {
  marketplaceFirestore,
  uploadMarketplacePhoto,
  validateMarketplacePhotoFile,
  UNIVERSAL_CATEGORIES_LIST,
  type MarketplaceProduct,
  type MarketplaceOrder,
  type ProductCategory,
  type UniversalProductCategory,
  type ProductQualityGrade,
  type ProductUnit,
  type DeliveryOption,
  type OrderStatus,
} from '@/lib/marketplace-firestore';
import type { CatalogueCropItem } from './crop-catalogue-browser';
import { CropVisual } from './crop-visual';

interface SellerDashboardProps {
  allProducts: MarketplaceProduct[];
  sellerOrders: MarketplaceOrder[];
  preselectedCrop?: CatalogueCropItem | null;
  onClearPreselectedCrop?: () => void;
}

const CATEGORIES: UniversalProductCategory[] = UNIVERSAL_CATEGORIES_LIST;

const GRADES: ProductQualityGrade[] = ['Grade A', 'Grade B', 'Grade C', 'Export Quality'];
const ALL_UNITS: ProductUnit[] = ['quintal', 'kg', 'tonne', 'crate', 'dozen', 'bag', 'bundle', 'sapling'];

const NEXT_STATUS_MAP: Partial<Record<OrderStatus, OrderStatus>> = {
  Pending: 'Accepted',
  Accepted: 'Processing',
  Processing: 'Shipped',
  Shipped: 'Delivered',
};

export function SellerDashboard({
  allProducts,
  sellerOrders,
  preselectedCrop,
  onClearPreselectedCrop,
}: SellerDashboardProps) {
  const { t } = useI18n();
  const {
    user,
    signingIn,
    signInWithGoogle,
    sellerProfile,
    refreshSellerProfile,
    activeRole,
  } = useFirebaseAuth();
  const { location } = useLocationService();

  const [subTab, setSubTab] = useState<'listings' | 'orders' | 'profile' | 'catalogue'>('listings');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  // Listing form fields (connected to Universal Crop Catalogue)
  const [cropId, setCropId] = useState<string>('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ProductCategory>('Vegetables');
  const [variety, setVariety] = useState('');
  const [suggestedVarieties, setSuggestedVarieties] = useState<string[]>([]);
  const [suggestedUnits, setSuggestedUnits] = useState<ProductUnit[]>(ALL_UNITS);
  const [cropSuggestions, setCropSuggestions] = useState<CatalogueCropItem[]>([]);
  const [showCropDropdown, setShowCropDropdown] = useState(false);

  const [qualityGrade, setQualityGrade] = useState<ProductQualityGrade>('Grade A');
  const [quantityAvailable, setQuantityAvailable] = useState('20');
  const [unit, setUnit] = useState<ProductUnit>('quintal');
  const [pricePerUnit, setPricePerUnit] = useState('');
  const [wholesaleAvailable, setWholesaleAvailable] = useState(false);
  const [minWholesaleQty, setMinWholesaleQty] = useState('10');
  const [wholesalePricePerUnit, setWholesalePricePerUnit] = useState('');
  const [district, setDistrict] = useState(location?.district || 'Bengaluru Rural');
  const [stateName, setStateName] = useState(location?.state || 'Karnataka');
  const [harvestDate, setHarvestDate] = useState('');
  const [organicCertified, setOrganicCertified] = useState(false);
  const [organicCertRef, setOrganicCertRef] = useState('');
  const [deliveryOptions, setDeliveryOptions] = useState<DeliveryOption>('both');
  const [deliveryRadiusKm, setDeliveryRadiusKm] = useState('100');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Admin / Dynamic Crop Catalogue addition form
  const [newCropName, setNewCropName] = useState('');
  const [newCropScientific, setNewCropScientific] = useState('');
  const [newCropCategory, setNewCropCategory] = useState<UniversalProductCategory>('Vegetables');
  const [newCropKannada, setNewCropKannada] = useState('');
  const [newCropHindi, setNewCropHindi] = useState('');
  const [newCropVarieties, setNewCropVarieties] = useState('');
  const [newCropPackaging, setNewCropPackaging] = useState('50kg standard agricultural bags');
  const [newCropKarnataka, setNewCropKarnataka] = useState(true);
  const [addingCrop, setAddingCrop] = useState(false);

  const applySelectedCatalogueCrop = (crop: CatalogueCropItem) => {
    setCropId(crop.id);
    setName(crop.name);
    setCategory(crop.category);
    setSuggestedVarieties(crop.varieties || []);
    if (crop.varieties?.[0]) setVariety(crop.varieties[0]);
    const validUnits = (crop.supportedUnits || []).filter((u): u is ProductUnit =>
      ALL_UNITS.includes(u as ProductUnit),
    );
    setSuggestedUnits(validUnits.length > 0 ? validUnits : ALL_UNITS);
    if (validUnits[0]) setUnit(validUnits[0]);
    setShowCropDropdown(false);
  };

  useEffect(() => {
    if (preselectedCrop) {
      setSubTab('listings');
      setShowForm(true);
      applySelectedCatalogueCrop(preselectedCrop);
      onClearPreselectedCrop?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preselectedCrop]);

  // Live autocomplete query against Universal Crop Catalogue
  useEffect(() => {
    if (!showForm) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams({ autocomplete: 'true', limit: '10' });
        if (name.trim()) params.set('search', name.trim());
        else if (category) params.set('category', category);
        const res = await fetch(`/api/market/crops?${params.toString()}`);
        if (!res.ok || !active) return;
        const json = await res.json();
        if (active && Array.isArray(json.crops)) {
          setCropSuggestions(json.crops);
        }
      } catch {
        // ignore
      }
    }, 150);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [name, category, showForm]);

  const handleAddDynamicCrop = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCropName.trim()) return;
    setAddingCrop(true);
    setFeedback(null);
    const varietiesArr = newCropVarieties
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      // 1. Add to backend Universal Crop Catalogue API (also syncs to Neon if DATABASE_URL is configured)
      const res = await fetch('/api/market/crops', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newCropName.trim(),
          scientificName: newCropScientific.trim(),
          category: newCropCategory,
          kannadaName: newCropKannada.trim(),
          hindiName: newCropHindi.trim(),
          varieties: varietiesArr,
          packaging: newCropPackaging.trim(),
          isKarnatakaSpecialty: newCropKarnataka,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Could not add crop to catalogue.');
      }
      // 2. If signed-in user is admin, also persist to Firestore /crop_catalogue for real-time cross-session sync
      if (user?.email === 'rixhiii27@gmail.com') {
        await marketplaceFirestore
          .addCropToCatalogue({
            name: newCropName.trim(),
            scientificName: newCropScientific.trim(),
            category: newCropCategory,
            kannadaName: newCropKannada.trim(),
            hindiName: newCropHindi.trim(),
            varieties: varietiesArr,
            packaging: newCropPackaging.trim(),
            isKarnatakaSpecialty: newCropKarnataka,
          })
          .catch(() => {
            /* non-admin or offline safe fallback */
          });
      }
      setFeedback({
        type: 'ok',
        msg: `"${json.crop.name}" added to the Universal Crop Catalogue (${json.crop.category}) and is immediately available for listing.`,
      });
      setNewCropName('');
      setNewCropScientific('');
      setNewCropKannada('');
      setNewCropHindi('');
      setNewCropVarieties('');
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Unable to add crop.' });
    } finally {
      setAddingCrop(false);
    }
  };

  // Profile form fields
  const [profDisplayName, setProfDisplayName] = useState('');
  const [profBusinessName, setProfBusinessName] = useState('');
  const [profRole, setProfRole] = useState<MarketplaceRole>('farmer');
  const [profDistrict, setProfDistrict] = useState('');
  const [profState, setProfState] = useState('');
  const [profBio, setProfBio] = useState('');
  const [profDocType, setProfDocType] = useState('Kisan Credit Card / APMC License');
  const [profContactChannel, setProfContactChannel] = useState<'in_app' | 'phone_on_order'>('in_app');
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    setProfDisplayName(sellerProfile?.displayName || user?.displayName || '');
    setProfBusinessName(sellerProfile?.businessName || '');
    setProfRole(sellerProfile?.role || (activeRole === 'wholesaler' ? 'wholesaler' : 'farmer'));
    setProfDistrict(sellerProfile?.district || location?.district || 'Bengaluru Rural');
    setProfState(sellerProfile?.state || location?.state || 'Karnataka');
    setProfBio(sellerProfile?.bio || '');
    setProfDocType(sellerProfile?.verificationDocType || 'Kisan Credit Card / APMC License');
    setProfContactChannel(sellerProfile?.publicContactChannel || 'in_app');
  }, [sellerProfile, user, location?.district, location?.state, activeRole]);

  const myProducts = allProducts.filter((p) => user && p.sellerId === user.uid && !p.isReferenceSample);
  const deliveredRevenue = sellerOrders
    .filter((o) => o.status === 'Delivered')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const pendingOrdersCount = sellerOrders.filter((o) => o.status === 'Pending').length;

  const resetListingForm = () => {
    setEditingId(null);
    setCropId('');
    setName('');
    setCategory('Vegetables');
    setVariety('');
    setSuggestedVarieties([]);
    setSuggestedUnits(ALL_UNITS);
    setQualityGrade('Grade A');
    setQuantityAvailable('20');
    setUnit('quintal');
    setPricePerUnit('');
    setWholesaleAvailable(false);
    setMinWholesaleQty('10');
    setWholesalePricePerUnit('');
    setDistrict(sellerProfile?.district || location?.district || 'Bengaluru Rural');
    setStateName(sellerProfile?.state || location?.state || 'Karnataka');
    setHarvestDate('');
    setOrganicCertified(false);
    setOrganicCertRef('');
    setDeliveryOptions('both');
    setDeliveryRadiusKm('100');
    setDescription('');
    setImages([]);
  };

  const startEdit = (p: MarketplaceProduct) => {
    setEditingId(p.id);
    setName(p.name);
    setCategory(p.category);
    setVariety(p.variety);
    setQualityGrade(p.qualityGrade);
    setQuantityAvailable(String(p.quantityAvailable));
    setUnit(p.unit);
    setPricePerUnit(String(p.pricePerUnit));
    setWholesaleAvailable(Boolean(p.wholesaleAvailable));
    setMinWholesaleQty(String(p.minWholesaleQty || 10));
    setWholesalePricePerUnit(String(p.wholesalePricePerUnit || ''));
    setDistrict(p.district);
    setStateName(p.state);
    setHarvestDate(p.harvestDate || '');
    setOrganicCertified(Boolean(p.organicCertified));
    setOrganicCertRef(p.organicCertRef || '');
    setDeliveryOptions(p.deliveryOptions);
    setDeliveryRadiusKm(String(p.deliveryRadiusKm || 100));
    setDescription(p.description || '');
    setImages(p.images || []);
    setShowForm(true);
    setSubTab('listings');
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const rawFiles = Array.from(e.target.files || []);
    const remainingSlots = Math.max(0, 3 - images.length);
    const files = rawFiles.slice(0, remainingSlots);
    if (files.length === 0) return;

    for (const file of files) {
      const validationErr = validateMarketplacePhotoFile(file);
      if (validationErr) {
        setFeedback({ type: 'err', msg: validationErr });
        e.target.value = '';
        return;
      }
    }

    setUploadingPhoto(true);
    setFeedback(null);
    try {
      const uid = user?.uid || 'seller';
      const uploaded = await Promise.all(files.map((f) => uploadMarketplacePhoto(f, uid)));
      setImages((prev) => [...prev, ...uploaded.map((u) => u.url)].slice(0, 3));
      const usedCloud = uploaded.some((u) => u.storageProvider === 'firebase_storage');
      setFeedback({
        type: 'ok',
        msg: usedCloud
          ? `${uploaded.length} product photo${uploaded.length > 1 ? 's' : ''} uploaded to Firebase Storage.`
          : `${uploaded.length} product photo${uploaded.length > 1 ? 's' : ''} prepared for your listing.`,
      });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Could not upload selected photo.' });
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleListingSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setFeedback(null);
    try {
      if (editingId) {
        await marketplaceFirestore.updateProduct(editingId, {
          ...(cropId ? { cropId } : {}),
          name,
          category,
          variety: variety || 'Standard',
          qualityGrade,
          quantityAvailable: Number(quantityAvailable),
          unit,
          pricePerUnit: Number(pricePerUnit),
          wholesaleAvailable,
          minWholesaleQty: wholesaleAvailable ? Number(minWholesaleQty || 10) : 0,
          wholesalePricePerUnit: wholesaleAvailable
            ? Number(wholesalePricePerUnit || pricePerUnit)
            : 0,
          district,
          state: stateName,
          harvestDate,
          organicCertified,
          organicCertRef,
          deliveryOptions,
          deliveryRadiusKm: Number(deliveryRadiusKm || 50),
          description,
          images,
        });
        setFeedback({ type: 'ok', msg: 'Listing updated successfully.' });
      } else {
        const created = await marketplaceFirestore.createProduct({
          sellerName: sellerProfile?.businessName || sellerProfile?.displayName || user.displayName || 'Farmer',
          sellerRole: activeRole === 'wholesaler' ? 'wholesaler' : 'farmer',
          ...(cropId ? { cropId } : {}),
          name,
          category,
          variety: variety || 'Standard',
          qualityGrade,
          quantityAvailable: Number(quantityAvailable),
          unit,
          pricePerUnit: Number(pricePerUnit),
          wholesaleAvailable,
          minWholesaleQty: wholesaleAvailable ? Number(minWholesaleQty || 10) : 0,
          wholesalePricePerUnit: wholesaleAvailable
            ? Number(wholesalePricePerUnit || pricePerUnit)
            : 0,
          district,
          state: stateName,
          approxLat: location?.latitude,
          approxLng: location?.longitude,
          harvestDate,
          organicCertified,
          organicCertRef,
          deliveryOptions,
          deliveryRadiusKm: Number(deliveryRadiusKm || 50),
          description,
          images,
        });
        setFeedback({
          type: 'ok',
          msg: created.suspiciousFlag
            ? `Listing published with price-outlier notice: ${created.suspiciousReason}`
            : 'Produce listing published live to Marketplace.',
        });
      }
      resetListingForm();
      setShowForm(false);
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Unable to save listing.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent, requestVerification = false) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    setFeedback(null);
    try {
      await marketplaceFirestore.saveSellerProfile({
        displayName: profDisplayName || user.displayName || 'Farmer',
        businessName: profBusinessName,
        role: profRole,
        district: profDistrict || 'Bengaluru Rural',
        state: profState || 'Karnataka',
        bio: profBio,
        verificationDocType: profDocType,
        publicContactChannel: profContactChannel,
        verificationStatus: requestVerification ? 'pending_review' : undefined,
      });
      await refreshSellerProfile();
      setFeedback({
        type: 'ok',
        msg: requestVerification
          ? 'Verification request submitted for admin review.'
          : 'Seller profile saved.',
      });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Unable to save seller profile.' });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleOrderAdvance = async (order: MarketplaceOrder, nextStatus: OrderStatus) => {
    try {
      await marketplaceFirestore.updateOrderStatus(order, nextStatus);
      setFeedback({ type: 'ok', msg: `Order updated to ${nextStatus}.` });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Could not update order status.' });
    }
  };

  if (!user) {
    return (
      <section className="rounded-2xl border border-[#DCE5DD] bg-white p-8 text-center">
        <Store className="mx-auto h-10 w-10 text-[#176B4D]" />
        <h2 className="mt-3 text-xl font-bold text-[#14261E]">{t('mkt.sellerStudioTitle')}</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#556B60]">{t('mkt.signInPrompt')}</p>
        <button
          type="button"
          onClick={() => signInWithGoogle()}
          disabled={signingIn}
          className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#176B4D] px-6 text-sm font-semibold text-white hover:bg-[#12563E]"
        >
          {t('mkt.signInBtn')}
        </button>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sales KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
          <span className="text-xs font-medium text-[#5E7469]">{t('mkt.myListings')}</span>
          <p className="mt-1 text-2xl font-bold text-[#14261E] tabular-nums">{myProducts.length}</p>
        </div>
        <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
          <span className="text-xs font-medium text-[#5E7469]">{t('mkt.incomingOrders')}</span>
          <p className="mt-1 text-2xl font-bold text-[#176B4D] tabular-nums">{sellerOrders.length}</p>
        </div>
        <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
          <span className="text-xs font-medium text-[#5E7469]">{t('mkt.orderPending')}</span>
          <p className="mt-1 text-2xl font-bold text-[#9A5B13] tabular-nums">{pendingOrdersCount}</p>
        </div>
        <div className="rounded-2xl border border-[#DCE5DD] bg-white p-4">
          <span className="text-xs font-medium text-[#5E7469]">{t('mkt.salesOverview')}</span>
          <p className="mt-1 text-2xl font-bold text-[#14261E] tabular-nums">
            ₹{deliveredRevenue.toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Studio Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] p-1">
          {(
            [
              ['listings', t('mkt.myListings')],
              ['orders', `${t('mkt.incomingOrders')} (${sellerOrders.length})`],
              ['profile', t('mkt.sellerProfileTitle')],
              ['catalogue', 'Add New Crop to Catalogue'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`min-h-[40px] rounded-lg px-4 text-xs font-semibold transition-colors ${
                subTab === id ? 'bg-[#176B4D] text-white' : 'text-[#2A4237] hover:bg-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => {
            resetListingForm();
            setShowForm((v) => !v);
            setSubTab('listings');
          }}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#176B4D] px-4 text-sm font-semibold text-white hover:bg-[#12563E]"
        >
          <Plus className="h-4 w-4" />
          {t('mkt.createListing')}
        </button>
      </div>

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-xl border p-3.5 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#BFE0CE] bg-[#EAF5EF] text-[#144D38]'
              : 'border-[#F2C6B8] bg-[#FFF5F2] text-[#992F1A]'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Create / Edit Listing Form */}
      {showForm && subTab === 'listings' && (
        <form
          onSubmit={handleListingSubmit}
          className="space-y-4 rounded-2xl border border-[#176B4D]/30 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-[#E5ECE6] pb-3">
            <h3 className="text-base font-bold text-[#14261E]">
              {editingId ? t('mkt.editListing') : t('mkt.createListing')}
            </h3>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg p-1.5 text-[#556B60] hover:bg-[#F7F5ED]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                1. Crop Category (12 Universal) *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                2. Search & Select Crop (Universal Catalogue Autocomplete) *
              </label>
              <input
                required
                value={name}
                onFocus={() => setShowCropDropdown(true)}
                onBlur={() => window.setTimeout(() => setShowCropDropdown(false), 180)}
                onChange={(e) => {
                  setName(e.target.value);
                  setShowCropDropdown(true);
                }}
                placeholder="Type Ragi, ರಾಗಿ, Tomato, Arecanut, Coffee, Mallige, Tur Dal..."
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
              {showCropDropdown && cropSuggestions.length > 0 && (
                <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-[#DCE5DD] bg-white shadow-lg">
                  {cropSuggestions.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onMouseDown={() => applySelectedCatalogueCrop(item)}
                      className="flex w-full items-center justify-between px-3.5 py-2 text-left text-xs hover:bg-[#EAF5EF]"
                    >
                      <div>
                        <strong className="block text-[#14261E]">{item.name}</strong>
                        <span className="text-[11px] text-[#5E7469]">
                          {item.category}
                          {item.kannadaName ? ` · ${item.kannadaName}` : ''}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold text-[#176B4D]">
                        {item.supportedUnits?.slice(0, 3).join('/')}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                3. Variety {suggestedVarieties.length > 0 ? '(Auto-loaded)' : ''}
              </label>
              {suggestedVarieties.length > 0 ? (
                <div className="space-y-1.5">
                  <select
                    value={suggestedVarieties.includes(variety) ? variety : '__custom__'}
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') setVariety(e.target.value);
                    }}
                    className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
                  >
                    {suggestedVarieties.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                    <option value="__custom__">Other / Custom Variety</option>
                  </select>
                  {!suggestedVarieties.includes(variety) && (
                    <input
                      value={variety}
                      onChange={(e) => setVariety(e.target.value)}
                      placeholder="Enter custom variety name"
                      className="min-h-[38px] w-full rounded-lg border border-[#DCE5DD] bg-white px-2.5 text-xs"
                    />
                  )}
                </div>
              ) : (
                <input
                  value={variety}
                  onChange={(e) => setVariety(e.target.value)}
                  placeholder="e.g. GPU-28, Byadagi Dabbi, Sona Masoori"
                  className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
                />
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                {t('mkt.filterGrade')}
              </label>
              <select
                value={qualityGrade}
                onChange={(e) => setQualityGrade(e.target.value as ProductQualityGrade)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              >
                {GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                {t('mkt.harvestInfo')}
              </label>
              <input
                value={harvestDate}
                onChange={(e) => setHarvestDate(e.target.value)}
                placeholder="e.g. Harvested Dec 2026"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Price per Unit (₹) *
              </label>
              <input
                required
                type="number"
                min="1"
                value={pricePerUnit}
                onChange={(e) => setPricePerUnit(e.target.value)}
                placeholder="e.g. 1950"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Quantity Available *
              </label>
              <input
                required
                type="number"
                min="1"
                value={quantityAvailable}
                onChange={(e) => setQuantityAvailable(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm tabular-nums"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">Unit *</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as ProductUnit)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              >
                {Array.from(new Set([...suggestedUnits, ...ALL_UNITS])).map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">District *</label>
              <input
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">State *</label>
              <input
                required
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Delivery / Pickup
              </label>
              <select
                value={deliveryOptions}
                onChange={(e) => setDeliveryOptions(e.target.value as DeliveryOption)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              >
                <option value="both">{t('mkt.deliveryPickup')}</option>
                <option value="delivery">{t('mkt.deliveryOnly')}</option>
                <option value="pickup">{t('mkt.pickupOnly')}</option>
              </select>
            </div>
          </div>

          {/* Wholesale & Organic Toggles */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-3.5 sm:grid-cols-2">
            <div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#14261E]">
                <input
                  type="checkbox"
                  checked={wholesaleAvailable}
                  onChange={(e) => setWholesaleAvailable(e.target.checked)}
                />
                {t('mkt.filterWholesale')}
              </label>
              {wholesaleAvailable && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min="2"
                    value={minWholesaleQty}
                    onChange={(e) => setMinWholesaleQty(e.target.value)}
                    placeholder="Min qty"
                    className="min-h-[38px] rounded-lg border border-[#DCE5DD] bg-white px-2.5 text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    min="1"
                    value={wholesalePricePerUnit}
                    onChange={(e) => setWholesalePricePerUnit(e.target.value)}
                    placeholder="Bulk ₹ / unit"
                    className="min-h-[38px] rounded-lg border border-[#DCE5DD] bg-white px-2.5 text-xs tabular-nums"
                  />
                </div>
              )}
            </div>

            <div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#14261E]">
                <input
                  type="checkbox"
                  checked={organicCertified}
                  onChange={(e) => setOrganicCertified(e.target.checked)}
                />
                {t('mkt.filterOrganic')}
              </label>
              {organicCertified && (
                <input
                  value={organicCertRef}
                  onChange={(e) => setOrganicCertRef(e.target.value)}
                  placeholder="NPOP / PGS-India certificate reference (optional)"
                  className="mt-2 min-h-[38px] w-full rounded-lg border border-[#DCE5DD] bg-white px-2.5 text-xs"
                />
              )}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#395146]">
              Lot Description & Grading Notes
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Packaging (crates/bags), moisture level, weighbridge terms..."
              className="w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] p-3 text-sm"
            />
          </div>

          {/* Multi-Photo Upload (Real Seller Photos Only — Firebase Storage) */}
          <div>
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold text-[#395146]">
                {t('mkt.uploadPhotos')} ({images.length}/3 · JPG, PNG, WebP up to 5 MB)
              </label>
              <span className="text-[11px] text-[#5E7469]">
                Upload real photos of your actual harvest lot for stronger buyer trust
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {images.map((src, idx) => (
                <div
                  key={idx}
                  className="relative h-24 w-28 overflow-hidden rounded-xl border border-[#DCE5DD] bg-[#F2F5F2]"
                >
                  <img
                    src={src}
                    alt={`Produce photo ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  {idx === 0 && (
                    <span className="absolute bottom-1 left-1 rounded bg-[#14261E]/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                      Primary
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 rounded-full bg-black/65 p-1 text-white hover:bg-black/80"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {images.length < 3 && (
                <label className="flex h-24 w-40 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#176B4D] bg-[#F4FAF6] px-2 text-center text-xs font-semibold text-[#176B4D] hover:bg-[#EAF5EF]">
                  <Upload className="mb-1 h-4 w-4" />
                  <span>{uploadingPhoto ? 'Uploading photo...' : 'Upload Real Photo'}</span>
                  <span className="mt-0.5 text-[10px] font-normal text-[#556B60]">
                    Camera or Gallery
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    disabled={uploadingPhoto}
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-[44px] rounded-xl border border-[#DCE5DD] px-4 text-sm font-semibold text-[#395146]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] rounded-xl bg-[#176B4D] px-6 text-sm font-semibold text-white hover:bg-[#12563E] disabled:opacity-50"
            >
              {saving ? 'Saving...' : editingId ? t('mkt.editListing') : t('mkt.createListing')}
            </button>
          </div>
        </form>
      )}

      {/* Sub-tab 1: My Listings */}
      {subTab === 'listings' && (
        <section className="space-y-3">
          {myProducts.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE5DD] bg-white p-8 text-center">
              <Package className="mx-auto h-9 w-9 text-[#5E7469]" />
              <p className="mt-2 text-sm font-medium text-[#395146]">
                You have not published any produce listings yet.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {myProducts.map((p) => (
                <article
                  key={p.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#DCE5DD] bg-white p-4"
                >
                  <div className="flex gap-3.5">
                    <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-[#E5ECE6] bg-[#F2F5F2]">
                      <CropVisual
                        imageUrl={p.images?.[0]}
                        name={p.name}
                        category={p.category}
                        variant="thumb"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate text-base font-bold text-[#14261E]">{p.name}</h4>
                      <p className="text-xs text-[#556B60]">
                        {p.variety} · {p.qualityGrade} · {p.district}
                      </p>
                      <p className="mt-1 text-base font-bold text-[#176B4D] tabular-nums">
                        ₹{p.pricePerUnit.toLocaleString('en-IN')} / {p.unit}
                      </p>
                      <p className="text-xs text-[#556B60] tabular-nums">
                        {t('mkt.available')}: {p.quantityAvailable} {p.unit} · {p.status}
                      </p>
                    </div>
                  </div>

                  {p.suspiciousFlag && (
                    <p className="mt-2 rounded-lg bg-[#FDF6E9] px-2.5 py-1.5 text-xs text-[#8A5A14]">
                      {p.suspiciousReason || t('mkt.suspiciousWarning')}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E9EFEA] pt-3">
                    <button
                      type="button"
                      onClick={() => startEdit(p)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#DCE5DD] px-3 text-xs font-semibold text-[#14261E] hover:bg-[#F7F5ED]"
                    >
                      <Edit3 className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        marketplaceFirestore.updateProduct(p.id, {
                          status: p.status === 'sold_out' ? 'active' : 'sold_out',
                        })
                      }
                      className="min-h-[36px] rounded-lg border border-[#DCE5DD] px-3 text-xs font-semibold text-[#2A4237] hover:bg-[#F7F5ED]"
                    >
                      {p.status === 'sold_out' ? 'Mark Active' : t('mkt.soldOut')}
                    </button>
                    <button
                      type="button"
                      onClick={() => marketplaceFirestore.deleteProduct(p.id)}
                      className="ml-auto inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#F2C6B8] px-3 text-xs font-semibold text-[#992F1A] hover:bg-[#FFF5F2]"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Sub-tab 2: Incoming Orders */}
      {subTab === 'orders' && (
        <section className="space-y-3">
          {sellerOrders.length === 0 ? (
            <div className="rounded-2xl border border-[#DCE5DD] bg-white p-8 text-center">
              <Truck className="mx-auto h-9 w-9 text-[#5E7469]" />
              <p className="mt-2 text-sm font-medium text-[#395146]">
                No incoming orders or bulk enquiries yet.
              </p>
            </div>
          ) : (
            sellerOrders.map((ord) => {
              const nextStatus = NEXT_STATUS_MAP[ord.status];
              const isTerminal = ord.status === 'Delivered' || ord.status === 'Cancelled';
              return (
                <article
                  key={ord.id}
                  className="rounded-2xl border border-[#DCE5DD] bg-white p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#5E7469] tabular-nums">
                        #{ord.id.slice(-6).toUpperCase()} ·{' '}
                        {ord.orderType === 'bulk_enquiry' ? t('mkt.bulkEnquiry') : 'COD Order'} ·{' '}
                        {new Date(ord.createdAt).toLocaleDateString('en-IN')}
                      </p>
                      <h4 className="mt-0.5 text-base font-bold text-[#14261E]">
                        {ord.productName} ({ord.quantity} {ord.unit})
                      </h4>
                      <p className="text-sm text-[#395146]">
                        Buyer: {ord.buyerName} · {ord.deliveryDistrict || 'Regional'} ({ord.deliveryOption})
                        {ord.buyerPhone ? ` · ${ord.buyerPhone}` : ''}
                      </p>
                      {ord.deliveryNotes && (
                        <p className="mt-1 text-xs text-[#556B60]">Note: {ord.deliveryNotes}</p>
                      )}
                    </div>

                    <div className="text-right">
                      <span className="text-lg font-bold text-[#176B4D] tabular-nums">
                        ₹{ord.totalAmount.toLocaleString('en-IN')}
                      </span>
                      <span className="mt-0.5 block text-xs font-semibold text-[#2A4237]">
                        {ord.status}
                      </span>
                    </div>
                  </div>

                  {!isTerminal && (
                    <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E9EFEA] pt-3">
                      {nextStatus && (
                        <button
                          type="button"
                          onClick={() => handleOrderAdvance(ord, nextStatus)}
                          className="min-h-[40px] rounded-xl bg-[#176B4D] px-4 text-xs font-semibold text-white hover:bg-[#12563E]"
                        >
                          Move to {nextStatus}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleOrderAdvance(ord, 'Cancelled')}
                        className="min-h-[40px] rounded-xl border border-[#F2C6B8] px-4 text-xs font-semibold text-[#992F1A] hover:bg-[#FFF5F2]"
                      >
                        {t('mkt.cancelOrder')}
                      </button>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>
      )}

      {/* Sub-tab 3: Seller Profile & Verification Request */}
      {subTab === 'profile' && (
        <form
          onSubmit={(e) => handleSaveProfile(e, false)}
          className="space-y-4 rounded-2xl border border-[#DCE5DD] bg-white p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5ECE6] pb-3">
            <div>
              <h3 className="text-base font-bold text-[#14261E]">
                {t('mkt.sellerProfileTitle')}
              </h3>
              <p className="text-xs text-[#556B60]">{t('mkt.verificationNote')}</p>
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B4D]">
              {sellerProfile?.verificationStatus === 'verified' ? (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  {t('mkt.verifiedSeller')}
                </>
              ) : sellerProfile?.verificationStatus === 'pending_review' ? (
                <>
                  <Clock className="h-4 w-4 text-[#9A5B13]" />
                  <span className="text-[#9A5B13]">{t('mkt.pendingReview')}</span>
                </>
              ) : (
                <span className="text-[#5E7469]">{t('mkt.unverifiedSeller')}</span>
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">Full Name *</label>
              <input
                required
                value={profDisplayName}
                onChange={(e) => setProfDisplayName(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Farm / FPO / Business Name
              </label>
              <input
                value={profBusinessName}
                onChange={(e) => setProfBusinessName(e.target.value)}
                placeholder="e.g. Sahyadri Growers FPO"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">Primary Role</label>
              <select
                value={profRole}
                onChange={(e) => setProfRole(e.target.value as MarketplaceRole)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              >
                <option value="farmer">{t('mkt.roleFarmer')}</option>
                <option value="wholesaler">{t('mkt.roleWholesaler')}</option>
                <option value="buyer">{t('mkt.roleBuyer')}</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Contact Preference
              </label>
              <select
                value={profContactChannel}
                onChange={(e) => setProfContactChannel(e.target.value as any)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              >
                <option value="in_app">In-App Order Messaging</option>
                <option value="phone_on_order">Share Phone on Confirmed Order</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">District *</label>
              <input
                required
                value={profDistrict}
                onChange={(e) => setProfDistrict(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">State *</label>
              <input
                required
                value={profState}
                onChange={(e) => setProfState(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#395146]">
              Verification Document Type (for Admin Review)
            </label>
            <select
              value={profDocType}
              onChange={(e) => setProfDocType(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
            >
              <option value="Kisan Credit Card / APMC License">Kisan Credit Card / APMC License</option>
              <option value="FPO Registration Certificate">FPO Registration Certificate</option>
              <option value="GST / Mandi Trader License">GST / Mandi Trader License</option>
              <option value="Land Record / Farmer ID">Land Record / Farmer ID</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[#395146]">About Your Farm / Produce</label>
            <textarea
              rows={2}
              value={profBio}
              onChange={(e) => setProfBio(e.target.value)}
              placeholder="Crops grown, seasonal harvest capacity, grading standards..."
              className="w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] p-3 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
            <button
              type="submit"
              disabled={savingProfile}
              className="min-h-[44px] rounded-xl border border-[#176B4D] bg-white px-5 text-sm font-semibold text-[#176B4D] hover:bg-[#EAF5EF]"
            >
              Save Profile
            </button>
            {sellerProfile?.verificationStatus !== 'verified' &&
              sellerProfile?.verificationStatus !== 'pending_review' && (
                <button
                  type="button"
                  disabled={savingProfile}
                  onClick={(e) => handleSaveProfile(e as any, true)}
                  className="min-h-[44px] rounded-xl bg-[#176B4D] px-5 text-sm font-semibold text-white hover:bg-[#12563E]"
                >
                  {t('mkt.requestVerification')}
                </button>
              )}
          </div>
        </form>
      )}

      {/* Sub-tab 4: Dynamic Crop Catalogue Expansion (No Frontend Code Changes Needed) */}
      {subTab === 'catalogue' && (
        <form
          onSubmit={handleAddDynamicCrop}
          className="space-y-4 rounded-2xl border border-[#DCE5DD] bg-white p-5"
        >
          <div className="border-b border-[#E5ECE6] pb-3">
            <h3 className="text-base font-bold text-[#14261E]">
              Add New Regional Crop to Universal Catalogue
            </h3>
            <p className="mt-0.5 text-xs text-[#556B60]">
              Dynamically register regional varieties or specialty agricultural products. Duplicate names are automatically blocked; new entries sync with the backend API, Neon PostgreSQL (when configured), and Firestore admin catalogue.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">Crop Name *</label>
              <input
                required
                value={newCropName}
                onChange={(e) => setNewCropName(e.target.value)}
                placeholder="e.g. Nanjangud Rasabale, Devanahalli Pomelo"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">Category *</label>
              <select
                value={newCropCategory}
                onChange={(e) => setNewCropCategory(e.target.value as UniversalProductCategory)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Kannada Regional Name (ಕನ್ನಡ)
              </label>
              <input
                value={newCropKannada}
                onChange={(e) => setNewCropKannada(e.target.value)}
                placeholder="e.g. ನಂಜನಗೂಡು ರಸಬಾಳೆ"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Hindi / Other Regional Name
              </label>
              <input
                value={newCropHindi}
                onChange={(e) => setNewCropHindi(e.target.value)}
                placeholder="e.g. चकोतरा / रसबाले"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Scientific Name
              </label>
              <input
                value={newCropScientific}
                onChange={(e) => setNewCropScientific(e.target.value)}
                placeholder="e.g. Citrus maxima"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Varieties (comma-separated)
              </label>
              <input
                value={newCropVarieties}
                onChange={(e) => setNewCropVarieties(e.target.value)}
                placeholder="e.g. GI Local, Improved Hybrid"
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#395146]">
                Standard Packaging
              </label>
              <input
                value={newCropPackaging}
                onChange={(e) => setNewCropPackaging(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#DCE5DD] bg-[#FAFBF9] px-3 text-sm"
              />
            </div>

            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-[#14261E]">
                <input
                  type="checkbox"
                  checked={newCropKarnataka}
                  onChange={(e) => setNewCropKarnataka(e.target.checked)}
                />
                Tag as Karnataka Specialty Crop
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={addingCrop}
              className="min-h-[44px] rounded-xl bg-[#176B4D] px-6 text-sm font-semibold text-white hover:bg-[#12563E] disabled:opacity-50"
            >
              {addingCrop ? 'Adding to Catalogue...' : 'Add Crop to Universal Catalogue'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
