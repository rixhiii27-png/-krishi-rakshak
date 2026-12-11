import { useEffect, useState, type FormEvent } from 'react';
import {
  X,
  MapPin,
  ShieldCheck,
  Leaf,
  Truck,
  ShoppingCart,
  Star,
  Flag,
  Heart,
  AlertTriangle,
  Package,
  Calendar,
  Sprout,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useFirebaseAuth } from '@/components/firebase-auth-context';
import { getLocalizedCropName } from '@/lib/dynamic-translator';
import { useDynamicTranslation } from '@/lib/use-dynamic-translation';
import {
  marketplaceFirestore,
  type MarketplaceProduct,
  type MarketplaceReview,
} from '@/lib/marketplace-firestore';
import { CropVisual } from './crop-visual';

interface ProductDetailModalProps {
  product: MarketplaceProduct | null;
  isFavorite: boolean;
  onToggleFavorite: (productId: string) => void;
  onAddToCart: (product: MarketplaceProduct, quantity: number, orderType: 'cod_order' | 'bulk_enquiry') => void;
  onClose: () => void;
  distanceKm?: number;
}

export function ProductDetailModal({
  product,
  isFavorite,
  onToggleFavorite,
  onAddToCart,
  onClose,
  distanceKm,
}: ProductDetailModalProps) {
  const { t, language, formatCurrencyINR } = useI18n();
  const { user, signInWithGoogle, activeRole } = useFirebaseAuth();
  const descTranslation = useDynamicTranslation(product?.description || '', {
    context: 'agricultural marketplace product listing description',
  });

  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [imgFailed, setImgFailed] = useState(false);
  const [qty, setQty] = useState(1);
  const [reviews, setReviews] = useState<MarketplaceReview[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  // Review Form
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewMsg, setReviewMsg] = useState('');

  // Report Form
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState<
    'misleading_price' | 'fake_organic' | 'wrong_location' | 'spam_duplicate' | 'other'
  >('misleading_price');
  const [reportDetails, setReportDetails] = useState('');
  const [reportFeedback, setReportFeedback] = useState('');

  useEffect(() => {
    if (!product) return;
    setActivePhotoIdx(0);
    setImgFailed(false);
    setQty(
      activeRole === 'wholesaler' && product.wholesaleAvailable && product.minWholesaleQty
        ? product.minWholesaleQty
        : 1,
    );
    setShowReport(false);
    setReportFeedback('');
    setReviewMsg('');

    setLoadingReviews(true);
    marketplaceFirestore
      .getProductReviews(product.id)
      .then(setReviews)
      .finally(() => setLoadingReviews(false));
  }, [product, activeRole]);

  if (!product) return null;

  const isWholesaleApplied = Boolean(
    product.wholesaleAvailable &&
      product.minWholesaleQty &&
      qty >= product.minWholesaleQty &&
      product.wholesalePricePerUnit &&
      product.wholesalePricePerUnit > 0,
  );
  const effectiveUnitPrice = isWholesaleApplied
    ? Number(product.wholesalePricePerUnit)
    : product.pricePerUnit;
  const lineTotal = Math.round(effectiveUnitPrice * qty);
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((a, r) => a + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const photos = product.images?.length ? product.images : [];
  const activePhoto = photos[activePhotoIdx] || '';

  const handleReviewSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!comment.trim()) return;
    setSubmittingReview(true);
    setReviewMsg('');
    try {
      const created = await marketplaceFirestore.submitReview({
        productId: product.id,
        sellerId: product.sellerId,
        rating,
        comment,
      });
      setReviews((prev) => [created, ...prev]);
      setComment('');
      setReviewMsg('Review published.');
    } catch (err: any) {
      setReviewMsg(err?.message || 'Unable to submit review.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    try {
      await marketplaceFirestore.reportListing({
        productId: product.id,
        reason: reportReason,
        details: reportDetails,
      });
      setReportFeedback(t('mkt.reportSuccess'));
      setReportDetails('');
      setShowReport(false);
    } catch (err: any) {
      setReportFeedback(err?.message || 'Could not submit report.');
    }
  };

  const deliveryText =
    product.deliveryOptions === 'both'
      ? t('mkt.deliveryPickup')
      : product.deliveryOptions === 'delivery'
      ? t('mkt.deliveryOnly')
      : t('mkt.pickupOnly');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1A14]/60 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#DCE5DD] bg-white shadow-xl">
        {/* Top bar */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E5ECE6] bg-white/95 px-5 py-3.5 backdrop-blur-xs">
          <div className="flex items-center gap-2 text-xs font-medium text-[#556B60]">
            <span>{product.category}</span>
            <span>·</span>
            <span>{product.qualityGrade}</span>
            {product.isReferenceSample && (
              <>
                <span>·</span>
                <span className="font-semibold text-[#8A5A14]">{t('mkt.referenceSample')}</span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(product.id)}
              aria-label={t('mkt.filterFavorites')}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE5DD] text-[#395146] hover:bg-[#F7F5ED]"
            >
              <Heart className={`h-4 w-4 ${isFavorite ? 'fill-[#C83E2B] text-[#C83E2B]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DCE5DD] text-[#14261E] hover:bg-[#F7F5ED]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {/* Suspicious listing banner */}
          {product.suspiciousFlag && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-[#F0D6A8] bg-[#FDF6E9] p-3.5 text-xs text-[#7A490D]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{product.suspiciousReason || t('mkt.suspiciousWarning')}</span>
            </div>
          )}

          {/* Contiguous Gallery + Buy Module */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Left Gallery */}
            <div className="md:col-span-6">
              <div className="aspect-4/3 w-full overflow-hidden rounded-2xl border border-[#E5ECE6] bg-[#F2F5F2]">
                {activePhoto && !imgFailed ? (
                  <img
                    src={activePhoto}
                    alt={product.name}
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <CropVisual
                    name={product.name}
                    category={product.category}
                    variant="detail"
                  />
                )}
              </div>

              {photos.length > 1 && (
                <div className="mt-3 flex gap-2">
                  {photos.map((src, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setActivePhotoIdx(idx);
                        setImgFailed(false);
                      }}
                      className={`h-16 w-20 overflow-hidden rounded-xl border-2 transition-colors ${
                        activePhotoIdx === idx ? 'border-[#176B4D]' : 'border-[#E5ECE6]'
                      }`}
                    >
                      <img
                        src={src}
                        alt={`${product.name} ${idx + 1}`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Right Specs & Purchase Action */}
            <div className="flex flex-col justify-between md:col-span-6">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-[#14261E]">
                  {getLocalizedCropName(product.name, language)}
                </h2>
                <p className="mt-1 text-sm text-[#556B60]">
                  {product.variety} · {product.qualityGrade}
                  {product.organicCertified ? ` · ${t('mkt.organicBadge')}` : ''}
                </p>

                <div className="mt-4 flex items-baseline gap-2">
                  <span className="text-3xl font-bold text-[#176B4D] tabular-nums">
                    {formatCurrencyINR(effectiveUnitPrice)}
                  </span>
                  <span className="text-sm text-[#556B60]">
                    {t('mkt.perUnit')} {product.unit}
                  </span>
                  {isWholesaleApplied && (
                    <span className="text-xs font-semibold text-[#176B4D]">
                      ({t('mkt.wholesaleBadge')})
                    </span>
                  )}
                </div>

                {product.wholesaleAvailable && product.wholesalePricePerUnit ? (
                  <p className="mt-1 text-xs font-medium text-[#395146] tabular-nums">
                    {t('mkt.wholesaleBadge')}: {formatCurrencyINR(product.wholesalePricePerUnit)}/{product.unit} ({t('mkt.minBulkQty')}: {product.minWholesaleQty || 10} {product.unit})
                  </p>
                ) : null}

                <div className="mt-4 space-y-2 border-y border-[#E9EFEA] py-3.5 text-sm text-[#2A4237]">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[#556B60]">
                      <Package className="h-4 w-4 text-[#176B4D]" />
                      {t('mkt.available')}
                    </span>
                    <span className="font-semibold tabular-nums">
                      {product.quantityAvailable} {product.unit}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[#556B60]">
                      <MapPin className="h-4 w-4 text-[#176B4D]" />
                      {product.district}, {product.state}
                    </span>
                    {typeof distanceKm === 'number' && (
                      <span className="font-semibold tabular-nums">~{Math.round(distanceKm)} km</span>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[#556B60]">
                      <Truck className="h-4 w-4 text-[#176B4D]" />
                      {deliveryText}
                    </span>
                    {product.deliveryRadiusKm ? (
                      <span className="text-xs text-[#556B60] tabular-nums">
                        ≤ {product.deliveryRadiusKm} km
                      </span>
                    ) : null}
                  </div>
                  {product.harvestDate && (
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[#556B60]">
                        <Calendar className="h-4 w-4 text-[#176B4D]" />
                        {t('mkt.harvestInfo')}
                      </span>
                      <span className="font-medium">{product.harvestDate}</span>
                    </div>
                  )}
                  {product.organicCertified && (
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-[#176B4D]">
                        <Leaf className="h-4 w-4" />
                        {t('mkt.filterOrganic')}
                      </span>
                      <span className="text-xs font-medium text-[#176B4D]">
                        {product.organicCertRef || 'Declared'}
                      </span>
                    </div>
                  )}
                </div>

                <p className="mt-2.5 text-[11px] text-[#5E7469]">{t('mkt.locationPrivacyNote')}</p>

                {product.description && (
                  <div className="mt-3 space-y-1.5">
                    <p className="text-sm leading-relaxed text-[#2A4237]">
                      {descTranslation.text}
                    </p>
                    {language !== 'en' && (descTranslation.isTranslated || descTranslation.isTranslating) && (
                      <div className="flex items-center gap-2 text-[11px] text-[#556B60]">
                        <span>
                          {descTranslation.isTranslating
                            ? t('common.translating')
                            : descTranslation.showOriginal
                            ? t('common.originalBadge')
                            : t('common.translatedBadge')}
                        </span>
                        {descTranslation.isTranslated && (
                          <button
                            type="button"
                            onClick={descTranslation.toggleOriginal}
                            className="font-semibold text-[#176B4D] hover:underline"
                          >
                            {descTranslation.showOriginal
                              ? t('common.showTranslated')
                              : t('common.showOriginal')}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Quantity & Order CTA */}
              <div className="mt-5 rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#DCE5DD] bg-white text-base font-bold text-[#14261E]"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, product.quantityAvailable)}
                      value={qty}
                      onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                      className="h-10 w-20 rounded-lg border border-[#DCE5DD] bg-white text-center text-sm font-bold text-[#14261E] tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.min(Math.max(1, product.quantityAvailable), q + 1))}
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#DCE5DD] bg-white text-base font-bold text-[#14261E]"
                    >
                      +
                    </button>
                    <span className="text-xs font-medium text-[#556B60]">{product.unit}</span>
                  </div>

                  <div className="text-right">
                    <span className="block text-[11px] text-[#5E7469]">{t('mkt.orderTotal')}</span>
                    <span className="text-lg font-bold text-[#14261E] tabular-nums">
                      {formatCurrencyINR(lineTotal)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={product.status === 'sold_out'}
                    onClick={() => {
                      onAddToCart(product, qty, 'cod_order');
                      onClose();
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#176B4D] px-4 text-sm font-semibold text-white hover:bg-[#12563E] disabled:opacity-50"
                  >
                    <ShoppingCart className="h-4 w-4" />
                    {product.status === 'sold_out' ? t('mkt.soldOut') : t('mkt.placeCodOrder')}
                  </button>

                  <button
                    type="button"
                    disabled={product.status === 'sold_out'}
                    onClick={() => {
                      onAddToCart(
                        product,
                        Math.max(qty, product.minWholesaleQty || 10),
                        'bulk_enquiry',
                      );
                      onClose();
                    }}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#176B4D] bg-white px-4 text-sm font-semibold text-[#176B4D] hover:bg-[#EAF5EF] disabled:opacity-50"
                  >
                    {t('mkt.bulkEnquiry')}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Seller Trust Card + Report Action */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[#14261E]">{product.sellerName}</span>
                {product.sellerVerified ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B4D]">
                    <ShieldCheck className="h-4 w-4" />
                    {t('mkt.verifiedSeller')}
                  </span>
                ) : (
                  <span className="text-xs font-medium text-[#6B7E74]">
                    {t('mkt.unverifiedSeller')}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[#556B60]">
                {product.district}, {product.state}
                {avgRating ? ` · ★ ${avgRating} (${reviews.length})` : ''}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowReport((v) => !v)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E5ECE6] bg-white px-3 text-xs font-semibold text-[#6E3B2E] hover:bg-[#FFF5F2]"
            >
              <Flag className="h-3.5 w-3.5" />
              {t('mkt.reportListing')}
            </button>
          </div>

          {reportFeedback && (
            <p className="mt-2 text-xs font-medium text-[#176B4D]">{reportFeedback}</p>
          )}

          {showReport && (
            <form
              onSubmit={handleReportSubmit}
              className="mt-3 space-y-3 rounded-xl border border-[#F2C6B8] bg-[#FFF8F6] p-4"
            >
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as any)}
                className="min-h-[40px] w-full rounded-lg border border-[#E5ECE6] bg-white px-3 text-sm"
              >
                <option value="misleading_price">Misleading or unrealistic price</option>
                <option value="fake_organic">Unverified organic claim</option>
                <option value="wrong_location">Incorrect district / location</option>
                <option value="spam_duplicate">Duplicate or spam listing</option>
                <option value="other">Other concern</option>
              </select>
              <textarea
                rows={2}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Optional details for moderation review..."
                className="w-full rounded-lg border border-[#E5ECE6] bg-white p-2.5 text-sm"
              />
              <button
                type="submit"
                className="min-h-[40px] rounded-lg bg-[#992F1A] px-4 text-xs font-semibold text-white"
              >
                {t('mkt.reportSubmit')}
              </button>
            </form>
          )}

          {/* Buyer Reviews */}
          <div className="mt-6 border-t border-[#E5ECE6] pt-5">
            <h3 className="text-base font-bold text-[#14261E]">{t('mkt.reviewsTitle')}</h3>

            <form onSubmit={handleReviewSubmit} className="mt-3 space-y-2.5 rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-4">
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="p-1"
                    aria-label={`${star} stars`}
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= rating ? 'fill-[#C88A1E] text-[#C88A1E]' : 'text-[#C9D3CD]'
                      }`}
                    />
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={t('mkt.reviewPlaceholder')}
                className="w-full rounded-lg border border-[#DCE5DD] bg-white p-2.5 text-sm text-[#14261E]"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-[#556B60]">{reviewMsg}</span>
                <button
                  type="submit"
                  disabled={submittingReview || !comment.trim()}
                  className="min-h-[40px] rounded-xl bg-[#176B4D] px-4 text-xs font-semibold text-white hover:bg-[#12563E] disabled:opacity-50"
                >
                  {t('mkt.submitReview')}
                </button>
              </div>
            </form>

            <div className="mt-4 space-y-3">
              {loadingReviews ? (
                <div className="h-16 animate-pulse rounded-xl bg-[#F3F6F3]" />
              ) : reviews.length === 0 ? (
                <p className="text-sm text-[#5E7469]">{t('mkt.noReviewsYet')}</p>
              ) : (
                reviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="rounded-xl border border-[#E5ECE6] bg-white p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#14261E]">{rev.buyerName}</span>
                      <span className="text-xs font-semibold text-[#B87D14]">
                        {'★'.repeat(rev.rating)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#395146]">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
