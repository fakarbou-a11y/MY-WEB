import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type {
  Category,
  Collection,
  DiscountCode,
  OrderItem,
  OrderRecord,
  OrderStatus,
  Product,
  ProductSize,
  StoreSettings,
} from '../types.ts';
import { DEFAULT_SETTINGS } from './db.ts';

let adminClient: SupabaseClient | null = null;
let authClient: SupabaseClient | null = null;

function isRealHttpUrl(value: string): boolean {
  if (!value || /YOUR[-_]|MY_/i.test(value)) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function isRealKey(value: string): boolean {
  return value.length >= 20 && !/^YOUR_|^MY_/i.test(value);
}

export function isSupabaseConfigured(): boolean {
  const url = String(process.env.SUPABASE_URL || '').trim();
  const anon = String(process.env.SUPABASE_ANON_KEY || '').trim();
  const service = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  return isRealHttpUrl(url) && isRealKey(anon) && isRealKey(service);
}

export function getStorageBucket(): string {
  return String(process.env.SUPABASE_STORAGE_BUCKET || 'poster-images').trim() || 'poster-images';
}

export function getSupabaseAdmin(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase environment variables are not configured.');
  }
  if (!adminClient) {
    adminClient = createClient(
      process.env.SUPABASE_URL!.trim(),
      process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  }
  return adminClient;
}

export function getSupabaseAuthClient(): SupabaseClient {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase environment variables are not configured.');
  }
  if (!authClient) {
    authClient = createClient(
      process.env.SUPABASE_URL!.trim(),
      process.env.SUPABASE_ANON_KEY!.trim(),
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      }
    );
  }
  return authClient;
}

function mapCategory(r: Record<string, unknown>): Category {
  return {
    id: Number(r.id),
    slug: String(r.slug),
    indexCode: String(r.index_code),
    nameEn: String(r.name_en),
    nameFr: String(r.name_fr),
    nameAr: String(r.name_ar),
    descriptionEn: String(r.description_en || ''),
    descriptionFr: String(r.description_fr || ''),
    descriptionAr: String(r.description_ar || ''),
    sortOrder: Number(r.sort_order),
    isActive: Boolean(r.is_active),
  };
}

function mapCollection(r: Record<string, unknown>): Collection {
  return {
    id: Number(r.id),
    slug: String(r.slug),
    title: String(r.title),
    subtitle: String(r.subtitle || ''),
    description: String(r.description || ''),
    isFeatured: Boolean(r.is_featured),
    sortOrder: Number(r.sort_order),
  };
}

