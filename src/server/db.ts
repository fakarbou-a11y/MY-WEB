import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  Category,
  Collection,
  DiscountCode,
  OrderItem,
  OrderRecord,
  Product,
  ProductSize,
  StoreSettings,
} from '../types.ts';

const DATA_DIR = process.env.REEL_RELIC_DATA_DIR
  ? path.resolve(process.env.REEL_RELIC_DATA_DIR)
  : path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
export const DB_PATH = path.resolve(DATA_DIR, 'reel_and_relic.sqlite');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA foreign_keys = ON;');

export const DEFAULT_SETTINGS: StoreSettings = {
  brandName: 'Reel & Relic',
  tagline: 'Art has no boundaries.',
  secondaryTagline: 'For the things that inspire us.',
  announcementText: 'Cash on Delivery across Morocco · Free shipping on orders over 750 MAD',
  heroHeadline: 'Art has no boundaries.',
  heroSubtitle: 'Discover a curated world of images, ideas and objects inspired by creativity.',
  heroCta: 'Explore the Collection',
  heroImage: '/src/assets/images/hero_gallery_atelier_1796421356563.jpg',
  spotlightProductId: 1,
  aboutHeadline: 'An independent cultural gallery printed for living walls.',
  aboutBody:
    'Reel & Relic brings together cinema-inspired studies, acoustic graphics, literary editions, and tactile visual experiments. Every print is produced on museum-grade cotton rag paper with archival pigments in small numbered runs—bridging classic analog cinema culture with contemporary Moroccan and Mediterranean craft.',
  aboutQuote:
    'A great frame holds more than ink and paper; it preserves the quiet moment a film, a song, or a verse first moved you.',
  newsletterHeadline: 'Receive gallery dispatches & edition releases',
  newsletterSubtitle:
    'Seasonal print drops, curatorial essays, and private studio notes delivered twice a month.',
  contactEmail: 'atelier@reelandrelic.ma',
  contactPhone: '+212 522 00 00 00',
  studioCity: 'Casablanca & Marrakech, Morocco',
  currencyLabel: 'MAD',
  defaultDeliveryFeeMad: 45,
  freeDeliveryThresholdMad: 750,
  cityShippingFees: [
    { city: 'Casablanca', feeMad: 30 },
    { city: 'Rabat', feeMad: 35 },
    { city: 'Marrakech', feeMad: 40 },
    { city: 'Tangier', feeMad: 45 },
    { city: 'Fès', feeMad: 45 },
    { city: 'Agadir', feeMad: 50 },
    { city: 'Essaouira', feeMad: 45 },
    { city: 'Meknès', feeMad: 45 },
    { city: 'Oujda', feeMad: 55 },
    { city: 'Kenitra', feeMad: 40 },
    { city: 'Tetouan', feeMad: 50 },
  ],
  palette: {
    warmIvory: '#F1E8D7',
    burgundy: '#722F35',
    charcoal: '#29251F',
    ochre: '#B88A55',
    mutedSage: '#879078',
  },
};

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS store_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      data_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      index_code TEXT NOT NULL,
      name_en TEXT NOT NULL,
      name_fr TEXT NOT NULL,
      name_ar TEXT NOT NULL,
      description_en TEXT NOT NULL,
      description_fr TEXT NOT NULL,
      description_ar TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS collections (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      description TEXT NOT NULL,
      is_featured INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      subtitle TEXT NOT NULL,
      artist TEXT NOT NULL,
      year_label TEXT NOT NULL,
      category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
      collection_id INTEGER REFERENCES collections(id) ON DELETE SET NULL,
      description TEXT NOT NULL,
      editorial_note TEXT NOT NULL,
      paper_spec TEXT NOT NULL,
      price_mad INTEGER NOT NULL,
      compare_at_mad INTEGER,
      sizes_json TEXT NOT NULL,
      images_json TEXT NOT NULL,
      mockup_style TEXT NOT NULL DEFAULT 'walnut',
      stock_count INTEGER NOT NULL DEFAULT 10,
      availability TEXT NOT NULL DEFAULT 'in_stock',
      is_featured INTEGER NOT NULL DEFAULT 0,
      is_new_arrival INTEGER NOT NULL DEFAULT 0,
      is_best_seller INTEGER NOT NULL DEFAULT 0,
      is_spotlight INTEGER NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS discounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL CHECK (type IN ('percent', 'fixed')),
      value INTEGER NOT NULL,
      min_order_mad INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT,
      usage_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_number TEXT NOT NULL UNIQUE,
      idempotency_key TEXT UNIQUE,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      city TEXT NOT NULL,
      address TEXT NOT NULL,
      delivery_notes TEXT NOT NULL DEFAULT '',
      items_json TEXT NOT NULL,
      subtotal_mad INTEGER NOT NULL,
      discount_code TEXT,
      discount_mad INTEGER NOT NULL DEFAULT 0,
      delivery_fee_mad INTEGER NOT NULL,
      total_mad INTEGER NOT NULL,
      payment_method TEXT NOT NULL DEFAULT 'COD',
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS newsletter_subscribers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      language TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_sequences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_auth (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      password_hash TEXT NOT NULL,
      totp_secret TEXT,
      totp_enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const orderCols = db.prepare('PRAGMA table_info(orders)').all() as Array<{ name: string }>;
  if (!orderCols.some((c) => c.name === 'idempotency_key')) {
    db.exec('ALTER TABLE orders ADD COLUMN idempotency_key TEXT;');
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency ON orders(idempotency_key);');
  }

  seedInitialData();
}

function seedInitialData(): void {
  const now = new Date().toISOString();

  const existingSettings = db.prepare('SELECT id FROM store_settings WHERE id = 1').get();
  if (!existingSettings) {
    db.prepare('INSERT INTO store_settings (id, data_json, updated_at) VALUES (1, ?, ?)').run(
      JSON.stringify(DEFAULT_SETTINGS),
      now
    );
  }

  const catCount = db.prepare('SELECT COUNT(*) as cnt FROM categories').get() as { cnt: number };
  if (catCount.cnt === 0) {
    const insertCat = db.prepare(`
      INSERT INTO categories (
        slug, index_code, name_en, name_fr, name_ar,
        description_en, description_fr, description_ar, sort_order, is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);

    const seedCategories = [
      [
        'cinema',
        '01',
        'Cinema',
        'Cinéma',
        'السينما',
        'Film-inspired artwork, geometric projection studies, and analog cinema storytelling.',
        'Œuvres inspirées du septième art, études de projection et récits argentiques.',
        'أعمال مستوحاة من السينما، دراسات الإسقاط الضوئي والسرد البصري الكلاسيكي.',
        1,
      ],
      [
        'music',
        '02',
        'Music',
        'Musique',
        'الموسيقى',
        'Original acoustic screenprints, vinyl geometry, and harmonic visual rhythms.',
        'Sérigraphies acoustiques originales, géométrie vinyle et rythmes harmoniques.',
        'مطبوعات موسيقية أصلية، هندسة الأسطوانات والإيقاعات البصرية.',
        2,
      ],
      [
        'literature',
        '03',
        'Literature',
        'Littérature',
        'الأدب',
        'Poetic ink studies, marginalia, book-inspired illustrations, and typographic folios.',
        'Études à l’encre poétiques, illustrations littéraires et folios typographiques.',
        'رسومات أدبية بالحبر، هوامش شعرية وتكوينات طباعية مستوحاة من الكتب.',
        3,
      ],
      [
        'visual-arts',
        '04',
        'Visual Arts',
        'Arts Visuels',
        'الفنون البصرية',
        'Gouache still lifes, charcoal drawings, architectural studies, and fine paintings.',
        'Natures mortes à la gouache, fusains, études architecturales et peintures.',
        'لوحات الطبيعة الصامتة، رسومات الفحم، الدراسات المعمارية والفنون التشكيلية.',
        4,
      ],
      [
        'objects-experiments',
        '05',
        'Objects & Experiments',
        'Objets & Expériences',
        'أعمال تجريبية',
        'Analog paper collages, 35mm sprocket compositions, and experimental Swiss-grid editions.',
        'Collages analogiques, compositions 35mm et éditions graphiques expérimentales.',
        'كولاج ورقي تجريبي، شرائط 35 ملم وتكوينات بصرية حرة.',
        5,
      ],
    ];

    for (const c of seedCategories) {
      insertCat.run(...c, now);
    }
  }

  const colCount = db.prepare('SELECT COUNT(*) as cnt FROM collections').get() as { cnt: number };
  if (colCount.cnt === 0) {
    const insertCol = db.prepare(`
      INSERT INTO collections (slug, title, subtitle, description, is_featured, sort_order)
      VALUES (?, ?, ?, ?, 1, ?)
    `);
    insertCol.run(
      'chiaroscuro-and-sound',
      'Chiaroscuro & Sound',
      'Archive Folio I',
      'Original works exploring light beams, projection halls, and analog acoustics.',
      1
    );
    insertCol.run(
      'mediterranean-paper',
      'Mediterranean Paper Studies',
      'Archive Folio II',
      'Warm pigment studies rooted in North African architecture, olive groves, and deckled rag paper.',
      2
    );
    insertCol.run(
      'studio-experiments',
      'The Cutting Room',
      'Archive Folio III',
      'Torn paper collages, 35mm contact motifs, and typographic experiments.',
      3
    );
  }

  const prodCount = db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number };
  if (prodCount.cnt === 0) {
    const cats = db.prepare('SELECT id, slug FROM categories').all() as Array<{
      id: number;
      slug: string;
    }>;
    const cols = db.prepare('SELECT id, slug FROM collections').all() as Array<{
      id: number;
      slug: string;
    }>;
    const catMap = Object.fromEntries(cats.map((c) => [c.slug, c.id]));
    const colMap = Object.fromEntries(cols.map((c) => [c.slug, c.id]));

    const insertProd = db.prepare(`
      INSERT INTO products (
        slug, title, subtitle, artist, year_label, category_id, collection_id,
        description, editorial_note, paper_spec, price_mad, compare_at_mad,
        sizes_json, images_json, mockup_style, stock_count, availability,
        is_featured, is_new_arrival, is_best_seller, is_spotlight, is_published,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    const defaultSizes = (baseDelta = 140): ProductSize[] => [
      { label: 'A3 Gallery', dimensions: '30 × 40 cm', priceDeltaMad: 0, stock: 18 },
      { label: '50 × 70 cm', dimensions: '50 × 70 cm', priceDeltaMad: baseDelta, stock: 12 },
      { label: '70 × 100 cm', dimensions: '70 × 100 cm', priceDeltaMad: baseDelta * 2 + 40, stock: 6 },
    ];

    const seedProducts = [
      {
        slug: 'salon-de-projection-iv',
        title: 'Salon de Projection IV',
        subtitle: 'Architectural Light Study',
        artist: 'Nadia Benali',
        year_label: '2026 · Edition of 100',
        cat: 'cinema',
        col: 'chiaroscuro-and-sound',
        desc: 'A geometric meditation on the final minute before the reel starts: warm ochre projector light cutting across deep burgundy balcony velvet and midnight shadows.',
        note: 'Inspired by historic single-screen neighborhood cinemas in Casablanca and Tangier, where afternoon light met tungsten projection beams.',
        paper: '310gsm Hahnemühle Photo Rag · Archival 12-color pigment ink · Embossed atelier stamp',
        price: 380,
        compare: null,
        sizes: defaultSizes(150),
        images: ['/src/assets/images/art_cinema_projection_1796421356922.jpg'],
        mockup: 'walnut',
        stock: 24,
        avail: 'in_stock',
        feat: 1,
        newArr: 1,
        best: 1,
        spot: 1,
      },
      {
        slug: 'harmonic-grooves-op-2',
        title: 'Harmonic Grooves Op. 2',
        subtitle: 'Acoustic Screenprint Study',
        artist: 'Youssef El Amrani',
        year_label: '2026 · Edition of 75',
        cat: 'music',
        col: 'chiaroscuro-and-sound',
        desc: 'Concentric 33rpm vinyl grooves intersect with the sweeping silhouette of vintage brass horns in layered ochre, burgundy, and dense carbon ink.',
        note: 'Created after listening sessions in an analog record archive—translating brass resonance and needle cadence into pure flat color planes.',
        paper: '300gsm Somerset Velvet Cotton · Matte archival giclée & screen finish',
        price: 420,
        compare: 490,
        sizes: defaultSizes(160),
        images: ['/src/assets/images/art_music_resonance_1796421357458.jpg'],
        mockup: 'walnut',
        stock: 15,
        avail: 'limited',
        feat: 1,
        newArr: 1,
        best: 1,
        spot: 0,
      },
      {
        slug: 'archway-of-quiet-hours',
        title: 'Archway of Quiet Hours',
        subtitle: 'Literary Ink & Moonrise',
        artist: 'Salma Chraïbi',
        year_label: '2026 · Open Archival Run',
        cat: 'literature',
        col: 'mediterranean-paper',
        desc: 'A hand-drawn stone arch opens onto a twilight desert horizon beneath a crescent moon, rendered in fine charcoal linework and muted sage washes.',
        note: 'Conceived as a visual frontispiece for nocturnal poetry journals and Mediterranean travel notebooks.',
        paper: '315gsm Deckled Ivory Rag · Acid-free museum backing',
        price: 340,
        compare: null,
        sizes: defaultSizes(130),
        images: ['/src/assets/images/art_literature_solitude_1796421359038.jpg'],
        mockup: 'oak',
        stock: 28,
        avail: 'in_stock',
        feat: 1,
        newArr: 1,
        best: 0,
        spot: 0,
      },
      {
        slug: 'pomegranate-and-amphora',
        title: 'Pomegranate & Terracotta Study',
        subtitle: 'Gouache Still Life',
        artist: 'Karim Tazi',
        year_label: '2025 · Numbered Print',
        cat: 'visual-arts',
        col: 'mediterranean-paper',
        desc: 'Sun-warmed terracotta clay, ruby pomegranate seeds, and wild olive branches resting in late afternoon ochre shadow on limestone.',
        note: 'Painted first in gouache and raw charcoal in Marrakech, then digitized at 1200 DPI to preserve every brushstroke and paper fiber.',
        paper: '310gsm textured cotton rag · Fade-resistant archival pigments (100+ years)',
        price: 410,
        compare: null,
        sizes: defaultSizes(150),
        images: ['/src/assets/images/art_visual_still_life_1796421360163.jpg'],
        mockup: 'oak',
        stock: 19,
        avail: 'in_stock',
        feat: 1,
        newArr: 0,
        best: 1,
        spot: 0,
      },
      {
        slug: 'sprocket-montage-no-7',
        title: 'Sprocket Montage No. 7',
        subtitle: 'Analog Paper & 35mm Collage',
        artist: 'Reel & Relic Studio',
        year_label: '2026 · Edition of 50',
        cat: 'objects-experiments',
        col: 'studio-experiments',
        desc: 'Torn archival papers in charcoal, burgundy, sage, and ochre layered across raw 35mm film perforations and drafted architectural grid lines.',
        note: 'Assembled physically on a light table from darkroom trimmings and dyed Japanese washi fragments before archival editioning.',
        paper: '320gsm Baryta & Cotton Blend · Hand-numbered in pencil on verso',
        price: 450,
        compare: 520,
        sizes: defaultSizes(170),
        images: ['/src/assets/images/art_objects_collage_1796421358904.jpg'],
        mockup: 'charcoal',
        stock: 9,
        avail: 'limited',
        feat: 1,
        newArr: 1,
        best: 0,
        spot: 0,
      },
      {
        slug: 'nocturne-35mm-study',
        title: 'Nocturne 35mm',
        subtitle: 'Archival Study IV',
        artist: 'Reel & Relic Studio',
        year_label: '2026 · Open Edition',
        cat: 'cinema',
        col: 'chiaroscuro-and-sound',
        desc: 'Minimalist nocturnal composition pairing film-gate perforations with geometric ochre beam and burgundy solar disc.',
        note: 'Part of our foundational Swiss-grid film study series celebrating analog projection mechanics.',
        paper: '300gsm Warm Ivory Archival Matte · Crisp vector-grade pigment press',
        price: 290,
        compare: null,
        sizes: defaultSizes(120),
        images: ['/artworks/nocturne_35mm.svg'],
        mockup: 'charcoal',
        stock: 30,
        avail: 'in_stock',
        feat: 0,
        newArr: 1,
        best: 1,
        spot: 0,
      },
      {
        slug: 'atlantic-archway-monograph',
        title: 'Atlantic Archway',
        subtitle: 'Architectural Monograph II',
        artist: 'Nadia Benali',
        year_label: '2025 · Archival Edition',
        cat: 'visual-arts',
        col: 'mediterranean-paper',
        desc: 'Modernist North African curves meet warm ochre sun geometry and muted sage planes in clean architectural balance.',
        note: 'A tribute to mid-century Casablanca modernist facades and coastal Atlantic light.',
        paper: '300gsm Hahnemühle Matte Fibre · Museum-grade archival ink',
        price: 320,
        compare: null,
        sizes: defaultSizes(130),
        images: ['/artworks/casablanca_monolith.svg'],
        mockup: 'oak',
        stock: 22,
        avail: 'in_stock',
        feat: 0,
        newArr: 0,
        best: 1,
        spot: 0,
      },
      {
        slug: 'sonata-in-ink-folio',
        title: 'Sonata in Ink',
        subtitle: 'Cahiers de Poésie & Son',
        artist: 'Salma Chraïbi',
        year_label: '2026 · Limited Folio',
        cat: 'literature',
        col: 'studio-experiments',
        desc: 'Typographic intersection of italic serif headings, rhythmic acoustic spheres, and fine editorial grid rules.',
        note: 'Bridging literary broadsheets with chamber music graphic notation.',
        paper: '310gsm Warm Cotton Rag · Archival pigment print',
        price: 310,
        compare: 360,
        sizes: defaultSizes(120),
        images: ['/artworks/typographic_sonata.svg'],
        mockup: 'walnut',
        stock: 14,
        avail: 'in_stock',
        feat: 0,
        newArr: 1,
        best: 0,
        spot: 0,
      },
    ];

    for (const p of seedProducts) {
      insertProd.run(
        p.slug,
        p.title,
        p.subtitle,
        p.artist,
        p.year_label,
        catMap[p.cat],
        colMap[p.col] ?? null,
        p.desc,
        p.note,
        p.paper,
        p.price,
        p.compare,
        JSON.stringify(p.sizes),
        JSON.stringify(p.images),
        p.mockup,
        p.stock,
        p.avail,
        p.feat,
        p.newArr,
        p.best,
        p.spot,
        now,
        now
      );
    }
  }

  const discCount = db.prepare('SELECT COUNT(*) as cnt FROM discounts').get() as { cnt: number };
  if (discCount.cnt === 0) {
    db.prepare(`
      INSERT INTO discounts (code, type, value, min_order_mad, is_active, expires_at, usage_count)
      VALUES (?, ?, ?, ?, 1, NULL, 0)
    `).run('ATELIER10', 'percent', 10, 400);
  }
}

export function getSettings(): StoreSettings {
  const row = db.prepare('SELECT data_json FROM store_settings WHERE id = 1').get() as
    | { data_json: string }
    | undefined;
  if (!row) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(row.data_json);
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      palette: { ...DEFAULT_SETTINGS.palette, ...(parsed.palette || {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: StoreSettings): StoreSettings {
  const merged: StoreSettings = {
    ...DEFAULT_SETTINGS,
    ...settings,
    palette: { ...DEFAULT_SETTINGS.palette, ...(settings.palette || {}) },
  };
  db.prepare('UPDATE store_settings SET data_json = ?, updated_at = ? WHERE id = 1').run(
    JSON.stringify(merged),
    new Date().toISOString()
  );
  return merged;
}

export function listCategories(onlyActive = false): Category[] {
  const sql = onlyActive
    ? 'SELECT * FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    : 'SELECT * FROM categories ORDER BY sort_order ASC, id ASC';
  const rows = db.prepare(sql).all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    slug: String(r.slug),
    indexCode: String(r.index_code),
    nameEn: String(r.name_en),
    nameFr: String(r.name_fr),
    nameAr: String(r.name_ar),
    descriptionEn: String(r.description_en),
    descriptionFr: String(r.description_fr),
    descriptionAr: String(r.description_ar),
    sortOrder: Number(r.sort_order),
    isActive: Boolean(r.is_active),
  }));
}

export function listCollections(): Collection[] {
  const rows = db
    .prepare('SELECT * FROM collections ORDER BY sort_order ASC, id ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    id: Number(r.id),
    slug: String(r.slug),
    title: String(r.title),
    subtitle: String(r.subtitle),
    description: String(r.description),
    isFeatured: Boolean(r.is_featured),
    sortOrder: Number(r.sort_order),
  }));
}

function mapProductRow(r: Record<string, unknown>): Product {
  let sizes: ProductSize[] = [];
  let images: string[] = [];
  try {
    sizes = JSON.parse(String(r.sizes_json || '[]'));
  } catch {
    sizes = [];
  }
  try {
    images = JSON.parse(String(r.images_json || '[]'));
  } catch {
    images = [];
  }
  return {
    id: Number(r.id),
    slug: String(r.slug),
    title: String(r.title),
    subtitle: String(r.subtitle),
    artist: String(r.artist),
    yearLabel: String(r.year_label),
    categoryId: Number(r.category_id),
    collectionId: r.collection_id === null ? null : Number(r.collection_id),
    description: String(r.description),
    editorialNote: String(r.editorial_note),
    paperSpec: String(r.paper_spec),
    priceMad: Number(r.price_mad),
    compareAtMad: r.compare_at_mad === null ? null : Number(r.compare_at_mad),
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

export function listProducts(onlyPublished = true): Product[] {
  const sql = onlyPublished
    ? 'SELECT * FROM products WHERE is_published = 1 ORDER BY is_featured DESC, id DESC'
    : 'SELECT * FROM products ORDER BY id DESC';
  const rows = db.prepare(sql).all() as Array<Record<string, unknown>>;
  return rows.map(mapProductRow);
}

export function getProductById(id: number): Product | null {
  const row = db.prepare('SELECT * FROM products WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  return row ? mapProductRow(row) : null;
}

export function listDiscounts(): DiscountCode[] {
  const rows = db.prepare('SELECT * FROM discounts ORDER BY id DESC').all() as Array<
    Record<string, unknown>
  >;
  return rows.map((r) => ({
    id: Number(r.id),
    code: String(r.code),
    type: r.type === 'fixed' ? 'fixed' : 'percent',
    value: Number(r.value),
    minOrderMad: Number(r.min_order_mad),
    isActive: Boolean(r.is_active),
    expiresAt: r.expires_at ? String(r.expires_at) : null,
    usageCount: Number(r.usage_count),
  }));
}

export function listOrders(): OrderRecord[] {
  const rows = db.prepare('SELECT * FROM orders ORDER BY id DESC').all() as Array<
    Record<string, unknown>
  >;
  return rows.map((r) => {
    let items: OrderItem[] = [];
    try {
      items = JSON.parse(String(r.items_json || '[]'));
    } catch {
      items = [];
    }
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
      status: (r.status as OrderRecord['status']) || 'pending',
      createdAt: String(r.created_at),
    };
  });
}
