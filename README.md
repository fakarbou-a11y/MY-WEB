# Reel & Relic — Independent Art & Cultural Print Store

An editorial e-commerce gallery for film, music, literature, and visual art prints in Morocco (MAD / Cash on Delivery), supporting English, French, and Arabic (RTL).

## Requirements
- **Node.js 22.14+**
- **Free Supabase account** (for production PostgreSQL database, Admin Authentication, Row Level Security, and Poster Storage)

---

## Local Preview Mode (Zero Setup)
When Supabase environment variables are not set, the server automatically runs in **SQLite local preview mode** (`data/reel_and_relic.sqlite`) so you can browse and test immediately:

```bash
npm install
npm run dev
```
- Storefront: `http://localhost:3000`
- Admin Dashboard: `http://localhost:3000/#admin`

---

## Production Setup with Supabase ($0 Free Tier)

### 1. Create Supabase Project & Schema
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query**, paste the full contents of `supabase/schema.sql`, and click **Run**.
   This creates all 9 tables, Row Level Security (RLS) policies, the atomic `create_cod_order` checkout function, and the `poster-images` Storage bucket.

### 2. Configure Private Server Environment Variables
Add these variables to your local `.env` (never commit `.env`) or your Node host's **Environment Variables / Secrets** panel:

```env
SUPABASE_URL="https://YOUR-PROJECT.supabase.co"
SUPABASE_ANON_KEY="YOUR_SUPABASE_ANON_KEY"
SUPABASE_SERVICE_ROLE_KEY="YOUR_SUPABASE_SERVICE_ROLE_KEY"
SUPABASE_STORAGE_BUCKET="poster-images"
ADMIN_BOOTSTRAP_EMAIL="owner@yourdomain.com"
APP_URL="https://your-live-domain.com"
```

> **Security:** Never prefix `SUPABASE_SERVICE_ROLE_KEY` with `VITE_`. It stays strictly on the Express server.

### 3. Back Up & Migrate Existing Local Data (Non-Destructive)
Before migrating, back up SQLite and uploaded images locally (original files are never deleted):

```bash
npx tsx scripts/backup-sqlite.ts
npx tsx scripts/migrate-sqlite-to-supabase.ts
```

### 4. Claim Your First Administrator Account
Public admin signup is disabled. Once `ADMIN_BOOTSTRAP_EMAIL` and Supabase variables are configured:
1. Open `/#admin` in your browser.
2. Enter your `ADMIN_BOOTSTRAP_EMAIL` and a strong password (min 8 characters) to lock and claim store ownership.
3. If you ever forget your password, click **Forgot password?** on `/#admin` or reset it in **Supabase Dashboard → Authentication → Users**.

---

## Backups, Restoration & Verification

- **Back up Supabase DB + Storage images locally:**
  ```bash
  npx tsx scripts/backup-supabase.ts
  ```
- **Restore from a backup folder:**
  ```bash
  npx tsx scripts/restore-supabase.ts backups/supabase-YYYY-MM-DDTHH-MM-SS
  ```
- **Run automated verification suite** (tests checkout, duplicate orders, stock consistency, unauthorized admin rejection, image upload validation, and customer data privacy):
  ```bash
  npx tsx scripts/verify-store.ts
  ```

---

## Beginner Deployment (GitHub + Supabase + Render / Railway)
1. Push your project to a **private GitHub repository** (confirm `.env`, `backups/`, and `data/` are ignored by `.gitignore`).
2. Create a Web Service on **Render** (free tier) or **Railway** connected to your GitHub repo:
   - **Build command:** `npm install && npm run build`
   - **Start command:** `npm start`
3. Add your Supabase environment variables inside the host's **Environment / Secrets** dashboard and deploy.
4. Set `APP_URL` to your deployed URL (used for admin password-recovery links).

### Free Tier & Usage Limits ($0 Start)
- **Supabase Free Plan ($0/mo):** 500 MB database, 1 GB Storage (`poster-images`), 50,000 MAUs. Free projects pause after 7 days of inactivity—upgrading to Pro ($25/mo) removes pausing.
- **Render Free Web Service ($0/mo):** Spins down after 15 minutes of inactivity (first request wakes in ~30–50s); Starter ($7/mo) or Railway Hobby ($5/mo credit) keeps the Node server always awake.