function mapProduct(r: Record<string, unknown>): Product {
  const sizes = Array.isArray(r.sizes_json) ? (r.sizes_json as ProductSize[]) : [];
  const images = Array.isArray(r.images_json) ? (r.images_json as string[]) : [];
  return {
    id: Number(r.id),
    slug: String(r.slug),
    title: String(r.title),
    subtitle: String(r.subtitle || ''),
    artist: String(r.artist || ''),
    yearLabel: String(r.year_label || ''),
    categoryId: Number(r.category_id),
    collectionId: r.collection_id === null || r.collection_id === undefined ? null : Number(r.collection_id),
    description: String(r.description || ''),
    editorialNote: String(r.editorial_note || ''),
    paperSpec: String(r.paper_spec || ''),
    priceMad: Number(r.price_mad),
    compareAtMad: r.compare_at_mad === null || r.compare_at_mad === undefined ? null : Number(r.compare_at_mad),
    sizes,
    images,
    mockupStyle: (r.mockup_style as Product['mockupStyle']) || 'walnut',
    stockCount: Number(r.stock_count),
    availability: (r.availability as Product['availability']) || 'in_stock',
    isFeatured: Boolean(r.is_featured),
    isNewArrival: Boolean(r.is_new_arrival),
    isBestSeller: Boolean(r.is_best_seller),
    isSpotlight: Boolean(r.is_spotlight),
    isPublished: Boolean(r.is_published),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function mapDiscount(r: Record<string, unknown>): DiscountCode {
  return {
    id: Number(r.id),
    code: String(r.code),
    type: r.type === 'fixed' ? 'fixed' : 'percent',
    value: Number(r.value),
    minOrderMad: Number(r.min_order_mad),
    isActive: Boolean(r.is_active),
    expiresAt: r.expires_at ? String(r.expires_at) : null,
    usageCount: Number(r.usage_count),
  };
}

function mapOrder(r: Record<string, unknown>): OrderRecord {
  const items = Array.isArray(r.items_json) ? (r.items_json as OrderItem[]) : [];
  return {
    id: Number(r.id),
    orderNumber: String(r.order_number),
    customerName: String(r.customer_name),
    customerPhone: String(r.customer_phone),
    city: String(r.city),
    address: String(r.address),
    deliveryNotes: String(r.delivery_notes || ''),
    items,
    subtotalMad: Number(r.subtotal_mad),
    discountCode: r.discount_code ? String(r.discount_code) : null,
    discountMad: Number(r.discount_mad),
    deliveryFeeMad: Number(r.delivery_fee_mad),
    totalMad: Number(r.total_mad),
    paymentMethod: 'COD',
    status: (r.status as OrderStatus) || 'pending',
    createdAt: String(r.created_at),
  };
}

export async function sbGetSettings(): Promise<StoreSettings> {
  const sb = getSupabaseAdmin();
  const { data } = await sb.from('store_settings').select('data_json').eq('id', 1).maybeSingle();
  if (!data?.data_json) return DEFAULT_SETTINGS;
  const parsed = data.data_json as Partial<StoreSettings>;
  return {
    ...DEFAULT_SETTINGS,
    ...parsed,
    palette: { ...DEFAULT_SETTINGS.palette, ...(parsed.palette || {}) },
  };
}

export async function sbSaveSettings(settings: StoreSettings): Promise<StoreSettings> {
  const sb = getSupabaseAdmin();
  const merged: StoreSettings = {
    ...DEFAULT_SETTINGS,
    ...settings,
    palette: { ...DEFAULT_SETTINGS.palette, ...(settings.palette || {}) },
  };
  const { error } = await sb.from('store_settings').upsert({
    id: 1,
    data_json: merged,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
  return merged;
}

export async function sbListCategories(onlyActive = false): Promise<Category[]> {
  const sb = getSupabaseAdmin();
  let query = sb
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });
  if (onlyActive) {
    query = query.eq('is_active', true);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapCategory(row as Record<string, unknown>));
}

export async function sbListCollections(): Promise<Collection[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from('collections')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('id', { ascending: true });
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapCollection(row as Record<string, unknown>));
}

export async function sbListProducts(onlyPublished = true): Promise<Product[]> {
  const sb = getSupabaseAdmin();
  let query = sb.from('products').select('*').order('id', { ascending: false });
  if (onlyPublished) {
    query = query.eq('is_published', true).order('is_featured', { ascending: false });
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapProduct(row as Record<string, unknown>));
}

export async function sbGetProductById(id: number): Promise<Product | null> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from('products').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapProduct(data as Record<string, unknown>) : null;
}

export async function sbListDiscounts(): Promise<DiscountCode[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from('discounts').select('*').order('id', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapDiscount(row as Record<string, unknown>));
}

export async function sbListOrders(): Promise<OrderRecord[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.from('orders').select('*').order('id', { ascending: false });
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapOrder(row as Record<string, unknown>));
}

