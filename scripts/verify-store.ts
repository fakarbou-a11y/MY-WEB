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

  // 1. Storefront data loads cleanly
  const storefrontRes = await fetch(`${baseUrl}/api/storefront`);
  assert.equal(storefrontRes.status, 200, 'GET /api/storefront should return 200');
  const storefront = (await storefrontRes.json()) as {
    products: Array<{ id: number; title: string; priceMad: number; stockCount: number; sizes: Array<{ label: string }> }>;
  };
  assert.ok(storefront.products.length > 0, 'Storefront must contain seeded artworks');

  const testProduct = storefront.products.find((p) => p.stockCount >= 3);
  assert.ok(testProduct, 'At least one artwork with stock >= 3 is required for checkout tests');
  const initialStock = testProduct.stockCount;
  const chosenSize = testProduct.sizes[0]?.label || 'A3 Gallery';

  // 2. Unauthorized admin access protection
  const protectedEndpoints: Array<{ method: string; path: string; body?: unknown }> = [
    { method: 'GET', path: '/api/admin/dashboard' },
    { method: 'POST', path: '/api/admin/products', body: { title: 'Unauthorized Print' } },
    { method: 'PUT', path: '/api/admin/orders/1/status', body: { status: 'confirmed' } },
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

  // 3. Input validation + Customer COD Checkout
  const badOrderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      customerName: 'A',
      customerPhone: 'not-a-phone',
      city: 'Casablanca',
      address: 'Short',
      items: [{ productId: testProduct.id, sizeLabel: chosenSize, quantity: 1 }],
    }),
  });
  assert.equal(badOrderRes.status, 400, 'Invalid phone/name/address must return 400');

  const idempotencyKey = crypto.randomUUID();
  const orderPayload = {
    idempotencyKey,
    customerName: 'Salma Berrada',
    customerPhone: '06 12 34 56 78',
    city: 'Casablanca',
    address: '24 Boulevard d’Anfa, Casablanca',
    deliveryNotes: 'Call before arrival',
    discountCode: 'REEL15',
    items: [{ productId: testProduct.id, sizeLabel: chosenSize, quantity: 2 }],
  };

  const firstOrderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(orderPayload),
  });
  assert.equal(firstOrderRes.status, 201, 'Valid customer checkout must return 201');
  const firstOrderData = (await firstOrderRes.json()) as {
    receipt: { orderNumber: string; subtotalMad: number; totalMad: number };
  };
  assert.ok(firstOrderData.receipt.orderNumber.startsWith('RR-'), 'Order receipt must have RR- order number');
  console.log(`✓ Customer COD checkout succeeded (${firstOrderData.receipt.orderNumber})`);

  // 4. Duplicate order protection (idempotency replay)
  const dupOrderRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(orderPayload),
  });
  assert.equal(dupOrderRes.status, 200, 'Duplicate idempotencyKey submission must return existing receipt (200)');
  const dupOrderData = (await dupOrderRes.json()) as {
    receipt: { orderNumber: string };
  };
  assert.equal(
    dupOrderData.receipt.orderNumber,
    firstOrderData.receipt.orderNumber,
    'Duplicate submission must return the exact same orderNumber'
  );

  // 5. Stock consistency check & overselling guard
  const afterStorefront = (await (await fetch(`${baseUrl}/api/storefront`)).json()) as {
    products: Array<{ id: number; stockCount: number }>;
  };
  const updatedProduct = afterStorefront.products.find((p) => p.id === testProduct.id)!;
  assert.equal(
    updatedProduct.stockCount,
    initialStock - 2,
    'Stock must decrement by 2 (and NOT 4 after idempotent replay)'
  );

  const oversellRes = await fetch(`${baseUrl}/api/orders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...orderPayload,
      idempotencyKey: crypto.randomUUID(),
      items: [{ productId: testProduct.id, sizeLabel: chosenSize, quantity: Math.min(20, updatedProduct.stockCount + 1) }],
    }),
  });
  if (updatedProduct.stockCount + 1 <= 20) {
    assert.equal(oversellRes.status, 409, 'Ordering more than remaining stock must fail with 409');
  }
  console.log('✓ Duplicate order prevention and stock consistency verified');

  // 6. Image upload validation (when isolated test mode or credentials available)
  let adminToken: string | null = null;
  if (isolatedLocalMode) {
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
    console.log('✓ Image upload magic-byte rejection, valid upload & admin ZIP export verified');
  }

  // 7. Customer data privacy verification
  const publicOrdersRes = await fetch(`${baseUrl}/api/orders`);
  assert.ok(
    publicOrdersRes.status === 404 || publicOrdersRes.status === 401 || publicOrdersRes.status === 405,
    'Public GET /api/orders must never expose customer orders'
  );

  const supaUrl = process.env.SUPABASE_URL?.trim();
  const supaAnon = process.env.SUPABASE_ANON_KEY?.trim();
  if (supaUrl && supaAnon) {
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
