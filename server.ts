import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import JSZip from 'jszip';
import multer from 'multer';
import QRCode from 'qrcode';
import {
  DB_PATH,
  DEFAULT_SETTINGS,
  UPLOADS_DIR,
  db,
  getProductById,
  getSettings,
  initDatabase,
  listCategories,
  listCollections,
  listDiscounts,
  listOrders,
  listProducts,
  saveSettings,
} from './src/server/db.ts';
import {
  isSupabaseBootstrapClaimConfigured,
  isSupabaseConfigured,
  sbAddNewsletterSubscriber,
  sbClaimFirstAdmin,
  sbCreateCategory,
  sbCreateCodOrder,
  sbCreateCollection,
  sbCreateDiscount,
  sbCreateProduct,
  sbDeleteCategory,
  sbDeleteCollection,
  sbDeleteDiscount,
  sbDeleteProduct,
  sbGetAdminDashboardBundle,
  sbGetBackupJson,
  sbGetProductById,
  sbGetSettings,
  sbListCategories,
  sbListCollections,
  sbListDiscounts,
  sbListOrders,
  sbLoginAdmin,
  sbNeedsAdminClaim,
  sbRecoverAdminPassword,
  sbSaveSettings,
  sbUpdateCategory,
  sbUpdateCollection,
  sbUpdateDiscount,
  sbUpdateOrderStatus,
  sbUpdateProduct,
  sbUploadPosterImage,
  sbValidateDiscount,
  sbVerifyAdminJwt,
} from './src/server/supabase.ts';
import { buildOtpAuthUri, generateTotpSecret, verifyTotpToken } from './src/server/totp.ts';
import type { OrderItem, OrderStatus, ProductSize, StoreSettings } from './src/types.ts';

if (!isSupabaseConfigured()) {
  initDatabase();
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Security headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Serve local uploaded artwork images safely (used in local preview & migrated paths)
app.use(
  '/uploads',
  express.static(UPLOADS_DIR, {
    fallthrough: false,
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=604800');
    },
  })
);
app.use('/uploads', (_err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  res.status(404).json({ error: 'File not found' });
});

// Sliding-window rate limiter with periodic map pruning
function createRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    if (hits.size > 5000) {
      for (const [k, timestamps] of hits.entries()) {
        if (!timestamps.some((ts) => now - ts < windowMs)) {
          hits.delete(k);
        }
      }
    }
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

const authLimiter = createRateLimiter(12, 15 * 60 * 1000);
const orderLimiter = createRateLimiter(15, 10 * 60 * 1000);
const newsletterLimiter = createRateLimiter(8, 10 * 60 * 1000);
const uploadLimiter = createRateLimiter(40, 10 * 60 * 1000);

// Password hashing helpers for local preview mode (scrypt)
function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordHash(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function timingSafeStringCompare(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function createLocalAdminSession(): string {
  const now = new Date();
  db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').run(now.toISOString());
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  db.prepare('INSERT INTO admin_sessions (token_hash, expires_at, created_at) VALUES (?, ?, ?)').run(
    tokenHash,
    expiresAt,
    now.toISOString()
  );
  return rawToken;
}

function verifyLocalBearerSession(token: string): boolean {
  if (!token) return false;
  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare('SELECT expires_at FROM admin_sessions WHERE token_hash = ?')
    .get(tokenHash) as { expires_at: string } | undefined;
  if (!row) return false;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
    return false;
  }
  return true;
}

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

async function isAdminRequestAuthenticated(req: Request): Promise<boolean> {
  const token = extractBearerToken(req);
  if (!token) return false;
  if (isSupabaseConfigured()) {
    const admin = await sbVerifyAdminJwt(token);
    return Boolean(admin);
  }
  return verifyLocalBearerSession(token);
}

async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const ok = await isAdminRequestAuthenticated(req);
    if (!ok) {
      res.status(401).json({ error: 'Administrator authentication required.' });
      return;
    }
    next();
  } catch {
    res.status(401).json({ error: 'Administrator authentication required.' });
  }
}

// Validation helpers
function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function isSafeImageUrl(url: string): boolean {
  const trimmed = String(url || '').trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('/uploads/') ||
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/artworks/')
  ) {
    return !trimmed.includes('..');
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeImageList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => String(item || '').trim())
    .filter((u) => isSafeImageUrl(u))
    .slice(0, 8);
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  const s = String(value || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s.toUpperCase() : fallback;
}

function parsePositiveIntId(raw: unknown): number | null {
  const n = Number(raw);
  return Number.isSafeInteger(n) && n > 0 && n <= 2_147_483_647 ? n : null;
}

function cleanPlainString(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
}

function isValidMoroccanPhone(phone: string): boolean {
  if (phone.length > 30) return false;
  const cleaned = phone.replace(/[\s\-().]/g, '');
  return /^(?:\+212|00212|0)(?:5|6|7)\d{8}$/.test(cleaned);
}

function calculateDeliveryFee(city: string, subtotalMad: number, settings: StoreSettings): number {
  if (settings.freeDeliveryThresholdMad > 0 && subtotalMad >= settings.freeDeliveryThresholdMad) {
    return 0;
  }
  const normalized = city.trim().toLowerCase();
  const matched = settings.cityShippingFees.find(
    (entry) => entry.city.trim().toLowerCase() === normalized
  );
  return matched
    ? Math.max(0, Math.round(matched.feeMad))
    : Math.max(0, Math.round(settings.defaultDeliveryFeeMad));
}

// Secure upload configuration
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function detectImageType(buffer: Buffer): { ext: string; mime: string } | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: '.jpg', mime: 'image/jpeg' };
  }
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return { ext: '.png', mime: 'image/png' };
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: '.webp', mime: 'image/webp' };
  }
  return null;
}

// ==================== PUBLIC STOREFRONT ROUTES ====================

app.get('/api/storefront', async (_req: Request, res: Response) => {
  try {
    if (isSupabaseConfigured()) {
      const [settings, categories, collections, products] = await Promise.all([
        sbGetSettings(),
        sbListCategories(true),
        sbListCollections(),
        import('./src/server/supabase.ts').then((m) => m.sbListProducts(true)),
      ]);
      res.json({ settings, categories, collections, products });
      return;
    }

    const settings = getSettings();
    const categories = listCategories(true);
    const collections = listCollections();
    const products = listProducts(true);
    res.json({ settings, categories, collections, products });
  } catch {
    res.status(500).json({ error: 'Unable to load storefront.' });
  }
});

