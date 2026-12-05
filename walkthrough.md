# Security Summary

**Reviewed Files**: 8 (`supabase/schema.sql`, `server.ts`, `src/server/supabase.ts`, `src/server/db.ts`, `src/components/AdminDashboard.tsx`, `src/types.ts`, `.env.example`, `scripts/verify-store.ts`)
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Silent Size Fallback | `supabase/schema.sql`, `server.ts` | 342, 548 | Missing or nonexistent product sizes silently fell back to default pricing/dimensions instead of rejecting checkout. | High | Fixed | Removed fallback substitution; both `create_cod_order` and Express SQLite checkout require an exact match in product `sizes` and reject invalid sizes with `400` (`INVALID_SIZE`). |
| Order Number Collisions | `supabase/schema.sql`, `src/server/db.ts`, `server.ts` | 84, 174, 607 | Order numbers relied only on timestamp + random suffix, risking collisions under concurrent checkouts. | Medium | Fixed | Added `public.order_number_seq` in PostgreSQL and `order_sequences` in SQLite (`RR-YYYY-NNNNN-XXXX`) generated inside the checkout transaction. |
| Privileged DB Helper Scope | `supabase/schema.sql` | 146 | `is_admin()` lacked explicit `OWNER TO postgres`, `auth.uid() IS NOT NULL` check, and execution revocation from `PUBLIC, anon`. | High | Fixed | Hardened `is_admin()` with `SET search_path = ''`, explicit `auth.uid() IS NOT NULL`, `OWNER TO postgres`, revoked `EXECUTE` from `PUBLIC` and `anon`, and split public `SELECT` RLS policies so `anon` never invokes `is_admin()`. |
| Admin Bootstrap & Signup Lock | `src/server/supabase.ts`, `supabase/schema.sql`, `server.ts` | 392, 564, 749 | First-admin claim could be attempted by any visitor knowing the endpoint, and failed linking left orphaned `auth.users` records. | High | Fixed | Web claim now requires matching `ADMIN_BOOTSTRAP_EMAIL` and `ADMIN_BOOTSTRAP_SECRET` (16+ chars) via constant-time comparison, rolls back `auth.users` on insert failure, revokes `INSERT`/`UPDATE`/`DELETE` on `admin_users` from `PUBLIC, anon, authenticated`, and disables auto-promotion on login. Public Email Sign Ups must still be turned off in Supabase Dashboard. |
| Storage Policy Coverage | `supabase/schema.sql` | 589 | Storage policies covered `SELECT`, `INSERT`, and `DELETE` on `poster-images`, leaving `UPDATE` policy unexplicit. | Medium | Fixed | Added explicit `FOR UPDATE TO authenticated` policy guarded by `bucket_id = 'poster-images' AND public.is_admin()`, keeping upload, update, and delete restricted strictly to authenticated admins. |
| Input & Route Bounds Validation | `server.ts`, `supabase/schema.sql` | 380, 92, 1391 | Checkout allowed unbounded text/quantities, non-integer IDs, nonexistent promo codes at checkout, and unvalidated `:id` route parameters. | Medium | Fixed | Enforced strict length/format checks (`customerName`, Moroccan phone, `city`, `address`, `deliveryNotes`, `discountCode`, `idempotencyKey`), integer bounds (`quantity` 1–20, max 50 total units), DB `CHECK` constraints, `parsePositiveIntId` on all `:id` endpoints, and rejection of invalid promo codes (`400`). |
| Concurrent Stock & Idempotency Races | `supabase/schema.sql`, `server.ts` | 255, 510 | Parallel checkouts with identical `idempotency_key` or competing stock could race before lock acquisition or update discounts non-atomically. | High | Fixed | Serialized `idempotency_key` retries via `pg_advisory_xact_lock`, sorted `FOR UPDATE` row locks by `productId`, moved SQLite idempotency lookup inside `BEGIN IMMEDIATE` (`busy_timeout = 5000`), and guarded stock updates with `WHERE stock_count >= qty`. |
| Error & Session Hygiene | `server.ts` | 102, 924, 1806 | Rate-limiter map grew unbounded, password changes left old local sessions active, and raw errors could leak details. | Low | Fixed | Added sliding-window Map pruning, invalidated prior local admin sessions on password change, and sanitized error responses in handlers and Express error middleware. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Service Role Key Isolation | `src/server/supabase.ts` | `SUPABASE_SERVICE_ROLE_KEY` is read exclusively in backend server modules and never bundled into Vite client code (`VITE_*`). |
| Customer Order & Subscriber Privacy | `supabase/schema.sql`, `server.ts` | No public `GET /api/orders` route exists; RLS restricts `orders`, `order_items`, `discounts`, and `newsletter_subscribers` strictly to verified admins. |
| Image Upload Safety | `server.ts`, `supabase/schema.sql` | Enforces admin authentication, rate limiting, 5 MB limit, magic-byte inspection (`JPEG`/`PNG`/`WEBP`), and UUID filenames. |
| SQL & Transaction Integrity | `src/server/db.ts`, `supabase/schema.sql` | All SQLite queries use parameterized statements; PostgreSQL checkout executes inside a single `SECURITY DEFINER` transaction restricted to `service_role`. |

## PoC Verification

