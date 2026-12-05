import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CheckCircle2, Minus, Plus, ShoppingBag, Ticket, Trash2, X } from 'lucide-react';
import { MOROCCAN_CITIES, TRANSLATIONS } from '../i18n';
import type { CartItem, Language, OrderItem, StoreSettings } from '../types';

interface OrderReceipt {
  orderNumber: string;
  customerName: string;
  city: string;
  items: OrderItem[];
  subtotalMad: number;
  discountCode: string | null;
  discountMad: number;
  deliveryFeeMad: number;
  totalMad: number;
  paymentMethod: 'COD';
  createdAt: string;
}

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  settings: StoreSettings;
  language: Language;
  onClose: () => void;
  onUpdateQty: (productId: number, sizeLabel: string, delta: number) => void;
  onRemoveItem: (productId: number, sizeLabel: string) => void;
  onOrderSuccess: () => void;
}

export function CartCheckoutDrawer({
  isOpen,
  items,
  settings,
  language,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onOrderSuccess,
}: CartCheckoutDrawerProps) {
  const t = TRANSLATIONS[language].cart;
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discountMad: number } | null>(null);
  const [promoError, setPromoError] = useState('');

  // Guest COD checkout form
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [city, setCity] = useState('Casablanca');
  const [address, setAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [receipt, setReceipt] = useState<OrderReceipt | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());

  const cartSignature = items
    .map((item) => `${item.productId}:${item.sizeLabel}:${item.quantity}`)
    .join('|');

  useEffect(() => {
    if (step !== 'confirmed') {
      setIdempotencyKey(crypto.randomUUID());
    }
  }, [cartSignature, step]);

  useEffect(() => {
    if (!isOpen) {
      if (step === 'confirmed') {
        setStep('bag');
        setReceipt(null);
      }
    }
  }, [isOpen, step]);

  if (!isOpen) return null;

  const subtotalMad = items.reduce((sum, item) => sum + item.unitPriceMad * item.quantity, 0);
  const discountMad = appliedPromo ? Math.min(subtotalMad, appliedPromo.discountMad) : 0;
  const discountedSubtotal = Math.max(0, subtotalMad - discountMad);

  const cityFeeMatch = settings.cityShippingFees.find(
    (entry) => entry.city.toLowerCase() === city.toLowerCase()
  );
  const rawCityFee = cityFeeMatch ? cityFeeMatch.feeMad : settings.defaultDeliveryFeeMad;
  const qualifiesForFreeDelivery =
    settings.freeDeliveryThresholdMad > 0 && discountedSubtotal >= settings.freeDeliveryThresholdMad;
  const deliveryFeeMad = items.length === 0 || qualifiesForFreeDelivery ? 0 : rawCityFee;
  const totalMad = discountedSubtotal + deliveryFeeMad;

  const handleApplyPromo = async () => {
    setPromoError('');
    if (!promoInput.trim()) return;
    try {
      const res = await fetch('/api/discounts/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: promoInput.trim(), subtotalMad }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppliedPromo(null);
        setPromoError(data.error || 'Invalid promo code');
        return;
      }
      setAppliedPromo({ code: data.code, discountMad: data.discountMad });
    } catch {
      setPromoError('Could not verify code.');
    }
  };

  const handlePlaceOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError('');
    setSubmitting(true);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey,
          customerName,
          customerPhone,
          city,
          address,
          deliveryNotes,
          discountCode: appliedPromo?.code || '',
          items: items.map((item) => ({
            productId: item.productId,
            sizeLabel: item.sizeLabel,
            quantity: item.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.error || 'Unable to submit order.');
        setSubmitting(false);
        return;
      }
      setReceipt(data.receipt);
      setStep('confirmed');
      setAppliedPromo(null);
      setPromoInput('');
      onOrderSuccess();
    } catch {
      setSubmitError('Network error while placing order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[var(--rr-charcoal)]/60 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={t.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg h-full bg-[var(--rr-ivory)] text-[var(--rr-charcoal)] border-s border-[var(--rr-charcoal)]/15 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[var(--rr-charcoal)]/12 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => setStep('bag')}
                className="p-1.5 text-[var(--rr-charcoal)]/70 hover:text-[var(--rr-charcoal)] cursor-pointer"
                aria-label={t.backToBag}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h2 className="font-editorial text-2xl font-semibold">
              {step === 'bag'
                ? t.title
                : step === 'checkout'
                  ? t.checkoutTitle
                  : t.confirmedTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="p-2 text-[var(--rr-charcoal)]/70 hover:text-[var(--rr-charcoal)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {step === 'confirmed' && receipt ? (
            <div className="space-y-6">
              <div className="flex items-start gap-3 p-4 bg-[var(--rr-ivory-soft)] border border-[var(--rr-sage)]/40">
                <CheckCircle2 className="w-5 h-5 text-[var(--rr-sage)] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium">{t.confirmedTitle}</p>
                  <p className="text-xs text-[var(--rr-charcoal)]/75 mt-0.5">{t.confirmedSubtitle}</p>
                </div>
              </div>

              {/* Vintage Cinema Ticket Receipt */}
              <div className="border border-[var(--rr-charcoal)]/25 bg-[var(--rr-ivory-soft)] p-6 space-y-5 relative">
                <div className="flex items-center justify-between border-b border-dashed border-[var(--rr-charcoal)]/25 pb-4">
                  <div>
                    <div className="text-[11px] uppercase tracking-widest text-[var(--rr-charcoal)]/60">
                      {t.orderNumber}
                    </div>
                    <div className="font-editorial text-2xl font-semibold tabular-nums text-[var(--rr-burgundy)]">
                      {receipt.orderNumber}
                    </div>
                  </div>
                  <Ticket className="w-6 h-6 text-[var(--rr-ochre)]" />
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--rr-charcoal)]/65">{t.fullName}</span>
                    <span className="font-medium">{receipt.customerName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--rr-charcoal)]/65">{t.city}</span>
                    <span className="font-medium">{receipt.city}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--rr-charcoal)]/65">{t.paymentMethod}</span>
                    <span className="font-medium">{t.codLabel}</span>
                  </div>
                </div>

                <div className="border-t border-dashed border-[var(--rr-charcoal)]/25 pt-4 space-y-2.5">
                  {receipt.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between text-xs gap-3">
                      <span className="truncate">
                        {item.quantity} × {item.title} ({item.sizeLabel})
                      </span>
                      <span className="tabular-nums shrink-0 font-medium">
                        {(item.unitPriceMad * item.quantity).toLocaleString()} {settings.currencyLabel}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="border-t border-[var(--rr-charcoal)]/20 pt-4 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span>{t.subtotal}</span>
                    <span className="tabular-nums">
                      {receipt.subtotalMad.toLocaleString()} {settings.currencyLabel}
                    </span>
                  </div>
                  {receipt.discountMad > 0 && (
                    <div className="flex justify-between text-[var(--rr-sage)]">
                      <span>
                        {t.discount} ({receipt.discountCode})
                      </span>
                      <span className="tabular-nums">
                        -{receipt.discountMad.toLocaleString()} {settings.currencyLabel}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>{t.deliveryFee}</span>
                    <span className="tabular-nums">
                      {receipt.deliveryFeeMad === 0
                        ? t.freeDelivery
                        : `${receipt.deliveryFeeMad} ${settings.currencyLabel}`}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-semibold pt-2 border-t border-[var(--rr-charcoal)]/15">
                    <span>{t.total}</span>
                    <span className="tabular-nums">
                      {receipt.totalMad.toLocaleString()} {settings.currencyLabel}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-3.5 text-sm font-medium bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] hover:opacity-90 transition-opacity cursor-pointer"
              >
                {t.continueBrowsing}
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <ShoppingBag className="w-8 h-8 mx-auto text-[var(--rr-charcoal)]/35" />
              <h3 className="font-editorial text-2xl">{t.emptyTitle}</h3>
              <p className="text-sm text-[var(--rr-charcoal)]/65 max-w-xs mx-auto">{t.emptyBody}</p>
            </div>
          ) : step === 'bag' ? (
            <div className="space-y-6">
              <div className="divide-y divide-[var(--rr-charcoal)]/12">
                {items.map((item) => (
                  <div key={`${item.productId}-${item.sizeLabel}`} className="py-4 flex gap-4">
                    <img
                      src={item.image}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="w-20 aspect-[3/4] object-cover border border-[var(--rr-charcoal)]/15 bg-[var(--rr-ivory-soft)] shrink-0"
                    />
                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-editorial text-lg font-medium leading-snug truncate">
                            {item.title}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.productId, item.sizeLabel)}
                            aria-label={`Remove ${item.title}`}
                            className="p-1 text-[var(--rr-charcoal)]/45 hover:text-[var(--rr-burgundy)] cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-[var(--rr-charcoal)]/65">
                          {item.sizeLabel} · {item.dimensions}
                        </p>
                      </div>

                      <div className="flex items-center justify-between pt-3">
                        <div className="inline-flex items-center border border-[var(--rr-charcoal)]/20 bg-[var(--rr-ivory-soft)]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.productId, item.sizeLabel, -1)}
                            className="p-2 hover:bg-[var(--rr-charcoal)]/5 cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-3 text-xs font-medium tabular-nums">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.productId, item.sizeLabel, 1)}
                            className="p-2 hover:bg-[var(--rr-charcoal)]/5 cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <span className="text-sm font-semibold tabular-nums">
                          {(item.unitPriceMad * item.quantity).toLocaleString()} {settings.currencyLabel}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Promo Code */}
              <div className="pt-2 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder={t.promoPlaceholder}
                    className="flex-1 px-3 py-2 text-xs bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 focus:outline-none focus:border-[var(--rr-charcoal)]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="px-4 py-2 text-xs font-medium border border-[var(--rr-charcoal)] hover:bg-[var(--rr-charcoal)] hover:text-[var(--rr-ivory)] transition-colors cursor-pointer"
                  >
                    {t.apply}
                  </button>
                </div>
                {promoError && <p className="text-xs text-[var(--rr-burgundy)]">{promoError}</p>}
                {appliedPromo && (
                  <p className="text-xs text-[var(--rr-sage)] font-medium">
                    {appliedPromo.code} applied (-{appliedPromo.discountMad} {settings.currencyLabel})
                  </p>
                )}
              </div>
            </div>
          ) : (
            <form id="cod-checkout-form" onSubmit={handlePlaceOrder} className="space-y-4">
              <div className="p-3.5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 text-xs leading-relaxed text-[var(--rr-charcoal)]/80">
                {t.codNotice}
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">{t.fullName} *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 focus:outline-none focus:border-[var(--rr-charcoal)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">{t.phone} *</label>
                <input
                  type="tel"
                  required
                  placeholder="06 12 34 56 78"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 focus:outline-none focus:border-[var(--rr-charcoal)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">{t.city} *</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 focus:outline-none focus:border-[var(--rr-charcoal)]"
                >
                  {MOROCCAN_CITIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="Other">Other City (Morocco)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">{t.address} *</label>
                <textarea
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 focus:outline-none focus:border-[var(--rr-charcoal)]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">{t.notes}</label>
                <input
                  type="text"
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 focus:outline-none focus:border-[var(--rr-charcoal)]"
                />
              </div>

              {submitError && (
                <div className="p-3 bg-[var(--rr-burgundy)]/10 border border-[var(--rr-burgundy)]/30 text-xs text-[var(--rr-burgundy)]">
                  {submitError}
                </div>
              )}
            </form>
          )}
        </div>

        {/* Footer totals & CTA */}
        {items.length > 0 && step !== 'confirmed' && (
          <div className="px-6 py-5 border-t border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)] space-y-4">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--rr-charcoal)]/70">{t.subtotal}</span>
                <span className="tabular-nums font-medium">
                  {subtotalMad.toLocaleString()} {settings.currencyLabel}
                </span>
              </div>
              {discountMad > 0 && (
                <div className="flex justify-between text-[var(--rr-sage)]">
                  <span>{t.discount}</span>
                  <span className="tabular-nums font-medium">
                    -{discountMad.toLocaleString()} {settings.currencyLabel}
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-[var(--rr-charcoal)]/70">
                  {t.deliveryFee} ({city})
                </span>
                <span className="tabular-nums font-medium">
                  {deliveryFeeMad === 0
                    ? t.freeDelivery
                    : `${deliveryFeeMad} ${settings.currencyLabel}`}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold pt-2 border-t border-[var(--rr-charcoal)]/12">
                <span>{t.total}</span>
                <span className="tabular-nums">
                  {totalMad.toLocaleString()} {settings.currencyLabel}
                </span>
              </div>
            </div>

            {step === 'bag' ? (
              <button
                type="button"
                onClick={() => setStep('checkout')}
                className="w-full py-3.5 text-sm font-medium tracking-wide transition-colors cursor-pointer"
                style={{ backgroundColor: 'var(--rr-burgundy)', color: 'var(--rr-ivory)' }}
              >
                {t.proceedCheckout}
              </button>
            ) : (
              <button
                type="submit"
                form="cod-checkout-form"
                disabled={submitting}
                className="w-full py-3.5 text-sm font-medium tracking-wide transition-colors cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--rr-burgundy)', color: 'var(--rr-ivory)' }}
              >
                {submitting ? '...' : t.placeOrder}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
