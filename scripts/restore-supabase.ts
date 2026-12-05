import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { getStorageBucket, getSupabaseAdmin, isSupabaseConfigured } from '../src/server/supabase.ts';

function detectMimeByExt(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
}

function collectFilesRecursive(dir: string, base = ''): Array<{ rel: string; full: string }> {
  if (!fs.existsSync(dir)) return [];
  const results: Array<{ rel: string; full: string }> = [];
  for (const entry of fs.readdirSync(dir)) {
    const full = path.join(dir, entry);
    const rel = base ? `${base}/${entry}` : entry;
    if (fs.statSync(full).isDirectory()) {
      results.push(...collectFilesRecursive(full, rel));
    } else {
      results.push({ rel, full });
    }
  }
  return results;
}

async function main() {
  if (!isSupabaseConfigured()) {
    console.error(
      'Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY in environment.'
    );
    process.exit(1);
  }

  const targetArg = process.argv[2];
  if (!targetArg) {
    console.error('Usage: npx tsx scripts/restore-supabase.ts <path-to-backup-folder>');
    process.exit(1);
  }

  const backupDir = path.resolve(process.cwd(), targetArg);
  const dbJsonPath = path.join(backupDir, 'database.json');
  if (!fs.existsSync(dbJsonPath)) {
    console.error(`Backup file not found: ${dbJsonPath}`);
    process.exit(1);
  }

  const sb = getSupabaseAdmin();
  const bucket = getStorageBucket();
  const raw = JSON.parse(fs.readFileSync(dbJsonPath, 'utf8'));
  const tables = raw.tables || {};

  // 1. Restore images into Supabase Storage
  const imagesDir = path.join(backupDir, 'images');
  const imageFiles = collectFilesRecursive(imagesDir);
  for (const file of imageFiles) {
    const buffer = fs.readFileSync(file.full);
    const objectPath = file.rel.replace(/\\/g, '/');
    const { error } = await sb.storage.from(bucket).upload(objectPath, buffer, {
      contentType: detectMimeByExt(file.rel),
      upsert: true,
    });
    if (error) {
      throw new Error(`Failed restoring storage object ${objectPath}: ${error.message}`);
    }
  }

  // 2. Restore tables in dependency order
  if (Array.isArray(tables.store_settings) && tables.store_settings.length > 0) {
    const { error } = await sb.from('store_settings').upsert(tables.store_settings, { onConflict: 'id' });
    if (error) throw new Error(`store_settings restore failed: ${error.message}`);
  }
  if (Array.isArray(tables.categories) && tables.categories.length > 0) {
    const { error } = await sb.from('categories').upsert(tables.categories, { onConflict: 'id' });
    if (error) throw new Error(`categories restore failed: ${error.message}`);
  }
  if (Array.isArray(tables.collections) && tables.collections.length > 0) {
    const { error } = await sb.from('collections').upsert(tables.collections, { onConflict: 'id' });
    if (error) throw new Error(`collections restore failed: ${error.message}`);
  }
  if (Array.isArray(tables.products) && tables.products.length > 0) {
    const { error } = await sb.from('products').upsert(tables.products, { onConflict: 'id' });
    if (error) throw new Error(`products restore failed: ${error.message}`);
  }
  if (Array.isArray(tables.discounts) && tables.discounts.length > 0) {
    const { error } = await sb.from('discounts').upsert(tables.discounts, { onConflict: 'id' });
    if (error) throw new Error(`discounts restore failed: ${error.message}`);
  }
  if (Array.isArray(tables.orders) && tables.orders.length > 0) {
    const { error } = await sb.from('orders').upsert(tables.orders, { onConflict: 'id' });
    if (error) throw new Error(`orders restore failed: ${error.message}`);
  }
  if (Array.isArray(tables.order_items) && tables.order_items.length > 0) {
    const { error } = await sb.from('order_items').upsert(tables.order_items, { onConflict: 'id' });
    if (error) throw new Error(`order_items restore failed: ${error.message}`);
  }
  if (Array.isArray(tables.newsletter_subscribers) && tables.newsletter_subscribers.length > 0) {
    const { error } = await sb
      .from('newsletter_subscribers')
      .upsert(tables.newsletter_subscribers, { onConflict: 'email' });
    if (error) throw new Error(`newsletter_subscribers restore failed: ${error.message}`);
  }

  await sb.rpc('sync_identity_sequences');

  console.log(`Restored Supabase data from ${backupDir} (${imageFiles.length} storage image(s)).`);
}

main().catch((err) => {
  console.error('Supabase restore failed:', err);
  process.exit(1);
});
