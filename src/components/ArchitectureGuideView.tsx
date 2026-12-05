import { ArrowLeft, Database, Layers, ShieldCheck, Wallet } from 'lucide-react';

interface ArchitectureGuideViewProps {
  brandName: string;
  onBack: () => void;
  onOpenAdmin: () => void;
}

export function ArchitectureGuideView({
  brandName,
  onBack,
  onOpenAdmin,
}: ArchitectureGuideViewProps) {
  return (
    <div className="min-h-screen bg-[var(--rr-ivory)] text-[var(--rr-charcoal)] py-10 px-4 sm:px-8">
      <div className="max-w-5xl mx-auto space-y-12">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[var(--rr-charcoal)]/15">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-xs uppercase tracking-widest hover:text-[var(--rr-burgundy)] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Return to {brandName}</span>
          </button>
          <button
            type="button"
            onClick={onOpenAdmin}
            className="px-4 py-2 text-xs font-medium bg-[var(--rr-burgundy)] text-[var(--rr-ivory)] cursor-pointer"
          >
            Open Admin Dashboard
          </button>
        </div>

        <header className="space-y-3 max-w-3xl">
          <p className="text-xs uppercase tracking-widest text-[var(--rr-burgundy)] font-medium">
            Technical Ownership &amp; Store Operations Manual
          </p>
          <h1 className="font-editorial text-4xl sm:text-5xl font-semibold leading-tight text-balance">
            How {brandName} Is Built &amp; How You Run It Without Code
          </h1>
          <p className="text-sm sm:text-base leading-relaxed text-[var(--rr-charcoal)]/80">
            Complete overview of your visual identity, full-stack architecture, database tables,
            security protections, monthly hosting costs, and step-by-step daily store management.
          </p>
        </header>

        {/* Architecture & Stack Grid */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="p-6 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/12 space-y-3">
            <div className="flex items-center gap-2 text-[var(--rr-burgundy)]">
              <Layers className="w-4 h-4" />
              <h2 className="font-editorial text-2xl font-semibold">1. Technology Stack</h2>
            </div>
            <ul className="space-y-2 text-sm text-[var(--rr-charcoal)]/85 list-disc ps-5">
              <li>
                <strong>Frontend:</strong> React 19, TypeScript, Tailwind CSS v4, Cormorant
                Garamond &amp; DM Sans typography, full English / French / Arabic (RTL) support.
              </li>
              <li>
                <strong>Backend API:</strong> Node.js 22 + Express serving secure REST endpoints
                for catalog, uploads, discounts, orders, and administration.
              </li>
              <li>
                <strong>Database:</strong> Relational SQLite (`data/reel_and_relic.sqlite`) with
                parameterized prepared statements and one-click JSON/SQLite backups. Cleanly
                portable to Supabase PostgreSQL when scaling horizontally.
              </li>
            </ul>
          </div>

          <div className="p-6 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/12 space-y-3">
            <div className="flex items-center gap-2 text-[var(--rr-burgundy)]">
              <Database className="w-4 h-4" />
              <h2 className="font-editorial text-2xl font-semibold">2. Database Schema</h2>
            </div>
            <ul className="space-y-2 text-sm text-[var(--rr-charcoal)]/85 list-disc ps-5">
              <li>
                <strong>store_settings:</strong> Brand name, taglines, 5 live hex colors, hero &amp;
                about copy, currency, and Moroccan city delivery fees.
              </li>
              <li>
                <strong>categories &amp; collections:</strong> Multilingual categories (`01` Cinema
                through `05` Objects &amp; Experiments) + custom curatorial archives.
              </li>
              <li>
                <strong>products:</strong> Artwork metadata, MAD pricing, compare-at discounts, size
                deltas, stock counts, multiple image paths, and publication flags.
              </li>
              <li>
                <strong>orders, discounts &amp; admin_auth:</strong> COD order receipts, promo
                codes, hashed owner credentials (`scrypt`), and TOTP 2FA secrets.
              </li>
            </ul>
          </div>

          <div className="p-6 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/12 space-y-3">
            <div className="flex items-center gap-2 text-[var(--rr-burgundy)]">
              <ShieldCheck className="w-4 h-4" />
              <h2 className="font-editorial text-2xl font-semibold">3. Verified Security Controls</h2>
            </div>
            <ul className="space-y-2 text-sm text-[var(--rr-charcoal)]/85 list-disc ps-5">
              <li>
                <strong>Private Admin Only:</strong> No public admin registration; first-run owner
                claim locks permanently or defers to server-side `ADMIN_PASSWORD` env secret.
              </li>
              <li>
                <strong>Two-Factor Authentication (2FA):</strong> Built-in RFC 6238 TOTP QR setup
                compatible with Google Authenticator / Authy.
              </li>
              <li>
                <strong>Input, Upload &amp; Price Safety:</strong> Parameterized SQL prevents SQL
                injection; server recalculates order prices, discounts &amp; delivery fees; image
                uploads validate JPEG/PNG/WEBP magic bytes and confine paths.
              </li>
              <li>
                <strong>Customer Privacy:</strong> Orders are never publicly readable; only signed-in
                administrators can view customer phone numbers or addresses.
              </li>
            </ul>
          </div>

          <div className="p-6 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/12 space-y-3">
            <div className="flex items-center gap-2 text-[var(--rr-burgundy)]">
              <Wallet className="w-4 h-4" />
              <h2 className="font-editorial text-2xl font-semibold">4. Ownership &amp; Service Costs</h2>
            </div>
            <ul className="space-y-2 text-sm text-[var(--rr-charcoal)]/85 list-disc ps-5">
              <li>
                <strong>Source Code (GitHub):</strong> $0/month (private repository under your own
                account).
              </li>
              <li>
                <strong>Hosting (Render / Railway / Fly.io or Vercel + Supabase):</strong> $0/month
                starter tier; ~$5–$20/month as traffic grows.
              </li>
              <li>
                <strong>Database (Built-in SQLite or Supabase Postgres):</strong> $0/month free tier
                (up to 500MB database + 1GB image storage on Supabase).
              </li>
              <li>
                <strong>Custom Domain (`.ma` or `.com`):</strong> ~$12–$25/year registered directly
                in your name.
              </li>
            </ul>
          </div>
        </section>

        {/* Beginner Owner Guide */}
        <section className="p-8 bg-[var(--rr-ivory-soft)] border border-[var(--rr-charcoal)]/15 space-y-6">
          <h2 className="font-editorial text-3xl font-semibold">
            Beginner’s Guide: Managing Your Store Without Programming
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm leading-relaxed text-[var(--rr-charcoal)]/85">
            <div className="space-y-2">
              <h3 className="font-semibold text-[var(--rr-burgundy)]">
                01. Claiming Admin &amp; Securing 2FA
              </h3>
              <p>
                Click <strong>Admin</strong> in the footer. On your first visit, enter a strong
                owner password to claim the dashboard. Immediately open <strong>Settings &amp;
                Security</strong> to scan the 2FA QR code with your phone’s authenticator app.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold text-[var(--rr-burgundy)]">
                02. Adding Works &amp; Changing Brand Colors
              </h3>
              <p>
                Under <strong>Products</strong>, upload artwork images directly from your computer
                or phone, set prices in MAD, add size variations, and toggle New Arrival or Best
                Seller. Under <strong>Settings</strong>, you can rename the brand and adjust the 5
                gallery colors live.
              </p>
            </div>
            <div className="space-y-2">
              <h3 className="font-semibold text-[var(--rr-burgundy)]">
                03. Handling Orders &amp; Backups
              </h3>
              <p>
                Every Cash on Delivery order appears under <strong>Orders</strong> with customer
                phone, Moroccan city, and address. Update statuses from Pending to Confirmed and
                Delivered, and download regular backups from <strong>Settings &amp; Security</strong>.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