app.post('/api/discounts/validate', async (req: Request, res: Response) => {
  try {
    if (typeof req.body?.code !== 'string') {
      res.status(400).json({ error: 'Enter a promo code.' });
      return;
    }
    const code = req.body.code.trim().toUpperCase();
    const rawSubtotal = Number(req.body?.subtotalMad);
    const subtotalMad = Number.isFinite(rawSubtotal) && rawSubtotal >= 0 && rawSubtotal <= 10_000_000 ? rawSubtotal : 0;
    if (!code || code.length > 40 || !/^[A-Z0-9_-]{1,40}$/.test(code)) {
      res.status(400).json({ error: 'Invalid promo code format.' });
      return;
    }

    if (isSupabaseConfigured()) {
      const outcome = await sbValidateDiscount(code, subtotalMad);
      if (outcome.status !== 200) {
        res.status(outcome.status).json({ error: outcome.error });
        return;
      }
      res.json(outcome.result);
      return;
    }

    const row = db
      .prepare('SELECT * FROM discounts WHERE UPPER(code) = ? AND is_active = 1')
      .get(code) as Record<string, unknown> | undefined;

    if (!row) {
      res.status(404).json({ error: 'Promo code not found or inactive.' });
      return;
    }
    if (row.expires_at && new Date(String(row.expires_at)).getTime() < Date.now()) {
      res.status(400).json({ error: 'This promo code has expired.' });
      return;
    }
    const minOrder = Number(row.min_order_mad) || 0;
    if (subtotalMad < minOrder) {
      res.status(400).json({ error: `Minimum order of ${minOrder} MAD required for ${code}.` });
      return;
    }
    const value = Number(row.value) || 0;
    const discountMad =
      row.type === 'percent'
        ? Math.min(subtotalMad, Math.round((subtotalMad * value) / 100))
        : Math.min(subtotalMad, Math.round(value));

    res.json({ code: String(row.code), type: row.type, value, discountMad });
  } catch {
    res.status(500).json({ error: 'Could not validate promo code.' });
  }
});

app.post('/api/orders', orderLimiter, async (req: Request, res: Response) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    res.status(400).json({ error: 'Invalid order payload.' });
    return;
  }

  const customerName = cleanPlainString(req.body.customerName);
  const customerPhone = cleanPlainString(req.body.customerPhone);
  const city = cleanPlainString(req.body.city);
  const address = cleanPlainString(req.body.address);
  const rawNotes = req.body.deliveryNotes === undefined ? '' : cleanPlainString(req.body.deliveryNotes);
  const rawPromo = req.body.discountCode === undefined ? '' : cleanPlainString(req.body.discountCode).toUpperCase();
  const rawIdem = req.body.idempotencyKey === undefined ? '' : cleanPlainString(req.body.idempotencyKey);
  const requestedItems = Array.isArray(req.body.items) ? req.body.items : null;

  if (customerName.length < 2 || customerName.length > 100) {
    res.status(400).json({ error: 'Full name must be between 2 and 100 characters.' });
    return;
  }
  if (!isValidMoroccanPhone(customerPhone)) {
    res.status(400).json({
      error: 'Please enter a valid Moroccan phone number (e.g. 06 12 34 56 78 or +212 6...).',
    });
    return;
  }
  if (city.length < 2 || city.length > 60) {
    res.status(400).json({ error: 'City must be between 2 and 60 characters.' });
    return;
  }
  if (address.length < 6 || address.length > 260) {
    res.status(400).json({ error: 'Delivery address must be between 6 and 260 characters.' });
    return;
  }
  if (typeof req.body.deliveryNotes === 'string' && rawNotes.length > 400) {
    res.status(400).json({ error: 'Delivery notes cannot exceed 400 characters.' });
    return;
  }
  const deliveryNotes = rawNotes.slice(0, 400);

  if (rawPromo && (rawPromo.length > 40 || !/^[A-Z0-9_-]{1,40}$/.test(rawPromo))) {
    res.status(400).json({ error: 'Invalid discount code format.' });
    return;
  }
  const promoCode = rawPromo;

  if (rawIdem && (rawIdem.length < 8 || rawIdem.length > 100 || !/^[A-Za-z0-9_-]+$/.test(rawIdem))) {
    res.status(400).json({ error: 'Invalid checkout reference key.' });
    return;
  }
  const idempotencyKey = rawIdem;

  if (!requestedItems || requestedItems.length === 0 || requestedItems.length > 25) {
    res.status(400).json({ error: 'Your bag must contain between 1 and 25 items.' });
    return;
  }

  const normalizedItems: Array<{ productId: number; sizeLabel: string; quantity: number }> = [];
  let totalUnits = 0;
  for (const rawItem of requestedItems) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      res.status(400).json({ error: 'Invalid item entry in bag.' });
      return;
    }
    const productId = parsePositiveIntId((rawItem as Record<string, unknown>).productId);
    const rawQty = Number((rawItem as Record<string, unknown>).quantity);
    const sizeLabel = cleanPlainString((rawItem as Record<string, unknown>).sizeLabel);

    if (!productId || !Number.isSafeInteger(rawQty) || rawQty < 1 || rawQty > 20) {
      res.status(400).json({ error: 'Invalid item quantity or product selection.' });
      return;
    }
    if (sizeLabel.length < 1 || sizeLabel.length > 60) {
      res.status(400).json({ error: 'A valid print size must be selected for each item.' });
      return;
    }
    totalUnits += rawQty;
    if (totalUnits > 50) {
      res.status(400).json({ error: 'Maximum of 50 prints allowed per Cash on Delivery order.' });
      return;
    }
    normalizedItems.push({ productId, sizeLabel, quantity: rawQty });
  }

  if (isSupabaseConfigured()) {
    try {
      const receipt = await sbCreateCodOrder({
        idempotencyKey,
        customerName,
        customerPhone,
        city,
        address,
        deliveryNotes,
        discountCode: promoCode,
        items: normalizedItems,
      });
      res.status(201).json({ receipt });
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('INSUFFICIENT_STOCK:')) {
        res.status(409).json({
          error: `Not enough stock remaining for ${msg.split('INSUFFICIENT_STOCK:')[1]}.`,
        });
        return;
      }
      if (msg.includes('INVALID_SIZE')) {
        res.status(400).json({
          error: 'Requested product size does not exist. Please re-select an available size.',
        });
        return;
      }
      if (msg.includes('INVALID_DISCOUNT')) {
        res.status(400).json({ error: 'The promo code is invalid, expired, or does not meet the minimum order.' });
        return;
      }
      if (msg.includes('PRODUCT_UNAVAILABLE')) {
        res.status(400).json({ error: 'One or more selected works are no longer available.' });
        return;
      }
      res.status(400).json({ error: 'Could not place order. Please review your details.' });
      return;
    }
  }

  // Local SQLite preview mode (atomic transaction + sequence-backed order numbers)
  const settings = getSettings();
  const verifiedItems: OrderItem[] = [];
  let subtotalMad = 0;

  try {
    db.exec('BEGIN IMMEDIATE');

    if (idempotencyKey) {
      const existing = db
        .prepare('SELECT * FROM orders WHERE idempotency_key = ?')
        .get(idempotencyKey) as Record<string, unknown> | undefined;
      if (existing) {
        db.exec('COMMIT');
        res.status(200).json({
          receipt: {
            orderNumber: String(existing.order_number),
            customerName: String(existing.customer_name),
            city: String(existing.city),
            items: JSON.parse(String(existing.items_json || '[]')),
            subtotalMad: Number(existing.subtotal_mad),
            discountCode: existing.discount_code ? String(existing.discount_code) : null,
            discountMad: Number(existing.discount_mad),
            deliveryFeeMad: Number(existing.delivery_fee_mad),
            totalMad: Number(existing.total_mad),
            paymentMethod: 'COD',
            status: String(existing.status),
            createdAt: String(existing.created_at),
          },
        });
        return;
      }
    }

    for (const item of normalizedItems) {
      const product = getProductById(item.productId);
      if (!product || !product.isPublished) {
        throw new Error('PRODUCT_UNAVAILABLE');
      }
      if (product.availability === 'sold_out' || product.stockCount < item.quantity) {
        throw new Error(`INSUFFICIENT_STOCK:${product.title}`);
      }

      // Strict size lookup: reject unknown sizes rather than falling back to defaults
      const selectedSize = product.sizes.find((s) => s.label === item.sizeLabel);
      if (!selectedSize) {
        throw new Error('INVALID_SIZE');
      }

      const unitPriceMad = Math.max(1, Math.round(product.priceMad + (selectedSize.priceDeltaMad || 0)));
      subtotalMad += unitPriceMad * item.quantity;

      verifiedItems.push({
        productId: product.id,
        title: product.title,
        sizeLabel: selectedSize.label,
        dimensions: selectedSize.dimensions,
        unitPriceMad,
        quantity: item.quantity,
        image: product.images[0] || '/artworks/nocturne_35mm.svg',
      });

      const nextStock = product.stockCount - item.quantity;
      const nextAvailability = nextStock === 0 ? 'sold_out' : product.availability;
      const stockUpdate = db
        .prepare(
          'UPDATE products SET stock_count = ?, availability = ?, updated_at = ? WHERE id = ? AND stock_count >= ?'
        )
        .run(nextStock, nextAvailability, new Date().toISOString(), product.id, item.quantity);

      if (stockUpdate.changes === 0) {
        throw new Error(`INSUFFICIENT_STOCK:${product.title}`);
      }
    }

    let appliedDiscountCode: string | null = null;
    let discountMad = 0;
    if (promoCode) {
      const disc = db
        .prepare('SELECT * FROM discounts WHERE UPPER(code) = ? AND is_active = 1')
        .get(promoCode) as Record<string, unknown> | undefined;
      if (
        !disc ||
        (disc.expires_at && new Date(String(disc.expires_at)).getTime() < Date.now()) ||
        subtotalMad < (Number(disc.min_order_mad) || 0)
      ) {
        throw new Error('INVALID_DISCOUNT');
      }
      const val = Number(disc.value) || 0;
      discountMad =
        disc.type === 'percent'
          ? Math.min(subtotalMad, Math.round((subtotalMad * val) / 100))
          : Math.min(subtotalMad, Math.round(val));
      appliedDiscountCode = String(disc.code);
      db.prepare('UPDATE discounts SET usage_count = usage_count + 1 WHERE id = ?').run(Number(disc.id));
    }

    const discountedSubtotal = Math.max(0, subtotalMad - discountMad);
    const deliveryFeeMad = calculateDeliveryFee(city, discountedSubtotal, settings);
    const totalMad = discountedSubtotal + deliveryFeeMad;

    // Collision-safe sequence-backed order number
    const createdAt = new Date().toISOString();
    const seqRes = db.prepare('INSERT INTO order_sequences (created_at) VALUES (?)').run(createdAt);
    const seqNum = 10000 + Number(seqRes.lastInsertRowid);
    const year = new Date().getUTCFullYear();
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const orderNumber = `RR-${year}-${String(seqNum).padStart(5, '0')}-${suffix}`;

    db.prepare(`
      INSERT INTO orders (
        order_number, idempotency_key, customer_name, customer_phone, city, address, delivery_notes,
        items_json, subtotal_mad, discount_code, discount_mad, delivery_fee_mad,
        total_mad, payment_method, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'COD', 'pending', ?)
    `).run(
      orderNumber,
      idempotencyKey || null,
      customerName,
      customerPhone,
      city,
      address,
      deliveryNotes,
      JSON.stringify(verifiedItems),
      subtotalMad,
      appliedDiscountCode,
      discountMad,
      deliveryFeeMad,
      totalMad,
      createdAt
    );

    db.exec('COMMIT');

    res.status(201).json({
      receipt: {
        orderNumber,
        customerName,
        city,
        items: verifiedItems,
        subtotalMad,
        discountCode: appliedDiscountCode,
        discountMad,
        deliveryFeeMad,
        totalMad,
        paymentMethod: 'COD',
        status: 'pending',
        createdAt,
      },
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore rollback if not active
    }
    const msg = err instanceof Error ? err.message : '';
    if (msg.startsWith('INSUFFICIENT_STOCK:')) {
      res.status(409).json({ error: `Not enough stock remaining for ${msg.split(':')[1]}.` });
      return;
    }
    if (msg === 'INVALID_SIZE') {
      res.status(400).json({
        error: 'Requested product size does not exist. Please re-select an available size.',
      });
      return;
    }
    if (msg === 'INVALID_DISCOUNT') {
      res.status(400).json({ error: 'The promo code is invalid, expired, or does not meet the minimum order.' });
      return;
    }
    if (msg === 'PRODUCT_UNAVAILABLE') {
      res.status(400).json({ error: 'One or more selected works are no longer available.' });
      return;
    }
    res.status(400).json({ error: 'Could not place order. Please review your details.' });
  }
});

