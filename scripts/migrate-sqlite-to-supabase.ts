import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import {
  UPLOADS_DIR,
  db,
  getSettings,
  initDatabase,
  listCategories,
  listCollections,
  listDiscounts,
  listOrders,
  listProducts,
} from '../src/server/db.ts';
import { getStorageBucket, getSupabaseAdmin, isSupabaseConfigured } from '../src/server/supabase.ts';

function detectMimeByExt(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function rewriteImageUrl(url: string, urlMap: Map<string, string>): string {
  return urlMap.get(url) || url;
}

async function main() {
  if (!isSupabaseConfigured()) {
    console.error(
      'Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY in environment.'
    );
    process.exit(1);
  }

  initDatabase();
  const sb = getSupabaseAdmin();
  const bucket = getStorageBucket();

  // 1. Upload local /uploads/* artwork images non-destructively to Supabase Storage
  const uploadedMap = new Map<string, string>();
  if (fs.existsSync(UPLOADS_DIR)) {
    for (const file of fs.readdirSync(UPLOADS_DIR)) {
      const fullPath = path.join(UPLOADS_DIR, file);
      if (!fs.statSync(fullPath).isFile()) continue;
      const buffer = fs.readFileSync(fullPath);
      const objectPath = `migrated/${file}`;
      const { error } = await sb.storage.from(bucket).upload(objectPath, buffer, {
        contentType: detectMimeByExt(file),
        upsert: true,
      });
      if (error) {
        throw new Error(`Failed uploading ${file}: ${error.message}`);
      }
      const { data } = sb.storage.from(bucket).getPublicUrl(objectPath);
      uploadedMap.set(`/uploads/${file}`, data.publicUrl);
    }
  }

  // 2. Read existing SQLite records (original database stays untouched)
  const settings = getSettings();
  const categories = listCategories(false);
  const collections = listCollections();
  const products = listProducts(false);
  const discounts = listDiscounts();
  const orders = listOrders();
  const subscribers = db
    .prepare('SELECT email, language, created_at FROM newsletter_subscribers')
    .all() as Array<{ email: string; language: string; created_at: string }>;

  const updatedSettings = {
    ...settings,
    heroImage: rewriteImageUrl(settings.heroImage, uploadedMap),
  };

  // 3. Upsert into PostgreSQL in foreign-key order
  const { error: settingsErr } = await sb.from('store_settings').upsert({
    id: 1,
    data_json: updatedSettings,
    updated_at: new Date().toISOString(),
  });
  if (settingsErr) throw new Error(`store_settings migration failed: ${settingsErr.message}`);

  if (categories.length > 0) {
    const { error } = await sb.from('categories').upsert(
      categories.map((c) => ({
        id: c.id,
        slug: c.slug,
        index_code: c.indexCode,
        name_en: c.nameEn,
        name_fr: c.nameFr,
        name_ar: c.nameAr,
        description_en: c.descriptionEn,
        description_fr: c.descriptionFr,
        description_ar: c.descriptionAr,
        sort_order: c.sortOrder,
        is_active: c.isActive,
      })),
      { onConflict: 'id' }
    );
    if (error) throw new Error(`categories migration failed: ${error.message}`);
  }

  if (collections.length > 0) {
    const { error } = await sb.from('collections').upsert(
      collections.map((c) => ({
        id: c.id,
        slug: c.slug,
        title: c.title,
        subtitle: c.subtitle,
        description: c.description,
        is_featured: c.isFeatured,
        sort_order: c.sortOrder,
      })),
      { onConflict: 'id' }
    );
    if (error) throw new Error(`collections migration failed: ${error.message}`);
  }

  if (products.length > 0) {
    const { error } = await sb.from('products').upsert(
      products.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        subtitle: p.subtitle,
        artist: p.artist,
        year_label: p.yearLabel,
        category_id: p.categoryId,
        collection_id: p.collectionId,
        description: p.description,
        editorial_note: p.editorialNote,
        paper_spec: p.paperSpec,
        price_mad: p.priceMad,
        compare_at_mad: p.compareAtMad,
        sizes_json: p.sizes,
        images_json: p.images.map((img) => rewriteImageUrl(img, uploadedMap)),
        mockup_style: p.mockupStyle,
        stock_count: p.stockCount,
        availability: p.availability,
        is_featured: p.isFeatured,
        is_new_arrival: p.isNewArrival,
        is_best_seller: p.isBestSeller,
        is_spotlight: p.isSpotlight,
        is_published: p.isPublished,
        created_at: p.createdAt,
        updated_at: p.updatedAt,
      })),
      { onConflict: 'id' }
    );
    if (error) throw new Error(`products migration failed: ${error.message}`);
  }

  if (discounts.length > 0) {
    const { error } = await sb.from('discounts').upsert(
      discounts.map((d) => ({
        id: d.id,
        code: d.code,
        type: d.type,
        value: d.value,
        min_order_mad: d.minOrderMad,
        is_active: d.isActive,
        expires_at: d.expiresAt,
        usage_count: d.usageCount,
      })),
      { onConflict: 'code' }
    );
    if (error) throw new Error(`discounts migration failed: ${error.message}`);
  }

  for (const order of orders) {
    const rewrittenItems = order.items.map((item) => ({
      ...item,
      image: rewriteImageUrl(item.image, uploadedMap),
    }));

    const { data: upsertedOrder, error: orderErr } = await sb
      .from('orders')
      .upsert(
        {
          id: order.id,
          order_number: order.orderNumber,
          customer_name: order.customerName,
          customer_phone: order.customerPhone,
          city: order.city,
          address: order.address,
          delivery_notes: order.deliveryNotes,
          items_json: rewrittenItems,
          subtotal_mad: order.subtotalMad,
          discount_code: order.discountCode,
          discount_mad: order.discountMad,
          delivery_fee_mad: order.deliveryFeeMad,
          total_mad: order.totalMad,
          payment_method: order.paymentMethod,
          status: order.status,
          created_at: order.createdAt,
        },
        { onConflict: 'order_number' }
      )
      .select('id')
      .single();

    if (orderErr) throw new Error(`order ${order.orderNumber} migration failed: ${orderErr.message}`);

    const targetOrderId = Number(upsertedOrder.id);
    const { count } = await sb
      .from('order_items')
      .select('*', { count: 'exact', head: true })
      .eq('order_id', targetOrderId);

    if ((count || 0) === 0 && rewrittenItems.length > 0) {
      const { error: itemErr } = await sb.from('order_items').insert(
        rewrittenItems.map((it) => ({
          order_id: targetOrderId,
          product_id: it.productId,
          title: it.title,
          size_label: it.sizeLabel,
          dimensions: it.dimensions,
          unit_price_mad: it.unitPriceMad,
          quantity: it.quantity,
          image: it.image,
        }))
      );
      if (itemErr) {
        throw new Error(`order_items for ${order.orderNumber} failed: ${itemErr.message}`);
      }
    }
  }

  if (subscribers.length > 0) {
    const { error } = await sb.from('newsletter_subscribers').upsert(
      subscribers.map((s) => ({
        email: s.email,
        language: s.language,
        created_at: s.created_at,
      })),
      { onConflict: 'email' }
    );
    if (error) throw new Error(`newsletter_subscribers migration failed: ${error.message}`);
  }

  await sb.rpc('sync_identity_sequences');

  console.log('Non-destructive SQLite -> Supabase migration complete.');
  console.log(
    `Migrated: ${uploadedMap.size} image(s), ${categories.length} categories, ${collections.length} collections, ${products.length} products, ${discounts.length} discounts, ${orders.length} orders, ${subscribers.length} subscribers.`
  );
  console.log('Original local SQLite database and data/uploads/ were preserved untouched.');
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