export async function sbValidateDiscount(code: string, subtotalMad: number) {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from('discounts')
    .select('*')
    .ilike('code', code)
    .eq('is_active', true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { error: 'Promo code not found or inactive.', status: 404 as const };
  if (data.expires_at && new Date(String(data.expires_at)).getTime() < Date.now()) {
    return { error: 'This promo code has expired.', status: 400 as const };
  }
  const minOrder = Number(data.min_order_mad) || 0;
  if (subtotalMad < minOrder) {
    return {
      error: `Minimum order of ${minOrder} MAD required for ${data.code}.`,
      status: 400 as const,
    };
  }
  const value = Number(data.value) || 0;
  const discountMad =
    data.type === 'percent'
      ? Math.min(subtotalMad, Math.round((subtotalMad * value) / 100))
      : Math.min(subtotalMad, Math.round(value));
  return {
    status: 200 as const,
    result: {
      code: String(data.code),
      type: data.type,
      value,
      discountMad,
    },
  };
}

export async function sbCreateCodOrder(input: {
  idempotencyKey: string;
  customerName: string;
  customerPhone: string;
  city: string;
  address: string;
  deliveryNotes: string;
  discountCode: string;
  items: Array<{ productId: number; sizeLabel: string; quantity: number }>;
}) {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.rpc('create_cod_order', {
    p_idempotency_key: input.idempotencyKey || null,
    p_customer_name: input.customerName,
    p_customer_phone: input.customerPhone,
    p_city: input.city,
    p_address: input.address,
    p_delivery_notes: input.deliveryNotes,
    p_discount_code: input.discountCode || null,
    p_items: input.items,
  });

  if (error) {
    throw new Error(error.message);
  }
  return data;
}

export async function sbAddNewsletterSubscriber(email: string, language: string): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb
    .from('newsletter_subscribers')
    .upsert({ email, language, created_at: new Date().toISOString() }, { onConflict: 'email' });
  if (error) throw new Error(error.message);
}

export async function sbUploadPosterImage(
  buffer: Buffer,
  ext: string,
  contentType: string
): Promise<string> {
  const sb = getSupabaseAdmin();
  const bucket = getStorageBucket();
  const objectName = `artworks/${crypto.randomUUID()}${ext}`;
  const { error } = await sb.storage.from(bucket).upload(objectName, buffer, {
    contentType,
    upsert: false,
  });
  if (error) throw new Error(error.message);
  const { data } = sb.storage.from(bucket).getPublicUrl(objectName);
  return data.publicUrl;
}

export function isSupabaseBootstrapClaimConfigured(): boolean {
  const bootstrapEmail = String(process.env.ADMIN_BOOTSTRAP_EMAIL || '').trim().toLowerCase();
  const bootstrapSecret = String(process.env.ADMIN_BOOTSTRAP_SECRET || '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(bootstrapEmail) && bootstrapSecret.length >= 16;
}

export async function sbNeedsAdminClaim(): Promise<boolean> {
  const sb = getSupabaseAdmin();
  const { count, error } = await sb
    .from('admin_users')
    .select('*', { count: 'exact', head: true });
  if (error) throw new Error(error.message);
  return (count || 0) === 0;
}

export async function sbVerifyAdminJwt(
  token: string
): Promise<{ userId: string; email: string } | null> {
  if (!token) return null;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user) return null;

  const { data: adminRow } = await sb
    .from('admin_users')
    .select('user_id, email, role')
    .eq('user_id', data.user.id)
    .eq('role', 'admin')
    .maybeSingle();

  if (!adminRow) return null;
  return { userId: String(adminRow.user_id), email: String(adminRow.email) };
}

function timingSafeSecretEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export async function sbClaimFirstAdmin(
  email: string,
  password: string,
  bootstrapSecret: string
): Promise<string> {
  const sb = getSupabaseAdmin();
  const cleanEmail = email.trim().toLowerCase();
  const configuredEmail = String(process.env.ADMIN_BOOTSTRAP_EMAIL || '').trim().toLowerCase();
  const configuredSecret = String(process.env.ADMIN_BOOTSTRAP_SECRET || '').trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configuredEmail) || configuredSecret.length < 16) {
    throw new Error(
      'Web administrator bootstrap is disabled. Set ADMIN_BOOTSTRAP_EMAIL and ADMIN_BOOTSTRAP_SECRET (16+ chars), or add the admin directly in Supabase SQL Editor.'
    );
  }

  if (configuredEmail !== cleanEmail || !timingSafeSecretEqual(bootstrapSecret, configuredSecret)) {
    throw new Error('Unauthorized administrator bootstrap credentials.');
  }

  const needsClaim = await sbNeedsAdminClaim();
  if (!needsClaim) {
    throw new Error('Administrator account already exists. Public registration is disabled.');
  }

  const { data: created, error: createErr } = await sb.auth.admin.createUser({
    email: cleanEmail,
    password,
    email_confirm: true,
  });
  if (createErr || !created.user) {
    throw new Error(createErr?.message || 'Unable to create administrator user.');
  }

  const { error: linkErr } = await sb.from('admin_users').insert({
    user_id: created.user.id,
    email: cleanEmail,
    role: 'admin',
  });
  if (linkErr) {
    // Roll back auth user so no unlinked account remains in auth.users
    await sb.auth.admin.deleteUser(created.user.id).catch(() => undefined);
    throw new Error('Administrator claim conflict or database error.');
  }

  const auth = getSupabaseAuthClient();
  const { data: signData, error: signErr } = await auth.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (signErr || !signData.session) {
    throw new Error(signErr?.message || 'Created admin, but sign-in failed.');
  }
  return signData.session.access_token;
}

export async function sbLoginAdmin(email: string, password: string): Promise<string> {
  const cleanEmail = email.trim().toLowerCase();
  const auth = getSupabaseAuthClient();
  const { data, error } = await auth.auth.signInWithPassword({
    email: cleanEmail,
    password,
  });
  if (error || !data.session || !data.user) {
    throw new Error('Invalid administrator credentials.');
  }

  const sb = getSupabaseAdmin();
  const { data: adminRow } = await sb
    .from('admin_users')
    .select('user_id')
    .eq('user_id', data.user.id)
    .eq('role', 'admin')
    .maybeSingle();

  if (!adminRow) {
    throw new Error('This account is not authorized as a store administrator.');
  }

  return data.session.access_token;
}

export async function sbRecoverAdminPassword(email: string, redirectTo?: string): Promise<void> {
  const auth = getSupabaseAuthClient();
  await auth.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
    redirectTo,
  });
}

export async function sbGetAdminDashboardBundle() {
  const sb = getSupabaseAdmin();
  const [settings, categories, collections, products, orders, discounts, subCountRes] =
    await Promise.all([
      sbGetSettings(),
      sbListCategories(false),
      sbListCollections(),
      sbListProducts(false),
      sbListOrders(),
      sbListDiscounts(),
      sb.from('newsletter_subscribers').select('*', { count: 'exact', head: true }),
    ]);

  return {
    settings,
    categories,
    collections,
    products,
    orders,
    discounts,
    subscriberCount: subCountRes.count || 0,
    totpEnabled: false,
  };
}

