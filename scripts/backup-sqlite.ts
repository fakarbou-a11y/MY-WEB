import fs from 'node:fs';
import path from 'node:path';
import {
  DB_PATH,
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

initDatabase();

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const backupDir = path.resolve(process.cwd(), 'backups', `pre-supabase-${stamp}`);
const imagesBackupDir = path.join(backupDir, 'uploads');

fs.mkdirSync(imagesBackupDir, { recursive: true });

if (fs.existsSync(DB_PATH)) {
  fs.copyFileSync(DB_PATH, path.join(backupDir, 'reel_and_relic.sqlite'));
}

let copiedUploads = 0;
if (fs.existsSync(UPLOADS_DIR)) {
  for (const entry of fs.readdirSync(UPLOADS_DIR)) {
    const src = path.join(UPLOADS_DIR, entry);
    const dest = path.join(imagesBackupDir, entry);
    if (fs.statSync(src).isFile()) {
      fs.copyFileSync(src, dest);
      copiedUploads++;
    }
  }
}

const exportPayload = {
  exportedAt: new Date().toISOString(),
  source: 'sqlite',
  settings: getSettings(),
  categories: listCategories(false),
  collections: listCollections(),
  products: listProducts(false),
  discounts: listDiscounts(),
  orders: listOrders(),
  newsletterSubscribers: db
    .prepare('SELECT email, language, created_at FROM newsletter_subscribers')
    .all(),
};

fs.writeFileSync(
  path.join(backupDir, 'export.json'),
  JSON.stringify(exportPayload, null, 2),
  'utf8'
);

console.log(`Non-destructive SQLite backup created at: ${backupDir}`);
console.log(
  `Backed up ${exportPayload.products.length} products, ${exportPayload.categories.length} categories, ${exportPayload.orders.length} orders, and ${copiedUploads} uploaded image(s).`
);