app.post('/api/newsletter', newsletterLimiter, async (req: Request, res: Response) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const language = ['en', 'fr', 'ar'].includes(String(req.body?.language))
      ? String(req.body.language)
      : 'en';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 140) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (isSupabaseConfigured()) {
      await sbAddNewsletterSubscriber(email, language);
    } else {
      db.prepare(
        'INSERT OR IGNORE INTO newsletter_subscribers (email, language, created_at) VALUES (?, ?, ?)'
      ).run(email, language, new Date().toISOString());
    }
    res.status(201).json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not subscribe right now.' });
  }
});

// ==================== ADMIN AUTHENTICATION ROUTES ====================

app.get('/api/admin/auth/status', async (req: Request, res: Response) => {
  try {
    if (isSupabaseConfigured()) {
      const [authenticated, dbEmpty] = await Promise.all([
        isAdminRequestAuthenticated(req),
        sbNeedsAdminClaim(),
      ]);
      const bootstrapConfigured = isSupabaseBootstrapClaimConfigured();
      res.json({
        authenticated,
        needsClaim: dbEmpty && bootstrapConfigured,
        usesEnvPassword: false,
        totpEnabled: false,
        persistenceMode: 'supabase',
        bootstrapRequiresSecret: bootstrapConfigured,
      });
      return;
    }

    const envPass = String(process.env.ADMIN_PASSWORD || '').trim();
    const authRow = db
      .prepare('SELECT password_hash, totp_enabled FROM admin_auth WHERE id = 1')
      .get() as { password_hash: string; totp_enabled: number } | undefined;

    const authenticated = await isAdminRequestAuthenticated(req);
    const usesEnvPassword = envPass.length > 0;
    const needsClaim = !usesEnvPassword && !authRow;
    const totpEnabled = Boolean(authRow?.totp_enabled);

    res.json({
      authenticated,
      needsClaim,
      usesEnvPassword,
      totpEnabled,
      persistenceMode: 'sqlite-preview',
      bootstrapRequiresSecret: false,
    });
  } catch {
    res.status(500).json({ error: 'Unable to verify authentication status.' });
  }
});

