/**
 * The public route manifest — the single source of truth for both
 * generate-sitemap.mjs and prerender.mjs.
 *
 * These two must never disagree. A route in the sitemap but not prerendered is
 * submitted to Google as an empty document; a route prerendered but not in the
 * sitemap is work nobody asked for. Keeping one list makes that impossible
 * rather than merely unlikely.
 *
 * Adding a public page? Add it here. Anything not listed is neither submitted to
 * search engines nor prerendered.
 *
 * priority is relative within this site only — it does not affect ranking.
 * changefreq is a hint, not a directive. Both are advisory; `loc` is what
 * actually matters.
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

/**
 * One route per file in src/content/blog/published — the same folder
 * src/lib/blog.ts loads, so a live post is always prerendered and in the
 * sitemap, and a draft (src/content/blog/drafts) never is.
 */
const BLOG_PUBLISHED_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src/content/blog/published",
)
const BLOG_ROUTES = fs.existsSync(BLOG_PUBLISHED_DIR)
  ? fs
      .readdirSync(BLOG_PUBLISHED_DIR)
      .filter((f) => f.endsWith(".md"))
      .sort()
      .map((f) => ({ path: `/blog/${f.replace(/\.md$/, "")}`, changefreq: "monthly", priority: "0.6" }))
  : []

/**
 * One route per page in src/content/qr-type-pages.ts (the /qr-codes/<slug>
 * pages). Read from that file's `slug: "…"` lines, so adding a type there is
 * the only step; a slug the page component doesn't know would prerender the
 * 404 page, which validate-seo.mjs refuses.
 */
const QR_TYPE_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/content/qr-type-pages.ts")
const QR_TYPE_ROUTES = fs.existsSync(QR_TYPE_FILE)
  ? [...fs.readFileSync(QR_TYPE_FILE, "utf8").matchAll(/^ {4}slug: "([a-z0-9-]+)",$/gm)].map((m) => ({
      path: `/qr-codes/${m[1]}`,
      changefreq: "monthly",
      priority: "0.8",
    }))
  : []

/** Same for the /use-cases/<slug> industry pages (src/content/industry-pages.ts). */
const INDUSTRY_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/content/industry-pages.ts")
const INDUSTRY_ROUTES = fs.existsSync(INDUSTRY_FILE)
  ? [...fs.readFileSync(INDUSTRY_FILE, "utf8").matchAll(/^ {4}slug: "([a-z0-9-]+)",$/gm)].map((m) => ({
      path: `/use-cases/${m[1]}`,
      changefreq: "monthly",
      priority: "0.7",
    }))
  : []

/** Same for the /compare/<slug> pages (src/content/compare-pages.ts). */
const COMPARE_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../src/content/compare-pages.ts")
const COMPARE_ROUTES = fs.existsSync(COMPARE_FILE)
  ? [...fs.readFileSync(COMPARE_FILE, "utf8").matchAll(/^ {4}slug: "([a-z0-9-]+)",$/gm)].map((m) => ({
      path: `/compare/${m[1]}`,
      changefreq: "monthly",
      priority: "0.6",
    }))
  : []

export const PUBLIC_ROUTES = [
  // Core
  { path: "/", changefreq: "weekly", priority: "1.0" },
  { path: "/features", changefreq: "monthly", priority: "0.9" },
  { path: "/pricing", changefreq: "monthly", priority: "0.9" },
  { path: "/dynamic-qr", changefreq: "monthly", priority: "0.9" },
  { path: "/use-cases", changefreq: "monthly", priority: "0.8" },
  ...INDUSTRY_ROUTES,

  // Free tools — high intent, worth crawling often
  { path: "/generate", changefreq: "monthly", priority: "0.9" },
  { path: "/generate/url", changefreq: "monthly", priority: "0.8" },
  { path: "/generate/wifi", changefreq: "monthly", priority: "0.8" },
  { path: "/generate/whatsapp", changefreq: "monthly", priority: "0.8" },
  { path: "/generate/instagram", changefreq: "monthly", priority: "0.8" },
  { path: "/generate/upi", changefreq: "monthly", priority: "0.8" },
  { path: "/generate/upi-poster", changefreq: "monthly", priority: "0.8" },
  { path: "/generate/sms", changefreq: "monthly", priority: "0.7" },
  { path: "/generate/phone", changefreq: "monthly", priority: "0.7" },
  { path: "/generate/vcard", changefreq: "monthly", priority: "0.8" },
  { path: "/generate/email", changefreq: "monthly", priority: "0.7" },
  { path: "/generate/location", changefreq: "monthly", priority: "0.7" },
  { path: "/generate/youtube", changefreq: "monthly", priority: "0.7" },
  { path: "/generate/text", changefreq: "monthly", priority: "0.6" },
  { path: "/scanner", changefreq: "monthly", priority: "0.8" },

  // Dynamic QR types
  { path: "/qr-codes", changefreq: "monthly", priority: "0.9" },
  ...QR_TYPE_ROUTES,
  { path: "/compare", changefreq: "monthly", priority: "0.6" },
  ...COMPARE_ROUTES,

  // Content
  // Prerendered always (nginx 404s anything without a file), but left out of
  // the sitemap while there are no published posts: the page is noindex then
  // (BlogPage.tsx), and submitting a noindex URL is a conflicting signal.
  { path: "/blog", changefreq: "weekly", priority: "0.7", sitemap: BLOG_ROUTES.length > 0 },
  ...BLOG_ROUTES,
  { path: "/faq", changefreq: "monthly", priority: "0.7" },
  { path: "/api-docs", changefreq: "monthly", priority: "0.8" },
  { path: "/ai-assistants", changefreq: "monthly", priority: "0.8" },
  { path: "/about", changefreq: "monthly", priority: "0.6" },
  { path: "/contact", changefreq: "yearly", priority: "0.6" },
  { path: "/careers", changefreq: "weekly", priority: "0.5" },
  { path: "/changelog", changefreq: "weekly", priority: "0.5" },

  // Legal — low priority but should still be indexed for trust signals.
  // refund-policy and delivery-policy are also required to be publicly
  // reachable for Indian payment-gateway onboarding.
  { path: "/privacy", changefreq: "yearly", priority: "0.3" },
  { path: "/terms", changefreq: "yearly", priority: "0.3" },
  { path: "/refund-policy", changefreq: "yearly", priority: "0.4" },
  { path: "/delivery-policy", changefreq: "yearly", priority: "0.4" },
  { path: "/cookie-policy", changefreq: "yearly", priority: "0.3" },
  { path: "/gdpr", changefreq: "yearly", priority: "0.3" },
]

/**
 * Deliberately excluded, and why — kept here so the reasoning survives:
 *  /login, /signup, /forgot-password, /reset-password, /verify-email
 *      Auth screens: no content to rank, and indexing them invites confusion.
 *  /invite/:token, /r/:slug/*, /l/:slug
 *      Per-user or per-QR URLs. Indexing them would leak customer content
 *      into search results.
 *  /app/*, /admin/*
 *      Authenticated areas; also blocked in robots.txt.
 */

/** Keep in sync with src/lib/site.ts — see the note in generate-sitemap.mjs. */
export const SITE_URL = (process.env.VITE_SITE_URL ?? "https://genxqr.com").replace(/\/$/, "")
