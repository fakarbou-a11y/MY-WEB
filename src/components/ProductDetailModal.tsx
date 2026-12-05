import { useEffect, useState } from 'react';
import { Check, Copy, Frame, Image as ImageIcon, ShoppingBag, X } from 'lucide-react';
import { getAvailabilityLabel, getCategoryName, TRANSLATIONS } from '../i18n';
import type { Category, Language, Product, ProductSize, StoreSettings } from '../types';
import { ArtworkFrame } from './ArtworkFrame';

interface ProductDetailModalProps {
  product: Product | null;
  categories: Category[];
  relatedProducts: Product[];
  settings: StoreSettings;
  language: Language;
  onClose: () => void;
  onSelectProduct: (product: Product) => void;
  onAddToCart: (product: Product, size: ProductSize) => void;
}

export function ProductDetailModal({
  product,
  categories,
  relatedProducts,
  settings,
  language,
  onClose,
  onSelectProduct,
  onAddToCart,
}: ProductDetailModalProps) {
  const t = TRANSLATIONS[language].product;
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'print' | 'wall'>('print');
  const [frameFinish, setFrameFinish] = useState<'walnut' | 'oak' | 'charcoal'>('walnut');
  const [selectedSizeIdx, setSelectedSizeIdx] = useState(0);
  const [justAdded, setJustAdded] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (product) {
      setActiveImageIdx(0);
      setSelectedSizeIdx(0);
      setFrameFinish(product.mockupStyle || 'walnut');
      setViewMode('print');
      setJustAdded(false);
      setCopied(false);
    }
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  if (!product) return null;

  const category = categories.find((c) => c.id === product.categoryId);
  const sizes =
    product.sizes.length > 0
      ? product.sizes
      : [{ label: 'Standard', dimensions: '30 × 40 cm', priceDeltaMad: 0, stock: product.stockCount }];
  const selectedSize = sizes[selectedSizeIdx] || sizes[0];
  const currentPrice = product.priceMad + (selectedSize.priceDeltaMad || 0);
  const compareAtPrice = product.compareAtMad
    ? product.compareAtMad + (selectedSize.priceDeltaMad || 0)
    : null;
  const isSoldOut = product.availability === 'sold_out' || product.stockCount <= 0;
  const activeImage = product.images[activeImageIdx] || product.images[0] || '';

  const handleAdd = () => {
    if (isSoldOut) return;
    onAddToCart(product, selectedSize);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1800);
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}#product/${product.slug}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[var(--rr-charcoal)]/65 backdrop-blur-[2px] p-3 sm:p-6 md:p-10"
      role="dialog"
      aria-modal="true"
      aria-label={product.title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="mx-auto max-w-6xl bg-[var(--rr-ivory)] text-[var(--rr-charcoal)] border border-[var(--rr-charcoal)]/15 shadow-2xl">
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--rr-charcoal)]/12">
          <div className="flex items-center gap-2 text-xs tracking-wider uppercase text-[var(--rr-charcoal)]/65">
            <span>{category ? getCategoryName(category, language) : 'Archive'}</span>
            <span aria-hidden="true">·</span>
            <span>{product.yearLabel}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close artwork details"
            className="p-2 text-[var(--rr-charcoal)]/75 hover:text-[var(--rr-charcoal)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main 2-column PDP */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 p-6 sm:p-8 lg:p-10 items-start">
          {/* Left gallery */}
          <div className="lg:col-span-7 space-y-4">
            <div className="border border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
              <ArtworkFrame
                src={activeImage}
                alt={product.title}
                mode={viewMode}
                frameStyle={frameFinish}
              />
            </div>

            {/* Print vs Framed Wall Mockup controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="inline-flex border border-[var(--rr-charcoal)]/20 bg-[var(--rr-ivory-soft)] p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode('print')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === 'print'
                      ? 'bg-[var(--rr-charcoal)] text-[var(--rr-ivory)]'
                      : 'text-[var(--rr-charcoal)]/75 hover:text-[var(--rr-charcoal)]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>{t.printView}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('wall')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === 'wall'
                      ? 'bg-[var(--rr-charcoal)] text-[var(--rr-ivory)]'
                      : 'text-[var(--rr-charcoal)]/75 hover:text-[var(--rr-charcoal)]'
                  }`}
                >
                  <Frame className="w-3.5 h-3.5" />
                  <span>{t.wallMockup}</span>
                </button>
              </div>

              {viewMode === 'wall' && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--rr-charcoal)]/60">{t.frameFinish}:</span>
                  {(['walnut', 'oak', 'charcoal'] as const).map((finish) => (
                    <button
                      key={finish}
                      type="button"
                      onClick={() => setFrameFinish(finish)}
                      className={`px-2.5 py-1 border text-xs transition-colors whitespace-nowrap cursor-pointer ${
                        frameFinish === finish
                          ? 'border-[var(--rr-burgundy)] text-[var(--rr-burgundy)] font-medium'
                          : 'border-[var(--rr-charcoal)]/20 text-[var(--rr-charcoal)]/70 hover:border-[var(--rr-charcoal)]/45'
                      }`}
                    >
                      {t[finish]}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {product.images.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto pt-1">
                {product.images.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIdx(idx)}
                    className={`w-16 aspect-[3/4] border overflow-hidden shrink-0 cursor-pointer ${
                      activeImageIdx === idx
                        ? 'border-[var(--rr-burgundy)] ring-1 ring-[var(--rr-burgundy)]'
                        : 'border-[var(--rr-charcoal)]/15 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.title} view ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right contiguous purchase module */}
          <div className="lg:col-span-5 space-y-6">
            <div>
              <div className="flex items-center gap-2 text-xs tracking-wider uppercase text-[var(--rr-burgundy)] font-medium">
                <span>{getAvailabilityLabel(product.availability, language)}</span>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--rr-charcoal)]/65">{product.stockCount} left</span>
              </div>
              <h2 className="mt-2 font-editorial text-3xl sm:text-4xl font-semibold leading-tight text-balance">
                {product.title}
              </h2>
              {product.subtitle && (
                <p className="mt-1 text-sm text-[var(--rr-charcoal)]/70">{product.subtitle}</p>
              )}
            </div>

            {/* Price */}
            <div className="flex items-baseline gap-3 pb-5 border-b border-[var(--rr-charcoal)]/12">
              <span className="text-2xl font-semibold tabular-nums text-[var(--rr-charcoal)]">
                {currentPrice.toLocaleString()} {settings.currencyLabel}
              </span>
              {compareAtPrice && (
                <span className="text-sm line-through tabular-nums text-[var(--rr-charcoal)]/45">
                  {compareAtPrice.toLocaleString()} {settings.currencyLabel}
                </span>
              )}
            </div>

            {/* Size selector */}
            <div className="space-y-2.5">
              <label className="block text-xs uppercase tracking-wider text-[var(--rr-charcoal)]/65 font-medium">
                {t.selectSize}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {sizes.map((size, idx) => {
                  const isActive = idx === selectedSizeIdx;
                  const sizePrice = product.priceMad + (size.priceDeltaMad || 0);
                  return (
                    <button
                      key={size.label}
                      type="button"
                      onClick={() => setSelectedSizeIdx(idx)}
                      className={`text-left px-3 py-2.5 border transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[var(--rr-charcoal)] bg-[var(--rr-charcoal)] text-[var(--rr-ivory)]'
                          : 'border-[var(--rr-charcoal)]/20 bg-[var(--rr-ivory-soft)] hover:border-[var(--rr-charcoal)]/50'
                      }`}
                    >
                      <div className="text-xs font-medium truncate">{size.label}</div>
                      <div className="text-[11px] opacity-75 tabular-nums">
                        {size.dimensions} · {sizePrice} {settings.currencyLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Primary Add to Cart CTA */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={isSoldOut}
                onClick={handleAdd}
                className="flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-sm font-medium tracking-wide transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{
                  backgroundColor: justAdded ? 'var(--rr-sage)' : 'var(--rr-burgundy)',
                  color: 'var(--rr-ivory)',
                }}
              >
                {justAdded ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>{t.added}</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-4 h-4" />
                    <span>{isSoldOut ? t.soldOut : t.addToBag}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleShare}
                title={t.shareLink}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3.5 border border-[var(--rr-charcoal)]/25 text-xs font-medium hover:border-[var(--rr-charcoal)] transition-colors whitespace-nowrap cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-[var(--rr-sage)]" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? t.copied : t.shareLink}</span>
              </button>
            </div>

            {/* Description */}
            <p className="text-sm leading-relaxed text-[var(--rr-charcoal)]/85">{product.description}</p>

            {/* Accession / Spec Grid */}
            <dl className="border-t border-[var(--rr-charcoal)]/12 divide-y divide-[var(--rr-charcoal)]/10 text-sm">
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-xs uppercase tracking-wider text-[var(--rr-charcoal)]/60">
                  {t.artist}
                </dt>
                <dd className="font-medium text-right">{product.artist}</dd>
              </div>
              <div className="py-3 flex justify-between gap-4">
                <dt className="text-xs uppercase tracking-wider text-[var(--rr-charcoal)]/60">
                  {t.edition}
                </dt>
                <dd className="text-right">{product.yearLabel}</dd>
              </div>
              <div className="py-3 space-y-1">
                <dt className="text-xs uppercase tracking-wider text-[var(--rr-charcoal)]/60">
                  {t.paperPrinting}
                </dt>
                <dd className="text-xs leading-relaxed text-[var(--rr-charcoal)]/80">
                  {product.paperSpec}
                </dd>
              </div>
            </dl>

            {/* Optional Editorial / Curatorial Story Note */}
            {product.editorialNote && (
              <div className="p-4 border border-[var(--rr-charcoal)]/15 bg-[var(--rr-ivory-soft)]">
                <div className="text-[11px] uppercase tracking-widest text-[var(--rr-burgundy)] font-medium mb-1.5">
                  {t.editorialNote}
                </div>
                <p className="font-editorial text-base italic leading-relaxed text-[var(--rr-charcoal)]/85">
                  “{product.editorialNote}”
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Related works */}
        {relatedProducts.length > 0 && (
          <div className="px-6 sm:px-8 lg:px-10 py-8 border-t border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
            <h3 className="font-editorial text-2xl font-medium mb-6">{t.relatedWorks}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
              {relatedProducts.slice(0, 3).map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectProduct(rel)}
                  className="text-left group cursor-pointer"
                >
                  <div className="border border-[var(--rr-charcoal)]/10 overflow-hidden bg-[var(--rr-ivory)]">
                    <ArtworkFrame src={rel.images[0] || ''} alt={rel.title} mode="print" />
                  </div>
                  <div className="mt-2.5 flex items-baseline justify-between gap-2">
                    <span className="font-editorial text-lg font-medium group-hover:text-[var(--rr-burgundy)] transition-colors truncate">
                      {rel.title}
                    </span>
                    <span className="text-xs font-medium tabular-nums shrink-0">
                      {rel.priceMad} {settings.currencyLabel}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--rr-charcoal)]/60">{rel.artist}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