export async function sbGetBackupJson() {
  const sb = getSupabaseAdmin();
  const [settings, categories, collections, products, discounts, orders, subsRes] =
    await Promise.all([
      sbGetSettings(),
      sbListCategories(false),
      sbListCollections(),
      sbListProducts(false),
      sbListDiscounts(),
      sbListOrders(),
      sb.from('newsletter_subscribers').select('email, language, created_at'),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    source: 'supabase',
    settings,
    categories,
    collections,
    products,
    discounts,
    orders,
    subscribers: subsRes.data || [],
  };
}

export async function sbCreateProduct(input: {
  slug: string;
  title: string;
  subtitle: string;
  artist: string;
  yearLabel: string;
  categoryId: number;
  collectionId: number | null;
  description: string;
  editorialNote: string;
  paperSpec: string;
  priceMad: number;
  compareAtMad: number | null;
  sizes: ProductSize[];
  images: string[];
  mockupStyle: 'walnut' | 'oak' | 'charcoal';
  stockCount: number;
  availability: Product['availability'];
  isFeatured: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isSpotlight: boolean;
  isPublished: boolean;
}): Promise<Product> {
  const sb = getSupabaseAdmin();
  const now = new Date().toISOString();
  const { data, error } = await sb
    .from('products')
    .insert({
      slug: input.slug,
      title: input.title,
      subtitle: input.subtitle,
      artist: input.artist,
      year_label: input.yearLabel,
      category_id: input.categoryId,
      collection_id: input.collectionId,
      description: input.description,
      editorial_note: input.editorialNote,
      paper_spec: input.paperSpec,
      price_mad: input.priceMad,
      compare_at_mad: input.compareAtMad,
      sizes_json: input.sizes,
      images_json: input.images,
      mockup_style: input.mockupStyle,
      stock_count: input.stockCount,
      availability: input.availability,
      is_featured: input.isFeatured,
      is_new_arrival: input.isNewArrival,
      is_best_seller: input.isBestSeller,
      is_spotlight: input.isSpotlight,
      is_published: input.isPublished,
      created_at: now,
      updated_at: now,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapProduct(data as Record<string, unknown>);
}

export async function sbUpdateProduct(id: number, patch: Record<string, unknown>): Promise<Product> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from('products')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return mapProduct(data as Record<string, unknown>);
}

export async function sbDeleteProduct(id: number): Promise<boolean> {
  const sb = getSupabaseAdmin();
  const { error, count } = await sb
    .from('products')
    .delete({ count: 'exact' })
    .eq('id', id);
  if (error) throw new Error(error.message);
  return (count || 0) > 0;
}

export async function sbCreateCategory(input: {
  slug: string;
  indexCode: string;
  nameEn: string;
  nameFr: string;
  nameAr: string;
  descriptionEn: string;
  descriptionFr: string;
  descriptionAr: string;
  sortOrder: number;
}): Promise<number> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from('categories')
    .insert({
      slug: input.slug,
      index_code: input.indexCode,
      name_en: input.nameEn,
      name_fr: input.nameFr,
      name_ar: input.nameAr,
      description_en: input.descriptionEn,
      description_fr: input.descriptionFr,
      description_ar: input.descriptionAr,
      sort_order: input.sortOrder,
      is_active: true,
      created_at: new Date().toISOString(),
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  return Number(data.id);
}

export async function sbUpdateCategory(id: number, patch: Record<string, unknown>): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from('categories').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function sbDeleteCategory(id: number): Promise<{ blockedCount: number }> {
  const sb = getSupabaseAdmin();
  const { count, error: countErr } = await sb
    .from('products')
    .select('*', { count: 'exact', head: true })
    .eq('category_id', id);
  if (countErr) throw new Error(countErr.message);
  if ((count || 0) > 0) return { blockedCount: count || 0 };
  const { error } = await sb.from('categories').delete().eq('id', id);
  if (error) throw new Error(error.message);
  return { blockedCount: 0 };
}

export async function sbCreateCollection(input: {
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  isFeatured: boolean;
  sortOrder: number;
}): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from('collections').insert({
    slug: input.slug,
    title: input.title,
    subtitle: input.subtitle,
    description: input.description,
    is_featured: input.isFeatured,
    sort_order: input.sortOrder,
  });
  if (error) throw new Error(error.message);
}

export async function sbUpdateCollection(id: number, patch: Record<string, unknown>): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from('collections').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function sbDeleteCollection(id: number): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from('collections').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function sbUpdateOrderStatus(id: number, status: OrderStatus): Promise<boolean> {
  const sb = getSupabaseAdmin();
  const { error, count } = await sb
    .from('orders')
    .update({ status }, { count: 'exact' })
    .eq('id', id);
  if (error) throw new Error(error.message);
  return (count || 0) > 0;
}

export async function sbCreateDiscount(input: {
  code: string;
  type: 'percent' | 'fixed';
  value: number;
  minOrderMad: number;
  expiresAt: string | null;
}): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from('discounts').insert({
    code: input.code,
    type: input.type,
    value: input.value,
    min_order_mad: input.minOrderMad,
    is_active: true,
    expires_at: input.expiresAt,
    usage_count: 0,
  });
  if (error) throw new Error(error.message);
}

export async function sbUpdateDiscount(id: number, patch: Record<string, unknown>): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from('discounts').update(patch).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function sbDeleteDiscount(id: number): Promise<void> {
  const sb = getSupabaseAdmin();
  const { error } = await sb.from('discounts').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