app.post('/api/admin/auth/claim', authLimiter, async (req: Request, res: Response) => {
  if (typeof req.body?.password !== 'string') {
    res.status(400).json({ error: 'Password is required.' });
    return;
  }
  const password = req.body.password;
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const bootstrapSecret =
    typeof req.body?.bootstrapSecret === 'string' ? req.body.bootstrapSecret.trim() : '';

  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: 'Choose a strong password of at least 8 characters.' });
    return;
  }

  if (isSupabaseConfigured()) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid administrator email address.' });
      return;
    }
    try {
      const token = await sbClaimFirstAdmin(email, password, bootstrapSecret);
      res.status(201).json({ token, totpEnabled: false });
      return;
    } catch (err) {
      res.status(403).json({
        error: err instanceof Error ? err.message : 'Unable to bootstrap administrator.',
      });
      return;
    }
  }

  const envPass = String(process.env.ADMIN_PASSWORD || '').trim();
  if (envPass.length > 0) {
    res.status(403).json({ error: 'Admin password is already managed by server secrets.' });
    return;
  }
  const existing = db.prepare('SELECT id FROM admin_auth WHERE id = 1').get();
  if (existing) {
    res.status(403).json({ error: 'Admin account has already been claimed. Please sign in.' });
    return;
  }
  const now = new Date().toISOString();
  const hash = hashPassword(password);
  const result = db
    .prepare(
      'INSERT OR IGNORE INTO admin_auth (id, password_hash, totp_secret, totp_enabled, created_at, updated_at) VALUES (1, ?, NULL, 0, ?, ?)'
    )
    .run(hash, now, now);

  if (result.changes === 0) {
    res.status(403).json({ error: 'Admin account was already claimed.' });
    return;
  }

  const token = createLocalAdminSession();
  res.status(201).json({ token, totpEnabled: false });
});

app.post('/api/admin/auth/login', authLimiter, async (req: Request, res: Response) => {
  if (typeof req.body?.password !== 'string') {
    res.status(400).json({ error: 'Password is required.' });
    return;
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = req.body.password;
  const totpCode = typeof req.body?.totpCode === 'string' ? req.body.totpCode.trim() : '';

  if (isSupabaseConfigured()) {
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    try {
      const token = await sbLoginAdmin(email, password);
      res.json({ token, totpEnabled: false });
      return;
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid administrator credentials.',
      });
      return;
    }
  }

  const envPass = String(process.env.ADMIN_PASSWORD || '').trim();
  const authRow = db
    .prepare('SELECT password_hash, totp_secret, totp_enabled FROM admin_auth WHERE id = 1')
    .get() as { password_hash: string; totp_secret: string | null; totp_enabled: number } | undefined;

  if (!envPass && !authRow) {
    res.status(400).json({ error: 'No admin account configured yet. Claim ownership first.' });
    return;
  }

  let passwordValid = false;
  if (envPass) {
    passwordValid = timingSafeStringCompare(password, envPass);
  } else if (authRow) {
    passwordValid = verifyPasswordHash(password, authRow.password_hash);
  }

  if (!passwordValid) {
    res.status(401).json({ error: 'Invalid administrator credentials.' });
    return;
  }

  if (authRow?.totp_enabled && authRow.totp_secret) {
    if (!totpCode) {
      res.status(200).json({ requiresTotp: true });
      return;
    }
    if (!verifyTotpToken(authRow.totp_secret, totpCode)) {
      res.status(401).json({ error: 'Invalid 2FA verification code.' });
      return;
    }
  }

  const token = createLocalAdminSession();
  res.json({ token, totpEnabled: Boolean(authRow?.totp_enabled) });
});

app.post('/api/admin/auth/recover', authLimiter, async (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Enter a valid email address.' });
    return;
  }
  if (isSupabaseConfigured()) {
    try {
      const redirectTo = process.env.APP_URL ? `${process.env.APP_URL}/#admin` : undefined;
      await sbRecoverAdminPassword(email, redirectTo);
    } catch {
      // Do not reveal whether the email exists
    }
  }
  res.json({
    ok: true,
    message:
      'If that administrator email is registered in Supabase Auth, a recovery link has been sent.',
  });
});

app.post('/api/admin/auth/logout', requireAdmin, (req: Request, res: Response) => {
  if (!isSupabaseConfigured()) {
    const token = extractBearerToken(req);
    if (token) {
      db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(hashSessionToken(token));
    }
  }
  res.json({ ok: true });
});

app.post('/api/admin/auth/password', requireAdmin, (req: Request, res: Response) => {
  if (isSupabaseConfigured()) {
    res.status(400).json({
      error: 'Manage or reset your Supabase Auth password via the recovery link or Supabase Dashboard.',
    });
    return;
  }
  if (String(process.env.ADMIN_PASSWORD || '').trim().length > 0) {
    res.status(400).json({
      error: 'Password is controlled by the ADMIN_PASSWORD server environment variable.',
    });
    return;
  }
  const currentPassword = String(req.body?.currentPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be at least 8 characters.' });
    return;
  }
  const authRow = db.prepare('SELECT password_hash FROM admin_auth WHERE id = 1').get() as
    | { password_hash: string }
    | undefined;
  if (!authRow || !verifyPasswordHash(currentPassword, authRow.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }
  db.prepare('UPDATE admin_auth SET password_hash = ?, updated_at = ? WHERE id = 1').run(
    hashPassword(newPassword),
    new Date().toISOString()
  );
  // Invalidate prior active sessions except current bearer session
  const currentHash = hashSessionToken(extractBearerToken(req));
  db.prepare('DELETE FROM admin_sessions WHERE token_hash <> ?').run(currentHash);
  res.json({ ok: true });
});

app.post('/api/admin/auth/2fa/setup', requireAdmin, async (_req: Request, res: Response) => {
  if (isSupabaseConfigured()) {
    res.status(400).json({ error: 'Enable MFA inside Supabase Auth when running in Supabase mode.' });
    return;
  }
  const settings = getSettings();
  const secret = generateTotpSecret();
  const authRow = db.prepare('SELECT id FROM admin_auth WHERE id = 1').get();
  const now = new Date().toISOString();

  if (!authRow) {
    db.prepare(
      'INSERT INTO admin_auth (id, password_hash, totp_secret, totp_enabled, created_at, updated_at) VALUES (1, ?, ?, 0, ?, ?)'
    ).run(hashPassword(crypto.randomBytes(24).toString('hex')), secret, now, now);
  } else {
    db.prepare('UPDATE admin_auth SET totp_secret = ?, updated_at = ? WHERE id = 1').run(secret, now);
  }

  const otpauthUri = buildOtpAuthUri('owner', settings.brandName || 'Reel & Relic', secret);
  const qrDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 220,
    margin: 1,
    color: { dark: '#29251F', light: '#F1E8D7' },
  });
  res.json({ secret, qrDataUrl });
});

app.post('/api/admin/auth/2fa/enable', requireAdmin, (req: Request, res: Response) => {
  const code = String(req.body?.code || '').trim();
  const row = db.prepare('SELECT totp_secret FROM admin_auth WHERE id = 1').get() as
    | { totp_secret: string | null }
    | undefined;
  if (!row?.totp_secret) {
    res.status(400).json({ error: 'Initialize 2FA setup first.' });
    return;
  }
  if (!verifyTotpToken(row.totp_secret, code)) {
    res.status(400).json({ error: 'Verification code did not match. Try the current 6-digit code.' });
    return;
  }
  db.prepare('UPDATE admin_auth SET totp_enabled = 1, updated_at = ? WHERE id = 1').run(
    new Date().toISOString()
  );
  res.json({ totpEnabled: true });
});

