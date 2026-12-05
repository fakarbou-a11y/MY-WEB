import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { getStorageBucket, getSupabaseAdmin, isSupabaseConfigured } from '../src/server/supabase.ts';

async function listBucketFiles(
  prefix = ''
): Promise<string[]> {
  const sb = getSupabaseAdmin();
  const bucket = getStorageBucket();
  const { data, error } = await sb.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error) throw new Error(`Storage list error (${prefix}): ${error.message}`);

  const paths: string[] = [];
  for (const item of data || []) {
    const full = prefix ? `${prefix}/${item.name}` : item.name;
    if (item.id === null) {
      const nested = await listBucketFiles(full);
      paths.push(...nested);
    } else {
      paths.push(full);
    }
  }
  return paths;
}

async function main() {
  if (!isSupabaseConfigured()) {
    console.error(
      'Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY in environment.'
    );
    process.exit(1);
  }

  const sb = getSupabaseAdmin();
  const bucket = getStorageBucket();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const backupDir = path.resolve(process.cwd(), 'backups', `supabase-${stamp}`);
  const imagesDir = path.join(backupDir, 'images');
  fs.mkdirSync(imagesDir, { recursive: true });

  const [
    settingsRes,
    categoriesRes,
    collectionsRes,
    productsRes,
    discountsRes,
    ordersRes,
    orderItemsRes,
    subscribersRes,
    adminsRes,
  ] = await Promise.all([
    sb.from('store_settings').select('*'),
    sb.from('categories').select('*').order('id'),
    sb.from('collections').select('*').order('id'),
    sb.from('products').select('*').order('id'),
    sb.from('discounts').select('*').order('id'),
    sb.from('orders').select('*').order('id'),
    sb.from('order_items').select('*').order('id'),
    sb.from('newsletter_subscribers').select('*').order('id'),
    sb.from('admin_users').select('user_id, email, role, created_at'),
  ]);

  const errors = [
    settingsRes.error,
    categoriesRes.error,
    collectionsRes.error,
    productsRes.error,
    discountsRes.error,
    ordersRes.error,
    orderItemsRes.error,
    subscribersRes.error,
    adminsRes.error,
  ].filter(Boolean);

  if (errors.length > 0) {
    throw new Error(errors.map((e) => e!.message).join('; '));
  }

  const databasePayload = {
    exportedAt: new Date().toISOString(),
    source: 'supabase',
    bucket,
    tables: {
      store_settings: settingsRes.data || [],
      categories: categoriesRes.data || [],
      collections: collectionsRes.data || [],
      products: productsRes.data || [],
      discounts: discountsRes.data || [],
      orders: ordersRes.data || [],
      order_items: orderItemsRes.data || [],
      newsletter_subscribers: subscribersRes.data || [],
      admin_users: adminsRes.data || [],
    },
  };

  fs.writeFileSync(
    path.join(backupDir, 'database.json'),
    JSON.stringify(databasePayload, null, 2),
    'utf8'
  );

  const objectPaths = await listBucketFiles('');
  let downloadedImages = 0;
  for (const objectPath of objectPaths) {
    const { data, error } = await sb.storage.from(bucket).download(objectPath);
    if (error || !data) {
      throw new Error(`Failed downloading ${objectPath}: ${error?.message || 'empty payload'}`);
    }
    const targetFile = path.join(imagesDir, objectPath);
    fs.mkdirSync(path.dirname(targetFile), { recursive: true });
    const arrayBuffer = await data.arrayBuffer();
    fs.writeFileSync(targetFile, Buffer.from(arrayBuffer));
    downloadedImages++;
  }

  console.log(`Supabase backup created at: ${backupDir}`);
  console.log(
    `Exported ${databasePayload.tables.products.length} products, ${databasePayload.tables.orders.length} orders, and ${downloadedImages} storage image(s).`
  );
}

main().catch((err) => {
  console.error('Supabase backup failed:', err);
  process.exit(1);
});