### 1. Invalid Product Size Bypass Prevention
#### Summary
| Field | Value |
|---|---|
| Issue Type | Price / Variant Manipulation via Silent Fallback |
| Impact | High |
| Affected File | `supabase/schema.sql:342`, `server.ts:548` |
| Test Scenario | `POST /api/orders` with `sizeLabel: "A9_DOES_NOT_EXIST"` and `sizeLabel: ""` |

#### How It Was Fixed
Removed the fallback to `sizes[0]` during checkout resolution in both PostgreSQL (`create_cod_order`) and Express SQLite checkout.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Tampered checkout arrives at `app.post('/api/orders')` (`server.ts:380`) | Empty `""` rejected immediately at `server.ts:451` |
| 2 | Non-empty unknown `"A9_DOES_NOT_EXIST"` reaches size lookup (`server.ts:548` / `supabase/schema.sql:331`) | Exact label match fails; `INVALID_SIZE` thrown (`server.ts:550` / `schema.sql:343`) |
| 3 | Catch handler rolls back transaction and maps error (`server.ts:665`) | Returns HTTP `400`; product stock unchanged |

#### Conclusion
**Fix Verified** - Automated tests confirm invalid or missing product sizes always return `400` without altering inventory.

---

### 2. Concurrent Stock Overselling & Duplicate Order Race
#### Summary
| Field | Value |
|---|---|
| Issue Type | Concurrency Race Condition |
| Impact | High |
| Affected File | `supabase/schema.sql:255`, `server.ts:510` |
| Test Scenario | Two parallel `Promise.all` checkouts sharing an `idempotencyKey`, plus two parallel checkouts each requesting `> 50%` of remaining stock |

#### How It Was Fixed
Serialized shared idempotency keys using `pg_advisory_xact_lock` in PostgreSQL and `BEGIN IMMEDIATE` (with `busy_timeout = 5000`) in SQLite, paired with deterministic row locking and conditional `stock_count >= qty` updates.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Concurrent duplicate pair reaches `server.ts:510` (`BEGIN IMMEDIATE`) | Second request waits for first commit, hits `idempotency_key` lookup (`server.ts:513`), returns `200` with identical `orderNumber` |
| 2 | Competing stock pair arrives with distinct keys and `qty * 2 > stockCount` | First request commits (`201`) and updates `stock_count`; second reads reduced `stock_count`, fails `stockCount < qty` (`server.ts:543`), rolls back and returns `409` |

#### Conclusion
**Fix Verified** - Concurrent test harness confirmed single stock deduction on idempotent replay and `201` / `409` outcome with zero negative stock.

---

### 3. Collision-Safe Sequence Order Numbers
#### Summary
| Field | Value |
|---|---|
| Issue Type | Order Identifier Collision Risk |
| Impact | Medium |
| Affected File | `supabase/schema.sql:84`, `server.ts:607` |
| Test Scenario | Parallel batch of distinct `POST /api/orders` requests |

#### How It Was Fixed
Backed order number generation with monotonic database sequences (`public.order_number_seq` in PostgreSQL, `order_sequences` in SQLite) combined with a 4-hex-digit suffix (`RR-YYYY-NNNNN-XXXX`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Concurrent checkouts reach order creation (`server.ts:607` / `schema.sql:424`) | Each transaction allocates a unique sequence value |
| 2 | Order number formatted as `RR-YYYY-NNNNN-XXXX` | Every order receives a distinct sequence ID and unique `orderNumber` |

#### Conclusion
**Fix Verified** - Concurrent checkout tests produced strictly unique sequence numbers across all generated orders.

---

### 4. Unauthorized Admin Bootstrap & `is_admin()` Hardening
#### Summary
| Field | Value |
|---|---|
| Issue Type | Broken Access Control / Privilege Escalation Surface |
| Impact | High |
| Affected File | `supabase/schema.sql:146`, `src/server/supabase.ts:392`, `server.ts:749` |
| Test Scenario | Static verification of SQL grants/RLS + runtime unauthenticated access and repeat bootstrap checks |

#### How It Was Fixed
Locked `public.is_admin()` with `SET search_path = ''`, `OWNER TO postgres`, and `REVOKE ALL ... FROM PUBLIC, anon`; revoked direct writes on `admin_users`; and gated Supabase web bootstrap behind `ADMIN_BOOTSTRAP_EMAIL` + 16+ char `ADMIN_BOOTSTRAP_SECRET` with rollback cleanup.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Unauthenticated user calls protected `/api/admin/*` routes | Blocked at `requireAdmin` (`server.ts:196`) with `401` |
| 2 | Second bootstrap call reaches `app.post('/api/admin/auth/claim')` (`server.ts:750`) | Rejected (`403`) once admin exists or if `ADMIN_BOOTSTRAP_SECRET` is unset/mismatched |
| 3 | `anon` queries public catalog tables or attempts direct `admin_users` write in PostgreSQL | Public `SELECT` policies never invoke `is_admin()`; `REVOKE INSERT, UPDATE, DELETE ON public.admin_users` blocks writes |

#### Conclusion
**Fix Verified** - Backend route enforcement verified dynamically; PostgreSQL RLS/function policies verified by static inspection (live execution pending deployment on Supabase).
