import { useState, type FormEvent } from 'react';
import {
  ShoppingCart,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Package,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import { useFirebaseAuth } from '@/components/firebase-auth-context';
import { useLocationService } from '@/components/location-context';
import {
  marketplaceFirestore,
  ORDER_STATUS_FLOW,
  type CartItem,
  type MarketplaceOrder,
} from '@/lib/marketplace-firestore';

interface OrdersCartPanelProps {
  cart: CartItem[];
  onUpdateQty: (productId: string, qty: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  buyerOrders: MarketplaceOrder[];
}

export function OrdersCartPanel({
  cart,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  buyerOrders,
}: OrdersCartPanelProps) {
  const { t } = useI18n();
  const { user, signInWithGoogle } = useFirebaseAuth();
  const { location } = useLocationService();

  const [buyerName, setBuyerName] = useState(user?.displayName || '');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [deliveryOption, setDeliveryOption] = useState<'pickup' | 'delivery'>('delivery');
  const [deliveryDistrict, setDeliveryDistrict] = useState(
    location?.district || 'Bengaluru Rural',
  );
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [checkoutNonce, setCheckoutNonce] = useState(() => `chk-${Date.now()}`);

  const computeUnitPrice = (item: CartItem) => {
    const p = item.product;
    const isWholesale =
      p.wholesaleAvailable &&
      p.minWholesaleQty &&
      item.quantity >= p.minWholesaleQty &&
      p.wholesalePricePerUnit &&
      p.wholesalePricePerUnit > 0;
    return isWholesale ? Number(p.wholesalePricePerUnit) : p.pricePerUnit;
  };

  const cartTotal = cart.reduce(
    (sum, item) => sum + Math.round(computeUnitPrice(item) * item.quantity),
    0,
  );

  const handlePlaceOrders = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (cart.length === 0) return;

    setSubmitting(true);
    setFeedback(null);
    try {
      for (const item of cart) {
        const idempotencyKey = `${checkoutNonce}-${user.uid.slice(0, 8)}-${item.product.id.slice(0, 18)}`;
        await marketplaceFirestore.createOrder({
          product: item.product,
          quantity: item.quantity,
          orderType: item.orderType,
          deliveryOption,
          buyerName: buyerName.trim() || user.displayName || 'Buyer',
          buyerPhone: buyerPhone.trim(),
          deliveryDistrict: deliveryDistrict.trim() || 'Regional',
          deliveryNotes: deliveryNotes.trim(),
          idempotencyKey,
        });
      }
      onClearCart();
      setCheckoutNonce(`chk-${Date.now()}`);
      setDeliveryNotes('');
      setFeedback({
        type: 'ok',
        msg: 'Order / bulk enquiry submitted successfully. Track live status updates below.',
      });
    } catch (err: any) {
      setFeedback({
        type: 'err',
        msg: err?.message || 'Unable to submit order right now.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelOrder = async (ord: MarketplaceOrder) => {
    try {
      await marketplaceFirestore.updateOrderStatus(ord, 'Cancelled', 'Cancelled by buyer');
      setFeedback({ type: 'ok', msg: `Order #${ord.id.slice(-6).toUpperCase()} cancelled.` });
    } catch (err: any) {
      setFeedback({ type: 'err', msg: err?.message || 'Could not cancel order.' });
    }
  };

  const statusLabel = (s: MarketplaceOrder['status']) => {
    switch (s) {
      case 'Pending':
        return t('mkt.orderPending');
      case 'Accepted':
        return t('mkt.orderAccepted');
      case 'Processing':
        return t('mkt.orderProcessing');
      case 'Shipped':
        return t('mkt.orderShipped');
      case 'Delivered':
        return t('mkt.orderDelivered');
      case 'Cancelled':
        return t('mkt.orderCancelled');
    }
  };

  return (
    <div className="space-y-6">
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

      {/* Active Cart & COD Checkout */}
      <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
        <div className="flex items-center justify-between border-b border-[#E5ECE6] pb-3">
          <h3 className="flex items-center gap-2 text-lg font-bold text-[#14261E]">
            <ShoppingCart className="h-5 w-5 text-[#176B4D]" />
            {t('mkt.cart')} ({cart.length})
          </h3>
          {cart.length > 0 && (
            <span className="text-lg font-bold text-[#176B4D] tabular-nums">
              ₹{cartTotal.toLocaleString('en-IN')}
            </span>
          )}
        </div>

        {cart.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#5E7469]">{t('mkt.cartEmpty')}</div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Cart Items */}
            <div className="space-y-3 lg:col-span-7">
              {cart.map((item) => {
                const unitPrice = computeUnitPrice(item);
                const subtotal = Math.round(unitPrice * item.quantity);
                return (
                  <div
                    key={item.product.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-[#14261E]">
                        {item.product.name}
                      </p>
                      <p className="text-xs text-[#556B60]">
                        {item.product.sellerName} ·{' '}
                        {item.orderType === 'bulk_enquiry' ? t('mkt.bulkEnquiry') : 'COD'} · ₹
                        {unitPrice.toLocaleString('en-IN')}/{item.product.unit}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, Math.max(1, item.quantity - 1))}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DCE5DD] bg-white font-bold"
                      >
                        −
                      </button>
                      <span className="w-10 text-center text-sm font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.product.id, item.quantity + 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#DCE5DD] bg-white font-bold"
                      >
                        +
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-[#14261E] tabular-nums">
                        ₹{subtotal.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.product.id)}
                        aria-label="Remove item"
                        className="rounded-lg p-1.5 text-[#992F1A] hover:bg-[#FFF5F2]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* COD / Bulk Enquiry Checkout Form */}
            <form
              onSubmit={handlePlaceOrders}
              className="space-y-3 rounded-xl border border-[#DCE5DD] bg-[#F7F5ED] p-4 lg:col-span-5"
            >
              <h4 className="text-sm font-bold text-[#14261E]">{t('mkt.checkoutTitle')}</h4>
              <div className="flex items-start gap-2 rounded-lg border border-[#E6DFC8] bg-white p-2.5 text-xs text-[#5B4B2A]">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#9A6B22]" />
                <span>{t('mkt.codNotice')}</span>
              </div>

              <input
                required
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Your Full Name / Business Name *"
                className="min-h-[42px] w-full rounded-xl border border-[#DCE5DD] bg-white px-3 text-sm"
              />
              <input
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                placeholder="Contact Phone (optional, shared only with seller)"
                className="min-h-[42px] w-full rounded-xl border border-[#DCE5DD] bg-white px-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={deliveryOption}
                  onChange={(e) => setDeliveryOption(e.target.value as any)}
                  className="min-h-[42px] rounded-xl border border-[#DCE5DD] bg-white px-3 text-sm"
                >
                  <option value="delivery">{t('mkt.deliveryOnly')}</option>
                  <option value="pickup">{t('mkt.pickupOnly')}</option>
                </select>
                <input
                  required
                  value={deliveryDistrict}
                  onChange={(e) => setDeliveryDistrict(e.target.value)}
                  placeholder="Delivery District *"
                  className="min-h-[42px] rounded-xl border border-[#DCE5DD] bg-white px-3 text-sm"
                />
              </div>
              <textarea
                rows={2}
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                placeholder="Preferred pickup date, grading notes, or wholesale offer terms..."
                className="w-full rounded-xl border border-[#DCE5DD] bg-white p-2.5 text-sm"
              />

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[46px] rounded-xl bg-[#176B4D] px-4 text-sm font-semibold text-white hover:bg-[#12563E] disabled:opacity-50"
              >
                {submitting
                  ? 'Submitting...'
                  : !user
                  ? t('mkt.signInBtn')
                  : `${t('mkt.confirmOrder')} · ₹${cartTotal.toLocaleString('en-IN')}`}
              </button>
            </form>
          </div>
        )}
      </section>

      {/* Buyer Orders & Live Status Timeline */}
      <section className="rounded-2xl border border-[#DCE5DD] bg-white p-5">
        <h3 className="flex items-center gap-2 text-lg font-bold text-[#14261E]">
          <Package className="h-5 w-5 text-[#176B4D]" />
          {t('mkt.myOrders')} ({buyerOrders.length})
        </h3>

        {!user ? (
          <div className="mt-4 rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-5 text-center">
            <p className="text-sm text-[#556B60]">{t('mkt.signInPrompt')}</p>
            <button
              type="button"
              onClick={() => signInWithGoogle()}
              className="mt-3 min-h-[40px] rounded-xl bg-[#176B4D] px-5 text-xs font-semibold text-white"
            >
              {t('mkt.signInBtn')}
            </button>
          </div>
        ) : buyerOrders.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#5E7469]">
            <Truck className="mx-auto mb-2 h-8 w-8 text-[#8BA196]" />
            No orders or enquiries placed yet.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {buyerOrders.map((ord) => {
              const currentIdx = ORDER_STATUS_FLOW.indexOf(ord.status);
              const isCancelled = ord.status === 'Cancelled';
              const canCancel = ord.status === 'Pending' || ord.status === 'Accepted';

              return (
                <article
                  key={ord.id}
                  className="rounded-xl border border-[#E5ECE6] bg-[#FAFBF9] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#5E7469] tabular-nums">
                        #{ord.id.slice(-6).toUpperCase()} ·{' '}
                        {ord.orderType === 'bulk_enquiry' ? t('mkt.bulkEnquiry') : 'COD'} ·{' '}
                        {new Date(ord.createdAt).toLocaleDateString('en-IN')}
                      </p>
                      <h4 className="mt-0.5 text-base font-bold text-[#14261E]">
                        {ord.productName} ({ord.quantity} {ord.unit})
                      </h4>
                      <p className="text-xs text-[#556B60]">
                        Seller: {ord.sellerName} · {ord.deliveryDistrict || 'Regional'} ({ord.deliveryOption})
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-base font-bold text-[#176B4D] tabular-nums">
                        ₹{ord.totalAmount.toLocaleString('en-IN')}
                      </span>
                      <span
                        className={`mt-0.5 block text-xs font-bold ${
                          isCancelled ? 'text-[#992F1A]' : 'text-[#176B4D]'
                        }`}
                      >
                        {statusLabel(ord.status)}
                      </span>
                    </div>
                  </div>

                  {/* 5-Stage Progress Bar */}
                  {!isCancelled && (
                    <div className="mt-4 grid grid-cols-5 gap-1.5">
                      {ORDER_STATUS_FLOW.map((step, idx) => {
                        const done = idx <= currentIdx;
                        return (
                          <div key={step} className="text-center">
                            <div
                              className={`h-1.5 rounded-full ${
                                done ? 'bg-[#176B4D]' : 'bg-[#DCE5DD]'
                              }`}
                            />
                            <span
                              className={`mt-1 block text-[10px] font-semibold ${
                                done ? 'text-[#176B4D]' : 'text-[#7B8F85]'
                              }`}
                            >
                              {statusLabel(step)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {canCancel && (
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleCancelOrder(ord)}
                        className="min-h-[36px] rounded-lg border border-[#F2C6B8] bg-white px-3 text-xs font-semibold text-[#992F1A] hover:bg-[#FFF5F2]"
                      >
                        {t('mkt.cancelOrder')}
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
