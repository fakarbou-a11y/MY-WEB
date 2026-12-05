import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Search, ShoppingBag, Sparkles, X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { ArchitectureGuideView } from './components/ArchitectureGuideView';
import { ArtworkFrame } from './components/ArtworkFrame';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { ProductDetailModal } from './components/ProductDetailModal';
import {
  getAvailabilityLabel,
  getCategoryDescription,
  getCategoryName,
  TRANSLATIONS,
} from './i18n';
import type {
  CartItem,
  Category,
  Collection,
  Language,
  Product,
  ProductSize,
  StoreSettings,
} from './types';

type PageRoute = 'store' | 'admin' | 'guide';
type CatalogTab = 'all' | 'new' | 'best' | 'featured';

const FALLBACK_SETTINGS: StoreSettings = {
  brandName: 'Reel & Relic',
  tagline: 'Art has no boundaries.',
  secondaryTagline: 'For the things that inspire us.',
  announcementText: 'Cash on Delivery across Morocco · Free shipping on orders over 750 MAD',
  heroHeadline: 'Art has no boundaries.',
  heroSubtitle: 'Discover a curated world of images, ideas and objects inspired by creativity.',
  heroCta: 'Explore the Collection',
  heroImage: '/src/assets/images/hero_gallery_atelier_1796421356563.jpg',
  spotlightProductId: null,
  aboutHeadline: 'An independent cultural gallery printed for living walls.',
  aboutBody:
    'Reel & Relic brings together cinema-inspired studies, acoustic graphics, literary editions, and tactile visual experiments.',
  aboutQuote:
    'A great frame holds more than ink and paper; it preserves the quiet moment a film, a song, or a verse first moved you.',
  newsletterHeadline: 'Receive gallery dispatches & edition releases',
  newsletterSubtitle: 'Seasonal print drops and studio notes delivered twice a month.',
  contactEmail: 'atelier@reelandrelic.ma',
  contactPhone: '+212 522 00 00 00',
  studioCity: 'Casablanca & Marrakech, Morocco',
  currencyLabel: 'MAD',
  defaultDeliveryFeeMad: 45,
  freeDeliveryThresholdMad: 750,
  cityShippingFees: [],
  palette: {
    warmIvory: '#F1E8D7',
    burgundy: '#722F35',
    charcoal: '#29251F',
    ochre: '#B88A55',
    mutedSage: '#879078',
  },
};

function lightenHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#F7F1E5';
  const r = Math.min(255, parseInt(clean.slice(0, 2), 16) + 10);
  const g = Math.min(255, parseInt(clean.slice(2, 4), 16) + 9);
  const b = Math.min(255, parseInt(clean.slice(4, 6), 16) + 12);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export default function App() {
  const [route, setRoute] = useState<PageRoute>(() => {
    if (window.location.hash === '#admin') return 'admin';
    if (window.location.hash === '#guide') return 'guide';
    return 'store';
  });
  const [language, setLanguage] = useState<Language>('en');
  const [settings, setSettings] = useState<StoreSettings>(FALLBACK_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  // Catalog filters
  const [catalogTab, setCatalogTab] = useState<CatalogTab>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all'>('all');
  const [selectedCollectionId, setSelectedCollectionId] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Active modals & drawers
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [policyModal, setPolicyModal] = useState<string | null>(null);
  const [addedToast, setAddedToast] = useState<string>('');

  // Cart persisted locally (non-sensitive items only)
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem('rr_cart_v1');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Newsletter state
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterDone, setNewsletterDone] = useState(false);
  const [newsletterError, setNewsletterError] = useState('');

  const fetchStorefront = useCallback(async () => {
    try {
      const res = await fetch('/api/storefront');
      if (!res.ok) return;
      const data = await res.json();
      setSettings(data.settings);
      setCategories(data.categories);
      setCollections(data.collections);
      setProducts(data.products);

      // Open product directly if hash is #product/<slug>
      if (window.location.hash.startsWith('#product/')) {
        const slug = window.location.hash.replace('#product/', '');
        const found = (data.products as Product[]).find((p) => p.slug === slug);
        if (found) setActiveProduct(found);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStorefront();
  }, [fetchStorefront]);

  // Sync hash navigation
  useEffect(() => {
    const handleHashChange = () => {
      const h = window.location.hash;
      if (h === '#admin') {
        setRoute('admin');
      } else if (h === '#guide') {
        setRoute('guide');
      } else {
        setRoute('store');
        if (h.startsWith('#product/')) {
          const slug = h.replace('#product/', '');
          const found = products.find((p) => p.slug === slug);
          if (found) setActiveProduct(found);
        }
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [products]);

  // Sync live editable palette & document title
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--rr-ivory', settings.palette.warmIvory);
    root.style.setProperty('--rr-ivory-soft', lightenHex(settings.palette.warmIvory));
    root.style.setProperty('--rr-burgundy', settings.palette.burgundy);
    root.style.setProperty('--rr-charcoal', settings.palette.charcoal);
    root.style.setProperty('--rr-ochre', settings.palette.ochre);
    root.style.setProperty('--rr-sage', settings.palette.mutedSage);
    document.title = `${settings.brandName} — ${settings.tagline}`;
  }, [settings]);

  // Sync language & Arabic RTL
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem('rr_cart_v1', JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  const navigateRoute = (next: PageRoute) => {
    setRoute(next);
    if (next === 'admin') {
      window.location.hash = 'admin';
    } else if (next === 'guide') {
      window.location.hash = 'guide';
    } else {
      if (
        window.location.hash === '#admin' ||
        window.location.hash === '#guide' ||
        window.location.hash.startsWith('#product/')
      ) {
        history.replaceState(null, '', window.location.pathname);
      }
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const addToCart = (product: Product, size: ProductSize) => {
    const unitPriceMad = product.priceMad + (size.priceDeltaMad || 0);
    setCart((prev) => {
      const idx = prev.findIndex(
        (item) => item.productId === product.id && item.sizeLabel === size.label
      );
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          productId: product.id,
          slug: product.slug,
          title: product.title,
          artist: product.artist,
          image: product.images[0] || '/artworks/nocturne_35mm.svg',
          sizeLabel: size.label,
          dimensions: size.dimensions,
          unitPriceMad,
          quantity: 1,
        },
      ];
    });
    setAddedToast(product.title);
    setTimeout(() => setAddedToast(''), 2200);
  };

  const updateCartQty = (productId: number, sizeLabel: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.sizeLabel === sizeLabel
            ? { ...item, quantity: item.quantity + delta }
            : item
        )
        .filter((item) => item.quantity > 0)
    );
  };

  const removeCartItem = (productId: number, sizeLabel: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.productId === productId && item.sizeLabel === sizeLabel))
    );
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (catalogTab === 'new' && !p.isNewArrival) return false;
      if (catalogTab === 'best' && !p.isBestSeller) return false;
      if (catalogTab === 'featured' && !p.isFeatured) return false;
      if (selectedCategoryId !== 'all' && p.categoryId !== selectedCategoryId) return false;
      if (selectedCollectionId !== 'all' && p.collectionId !== selectedCollectionId) return false;
      if (q) {
        const hay = `${p.title} ${p.subtitle} ${p.artist} ${p.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, catalogTab, selectedCategoryId, selectedCollectionId, searchQuery]);

  const spotlightProduct = useMemo(() => {
    if (settings.spotlightProductId) {
      const exact = products.find((p) => p.id === settings.spotlightProductId);
      if (exact) return exact;
    }
    return products.find((p) => p.isSpotlight) || products[0] || null;
  }, [products, settings.spotlightProductId]);

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const t = TRANSLATIONS[language];

  if (route === 'admin') {
    return (
      <AdminDashboard
        onExit={() => navigateRoute('store')}
        onStorefrontUpdated={fetchStorefront}
      />
    );
  }

  if (route === 'guide') {
    return (
      <ArchitectureGuideView
        brandName={settings.brandName}
        onBack={() => navigateRoute('store')}
        onOpenAdmin={() => navigateRoute('admin')}
      />
    );
  }

  const handleNewsletterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setNewsletterError('');
    try {
      const res = await fetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: newsletterEmail, language }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNewsletterError(data.error || 'Could not subscribe.');
        return;
      }
      setNewsletterDone(true);
      setNewsletterEmail('');
    } catch {
      setNewsletterError('Connection error.');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--rr-ivory)] text-[var(--rr-charcoal)] paper-grain flex flex-col">
      {/* Slim editorial utility & announcement bar */}
      {!bannerDismissed && (
        <div className="border-b border-[var(--rr-charcoal)]/12 bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] px-4 sm:px-8 h-9 flex items-center justify-between text-[11px] tracking-wide">
          <div className="truncate pe-4">{settings.announcementText}</div>
          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-2">
              {(['en', 'fr', 'ar'] as const).map((langCode) => (
                <button
                  key={langCode}
                  type="button"
                  onClick={() => setLanguage(langCode)}
                  className={`uppercase cursor-pointer transition-opacity ${
                    language === langCode ? 'font-semibold underline underline-offset-4' : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {langCode}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => navigateRoute('admin')}
              className="hidden sm:inline opacity-80 hover:opacity-100 underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              {t.nav.admin}
            </button>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              aria-label="Dismiss announcement"
              className="opacity-65 hover:opacity-100 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[var(--rr-ivory)]/95 backdrop-blur-sm border-b border-[var(--rr-charcoal)]/12 px-4 sm:px-8 lg:px-12 py-4 flex items-center justify-between gap-8">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="font-editorial text-2xl sm:text-[26px] font-semibold tracking-tight text-[var(--rr-charcoal)] whitespace-nowrap shrink-0"
        >
          {settings.brandName}
        </a>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm text-[var(--rr-charcoal)]/80">
          <a
            href="#catalog"
            className="hover:text-[var(--rr-burgundy)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {t.nav.catalog}
          </a>
          <a
            href="#collections"
            className="hover:text-[var(--rr-burgundy)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {t.nav.collections}
          </a>
          <a
            href="#editorial"
            className="hover:text-[var(--rr-burgundy)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
          >
            {t.nav.about}
          </a>
          <button
            type="button"
            onClick={() => navigateRoute('guide')}
            className="hover:text-[var(--rr-burgundy)] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.nav.guide}
          </button>
        </nav>

        {/* Zone 3: 1 primary action (Bag) */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] hover:bg-[var(--rr-burgundy)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span className="tabular-nums">
              {t.nav.bag} ({cartCount})
            </span>
          </button>
        </div>
      </header>

      {/* Subtle add-to-bag toast */}
      {addedToast && (
        <div className="fixed bottom-6 end-6 z-40 px-4 py-3 bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] text-xs flex items-center gap-2.5 shadow-xl">
          <Check className="w-4 h-4 text-[var(--rr-ochre)]" />
          <span>
            {addedToast} — {t.product.added}
          </span>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="underline text-[var(--rr-ochre)] ms-2 cursor-pointer"
          >
            {t.nav.bag}
          </button>
        </div>
      )}

      <main className="flex-1">
        {/* ==================== 1. IMMERSIVE EDITORIAL HERO ==================== */}
        <section id="top" className="border-b border-[var(--rr-charcoal)]/12">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
              <div className="space-y-5">
                <p className="text-xs uppercase tracking-[0.2em] text-[var(--rr-burgundy)] font-medium">
                  {t.hero.kicker}
                </p>
                <h1 className="font-editorial text-4xl sm:text-5xl lg:text-[58px] font-semibold leading-[1.05] text-balance">
                  {settings.heroHeadline}
                </h1>
                <p className="text-base sm:text-lg leading-relaxed text-[var(--rr-charcoal)]/80 max-w-xl">
                  {settings.heroSubtitle}
                </p>
                <p className="font-editorial italic text-xl text-[var(--rr-charcoal)]/70">
                  “{settings.secondaryTagline}”
                </p>
              </div>

              <div className="space-y-6 pt-2">
                <div className="flex flex-wrap items-center gap-4">
                  <a
                    href="#catalog"
                    className="inline-flex items-center gap-2.5 px-7 py-3.5 text-xs font-medium uppercase tracking-widest transition-colors whitespace-nowrap"
                    style={{ backgroundColor: 'var(--rr-burgundy)', color: 'var(--rr-ivory)' }}
                  >
                    <span>{settings.heroCta}</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <a
                    href="#editorial"
                    className="inline-flex items-center px-4 py-3.5 text-xs font-medium uppercase tracking-widest border border-[var(--rr-charcoal)]/25 hover:border-[var(--rr-charcoal)] transition-colors whitespace-nowrap"
                  >
                    {t.hero.secondaryCta}
                  </a>
                </div>

                <p className="text-xs text-[var(--rr-charcoal)]/65 pt-4 border-t border-[var(--rr-charcoal)]/12">
                  {t.hero.archivalPromise}
                </p>
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col">
              <div className="flex-1 min-h-[320px] lg:min-h-[460px] border border-[var(--rr-charcoal)]/15 overflow-hidden bg-[var(--rr-ivory-soft)]">
                <img
                  src={settings.heroImage}
                  alt={settings.brandName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="mt-2.5 flex items-center justify-between text-xs text-[var(--rr-charcoal)]/60">
                <span className="font-editorial italic">
                  Fig. 01 — {settings.studioCity}
                </span>
                <span className="tabular-nums">Archive Edition 2026</span>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 2. CURATED DISCIPLINES (CATEGORIES 01–05) ==================== */}
        <section id="collections" className="border-b border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-14 space-y-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <h2 className="font-editorial text-3xl sm:text-4xl font-semibold">
                  {t.sections.collectionsTitle}
                </h2>
                <p className="text-sm text-[var(--rr-charcoal)]/75 leading-relaxed">
                  {t.sections.collectionsLead}
                </p>
              </div>
              {collections.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedCollectionId('all')}
                    className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                      selectedCollectionId === 'all'
                        ? 'bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] border-[var(--rr-charcoal)]'
                        : 'border-[var(--rr-charcoal)]/20 hover:border-[var(--rr-charcoal)]'
                    }`}
                  >
                    All Folios
                  </button>
                  {collections.map((col) => (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => {
                        setSelectedCollectionId(col.id);
                        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className={`px-3 py-1.5 text-xs border transition-colors cursor-pointer whitespace-nowrap ${
                        selectedCollectionId === col.id
                          ? 'bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] border-[var(--rr-charcoal)]'
                          : 'border-[var(--rr-charcoal)]/20 hover:border-[var(--rr-charcoal)]'
                      }`}
                    >
                      {col.title}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {categories.map((cat) => {
                const isSelected = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategoryId(isSelected ? 'all' : cat.id);
                      document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className={`text-start p-5 border transition-colors flex flex-col justify-between gap-4 cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] border-[var(--rr-charcoal)]'
                        : 'bg-[var(--rr-ivory)] border-[var(--rr-charcoal)]/15 hover:border-[var(--rr-burgundy)]'
                    }`}
                  >
                    <div className="space-y-2">
                      <div
                        className="text-xs font-medium tracking-widest tabular-nums"
                        style={{ color: isSelected ? 'var(--rr-ochre)' : 'var(--rr-burgundy)' }}
                      >
                        {cat.indexCode}.
                      </div>
                      <h3 className="font-editorial text-2xl font-semibold">
                        {getCategoryName(cat, language)}
                      </h3>
                      <p className="text-xs leading-relaxed opacity-75">
                        {getCategoryDescription(cat, language)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* ==================== 3. THE PRINT ARCHIVE (CATALOG, NEW ARRIVALS, BEST SELLERS) ==================== */}
        <section id="catalog" className="border-b border-[var(--rr-charcoal)]/12">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-14 space-y-8">
            {/* Toolbar: Tabs + Search + Category Reset */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-6 border-b border-[var(--rr-charcoal)]/12">
              <div className="space-y-3">
                <h2 className="font-editorial text-3xl sm:text-4xl font-semibold">
                  {t.sections.catalogTitle}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      ['all', t.sections.allWorks],
                      ['new', t.sections.newArrivals],
                      ['best', t.sections.bestSellers],
                      ['featured', t.sections.curated],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCatalogTab(key)}
                      className={`px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        catalogTab === key
                          ? 'bg-[var(--rr-burgundy)] text-[var(--rr-ivory)]'
                          : 'bg-[var(--rr-ivory-soft)] text-[var(--rr-charcoal)]/80 hover:text-[var(--rr-charcoal)] border border-[var(--rr-charcoal)]/12'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-4 h-4 absolute top-1/2 -translate-y-1/2 start-3 text-[var(--rr-charcoal)]/45" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t.sections.searchPlaceholder}
                    className="w-full ps-9 pe-3 py-2 text-xs bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 focus:outline-none focus:border-[var(--rr-charcoal)]"
                  />
                </div>
                <select
                  aria-label="Filter by category"
                  value={selectedCategoryId}
                  onChange={(e) =>
                    setSelectedCategoryId(e.target.value === 'all' ? 'all' : Number(e.target.value))
                  }
                  className="px-3 py-2 text-xs bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20"
                >
                  <option value="all">{t.sections.allWorks}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.indexCode}. {getCategoryName(c, language)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="aspect-[3/4] bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/10 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="py-16 text-center space-y-3 border border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
                <p className="font-editorial text-2xl">No artworks match your current filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCatalogTab('all');
                    setSelectedCategoryId('all');
                    setSelectedCollectionId('all');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 text-xs underline cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
                {filteredProducts.map((product) => {
                  const category = categories.find((c) => c.id === product.categoryId);
                  const defaultSize = product.sizes[0] || {
                    label: 'Standard',
                    dimensions: '30 × 40 cm',
                    priceDeltaMad: 0,
                    stock: product.stockCount,
                  };
                  const isSoldOut = product.availability === 'sold_out' || product.stockCount <= 0;

                  return (
                    <article
                      key={product.id}
                      className="group flex flex-col justify-between space-y-4 transition-transform duration-200 hover:-translate-y-0.5"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProduct(product);
                            window.location.hash = `product/${product.slug}`;
                          }}
                          className="w-full text-left block border border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)] overflow-hidden cursor-pointer"
                        >
                          <ArtworkFrame
                            src={product.images[0] || ''}
                            alt={product.title}
                            mode="print"
                          />
                        </button>

                        {/* Clean unboxed metadata (Zero-Pill Rule) */}
                        <div className="mt-4 flex items-center gap-2 text-[11px] uppercase tracking-wider text-[var(--rr-charcoal)]/60">
                          <span>{category ? getCategoryName(category, language) : 'Archive'}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              product.availability === 'limited'
                                ? 'text-[var(--rr-burgundy)] font-medium'
                                : ''
                            }
                          >
                            {getAvailabilityLabel(product.availability, language)}
                          </span>
                        </div>

                        <div className="mt-1 flex items-baseline justify-between gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveProduct(product);
                              window.location.hash = `product/${product.slug}`;
                            }}
                            className="text-start font-editorial text-2xl font-semibold leading-snug group-hover:text-[var(--rr-burgundy)] transition-colors cursor-pointer"
                          >
                            {product.title}
                          </button>
                          <div className="shrink-0 text-end tabular-nums">
                            <span className="text-sm font-semibold">
                              {product.priceMad} {settings.currencyLabel}
                            </span>
                            {product.compareAtMad && (
                              <span className="ms-1.5 text-xs line-through opacity-50">
                                {product.compareAtMad}
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="mt-0.5 text-xs text-[var(--rr-charcoal)]/65">
                          {product.artist} · {defaultSize.dimensions}
                        </p>
                      </div>

                      <div className="pt-2 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={isSoldOut}
                          onClick={() => addToCart(product, defaultSize)}
                          className="flex-1 py-2.5 px-4 text-xs font-medium border border-[var(--rr-charcoal)] hover:bg-[var(--rr-charcoal)] hover:text-[var(--rr-ivory)] transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                        >
                          {isSoldOut ? t.product.soldOut : t.product.addToBag}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProduct(product);
                            window.location.hash = `product/${product.slug}`;
                          }}
                          className="py-2.5 px-4 text-xs font-medium bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 hover:border-[var(--rr-charcoal)] transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {t.product.viewWork}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* ==================== 4. SPOTLIGHT & EDITORIAL ABOUT SECTION ==================== */}
        <section id="editorial" className="border-b border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            {spotlightProduct && (
              <div className="lg:col-span-5">
                <button
                  type="button"
                  onClick={() => setActiveProduct(spotlightProduct)}
                  className="w-full block border border-[var(--rr-charcoal)]/15 cursor-pointer"
                >
                  <ArtworkFrame
                    src={spotlightProduct.images[0] || ''}
                    alt={spotlightProduct.title}
                    mode="wall"
                    frameStyle={spotlightProduct.mockupStyle}
                  />
                </button>
                <div className="mt-3 flex items-center justify-between text-xs text-[var(--rr-charcoal)]/65">
                  <span className="font-editorial italic">
                    {t.sections.spotlightKicker}: {spotlightProduct.title}
                  </span>
                  <span className="tabular-nums">
                    {spotlightProduct.priceMad} {settings.currencyLabel}
                  </span>
                </div>
              </div>
            )}

            <div className={spotlightProduct ? 'lg:col-span-7 space-y-6' : 'lg:col-span-12 space-y-6'}>
              <p className="text-xs uppercase tracking-[0.2em] text-[var(--rr-burgundy)] font-medium">
                {t.sections.aboutKicker}
              </p>
              <h2 className="font-editorial text-3xl sm:text-5xl font-semibold leading-tight text-balance">
                {settings.aboutHeadline}
              </h2>
              <p className="text-base leading-relaxed text-[var(--rr-charcoal)]/85 max-w-2xl">
                {settings.aboutBody}
              </p>

              {/* Editorial Pull Quote (top & bottom hairline dividers, no thick left bar) */}
              <blockquote className="py-5 border-y border-[var(--rr-charcoal)]/20 font-editorial italic text-xl sm:text-2xl text-[var(--rr-charcoal)]/90 max-w-2xl">
                “{settings.aboutQuote}”
              </blockquote>

              <div className="flex flex-wrap items-center gap-6 pt-2 text-xs text-[var(--rr-charcoal)]/75">
                <span>Archival 310gsm Cotton Rag</span>
                <span aria-hidden="true">·</span>
                <span>12-Color Pigment Printing</span>
                <span aria-hidden="true">·</span>
                <span>{settings.studioCity}</span>
              </div>
            </div>
          </div>
        </section>

        {/* ==================== 5. GALLERY DISPATCHES (NEWSLETTER) ==================== */}
        <section className="border-b border-[var(--rr-charcoal)]/12">
          <div className="max-w-3xl mx-auto px-4 sm:px-8 py-16 text-center space-y-5">
            <p className="text-xs uppercase tracking-[0.2em] text-[var(--rr-burgundy)] font-medium">
              {t.sections.newsletterKicker}
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-balance">
              {settings.newsletterHeadline}
            </h2>
            <p className="text-sm text-[var(--rr-charcoal)]/75">{settings.newsletterSubtitle}</p>

            {newsletterDone ? (
              <div className="inline-flex items-center gap-2 px-5 py-3 bg-[var(--rr-ivory-soft)] border border-[var(--rr-sage)]/40 text-xs font-medium text-[var(--rr-sage)]">
                <Sparkles className="w-4 h-4" />
                <span>{t.sections.subscribed}</span>
              </div>
            ) : (
              <form
                onSubmit={handleNewsletterSubmit}
                className="flex flex-col sm:flex-row gap-3 max-w-md mx-auto pt-2"
              >
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder={t.sections.newsletterPlaceholder}
                  className="flex-1 px-4 py-3 text-sm bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 focus:outline-none focus:border-[var(--rr-charcoal)]"
                />
                <button
                  type="submit"
                  className="px-6 py-3 text-xs font-medium uppercase tracking-widest cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: 'var(--rr-charcoal)', color: 'var(--rr-ivory)' }}
                >
                  {t.sections.subscribe}
                </button>
              </form>
            )}
            {newsletterError && (
              <p className="text-xs text-[var(--rr-burgundy)]">{newsletterError}</p>
            )}
          </div>
        </section>
      </main>

      {/* ==================== 6. REFINED GALLERY FOOTER ==================== */}
      <footer className="bg-[var(--rr-charcoal)] text-[var(--rr-ivory)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 lg:px-12 py-12 grid grid-cols-1 md:grid-cols-4 gap-8 text-xs">
          <div className="space-y-3">
            <div className="font-editorial text-2xl font-semibold">{settings.brandName}</div>
            <p className="opacity-75 leading-relaxed">{settings.tagline}</p>
            <p className="opacity-60">{t.footer.rights}</p>
          </div>

          <div className="space-y-2.5">
            <div className="uppercase tracking-widest opacity-60">{t.footer.support}</div>
            <p className="opacity-90">{settings.contactEmail}</p>
            <p className="opacity-90 tabular-nums">{settings.contactPhone}</p>
            <p className="opacity-75">{settings.studioCity}</p>
          </div>

          <div className="space-y-2">
            <div className="uppercase tracking-widest opacity-60">{t.footer.policies}</div>
            <button
              type="button"
              onClick={() =>
                setPolicyModal(
                  `Orders ship across Morocco within 2–5 business days. Free delivery applies automatically above ${settings.freeDeliveryThresholdMad} ${settings.currencyLabel}.`
                )
              }
              className="block opacity-85 hover:opacity-100 underline-offset-4 hover:underline cursor-pointer text-start"
            >
              {t.footer.shippingPolicy}
            </button>
            <button
              type="button"
              onClick={() =>
                setPolicyModal(
                  'All orders are payable in Cash on Delivery (MAD) directly to our courier upon inspection of the sealed archival tube or flat folio.'
                )
              }
              className="block opacity-85 hover:opacity-100 underline-offset-4 hover:underline cursor-pointer text-start"
            >
              {t.footer.codPolicy}
            </button>
            <button
              type="button"
              onClick={() =>
                setPolicyModal(
                  'Customer phone numbers and delivery addresses are used strictly for order fulfillment and are never shared with third parties or exposed publicly.'
                )
              }
              className="block opacity-85 hover:opacity-100 underline-offset-4 hover:underline cursor-pointer text-start"
            >
              {t.footer.privacyPolicy}
            </button>
          </div>

          <div className="space-y-2.5">
            <div className="uppercase tracking-widest opacity-60">Owner &amp; Languages</div>
            <button
              type="button"
              onClick={() => navigateRoute('guide')}
              className="block opacity-85 hover:opacity-100 underline cursor-pointer text-start"
            >
              {t.footer.ownerGuide}
            </button>
            <button
              type="button"
              onClick={() => navigateRoute('admin')}
              className="block opacity-85 hover:opacity-100 underline cursor-pointer text-start"
            >
              {t.footer.adminPortal}
            </button>
            <div className="flex items-center gap-3 pt-2">
              {(['en', 'fr', 'ar'] as const).map((langCode) => (
                <button
                  key={langCode}
                  type="button"
                  onClick={() => setLanguage(langCode)}
                  className={`uppercase cursor-pointer ${
                    language === langCode ? 'underline font-semibold' : 'opacity-65 hover:opacity-100'
                  }`}
                >
                  {langCode}
                </button>
              ))}
            </div>
          </div>
        </div>
      </footer>

      {/* Policy Modal */}
      {policyModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--rr-charcoal)]/60 p-4"
          onClick={() => setPolicyModal(null)}
        >
          <div
            className="max-w-md w-full bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-editorial text-2xl font-semibold">{t.footer.policies}</h3>
            <p className="text-sm leading-relaxed text-[var(--rr-charcoal)]/85">{policyModal}</p>
            <button
              type="button"
              onClick={() => setPolicyModal(null)}
              className="px-4 py-2 text-xs bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={activeProduct}
        categories={categories}
        relatedProducts={products.filter(
          (p) => activeProduct && p.id !== activeProduct.id && p.categoryId === activeProduct.categoryId
        )}
        settings={settings}
        language={language}
        onClose={() => {
          setActiveProduct(null);
          if (window.location.hash.startsWith('#product/')) {
            history.replaceState(null, '', window.location.pathname);
          }
        }}
        onSelectProduct={(p) => {
          setActiveProduct(p);
          window.location.hash = `product/${p.slug}`;
        }}
        onAddToCart={addToCart}
      />

      {/* Cart & Cash on Delivery Checkout Drawer */}
      <CartCheckoutDrawer
        isOpen={cartOpen}
        items={cart}
        settings={settings}
        language={language}
        onClose={() => setCartOpen(false)}
        onUpdateQty={updateCartQty}
        onRemoveItem={removeCartItem}
        onOrderSuccess={() => {
          setCart([]);
          fetchStorefront();
        }}
      />
    </div>
  );
}