app.post('/api/admin/auth/2fa/disable', requireAdmin, (req: Request, res: Response) => {
  const code = String(req.body?.code || '').trim();
  const row = db.prepare('SELECT totp_secret, totp_enabled FROM admin_auth WHERE id = 1').get() as
    | { totp_secret: string | null; totp_enabled: number }
    | undefined;
  if (row?.totp_enabled && row.totp_secret && !verifyTotpToken(row.totp_secret, code)) {
    res.status(400).json({ error: 'Enter a valid 6-digit 2FA code to disable 2FA.' });
    return;
  }
  db.prepare('UPDATE admin_auth SET totp_enabled = 0, totp_secret = NULL, updated_at = ? WHERE id = 1').run(
    new Date().toISOString()
  );
  res.json({ totpEnabled: false });
});

// ==================== PROTECTED ADMIN DASHBOARD ROUTES ====================

app.get('/api/admin/dashboard', requireAdmin, async (_req: Request, res: Response) => {
  try {
    if (isSupabaseConfigured()) {
      const bundle = await sbGetAdminDashboardBundle();
      res.json(bundle);
      return;
    }

    const settings = getSettings();
    const categories = listCategories(false);
    const collections = listCollections();
    const products = listProducts(false);
    const orders = listOrders();
    const discounts = listDiscounts();
    const subRow = db.prepare('SELECT COUNT(*) as cnt FROM newsletter_subscribers').get() as {
      cnt: number;
    };
    const authRow = db.prepare('SELECT totp_enabled FROM admin_auth WHERE id = 1').get() as
      | { totp_enabled: number }
      | undefined;

    res.json({
      settings,
      categories,
      collections,
      products,
      orders,
      discounts,
      subscriberCount: subRow.cnt,
      totpEnabled: Boolean(authRow?.totp_enabled),
    });
  } catch {
    res.status(500).json({ error: 'Dashboard load error.' });
  }
});

app.post(
  '/api/admin/upload',
  requireAdmin,
  uploadLimiter,
  upload.single('image'),
  async (req: Request, res: Response) => {
    try {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No image file uploaded.' });
        return;
      }
      const detected = detectImageType(file.buffer);
      if (!detected) {
        res.status(400).json({ error: 'Only JPEG, PNG, and WEBP images are permitted.' });
        return;
      }

      if (isSupabaseConfigured()) {
        const publicUrl = await sbUploadPosterImage(file.buffer, detected.ext, detected.mime);
        res.status(201).json({ url: publicUrl });
        return;
      }

      const safeFilename = `${crypto.randomUUID()}${detected.ext}`;
      const resolvedPath = path.resolve(UPLOADS_DIR, safeFilename);
      if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination.' });
        return;
      }
      fs.writeFileSync(resolvedPath, file.buffer);
      res.status(201).json({ url: `/uploads/${safeFilename}` });
    } catch {
      res.status(500).json({ error: 'Upload failed.' });
    }
  }
);

