import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  Database,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  ImagePlus,
  LayoutDashboard,
  Lock,
  LogOut,
  Package,
  Palette,
  Percent,
  Plus,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import type {
  AdminAuthStatus,
  Category,
  Collection,
  DiscountCode,
  OrderRecord,
  OrderStatus,
  Product,
  ProductSize,
  StoreSettings,
} from '../types';

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'collections'
  | 'orders'
  | 'inventory'
  | 'discounts'
  | 'shipping'
  | 'homepage'
  | 'settings';

interface AdminDashboardProps {
  onExit: () => void;
  onStorefrontUpdated: () => void;
}

export function AdminDashboard({ onExit, onStorefrontUpdated }: AdminDashboardProps) {
  // Keep admin token strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [emailInput, setEmailInput] = useState('');
  const [bootstrapSecretInput, setBootstrapSecretInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [totpInput, setTotpInput] = useState('');
  const [requiresTotp, setRequiresTotp] = useState(false);
  const [authError, setAuthError] = useState('');
  const [showRecovery, setShowRecovery] = useState(false);
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryMessage, setRecoveryMessage] = useState('');

  const isSupabaseMode = authStatus?.persistenceMode === 'supabase';

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<string>('');

  // Dashboard data
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [discounts, setDiscounts] = useState<DiscountCode[]>([]);
  const [subscriberCount, setSubscriberCount] = useState(0);
  const [totpEnabled, setTotpEnabled] = useState(false);

  // Product editor state
  const [editingProduct, setEditingProduct] = useState<Partial<Product> | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Category & Collection forms
  const [newCategory, setNewCategory] = useState({
    indexCode: '06',
    nameEn: '',
    nameFr: '',
    nameAr: '',
    descriptionEn: '',
  });
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [newCollection, setNewCollection] = useState({
    title: '',
    subtitle: 'Archive Folio',
    description: '',
  });

  // Discount form
  const [newDiscount, setNewDiscount] = useState({
    code: '',
    type: 'percent' as 'percent' | 'fixed',
    value: 15,
    minOrderMad: 300,
  });

  // Shipping new city form
  const [newCityShipping, setNewCityShipping] = useState({ city: '', feeMad: 45 });

  // Order filter
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [orderSearch, setOrderSearch] = useState('');

  // Security 2FA & password state
  const [totpSetup, setTotpSetup] = useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState('');
  const [totpDisableCode, setTotpDisableCode] = useState('');
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const authFetch = useCallback(
    async (url: string, options: RequestInit = {}) => {
      const headers = new Headers(options.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...options, headers });
    },
    [token]
  );

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    setLoadingData(true);
    try {
      const res = await authFetch('/api/admin/dashboard');
      if (res.status === 401) {
        setToken(null);
        return;
      }
      const data = await res.json();
      setSettings(data.settings);
      setCategories(data.categories);
      setCollections(data.collections);
      setProducts(data.products);
      setOrders(data.orders);
      setDiscounts(data.discounts);
      setSubscriberCount(data.subscriberCount || 0);
      setTotpEnabled(Boolean(data.totpEnabled));
    } finally {
      setLoadingData(false);
    }
  }, [token, authFetch]);

  useEffect(() => {
    fetch('/api/admin/auth/status')
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          throw new Error(data.error || 'Unable to verify authentication status.');
        }
        setAuthStatus(data as AdminAuthStatus);
      })
      .catch((err) => {
        setAuthError(err instanceof Error ? err.message : 'Unable to connect to admin auth.');
      })
      .finally(() => setAuthLoading(false));
  }, []);

  useEffect(() => {
    if (token) {
      loadDashboard();
    }
  }, [token, loadDashboard]);

  const handleClaim = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (isSupabaseMode && !emailInput.trim()) {
      setAuthError('Enter your administrator email address.');
      return;
    }
    if (passwordInput.length < 8) {
      setAuthError('Choose a strong password of at least 8 characters.');
      return;
    }
    if (passwordInput !== confirmPasswordInput) {
      setAuthError('Passwords do not match.');
      return;
    }
    const res = await fetch('/api/admin/auth/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: isSupabaseMode ? emailInput.trim() : undefined,
        bootstrapSecret: isSupabaseMode ? bootstrapSecretInput.trim() : undefined,
        password: passwordInput,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'Could not claim admin ownership.');
      return;
    }
    setToken(data.token);
    setPasswordInput('');
    setConfirmPasswordInput('');
    setBootstrapSecretInput('');
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const res = await fetch('/api/admin/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: isSupabaseMode ? emailInput.trim() : undefined,
        password: passwordInput,
        totpCode: totpInput,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'Invalid credentials.');
      return;
    }
    if (data.requiresTotp) {
      setRequiresTotp(true);
      return;
    }
    setToken(data.token);
    setPasswordInput('');
    setTotpInput('');
    setRequiresTotp(false);
  };

  const handleRecoverPassword = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setRecoveryMessage('');
    const res = await fetch('/api/admin/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: recoveryEmail.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAuthError(data.error || 'Could not send recovery email.');
      return;
    }
    setRecoveryMessage(
      data.message ||
        'If that administrator email is registered, a password recovery link has been sent.'
    );
  };

  const handleLogout = async () => {
    if (token) {
      await authFetch('/api/admin/auth/logout', { method: 'POST' });
    }
    setToken(null);
    onExit();
  };

  const handleImageUpload = async (file: File, onSuccessUrl: (url: string) => void) => {
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const res = await authFetch('/api/admin/upload', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || 'Upload failed.');
        return;
      }
      onSuccessUrl(data.url);
      showToast('Artwork image uploaded.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveSettings = async (nextSettings: StoreSettings) => {
    const res = await authFetch('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(nextSettings),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Failed to save settings.');
      return;
    }
    setSettings(data.settings);
    onStorefrontUpdated();
    showToast('Store settings saved and published.');
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    const isNew = !editingProduct.id;
    const url = isNew ? '/api/admin/products' : `/api/admin/products/${editingProduct.id}`;
    const method = isNew ? 'POST' : 'PUT';
    const res = await authFetch(url, { method, body: JSON.stringify(editingProduct) });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not save artwork.');
      return;
    }
    setEditingProduct(null);
    await loadDashboard();
    onStorefrontUpdated();
    showToast(isNew ? 'Artwork published to gallery.' : 'Artwork updated.');
  };

  const handleDeleteProduct = async (id: number) => {
    const res = await authFetch(`/api/admin/products/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadDashboard();
      onStorefrontUpdated();
      showToast('Artwork deleted.');
    }
  };

  const handleQuickProductUpdate = async (product: Product, patch: Partial<Product>) => {
    const res = await authFetch(`/api/admin/products/${product.id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      await loadDashboard();
      onStorefrontUpdated();
      showToast('Updated.');
    }
  };

  const handleDownloadBackup = async (format: 'json' | 'sqlite') => {
    const res = await authFetch(`/api/admin/backup/${format}`);
    if (!res.ok) {
      showToast('Backup download failed.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reel-and-relic-backup-${new Date().toISOString().slice(0, 10)}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadProjectZip = async () => {
    const res = await authFetch('/api/admin/export-zip');
    if (!res.ok) {
      showToast('Project ZIP export failed.');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'reel-and-relic-project.zip';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Project source ZIP downloaded.');
  };

  // ==================== AUTH SCREEN ====================
  if (!token) {
    return (
      <div className="min-h-screen bg-[var(--rr-ivory)] text-[var(--rr-charcoal)] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 p-8 space-y-6 shadow-lg">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs uppercase tracking-wider border border-[var(--rr-charcoal)]/20 bg-[var(--rr-ivory)] text-[var(--rr-charcoal)] hover:bg-[var(--rr-charcoal)] hover:text-[var(--rr-ivory)] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Storefront</span>
            </button>
            <Lock className="w-4 h-4 text-[var(--rr-burgundy)]" />
          </div>

          {authLoading ? (
            <p className="text-sm text-[var(--rr-charcoal)]/70">Checking administrator access...</p>
          ) : authStatus?.needsClaim ? (
            <form onSubmit={handleClaim} className="space-y-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-[var(--rr-burgundy)] font-medium">
                  First-Run Owner Setup
                </p>
                <h1 className="font-editorial text-3xl font-semibold mt-1">Claim Store Ownership</h1>
                <p className="text-xs text-[var(--rr-charcoal)]/75 mt-2 leading-relaxed">
                  Public registration is disabled. Create your private administrator password to
                  lock and manage your gallery.
                </p>
              </div>
              {isSupabaseMode && (
                <div>
                  <label className="block text-xs font-medium mb-1">Owner Email</label>
                  <input
                    type="email"
                    required
                    placeholder="owner@reelandrelic.ma"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                  />
                </div>
              )}
              {isSupabaseMode && authStatus?.bootstrapRequiresSecret && (
                <div>
                  <label className="block text-xs font-medium mb-1">Bootstrap Secret</label>
                  <input
                    type="password"
                    required
                    value={bootstrapSecretInput}
                    onChange={(e) => setBootstrapSecretInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium mb-1">Owner Password (min 8 chars)</label>
                <input
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Confirm Password</label>
                <input
                  type="password"
                  required
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                />
              </div>
              {authError && <p className="text-xs text-[var(--rr-burgundy)]">{authError}</p>}
              <button
                type="submit"
                className="w-full py-3 text-sm font-medium bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] cursor-pointer"
              >
                Create Owner Account
              </button>
            </form>
          ) : showRecovery && isSupabaseMode ? (
            <form onSubmit={handleRecoverPassword} className="space-y-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-[var(--rr-burgundy)] font-medium">
                  Administrator Recovery
                </p>
                <h1 className="font-editorial text-3xl font-semibold mt-1">Reset Password</h1>
                <p className="text-xs text-[var(--rr-charcoal)]/75 mt-2 leading-relaxed">
                  Enter your administrator email to receive a Supabase password recovery link.
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Administrator Email</label>
                <input
                  type="email"
                  required
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                />
              </div>
              {authError && <p className="text-xs text-[var(--rr-burgundy)]">{authError}</p>}
              {recoveryMessage && (
                <p className="text-xs text-[var(--rr-sage)] leading-relaxed">{recoveryMessage}</p>
              )}
              <button
                type="submit"
                className="w-full py-3 text-sm font-medium bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] cursor-pointer"
              >
                Send Recovery Email
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowRecovery(false);
                  setAuthError('');
                  setRecoveryMessage('');
                }}
                className="w-full text-xs underline text-[var(--rr-charcoal)]/75 cursor-pointer"
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-[var(--rr-burgundy)] font-medium">
                  Private Gallery Portal
                </p>
                <h1 className="font-editorial text-3xl font-semibold mt-1">Administrator Sign In</h1>
              </div>

              {isSupabaseMode && (
                <div>
                  <label className="block text-xs font-medium mb-1">Administrator Email</label>
                  <input
                    type="email"
                    required
                    placeholder="owner@reelandrelic.ma"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium mb-1">Administrator Password</label>
                <input
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                />
              </div>

              {requiresTotp && !isSupabaseMode && (
                <div>
                  <label className="block text-xs font-medium mb-1">
                    6-Digit 2FA Authenticator Code
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={totpInput}
                    onChange={(e) => setTotpInput(e.target.value)}
                    placeholder="000000"
                    className="w-full px-3.5 py-2.5 text-sm tracking-widest tabular-nums bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                  />
                </div>
              )}

              {authError && <p className="text-xs text-[var(--rr-burgundy)]">{authError}</p>}

              <button
                type="submit"
                className="w-full py-3 text-sm font-medium bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] cursor-pointer"
              >
                {requiresTotp ? 'Verify & Enter Dashboard' : 'Sign In'}
              </button>

              {isSupabaseMode && (
                <button
                  type="button"
                  onClick={() => {
                    setShowRecovery(true);
                    setRecoveryEmail(emailInput);
                    setAuthError('');
                  }}
                  className="w-full text-xs underline text-[var(--rr-charcoal)]/70 hover:text-[var(--rr-charcoal)] cursor-pointer"
                >
                  Forgot password?
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                className="w-full py-2.5 text-xs uppercase tracking-wider border border-[var(--rr-charcoal)]/20 text-[var(--rr-charcoal)]/80 hover:text-[var(--rr-charcoal)] hover:border-[var(--rr-charcoal)] transition-colors cursor-pointer"
              >
                Back to Public Storefront
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ==================== AUTHENTICATED DASHBOARD ====================
  const totalRevenue = orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.totalMad, 0);
  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;
  const lowStockProducts = products.filter((p) => p.stockCount <= 5);

  const filteredOrders = orders.filter((o) => {
    const matchStatus = orderStatusFilter === 'all' || o.status === orderStatusFilter;
    const q = orderSearch.trim().toLowerCase();
    const matchQuery =
      !q ||
      o.orderNumber.toLowerCase().includes(q) ||
      o.customerName.toLowerCase().includes(q) ||
      o.city.toLowerCase().includes(q);
    return matchStatus && matchQuery;
  });

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'products', label: 'Products', icon: ImagePlus },
    { id: 'categories', label: 'Categories', icon: FolderOpen },
    { id: 'collections', label: 'Collections', icon: Package },
    { id: 'orders', label: 'Orders', icon: ShoppingCart },
    { id: 'inventory', label: 'Inventory', icon: Database },
    { id: 'discounts', label: 'Discounts', icon: Percent },
    { id: 'shipping', label: 'Shipping', icon: Truck },
    { id: 'homepage', label: 'Homepage', icon: Palette },
    { id: 'settings', label: 'Settings & Security', icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen bg-[var(--rr-ivory)] text-[var(--rr-charcoal)] flex flex-col">
      {/* Admin Top Bar */}
      <header className="px-4 sm:px-8 py-4 border-b border-[var(--rr-charcoal)]/15 bg-[var(--rr-ivory-soft)] flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--rr-charcoal)]/75 hover:text-[var(--rr-charcoal)] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>View Store</span>
          </button>
          <span className="text-[var(--rr-charcoal)]/25">|</span>
          <span className="font-editorial text-xl font-semibold">
            {settings?.brandName || 'Reel & Relic'} Studio Admin
          </span>
        </div>

        <div className="flex items-center gap-3">
          {toast && (
            <span className="text-xs font-medium text-[var(--rr-sage)] flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {toast}
            </span>
          )}
          <button
            type="button"
            onClick={handleDownloadProjectZip}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--rr-burgundy)] text-[var(--rr-burgundy)] text-xs font-medium hover:bg-[var(--rr-burgundy)] hover:text-[var(--rr-ivory)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download ZIP</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--rr-charcoal)]/25 text-xs font-medium hover:border-[var(--rr-charcoal)] cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:flex-row">
        {/* Sidebar / Mobile Tab Strip */}
        <aside className="lg:w-64 border-b lg:border-b-0 lg:border-e border-[var(--rr-charcoal)]/15 bg-[var(--rr-ivory-soft)] p-3 lg:p-5 overflow-x-auto">
          <nav className="flex lg:flex-col gap-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer text-left ${
                    isActive
                      ? 'bg-[var(--rr-charcoal)] text-[var(--rr-ivory)]'
                      : 'text-[var(--rr-charcoal)]/75 hover:bg-[var(--rr-charcoal)]/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Admin Content */}
        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full space-y-8">
          {loadingData && !settings ? (
            <p className="text-sm text-[var(--rr-charcoal)]/65">Loading gallery database...</p>
          ) : (
            <>
              {/* ==================== OVERVIEW ==================== */}
              {activeTab === 'overview' && (
                <div className="space-y-8">
                  <h2 className="font-editorial text-3xl font-semibold">Studio Overview</h2>

                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/12">
                      <div className="text-xs uppercase tracking-wider text-[var(--rr-charcoal)]/60">
                        Total Revenue
                      </div>
                      <div className="mt-2 font-editorial text-3xl font-semibold tabular-nums">
                        {totalRevenue.toLocaleString()} {settings?.currencyLabel || 'MAD'}
                      </div>
                    </div>
                    <div className="p-5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/12">
                      <div className="text-xs uppercase tracking-wider text-[var(--rr-charcoal)]/60">
                        Orders ({pendingOrdersCount} pending)
                      </div>
                      <div className="mt-2 font-editorial text-3xl font-semibold tabular-nums">
                        {orders.length}
                      </div>
                    </div>
                    <div className="p-5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/12">
                      <div className="text-xs uppercase tracking-wider text-[var(--rr-charcoal)]/60">
                        Catalog Works
                      </div>
                      <div className="mt-2 font-editorial text-3xl font-semibold tabular-nums">
                        {products.length}
                      </div>
                    </div>
                    <div className="p-5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/12">
                      <div className="text-xs uppercase tracking-wider text-[var(--rr-charcoal)]/60">
                        Newsletter Readers
                      </div>
                      <div className="mt-2 font-editorial text-3xl font-semibold tabular-nums">
                        {subscriberCount}
                      </div>
                    </div>
                  </div>

                  {lowStockProducts.length > 0 && (
                    <div className="p-5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-ochre)]/40 space-y-2">
                      <h3 className="text-xs uppercase tracking-wider font-semibold text-[var(--rr-burgundy)]">
                        Low Inventory Alerts ({lowStockProducts.length})
                      </h3>
                      <div className="divide-y divide-[var(--rr-charcoal)]/10 text-sm">
                        {lowStockProducts.map((p) => (
                          <div key={p.id} className="py-2 flex justify-between">
                            <span>{p.title}</span>
                            <span className="tabular-nums font-medium">{p.stockCount} remaining</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="font-editorial text-2xl font-medium">Recent Orders</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('orders')}
                        className="text-xs underline cursor-pointer"
                      >
                        Manage All Orders
                      </button>
                    </div>
                    {orders.length === 0 ? (
                      <p className="text-sm text-[var(--rr-charcoal)]/65">
                        No orders placed yet. Cash on Delivery orders from the storefront appear here
                        immediately.
                      </p>
                    ) : (
                      <div className="overflow-x-auto border border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[var(--rr-charcoal)]/12 text-[var(--rr-charcoal)]/65 uppercase">
                            <tr>
                              <th className="p-3">Order</th>
                              <th className="p-3">Customer</th>
                              <th className="p-3">City</th>
                              <th className="p-3">Total</th>
                              <th className="p-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--rr-charcoal)]/10">
                            {orders.slice(0, 6).map((o) => (
                              <tr key={o.id}>
                                <td className="p-3 font-medium tabular-nums">{o.orderNumber}</td>
                                <td className="p-3">{o.customerName}</td>
                                <td className="p-3">{o.city}</td>
                                <td className="p-3 tabular-nums font-medium">
                                  {o.totalMad.toLocaleString()} MAD
                                </td>
                                <td className="p-3 uppercase tracking-wider">{o.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ==================== PRODUCTS ==================== */}
              {activeTab === 'products' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h2 className="font-editorial text-3xl font-semibold">Products &amp; Editions</h2>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProduct({
                          title: '',
                          subtitle: '',
                          artist: 'Reel & Relic Studio',
                          yearLabel: '2026 · Archival Edition',
                          categoryId: categories[0]?.id || 1,
                          collectionId: collections[0]?.id || null,
                          description: '',
                          editorialNote: '',
                          paperSpec: '310gsm Hahnemühle Cotton Rag · Archival Pigment Ink',
                          priceMad: 360,
                          compareAtMad: null,
                          sizes: [
                            { label: 'A3 Gallery', dimensions: '30 × 40 cm', priceDeltaMad: 0, stock: 15 },
                            { label: '50 × 70 cm', dimensions: '50 × 70 cm', priceDeltaMad: 140, stock: 10 },
                          ],
                          images: [],
                          mockupStyle: 'walnut',
                          stockCount: 15,
                          availability: 'in_stock',
                          isFeatured: false,
                          isNewArrival: true,
                          isBestSeller: false,
                          isSpotlight: false,
                          isPublished: true,
                        })
                      }
                      className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add New Artwork</span>
                    </button>
                  </div>

                  {editingProduct && (
                    <form
                      onSubmit={handleSaveProduct}
                      className="p-6 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20 space-y-5"
                    >
                      <div className="flex items-center justify-between border-b border-[var(--rr-charcoal)]/12 pb-3">
                        <h3 className="font-editorial text-2xl font-semibold">
                          {editingProduct.id ? `Edit: ${editingProduct.title}` : 'New Gallery Edition'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setEditingProduct(null)}
                          className="text-xs underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                        <div>
                          <label className="block text-xs font-medium mb-1">Title *</label>
                          <input
                            type="text"
                            required
                            value={editingProduct.title || ''}
                            onChange={(e) =>
                              setEditingProduct({ ...editingProduct, title: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Subtitle</label>
                          <input
                            type="text"
                            value={editingProduct.subtitle || ''}
                            onChange={(e) =>
                              setEditingProduct({ ...editingProduct, subtitle: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Artist / Studio</label>
                          <input
                            type="text"
                            value={editingProduct.artist || ''}
                            onChange={(e) =>
                              setEditingProduct({ ...editingProduct, artist: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Year &amp; Edition Label</label>
                          <input
                            type="text"
                            value={editingProduct.yearLabel || ''}
                            onChange={(e) =>
                              setEditingProduct({ ...editingProduct, yearLabel: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Category *</label>
                          <select
                            value={editingProduct.categoryId || categories[0]?.id || 1}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                categoryId: Number(e.target.value),
                              })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          >
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.indexCode}. {c.nameEn}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Collection</label>
                          <select
                            value={editingProduct.collectionId || ''}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                collectionId: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          >
                            <option value="">None</option>
                            {collections.map((col) => (
                              <option key={col.id} value={col.id}>
                                {col.title}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Base Price (MAD) *</label>
                          <input
                            type="number"
                            min={1}
                            required
                            value={editingProduct.priceMad ?? 350}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                priceMad: Number(e.target.value),
                              })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            Compare-At Price (MAD, optional discount)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={editingProduct.compareAtMad ?? ''}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                compareAtMad: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Stock Count</label>
                          <input
                            type="number"
                            min={0}
                            value={editingProduct.stockCount ?? 10}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                stockCount: Number(e.target.value),
                              })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Default Frame Finish</label>
                          <select
                            value={editingProduct.mockupStyle || 'walnut'}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                mockupStyle: e.target.value as Product['mockupStyle'],
                              })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          >
                            <option value="walnut">Walnut</option>
                            <option value="oak">Natural Oak</option>
                            <option value="charcoal">Matte Charcoal</option>
                          </select>
                        </div>
                      </div>

                      <div className="space-y-3 text-sm">
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            Paper &amp; Printing Specifications
                          </label>
                          <input
                            type="text"
                            value={editingProduct.paperSpec || ''}
                            onChange={(e) =>
                              setEditingProduct({ ...editingProduct, paperSpec: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">Description</label>
                          <textarea
                            rows={2}
                            value={editingProduct.description || ''}
                            onChange={(e) =>
                              setEditingProduct({ ...editingProduct, description: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium mb-1">
                            Optional Editorial / Cultural Note
                          </label>
                          <textarea
                            rows={2}
                            value={editingProduct.editorialNote || ''}
                            onChange={(e) =>
                              setEditingProduct({
                                ...editingProduct,
                                editorialNote: e.target.value,
                              })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          />
                        </div>
                      </div>

                      {/* Multi-image uploader */}
                      <div className="space-y-2">
                        <label className="block text-xs font-medium">
                          Artwork Images (Upload JPEG/PNG/WEBP or paste path)
                        </label>
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="inline-flex items-center gap-2 px-3.5 py-2 border border-[var(--rr-charcoal)]/25 text-xs font-medium bg-[var(--rr-ivory)] cursor-pointer hover:border-[var(--rr-charcoal)]">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{uploadingImage ? 'Uploading...' : 'Upload Image File'}</span>
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  handleImageUpload(file, (url) => {
                                    setEditingProduct((prev) =>
                                      prev
                                        ? { ...prev, images: [...(prev.images || []), url] }
                                        : prev
                                    );
                                  });
                                }
                              }}
                            />
                          </label>
                        </div>
                        {(editingProduct.images || []).length > 0 && (
                          <div className="flex flex-wrap gap-3 pt-2">
                            {(editingProduct.images || []).map((img, i) => (
                              <div key={i} className="relative w-20 border border-[var(--rr-charcoal)]/20">
                                <img src={img} alt="" className="w-20 aspect-[3/4] object-cover" />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditingProduct({
                                      ...editingProduct,
                                      images: (editingProduct.images || []).filter((_, idx) => idx !== i),
                                    })
                                  }
                                  className="absolute top-1 right-1 bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] p-0.5 text-[10px] cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Sizes Editor */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-medium">Available Sizes &amp; Price Adjustments</label>
                          <button
                            type="button"
                            onClick={() =>
                              setEditingProduct({
                                ...editingProduct,
                                sizes: [
                                  ...(editingProduct.sizes || []),
                                  { label: 'Large Format', dimensions: '70 × 100 cm', priceDeltaMad: 250, stock: 5 },
                                ],
                              })
                            }
                            className="text-xs underline cursor-pointer"
                          >
                            + Add Size
                          </button>
                        </div>
                        <div className="space-y-2">
                          {(editingProduct.sizes || []).map((sz: ProductSize, idx: number) => (
                            <div key={idx} className="grid grid-cols-4 gap-2 text-xs">
                              <input
                                type="text"
                                value={sz.label}
                                placeholder="Label"
                                onChange={(e) => {
                                  const next = [...(editingProduct.sizes || [])];
                                  next[idx] = { ...sz, label: e.target.value };
                                  setEditingProduct({ ...editingProduct, sizes: next });
                                }}
                                className="px-2.5 py-1.5 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                              />
                              <input
                                type="text"
                                value={sz.dimensions}
                                placeholder="30 × 40 cm"
                                onChange={(e) => {
                                  const next = [...(editingProduct.sizes || [])];
                                  next[idx] = { ...sz, dimensions: e.target.value };
                                  setEditingProduct({ ...editingProduct, sizes: next });
                                }}
                                className="px-2.5 py-1.5 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                              />
                              <input
                                type="number"
                                value={sz.priceDeltaMad}
                                placeholder="+MAD"
                                onChange={(e) => {
                                  const next = [...(editingProduct.sizes || [])];
                                  next[idx] = { ...sz, priceDeltaMad: Number(e.target.value) };
                                  setEditingProduct({ ...editingProduct, sizes: next });
                                }}
                                className="px-2.5 py-1.5 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingProduct({
                                    ...editingProduct,
                                    sizes: (editingProduct.sizes || []).filter((_, i) => i !== idx),
                                  })
                                }
                                className="text-xs text-[var(--rr-burgundy)] underline cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Flags */}
                      <div className="flex flex-wrap gap-5 text-xs pt-2">
                        {(
                          [
                            ['isFeatured', 'Featured'],
                            ['isNewArrival', 'New Arrival'],
                            ['isBestSeller', 'Best Seller'],
                            ['isSpotlight', 'Spotlight'],
                            ['isPublished', 'Published on Storefront'],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} className="inline-flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(editingProduct[key])}
                              onChange={(e) =>
                                setEditingProduct({ ...editingProduct, [key]: e.target.checked })
                              }
                            />
                            <span>{label}</span>
                          </label>
                        ))}
                      </div>

                      <button
                        type="submit"
                        className="px-6 py-2.5 text-xs font-medium bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] cursor-pointer"
                      >
                        Save Artwork Edition
                      </button>
                    </form>
                  )}

                  {/* Product List */}
                  <div className="overflow-x-auto border border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--rr-charcoal)]/12 uppercase text-[var(--rr-charcoal)]/65">
                        <tr>
                          <th className="p-3">Artwork</th>
                          <th className="p-3">Category</th>
                          <th className="p-3">Price</th>
                          <th className="p-3">Stock</th>
                          <th className="p-3">Visibility</th>
                          <th className="p-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--rr-charcoal)]/10">
                        {products.map((p) => {
                          const cat = categories.find((c) => c.id === p.categoryId);
                          return (
                            <tr key={p.id}>
                              <td className="p-3">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={p.images[0] || ''}
                                    alt={p.title}
                                    className="w-10 aspect-[3/4] object-cover border border-[var(--rr-charcoal)]/15"
                                  />
                                  <div>
                                    <div className="font-medium text-sm">{p.title}</div>
                                    <div className="text-[var(--rr-charcoal)]/60">{p.artist}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="p-3">{cat?.nameEn || '—'}</td>
                              <td className="p-3 tabular-nums font-medium">{p.priceMad} MAD</td>
                              <td className="p-3 tabular-nums">{p.stockCount}</td>
                              <td className="p-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleQuickProductUpdate(p, { isPublished: !p.isPublished })
                                  }
                                  className="inline-flex items-center gap-1 underline cursor-pointer"
                                >
                                  {p.isPublished ? (
                                    <>
                                      <Eye className="w-3.5 h-3.5 text-[var(--rr-sage)]" />
                                      <span>Published</span>
                                    </>
                                  ) : (
                                    <>
                                      <EyeOff className="w-3.5 h-3.5 text-[var(--rr-charcoal)]/45" />
                                      <span>Hidden</span>
                                    </>
                                  )}
                                </button>
                              </td>
                              <td className="p-3 text-right space-x-3">
                                <button
                                  type="button"
                                  onClick={() => setEditingProduct(p)}
                                  className="underline cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProduct(p.id)}
                                  className="text-[var(--rr-burgundy)] underline cursor-pointer"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ==================== CATEGORIES ==================== */}
              {activeTab === 'categories' && (
                <div className="space-y-6">
                  <h2 className="font-editorial text-3xl font-semibold">Categories (Multilingual)</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await authFetch('/api/admin/categories', {
                        method: 'POST',
                        body: JSON.stringify(newCategory),
                      });
                      const data = await res.json();
                      if (!res.ok) {
                        showToast(data.error || 'Error creating category.');
                        return;
                      }
                      setCategories(data.categories);
                      setNewCategory({
                        indexCode: '06',
                        nameEn: '',
                        nameFr: '',
                        nameAr: '',
                        descriptionEn: '',
                      });
                      onStorefrontUpdated();
                      showToast('Category added.');
                    }}
                    className="p-5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 grid grid-cols-1 md:grid-cols-6 gap-3 text-xs"
                  >
                    <input
                      type="text"
                      placeholder="Index (06)"
                      value={newCategory.indexCode}
                      onChange={(e) => setNewCategory({ ...newCategory, indexCode: e.target.value })}
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Name (English)"
                      value={newCategory.nameEn}
                      onChange={(e) => setNewCategory({ ...newCategory, nameEn: e.target.value })}
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                    />
                    <input
                      type="text"
                      placeholder="Name (French)"
                      value={newCategory.nameFr}
                      onChange={(e) => setNewCategory({ ...newCategory, nameFr: e.target.value })}
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                    />
                    <input
                      type="text"
                      placeholder="Name (Arabic)"
                      value={newCategory.nameAr}
                      onChange={(e) => setNewCategory({ ...newCategory, nameAr: e.target.value })}
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                    />
                    <input
                      type="text"
                      placeholder="Short description"
                      value={newCategory.descriptionEn}
                      onChange={(e) =>
                        setNewCategory({ ...newCategory, descriptionEn: e.target.value })
                      }
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] font-medium cursor-pointer"
                    >
                      Add Category
                    </button>
                  </form>

                  {editingCategory && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const res = await authFetch(`/api/admin/categories/${editingCategory.id}`, {
                          method: 'PUT',
                          body: JSON.stringify(editingCategory),
                        });
                        const data = await res.json();
                        if (res.ok) {
                          setCategories(data.categories);
                          setEditingCategory(null);
                          onStorefrontUpdated();
                          showToast('Category updated.');
                        }
                      }}
                      className="p-5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-burgundy)]/40 space-y-3 text-xs"
                    >
                      <div className="font-semibold">Editing Category: {editingCategory.nameEn}</div>
                      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                        <input
                          type="text"
                          value={editingCategory.indexCode}
                          onChange={(e) =>
                            setEditingCategory({ ...editingCategory, indexCode: e.target.value })
                          }
                          className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                        <input
                          type="text"
                          value={editingCategory.nameEn}
                          onChange={(e) =>
                            setEditingCategory({ ...editingCategory, nameEn: e.target.value })
                          }
                          className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                        <input
                          type="text"
                          value={editingCategory.nameFr}
                          onChange={(e) =>
                            setEditingCategory({ ...editingCategory, nameFr: e.target.value })
                          }
                          className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                        <input
                          type="text"
                          value={editingCategory.nameAr}
                          onChange={(e) =>
                            setEditingCategory({ ...editingCategory, nameAr: e.target.value })
                          }
                          className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                      </div>
                      <input
                        type="text"
                        value={editingCategory.descriptionEn}
                        onChange={(e) =>
                          setEditingCategory({ ...editingCategory, descriptionEn: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                      />
                      <div className="flex gap-3">
                        <button
                          type="submit"
                          className="px-4 py-2 bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] cursor-pointer"
                        >
                          Save Changes
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCategory(null)}
                          className="underline cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="divide-y divide-[var(--rr-charcoal)]/12 border border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
                    {categories.map((cat) => (
                      <div key={cat.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-sm">
                        <div>
                          <div className="font-medium">
                            {cat.indexCode}. {cat.nameEn} · {cat.nameFr} · {cat.nameAr}
                          </div>
                          <div className="text-xs text-[var(--rr-charcoal)]/65">{cat.descriptionEn}</div>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => setEditingCategory(cat)}
                            className="underline cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await authFetch(`/api/admin/categories/${cat.id}`, {
                                method: 'DELETE',
                              });
                              const data = await res.json();
                              if (!res.ok) {
                                showToast(data.error || 'Cannot delete category.');
                                return;
                              }
                              setCategories(data.categories);
                              onStorefrontUpdated();
                              showToast('Category removed.');
                            }}
                            className="text-[var(--rr-burgundy)] underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ==================== COLLECTIONS ==================== */}
              {activeTab === 'collections' && (
                <div className="space-y-6">
                  <h2 className="font-editorial text-3xl font-semibold">Custom Collections</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await authFetch('/api/admin/collections', {
                        method: 'POST',
                        body: JSON.stringify(newCollection),
                      });
                      const data = await res.json();
                      if (res.ok) {
                        setCollections(data.collections);
                        setNewCollection({ title: '', subtitle: 'Archive Folio', description: '' });
                        onStorefrontUpdated();
                        showToast('Collection created.');
                      }
                    }}
                    className="p-5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs"
                  >
                    <input
                      type="text"
                      required
                      placeholder="Collection Title"
                      value={newCollection.title}
                      onChange={(e) => setNewCollection({ ...newCollection, title: e.target.value })}
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                    />
                    <input
                      type="text"
                      placeholder="Subtitle (e.g. Archive Folio IV)"
                      value={newCollection.subtitle}
                      onChange={(e) =>
                        setNewCollection({ ...newCollection, subtitle: e.target.value })
                      }
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                    />
                    <input
                      type="text"
                      placeholder="Curatorial description"
                      value={newCollection.description}
                      onChange={(e) =>
                        setNewCollection({ ...newCollection, description: e.target.value })
                      }
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] font-medium cursor-pointer"
                    >
                      Create Collection
                    </button>
                  </form>

                  <div className="divide-y divide-[var(--rr-charcoal)]/12 border border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
                    {collections.map((col) => (
                      <div key={col.id} className="p-4 flex items-center justify-between gap-4 text-sm">
                        <div>
                          <div className="font-medium">
                            {col.title} <span className="text-xs opacity-60">· {col.subtitle}</span>
                          </div>
                          <div className="text-xs text-[var(--rr-charcoal)]/65">{col.description}</div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await authFetch(`/api/admin/collections/${col.id}`, {
                              method: 'DELETE',
                            });
                            const data = await res.json();
                            if (res.ok) {
                              setCollections(data.collections);
                              onStorefrontUpdated();
                              showToast('Collection deleted.');
                            }
                          }}
                          className="text-xs text-[var(--rr-burgundy)] underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ==================== ORDERS & CUSTOMERS ==================== */}
              {activeTab === 'orders' && (
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <h2 className="font-editorial text-3xl font-semibold">
                      Orders &amp; Customer Information
                    </h2>
                    <div className="flex flex-wrap gap-2 text-xs">
                      <input
                        type="text"
                        placeholder="Search order #, customer, city..."
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        className="px-3 py-2 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20"
                      />
                      <select
                        value={orderStatusFilter}
                        onChange={(e) => setOrderStatusFilter(e.target.value)}
                        className="px-3 py-2 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/20"
                      >
                        <option value="all">All Statuses</option>
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="preparing">Preparing</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </div>
                  </div>

                  {filteredOrders.length === 0 ? (
                    <p className="text-sm text-[var(--rr-charcoal)]/65">No matching orders found.</p>
                  ) : (
                    <div className="space-y-4">
                      {filteredOrders.map((order) => (
                        <div
                          key={order.id}
                          className="p-5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 space-y-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--rr-charcoal)]/10">
                            <div>
                              <span className="font-editorial text-xl font-semibold tabular-nums text-[var(--rr-burgundy)]">
                                {order.orderNumber}
                              </span>
                              <span className="ms-3 text-[var(--rr-charcoal)]/60">
                                {new Date(order.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="font-semibold text-sm tabular-nums">
                                {order.totalMad.toLocaleString()} MAD (COD)
                              </span>
                              <select
                                value={order.status}
                                onChange={async (e) => {
                                  const res = await authFetch(`/api/admin/orders/${order.id}/status`, {
                                    method: 'PUT',
                                    body: JSON.stringify({ status: e.target.value }),
                                  });
                                  const data = await res.json();
                                  if (res.ok) {
                                    setOrders(data.orders);
                                    showToast(`Order ${order.orderNumber} updated.`);
                                  }
                                }}
                                className="px-2.5 py-1.5 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/25 font-medium uppercase"
                              >
                                {(
                                  [
                                    'pending',
                                    'confirmed',
                                    'preparing',
                                    'shipped',
                                    'delivered',
                                    'cancelled',
                                  ] as OrderStatus[]
                                ).map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1">
                              <div>
                                <strong>Customer:</strong> {order.customerName}
                              </div>
                              <div>
                                <strong>Phone:</strong> {order.customerPhone}
                              </div>
                              <div>
                                <strong>City &amp; Address:</strong> {order.city} — {order.address}
                              </div>
                              {order.deliveryNotes && (
                                <div>
                                  <strong>Notes:</strong> {order.deliveryNotes}
                                </div>
                              )}
                            </div>

                            <div className="space-y-1">
                              {order.items.map((it, idx) => (
                                <div key={idx} className="flex justify-between">
                                  <span>
                                    {it.quantity} × {it.title} ({it.sizeLabel})
                                  </span>
                                  <span className="tabular-nums">
                                    {(it.unitPriceMad * it.quantity).toLocaleString()} MAD
                                  </span>
                                </div>
                              ))}
                              <div className="pt-1 border-t border-[var(--rr-charcoal)]/10 flex justify-between text-[var(--rr-charcoal)]/70">
                                <span>Delivery Fee</span>
                                <span className="tabular-nums">{order.deliveryFeeMad} MAD</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ==================== INVENTORY ==================== */}
              {activeTab === 'inventory' && (
                <div className="space-y-6">
                  <h2 className="font-editorial text-3xl font-semibold">Inventory Control</h2>
                  <div className="overflow-x-auto border border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[var(--rr-charcoal)]/12 uppercase text-[var(--rr-charcoal)]/65">
                        <tr>
                          <th className="p-3">Artwork</th>
                          <th className="p-3">Stock Quantity</th>
                          <th className="p-3">Availability Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--rr-charcoal)]/10">
                        {products.map((p) => (
                          <tr key={p.id}>
                            <td className="p-3 font-medium text-sm">{p.title}</td>
                            <td className="p-3">
                              <input
                                type="number"
                                min={0}
                                defaultValue={p.stockCount}
                                onBlur={(e) => {
                                  const next = Math.max(0, Number(e.target.value));
                                  if (next !== p.stockCount) {
                                    handleQuickProductUpdate(p, { stockCount: next });
                                  }
                                }}
                                className="w-24 px-2.5 py-1.5 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                              />
                            </td>
                            <td className="p-3">
                              <select
                                value={p.availability}
                                onChange={(e) =>
                                  handleQuickProductUpdate(p, {
                                    availability: e.target.value as Product['availability'],
                                  })
                                }
                                className="px-2.5 py-1.5 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                              >
                                <option value="in_stock">In Stock</option>
                                <option value="limited">Limited Edition</option>
                                <option value="preorder">Made to Order</option>
                                <option value="sold_out">Sold Out</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ==================== DISCOUNTS ==================== */}
              {activeTab === 'discounts' && (
                <div className="space-y-6">
                  <h2 className="font-editorial text-3xl font-semibold">Promo Codes &amp; Discounts</h2>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await authFetch('/api/admin/discounts', {
                        method: 'POST',
                        body: JSON.stringify(newDiscount),
                      });
                      const data = await res.json();
                      if (!res.ok) {
                        showToast(data.error || 'Could not create promo code.');
                        return;
                      }
                      setDiscounts(data.discounts);
                      setNewDiscount({ code: '', type: 'percent', value: 15, minOrderMad: 300 });
                      showToast('Promo code created.');
                    }}
                    className="p-5 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 grid grid-cols-1 md:grid-cols-5 gap-3 text-xs"
                  >
                    <input
                      type="text"
                      required
                      placeholder="CODE (e.g. CINEMA15)"
                      value={newDiscount.code}
                      onChange={(e) => setNewDiscount({ ...newDiscount, code: e.target.value })}
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 uppercase"
                    />
                    <select
                      value={newDiscount.type}
                      onChange={(e) =>
                        setNewDiscount({
                          ...newDiscount,
                          type: e.target.value as 'percent' | 'fixed',
                        })
                      }
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                    >
                      <option value="percent">Percentage (%)</option>
                      <option value="fixed">Fixed Amount (MAD)</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={newDiscount.value}
                      onChange={(e) =>
                        setNewDiscount({ ...newDiscount, value: Number(e.target.value) })
                      }
                      placeholder="Value"
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      value={newDiscount.minOrderMad}
                      onChange={(e) =>
                        setNewDiscount({ ...newDiscount, minOrderMad: Number(e.target.value) })
                      }
                      placeholder="Min Order MAD"
                      className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] font-medium cursor-pointer"
                    >
                      Create Code
                    </button>
                  </form>

                  <div className="divide-y divide-[var(--rr-charcoal)]/12 border border-[var(--rr-charcoal)]/12 bg-[var(--rr-ivory-soft)]">
                    {discounts.map((d) => (
                      <div key={d.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                        <div>
                          <span className="font-semibold text-sm">{d.code}</span>
                          <span className="ms-3 text-[var(--rr-charcoal)]/70">
                            {d.type === 'percent' ? `${d.value}% off` : `${d.value} MAD off`} · Min{' '}
                            {d.minOrderMad} MAD · Used {d.usageCount}×
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await authFetch(`/api/admin/discounts/${d.id}`, {
                                method: 'PUT',
                                body: JSON.stringify({ isActive: !d.isActive }),
                              });
                              const data = await res.json();
                              if (res.ok) setDiscounts(data.discounts);
                            }}
                            className="underline cursor-pointer"
                          >
                            {d.isActive ? 'Active (Pause)' : 'Paused (Activate)'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await authFetch(`/api/admin/discounts/${d.id}`, {
                                method: 'DELETE',
                              });
                              const data = await res.json();
                              if (res.ok) setDiscounts(data.discounts);
                            }}
                            className="text-[var(--rr-burgundy)] underline cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ==================== SHIPPING SETTINGS ==================== */}
              {activeTab === 'shipping' && settings && (
                <div className="space-y-6">
                  <h2 className="font-editorial text-3xl font-semibold">
                    Morocco Shipping &amp; COD Fees
                  </h2>

                  <div className="p-6 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 space-y-5 text-sm">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium mb-1">
                          Default Delivery Fee (MAD)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settings.defaultDeliveryFeeMad}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              defaultDeliveryFeeMad: Number(e.target.value),
                            })
                          }
                          className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">
                          Free Shipping Threshold (MAD, 0 to disable)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={settings.freeDeliveryThresholdMad}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              freeDeliveryThresholdMad: Number(e.target.value),
                            })
                          }
                          className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="space-y-3">
                      <h3 className="text-xs uppercase tracking-wider font-semibold">
                        City-Specific Delivery Fees
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        {settings.cityShippingFees.map((entry, idx) => (
                          <div
                            key={entry.city}
                            className="flex items-center gap-2 p-2.5 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/15 text-xs"
                          >
                            <span className="flex-1 font-medium truncate">{entry.city}</span>
                            <input
                              type="number"
                              min={0}
                              value={entry.feeMad}
                              onChange={(e) => {
                                const next = [...settings.cityShippingFees];
                                next[idx] = { ...entry, feeMad: Number(e.target.value) };
                                setSettings({ ...settings, cityShippingFees: next });
                              }}
                              className="w-16 px-2 py-1 border border-[var(--rr-charcoal)]/20 tabular-nums"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setSettings({
                                  ...settings,
                                  cityShippingFees: settings.cityShippingFees.filter(
                                    (_, i) => i !== idx
                                  ),
                                })
                              }
                              className="text-[var(--rr-burgundy)] cursor-pointer"
                              aria-label={`Remove ${entry.city}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-2 pt-2 text-xs">
                        <input
                          type="text"
                          placeholder="Add city (e.g. Dakhla)"
                          value={newCityShipping.city}
                          onChange={(e) =>
                            setNewCityShipping({ ...newCityShipping, city: e.target.value })
                          }
                          className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                        <input
                          type="number"
                          min={0}
                          value={newCityShipping.feeMad}
                          onChange={(e) =>
                            setNewCityShipping({
                              ...newCityShipping,
                              feeMad: Number(e.target.value),
                            })
                          }
                          className="w-24 px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newCityShipping.city.trim()) return;
                            setSettings({
                              ...settings,
                              cityShippingFees: [
                                ...settings.cityShippingFees,
                                {
                                  city: newCityShipping.city.trim(),
                                  feeMad: newCityShipping.feeMad,
                                },
                              ],
                            });
                            setNewCityShipping({ city: '', feeMad: 45 });
                          }}
                          className="px-4 py-2 border border-[var(--rr-charcoal)] cursor-pointer"
                        >
                          Add City Rate
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSaveSettings(settings)}
                      className="px-6 py-2.5 text-xs font-medium bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] cursor-pointer"
                    >
                      Save Shipping Settings
                    </button>
                  </div>
                </div>
              )}

              {/* ==================== HOMEPAGE EDITOR ==================== */}
              {activeTab === 'homepage' && settings && (
                <div className="space-y-6">
                  <h2 className="font-editorial text-3xl font-semibold">Homepage Editorial Editor</h2>
                  <div className="p-6 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 space-y-4 text-sm">
                    <div>
                      <label className="block text-xs font-medium mb-1">Announcement Ribbon</label>
                      <input
                        type="text"
                        value={settings.announcementText}
                        onChange={(e) =>
                          setSettings({ ...settings, announcementText: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                      />
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium mb-1">Hero Headline</label>
                        <input
                          type="text"
                          value={settings.heroHeadline}
                          onChange={(e) =>
                            setSettings({ ...settings, heroHeadline: e.target.value })
                          }
                          className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Hero Primary Button</label>
                        <input
                          type="text"
                          value={settings.heroCta}
                          onChange={(e) => setSettings({ ...settings, heroCta: e.target.value })}
                          className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Hero Subtitle</label>
                      <textarea
                        rows={2}
                        value={settings.heroSubtitle}
                        onChange={(e) => setSettings({ ...settings, heroSubtitle: e.target.value })}
                        className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <img
                        src={settings.heroImage}
                        alt="Hero preview"
                        className="w-36 aspect-video object-cover border border-[var(--rr-charcoal)]/20"
                      />
                      <label className="inline-flex items-center gap-2 px-3.5 py-2 border border-[var(--rr-charcoal)]/25 text-xs font-medium bg-[var(--rr-ivory)] cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Replace Hero Image</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) {
                              handleImageUpload(f, (url) =>
                                setSettings({ ...settings, heroImage: url })
                              );
                            }
                          }}
                        />
                      </label>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Spotlight Artwork</label>
                      <select
                        value={settings.spotlightProductId || ''}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            spotlightProductId: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                      >
                        <option value="">Automatic (First Spotlight Product)</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title} — {p.artist}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">About Headline</label>
                      <input
                        type="text"
                        value={settings.aboutHeadline}
                        onChange={(e) =>
                          setSettings({ ...settings, aboutHeadline: e.target.value })
                        }
                        className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">About Story</label>
                      <textarea
                        rows={3}
                        value={settings.aboutBody}
                        onChange={(e) => setSettings({ ...settings, aboutBody: e.target.value })}
                        className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium mb-1">Editorial Pull Quote</label>
                      <input
                        type="text"
                        value={settings.aboutQuote}
                        onChange={(e) => setSettings({ ...settings, aboutQuote: e.target.value })}
                        className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSaveSettings(settings)}
                      className="px-6 py-2.5 text-xs font-medium bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] cursor-pointer"
                    >
                      Publish Homepage Changes
                    </button>
                  </div>
                </div>
              )}

              {/* ==================== STORE SETTINGS & SECURITY ==================== */}
              {activeTab === 'settings' && settings && (
                <div className="space-y-8">
                  <h2 className="font-editorial text-3xl font-semibold">
                    Brand Identity, Palette &amp; Security
                  </h2>

                  {/* Brand & Palette */}
                  <div className="p-6 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 space-y-5 text-sm">
                    <h3 className="font-editorial text-2xl font-medium">
                      Editable Brand Name &amp; Palette
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-medium mb-1">Store Brand Name</label>
                        <input
                          type="text"
                          value={settings.brandName}
                          onChange={(e) => setSettings({ ...settings, brandName: e.target.value })}
                          className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Primary Tagline</label>
                        <input
                          type="text"
                          value={settings.tagline}
                          onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
                          className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Secondary Tagline</label>
                        <input
                          type="text"
                          value={settings.secondaryTagline}
                          onChange={(e) =>
                            setSettings({ ...settings, secondaryTagline: e.target.value })
                          }
                          className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Contact Email</label>
                        <input
                          type="email"
                          value={settings.contactEmail}
                          onChange={(e) =>
                            setSettings({ ...settings, contactEmail: e.target.value })
                          }
                          className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Contact Phone</label>
                        <input
                          type="text"
                          value={settings.contactPhone}
                          onChange={(e) =>
                            setSettings({ ...settings, contactPhone: e.target.value })
                          }
                          className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium mb-1">Currency Label</label>
                        <input
                          type="text"
                          value={settings.currencyLabel}
                          onChange={(e) =>
                            setSettings({ ...settings, currencyLabel: e.target.value })
                          }
                          className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                        />
                      </div>
                    </div>

                    <div className="space-y-2 pt-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs uppercase tracking-wider font-semibold">
                          Color Palette
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setSettings({
                              ...settings,
                              palette: {
                                warmIvory: '#F1E8D7',
                                burgundy: '#722F35',
                                charcoal: '#29251F',
                                ochre: '#B88A55',
                                mutedSage: '#879078',
                              },
                            })
                          }
                          className="text-xs underline cursor-pointer"
                        >
                          Reset Default Palette
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                        {(
                          [
                            ['warmIvory', 'Warm Ivory'],
                            ['burgundy', 'Burgundy'],
                            ['charcoal', 'Charcoal'],
                            ['ochre', 'Ochre'],
                            ['mutedSage', 'Muted Sage'],
                          ] as const
                        ).map(([key, label]) => (
                          <label
                            key={key}
                            className="flex items-center gap-2.5 p-2.5 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/15 cursor-pointer"
                          >
                            <input
                              type="color"
                              value={settings.palette[key]}
                              onChange={(e) =>
                                setSettings({
                                  ...settings,
                                  palette: { ...settings.palette, [key]: e.target.value },
                                })
                              }
                              className="w-7 h-7 border-0 bg-transparent cursor-pointer"
                            />
                            <div>
                              <div className="font-medium">{label}</div>
                              <div className="opacity-65 uppercase">{settings.palette[key]}</div>
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSaveSettings(settings)}
                      className="px-6 py-2.5 text-xs font-medium bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] cursor-pointer"
                    >
                      Save Brand &amp; Palette
                    </button>
                  </div>

                  {/* Two-Factor Auth & Password */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="p-6 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 space-y-4 text-xs">
                      <h3 className="font-editorial text-2xl font-medium">
                        {isSupabaseMode
                          ? 'Supabase Authentication & Access'
                          : 'Two-Factor Authentication (TOTP)'}
                      </h3>

                      {isSupabaseMode ? (
                        <div className="space-y-2.5 text-[var(--rr-charcoal)]/80 leading-relaxed">
                          <p>
                            Administrator access is verified via <strong>Supabase Auth</strong> JWTs
                            and the private <code>public.admin_users</code> allowlist. Public admin
                            sign-up is disabled.
                          </p>
                          <p>
                            To reset a lost password, use <strong>Forgot password?</strong> on the
                            admin sign-in screen or update the user inside your Supabase Dashboard
                            under Authentication → Users.
                          </p>
                        </div>
                      ) : (
                        <>
                          <p className="text-[var(--rr-charcoal)]/75 leading-relaxed">
                            Status: <strong>{totpEnabled ? 'Enabled' : 'Not Configured'}</strong>.
                            Scan a QR code with Google Authenticator or Authy for an extra sign-in
                            code.
                          </p>

                          {!totpEnabled ? (
                            totpSetup ? (
                              <div className="space-y-3">
                                <img
                                  src={totpSetup.qrDataUrl}
                                  alt="2FA QR Code"
                                  className="w-40 h-40 border border-[var(--rr-charcoal)]/20"
                                />
                                <div className="font-mono text-[11px] break-all opacity-75">
                                  Secret: {totpSetup.secret}
                                </div>
                                <div className="flex gap-2">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    placeholder="6-digit code"
                                    value={totpVerifyCode}
                                    onChange={(e) => setTotpVerifyCode(e.target.value)}
                                    className="px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                                  />
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const res = await authFetch('/api/admin/auth/2fa/enable', {
                                        method: 'POST',
                                        body: JSON.stringify({ code: totpVerifyCode }),
                                      });
                                      const data = await res.json();
                                      if (!res.ok) {
                                        showToast(data.error || 'Verification failed.');
                                        return;
                                      }
                                      setTotpEnabled(true);
                                      setTotpSetup(null);
                                      setTotpVerifyCode('');
                                      showToast('2FA enabled on your account.');
                                    }}
                                    className="px-4 py-2 bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] cursor-pointer"
                                  >
                                    Confirm 2FA
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await authFetch('/api/admin/auth/2fa/setup', {
                                    method: 'POST',
                                  });
                                  const data = await res.json();
                                  if (res.ok) setTotpSetup(data);
                                }}
                                className="px-4 py-2 border border-[var(--rr-charcoal)] font-medium cursor-pointer"
                              >
                                Set Up 2FA Authenticator
                              </button>
                            )
                          ) : (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                inputMode="numeric"
                                maxLength={6}
                                placeholder="Enter 6-digit code to disable"
                                value={totpDisableCode}
                                onChange={(e) => setTotpDisableCode(e.target.value)}
                                className="flex-1 px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20 tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  const res = await authFetch('/api/admin/auth/2fa/disable', {
                                    method: 'POST',
                                    body: JSON.stringify({ code: totpDisableCode }),
                                  });
                                  const data = await res.json();
                                  if (!res.ok) {
                                    showToast(data.error || 'Invalid code.');
                                    return;
                                  }
                                  setTotpEnabled(false);
                                  setTotpDisableCode('');
                                  showToast('2FA disabled.');
                                }}
                                className="px-4 py-2 text-[var(--rr-burgundy)] border border-[var(--rr-burgundy)] cursor-pointer"
                              >
                                Disable 2FA
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>

                    <div className="p-6 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 space-y-5 text-xs">
                      <h3 className="font-editorial text-2xl font-medium">
                        Password &amp; Database Backups
                      </h3>

                      {!authStatus?.usesEnvPassword && !isSupabaseMode && (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            const res = await authFetch('/api/admin/auth/password', {
                              method: 'POST',
                              body: JSON.stringify(pwForm),
                            });
                            const data = await res.json();
                            if (!res.ok) {
                              showToast(data.error || 'Failed to update password.');
                              return;
                            }
                            setPwForm({ currentPassword: '', newPassword: '' });
                            showToast('Administrator password updated.');
                          }}
                          className="space-y-2.5 pb-4 border-b border-[var(--rr-charcoal)]/12"
                        >
                          <input
                            type="password"
                            required
                            placeholder="Current Password"
                            value={pwForm.currentPassword}
                            onChange={(e) =>
                              setPwForm({ ...pwForm, currentPassword: e.target.value })
                            }
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          />
                          <input
                            type="password"
                            required
                            placeholder="New Password (min 8 chars)"
                            value={pwForm.newPassword}
                            onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                            className="w-full px-3 py-2 bg-[var(--rr-ivory)] border border-[var(--rr-charcoal)]/20"
                          />
                          <button
                            type="submit"
                            className="px-4 py-2 border border-[var(--rr-charcoal)] font-medium cursor-pointer"
                          >
                            Update Password
                          </button>
                        </form>
                      )}

                      <div className="space-y-2.5">
                        <p className="text-[var(--rr-charcoal)]/75 leading-relaxed">
                          Export your complete product catalog, settings, and customer orders for
                          safekeeping or migration.
                          {isSupabaseMode &&
                            ' Run "npx tsx scripts/backup-supabase.ts" to back up both PostgreSQL tables and Storage poster images locally.'}
                        </p>
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={() => handleDownloadBackup('json')}
                            className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--rr-charcoal)] text-[var(--rr-ivory)] cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download JSON Backup</span>
                          </button>
                          {!isSupabaseMode && (
                            <button
                              type="button"
                              onClick={() => handleDownloadBackup('sqlite')}
                              className="inline-flex items-center gap-2 px-4 py-2 border border-[var(--rr-charcoal)] cursor-pointer"
                            >
                              <Database className="w-3.5 h-3.5" />
                              <span>Download SQLite DB</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleDownloadProjectZip}
                            className="inline-flex items-center gap-2 px-4 py-2 border border-[var(--rr-burgundy)] text-[var(--rr-burgundy)] font-medium cursor-pointer"
                          >
                            <Package className="w-3.5 h-3.5" />
                            <span>Download Project ZIP</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
