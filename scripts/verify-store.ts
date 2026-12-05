import 'dotenv/config';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const EXTERNAL_BASE_URL = process.env.VERIFY_BASE_URL?.trim();
const TEST_PORT = Number(process.env.VERIFY_PORT || 3099);
const ORDER_NUMBER_REGEX = /^RR-\d{4}-\d{5}-[A-F0-9]{4}$/;

async function waitForServer(baseUrl: string, timeoutMs = 15000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/storefront`);
      if (res.ok) return;
    } catch {
      // retry until ready
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for server at ${baseUrl}`);
}

async function runTests(baseUrl: string, isolatedLocalMode: boolean) {
  console.log(`Running Reel & Relic verification suite against ${baseUrl}...`);
  const createdOrderNumbers: string[] = [];

  // 1. Storefront data loads cleanly
  const storefrontRes = await fetch(`${baseUrl}/api/storefront`);
  assert.equal(storefrontRes.status, 200, 'GET /api/storefront should return 200');
  const storefront = (await storefrontRes.json()) as {
    products: Array<{
      id: number;
      title: string;
      priceMad: number;
      stockCount: number;
      sizes: Array<{ label: string }>;
    }>;
  };
  assert.ok(storefront.products.length > 0, 'Storefront must contain seeded artworks');

  // Pick a product with plenty of stock for sequential + concurrent tests
  const productsWithStock = [...storefront.products]
    .filter((p) => p.stockCount >= 8 && p.priceMad >= 200 && p.sizes.length > 0)
    .sort((a, b) => b.stockCount - a.stockCount);
  assert.ok(productsWithStock.length >= 2, 'At least two artworks with stock >= 8 are required');

  const primaryProduct = productsWithStock[0];
  const raceProduct = productsWithStock[1];
  const primarySize = primaryProduct.sizes[0].label;
  const raceSize = raceProduct.sizes[0].label;

  // 2. Unauthorized admin access protection
  const protectedEndpoints: Array<{ method: string; path: string; body?: unknown }> = [
    { method: 'GET', path: '/api/admin/dashboard' },
    { method: 'POST', path: '/api/admin/products', body: { title: 'Unauthorized Print' } },
    { method: 'PUT', path: '/api/admin/categories/1', body: { nameEn: 'Tampered' } },
    { method: 'PUT', path: '/api/admin/orders/1/status', body: { status: 'confirmed' } },
    { method: 'PUT', path: '/api/admin/discounts/1', body: { isActive: false } },
    { method: 'POST', path: '/api/admin/upload' },
    { method: 'GET', path: '/api/admin/backup/json' },
    { method: 'GET', path: '/api/admin/export-zip' },
  ];
  for (const endpoint of protectedEndpoints) {
    const res = await fetch(`${baseUrl}${endpoint.path}`, {
      method: endpoint.method,
      headers: endpoint.body ? { 'Content-Type': 'application/json' } : undefined,
      body: endpoint.body ? JSON.stringify(endpoint.body) : undefined,
    });
    assert.equal(res.status, 401, `${endpoint.method} ${endpoint.path} must reject unauthenticated requests with 401`);
  }
  console.log('✓ Unauthorized admin access blocked (401 on all admin endpoints)');

  // 3. Invalid size rejection (never substitute a default size)
  for (const invalidSize of ['A9_DOES_NOT_EXIST', '']) {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idempotencyKey: crypto.randomUUID(),
        customerName: 'Salma Berrada',
        customerPhone: '06 12 34 56 78',
        city: 'Casablanca',
        address: '24 Boulevard d’Anfa, Casablanca',
        items: [{ productId: primaryProduct.id, sizeLabel: invalidSize, quantity: 1 }],
      }),
    });
    assert.equal(res.status, 400, `Checkout with invalid size "${invalidSize}" must fail with 400`);
  }

  const afterInvalidSizeStore = (await (await fetch(`${baseUrl}/api/storefront`)).json()) as typeof storefront;
  const primaryAfterInvalid = afterInvalidSizeStore.products.find((p) => p.id === primaryProduct.id)!;
  assert.equal(
    primaryAfterInvalid.stockCount,
    primaryProduct.stockCount,
    'Rejected invalid size requests must leave stock unchanged'
  );
  console.log('✓ Invalid/nonexistent product size rejected with 400 (no silent fallback)');

  // 4. Robust input validation & bounds checks (total 4 POST /api/orders calls)
  const invalidPayloads: Array<{ name: string; body: Record<string, unknown> }> = [
    {
      name: 'bad customer name/phone/address',
      body: {
        customerName: 'A',
        customerPhone: 'not-a-phone',
        city: 'Casablanca',
        address: 'Short',
        items: [{ productId: primaryProduct.id, sizeLabel: primarySize, quantity: 1 }],
      },
    },
    {
      name: 'non-integer quantity & invalid productId',
      body: {
        customerName: 'Salma Berrada',
        customerPhone: '06 12 34 56 78',
        city: 'Casablanca',
        address: '24 Boulevard d’Anfa, Casablanca',
        items: [{ productId: -5, sizeLabel: primarySize, quantity: 1.5 }],
      },
    },
    {
      name: 'nonexistent promo code REEL15',
      body: {
        idempotencyKey: crypto.randomUUID(),
        customerName: 'Salma Berrada',
        customerPhone: '06 12 34 56 78',
        city: 'Casablanca',
        address: '24 Boulevard d’Anfa, Casablanca',
        discountCode: 'REEL15',
        items: [{ productId: primaryProduct.id, sizeLabel: primarySize, quantity: 1 }],
      },
    },
    {
      name: 'oversized total quantity > 50 prints',
      body: {
        idempotencyKey: crypto.randomUUID(),
        customerName: 'Salma Berrada',
        customerPhone: '06 12 34 56 78',
        city: 'Casablanca',
        address: '24 Boulevard d’Anfa, Casablanca',
        items: [
          { productId: primaryProduct.id, sizeLabel: primarySize, quantity: 20 },
          { productId: primaryProduct.id, sizeLabel: primarySize, quantity: 20 },
          { productId: raceProduct.id, sizeLabel: raceSize, quantity: 15 },
        ],
      },
    },
  ];

  for (const testCase of invalidPayloads) {
    const res = await fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(testCase.body),
    });
    assert.equal(res.status, 400, `Checkout validation (${testCase.name}) must return 400`);
  }
  console.log('✓ Customer, quantity, productId, bag limit, and discount validation verified (400)');

  // 5. Valid COD checkout with seeded ATELIER10 discount code
  const promoOrderPayload = {
    idempotencyKey: crypto.randomUUID(),
    customerName: 'Salma Berrada',
    customerPhone: '06 12 34 56 78',
    city: 'Casablanca',
    address: '24 Boulevard d’Anfa, Casablanca',
    deliveryNotes: 'Call before arrival',
    discountCode: 'ATELIER10',
    items: [{ productId: primaryProduct.id, sizeLabel: primarySize, quantity: 2 }],
  };
  const promoOrderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(promoOrderPayload),
  });
  assert.equal(promoOrderRes.status, 201, 'Valid checkout with ATELIER10 must return 201');
  const promoOrderData = (await promoOrderRes.json()) as {
    receipt: { orderNumber: string; discountCode: string | null; discountMad: number };
  };
  assert.match(promoOrderData.receipt.orderNumber, ORDER_NUMBER_REGEX, 'Order number must use sequence format');
  assert.equal(promoOrderData.receipt.discountCode, 'ATELIER10', 'ATELIER10 promo must be applied');
  assert.ok(promoOrderData.receipt.discountMad > 0, 'ATELIER10 promo must compute positive discount');
  createdOrderNumbers.push(promoOrderData.receipt.orderNumber);
  console.log(`✓ Valid COD checkout + promo code succeeded (${promoOrderData.receipt.orderNumber})`);

  // 6. Concurrent duplicate order protection (parallel idempotency replay)
  const sharedIdemKey = crypto.randomUUID();
  const concurrentDupPayload = {
    ...promoOrderPayload,
    idempotencyKey: sharedIdemKey,
    discountCode: undefined,
    items: [{ productId: primaryProduct.id, sizeLabel: primarySize, quantity: 1 }],
  };
  const [dupResA, dupResB] = await Promise.all([
    fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(concurrentDupPayload),
    }),
    fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(concurrentDupPayload),
    }),
  ]);
  const dupStatuses = [dupResA.status, dupResB.status].sort();
  assert.deepEqual(dupStatuses, [200, 201], 'Concurrent idempotent requests must yield one 201 and one 200');
  const dupDataA = (await dupResA.json()) as { receipt: { orderNumber: string } };
  const dupDataB = (await dupResB.json()) as { receipt: { orderNumber: string } };
  assert.equal(
    dupDataA.receipt.orderNumber,
    dupDataB.receipt.orderNumber,
    'Concurrent duplicate requests must return the exact same orderNumber'
  );
  createdOrderNumbers.push(dupDataA.receipt.orderNumber);

  const afterDupStore = (await (await fetch(`${baseUrl}/api/storefront`)).json()) as typeof storefront;
  const primaryAfterDup = afterDupStore.products.find((p) => p.id === primaryProduct.id)!;
  assert.equal(
    primaryAfterDup.stockCount,
    primaryProduct.stockCount - 3,
    'Stock must decrement once for promo order (2) + once for duplicate concurrent pair (1)'
  );
  console.log('✓ Concurrent duplicate order protection & single stock decrement verified');

  // 7. Concurrent stock race consistency (two competing orders exceeding remaining stock)
  // Pick a quantity > half of raceProduct.stockCount (cap <= 20)
  const raceQty = Math.min(20, Math.floor(raceProduct.stockCount / 2) + 1);
  assert.ok(raceQty * 2 > raceProduct.stockCount, 'Competing test quantities must exceed remaining stock');
  const [raceResA, raceResB] = await Promise.all([
    fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...promoOrderPayload,
        discountCode: undefined,
        idempotencyKey: crypto.randomUUID(),
        items: [{ productId: raceProduct.id, sizeLabel: raceSize, quantity: raceQty }],
      }),
    }),
    fetch(`${baseUrl}/api/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...promoOrderPayload,
        discountCode: undefined,
        idempotencyKey: crypto.randomUUID(),
        items: [{ productId: raceProduct.id, sizeLabel: raceSize, quantity: raceQty }],
      }),
    }),
  ]);
  const raceStatuses = [raceResA.status, raceResB.status].sort();
  assert.deepEqual(
    raceStatuses,
    [201, 409],
    'Concurrent competing checkout requests must let one succeed (201) and reject the other (409)'
  );
  const winningRaceData = (await (raceResA.status === 201 ? raceResA : raceResB).json()) as {
    receipt: { orderNumber: string };
  };
  createdOrderNumbers.push(winningRaceData.receipt.orderNumber);

  const afterRaceStore = (await (await fetch(`${baseUrl}/api/storefront`)).json()) as typeof storefront;
  const raceAfter = afterRaceStore.products.find((p) => p.id === raceProduct.id)!;
  assert.equal(
    raceAfter.stockCount,
    raceProduct.stockCount - raceQty,
    'Stock must never oversell or go negative under concurrent requests'
  );
  console.log('✓ Concurrent stock consistency verified (201 winner, 409 loser, exact stock)');

  // 8. Order-number collision safety under concurrent checkouts
  const collisionBatch = await Promise.all(
    Array.from({ length: 3 }, () =>
      fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...promoOrderPayload,
          discountCode: undefined,
          idempotencyKey: crypto.randomUUID(),
          items: [{ productId: primaryProduct.id, sizeLabel: primarySize, quantity: 1 }],
        }),
      })
    )
  );
  for (const res of collisionBatch) {
    assert.equal(res.status, 201, 'Concurrent distinct orders must all succeed with 201');
    const data = (await res.json()) as { receipt: { orderNumber: string } };
    assert.match(data.receipt.orderNumber, ORDER_NUMBER_REGEX, 'Order number must match RR-YYYY-NNNNN-XXXX');
    createdOrderNumbers.push(data.receipt.orderNumber);
  }
  assert.equal(
    new Set(createdOrderNumbers).size,
    createdOrderNumbers.length,
    'All order numbers must be globally unique without collisions'
  );
  const seqIds = createdOrderNumbers.map((num) => Number(num.split('-')[2]));
  assert.equal(new Set(seqIds).size, seqIds.length, 'Sequence portions of order numbers must never collide');
  console.log(`✓ Sequence-backed order-number collision safety verified (${createdOrderNumbers.length} unique IDs)`);

  // 9. Admin claim hardening, invalid route param rejection, upload validation & ZIP export
  let adminToken: string | null = null;
  if (isolatedLocalMode) {
    // Non-string password rejected
    const badTypeClaim = await fetch(`${baseUrl}/api/admin/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: { nested: 'object' } }),
    });
    assert.equal(badTypeClaim.status, 400, 'Non-string password payload must return 400');

    const claimRes = await fetch(`${baseUrl}/api/admin/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'TestOwnerPassword#2026' }),
    });
    assert.equal(claimRes.status, 201, 'Isolated test DB claim should succeed');
    const claimData = (await claimRes.json()) as { token: string };
    adminToken = claimData.token;

    // Second claim attempt must fail (public admin registration disabled)
    const secondClaimRes = await fetch(`${baseUrl}/api/admin/auth/claim`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'AnotherPassword#2026' }),
    });
    assert.equal(secondClaimRes.status, 403, 'Second admin claim must be rejected with 403');
  }

  if (adminToken) {
    // Invalid :id param validation
    const badIdRes = await fetch(`${baseUrl}/api/admin/orders/not-a-number/status`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ status: 'confirmed' }),
    });
    assert.equal(badIdRes.status, 400, 'Invalid numeric route ID must return 400');

    // Verify ATELIER10 discount usage_count incremented atomically
    const dashRes = await fetch(`${baseUrl}/api/admin/dashboard`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(dashRes.status, 200, 'Authenticated dashboard must load');
    const dashData = (await dashRes.json()) as {
      discounts: Array<{ code: string; usageCount: number }>;
    };
    const atelierDisc = dashData.discounts.find((d) => d.code === 'ATELIER10');
    assert.equal(atelierDisc?.usageCount, 1, 'ATELIER10 usage_count must equal 1 after one discounted order');

    // Reject spoofed non-image file
    const fakeForm = new FormData();
    fakeForm.append('image', new Blob([Buffer.from('not-a-real-jpeg-script')], { type: 'image/jpeg' }), 'fake.jpg');
    const fakeUpload = await fetch(`${baseUrl}/api/admin/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: fakeForm,
    });
    assert.equal(fakeUpload.status, 400, 'Spoofed non-image upload must be rejected with 400');

    // Accept real 1x1 PNG magic bytes
    const validPng = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360606060000000050001a5f645400000000049454e44ae426082',
      'hex'
    );
    const realForm = new FormData();
    realForm.append('image', new Blob([validPng], { type: 'image/png' }), 'poster.png');
    const realUpload = await fetch(`${baseUrl}/api/admin/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: realForm,
    });
    assert.equal(realUpload.status, 201, 'Valid PNG upload must succeed with 201');
    const realUploadData = (await realUpload.json()) as { url: string };
    assert.ok(realUploadData.url.includes('.png'), 'Uploaded image URL must preserve safe extension');

    // Export project ZIP archive (authenticated admin only)
    const zipRes = await fetch(`${baseUrl}/api/admin/export-zip`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(zipRes.status, 200, 'Authenticated ZIP export must succeed with 200');
    const zipBuf = Buffer.from(await zipRes.arrayBuffer());
    assert.equal(zipBuf.subarray(0, 2).toString('ascii'), 'PK', 'Exported payload must be a valid ZIP archive');
    console.log('✓ Admin claim lock, discount usage atomicity, upload checks & ZIP export verified');
  }

  // 10. Customer data privacy verification
  const publicOrdersRes = await fetch(`${baseUrl}/api/orders`);
  assert.ok(
    publicOrdersRes.status === 404 || publicOrdersRes.status === 401 || publicOrdersRes.status === 405,
    'Public GET /api/orders must never expose customer orders'
  );

  const supaUrl = process.env.SUPABASE_URL?.trim();
  const supaAnon = process.env.SUPABASE_ANON_KEY?.trim();
  if (supaUrl && supaAnon && /^https?:\/\//i.test(supaUrl) && !/YOUR[-_]|MY_/i.test(supaUrl)) {
    const anonClient = createClient(supaUrl, supaAnon, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: anonOrders } = await anonClient.from('orders').select('id, customer_phone');
    assert.equal((anonOrders || []).length, 0, 'Supabase anon key must see 0 rows in orders (RLS)');
    const { data: anonSubs } = await anonClient.from('newsletter_subscribers').select('email');
    assert.equal((anonSubs || []).length, 0, 'Supabase anon key must see 0 rows in newsletter_subscribers (RLS)');
    console.log('✓ Supabase RLS customer data privacy verified with anon key');
  } else {
    console.log('✓ Customer data privacy verified (no public order listing endpoints)');
  }

  console.log('\nAll Reel & Relic verification tests passed!');
}

async function main() {
  if (EXTERNAL_BASE_URL) {
    await runTests(EXTERNAL_BASE_URL, false);
    return;
  }

  // Isolated temporary SQLite directory so live preview DB stays untouched
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'reel-relic-verify-'));
  const baseUrl = `http://127.0.0.1:${TEST_PORT}`;

  const child: ChildProcess = spawn(process.execPath, ['--import', 'tsx', 'server.ts', '--prod'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      REEL_RELIC_DATA_DIR: tmpDir,
      // Force isolated SQLite test server unless VERIFY_BASE_URL is explicitly given
      SUPABASE_URL: '',
      SUPABASE_ANON_KEY: '',
      SUPABASE_SERVICE_ROLE_KEY: '',
      ADMIN_PASSWORD: '',
      ADMIN_BOOTSTRAP_EMAIL: '',
      ADMIN_BOOTSTRAP_SECRET: '',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  try {
    await waitForServer(baseUrl);
    await runTests(baseUrl, true);
  } finally {
    child.kill('SIGTERM');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