app.post('/api/admin/products', requireAdmin, async (req: Request, res: Response) => {
  try {
    const body = req.body || {};
    const title = String(body.title || '').trim();
    const subtitle = String(body.subtitle || '').trim();
    const artist = String(body.artist || 'Reel & Relic Studio').trim();
    const yearLabel = String(body.yearLabel || '2026 · Archival Edition').trim();
    const categoryId = Number(body.categoryId);
    const collectionId = body.collectionId ? Number(body.collectionId) : null;
    const description = String(body.description || '').trim();
    const editorialNote = String(body.editorialNote || '').trim();
    const paperSpec = String(body.paperSpec || '310gsm Cotton Rag · Archival Pigment Ink').trim();
    const priceMad = Math.max(1, Math.round(Number(body.priceMad) || 0));
    const compareAtMad =
      body.compareAtMad !== null && body.compareAtMad !== '' && Number(body.compareAtMad) > priceMad
        ? Math.round(Number(body.compareAtMad))
        : null;
    const stockCount = Math.max(0, Math.round(Number(body.stockCount) || 0));
    const availability = ['in_stock', 'limited', 'sold_out', 'preorder'].includes(body.availability)
      ? body.availability
      : stockCount === 0
        ? 'sold_out'
        : 'in_stock';
    const mockupStyle = ['walnut', 'oak', 'charcoal'].includes(body.mockupStyle)
      ? body.mockupStyle
      : 'walnut';

    if (!title || !Number.isInteger(categoryId) || priceMad <= 0) {
      res.status(400).json({ error: 'Title, category, and valid price in MAD are required.' });
      return;
    }

    const rawSizes: ProductSize[] =
      Array.isArray(body.sizes) && body.sizes.length > 0
        ? body.sizes.map((s: Record<string, unknown>) => ({
            label: String(s.label || 'Standard').trim(),
            dimensions: String(s.dimensions || '30 × 40 cm').trim(),
            priceDeltaMad: Math.max(0, Math.round(Number(s.priceDeltaMad) || 0)),
            stock: Math.max(0, Math.round(Number(s.stock) || stockCount)),
          }))
        : [{ label: 'A3 Gallery', dimensions: '30 × 40 cm', priceDeltaMad: 0, stock: stockCount }];

    const images = sanitizeImageList(body.images);
    if (images.length === 0) {
      images.push('/artworks/nocturne_35mm.svg');
    }

    const baseSlug = slugify(body.slug || title) || `work-${Date.now()}`;
    const slug = `${baseSlug}-${crypto.randomBytes(2).toString('hex')}`;

    if (isSupabaseConfigured()) {
      const product = await sbCreateProduct({
        slug,
        title,
        subtitle,
        artist,
        yearLabel,
        categoryId,
        collectionId,
        description,
        editorialNote,
        paperSpec,
        priceMad,
        compareAtMad,
        sizes: rawSizes,
        images,
        mockupStyle,
        stockCount,
        availability,
        isFeatured: Boolean(body.isFeatured),
        isNewArrival: Boolean(body.isNewArrival),
        isBestSeller: Boolean(body.isBestSeller),
        isSpotlight: Boolean(body.isSpotlight),
        isPublished: body.isPublished !== false,
      });
      res.status(201).json({ product });
      return;
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(`
        INSERT INTO products (
          slug, title, subtitle, artist, year_label, category_id, collection_id,
          description, editorial_note, paper_spec, price_mad, compare_at_mad,
          sizes_json, images_json, mockup_style, stock_count, availability,
          is_featured, is_new_arrival, is_best_seller, is_spotlight, is_published,
          created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        slug,
        title,
        subtitle,
        artist,
        yearLabel,
        categoryId,
        collectionId,
        description,
        editorialNote,
        paperSpec,
        priceMad,
        compareAtMad,
        JSON.stringify(rawSizes),
        JSON.stringify(images),
        mockupStyle,
        stockCount,
        availability,
        body.isFeatured ? 1 : 0,
        body.isNewArrival ? 1 : 0,
        body.isBestSeller ? 1 : 0,
        body.isSpotlight ? 1 : 0,
        body.isPublished !== false ? 1 : 0,
        now,
        now
      );

    res.status(201).json({ product: getProductById(Number(result.lastInsertRowid)) });
  } catch {
    res.status(400).json({ error: 'Unable to create product.' });
  }
});

app.put('/api/admin/products/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const existing = isSupabaseConfigured() ? await sbGetProductById(id) : getProductById(id);
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const body = req.body || {};
    const title = String(body.title ?? existing.title).trim();
    const subtitle = String(body.subtitle ?? existing.subtitle).trim();
    const artist = String(body.artist ?? existing.artist).trim();
    const yearLabel = String(body.yearLabel ?? existing.yearLabel).trim();
    const categoryId = body.categoryId ? Number(body.categoryId) : existing.categoryId;
    const collectionId =
      body.collectionId === null ? null : body.collectionId ? Number(body.collectionId) : existing.collectionId;
    const description = String(body.description ?? existing.description).trim();
    const editorialNote = String(body.editorialNote ?? existing.editorialNote).trim();
    const paperSpec = String(body.paperSpec ?? existing.paperSpec).trim();
    const priceMad = Math.max(1, Math.round(Number(body.priceMad ?? existing.priceMad)));
    const compareAtMad =
      body.compareAtMad === null || body.compareAtMad === ''
        ? null
        : Number(body.compareAtMad) > priceMad
          ? Math.round(Number(body.compareAtMad))
          : null;
    const stockCount = Math.max(0, Math.round(Number(body.stockCount ?? existing.stockCount)));
    const availability = ['in_stock', 'limited', 'sold_out', 'preorder'].includes(body.availability)
      ? body.availability
      : existing.availability;
    const mockupStyle = ['walnut', 'oak', 'charcoal'].includes(body.mockupStyle)
      ? body.mockupStyle
      : existing.mockupStyle;

    const sizes: ProductSize[] = Array.isArray(body.sizes)
      ? body.sizes.map((s: Record<string, unknown>) => ({
          label: String(s.label || 'Standard').trim(),
          dimensions: String(s.dimensions || '30 × 40 cm').trim(),
          priceDeltaMad: Math.max(0, Math.round(Number(s.priceDeltaMad) || 0)),
          stock: Math.max(0, Math.round(Number(s.stock) || stockCount)),
        }))
      : existing.sizes;

    const images =
      body.images !== undefined
        ? (() => {
            const clean = sanitizeImageList(body.images);
            return clean.length > 0 ? clean : existing.images;
          })()
        : existing.images;

    const isFeatured = body.isFeatured !== undefined ? Boolean(body.isFeatured) : existing.isFeatured;
    const isNewArrival = body.isNewArrival !== undefined ? Boolean(body.isNewArrival) : existing.isNewArrival;
    const isBestSeller = body.isBestSeller !== undefined ? Boolean(body.isBestSeller) : existing.isBestSeller;
    const isSpotlight = body.isSpotlight !== undefined ? Boolean(body.isSpotlight) : existing.isSpotlight;
    const isPublished = body.isPublished !== undefined ? Boolean(body.isPublished) : existing.isPublished;

    if (isSupabaseConfigured()) {
      const product = await sbUpdateProduct(id, {
        title,
        subtitle,
        artist,
        year_label: yearLabel,
        category_id: categoryId,
        collection_id: collectionId,
        description,
        editorial_note: editorialNote,
        paper_spec: paperSpec,
        price_mad: priceMad,
        compare_at_mad: compareAtMad,
        sizes_json: sizes,
        images_json: images,
        mockup_style: mockupStyle,
        stock_count: stockCount,
        availability,
        is_featured: isFeatured,
        is_new_arrival: isNewArrival,
        is_best_seller: isBestSeller,
        is_spotlight: isSpotlight,
        is_published: isPublished,
      });
      res.json({ product });
      return;
    }

    db.prepare(`
      UPDATE products SET
        title = ?, subtitle = ?, artist = ?, year_label = ?, category_id = ?, collection_id = ?,
        description = ?, editorial_note = ?, paper_spec = ?, price_mad = ?, compare_at_mad = ?,
        sizes_json = ?, images_json = ?, mockup_style = ?, stock_count = ?, availability = ?,
        is_featured = ?, is_new_arrival = ?, is_best_seller = ?, is_spotlight = ?, is_published = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      title,
      subtitle,
      artist,
      yearLabel,
      categoryId,
      collectionId,
      description,
      editorialNote,
      paperSpec,
      priceMad,
      compareAtMad,
      JSON.stringify(sizes),
      JSON.stringify(images),
      mockupStyle,
      stockCount,
      availability,
      isFeatured ? 1 : 0,
      isNewArrival ? 1 : 0,
      isBestSeller ? 1 : 0,
      isSpotlight ? 1 : 0,
      isPublished ? 1 : 0,
      new Date().toISOString(),
      id
    );

    res.json({ product: getProductById(id) });
  } catch {
    res.status(400).json({ error: 'Unable to update product.' });
  }
});

app.delete('/api/admin/products/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parsePositiveIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  if (isSupabaseConfigured()) {
    const deleted = await sbDeleteProduct(id);
    if (!deleted) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ ok: true });
    return;
  }
  const result = db.prepare('DELETE FROM products WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/admin/categories', requireAdmin, async (req: Request, res: Response) => {
  const b = req.body || {};
  const nameEn = String(b.nameEn || '').trim();
  if (!nameEn) {
    res.status(400).json({ error: 'Category name is required.' });
    return;
  }
  const slug = `${slugify(b.slug || nameEn) || 'category'}-${crypto.randomBytes(2).toString('hex')}`;
  const indexCode = String(b.indexCode || '06').trim().slice(0, 8);
  const sortOrder = Math.round(Number(b.sortOrder) || 10);
  const nameFr = String(b.nameFr || nameEn).trim();
  const nameAr = String(b.nameAr || nameEn).trim();
  const descriptionEn = String(b.descriptionEn || '').trim();
  const descriptionFr = String(b.descriptionFr || descriptionEn).trim();
  const descriptionAr = String(b.descriptionAr || descriptionEn).trim();

  if (isSupabaseConfigured()) {
    const id = await sbCreateCategory({
      slug,
      indexCode,
      nameEn,
      nameFr,
      nameAr,
      descriptionEn,
      descriptionFr,
      descriptionAr,
      sortOrder,
    });
    res.status(201).json({ id, categories: await sbListCategories(false) });
    return;
  }

  const result = db
    .prepare(`
      INSERT INTO categories (
        slug, index_code, name_en, name_fr, name_ar,
        description_en, description_fr, description_ar, sort_order, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `)
    .run(
      slug,
      indexCode,
      nameEn,
      nameFr,
      nameAr,
      descriptionEn,
      descriptionFr,
      descriptionAr,
      sortOrder,
      new Date().toISOString()
    );
  res.status(201).json({ id: Number(result.lastInsertRowid), categories: listCategories(false) });
});

app.put('/api/admin/categories/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parsePositiveIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }
  const b = req.body || {};
  if (isSupabaseConfigured()) {
    await sbUpdateCategory(id, {
      index_code: b.indexCode !== undefined ? String(b.indexCode).trim() : undefined,
      name_en: b.nameEn !== undefined ? String(b.nameEn).trim() : undefined,
      name_fr: b.nameFr !== undefined ? String(b.nameFr).trim() : undefined,
      name_ar: b.nameAr !== undefined ? String(b.nameAr).trim() : undefined,
      description_en: b.descriptionEn !== undefined ? String(b.descriptionEn).trim() : undefined,
      description_fr: b.descriptionFr !== undefined ? String(b.descriptionFr).trim() : undefined,
      description_ar: b.descriptionAr !== undefined ? String(b.descriptionAr).trim() : undefined,
      sort_order: b.sortOrder !== undefined ? Math.round(Number(b.sortOrder)) : undefined,
      is_active: b.isActive !== undefined ? Boolean(b.isActive) : undefined,
    });
    res.json({ categories: await sbListCategories(false) });
    return;
  }

  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Category not found.' });
    return;
  }
  db.prepare(`
    UPDATE categories SET
      index_code = ?, name_en = ?, name_fr = ?, name_ar = ?,
      description_en = ?, description_fr = ?, description_ar = ?,
      sort_order = ?, is_active = ?
    WHERE id = ?
  `).run(
    String(b.indexCode ?? existing.index_code).trim(),
    String(b.nameEn ?? existing.name_en).trim(),
    String(b.nameFr ?? existing.name_fr).trim(),
    String(b.nameAr ?? existing.name_ar).trim(),
    String(b.descriptionEn ?? existing.description_en).trim(),
    String(b.descriptionFr ?? existing.description_fr).trim(),
    String(b.descriptionAr ?? existing.description_ar).trim(),
    Math.round(Number(b.sortOrder ?? existing.sort_order)),
    b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active),
    id
  );
  res.json({ categories: listCategories(false) });
});

app.delete('/api/admin/categories/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parsePositiveIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid category ID.' });
    return;
  }
  if (isSupabaseConfigured()) {
    const { blockedCount } = await sbDeleteCategory(id);
    if (blockedCount > 0) {
      res.status(409).json({
        error: `Reassign or delete the ${blockedCount} artwork(s) in this category before deleting it.`,
      });
      return;
    }
    res.json({ categories: await sbListCategories(false) });
    return;
  }

  const inUse = db.prepare('SELECT COUNT(*) as cnt FROM products WHERE category_id = ?').get(id) as {
    cnt: number;
  };
  if (inUse.cnt > 0) {
    res.status(409).json({
      error: `Reassign or delete the ${inUse.cnt} artwork(s) in this category before deleting it.`,
    });
    return;
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  res.json({ categories: listCategories(false) });
});

app.post('/api/admin/collections', requireAdmin, async (req: Request, res: Response) => {
  const b = req.body || {};
  const title = String(b.title || '').trim();
  if (!title) {
    res.status(400).json({ error: 'Collection title is required.' });
    return;
  }
  const slug = `${slugify(b.slug || title) || 'collection'}-${crypto.randomBytes(2).toString('hex')}`;
  const subtitle = String(b.subtitle || 'Curated Archive').trim();
  const description = String(b.description || '').trim();
  const isFeatured = b.isFeatured !== false;
  const sortOrder = Math.round(Number(b.sortOrder) || 10);

  if (isSupabaseConfigured()) {
    await sbCreateCollection({ slug, title, subtitle, description, isFeatured, sortOrder });
    res.status(201).json({ collections: await sbListCollections() });
    return;
  }

  db.prepare(`
    INSERT INTO collections (slug, title, subtitle, description, is_featured, sort_order)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(slug, title, subtitle, description, isFeatured ? 1 : 0, sortOrder);
  res.status(201).json({ collections: listCollections() });
});

app.put('/api/admin/collections/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parsePositiveIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid collection ID.' });
    return;
  }
  const b = req.body || {};
  if (isSupabaseConfigured()) {
    await sbUpdateCollection(id, {
      title: b.title !== undefined ? String(b.title).trim() : undefined,
      subtitle: b.subtitle !== undefined ? String(b.subtitle).trim() : undefined,
      description: b.description !== undefined ? String(b.description).trim() : undefined,
      is_featured: b.isFeatured !== undefined ? Boolean(b.isFeatured) : undefined,
      sort_order: b.sortOrder !== undefined ? Math.round(Number(b.sortOrder)) : undefined,
    });
    res.json({ collections: await sbListCollections() });
    return;
  }

  const existing = db.prepare('SELECT * FROM collections WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Collection not found.' });
    return;
  }
  db.prepare(`
    UPDATE collections SET title = ?, subtitle = ?, description = ?, is_featured = ?, sort_order = ?
    WHERE id = ?
  `).run(
    String(b.title ?? existing.title).trim(),
    String(b.subtitle ?? existing.subtitle).trim(),
    String(b.description ?? existing.description).trim(),
    b.isFeatured !== undefined ? (b.isFeatured ? 1 : 0) : Number(existing.is_featured),
    Math.round(Number(b.sortOrder ?? existing.sort_order)),
    id
  );
  res.json({ collections: listCollections() });
});

app.delete('/api/admin/collections/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parsePositiveIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid collection ID.' });
    return;
  }
  if (isSupabaseConfigured()) {
    await sbDeleteCollection(id);
    res.json({ collections: await sbListCollections() });
    return;
  }
  db.prepare('DELETE FROM collections WHERE id = ?').run(id);
  res.json({ collections: listCollections() });
});

app.put('/api/admin/orders/:id/status', requireAdmin, async (req: Request, res: Response) => {
  const id = parsePositiveIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid order ID.' });
    return;
  }
  const status = String(req.body?.status || '') as OrderStatus;
  const valid: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'];
  if (!valid.includes(status)) {
    res.status(400).json({ error: 'Invalid order status.' });
    return;
  }

  if (isSupabaseConfigured()) {
    const ok = await sbUpdateOrderStatus(id, status);
    if (!ok) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ orders: await sbListOrders() });
    return;
  }

  const result = db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  res.json({ orders: listOrders() });
});

app.post('/api/admin/discounts', requireAdmin, async (req: Request, res: Response) => {
  const b = req.body || {};
  const code = String(b.code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const type = b.type === 'fixed' ? 'fixed' : 'percent';
  const value = Math.max(1, Math.round(Number(b.value) || 0));
  const minOrderMad = Math.max(0, Math.round(Number(b.minOrderMad) || 0));
  const expiresAt = b.expiresAt ? String(b.expiresAt).trim() : null;

  if (code.length < 3) {
    res.status(400).json({ error: 'Promo code must be at least 3 characters.' });
    return;
  }
  if (type === 'percent' && value > 90) {
    res.status(400).json({ error: 'Percentage discount cannot exceed 90%.' });
    return;
  }

  if (isSupabaseConfigured()) {
    try {
      await sbCreateDiscount({ code, type, value, minOrderMad, expiresAt });
      res.status(201).json({ discounts: await sbListDiscounts() });
      return;
    } catch {
      res.status(409).json({ error: 'That promo code already exists.' });
      return;
    }
  }

  try {
    db.prepare(`
      INSERT INTO discounts (code, type, value, min_order_mad, is_active, expires_at, usage_count)
      VALUES (?, ?, ?, ?, 1, ?, 0)
    `).run(code, type, value, minOrderMad, expiresAt);
    res.status(201).json({ discounts: listDiscounts() });
  } catch {
    res.status(409).json({ error: 'That promo code already exists.' });
  }
});

app.put('/api/admin/discounts/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parsePositiveIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid discount ID.' });
    return;
  }
  const b = req.body || {};

  if (isSupabaseConfigured()) {
    await sbUpdateDiscount(id, {
      is_active: b.isActive !== undefined ? Boolean(b.isActive) : undefined,
      value: b.value !== undefined ? Math.max(1, Math.round(Number(b.value))) : undefined,
      min_order_mad: b.minOrderMad !== undefined ? Math.max(0, Math.round(Number(b.minOrderMad))) : undefined,
    });
    res.json({ discounts: await sbListDiscounts() });
    return;
  }

  const existing = db.prepare('SELECT * FROM discounts WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Discount not found.' });
    return;
  }
  db.prepare(
    'UPDATE discounts SET is_active = ?, value = ?, min_order_mad = ? WHERE id = ?'
  ).run(
    b.isActive !== undefined ? (b.isActive ? 1 : 0) : Number(existing.is_active),
    Math.max(1, Math.round(Number(b.value ?? existing.value))),
    Math.max(0, Math.round(Number(b.minOrderMad ?? existing.min_order_mad))),
    id
  );
  res.json({ discounts: listDiscounts() });
});

app.delete('/api/admin/discounts/:id', requireAdmin, async (req: Request, res: Response) => {
  const id = parsePositiveIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid discount ID.' });
    return;
  }
  if (isSupabaseConfigured()) {
    await sbDeleteDiscount(id);
    res.json({ discounts: await sbListDiscounts() });
    return;
  }
  db.prepare('DELETE FROM discounts WHERE id = ?').run(id);
  res.json({ discounts: listDiscounts() });
});

app.put('/api/admin/settings', requireAdmin, async (req: Request, res: Response) => {
  const current = isSupabaseConfigured() ? await sbGetSettings() : getSettings();
  const b = (req.body || {}) as Partial<StoreSettings>;

  const nextHeroImage =
    b.heroImage && isSafeImageUrl(b.heroImage) ? b.heroImage : current.heroImage;

  const nextCityFees = Array.isArray(b.cityShippingFees)
    ? b.cityShippingFees
        .filter((c) => c && String(c.city || '').trim().length > 0)
        .map((c) => ({
          city: String(c.city).trim().slice(0, 60),
          feeMad: Math.max(0, Math.round(Number(c.feeMad) || 0)),
        }))
    : current.cityShippingFees;

  const nextPayload: StoreSettings = {
    ...current,
    brandName: String(b.brandName ?? current.brandName).trim() || DEFAULT_SETTINGS.brandName,
    tagline: String(b.tagline ?? current.tagline).trim(),
    secondaryTagline: String(b.secondaryTagline ?? current.secondaryTagline).trim(),
    announcementText: String(b.announcementText ?? current.announcementText).trim(),
    heroHeadline: String(b.heroHeadline ?? current.heroHeadline).trim(),
    heroSubtitle: String(b.heroSubtitle ?? current.heroSubtitle).trim(),
    heroCta: String(b.heroCta ?? current.heroCta).trim(),
    heroImage: nextHeroImage,
    spotlightProductId:
      b.spotlightProductId !== undefined ? b.spotlightProductId : current.spotlightProductId,
    aboutHeadline: String(b.aboutHeadline ?? current.aboutHeadline).trim(),
    aboutBody: String(b.aboutBody ?? current.aboutBody).trim(),
    aboutQuote: String(b.aboutQuote ?? current.aboutQuote).trim(),
    newsletterHeadline: String(b.newsletterHeadline ?? current.newsletterHeadline).trim(),
    newsletterSubtitle: String(b.newsletterSubtitle ?? current.newsletterSubtitle).trim(),
    contactEmail: String(b.contactEmail ?? current.contactEmail).trim(),
    contactPhone: String(b.contactPhone ?? current.contactPhone).trim(),
    studioCity: String(b.studioCity ?? current.studioCity).trim(),
    currencyLabel: String(b.currencyLabel ?? current.currencyLabel).trim() || 'MAD',
    defaultDeliveryFeeMad: Math.max(
      0,
      Math.round(Number(b.defaultDeliveryFeeMad ?? current.defaultDeliveryFeeMad))
    ),
    freeDeliveryThresholdMad: Math.max(
      0,
      Math.round(Number(b.freeDeliveryThresholdMad ?? current.freeDeliveryThresholdMad))
    ),
    cityShippingFees: nextCityFees,
    palette: {
      warmIvory: sanitizeHexColor(b.palette?.warmIvory, current.palette.warmIvory),
      burgundy: sanitizeHexColor(b.palette?.burgundy, current.palette.burgundy),
      charcoal: sanitizeHexColor(b.palette?.charcoal, current.palette.charcoal),
      ochre: sanitizeHexColor(b.palette?.ochre, current.palette.ochre),
      mutedSage: sanitizeHexColor(b.palette?.mutedSage, current.palette.mutedSage),
    },
  };

  const updated = isSupabaseConfigured() ? await sbSaveSettings(nextPayload) : saveSettings(nextPayload);
  res.json({ settings: updated });
});

app.get('/api/admin/backup/json', requireAdmin, async (_req: Request, res: Response) => {
  const payload = isSupabaseConfigured()
    ? await sbGetBackupJson()
    : {
        exportedAt: new Date().toISOString(),
        source: 'sqlite',
        settings: getSettings(),
        categories: listCategories(false),
        collections: listCollections(),
        products: listProducts(false),
        discounts: listDiscounts(),
        orders: listOrders(),
        subscribers: db.prepare('SELECT email, language, created_at FROM newsletter_subscribers').all(),
      };
  res.setHeader('Content-Type', 'application/json');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="reel-and-relic-backup-${new Date().toISOString().slice(0, 10)}.json"`
  );
  res.send(JSON.stringify(payload, null, 2));
});

app.get('/api/admin/backup/sqlite', requireAdmin, (_req: Request, res: Response) => {
  if (isSupabaseConfigured() || !fs.existsSync(DB_PATH)) {
    res.status(404).json({ error: 'SQLite file is only used in local preview mode.' });
    return;
  }
  res.download(DB_PATH, `reel-and-relic-${new Date().toISOString().slice(0, 10)}.sqlite`);
});

app.get('/api/admin/export-zip', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const rootDir = process.cwd();
    const excludedDirs = new Set([
      'node_modules',
      '.git',
      '.aistudio',
      'dist',
      'data',
      'backups',
      '.cache',
    ]);

    const zip = new JSZip();
    const projectFolder = zip.folder('reel-and-relic');
    if (!projectFolder) {
      res.status(500).json({ error: 'Could not initialize ZIP archive.' });
      return;
    }

    const addDirectoryToZip = (dirPath: string, relBase = '') => {
      for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
        if (entry.isDirectory()) {
          if (excludedDirs.has(entry.name)) continue;
          addDirectoryToZip(
            path.join(dirPath, entry.name),
            relBase ? `${relBase}/${entry.name}` : entry.name
          );
        } else if (entry.isFile()) {
          // Never include local secret env files or binary db/log artifacts
          if (entry.name.startsWith('.env') && entry.name !== '.env.example') continue;
          if (/\.(sqlite|sqlite-wal|sqlite-shm|log|zip)$/i.test(entry.name)) continue;

          const fullPath = path.join(dirPath, entry.name);
          const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
          projectFolder.file(relPath, fs.readFileSync(fullPath));
        }
      }
    };

    addDirectoryToZip(rootDir);
    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="reel-and-relic-project.zip"');
    res.send(buffer);
  } catch {
    res.status(500).json({ error: 'ZIP export failed.' });
  }
});

app.all('/api/*', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Safe Express error handler (handles Multer size errors & avoids leaking stack traces)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err && typeof err === 'object' && 'code' in err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'Uploaded image must be 5 MB or smaller.' });
    return;
  }
  if (err instanceof SyntaxError) {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }
  res.status(500).json({ error: 'Internal server error.' });
});

// ==================== SERVER STARTUP (VITE / PROD) ====================

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const modeLabel = isSupabaseConfigured() ? 'Supabase PostgreSQL' : 'SQLite local preview';
    console.log(`Reel & Relic server running on http://0.0.0.0:${PORT} (${modeLabel})`);
  });
}

startServer();
