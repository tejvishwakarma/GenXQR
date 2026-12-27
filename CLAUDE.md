# GenXQR — Project Memory File

> **Purpose:** This file is the single authoritative reference for the GenXQR codebase. Read this file first — do NOT scan the entire repo before making changes. Every architectural decision, data model, API surface, and file-tree detail you need is documented here.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Monorepo Layout](#2-monorepo-layout)
3. [Technology Stack](#3-technology-stack)
4. [Environment Variables](#4-environment-variables)
5. [Backend Architecture](#5-backend-architecture)
   - 5.1 [Entry Point & Server Startup](#51-entry-point--server-startup)
   - 5.2 [Express App Configuration](#52-express-app-configuration)
   - 5.3 [Route Map — All API Endpoints](#53-route-map--all-api-endpoints)
   - 5.4 [Middleware Stack](#54-middleware-stack)
   - 5.5 [Services Layer](#55-services-layer)
   - 5.6 [BullMQ Workers](#56-bullmq-workers)
   - 5.7 [Redis Client](#57-redis-client)
6. [Database Schema (Prisma / PostgreSQL)](#6-database-schema-prisma--postgresql)
   - 6.1 [Enums](#61-enums)
   - 6.2 [Models & Relationships](#62-models--relationships)
7. [Authentication System](#7-authentication-system)
8. [Billing System (Cashfree)](#8-billing-system-cashfree)
9. [File Upload & Storage](#9-file-upload--storage)
10. [QR Code Engine](#10-qr-code-engine)
11. [Frontend Architecture](#11-frontend-architecture)
    - 11.1 [Routing & Layouts](#111-routing--layouts)
    - 11.2 [All Pages — File Map](#112-all-pages--file-map)
    - 11.3 [Components](#113-components)
    - 11.4 [API Client (`lib/api.ts`)](#114-api-client-libapits)
    - 11.5 [Hooks](#115-hooks)
    - 11.6 [i18n (Internationalization)](#116-i18n-internationalization)
12. [Admin Panel](#12-admin-panel)
13. [Team Management](#13-team-management)
14. [Analytics](#14-analytics)
15. [Webhooks](#15-webhooks)
16. [PWA & Service Worker](#16-pwa--service-worker)
17. [Production Deployment](#17-production-deployment)
18. [Dev Scripts & Commands](#18-dev-scripts--commands)
19. [Key Design Patterns & Conventions](#19-key-design-patterns--conventions)
20. [Known Gotchas & Non-Obvious Decisions](#20-known-gotchas--non-obvious-decisions)

---

## 1. Project Overview

**GenXQR** is a full-stack SaaS QR code management platform available at `genxqr.com`.

**Core value proposition:**
- Create **static** and **dynamic** QR codes for URLs, PDFs, videos, vCards, WiFi credentials, social media profiles, business cards, app downloads, image galleries, audio (MP3), menus, WhatsApp, Instagram, Facebook, coupons, UPI payment pages, Google reviews, events and lead/feedback forms.
- Dynamic QR codes have editable destinations, scan tracking with geolocation/device/browser analytics, A/B testing, smart routing rules (by time, device, geo), password protection, scan limits, expiry dates, and custom landing pages.
- Plans: FREE → STARTER → PRO → BUSINESS → AGENCY → ENTERPRISE (gated by `plan-gate.middleware.ts`).
- Team workspaces with OWNER / ADMIN / EDITOR / VIEWER roles.
- Public REST developer API authenticated with API keys (`/v1/...`).
- Admin panel for super-admins to manage users, subscriptions, revenue, abuse, email broadcasts, platform settings.

---

## 2. Monorepo Layout

```
genx-qr/                         ← Repository root
├── backend/                      ← Node.js / Express API
│   ├── prisma/
│   │   ├── schema.prisma         ← Single source of truth for DB schema
│   │   ├── seed.mjs              ← Seeds plan table + super admin user
│   │   └── migrations/           ← Auto-generated Prisma migration files
│   ├── scripts/
│   │   ├── update-geo-db.mjs     ← Downloads MaxMind GeoLite2 DB
│   │   └── vault-setup.sh        ← One-time HashiCorp Vault config (prod secrets)
│   ├── src/
│   │   ├── index.ts              ← Server entry: DB connect, workers, listen
│   │   ├── app.ts                ← Express app: middleware, routes, static files
│   │   ├── config/env.ts         ← Zod-validated env schema
│   │   ├── db/prisma.ts          ← Prisma client singleton
│   │   ├── redis/client.ts       ← ioredis client singleton
│   │   ├── logger/               ← Winston logger (console + file)
│   │   ├── middleware/           ← auth, admin, apikey, error, rate-limit, plan-gate
│   │   ├── routes/               ← One file per feature domain
│   │   ├── services/             ← Business logic, one file per domain
│   │   ├── types/                ← Shared TS type declarations
│   │   ├── utils/                ← Small pure helpers
│   │   └── workers/              ← BullMQ scan + renewal-reminder workers
│   ├── data/                     ← MaxMind .mmdb geo database (gitignored)
│   ├── uploads/                  ← User-uploaded files (served at /uploads/*)
│   ├── .env                      ← Actual secrets (gitignored)
│   └── .env.example              ← Reference for every required variable
├── frontend/                     ← React 19 SPA (Vite + TypeScript + Tailwind)
│   ├── public/                   ← Static assets, manifest.json, robots.txt
│   ├── src/
│   │   ├── main.tsx              ← React entry, QueryClientProvider, i18n init
│   │   ├── App.tsx               ← BrowserRouter + all route definitions; every page is a `lazyPage` (gotcha 25)
│   │   ├── fonts.css             ← The three fonts, self-hosted from assets/fonts/ (gotcha 25)
│   │   ├── index.css             ← Global Tailwind base styles + custom tokens
│   │   ├── assets/               ← Bundled images/icons
│   │   ├── components/
│   │   │   ├── layout/           ← MarketingLayout, DashboardLayout, AdminLayout, Navbar, Footer
│   │   │   ├── ui/               ← badge, button, card, input, select, social-icon, LanguageSwitcher
│   │   │   ├── admin/            ← Admin-specific UI components
│   │   │   └── SEOMeta.tsx       ← react-helmet-async wrapper
│   │   ├── hooks/                ← useTheme, useSubscription, usePlatformStats, useCountUp
│   │   ├── i18n/index.ts         ← i18next setup (HTTP backend + browser detector)
│   │   ├── lib/
│   │   │   ├── api.ts            ← All API functions + TypeScript interfaces (~1700 lines)
│   │   │   └── utils.ts          ← cn() helper (clsx + tailwind-merge)
│   │   └── pages/
│   │       ├── auth/             ← Login, Signup, ForgotPassword, ResetPassword, VerifyEmail, InviteAccept
│   │       ├── marketing/        ← Public marketing + legal pages (17 files)
│   │       ├── dashboard/        ← Authenticated app pages (17 files)
│   │       ├── admin/            ← Admin panel pages (18 files)
│   │       ├── landing/          ← Dynamic QR landing page (LandingPage.tsx + templates/)
│   │       ├── scan/             ← PasswordPage, ExpiredPage
│   │       └── static-qr/       ← StaticGeneratePage (guest-accessible QR creator)
│   ├── vite.config.ts            ← Vite 7 + React plugin + PWA plugin + proxy rules
│   ├── tailwind.config.js        ← Tailwind custom colors, fonts, animations
│   └── postcss.config.js
├── integrations/                 ← Third-party platform integrations
│   ├── zapier/                   ← Zapier app (TypeScript, zapier-platform-core)
│   │   └── src/                  ← 4 triggers + 4 actions + auth + utils
│   ├── make/                     ← Make (Integromat) app (pure JSON manifests)
│   │   ├── app.json              ← App metadata
│   │   └── src/                  ← connections, modules, rpcs, webhooks
│   └── n8n/                      ← n8n community node (TypeScript npm package)
│       ├── credentials/          ← GenXQRApi.credentials.ts
│       └── nodes/GenXQR/        ← GenXQR.node.ts + GenXQRTrigger.node.ts
├── package.json                  ← Root workspace (pnpm) — scripts for both packages
├── pnpm-workspace.yaml           ← Declares backend/* and frontend/* workspaces
├── ecosystem.config.cjs          ← PM2 cluster config for production
├── nginx.conf                    ← Nginx config for genxqr.com
├── dev.ps1                       ← PowerShell dev launcher (opens terminals for FE + BE)
└── dev.bat                       ← Windows batch launcher shortcut
```

---

## 3. Technology Stack

### Backend
| Layer | Technology |
|---|---|
| Runtime | Node.js (ESM, TypeScript compiled with `tsx` in dev, `tsc` for prod) |
| Framework | Express 4 |
| ORM | Prisma 5 (PostgreSQL) |
| Cache / Queue | Redis (ioredis) + BullMQ |
| Auth | JWT (access 15m + refresh 30d via HttpOnly cookie) + Passport (Google OAuth 2.0) |
| Passwords | bcryptjs |
| Email | Resend (primary) + Nodemailer SMTP (fallback) |
| File uploads | Multer (disk storage) |
| QR generation | `qrcode` npm package |
| Geo lookup | MaxMind GeoLite2 via `maxmind` |
| CSV parsing | `csv-parse` |
| ZIP archives | `archiver` |
| Google Drive | `googleapis` |
| Payments | Cashfree Payments (Indian payment gateway) |
| SSO (OIDC) | `jose` — ID-token / JWKS verification for Google + Microsoft |
| Validation | Zod |
| Logging | Winston |
| HTTP logging | Morgan |
| Security | Helmet, express-rate-limit, rate-limit-redis |
| Process manager | PM2 (production) |

### Frontend
| Layer | Technology |
|---|---|
| Framework | React 19 |
| Build tool | Vite 7 |
| Language | TypeScript 5 |
| Styling | Tailwind CSS 3 + tailwindcss-animate |
| Routing | React Router DOM 7 |
| Server state | TanStack Query (React Query) v5 |
| Forms | React Hook Form + Zod resolvers |
| UI primitives | Radix UI (Avatar, Dialog, DropdownMenu, Label, Progress, ScrollArea, Select, Separator, Slot, Switch, Tabs, Tooltip) |
| Icons | Lucide React |
| Charts | Recharts |
| QR rendering | `qr-code-styling` (client-side canvas rendering) |
| QR scanning | `jsqr` (camera-based scanner) |
| i18n | i18next + react-i18next (HTTP backend + browser detector) |
| SEO | react-helmet-async |
| PWA | vite-plugin-pwa (Workbox, autoUpdate, offline cache) |
| File archiving | JSZip |
| Social icons | simple-icons |

---

## 4. Environment Variables

All required variables — see `backend/.env.example` for full reference.

```bash
# Application
NODE_ENV=development
PORT=3001

# Database (PostgreSQL)
DATABASE_URL="postgresql://GenXQR:password@localhost:5432/GenXQR?schema=public"

# Redis (BullMQ + rate limiting)
REDIS_URL="redis://localhost:6379"

# JWT
JWT_ACCESS_SECRET="<64-char hex secret>"
JWT_REFRESH_SECRET="<different 64-char hex secret>"
JWT_ACCESS_EXPIRES_IN="15m"       # default
JWT_REFRESH_EXPIRES_IN="30d"      # default

# Google OAuth (optional — disables Google login if omitted)
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GOOGLE_CALLBACK_URL="http://localhost:3001/api/auth/google/callback"
GOOGLE_DRIVE_REDIRECT_URI=""

# Frontend (CORS allowlist)
FRONTEND_URL="http://localhost:5173"

# Email — Option 1: Resend
RESEND_API_KEY=""
# Email — Option 2: SMTP (fallback)
SMTP_HOST=""
SMTP_PORT="587"
SMTP_USER=""
SMTP_PASS=""
EMAIL_FROM="GenXQR <no-reply@genxqr.com>"

# Payments (Cashfree — the only gateway)
CASHFREE_APP_ID=""
CASHFREE_SECRET_KEY=""                    # also the webhook signing key
CASHFREE_API_BASE="https://sandbox.cashfree.com/pg"   # api.cashfree.com/pg for live
CASHFREE_API_VERSION="2026-01-01"

# MaxMind GeoLite2 (scan geolocation) — free account; without these, no locations
MAXMIND_ACCOUNT_ID=""
MAXMIND_LICENSE_KEY=""

# Cloudflare Turnstile (bot protection on register/login/contact). Optional:
# unset = challenge skipped. SITE key → frontend VITE_TURNSTILE_SITE_KEY, SECRET here.
TURNSTILE_SECRET_KEY=""

# Custom domains (Cloudflare for SaaS). Optional: all three or the feature answers 503.
CLOUDFLARE_API_TOKEN=""
CLOUDFLARE_ZONE_ID=""
CUSTOM_DOMAIN_TARGET=""            # e.g. customers.genxqr.com (the fallback origin)

# Single sign-on, Microsoft (optional; Google SSO reuses GOOGLE_CLIENT_ID/SECRET)
MICROSOFT_CLIENT_ID=""
MICROSOFT_CLIENT_SECRET=""
```

### Frontend `.env.local`
```bash
VITE_API_URL=""                   # empty = same-origin (proxy handles it in dev)
VITE_PUBLIC_BASE_URL=""           # e.g. "https://192.168.1.x:5173" for LAN QR scan testing
```

---

## 5. Backend Architecture

### 5.1 Entry Point & Server Startup

**`backend/src/index.ts`** — startup sequence:
1. Connect PostgreSQL via Prisma
2. Connect Redis
3. Start BullMQ workers (`scan.worker` + `renewal-reminder.worker`)
4. Start Express HTTP server on `PORT` (default `3001`)
5. Register graceful shutdown on `SIGTERM` / `SIGINT`

### 5.2 Express App Configuration

**`backend/src/app.ts`**:
- `trust proxy` = loopback + Cloudflare's published ranges (`config/trusted-proxies.ts`) — the site is
  behind Cloudflare (orange-cloud `genxqr.com`/`www`), and with `trust proxy 1` every `req.ip` was a
  Cloudflare edge, so per-IP limits and scan geo/dedup were shared across visitors. Correct whether
  or not nginx restores the real IP; a forged X-Forwarded-For sent to the origin IP is ignored.
  Refresh the ranges from cloudflare.com/ips-v4 and /ips-v6 if Cloudflare changes them.
- Helmet (CSP disabled in dev)
- CORS — allows `FRONTEND_URL` (both http/https variants) + any `localhost`/private-IP in dev
- `express.json` (1 MB limit) — raw body saved for `/billing/webhook` HMAC verification
- Morgan HTTP logging (skips `/health`)
- Passport initialized (Google strategy registered in `auth.routes.ts`)
- Rate limiter applied to `/api/*`

**Route prefixes:**
| Prefix | Router file | Auth |
|---|---|---|
| `/api/*` | `routes/index.ts` (aggregates all feature routers) | Mixed (per-route middleware) |
| `/v1/*` | `routes/v1.routes.ts` | API key auth (`apikey.middleware.ts`) |
| `/admin-api/*` | `routes/admin.routes.ts` | JWT + admin role |
| `/r/:slug` | `routes/scan.routes.ts` | Public (redirect engine) |
| `/widget.js` | `routes/widget.routes.ts` | Public |
| `/uploads/*` | `express.static` | Public; avatars served inline, others as attachment |
| `/health` | Inline handler | Public |

### 5.3 Route Map — All API Endpoints

#### `/api/auth` → `auth.routes.ts`
- `POST /register` — email+password signup; sends verification email
- `POST /login` — returns JWT access token + sets refresh token cookie
- `POST /logout` — clears refresh token cookie, revokes DB token
- `POST /refresh` — silently exchanges refresh cookie for new access token
- `GET  /verify-email?token=` — marks email as verified
- `POST /resend-verification` — resends verification email
- `POST /forgot-password` — sends password reset link
- `POST /reset-password` — validates token, updates password hash
- `GET  /me` — returns current user profile (requires auth)
- `PATCH /me` — update display name and mobile number (email is NOT changeable here: it needs re-verification and is the key trial eligibility is derived from)
- `PATCH /me/avatar` — upload avatar (multipart/form-data)
- `DELETE /me/avatar` — remove avatar
- `DELETE /me` — delete own account (requires password confirmation)
- `PATCH /preferences` — update notification preferences
- `GET  /preferences` — get notification preferences
- `GET  /google` — initiates Google OAuth flow (Passport)
- `GET  /google/callback` — Google OAuth callback; issues one-time Redis code (or, with two-factor on, `/login?tfa=<challenge>`)
- `POST /2fa/verify {challenge, code}` — second step of a password/Google sign-in; starts the session
- `GET /2fa` · `POST /2fa/setup` · `POST /2fa/enable {code}` · `POST /2fa/disable {code, password}` · `POST /2fa/recovery-codes {code}` — two-factor settings (§7)
- `POST /oauth-token` — exchanges one-time code for access token (single-use, 60s TTL)
- `GET  /gdrive/connect` — initiates Google Drive OAuth
- `GET  /gdrive/callback` — saves Drive tokens to user record
- `POST /gdrive/disconnect` — revokes Drive tokens

#### `/api/static` → `static.routes.ts`
- `POST /generate` — generates static QR code (no account needed), returns PNG buffer or SVG

#### `/api/public` → `public.routes.ts`
- `GET  /qr/:slug` — minimal QR content for the `/l/:slug` landing page (post-scan; 404s if inactive/password-protected)
- `GET  /qr/:slug/calendar.ics` — an EVENT code's calendar file · `POST /qr/:slug/responses {answers, turnstileToken}` —
  an answer to a FORM code (formResponseLimiter + requireTurnstile). All three go through `servableQR` (public.routes):
  host isolation, password access token, and the scan gate — a new public scan-page endpoint must use it too.
- `GET  /stats` — aggregate platform stats for the homepage (`qrCodesGenerated`, `activeBusinesses`, `totalScans` — no uptime figure: there is no SLA)
- `GET  /site-content` — changelog + careers section content (from `PlatformSetting`, with static fallbacks)

Plans live at `GET /api/billing/plans` (in `billing.routes.ts`, unauthenticated despite the `/billing` prefix), not under `/api/public` — a previous version of this doc had that wrong. Job listings have their own router too: `/api/careers` → `careers.routes.ts` (`GET /jobs` public; the rest CV/application-management, admin-only). `/api/support` and `/api/notifications` also exist and aren't detailed here yet.

#### `/api/qr` → `qr.routes.ts`
- `POST /` — create a new QR code (dynamic or static, PLAN-GATED)
- `GET  /` — list user's QR codes (paginated, filterable by type/category/tag/search)
- `GET  /:id` — get single QR code with content + design + files
- `PUT  /:id` — update QR code content + design
- `DELETE /:id` — delete QR code
- `PATCH /:id/toggle` — activate / deactivate
- `GET  /:id/export` — download QR code as PNG (server-side `qrcode` generation)
- `POST /:id/duplicate` — duplicate QR code (PLAN-GATED)
- `GET  /tags` — list all unique tags for the authenticated user

#### `/api/upload` → `upload.routes.ts`
- `POST /file` — upload a file (PDF/MP3/Video/Image) — stores to disk, returns temp URL
- `DELETE /file` — delete an uploaded file by URL

#### `/api/analytics` → `analytics.routes.ts`
- `GET  /global?days=&placeId=` — global analytics across the workspace's codes (+ `byPlace`); with `placeId`, the figures for that one place
- `GET  /:qrId` — per-QR scan analytics (time series, geo, device, browser breakdown)
- `GET  /:qrId/scans?page=&limit=&from=&to=` — the scan log: paged, exact times, from/to are ISO instants (the browser's local days)
- `GET  /:qrId/csv` — the latest 10,000 scans as CSV (incl. place)

#### `/api/folders` → `folder.routes.ts` (workspace-aware; view = qr:view, add = qr:create, rename + move = qr:edit, delete = qr:delete)
- `GET /` (with codeCount) · `POST /` · `PATCH /:id` · `DELETE /:id` (codes stay, unfiled) · `POST /move {ids, folderId|null}`
- `folderId` on QR create/update and `?folderId=<id>|none` on the list (also `/v1`); `GET /v1/folders`

#### `/api/places` → `place.routes.ts` (workspace-aware; view = qr:view, add = qr:create, edit = qr:edit, delete = qr:delete)
- `GET /?days=` (with codeCount, scansInRange, totalScans) · `POST /` · `PATCH /:id` · `DELETE /:id`
- `PUT /api/places/:id/codes {add, remove}` (qr:edit) — "Assign codes": put the owner's codes at a place / take them off it; qr.updated per code
- `POST /api/qr/:id/copy-to-places {placeIds}` — one ACTIVE copy per place, "<name> — <place>", within the QR limit (overflow → `failed`)

#### `/api/billing` → `billing.routes.ts`
- `GET  /subscription` — current plan + subscription status + trial info
- `GET  /usage` — usage counts (QR codes, scans, storage, API calls) vs plan limits
- `GET  /invoices` — paginated invoice history
- `GET  /invoices/:id/download` — invoice PDF (shows coupon and GenXQR credit rows)
- `POST /validate-coupon` — checks a coupon code against a plan/cycle (no redemption)
- `POST /quote` — full checkout price: list → coupon → GenXQR credit → final (`priceCheckout`); a coupon that doesn't apply comes back as `couponError` with the rest still priced
- `GET  /credit` — the user's credit balance (available / pending / next usable date)
- `POST /create-order` — prices the plan server-side (same `priceCheckout`), creates a Cashfree order, returns `paymentSessionId`; when coupon/credit leave < ₹1 it grants the plan with no order instead
- `POST /downgrade` — switch to a lower plan, keeping the current period end
- `POST /verify-payment` — (auth) re-reads an order from Cashfree after the browser returns; ownership-checked
- `POST /cashfree-webhook` — public; HMAC verified against `req.rawBody`; authoritative activation path
- `POST /cancel` — schedules subscription cancellation at period end

#### `/api/agency` → `agency.routes.ts` (agency workspace, OWNER/ADMIN; Agency/Enterprise)
- `GET /clients` (+ pool) · `POST /clients` · `PATCH /clients/:id` (caps, features, client brand) · `DELETE /clients/:id` · `PUT /clients/:id/report {enabled}`
- Public share report: `GET /api/public/report/:token?days=7|30|90` → page `/l/report/:token`

#### `/api/sso` → `sso.routes.ts` (owner's own account; Business+)
- `GET /` settings · `PUT /` domain/provider/default role · `POST /verify` DNS TXT · `POST /link` (Microsoft) · `PUT /enforce` · `DELETE /`
- Sign-in itself: `POST /api/auth/sso/start {email}` → provider URL; `GET /api/auth/sso/callback/:provider`

#### `/api/activity` → `activity.routes.ts`
- `GET  /security` + `/security/export` — the caller's own security history (every plan)
- `GET  /team` + `/team/export` + `/team/actors` — the workspace's activity log (OWNER/ADMIN, owner's plan has `activityLog`)

#### `/api/referrals` → `referral.routes.ts`
- `GET  /me` — the user's referral code (created on first call), balance, referrals (friend emails masked), credit history

#### `/api/apikeys` → `apikeys.routes.ts`
- `GET  /` — list API keys
- `POST /` — create new API key (returns the raw key once; only hash stored)
- `DELETE /:id` — revoke/delete API key

#### `/api/webhooks` → `webhook.routes.ts`
- `GET  /` — list webhooks
- `POST /` — create webhook (URL + event array + auto-generated HMAC secret)
- `PATCH /:id` — update webhook
- `DELETE /:id` — delete webhook
- `POST /:id/test` — send a test payload to the webhook URL

#### `/api/bulk` → `bulk.routes.ts`
- `POST /generate` — bulk QR generation from CSV (PLAN-GATED); returns ZIP of PNGs
- `GET  /download/:jobId` — download the generated ZIP

#### `/api/gdrive` → `gdrive.routes.ts`
- `GET /status` · `GET /auth-url` (+ `/connect`) · `GET /callback` · `POST /disconnect`
- `POST /export/start {qrIds, format}` · `POST /export/:exportId/files/:qrId` (multipart `file`) — Business+ export (§9)

#### `/api/team` → `team.routes.ts`
- `GET  /` — get user's team (one team per user-owner model)
- `POST /` — create a team
- `PATCH /` — update team name
- `DELETE /` — delete team
- `GET  /members` — list team members
- `POST /invite` — invite a member by email (sends email with token)
- `POST /invite/resend/:inviteId` — resend invite email
- `DELETE /invite/:inviteId` — cancel invite
- `PATCH /members/:memberId/role` — change member role
- `DELETE /members/:memberId` — remove member
- `POST /leave` — leave team (non-owner only)
- `GET  /invites/pending` — list pending invites for the team
- `POST /join/:token` — accept invite by token (used on `/invite/:token` page)

#### `/api/report` → `report.routes.ts`
- `POST /` — submit abuse report (optionally by slug or QR ID; authenticated or anonymous)
- `GET  /my-qrs` — list abuse reports filed on the user's own QR codes

#### `/r/:slug` → `scan.routes.ts` (public — QR redirect engine)
- `GET  /:slug` — resolve a QR scan:
  1. Lookup QRCode by slug
  2. Enforce active/expired/password/scanLimit
  3. Log scan (async via BullMQ queue)
  4. Apply smart routing rule or A/B test variant
  5. Redirect (`302`) or render landing page (`/l/:slug`)

#### `/v1/*` → `v1.routes.ts` (API-key authenticated developer REST API)
- `POST /v1/mcp` — GenXQR as an MCP server (`routes/mcp.ts`, built 8 Nov 2026): Streamable HTTP, stateless (a fresh
  `McpServer` per request, JSON responses; GET/DELETE answer 405). Behind the same key/limit/quota as all of /v1, and
  under nginx's existing `/v1/` location (no vhost change). Tools: list/get/create/update/delete codes,
  set_qr_code_active, get_qr_analytics, list_places, list_folders. Every tool needs a `title` and `...READS` or `...CHANGES`
  (both hints; Claude's connector directory requires them, and creating counts as a change). Changes go through `services/api-actions.service.ts`
  (shared with the REST routes) so webhooks + activity log match; audit `metadata.via` = "mcp". Covered by `tests/integration/mcp.test.ts`.
- **OAuth 2.1 for MCP** ("Sign in with GenXQR", built 8 Nov 2026 — claude.ai / ChatGPT connectors): `services/oauth.service.ts`
  (provider) + the MCP SDK's handlers in `routes/oauth.routes.ts`: `/.well-known/oauth-protected-resource/v1/mcp` (RFC 9728),
  `/.well-known/oauth-authorization-server` (RFC 8414; issuer = the site origin from FRONTEND_URL),
  `/v1/oauth/{authorize,token,register,revoke}` (mounted BEFORE the /v1 router; exempt from the site CORS — the SDK sends its own).
  Public dynamic client registration (redirect URIs: https, loopback http, or an app scheme); consent at
  `/app/oauth/authorize` (`/api/oauth/requests/:id`), codes in Redis 10 min single-use bound to client + redirect + PKCE;
  tokens `gxqr_oat_` 1 h / refresh 30 d, sha256-stored, rotated, replay > 30 s ends the grant; resource-bound to /v1/mcp only.
  `requireApiKeyOrMcpToken` accepts them on /v1/mcp (plan apiAccess + blocklist on every use) and sends the
  `WWW-Authenticate: Bearer resource_metadata=…` challenge. Users disconnect apps under API Keys → Connected AI apps
  (`/api/oauth/connections`). Expiry worker `sweepOAuth` drops never-connected clients after a day.
  **nginx: the `/.well-known/oauth-` location in deploy/cloudpanel-vhost-nodejs.conf must be in the live vhost** (manual
  CloudPanel step). Covered by `tests/integration/mcp-oauth.test.ts` (client binding, resource, refresh replay and
  redirect-URI guards break-tested).
- `/v1/qr` — CRUD for QR codes (mirrors `/api/qr` but key-auth; `placeId` on create/update and as a list filter)
- `/v1/places` — the account's places (ids for `placeId`)

#### `/admin-api/*` → `admin.routes.ts` (JWT + ADMIN/SUPER_ADMIN role)
- `/admin-api/dashboard` — aggregated metrics
- `/admin-api/users` — list/search/get/update/delete users, change plan, impersonate, force-verify-email, change-password, send-reminder, `POST /:id/reset-2fa` (SUPER_ADMIN; USER accounts only)
- `/admin-api/qr-codes` — list / deactivate / delete QR codes
- `/admin-api/analytics/signups` — daily signup trend
- `/admin-api/analytics/scans` — daily scan trend
- `/admin-api/revenue` — MRR, ARR, invoices
- `/admin-api/storage` — total storage, by type, cleanup orphans
- `/admin-api/audit` — searchable audit log
- `/admin-api/subscriptions` — list subscriptions, send renewal reminders
- `/admin-api/payments` — list invoices/payments
- `/admin-api/abuse/reports` — list/resolve abuse reports
- `/admin-api/abuse/blocklist` — add/remove/list blocklisted domains, IPs, emails, users
- `/admin-api/email/logs` — email send history
- `/admin-api/email/broadcast` — send email to a user segment
- `/admin-api/settings` — get/update `PlatformSetting` key-value store
- `/admin-api/support/tickets` — list/get/update support tickets
- `/admin-api/support/contact` — contact-form messages (`ContactMessage`, no account needed; stored since 17 Nov 2026): list, `/count` (NEW, added to the Support badge), get (+ any account with that address), `POST /:id/replies` (emails the sender, Reply-To support; not recorded if the email fails), PATCH status NEW/REPLIED/CLOSED + notes, DELETE (SUPER_ADMIN). Admin → Support has Tickets | Contact messages tabs; the support email links `?contact=<id>`. Privacy §1 and §7 mention it.
- `/admin-api/coupons` — list / get / create / update (PUT) / delete coupons
- `/admin-api/referrals` — list (`?status=signed_up|pending|credited|cancelled`); `POST /:id/cancel {reason}` voids both rewards

### 5.4 Middleware Stack

| File | Purpose |
|---|---|
| `auth.middleware.ts` | Extracts + verifies JWT Bearer token; attaches `req.user` |
| `admin.middleware.ts` | Requires `req.user.role === ADMIN or SUPER_ADMIN` |
| `apikey.middleware.ts` | Verifies API key hash from `Authorization: Bearer gxqr_...`; attaches `req.user` |
| `plan-gate.middleware.ts` | Checks user's active plan against a feature flag list before route handlers |
| `rateLimit.middleware.ts` | `apiLimiter` (general /api). Auth limiters are ONE COUNTER PER ACTION per IP (login, register, recovery, qr-password, account, refresh=300) plus `accountAttemptLimiter` per EMAIL on login/forgot — they used to share one 10/15-min counter incl. /refresh, which logged out shared-IP offices (23 Oct 2026). Every per-IP key goes through `ipRateKey` (utils/rate-key.util.ts): IPv6 is counted per /64, or one client rotating its own addresses has no limit — also used by the counted-scan rate and scan dedupe. |
| `workspace.middleware.ts` | `withWorkspace` resolves `X-Workspace-Id` → `req.workspace = { ownerId, actorId, role }`; `requireWorkspacePermission(action)`; scope data with `wsOwner(req)`. See §13. |
| `error.middleware.ts` | Global error handler: Zod → **422**, `AppError` → its status, MulterError → 413/400, any other error carrying a 4xx `status` (body-parser: bad JSON 400, too large 413) → that status; everything else 500. It does NOT map JWT or Prisma errors — throw `AppError` (a plain Error with `.status` used to 500). Hand-thrown validation failures should use 422. |

### 5.5 Services Layer

All business logic lives in `src/services/`. Services return raw data; routes handle HTTP response serialization.

| Service | Responsibilities |
|---|---|
| `auth.service.ts` | Register, login, JWT issuance, refresh, token revocation, Google OAuth, password reset, email verification |
| `qr.service.ts` | Create/update/delete QR codes, generate PNG/SVG (server-side qrcode lib) |
| `scan.service.ts` | Resolve scan slug, apply routing/AB-test logic, record scan with geo data |
| `analytics.service.ts` | Aggregate scan data (time-series, geo, device, browser breakdown) |
| `billing.service.ts` | Cashfree order creation, payment verification, webhook processing, subscription creation/cancel, usage calculation |
| `cashfree.service.ts` | Cashfree REST client: create order, get order, webhook signature verification |
| `email.service.ts` | HTML email templates, Resend SDK / Nodemailer fallback, EmailLog writes |
| `bulk.service.ts` | CSV parsing → batch QR generation → ZIP archive |
| `geo.service.ts` | IP-to-geo lookup using MaxMind mmdb. Downloads GeoLite2-City from MaxMind itself (basic auth with `MAXMIND_ACCOUNT_ID`/`MAXMIND_LICENSE_KEY`, SHA-256 verified) — no mirror; refreshed weekly by the expiry worker under a Redis lock (30 downloads/day limit), readers reload when the file changes. GeoLite licence: keep the MaxMind credit (`GeoAttribution`, under location charts) and stop using old releases within 30 days. |
| `apikeys.service.ts` | Create/list/revoke API keys; hash storage |
| `webhook.service.ts` | Deliver webhook payloads (HMAC signed) + log deliveries |
| `gdrive.service.ts` | OAuth flow, folder creation, file upload to Drive |
| `audit.service.ts` | Write/query audit log entries |
| `limit-notification.service.ts` | Check usage thresholds → send 80%/100% limit warning emails |
| `renewal-reminder.service.ts` | Send 7-day/3-day/1-day/expired renewal reminder emails |
| `team.service.ts` | Team/invite CRUD, invite accept flow, legacy PlatformSetting→Team migration |
| `admin-users.service.ts` | Admin user management: list/detail/update, plan change, delete, impersonate, force-verify, force-password, manual reminder |
| `admin-platform.service.ts` | Admin dashboard metrics, system health probes, QR admin actions, all analytics trends, revenue, storage, audit log, subscriptions, payments |
| `admin-moderation.service.ts` | Abuse reports, blocklist, email logs, broadcast, platform settings (owns `DEFAULT_SETTINGS`) |
| `admin-support.service.ts` | Support tickets, job postings, job applications, CV path resolution |

### 5.6 BullMQ Workers

| Worker | Queue name | Trigger | Job |
|---|---|---|---|
| `scan.worker.ts` | `scan-processing` | Every QR scan | Records `QRScan`, upserts `QRScanDaily`, increments `QRCode.scanCount`, fires webhooks, checks scan limits, fires limit notifications |
| `renewal-reminder.worker.ts` | Cron-based | Daily at midnight | Queries subscriptions expiring in 7/3/1 days → sends reminder emails; deduped by `RenewalReminder` table |
| `subscription-expiry.worker.ts` | `subscription-expiry` | Every 10 min (BullMQ scheduler) | Expires lapsed paid plans/trials → FREE + pauses stored codes; sends notice/expired emails; resumes codes for accounts entitled again (§8 "Expiry"). Also settles stale checkout holds (§8), deletes uploads unattached for 24 h (§9), refreshes GeoLite weekly and fills missing user locations (§12), and sends the trial onboarding emails (below). |
| `weekly-digest.worker.ts` | `weekly-digest` | Mondays 09:00 IST (BullMQ scheduler, tz Asia/Kolkata) | Sends last week's analytics digest to opted-in owners with scans (`engagement-email.service.ts`) |
| `webhook-retry.worker.ts` | `setInterval` (60s) | Failed deliveries | Scans `WebhookDelivery` rows where `success=false` and `nextRetryAt <= now`; retries with exponential backoff (30s → 2m → 8m → 32m), max 5 attempts |

**Trial onboarding emails** (built 16 Nov 2026, `services/onboarding-email.service.ts`). Before this a new trial heard
nothing between the verification email and the "7 days left" reminder. Three emails by trial age, each only inside its
window: `welcome` days 0–3, `first_code` days 2–5 (no code → where to start with `/app/create?type=…` links; codes but
no scans → test-and-print tips; already scanned → not sent), `explore` days 5–7 (their counts + plans). Verified USER
accounts only, not blocked, not members of someone else's team, ≥ 20 h apart, pref `gettingStartedTips`; dedupe =
LimitAlert `onboarding`/step (a failed send deletes its row to retry). The 7/3/1-day reminders for a TRIALING
subscription now use `buildTrialEndingEmail` (no card on file, what pauses, and Starter vs Pro from `trialUsage` —
codes, scan pace, Pro-only features in use), not the paid "renew" wording. Plan figures come from PLAN_LIMITS /
PLAN_PRICES_INR, never typed into copy. Covered by `tests/integration/onboarding-emails.test.ts` (gap, team and
preference-merge guards break-tested). `PATCH /api/auth/preferences` is partial and merged over the stored prefs,
so an old dashboard tab can't fail or reset a newer key.

### 5.7 Redis Client

Single ioredis instance in `src/redis/client.ts`. Used for:
- Rate limiter store (`rate-limit-redis`)
- BullMQ job queues
- Google OAuth one-time code cache (60-second TTL)

---

## 6. Database Schema (Prisma / PostgreSQL)

Schema at: `backend/prisma/schema.prisma`

### 6.1 Enums

| Enum | Values |
|---|---|
| `Role` | USER, ADMIN, SUPER_ADMIN |
| `PlanName` | FREE, STARTER, PRO, BUSINESS, AGENCY, ENTERPRISE |
| `SubscriptionStatus` | ACTIVE, CANCELLED, PAST_DUE, TRIALING, PAUSED |
| `QRType` | URL, PDF, VIDEO, LINKS, SOCIAL_MEDIA, VCARD, IMAGE_GALLERY, BUSINESS, APP, MP3, MENU, WIFI, WHATSAPP, INSTAGRAM, FACEBOOK, COUPON, UPI, GOOGLE_REVIEW, EVENT, FORM |
| `QRCategory` | STATIC, DYNAMIC |
| `FileType` | PDF, MP3, VIDEO, IMAGE |
| `DeviceType` | MOBILE, TABLET, DESKTOP, UNKNOWN |
| `TicketStatus` | OPEN, IN_PROGRESS, RESOLVED, CLOSED |
| `TicketPriority` | LOW, MEDIUM, HIGH, URGENT |
| `TeamRole` | OWNER, ADMIN, EDITOR, VIEWER |

### 6.2 Models & Relationships

```
User
  ├── Subscription (1:1) ──▶ Plan
  ├── QRCode[] (1:N)
  │     ├── QRContent (1:1)           ← flexible JSON data blob
  │     ├── QRDesign (1:1)            ← colors, dot styles, logo, frame
  │     ├── QRFile[]                  ← uploaded PDF/MP3/Video/Image
  │     ├── QRScan[]                  ← individual scan events
  │     ├── QRScanDaily[]             ← aggregated daily counts (upserted)
  │     ├── SmartRoutingRule[]        ← condition-based URL routing
  │     ├── ABTestVariant[]           ← A/B test split URLs
  │     └── AbuseReport[]
  ├── ApiKey[]
  ├── Webhook[]
  │     └── WebhookDelivery[]
  ├── RefreshToken[]                  ← id = jti; hashed; revocable
  ├── PasswordResetToken[]            ← hashed, single-use, expires
  ├── EmailVerificationToken[]
  ├── Invoice[]
  ├── AuditLog[]
  ├── SupportTicket[]
  ├── Team[] (as owner)  ──▶ TeamMember[], TeamInvite[]
  └── TeamMember[] (as member)

Standalone tables:
  Blocklist            ← domain/ip/email/user bans (blockCount → permanent at 3)
  LimitAlert           ← dedup-key for 80%/100% limit emails
  RenewalReminder      ← dedup-key for renewal reminder emails
  EmailLog             ← every outgoing email logged
  PlatformSetting      ← key-value store for changelog, careers, feature flags
```

**Important QRCode fields:**
- `slug` — unique, URL-safe identifier embedded in QR codes; used in `/r/:slug`
- `category` — STATIC (data encoded in QR itself) vs DYNAMIC (redirect through `/r/:slug`)
- `isActive`, `activeFrom`, `activeUntil`, `scanLimit` — scheduling/expiry
- `isPasswordProtected` + `passwordHash` — password-protected scans
- `abTestEnabled`, `abTestSplitPct` — A/B test config
- `fbPixelId`, `gaId` (G- Analytics or AW- Google Ads), `gtmId`, `linkedinPartnerId`, `tiktokPixelId` — pixels fired on
  the `/r/:slug` redirect trampoline (redirect scans only, not landing pages); each ID is format-validated because it
  is written into an inline script, and every host is in `pixelPageCsp` (LinkedIn/TikTok added 7 Nov 2026)
- `fallbackUrl` — used when QR is expired/inactive but should redirect somewhere

---

## 7. Authentication System

**Flow:**
1. `POST /api/auth/login` → returns `accessToken` (JWT, 15 min) + sets `refreshToken` HttpOnly cookie (30 days)
2. Frontend stores `accessToken` in `localStorage`
3. All authenticated requests: `Authorization: Bearer <accessToken>`
4. On 401: `apiFetch` automatically calls `POST /api/auth/refresh` (sends cookie) → gets new `accessToken`
5. Refresh fails → `clearClientSession()` + redirect to `/login`

**Google OAuth:**
- Only Google-verified emails are accepted (`googleProfileToUser`). Linking Google to an existing
  account found by email that was never verified strips its password, sessions and pending
  verification/reset tokens — otherwise anyone could pre-register a victim's address (22 Oct 2026).
- Drive's OAuth `state` is signed with a key derived from the access secret, and
  `verifyAccessToken` requires the sub/email/role claims: the state used to work as a login token.

1. User clicks "Login with Google" → `GET /api/auth/google` → Passport redirect
2. Google callback → backend generates a **one-time Redis code** (60s TTL)
3. Backend redirects to frontend: `http://localhost:5173/app/dashboard?oauth_code=<code>`
4. `DashboardLayout.tsx` detects `oauth_code` param → calls `POST /api/auth/oauth-token`
5. Backend exchanges code for access token; returns it; frontend stores in localStorage
6. `useRef` guard prevents double-exchange in React 18 Strict Mode

**Two-factor sign-in** (built 7 Nov 2026, `services/two-factor.service.ts`, `utils/totp.util.ts`, Settings card
`components/dashboard/TwoFactorSettings.tsx`, login step `components/auth/TwoFactorStep.tsx`). Any account, any plan.
- Authenticator-app codes (TOTP, RFC 6238, own implementation) + 10 one-time recovery codes (sha256). A code is
  accepted once (`User.twoFactorLastStep`); recovery codes are consumed with a conditional update.
- `loginUser` / `handleGoogleOAuth` return `{ twoFactorUserId }` instead of tokens; the route issues a Redis
  challenge (5 min, 5 wrong codes, counted atomically) and `POST /2fa/verify` starts the session via
  `startVerifiedSession`. Google sign-in redirects to `/login?tfa=<challenge>`. **SSO sign-ins skip two-factor**
  (decided: the company's identity provider runs its own). The admin login page uses the same step.
- The secret is AES-256-GCM encrypted with a key HKDF-derived from `JWT_ACCESS_SECRET`. **Rotating
  JWT_ACCESS_SECRET makes every stored secret unreadable** — those users must sign in with a recovery code (or a
  SUPER_ADMIN resets their two-factor), so plan for that before rotating it.
- The owner is emailed (`sendSecurityNotice`, email.service) when two-factor is turned on/off, recovery codes are remade,
  support resets it, or an AI app is connected (OAuth consent) — fire-and-forget, the app name escaped (anyone can register one).
- Turning it off needs a code AND the password (when the account has one). Settings actions are rate-limited
  per IP (`twoFactorLimiter`) and per account (10 wrong codes / 15 min). Covered by `tests/integration/two-factor.test.ts`
  (RFC test vectors; the login and replay guards break-tested). Migration `20261107120000_two_factor`.

**Token storage pattern:**
- `access_token` → `localStorage`
- `user` (AuthUser JSON) → `localStorage`
- Refresh token → HttpOnly cookie only (never accessible to JS)

**Impersonation (Admin feature):**
- Admin clicks "Impersonate" on user detail page
- `POST /admin-api/users/:id/impersonate` → returns short-lived token
- Frontend stores original admin context in `localStorage.impersonation_context`
- Impersonated token written to `localStorage.access_token`
- Banner shown in dashboard; "Stop Impersonation" restores admin token

---

## 8. Billing System (Cashfree)

Cashfree Payments is the **only** payment gateway. There is no PayU, no Stripe,
and no dual-gateway abstraction — do not add fallbacks for other providers.

**Plans pricing in `Plan` DB model** (seeded via `prisma/seed.mjs`):
- Prices stored in paise (INR × 100) and USD cents
- Two billing cycles: `monthly` and `yearly`

**Checkout flow:**
1. Frontend calls `POST /api/billing/create-order` with `planName` + `billingCycle`
2. Backend looks the price up from `PLAN_PRICES_INR` — the client never sends an
   amount — and calls Cashfree `POST /pg/orders`, tagging the order with
   `userId` / `planName` / `billingCycle` in `order_tags`
3. Backend returns `paymentSessionId`; the frontend hands it to the Cashfree JS
   SDK (`@cashfreepayments/cashfree-js`, npm not CDN — the CSP is `script-src 'self'`),
   which navigates the tab to Cashfree's hosted checkout
4. Payment is then confirmed by **two independent paths**, either of which may
   arrive first:
   - `POST /api/billing/cashfree-webhook` — Cashfree's signed server-to-server
     call. Authoritative: fires even if the user closes the tab.
   - `POST /api/billing/verify-payment` — triggered when the browser returns to
     `/app/billing?cf_order_id=…`. Gives instant feedback; ownership-checked.
5. Both funnel into `activateSubscriptionForOrder()`, which **always re-reads the
   order from Cashfree's authenticated API** rather than trusting any payload,
   verifies `order_status === "PAID"` and that the amount matches the plan price,
   then creates/updates `Subscription` and writes the `Invoice`

**Why it is safe to expose the webhook publicly:** authenticity comes from
`base64(HMAC-SHA256(x-webhook-timestamp + rawBody, CASHFREE_SECRET_KEY))`. A valid
signature proves Cashfree sent the message — not that its contents are true — which
is why the order is re-fetched regardless. `Invoice.cashfreeOrderId` is UNIQUE and
is the idempotency key: if the webhook and the browser-return verification race,
the loser hits P2002 and its whole transaction rolls back, so one payment can never
grant two billing periods.

A P2002 counts as "already processed" ONLY if that order's Invoice exists; anything else is
rethrown so the webhook answers 500 and Cashfree retries (24 Oct 2026). Activation used to
read "no subscription" and then create one, while subscription rows are also created OUTSIDE
the purchase lock (sign-up trial in the background, `getOrCreateSubscription`): the create hit
P2002, was taken for "already processed", and the payment was acknowledged but never applied.
Rows are now inserted with `createMany({ skipDuplicates: true })` (ON CONFLICT DO NOTHING) and
then updated. Covered by `tests/integration/activation-race.test.ts`.

**Expiry** (`services/subscription-expiry.service.ts`, decided 17 Oct 2026). There is
no auto-debit, so renewing means paying again. Until this existed, nothing acted on
`currentPeriodEnd` — one payment bought a plan forever. Now:
- **No grace period.** When a paid period or trial ends, the account drops to FREE
  and ALL its active stored codes are paused (`isActive=false`, `pausedForBilling=true`) —
  STATIC included since 22 Oct 2026: a stored code always prints as `/r/<slug>` whatever
  its category, so exempting STATIC gave API users permanent editable codes for free.
  Scanners get the "deactivated" page or the code's `fallbackUrl`.
- Paying again (or an admin granting a plan) resumes exactly the `pausedForBilling`
  codes. A code the owner turned off stays off. `toggleQR` refuses (403) to switch a
  `pausedForBilling` code on, so the pause can't be bypassed from the dashboard or `/v1`.
- Two triggers, one function (`expireSubscription`, idempotent via a conditional
  update): `getUserPlanLimits` on any authenticated request, and the 10-minute worker.
- `Subscription.codesPauseAt` is a one-time notice deadline: accounts already lapsed
  when this shipped (incl. old trials still holding active codes) got 7 days' notice,
  set by migration `20261017130000`. While it is in the future, the account is not lapsed.
- The "expired" email is sent by the expiry service, not the renewal-reminder job,
  so it can say what actually happened.
- Admin plan changes set a 1-month period, so admin-granted plans now expire too — unless the SUPER_ADMIN ticks
  "Never expires" (`noExpiry`, paid plans only; built 4 Nov 2026 for the non-expiring test account Zapier's review
  requires at integration-testing@zapier.com). Stored as `currentPeriodEnd` = `NO_EXPIRY_PERIOD_END` (31 Dec 2099,
  subscription-state.ts), not NULL, so expiry/reminders/quota need no special case; the UI shows "Never" (`isNoExpiry`).
  Such an account counts as "paid" in the admin state. A later ordinary plan change goes back to one month.
- **`Subscription.status` is not the state** (24 Oct 2026). Only ACTIVE and TRIALING are ever written;
  CANCELLED / PAST_DUE / PAUSED never are (cancelling = `cancelAtPeriodEnd`), and an expired plan becomes FREE
  with status ACTIVE. The admin panel shows `subscriptionState()` (services/subscription-state.ts): trial, paid,
  cancelling, notice, ending, free — same rules as `isLapsed`, with a matching `subscriptionStateWhere` for list
  filters (kept in step by tests/integration/subscription-state.test.ts). Never show or filter on raw status.
  The dashboard's "Active subscriptions" = paid + cancelling (it used to count every free account).

**Coupons** (`services/coupon.service.ts`, admin CRUD in `admin-coupons.service.ts` +
`/admin/coupons`). The client only ever sends a CODE; `quoteCoupon` prices it from the
coupon record and `PLAN_PRICES_INR`, and checkout tags the order with `expectedPaise`, which
activation bounds (≤ list price, ≥ ₹1) before comparing with what Cashfree collected.
Redemptions are written in the activation transaction, unique per order id. Every renewal is
a fresh checkout, so a code can apply to renewals too — `maxRedemptionsPerUser` (default 1)
limits that. Since 21 Oct 2026:
- **Free coupons:** a code leaving < ₹1 makes the purchase free — `grantFreePeriodWithCoupon`
  grants the plan with no Cashfree order (synthetic `genxqr_free_…` id, ₹0 invoice, no phone
  needed) through the same `applyPurchasedPeriod` as paid activation, with coupon limits
  enforced strictly in the transaction (`recordRedemption(…, { strict: true })`).
- **Coupon links:** `?coupon=CODE` on any page is kept 30 days (`lib/couponLink.ts`, latest
  link wins) and applied when checkout opens on `/app/billing`; admins copy links per code.

**Checkout holds** (security audit, 22 Oct 2026 — `billing.service.ts` "Checkout holds"). A paid
order's coupon use (`CouponRedemption` row) and credit (REDEMPTION `CreditEntry`) are written
when the order is CREATED, strictly (per-user advisory locks), and confirmed at activation.
Before this they were recorded only on payment, so one single-use coupon or one credit balance
could be priced into any number of open orders and every one paid (12 months of PRO for 12 × ₹1).
- A hold = such a row whose order has no `Invoice`. It is released (row deleted + coupon
  counter decremented / credit entry voided) only when Cashfree says the order is EXPIRED or
  TERMINATED — never on a guess. PAID → the order is activated (catches missed webhooks).
- A new checkout first TERMINATES the user's own held orders (`terminateOrder`, Cashfree
  PATCH; termination can be refused, so the returned status decides). `/quote` and
  `/validate-coupon` preview as if that release will succeed (`assumeReleased`/`ignoreOrderIds`).
- `releaseStaleCheckoutHolds` runs in the 10-minute expiry worker for holds older than
  `ORDER_EXPIRY_MINUTES` + 5. A late payment after release is still honoured (re-recorded).
- A coupon with a held redemption counts as redeemed, so it can't be hard-deleted mid-checkout.

**Referral programme + credit** (`services/referral.service.ts`, decided 21 Oct 2026).
- Every user has a code (`User.referralCode`, made on first visit to `/app/referrals`).
  `?ref=CODE` is kept 60 days (`lib/referralLink.ts`) and sent at sign-up (register body /
  Google start URL → `oauth:ref:<state>`); `attachReferralAtSignup` records a `Referral` for
  NEW accounts only, refusing the referrer's own inbox (same `normalizedEmail` rule as trials).
- A referrer refers each PERSON once: `Referral.refereeEmailHash` (sha256 of the normalised
  inbox) is UNIQUE with `referrerId`, so an alias or a deleted-and-recreated account is not
  recorded again, even in a race. The row outlives the referee (`refereeId` → SetNull, shown
  as "Deleted account"). A *different* referrer can still refer that person's new account.
  The programme's rules are public in Terms §4, the FAQ + Pricing FAQ, the Refund policy §10
  and the Privacy policy (masked email shown to referrer, hash kept after deletion) — keep
  all of them in step with the code.
- The referee's FIRST paid purchase qualifies it (`qualifyReferralInTx`, inside the
  `applyPurchasedPeriod` transaction): both sides get `REFERRAL_REWARD_PERCENT` (20) of what was
  actually paid — after coupon and credit, so ₹0 purchases earn nothing — as `CreditEntry`
  rows usable after `REFERRAL_HOLD_DAYS` (15; refund window is 7).
- Credit is a ledger (`CreditEntry`): balance = sum of unvoided entries whose `availableAt`
  has passed. `priceCheckout` applies it after the coupon; paid orders carry a bounded
  `creditPaise` tag and spend it at activation (REDEMPTION, unique per order); free grants
  re-check the balance under `pg_advisory_xact_lock`. Shown on invoices as "GenXQR credit".
- A refund that fully refunds a referral's qualifying purchase voids both rewards automatically
  (`refund.service` → `voidReferralForOrderInTx`); spent credit → negative balance. An admin can
  still cancel manually at `/admin/referrals`.
- No cash payouts: they would need Cashfree Payouts (separate activation) and §194R TDS.

**Refunds** (`services/refund.service.ts`, decided 25 Oct 2026). There is no refund UI in Cashfree→
GenXQR by default, so before this every revenue figure counted refunded money as earned. Now:
- A refund done in the Cashfree dashboard arrives as a webhook (`REFUND_STATUS_WEBHOOK`, matched by
  `/REFUND/i` in `processCashfreeWebhook`); it is RE-FETCHED from Cashfree (`getRefund`) and only a
  `refund_status === "SUCCESS"` is recorded — same trust model as a payment. `Refund.cashfreeRefundId`
  is UNIQUE = the idempotency key.
- **Cashfree's dashboard offers NO refund event in its webhook setup for this account** (checked 25 Oct
  2026: the event list is payments only). So the main path is a reconciliation sweep, `reconcileRefunds`, in
  the 10-minute expiry worker: it asks `GET /orders/{id}/refunds` (`getOrderRefunds`) for paid orders from
  the last `REFUND_RECONCILE_DAYS` (60), `REFUND_RECONCILE_BATCH` (25) per run, least recently checked first
  (`Invoice.refundCheckedAt`, stamped even on failure). Same recording path and idempotency as the webhook,
  so a refund made in Cashfree shows up within about 10 minutes. The webhook branch stays for if Cashfree
  ever enables refund events. Migration `20261025150000_refund_reconcile`.
- A SUPER_ADMIN can also record one at `POST /admin-api/payments/:invoiceId/refund` (a backup / for
  past refunds / corrections). It does NOT call Cashfree — the money moves there; this records it.
- Partial refunds are supported and capped at the amount paid. `Invoice.refundedAmount` is the running
  total, so EVERY revenue query is `amount - refundedAmount`: dashboard MRR, `getRevenue` MRR/ARR +
  `refundedTotal`, the revenue trend, per-source and per-country revenue, and the payments list.
  If you add a new revenue sum, net it too.
- Access: only a manual refund with `revokeAccess: true` drops the account to FREE and pauses its codes
  (`revokeToFreeForRefund`); a webhook refund just corrects the money (no one is choosing at that moment).
- Covered by `tests/integration/refunds.test.ts`. Migration `20261025140000_refunds` (Refund table +
  `Invoice.refundedAmount`/`refundedAt`).

**Custom domains** (`services/custom-domain.service.ts` + `cloudflare.service.ts`, built 31 Oct 2026).
Codes print as `https://qr.brand.com/r/<slug>` instead of genxqr.com.
- **Proof of ownership first** (11 Nov 2026): a new domain is `unverified` and NOT registered with Cloudflare until
  TXT `_genxqr.<hostname>` = `genxqr-domain=<token>` is in DNS (`ownershipRecord`: an HMAC of owner + hostname, so
  re-adding asks for the same record). Cloudflare's own check passes whenever the CNAME points at us, which let any
  account claim a former customer's leftover CNAME or reserve a brand's hostname. An unverified claim never blocks
  another account (the newer claim replaces it) and is dropped after 7 days. Domains active before this were not re-checked.
- Cloudflare for SaaS: the customer then adds ONE CNAME to `CUSTOM_DOMAIN_TARGET` (the zone's fallback origin);
  Cloudflare issues HTTPS (HTTP validation) and proxies to us, so the origin stays hidden. First 100 hostnames are
  free on any Cloudflare plan, then $0.10/month each. The 10-minute expiry worker re-checks `pending` domains.
- Caps: `PLAN_LIMITS.customDomainsLimit` — Pro 1, Business 5, Enterprise 25. Added under a per-owner advisory lock.
- **Isolation**: on a customer host ONLY that account's codes resolve (`resolveScanHost` → `resolveQRScan`'s
  `ownerId`, checked before anything is counted), plus `/api/public/qr` and POST `/r/:slug/password`. Branding there
  is the DOMAIN OWNER's whatever the slug. genxqr.com serves every code; any of an owner's domains serves any of
  their codes, so changing a code's domain never breaks a print.
- **The host is read from the raw `Host` header (`requestHost` in scan.routes), never `req.hostname`**: with trust
  proxy on, `req.hostname` honours `X-Forwarded-Host`, which passes through Cloudflare and nginx — a forged one
  would make a customer host look canonical and serve anyone's code under their brand. Tested.
- Plan no longer includes custom domains → scans on that host 302 to the same code on genxqr.com (`lapsed`), and
  `/api/public/*` serves NOTHING there (`servableQR` treats lapsed as foreign; branding = GenXQR's). Every place that
  switches on `resolveScanHost(...).kind` must handle `lapsed` — treating it as canonical served any account's page
  on that brand's domain.
- Every scan URL comes from `scanUrlFor` (backend; also `scanUrl` on every QR response) / `scanUrlOf` (frontend) —
  downloads, detail page, bulk ZIP, Drive export, widget. Never build `/r/<slug>` by hand.
- nginx: `deploy/custom-domains-vhost.conf` is a SEPARATE CloudPanel site (customers.genxqr.com) with a catch-all
  `server_name`; it serves only scan pages, `/api/public/`, uploads and assets — dashboard, login, admin and the
  service worker are 404 there. GA/Clarity don't load on customer hosts (`onOwnSite` in lib/site.ts).
- Account deletion releases the hostnames from Cloudflare (`releaseAccountDomains`). Covered by
  `tests/integration/custom-domains.test.ts`; migration `20261031120000_custom_domains`.

**Unlimited scans from Pro up; fewer codes** (decided 9 Nov 2026 from competitors — Hovercode, QR TIGER, QR Code
Generator PRO's mid tiers don't cap scans). Pro 250 → 150 codes, Business 2,000 → 1,000 (its bulk batch 5,000 → 1,000),
scans unlimited on Pro/Business/Agency/Enterprise = `UNLIMITED_SCANS` (999,999,999); `hasScanCap(limit)` is the only test
for "enforced" (0 and UNLIMITED_SCANS are not) — the quota stores 0 for both, `/billing/usage` sends `scans.limit: -1`.
Starter keeps 5,000/month, enforced as below. Subscriptions on Pro/Business when it shipped keep the old code limit via
`Subscription.legacyQRLimit` + `legacyQRLimitPlan` (`withLegacyQRLimit`), only while on that plan. Agency clients get
unlimited scans; their stored `maxScansPerMonth` is ignored and the Clients page no longer asks for it. Fair use: Terms §3
(automated/artificial traffic). Migration `20261109100000_unlimited_scans` (also updates the `plans` rows the billing
cards read). Covered by `tests/integration/unlimited-scans.test.ts`.

**Monthly scan quota — ENFORCED** (`services/scan-quota.service.ts`, decided 18 Oct 2026).
`PLAN_LIMITS.scanLimitPerMonth` is a hard limit: once reached, `resolveQRScan` returns
`reason: "limit"` (fallbackUrl honoured) until the window resets or the plan is upgraded.
The window is a month anchored on `currentPeriodStart` (yearly plans get the monthly
allowance month by month). Counted in Redis per account per window (seeded from Postgres),
UNIQUE scans only — one per device (IP + UA) per code per 4 h (decided 23 Oct 2026; counting
repeats let a script reload one printed code and switch off a customer's codes for the month).
Key `scanquota:v2:count:*`. Also one IP is counted at most `SCAN_RATE_PER_MINUTE` (10) /
`SCAN_RATE_PER_DAY` (100) times per code (`withinScanRate`, scan.service): beyond that the scan
still REDIRECTS but is not counted, logged or webhooked — never refuse a scan, a venue's Wi-Fi
shares one IP. Per-code `scanLimit` still counts every scan (within that rate). FREE (limit 0) is not enforced — expiry handles those accounts.
Fails open on Redis/DB errors. The billing usage figure and the 80%/100% emails use the
same window. Invalidate with `invalidateScanQuota(userId)` on any plan/period change.

**Scan history retention** (decided 18 Oct 2026): kept while a plan/trial is live and for
3 months after the account drops to FREE (`Subscription.lapsedAt`), then the expiry
worker purges scans, daily rollups and per-code counters (codes stay, paused).
`analyticsRetentionDays` no longer exists — there are no per-plan history limits.

---

## 9. File Upload & Storage

- Files stored in `backend/uploads/` directory (under `UPLOAD_BASE` constant in `upload.routes.ts`)
- Sub-folders: `avatars/`, `qr-files/`
- `Multer` disk storage; file size limits enforced in route
- Files served at `/uploads/*` by Express static middleware
  - Avatars: `Content-Disposition: inline` (must render in `<img>`)
  - All other uploads: `Content-Disposition: attachment` + restrictive CSP
- `QRFile` model tracks DB reference (fileUrl, mimeType, sizeBytes as BigInt, thumbnailUrl, driveFileId)
- BigInt serialized to Number via `(BigInt.prototype as any).toJSON = () => Number(this)` in `app.ts`
- **Google Drive export** (built 9 Nov 2026, `PLAN_LIMITS.driveExport` — Business, Agency, Enterprise; connecting is gated
  too). Replaced a JSON-only export that every plan had. `services/gdrive.service.ts` + `lib/driveExport.ts`: `start` checks
  every code is the CALLER's own (personal feature — no workspace), makes "GenXQR Exports/GenXQR export <IST date>" with
  `codes.csv` (csvCell; name, type, status, scan_url, destination, scans, folder, place, image_file) and names one file per
  code (name + slug). The BROWSER draws each code with `renderQRDownload` (frames/logos only exist client-side) and POSTs it;
  the server checks the magic bytes for the chosen format (png/svg/pdf), claims the code with Redis HDEL (once each, 2 h
  session bound to the user) and streams it to Drive. UI: Settings card (format + "Export all", ≤ 1,000) and "Save to Drive"
  on selected codes in My QR Codes (PNG). Scope `drive.file` (only files GenXQR creates). Needs `GOOGLE_DRIVE_REDIRECT_URI`
  + that URI on the Google OAuth client + the Drive API enabled — not verified on production yet.
  Covered by `tests/integration/drive-export.test.ts` (Google stubbed; ownership, owner-bound session, once-only break-tested).
- **Storage accounting** (`services/uploads.service.ts`, security audit 22 Oct 2026). Every upload
  writes a `PendingUpload` row with the size/MIME the SERVER measured. The quota
  (`storageUsedBytes`) = attached `QRFile` bytes + pending bytes; attaching (`resolveAttachments`)
  takes size/type from that row or the owner's existing QRFile — never from the request (it used
  to: `sizeBytes: 0` made any upload free) — then deletes the row. Unattached after 24 h, the
  expiry worker's `sweepPendingUploads` deletes the file. Deleting a code, replacing an avatar and
  erasing an account now unlink the bytes too (reference-counted: `removeUnreferencedFiles`).

---

## 10. QR Code Engine

**Static QR codes:**
- Content is encoded directly into the QR matrix at creation time
- No backend redirect; `/api/static/generate` returns PNG buffer for immediate use
- Stored as `category: STATIC` in DB but redirect still works at `/r/:slug` → direct redirect 301.
  The category is only a label: every stored code's image encodes `/r/<slug>` (`lib/qrDownload.ts`),
  so stored STATIC codes are paused on lapse like any other. Truly static = `/api/static/generate`.

**Dynamic QR codes:**
- QR encodes the URL `https://genxqr.com/r/<slug>`
- When scanned, backend resolves slug:
  1. Password check → redirect to `/r/:slug/password` if locked
  2. Expiry check → redirect to `/r/:slug/expired` or `fallbackUrl`
  3. Scan limit check → same as expiry
  4. Smart routing evaluation (priority-ordered rules: `device`, `time` (whole hours in the rule's `timeZone`, `to` exclusive; no zone = UTC, which every rule saved before 16 Nov 2026 has — `hourInZone`), `geo` (country), `language`
     — the FIRST Accept-Language entry's base code, `primaryLanguage`; added 7 Nov 2026)
  5. A/B test split (random weighted split between variants)
  6. Log scan via BullMQ queue (async — does not delay redirect)
  7. `302` redirect to resolved URL, OR `200` with landing page HTML if custom landing page set

**Design options stored in `QRDesign`:**
- `dotStyle`: square, rounded, dots, classy, classy-rounded, extra-rounded
- `cornerSquareStyle` + `cornerDotStyle`: same options
- `gradientEnabled`, `gradientType` (linear/radial), `gradientColor1/2`
- `logoUrl` + sizing + margin
- `frameStyle` + `frameText` + `frameColor`
- Client-side rendering uses `qr-code-styling` library in `CreateQRPage.tsx`

**UPI and Google review types** (built 7 Nov 2026, `utils/typed-content.util.ts`). Their content is validated on
create and update (dashboard + `/v1`, 422): UPI = `{upiId (VPA), payeeName, amount?, note?}`, GOOGLE_REVIEW =
`{reviewUrl (https, Google hosts only — isGoogleReviewHost) | placeId, businessName?}`.
- GOOGLE_REVIEW is a redirect type (scan.service `REDIRECT_TYPES`) to the review link or
  `search.google.com/local/writereview?placeid=`.
- UPI shows a payment page (`UPILandingPage`: Pay button with a `upi://pay` link, copyable UPI ID). UPI apps' OWN
  scanners only read a code that holds the `upi://` link itself, so a dashboard UPI code is for phone cameras; the
  free generator's `/generate/upi` makes the direct, untracked kind. Keep the UPI ID's `@` unescaped in upi:// links.
  iPhone has no chooser for `upi://` (it opens whichever app claimed it, often WhatsApp), so on iOS the page shows
  one button per app — `tez://upi/pay?`, `phonepe://pay?`, `paytmmp://upi/pay?` (Razorpay's iOS UPI-intent docs) — plus `upi://` as "Other UPI app".
- Covered by `tests/integration/qr-types.test.ts`. Migration `20261107100000_upi_google_review_types`.

**Event and lead-form types** (8 Nov 2026). EVENT content = `{title, start, end?, timeZone, venue?, address?,
description?, organizer?, link?}` with start/end the event's WALL-CLOCK time in its zone ("2026-11-20T19:00"); the .ics
converts to UTC (`utils/event-calendar.util.ts zonedToUtc`, no VTIMEZONE needed), Google Calendar gets wall-clock + `ctz`.
FORM content = `{title, intro?, fields[1–15]: {id, label, type text|textarea|email|phone|rating|select, required, options?},
submitLabel?, thankYou?, notify}`. Answers (`FormResponse`, labels copied in) are checked against the fields
(`form-response.service checkAnswers`), capped 50,000 per code, sent as the `form.submitted` webhook and — if `notify` —
emailed to the owner (≤ 20/hour per code, replyTo = an email answer). Owner: `GET/DELETE /api/qr/:id/responses`, `/csv`
(csvCell). Privacy policy §6 covers answers (GenXQR stores them for the business). Scan pages use `readableAccent`: codes
made through the API default the page colour to white. Covered by `tests/integration/event-form-types.test.ts`.

**Brand templates** (8 Nov 2026, `services/design-template.service.ts`, `/api/design-templates`, editor component
`components/dashboard/DesignTemplates.tsx`). A saved QR design per workspace owner (names unique ignoring case, max
100), validated by the QR design schema; applied to the editor's state client-side. The logo is its own column so
`isFileReferenced` counts it — a new place that holds an upload URL must be added there too, or clean-up deletes the file.

**EPS download** (8 Nov 2026, `renderEps` in `lib/qrDownload.ts`): vector EPS of the plain code — square modules in the
code's colours, 4-module quiet zone, from `qrcode-generator` (the matrix qr-code-styling uses, level H). No frame, logo or
dot style; the menus say so.

**UTM builder** (7 Nov 2026, `components/dashboard/UtmBuilder.tsx`): under the URL field of a URL code; reads and
writes `utm_*` on the URL itself, so the URL stays the one source of truth (nothing stored separately).

**Folders** (built 7 Nov 2026, `services/folder.service.ts`, `components/folders/`). One level per workspace owner,
a code in at most one, names unique ignoring case; organisation only (no effect on scans). My QR Codes has the
folder strip, `?folder=` and "Move to folder"; the editor has a folder picker (a new code starts in `?folder=`).
Moves and folder deletes raise `qr.updated`. Bulk CSV has a `folder` column (by name, created if missing — `folderResolver`).
Covered by `tests/integration/folders.test.ts`. Migration `20261107110000_folders`.

**Places** (built 4 Nov 2026, `services/place.service.ts`, `/app/places`). Where a code is printed — "Millennium
City Centre Metro", location ID `DEL-MCC-01`, city/address/map pin. Decided with the user: a saved list per workspace
owner (names and location IDs unique per account ignoring case); every plan; no plan gate.
- **One code per place.** A printed image can't tell its copies apart, so a place is counted only through its own
  code(s). Helpers: the place picker on create/edit, "Assign codes" on the Places page (`setPlaceCodes`), "Copy to other places" on a code (`copyQRToPlaces`), and bulk CSV
  columns `place`, `location_id`, `place_city`, `place_address` (matched by location ID, then name, else created —
  `placeResolver`; a match is never edited by a row).
- **Scans record the code's place AT scan time** (`QRScan.placeId`, set in `scan.worker`), so moving a code later
  doesn't rewrite where earlier scans happened. Exception: a code that had NO place gets one → its unplaced scans go
  to it (`attributeUnplacedScans`). Deleting a place → codes and scans SetNull; counts per code are untouched.
- Per-place analytics = `getGlobalAnalytics(…, placeId)` from raw `qr_scans` rows (no daily rollup per place); its
  timeline groups by `to_char("scannedAt")` with the range as a `::timestamp` text literal — never a timestamptz
  param, which production's Asia/Kolkata session zone would shift (§17).
- `qr.scanned` + `GET /v1/qr/:id/scans` carry flat `placeId`/`placeName`/`placeCode` (parity test); Zapier sample +
  Make output list them — those apps must be re-pushed/deployed for the new fields to show in their editors.
- Covered by `tests/integration/places.test.ts` (ownership guards break-tested). Migration `20261104110435_places`.

**Logo on scan pages** (decided 23 Oct 2026). `PLAN_LIMITS.scanPageLogo` — every PAID plan —
shows the account's logo (`User.brandLogoUrl`, Settings → "Branding on scan pages") in a white
bar at the top of the `/l/:slug` landing page (`ScanPageLogoBar`, rendered once in
`LandingPage.tsx`, not per template). Separate from white-label (`whiteLabel`, Business+), which
replaces GenXQR's NAME (`brandName`) there and on the password/expired pages. Public branding
carries it as `pageLogoUrl`, independent of `mode`. `updateBranding` gates each field on its own
feature (logo: scanPageLogo; name: whiteLabel); the route no longer gates on whiteLabel.
Still ONE logo per account (decided again 24 Oct 2026), but also editable in the QR designer
(`components/dashboard/ScanPageLogoSetting.tsx`, under Page / Landing Colors — saves immediately
to the account setting, copy says it applies to all codes) and shown in the Scan Result preview
(`LandingPreview` `pageLogoUrl`). In someone else's workspace it shows the owner's logo (public
branding by slug when editing) and offers no editor. The designer's other "Logo" is the QR centre logo.

**Frame library** (built 20 Oct 2026) — 86 SVG frames: 64 recolourable single-colour
shapes, 6 premium, 16 occasions. Paid feature: `PLAN_LIMITS.premiumFrames` (every plan
except FREE; trial included), enforced in `qr.service` (`assertFrameAllowed`) so it also
covers `/v1` and workspaces. Adding/switching a frame or changing its text/colour needs
the flag; a lapsed account keeps the frame it has.
- Stored as `QRDesign.frameStyle = "<group>:<file>"` (`shape:coffee-cup`), shape colour in
  `frameColor`, edited text in `frameFields` (JSON, keys whitelisted in `FRAME_FIELD_IDS`).
  Any other `frameStyle` is a **classic** CSS frame — retired from the picker, still
  previewed/downloaded by the old code in `CreateQRPage`/`QRDetailPage` for saved codes.
- Assets in `frontend/public/frames/` + `src/lib/frames/catalog.ts` are GENERATED by
  `node frontend/scripts/import-qr-frames.mjs <pack-dir>` (validates every SVG for
  scripts/external refs, adds ids to unnamed text, builds compact thumbnails). Re-run it
  to update the pack; never hand-edit those files. Excluded from the PWA precache.
- `src/lib/frames/compose.ts` puts the live qr-code-styling SVG into the frame's
  `#qr-slot` (4-module quiet zone), recolours shapes, sets text (embedding full fonts from
  `public/frames/fonts` only when text was edited, since frames ship glyph subsets), and
  squeezes text that would hit the frame's decoration (`textRoom`, measured from the
  frame's geometry). One composed SVG feeds the preview `<img>` and every download.
  Framed PDFs are a JPEG image, not vectors (svg2pdf cannot use embedded fonts).
- UI: `components/qr-frames/FramePicker.tsx` + `FramedPreview.tsx`.
- **Every download goes through `src/lib/qrDownload.ts`** (`renderQRDownload` / `downloadQR`):
  the detail page, the per-row `QRDownloadMenu`, and bulk "Download selected" on the
  dashboard and My QR Codes. It renders library frames via `renderFramed` and classic
  frames via the renderers moved out of `QRDetailPage`. The row menu and bulk download
  used to build their own plain qr-code-styling image, so files from the list had no
  frame (and no logo) — never build a QR file outside this module.
- **Scan reliability depends on dot colour.** Measured with ZXing at 240/600/1200 px: the
  default violet `#7c3aed` (5.6:1 on white) failed at some size on 4 of 6 premium frames;
  ≥8.5:1 decoded on all premium/occasion frames at 600 and 1200 px. The picker warns
  below `MIN_FRAME_DOT_CONTRAST` (7) and offers `darkenForFrame()`. Don't lower that
  threshold without re-running such a check.

---

## 11. Frontend Architecture

### 11.1 Routing & Layouts

Three layout types, rendered via React Router's nested `<Route element={<Layout />}>`:

| Layout | Component | Used for |
|---|---|---|
| `MarketingLayout` | Wraps `Navbar` + `Footer` | Public pages (home, pricing, features, legal, etc.) |
| `DashboardLayout` | Sidebar + top header | Authenticated app (`/app/*`) |
| `AdminLayout` | Admin sidebar + header | Admin panel (`/admin/*`) |

**Route guards:**
- `GuestRoute` — redirects to `/app/dashboard` if `localStorage.access_token` exists (login/signup pages)
- `AdminRoute` — decodes JWT role client-side; redirects to `/admin/login` if not ADMIN/SUPER_ADMIN
- Dashboard auth — `DashboardLayout` checks `localStorage.access_token`; redirects to `/login` if missing

### 11.2 All Pages — File Map

#### Auth Pages (`/src/pages/auth/`)
| File | Route |
|---|---|
| `LoginPage.tsx` | `/login` |
| `SignupPage.tsx` | `/signup` |
| `ForgotPasswordPage.tsx` | `/forgot-password` |
| `ResetPasswordPage.tsx` | `/reset-password` |
| `VerifyEmailPage.tsx` | `/verify-email` |
| `InviteAcceptPage.tsx` | `/invite/:token` |

#### Marketing Pages (`/src/pages/marketing/`)
| File | Route |
|---|---|
| `HomePage.tsx` | `/` |
| `PricingPage.tsx` | `/pricing` |
| `FeaturesPage.tsx` | `/features` |
| `DynamicQRPage.tsx` | `/dynamic-qr` |
| `FAQPage.tsx` | `/faq` |
| `UseCasesPage.tsx` | `/use-cases` |
| `APIDocsPage.tsx` | `/api-docs` |
| `AIAssistantsPage.tsx` | `/ai-assistants` (27 Dec 2026): the MCP server for people who don't code. Text in `content/ai-assistants.ts`; the Claude and ChatGPT steps carry the date they were checked against those companies' help pages (`STEPS_CHECKED`), and the short version in `/api-docs#integrations-mcp` changes with them. A tool added to or removed from `backend/src/routes/mcp.ts` changes `TOOLS` there too |
| `UPIPosterPage.tsx` | `/generate/upi-poster` (27 Dec 2026): a printable UPI counter poster (A4/A5/A6, PDF or PNG at 300 dpi), drawn on a canvas by `lib/upiPoster.ts` in the browser; nothing typed is sent anywhere. **No UPI, BHIM or payment-app logos on it**: NPCI's brand guidelines require written permission. The payment link comes from `lib/upi.ts`, shared with the free UPI code |
| `AboutPage.tsx` | `/about` |
| `BlogPage.tsx` | `/blog` |
| `ContactPage.tsx` | `/contact` |
| `PrivacyPage.tsx` | `/privacy` |
| `TermsPage.tsx` | `/terms` (§4 = referral programme rules) |
| `RefundPolicyPage.tsx` | `/refund-policy` |
| `CookiePolicyPage.tsx` | `/cookie-policy` |
| `GDPRPage.tsx` | `/gdpr` |
| `ChangelogPage.tsx` | `/changelog` |
| `CareersPage.tsx` | `/careers` |
| `QRScannerPage.tsx` | `/scanner` (uses `jsqr` + camera API). jsQR (`lib/qrDecode.ts`) is loaded after the page is on screen; `lib/qrParse.ts` holds the text parsing. jsQR reads ONE code per picture and finds nothing when there are two of the same size, so uploads and pastes go through `readCodes` (`lib/qrDecode.ts`): the whole picture first, then each code `lib/qrLocate.ts` finds, cut out and read alone. The camera loop and `ImportQRModal` still use `decodeImageData` (one code). Paste = a window `paste` listener + the Paste Image button (`navigator.clipboard.read`). |

#### Static QR Generator (`/src/pages/static-qr/`)
| File | Routes |
|---|---|
| `StaticGeneratePage.tsx` | `/generate` and `/generate/<type>`: url, wifi, whatsapp, instagram, upi, sms, phone, vcard, email, location, youtube, text. Everything it encodes goes through `toQRBytes` (UTF-8): the QR library otherwise keeps only the low byte of each character, so ₹ and Hindi came out garbled. After a download it shows `TrialOffer`; "Make it dynamic" hands the code to the editor through `lib/generatorDraft` (localStorage, 6 h, deleted when read; the editor reads it on `?from=generator`, and the dashboard forwards there while one waits, for email sign-ups whose `?next` is lost). The offer is a pop-up after the first download of a browser session (sessionStorage `genxqr_generator_offer_shown`; Radix Dialog), a card under the button after that. Signed-in visitors' plan is read with `getSubscriptionQuietly` (api.ts — never redirects or logs out, unlike apiFetch): on a plan → "Make it dynamic" straight to the editor; on Free (no second trial) → "Upgrade to make it dynamic" → /app/billing, no draft saved. GA events `generator_download` / `generator_trial_click` (`from`: popup or card; `offer`: trial, create or upgrade) / `generator_offer_dismiss` |

#### Dashboard Pages (`/src/pages/dashboard/`)
| File | Route | Notes |
|---|---|---|
| `DashboardPage.tsx` | `/app/dashboard` | QR code list, search, filter, bulk actions |
| `CreateQRPage.tsx` | `/app/create`, `/app/qr/:id/edit` | Multi-step QR creator/editor (~111KB, largest file) |
| `QRDetailPage.tsx` | `/app/qr/:id` | QR detail overview |
| `QRAnalyticsPage.tsx` | `/app/qr/:id/analytics` | Per-QR charts (Recharts) + Scan Log (`components/dashboard/ScanLog.tsx`: exact local date/time, paged, date range) |
| `GlobalAnalyticsPage.tsx` | `/app/analytics` | Cross-QR analytics; `?place=<id>` = one place; Top Places card |
| `PlacesPage.tsx` | `/app/places` | Places: add/edit/delete, codes + scans per place |
| `MyQRCodesPage.tsx` | `/app/qr-codes` | All codes: folders, filters (`?status=`, `?place=`, `?folder=`, `?q=`), bulk actions |
| `QRSettingsPage.tsx` | `/app/qr/:id/settings` | Advanced QR settings (password, scheduling, limits) |
| `SmartRoutingPage.tsx` | `/app/qr/:id/smart-routing` | Smart routing rule builder |
| `ABTestPage.tsx` | `/app/qr/:id/ab-test` | A/B test variant manager |
| `BulkGeneratePage.tsx` | `/app/bulk-generate` | CSV upload → batch QR generation |
| `TeamPage.tsx` | `/app/team` | Team management (invite, roles, remove) |
| `APIKeysPage.tsx` | `/app/api-keys` | Create/revoke API keys |
| `WebhooksPage.tsx` | `/app/webhooks` | Manage webhooks |
| `BillingPage.tsx` | `/app/billing` | Subscription, plan upgrade, invoices; coupon + credit at checkout |
| `ClientsPage.tsx` | `/app/clients` | Agency: clients, pool, caps/features, client brand, share-report link, open a client's workspace |
| `SsoPage.tsx` | `/app/sso` | Single sign-on setup: domain + provider, DNS proof, Microsoft link, require SSO |
| `ActivityPage.tsx` | `/app/activity` | Security history (all plans) + team activity log with CSV export (Pro+) |
| `ReferralsPage.tsx` | `/app/referrals` | Refer & earn: invite link, credit balance, referrals, history |
| `SettingsPage.tsx` | `/app/settings` | Profile, password, notification prefs, delete account |
| `UserReportPage.tsx` | `/app/report` | Submit and view abuse reports |
| `VCardEditor.tsx` | (embedded in CreateQRPage) | Rich vCard form editor |
| `LandingPreview.tsx` | (internal preview) | Preview dynamic QR landing pages |

#### Public / Scan Pages
| File | Route |
|---|---|
| `landing/LandingPage.tsx` | `/l/:slug` — renders custom QR landing page |
| `landing/ClientReportPage.tsx` | `/l/report/:token` — an agency's share report (agency brand; no GenXQR analytics/Clarity: `isWhiteLabelPage`; `useAgencyHead` swaps the favicon, home-screen title and manifest for the agency's) |
| `scan/PasswordPage.tsx` | `/r/:slug/password` — password entry form |
| `scan/ExpiredPage.tsx` | `/r/:slug/expired` — QR expired/inactive screen |

#### Admin Pages (`/src/pages/admin/`)
| File | Route |
|---|---|
| `AdminLoginPage.tsx` | `/admin/login` |
| `AdminDashboardPage.tsx` | `/admin` |
| `AdminUsersPage.tsx` | `/admin/users` |
| `AdminUserDetailPage.tsx` | `/admin/users/:id` |
| `AdminQRCodesPage.tsx` | `/admin/qr-codes` |
| `AdminAnalyticsPage.tsx` | `/admin/analytics` |
| `AdminRevenuePage.tsx` | `/admin/revenue` |
| `AdminStoragePage.tsx` | `/admin/storage` |
| `AdminAuditPage.tsx` | `/admin/audit` |
| `AdminSubscriptionsPage.tsx` | `/admin/subscriptions` |
| `AdminPaymentsPage.tsx` | `/admin/payments` |
| `AdminAbusePage.tsx` | `/admin/abuse` |
| `AdminEmailPage.tsx` | `/admin/email` |
| `AdminBroadcastPage.tsx` | `/admin/broadcast` |
| `AdminSettingsPage.tsx` | `/admin/settings` |
| `AdminChangelogPage.tsx` | `/admin/changelog` |
| `AdminCareersPage.tsx` | `/admin/careers` |
| `AdminSupportPage.tsx` | `/admin/support` |
| `AdminCouponsPage.tsx` | `/admin/coupons` |
| `AdminReferralsPage.tsx` | `/admin/referrals` |

### 11.3 Components

#### Layout (`/src/components/layout/`)
| File | Exports | Notes |
|---|---|---|
| `Navbar.tsx` | `Navbar` | Marketing navbar. Links come from the `LINKS` array at the top of the file — Features, Dynamic QR, QR Scanner, Use Cases, Pricing, Docs — and that one array feeds BOTH the desktop nav and the mobile menu, so adding a link is a single edit. Desktop nav / auth buttons / hamburger / mobile panel switch at `lg`, not `md`: all four must flip at the same width or you get both or neither. The brand lockup is `shrink-0` because it is a wide fixed-height image in a flex row — without it, any shortfall is absorbed by horizontally squashing the logo instead of by the nav. |
| `Footer.tsx` | `Footer` | Marketing footer; `footerColumns` covers Product / Alternatives / Dynamic QR Codes / Free Tools / Industries / Company / Legal |

**Every public route must be linked from the header or footer.** `/scanner` and
`/generate/instagram` each sat in `sitemap.xml` for a while while being reachable
from nothing in the app — real pages, submitted to Google, that no visitor could
navigate to. To check, diff the absolute `<Route path="...">` values in `App.tsx`
against the `href:`/`to=` values in the two layout files; note the links are
object properties (`href: "/x"`), not JSX attributes, so a regex written for
`href="` silently matches nothing and reports every route as orphaned.
| `MarketingLayout.tsx` | `MarketingLayout` | `<Navbar /> + <Outlet /> + <Footer />` |
| `DashboardLayout.tsx` | `DashboardLayout` | Sidebar (fixed 256px desktop) + mobile drawer + top header; shows plan badge, QR usage bar, trial countdown |
| `AdminLayout.tsx` | `AdminLayout` | Admin sidebar + content area |

#### UI (`/src/components/ui/`)
All components are based on Radix UI primitives or custom implementations:
- `badge.tsx` — variants: default, secondary, success, warning, destructive, outline
- `button.tsx` — variants: default, destructive, outline, ghost, link; sizes: sm, md, lg
- `card.tsx` — Card, CardHeader, CardTitle, CardContent, CardFooter
- `input.tsx` — styled input wrapper
- `select.tsx` — Radix Select wrapper
- `social-icon.tsx` — renders SVG social media icons from `simple-icons` (30 brands; dashboard and scan pages)
- `brand-tile.tsx` — the same tile with only the footer's three brands, so public pages don't load the other 27
- `LanguageSwitcher.tsx` — i18next language selector dropdown

#### Other Components
- `SEOMeta.tsx` — wraps `react-helmet-async` for per-page title/description/OG tags

### 11.4 API Client (`lib/api.ts`)

**~1700 lines** — single file containing ALL API functions and their TypeScript return types.

**Key patterns:**
- `apiFetch<T>(path, init?)` — base function; adds `credentials: include`; handles 401 → silent refresh → retry
- `adminFetch<T>(path, init?)` — adds `Authorization: Bearer <token>` header from localStorage
- `authHeader()` — returns `{ Authorization: 'Bearer <token>' }` for use in non-JSON requests
- All functions follow naming convention: `getX`, `createX`, `updateX`, `deleteX`, `fetchAdminX`
- Impersonation context stored in `localStorage.impersonation_context`

**Silent refresh logic:**
- On 401, `silentRefresh()` is called (deduplicated via `_refreshPromise` singleton)
- If impersonating, restores admin session instead of logging out
- Hard redirect to `/login` only after refresh also fails

### 11.5 Hooks

| Hook | File | Purpose |
|---|---|---|
| `useTheme` | `hooks/useTheme.ts` | `theme` state (dark/light), `toggleTheme`, persisted in localStorage |
| `useSubscription` | `hooks/useSubscription.ts` | TanStack Query wrapper for current subscription |
| `usePlatformStats` | `hooks/usePlatformStats.ts` | Fetches `/api/public/platform-stats` for homepage hero |
| `useCountUp` | `hooks/useCountUp.ts` | Animated number counter for marketing stats |

### 11.6 i18n (Internationalization)

- `i18next` with `i18next-http-backend` (loads locale JSON from `/public/locales/<lang>/translation.json`) and `i18next-browser-languagedetector`
- Language switcher available in the dashboard header
- `LanguageSwitcher.tsx` component in `components/ui/`
- Transition cache: 30 days, up to 150 entries (configured in Vite PWA workbox runtime caching)

---

## 12. Admin Panel

Access: `/admin/*` — requires JWT with `ADMIN` or `SUPER_ADMIN` role.

**All admin API calls go to `/admin-api/*` prefix.**

**Key admin capabilities:**
- **User management**: search, view details, change plan, change role, force-verify email, change password, send payment reminder, impersonate, delete user
- **QR management**: global list of all QR codes, deactivate, delete
- **Analytics**: daily signup and scan trend charts
- **Revenue**: MRR/ARR and invoice list
- **Storage**: total storage usage by file type, cleanup orphaned files
- **Audit log**: searchable log with filters by user, category, date range, IP
- **Subscriptions**: list by status/plan, bulk send renewal reminders
- **Payments**: invoice list filtered by status
- **Abuse**: review/resolve abuse reports; manage blocklist (domain/IP/email/user)
- **Email logs**: outgoing email history; send broadcast to user segments (all/free/paid/trialing)
- **Platform settings**: key-value store for feature flags, maintenance mode, etc.
- **Changelog**: publish changelog entries (stored in PlatformSetting)
- **Careers**: manage job listing content
- **Support tickets**: view/update/resolve user support tickets
- **Coupons**: create/edit codes, copy a coupon link per code
- **Referrals**: review referrals; cancel one (e.g. its purchase was refunded) to void both rewards
- **User locations** (decided 24 Oct 2026, `services/user-location.service.ts`): sign-up and last sign-in IP +
  country/region/city on User (`signup*`, `lastLogin*`), recorded in `registerUser`'s route, `loginUser` and
  `handleGoogleOAuth`. Shown on the user page (IP: SUPER_ADMIN only — stripped in `getUserDetail`, not the UI),
  as a Country column + `?country=` filter on Users, and in Analytics (users/trials/paid/revenue per country,
  top cities, daily sign-ups by the all-time top 5 countries). Country = sign-up, else last sign-in; "ZZ" =
  unknown, null = not looked up yet (geo database missing — never stored as unknown). A Cloudflare or private
  address is never stored or located: every IP recorded before the trust-proxy fix is a Cloudflare edge, so
  the backfill (`fillMissingUserLocations`, expiry worker) skips those and most older accounts read "Unknown".
- **Users' IPs are SUPER_ADMIN only, everywhere** (decided 24 Oct 2026): user detail and the Audit Log
  (`getAuditLog` drops `ip` and refuses `?ip=` search for ADMIN — a search reveals the value). Scan IPs are
  masked for everyone (`maskIp`). Blocklist IP entries stay visible to ADMIN: they are values admins enter to ban.
- **The audit log is kept 3 years** (decided 24 Oct 2026, for investigations): rows survive account deletion
  (`userId` → SetNull) with their IP, user agent and metadata (the sign-up row holds the email), and
  `purgeExpiredAuditLogs` (audit.service, expiry worker) deletes entries older than `AUDIT_LOG_RETENTION_YEARS`.
  The Privacy policy (§1, §2, §7 Data Retention) and the GDPR page state this — keep them in step if it changes.
- **Phone numbers** (`User.phone`, 10 digits, saved by create-order before the Cashfree call, or in Settings) are
  shown to every admin on the user page and searchable in the Users list (decided 24 Oct 2026). Billing refreshes
  the cached user after a checkout attempt and Settings seeds its form only from a fetch made on opening —
  before that, a number entered at checkout did not appear in Settings until a full reload.

---

## 13. Team Management

**Model:** One team per owner. Team has members + pending invites.

**Roles hierarchy:** OWNER > ADMIN > EDITOR > VIEWER

**Invite flow:**
1. Owner/Admin invites by email via `POST /api/team/invite`
2. Backend creates `TeamInvite` with unique token + sends email with link
3. Invitee visits `/invite/:token` → `InviteAcceptPage.tsx` shows team info
4. Clicking "Accept" calls `POST /api/team/join/:token`
5. Token validated, `TeamMember` created, invite marked accepted

**Limit:** `Plan.teamSeatsLimit` (0 = team features disabled on FREE plan)

**Shared workspaces (built 18 Oct 2026)** — `services/workspace.service.ts`,
`middleware/workspace.middleware.ts`, frontend `hooks/useWorkspace.ts` + `lib/workspace.ts`.
Members work inside the OWNER's workspace: the dashboard sends `X-Workspace-Id: <ownerId>`
on every request (apiFetch + authHeader); routes using `withWorkspace` scope data by
`wsOwner(req)` and check the role:
- OWNER/ADMIN — view, create, edit, delete codes; manage team (ADMIN: no billing)
- EDITOR — view, create, edit/toggle; no delete, no team management
- VIEWER — view codes + analytics only
Workspace-aware: `/api/qr/*`, `/api/analytics/*`, `/api/upload/*`, `/api/bulk/*`, `/api/team`
(+ member routes). Plan gates (`requireQRSlot`, `requirePlanFeature`) use the OWNER's plan.
Personal-only (ignore the header): billing, API keys, webhooks, branding, settings, `/v1`.
Access needs the owner's plan to have `teamSeatsLimit > 1`. Audit logs record the actor.
Uploads record the uploader; attaching accepts files uploaded by the owner or the actor.

**Agency plan (built 1 Nov 2026)** — `services/agency.service.ts`, `managed-account.service.ts`, `/app/clients`.
Price/limits decided with the user from competitors' agency tiers: ₹5,999/mo, ₹59,988/yr ($72 / $720); a POOL of 5,000
codes, 1,000,000 scans/mo, 15 custom domains, 100 GB, 10 staff seats, 250k API calls, 15 clients; everything in Business.
Self-serve (PURCHASABLE_PLANS), no trial. Enterprise gets 50 clients (`PLAN_LIMITS.agencyClientsLimit`). Decided: only the
agency logs in; scan pages show the CLIENT's brand/domain; the client sees the AGENCY's brand on the share report.
- A client = `AgencyClient` + a managed `User` (no password, address `client-…@clients.genxqr.invalid` — `sendEmail` drops
  `.invalid` recipients). The agency's people work in it via the workspace switcher: `resolveWorkspace` lets them in with
  their AGENCY role (`Workspace.clientOf`). So every per-owner rule (code ownership, custom-domain isolation, scan quota,
  branding, activity log) applies to clients unchanged.
- Limits: `getUserPlanLimits`/`getPlanLimitsReadOnly` give a client its caps (`clientLimits`: agency features, client caps,
  no API/team/SSO, per-client A/B · routing · bulk switches); the agency gets the pool MINUS what clients hold
  (`withClientAllocations`; scans floor at 1 — 0 means "not enforced"). `getOrCreateSubscription` and the scan quota read the
  AGENCY's subscription for a client — a client never gets a Subscription row. Caps are checked against the pool (and the
  agency's own codes/domains) under `agency:<id>` advisory lock.
- Clients follow the agency's plan: beyond `agencyClientsLimit` (earliest first) or lapsed → codes paused
  (`syncAgencyClients`: 10-min worker, after payment, admin plan change, downgrade). Deleting the agency deletes its clients.
- Custom domains in a client's workspace act on the CLIENT (`settingsAccount`, agency OWNER/ADMIN only).
- Dashboard "Plan Usage" shows only in your personal workspace (billing/usage is personal).
- Covered by `tests/integration/agency.test.ts` (14 guards break-tested). Migrations `20261101100749_agency_plan` (enum +
  table) and `20261101100800_agency_plan_row` (plan row — a new enum value cannot be used in the transaction that adds it).

**Single sign-on (built 31 Oct 2026)** — `services/sso.service.ts` (+ `oidc.service.ts`, `sso-policy.service.ts`),
`/app/sso`, `PLAN_LIMITS.sso` (Business+). OpenID Connect through GenXQR's OWN apps — Google reuses the sign-in
client, Microsoft is one multi-tenant registration (`organizations` endpoints, so no personal accounts). Customers
never paste secrets. Decided with the user: new people AUTO-JOIN the owner's team with the connection's default role
(EDITOR/VIEWER) while a seat is free (a pending invite's role wins); "require SSO" is optional and NEVER binds the owner.
- Trust: the owner proves the domain with TXT `_genxqr.<domain>` = `genxqr-verify=<token>` (one VERIFIED owner per domain,
  partial unique index). Every sign-in needs an address AT the domain plus Google `hd` = domain, or Microsoft `tid` = the
  tenant the owner linked by signing in once with an account at the domain. ID tokens are verified with `jose` (signature,
  aud, iss — Microsoft's per-tid — exp, nonce); PKCE; state is single-use in Redis and bound to the browser by the
  `sso_state` cookie (path /api/auth/sso). Unverified accounts at the address are taken over like Google sign-in.
- "Require SSO" (`requiredSsoFor`): password login (checked after the password), forgot-password (silently), old reset
  links and Google sign-in (unless it is that domain's own Workspace, `hd`) refuse with `sso_required`; switching it on
  revokes the domain's sessions except the owner's. A plan without `sso` makes the connection not ready, which also
  lifts the requirement, so a lapse never locks people out.
- Setup on Google Cloud: add `<BACKEND_URL>/api/auth/sso/callback/google` to the OAuth client. Azure: register the
  multi-tenant app with `/callback/microsoft`. Covered by `tests/integration/sso.test.ts` (providers stubbed, tokens
  signed with a test key). Activity log: `auth.login.sso`, `team.member.join_sso`, `sso.*`.

**Customer activity log (built 31 Oct 2026)** — `services/activity.service.ts`, `/app/activity`.
Two views over `AuditLog`: **Security** (every plan) = rows the caller wrote (`userId`) in `auth`/`apikey`/`webhook`;
**Team activity** (`PLAN_LIMITS.activityLog`, Pro+; OWNER/ADMIN of the workspace) = rows whose `ownerId` is the
workspace owner in `qr`/`team`/`settings`. Admin and billing rows are in neither, and sign-ins never reach the team log.
- `AuditLog.ownerId` is filled by the audit hook in `db/prisma.ts`: the request's workspace owner (`withWorkspace`
  puts it in `requestContext`), else `userId`; NULL for `admin` rows. Pass `ownerId` explicitly when the actor is
  outside any workspace request (invite accept, leave). Log the ACTOR as `userId`, never the owner.
- Shown IPs are `maskIp`ped, devices come from `utils/user-agent.util.ts`, and `metadata.impersonatedBy` is removed:
  impersonated actions show as "GenXQR support". `logAudit` stores metadata as an object (it was a JSON string, and the
  impersonation hook then spread it into one key per character; migration `20261031140100` converted old rows).
- New mutation paths need a log entry with a category in one of the two lists, or customers never see them.
  The page's `describe()` (ActivityPage.tsx) turns actions into sentences and falls back to the raw action name.
- Every password sign-in used to be logged twice (`loginUser` + the route); migration `20261031140200` removed the
  duplicates and re-attributed old "joined the team" rows, which were written as the owner.
- Privacy policy §2 says who can see what here — keep it in step. Covered by `tests/integration/activity-log.test.ts`.

---

## 14. Analytics

**Per-QR analytics** (`QRAnalyticsPage.tsx`):
- Time-series scan chart (daily, weekly, monthly views)
- Top countries table
- Device type breakdown (Mobile/Tablet/Desktop)
- Browser breakdown
- OS breakdown
- Recent scans list with raw data

**Global analytics** (`GlobalAnalyticsPage.tsx`):
- Aggregated across all user QR codes
- Total scans, unique QRs scanned, top performing QRs
- Country/device/browser breakdown

**Data collection pipeline:**
1. Scan hits `/r/:slug` → BullMQ job queued
2. Worker: geo lookup (MaxMind) → parses user-agent (device/OS/browser) → writes `QRScan` + upserts `QRScanDaily`

**Retention:** Raw scans stored indefinitely; daily aggregates for fast time-series queries.

---

## 15. Webhooks

- User creates webhook with URL + event subscriptions (dashboard, or `/v1/webhooks` for Zapier/Make/n8n)
- Events (`WEBHOOK_EVENTS` in `webhook.service.ts`): `qr.created`, `qr.updated`, `qr.deleted`,
  `qr.scanned`, `subscription.activated`, `subscription.cancelled`, `test`
- Every path that changes codes must raise its event — dashboard, `/v1`, toggles (`qr.updated`),
  duplicates and each bulk-upload code (`qr.created`; bulk sends sequentially in the background).
  Covered in `tests/integration/webhook-delivery.test.ts`; a new mutation path needs a test there.
- Delivery requires the owner's plan to have `apiAccess` (Pro+), checked at delivery time
- Delivery: HMAC-SHA256 signature in `X-GenXQR-Signature` header
- Each delivery logged to `WebhookDelivery` (status code, response body, success flag)
- Test endpoint: `POST /api/webhooks/:id/test` sends sample payload

**Zapier / Make / n8n** (4 Nov 2026). Customer docs come from ONE file, `frontend/src/lib/integrations.ts`
(invite links, triggers, actions, scan fields, steps), rendered by the API docs (`/api-docs#integrations`), the
"Zapier, Make & n8n" tab of the API Keys and Webhooks guides (`components/dashboard/IntegrationsGuide.tsx`) and the FAQ.
- Zapier app: `integrations/zapier`, SDK 19.2.1, app 248982, PRIVATE — customers join via `ZAPIER_INVITE_URL`
  (`zapier-platform users:links`; per version). Deploy: `pnpm build && zapier-platform push` (CLI installed globally with
  npm — under pnpm its deps break). CommonJS needs the root `index.js`.
- Make app: `integrations/make`, deployed by `scripts/deploy.mjs` (Make API, token `~/.make-token`) to `genxqr-tl8adh`
  (eu1), published 4 Nov 2026 (not approved: installable via `MAKE_INVITE_URL`, not in Make's directory). Publishing
  is one-way: it can't go private again and modules can't be deleted, only hidden.
  Connection checks don't inherit the base: full URL + `{{parameters.apiKey}}`. Detach reads `{{webhook.<field>}}`.
- n8n: no published node; docs use n8n's Webhook + HTTP Request nodes.
- The `qr.scanned` webhook and `GET /v1/qr/:id/scans` must carry the same fields — the tools build their field
  lists from the list's sample. `webhook-delivery.test.ts` asserts it.

---

## 16. PWA & Service Worker

Configured in `vite.config.ts` via `vite-plugin-pwa`:
- `registerType: 'autoUpdate'` — SW updates in background
- Offline cache:
  - Static assets matching `**/*.{js,css,html,svg,png,ico,woff2}` — precached (`frames/**` excluded). Of `/assets/`, only what the
    marketing, generator and auth pages use (`precachePublicPages` in `vite.config.ts`): dashboard, admin and scan-page code is fetched when opened
  - `/locales/*.json` is not precached or runtime-cached (no such rule exists); nginx serves it with stale-while-revalidate
  - NO API responses are cached. The old `/^\/api\/public\//` rule never matched (Workbox tests the full URL) and was removed on purpose: `/api/public/qr` can return unlocked password-protected content (23 Oct 2026).
- Excluded from SW (`navigateFallbackDenylist`): `/api/`, `/admin-api/`, `/r/`, `/uploads/`, `/v1/`, `/.well-known/`, `/health`, `/widget.js`, and any address ending in `from-server=1`.
  Any server path a browser can NAVIGATE to must be listed, or returning visitors get the app shell's 404 (found 8 Nov 2026:
  the AI-app sign-in at /v1/oauth/authorize 404'd for anyone who had visited genxqr.com before).
- `navigateFallback` is `/app-shell.html`, not `/index.html` — `index.html` is the prerendered homepage, and serving it for every offline navigation would flash the homepage before React swaps routes
- SW disabled in dev (`devOptions.enabled: false`) to avoid stale cache issues

---

## 17. Production Deployment

**See [`DEPLOYMENT.md`](./DEPLOYMENT.md) for the full step-by-step runbook.** Summary:

**Stack:**
- Server: Ubuntu VPS running **CloudPanel** (manages Nginx + Let's Encrypt SSL per-site)
- Domain: `genxqr.com`
- Process manager: PM2 (cluster mode — all CPU cores), app name `genxqr-api`
- Postgres + Redis: installed **natively** on the VPS (no Docker in production — `docker-compose.yml` is dev-only), both bound to `127.0.0.1` only, standard ports 5432/6379
- Secrets: a plain env file **outside the repo**, at `/home/genxqr/genxqr.env` (chmod 600) — **not** HashiCorp Vault. `backend/vault-bootstrap.mjs` / `backend/scripts/vault-setup.sh` exist for a possible future migration but are currently unused; nothing depends on them.

**File paths on server** (site user created by CloudPanel's Node.js site wizard):
- Repo root: `/home/<site-user>/htdocs/genxqr.com/`
- Frontend build: `<repo-root>/frontend/dist` (this is what Nginx's `root` points at, edited manually in the Vhost — CloudPanel's default doesn't know about the `frontend/dist` subpath)
- Backend: `<repo-root>/backend/dist/index.js`, run via PM2 per `ecosystem.config.cjs`
- Uploads: `<repo-root>/backend/uploads/` — `UPLOAD_BASE` is `process.cwd()/uploads` and PM2's `cwd` is `<repo>/backend`, so uploads land under `backend/`, **not** the repo root. The nginx `/uploads/` alias must point here or every uploaded file 404s.
- Logs: `<repo-root>/logs/`

**Nginx** is edited via CloudPanel's per-site Vhost Editor, not a standalone `nginx.conf` — see [`deploy/cloudpanel-vhost-nodejs.conf`](./deploy/cloudpanel-vhost-nodejs.conf) for the exact block that replaces CloudPanel's default `location /` proxy-everything block:
- `/api/`, `/admin-api/`, `/r/:slug` (exact match) → `127.0.0.1:3001`. The `/r/:slug` location
  declares its OWN security headers and deliberately NO CSP: the tracking-pixel page (codes with a
  GA/GTM/FB ID) is inline scripts, and the server-level CSP (`script-src 'self'`) blocked them —
  scanners got a blank page. `scan.routes.ts` sends a per-response nonce CSP (`pixelPageCsp`) plus a
  meta-refresh fallback. Remember nginx drops ALL inherited add_headers once a location has one.
- `Permissions-Policy` is `camera=(self)`: `camera=()` denied the camera to `/scanner` itself.
- `/uploads/` → served directly from disk
- HTML routing (no blanket SPA fallback any more — see gotcha 16): app routes (`/app`, `/admin`, auth screens, `/invite`, `/l`) → `app-shell.html`; `/` → the prerendered `index.html`; public pages → their prerendered `<route>/index.html`; anything else → a real **404** with `404.html`; a trailing slash 301s to the bare path
- **Production Postgres runs with `TimeZone = Asia/Kolkata`, but every Prisma `DateTime` is stored as UTC in
  `timestamp without time zone`.** Hand-written SQL comparing a column with `now()` is therefore off by 5½ hours
  (a "last 3 hours" query on 24 Oct 2026 found nothing that was there). Compare with
  `now() AT TIME ZONE 'UTC'`, or skip time filters.
- **CloudPanel's Vhost Editor strips anything that looks like an HTML tag — and the rest of the file after a
  `<script>`** — so a vhost with `<…>` in a comment is rejected as "unexpected end of file". Keep `<` and `>`
  out of `deploy/*.conf` entirely, comments included.
- **Testing a vhost locally with `nginx -t` in Docker: mount it from under `$HOME`.** On the Mac, Docker runs in
  Colima, which only shares the home directory with its VM. A bind mount from `/tmp` or `/private/tmp` arrives
  EMPTY, so nginx tests its own default config and reports "successful" without ever loading ours (found 31 Oct
  2026 — earlier checks done that way proved nothing). Confirm with `ls /etc/nginx/conf.d` inside the container,
  substitute the `{{…}}` placeholders, and supply a stand-in `/etc/nginx/global_settings`.
- **`/etc/nginx/global_settings` (CloudPanel, included by our vhost, shared by every site on the server) sends
  `X-Frame-Options: SAMEORIGIN`, `X-XSS-Protection: 1; mode=block` and `Referrer-Policy: same-origin`**, without
  `always`. Our vhost therefore does not repeat the first two (that sent each twice). It still sets
  `Referrer-Policy: strict-origin-when-cross-origin`: browsers apply the last value, which is ours. Don't edit
  global_settings — CloudPanel owns it and other sites depend on it.
- **`/.well-known/security.txt`** (RFC 9116, 8 Nov 2026) is a static file in `frontend/public/.well-known/`, served by an exact
  `location =` in the vhost (it outranks CloudPanel's regex `.well-known` block, which serves from the site root).
  Contact = support@genxqr.com. **Its `Expires:` (1 Nov 2027) must be moved forward before then** — an expired file
  tells researchers it is stale.
- Nginx-level rate limiting is intentionally omitted (the per-site Vhost Editor can't declare `limit_req_zone`, which is an `http{}`-context-only directive) — rate limiting is enforced at the app layer instead (`rateLimit.middleware.ts`, Redis-backed).

**PM2 config** (`ecosystem.config.cjs`):
- App name: `genxqr-api`
- Cluster mode, max instances
- Memory restart at 512 MB per worker
- Graceful shutdown: 10-second kill timeout
- Secrets loaded via `node_args: "--env-file=/home/genxqr/genxqr.env"` (the `ENV_FILE_PATH` constant at the top of `ecosystem.config.cjs`) — same `--env-file` mechanism as `pnpm start` locally, just pointed at an absolute path outside the repo

**Dev infra (Docker):**
- PostgreSQL + Redis run as dedicated GenXQR containers via `docker-compose.yml` at the repo root (`gegxqr_postgres` on host port **5433**, `gegxqr_redis` on **6380**). Isolated from any other project on the machine.
- Compose credentials come from the gitignored root `.env` (see `.env.example`); `backend/.env` connects via stable `localhost:5433` / `localhost:6380` — no WSL-IP syncing.
- Start with `pnpm db:up` (or `docker compose up -d`); `pnpm dev` brings the stack up then runs both servers. On Windows, Docker runs inside WSL, so the scripts invoke `wsl -d Debian docker compose`.

---

## 18. Dev Scripts & Commands

### Root workspace (run from repo root)
```bash
pnpm dev                   # db:up (containers) + frontend + backend in parallel
pnpm dev:frontend          # Start Vite dev server (port 5173)
pnpm dev:backend           # Start backend with tsx watch (port 4000)
pnpm build:frontend        # tsc + vite build
pnpm build:backend         # tsc to dist/
pnpm db:up                 # Start Postgres + Redis containers (waits until healthy)
pnpm db:down               # Stop the containers
pnpm db:logs               # Tail container logs
pnpm db:generate           # prisma generate (after schema changes)
pnpm db:migrate            # prisma migrate dev
pnpm db:push               # prisma db push (schema sync without migration)
pnpm db:studio             # Prisma Studio GUI
```

### Backend-specific (run from `backend/`)
```bash
pnpm db:seed               # Seed plans and super-admin user
pnpm geo:update            # Fetch GeoLite2 from MaxMind now (tsx scripts/update-geo-db.ts; needs MAXMIND_* in .env)
pnpm dev                   # tsx watch --env-file=.env src/index.ts
pnpm build                 # tsc
pnpm start                 # node --env-file=.env dist/index.js
pnpm test:setup            # one-time: create gegxqr_test DB + apply migrations
pnpm test                  # vitest run — integration tests (needs pnpm db:up)
pnpm test:watch            # vitest in watch mode
pnpm typecheck:tests       # tsc on tests/ (vitest strips types without checking)
```

**Testing** — two suites, see [`backend/tests/README.md`](./backend/tests/README.md):
- `backend/tests/` — automated Vitest + supertest integration tests against a real
  Postgres (`gegxqr_test`, never the dev DB) and Redis logical DB 15. This is where
  new regression coverage goes.
- `tests/` (repo root) — the older manual suite: `.http` files for VS Code REST
  Client plus a PowerShell runner against a live server. Broader surface area,
  but manual.

**Test harness:** `tests/setup.ts` truncates with `lock_timeout = 1s` and retries — a plain
TRUNCATE deadlocked/stalled against fire-and-forget writes from the previous test (1–2
random timeouts per full run, also on the pre-change code). Full run ≈ 2 min.

**The suite also runs ON THE PRODUCTION SERVER** (deploy.sh), in the live checkout, after
sourcing the production env file. deploy.sh rewrites `.env.test` from that file first, so a
changed password cannot leave the tests with an old one; `gen-test-env.mjs` always moves a
derived url to `genxqr_test` and Redis DB 15. The tests also run as the production Redis user,
which may be restricted: app and tests must not need admin or dangerous commands such as
FLUSHDB, KEYS or CONFIG. Two consequences (found 24 Oct 2026):
- Anything `.env.test` leaves out is inherited from production. `vitest.config.ts` therefore
  blanks external-service credentials (Resend, SMTP, MaxMind, Google) — before that, tests
  on the server ran with the live Resend key. A new outside service's key goes in that list.
- `process.cwd()/data` and `/uploads` there are the LIVE files. Tests must never write to
  them: `downloadGeoDatabase(target)` takes a path so its test installs into a temp folder
  (installing over the live database re-stamped it fresh each deploy, so it never refreshed).

**macOS dev:** `pnpm db:up/down/logs` go through `scripts/compose.mjs`, which uses WSL on
Windows and plain `docker compose` elsewhere. On a Mac, Docker runs in Colima: `colima start`
first (and register the compose plugin: `ln -sfn $(brew --prefix)/opt/docker-compose/bin/docker-compose ~/.docker/cli-plugins/docker-compose`).
The dev backend listens on **4000** (`PORT` in backend/.env) because the Vite proxy targets 4000;
production runs on 3001.

When adding a security test, verify it can fail: break the guard it covers,
confirm the suite goes red naming that test, then restore. A test that has only
ever been seen passing is not yet known to test anything.

### Frontend-specific (run from `frontend/`)
```bash
pnpm dev                   # vite (port 5173)
pnpm build                 # tsc -b && vite build
pnpm preview               # vite preview (serves dist/)
```

---

## 19. Key Design Patterns & Conventions

### Backend
- **ESM throughout**: `"type": "module"` — always use `.js` extensions in imports even for `.ts` source files
- **Zod validation**: All request bodies validated with Zod schemas inline in route files
- **Service layer isolation**: Routes only call services; no Prisma queries in routes directly. Services throw `AppError(status, message)` rather than writing responses — `error.middleware.ts` turns that into the same `{success:false, error}` JSON shape. Fully enforced in `admin.routes.ts`, `team.routes.ts`, `auth.routes.ts`, `qr.routes.ts`'s core CRUD, `apikeys`, `webhooks`, `bulk`, `gdrive`, `notifications`. Still partly violated in the smaller route files (`analytics`, `billing`, `careers`, `public`, `report`, `scan`, `static`, `support`, `upload`, `v1`, `widget`) — 2–8 direct calls each, worth cleaning up opportunistically when touching them.
- **Audit logging**: Sensitive actions written to `AuditLog` via `audit.service.ts`
- **Soft BigInt fix**: `(BigInt.prototype as any).toJSON = () => Number(this)` in `app.ts` handles `QRFile.sizeBytes`
- **Plan gating**: Feature access checked via `plan-gate.middleware.ts` — never scattered ad-hoc in routes. The QR-count limit is ALSO enforced inside the create transaction (`createWithinQRLimit`, per-owner advisory lock) for create/duplicate/bulk: the middleware's count-then-create let parallel requests overshoot.

### Frontend
- **Single API file**: All API calls + TypeScript interfaces live in `lib/api.ts`; never use `fetch` directly in components
- **TanStack Query**: All server state managed via `useQuery`/`useMutation`; keys are arrays like `["qr", id]`
- **Path alias**: `@` resolves to `frontend/src/` (configured in `vite.config.ts` + `tsconfig`)
- **Tailwind + CSS variables**: Custom design tokens defined in `tailwind.config.js`; dark mode via `.dark` class
- **Theme persistence**: `useTheme` hook persists light/dark preference in localStorage
- **Scroll reset**: `<ScrollToTop />` component calls `window.scrollTo` on route change
- **`cn()` utility**: All dynamic className merging uses `cn()` from `lib/utils.ts` (clsx + tailwind-merge)

---

## 20. Known Gotchas & Non-Obvious Decisions

1. **OAuth one-time code**: The Google OAuth callback redirects to the frontend with `?oauth_code=<redis-key>` — NOT the access token directly. The frontend must exchange this within 60 seconds via `POST /api/auth/oauth-token`. This avoids token exposure in browser history/URLs.

2. **React 18 Strict Mode + OAuth**: `DashboardLayout` uses a `useRef` guard (`oauthExchangeAttempted`) to prevent the OAuth exchange from running twice in dev Strict Mode (which mounts → unmounts → remounts).

3. **BigInt serialization**: `QRFile.sizeBytes` is stored as `BigInt` in Prisma (maps to PostgreSQL `BigInt`). Since `JSON.stringify` cannot serialize BigInt, `app.ts` patches `BigInt.prototype.toJSON` globally.

4. **Cashfree webhook raw body**: Express's body parser normally consumes the buffer, making HMAC verification impossible. The `verify` callback in `express.json()` saves the raw buffer as `req.rawBody` for the `/api/billing/cashfree-webhook` path only. Cashfree signs `timestamp + rawBody`, so re-serialising the parsed JSON would change key order and whitespace and never match. The path constant in `app.ts` must stay in step with the route in `billing.routes.ts` — if they drift the handler returns 500 rather than silently accepting unverified webhooks.

5. **pnpm dedupe**: The `vite.config.ts` has `resolve.dedupe: ["react", "react-dom", "@tanstack/react-query"]` to prevent the "Invalid hook call" error caused by pnpm sometimes hoisting multiple copies of React into both root and frontend `node_modules`.

6. **VitePWA TypeScript error**: `VitePWA()` returns `Plugin[]` typed against the pnpm store's Vite instance, causing a type mismatch. It's safely cast with `as unknown as any[]` — this is a known pnpm virtual store artifact, not a real bug.

7. **Vite proxy bypass for `/r/`**: Sub-paths like `/r/:slug/expired` and `/r/:slug/password` are SPA routes. The Vite proxy has a `bypass()` function that returns `/index.html` for paths with more than 2 segments under `/r/`, letting React Router handle them.

8. **Dev DB/Redis are Dockerized**: Postgres + Redis run as dedicated GenXQR containers (`docker-compose.yml`, ports 5433/6380). `backend/.env` uses stable `localhost` addresses — no WSL-IP syncing. Start via `pnpm db:up`. (On Windows, Docker runs inside WSL, so scripts call `wsl -d Debian docker compose`.)

9. **Prisma `.js` imports in ESM**: Because the backend is `"type": "module"`, all internal imports must use `.js` extension (e.g., `import { prisma } from "./db/prisma.js"`) even though the actual file is `.ts`. TypeScript resolves these correctly.

10. **Blocklist permanent ban**: `Blocklist.blockCount` increments each time an admin blocks the same domain/IP/email. When it reaches 3, `isPermanent` is automatically set to `true` and the entry cannot be removed from the admin UI.

11. **Team seat limit = 0**: A `teamSeatsLimit` of 0 on the Plan means the team feature is completely disabled (used on FREE plan, not just "0 additional seats"). This is checked in `plan-gate.middleware.ts`.

12. **QRScanDaily upsert**: The scan worker uses `upsert` on `QRScanDaily` with `date` (PostgreSQL `Date` type) + `qrId` as the unique key. This allows efficient daily rollup without double-counting.

13. **Plan features are described in three places; only one decides access.**
    `PLAN_LIMITS` in `services/billing.service.ts` is authoritative — `getUserPlanLimits`
    returns it and `requirePlanFeature` checks it. The `Plan.features` JSON seeded by
    `prisma/seed.mjs` does **not** contain `abTesting`, `smartRouting` or `qrExpiry` at
    all, which looks like a bug but is harmless precisely because nothing gates on it.
    The frontend's `REQUIRED_PLAN` in `components/PlanFeatureGate.tsx` is a third copy,
    used only to name the plan in upgrade copy. If you move a feature between plans,
    change `PLAN_LIMITS` first; the other two are cosmetic and will silently disagree.

14. **The dashboard's plan gating fails OPEN, deliberately.** `usePlanFeature` treats an
    unknown plan (still loading, request failed) as allowed. The server is the only real
    gate, so guessing "allowed" costs at worst the 403 that would have happened anyway,
    while guessing "locked" tells a paying customer their feature is gone because one
    request timed out. Never move authorisation into this hook.

15. **Notification preferences are read with `readPrefs()`** (`utils/notification-prefs.util.ts`).
    Until 18 Oct 2026 they were saved as `JSON.stringify(prefs)` — a string inside the Json
    column — so every read returned the defaults and no toggle was ever honoured. Writes
    now store the object; `readPrefs` accepts both shapes. Honoured by: milestone alerts and
    the weekly digest (`engagement-email.service.ts`), the trial onboarding emails (`gettingStartedTips`), the 7/3/1-day renewal reminders (pause
    and expiry notices are always sent), and admin broadcasts (product updates).

16. **Three HTML entry files, not one** (SEO audit, 18 Oct 2026). `pnpm build` writes
    `dist/app-shell.html` (the empty SPA shell, emitted by `appShellPlugin` in
    `vite.config.ts`), `dist/index.html` (the PRERENDERED homepage) and `dist/404.html`
    (the NotFound page, prerendered by `scripts/prerender.mjs`). Before this, the
    homepage was an empty shell to non-JS crawlers and every unknown URL returned 200
    (a soft 404). nginx maps app routes to the shell and everything else to a file or a
    real 404 — so **a new public page must be added to `scripts/public-routes.mjs`**, or
    it 404s in production (it is not prerendered, and nothing falls back to the shell).
    A new logged-in/auth route must be added to the app-route regex in both
    `deploy/*.conf` files for the same reason.

17. **Static `<head>` tags are deleted before React renders.** react-helmet-async v3 on
    React 19 renders head tags as hoisted elements and does not adopt existing ones, so
    the fallback tags in `index.html` and the prerendered ones (`seo-collector.ts`) would
    otherwise sit next to Helmet's — two titles, two canonicals. They all carry
    `data-seo-static`, and `main.tsx` removes them first. Any head tag added to either
    place needs that attribute.

18. **The homepage hero QR is real and must keep scanning.** `QrArt` (`components/marketing/ui.tsx`)
    draws `heroQrMatrix.ts`, generated by `frontend/scripts/generate-hero-qr.mjs` (EC level H)
    for `https://genxqr.com/generate?utm_source=hero_qr`. The floating chips in `Hero.tsx` sit
    above/below the code because one over a finder eye stopped it decoding (checked with
    jsQR on headless-Chrome screenshots). After changing either file, screenshot the
    homepage and decode it again — across the animation, not one frame. The "scanning"
    decoration (beam, lit modules, sheen, logo glow, viewfinder brackets; keyframes
    `.mkt-qr-*` in index.css) was tuned by decoding 48 frames with jsQR and ZXing:
    a white gloss on the finder eyes failed every frame, and the beam's glow crossing
    an eye failed 1 in 32, so the beam/sheen are masked off the eyes (`mktNoEyes`)
    and the eyes carry no overlay. Keep anything new off the three eyes.

19. **`/generate/<type>` pages are distinct pages**, each with its own title, H1, intro and
    self-canonical (`TYPE_PAGES` in `StaticGeneratePage.tsx`). They used to share
    `/generate`'s canonical and content, which tells Google they are duplicates. Since 15 Nov 2026 each
    also has its own written guide and FAQs (`src/content/generator-guides.ts`, rendered by
    `components/marketing/GuideContent.tsx`); the FAQs are also the page's FAQPage schema, so they can't
    disagree. Before that the pages shared 93% of their text and the same five FAQ questions. A new
    type page needs: `TYPE_PAGES` + `TYPE_FROM_PATH` + a guide entry + App.tsx route +
    `public-routes.mjs` + a Footer link + `public/llms.txt`. Guide copy must only claim what
    `buildQRData` encodes. `/scanner` has the same treatment (`content/scanner-guide.ts`).
    **Sitemap `lastmod` is the day a page's prerendered HTML last changed** (`generate-sitemap.mjs`
    fingerprints dist pages like indexnow.mjs; state in gitignored `.sitemap-state.json` on the
    server), so it now runs AFTER prerender in the build script.
    **`/qr-codes` and `/qr-codes/<slug>`** (15 Nov 2026): one page per dynamic QR type, content in
    `src/content/qr-type-pages.ts`, layout `pages/marketing/QRTypePage.tsx`. public-routes.mjs reads the
    `slug: "…"` lines from that file (keep them one per line, four-space indent), and validate-seo fails if
    a sitemap URL prerenders the 404 page. "Create" links go through sign-up to `/app/create?type=<key>`,
    which opens the editor on that type. The file's header lists what the product does NOT do (no PDF
    viewer, no YouTube embeds, no store detection, no map on business pages, no vCard bio on the page…) —
    keep page copy inside what the templates actually render.
    **`/use-cases/<slug>`** (15 Nov 2026; `kirana` added 27 Dec 2026, split off from `retail`): nine India-first industry pages (`src/content/industry-pages.ts`,
    `pages/marketing/IndustryPage.tsx`), read into the sitemap the same way; the `/use-cases` cards link to
    them via `href`. Time-of-day routing is in the rule's own time zone since 16 Nov 2026 (whole hours, no days of the week).
    **`/compare/<slug>`** (15 Nov 2026, user OK'd naming competitors): GenXQR vs QR TIGER, Uniqode, Hovercode
    (`src/content/compare-pages.ts`). Competitor facts ONLY from their own sites, dated `COMPARED_ON`, sources
    linked on the page; each page says where the competitor is the better choice. Re-verify every competitor
    fact before changing `COMPARED_ON`. QR Code Generator PRO was left out: its prices couldn't be read.

20. **IndexNow runs at the end of `deploy.sh`** (`frontend/scripts/indexnow.mjs --submit`).
    It submits only public pages whose prerendered HTML changed (state in the gitignored
    `frontend/.indexnow-state.json` on the server); the key is `frontend/public/<key>.txt`.
    Without `--submit` it is a dry run — never pass it from a dev machine, where
    `SITE_URL` is also genxqr.com. Bing/Yandex only; Google ignores IndexNow.

23. **Analytics are loaded as EXTERNAL scripts, never inline, because of the strict CSP** (`script-src 'self'`,
    no `'unsafe-inline'`). Google Analytics (`lib/analytics.ts`, `VITE_GA_MEASUREMENT_ID`) and Microsoft Clarity
    (`lib/clarity.ts`, `VITE_CLARITY_PROJECT_ID`, added 25 Oct 2026) both no-op when their env var is unset, and are
    kicked off together in `App.tsx`'s `AnalyticsTracker`. Clarity's copy-paste snippet is inline — do NOT paste it;
    `clarity.ts` runs its bootstrap from our origin and loads `https://www.clarity.ms/tag/<id>`. CSP must allow
    `https://*.clarity.ms` in script-src and `https://*.clarity.ms https://c.bing.com` in connect-src (both
    `deploy/*.conf`). The project id (public) goes in the frontend build env (`frontend/.env.local`), not backend.
    **Both need consent** (built 9 Nov 2026, `lib/consent.ts` + `components/ConsentBanner.tsx`): nothing loads until the
    visitor accepts, each separately (stats / recordings); Reject is as easy as Accept; choice in localStorage
    `genxqr_consent`; "Cookie settings" in the footer and on /cookie-policy reopens it; withdrawing clears the cookies and
    reloads. Where they may run: GA everywhere on genxqr.com EXCEPT scan pages (`/l/`, `/r/`) and `/admin`; Clarity
    only on PUBLIC pages (not /app, admin, auth screens or scan pages) — the dashboard/admin layouts carry
    `data-clarity-mask` for a Clarity session started on a public page. Keep the Cookie Policy §3 and Privacy §4 in step.
    The banner is in the prerendered HTML (27 Dec 2026) so that it paints with the page; `.consent-early` (index.css) hides
    it until React starts, unless `public/theme-init.js` found no saved choice. A new storage key must change in both files.

22. **Cloudflare Turnstile is optional and enabled by two keys together** (added 25 Oct 2026, after the external
    assessment). Backend `TURNSTILE_SECRET_KEY` + frontend `VITE_TURNSTILE_SITE_KEY`. With neither set, register,
    login and contact behave exactly as before — `turnstile.service.verifyTurnstileToken` is a no-op and the
    `Turnstile` widget renders nothing. When the secret is set, `requireTurnstile` (after the rate limiter, before
    the handler) rejects a missing/invalid token with 403, but FAILS OPEN if Cloudflare's siteverify is unreachable
    (an outage must not lock out every login; the password still gates login). The token rides in the JSON body as
    `turnstileToken` or the `cf-turnstile-response` header. CSP must allow `challenges.cloudflare.com` in script-src
    and frame-src (both `deploy/*.conf`). Covered by `tests/integration/turnstile.test.ts`.

21. **Blog and careers are `noindex` while empty**, and `/blog` drops out of the sitemap
    until a post is published (`sitemap: BLOG_ROUTES.length > 0` in `public-routes.mjs`).
    Both flip automatically: publishing a post or listing a job removes the noindex.

22. **Security audit (22–24 Oct 2026) — rules to keep.** Each has a test that fails without it.
    - Scan pages: `/api/public/qr` applies the same gate as a scan (`scanAvailability`: blocked
      owner, `disabledByAdminAt`, inactive, dates, scan limit, quota) and screens content links and
      `fallbackUrl` against the blocklist. Password-protected landing codes open via a 10-minute
      `?access=` token (`signQRUnlock`), never by relaxing the 404.
    - Admin "Force deactivate" sets `QRCode.disabledByAdminAt`: the owner's toggle, a renewed plan
      and scans all respect it; only an admin reactivates. Admin delete/deactivate clear the cache.
    - Smart routing / A/B apply at scan time only while the owner's plan has them; deleting rules
      and variants needs no plan.
    - Sessions: a rotated refresh token replayed > 30 s later ends ALL sessions (`rotatedAt`);
      within 30 s it is two tabs and is honoured. Admin set-password revokes sessions and refuses
      admin targets. Admin logout calls /api/auth/logout; `clearClientSession` clears the query cache.
    - Google sign-in requires Google-verified email; linking to an UNVERIFIED account strips its
      password/sessions/tokens. Drive OAuth `state` uses its own key; `verifyAccessToken` requires
      sub/email/role.
    - Billing: purchases are serialised per user (`purchase:<id>` advisory lock) and referral
      qualification is conditional. Trials are remembered per inbox in `TrialUsage` (survives
      deletion). Coupons that can make a plan free need SUPER_ADMIN (`couponCanMakePurchaseFree`).
      `verify-payment` accepts only `genxqr_` orders tagged with the caller.
    - Webhooks: `isNonPublicAddress` (utils/ip-classify) for every IP form; the resolved address is
      PINNED for the request (`postWebhook`), responses are read ≤ 1000 bytes, retries are claimed
      (`claimDelivery`) so one PM2 process sends each, `deliverWebhookEvent` never rejects.
    - Emails: `buildEmailShell` escapes the subject; every builder escapes names. Pass subjects raw.
    - CSV cells go through `csvCell` (quotes + neutralises leading = + - @). Upload/avatar/CV file
      names are random. Scan jobs write in one transaction. Production refuses placeholder or
      identical JWT secrets. `disabledByAdminAt`, `TrialUsage`, `rotatedAt` came with migrations.
    - (24 Oct, decided with the user) A blocklisted account — "user" id or "email" — cannot sign
      in, refresh, use its current session, the admin panel or its API keys (`isAccountBlocked`).
      The public contact form's confirmation is fixed text (`buildContactConfirmationEmail`).
      forgot-password answers before doing the work (equal timing). Team members beyond the
      owner's seats — latest joiners — are suspended (`withinSeats`, "No seat" badge). Scanner IPs
      are shown masked everywhere (`maskIp`, 203.0.113.x). Deleting an attached file needs
      `qr:delete` (owner/admin). A code's `scanLimit` slot is reserved atomically after the
      password gate (`reserveScanSlot`). Impersonation tokens carry `act`: audit rows get
      `metadata.impersonatedBy` (Prisma `$use` + `requestContext`), and API keys, webhooks,
      payments/plan changes, password change and account deletion are refused
      (`forbidWhileImpersonating`). Coupon uses store `inboxHash` and survive account deletion.
    - The Cashfree webhook has NO timestamp age check, on purpose — see cashfree.service.ts.
    - (24 Oct, dependency advisories) One unauthenticated request could kill a worker. body-parser
      must stay ≥ 1.20.9: with a `verify` (ours keeps the webhook raw body) 1.20.x left the
      decoder piped after a 415, and our error handler — unlike Express's default — does not
      unpipe, so bad gzip bytes threw. multer must stay ≥ 2.5.0 AND every instance must spread
      `MULTIPART_FIELD_LIMITS` (utils/multipart-limits.util.ts): its nesting/array-index limits
      are opt-in, and `a[4294967294]` + `a[b]` blocked the event loop > 30 s on the public CV
      upload. Both proven in `tests/integration/request-crash.test.ts`.

24. **Security review (11 Nov 2026) — rules to keep.** Each has a test that fails without it.
    - **The pixel page is sandboxed.** `pixelPageCsp` starts with `sandbox allow-scripts` (no `allow-same-origin`):
      the trackers run code the CODE OWNER controls — a Tag Manager container is arbitrary script — on genxqr.com,
      whose localStorage holds the dashboard and admin token. `SANDBOX_STANDINS` (first script on the page) gives
      the trackers in-memory cookies/storage and a non-"null" `window.origin`; without them GA, LinkedIn and TikTok
      send nothing (checked in Chrome: all five send their hit with it). Never add `allow-same-origin`, and a new
      tracker must be tested under the sandbox. Each scan is a new visitor to the tracker (no cookie survives).
    - **Two-factor at sign-in is limited per ACCOUNT** (`2fa:signin-fail:<userId>`, 10 wrong codes an hour, then the
      code step is paused and the owner emailed — `2fa_wrong_codes`), not only per challenge. Recovery codes are
      removed with `array_remove` in SQL.
    - **`/v1/mcp` refuses JSON-RPC batches** (an array body): the limiter and the monthly quota count HTTP requests.
    - **OAuth for AI apps:** nothing redirects to a client's address without a signed-in person's answer —
      `refuseMalformedAuthorize` and `authorize()` answer 400 instead (registration is public, so an error redirect
      was an open redirect). The consent page shows the full address access is sent to and `impersonates` when a
      well-known name (`KNOWN_APPS`) does not return to that company's domain. Password reset/change, the takeover
      paths and admin set-password revoke `oAuthToken` rows as well as sessions. API keys are NOT revoked by a
      password change (integrations would break) — say so if asked.
    - **Forms:** at most `MAX_RESPONSES_PER_CODE_PER_HOUR` (600) answers per code per hour. A change of `type`
      without new content re-validates the STORED content for the new type (`updateQR`).
    - **SSO never signs in a non-USER role** (`sso_staff_account`). Copies/duplicates keep `disabledByAdminAt`.
      Switching a share-report link off deletes its cached copies.
    - **Lapsed custom domains are released after 30 days** (decided with the user 13 Nov 2026 — nobody used custom
      domains yet): `releaseLapsedDomains` (expiry worker) stamps `CustomDomain.lapsedSince` when the owner's plan
      stops including them, clears it if the plan returns, and after `LAPSED_DOMAIN_DAYS` removes the hostname from
      Cloudflare and the row (codes fall back to genxqr.com links; prints on that host stop working). Migration
      `20261113100000_custom_domain_lapse`.
    - **API keys and passwords** (decided 13 Nov 2026): a password change or reset keeps API keys (integrations
      would stop) and the "password was changed" email — now also sent after a reset link is used — says so and
      where to delete a key. Only the SUPER_ADMIN set-password (the lockdown for a compromised account) switches
      the account's keys off.
    - **Zod is v4** (13 Nov 2026). Two differences that bite: `optional()` now APPLIES an inner `.default()`, so an
      update schema must strip defaults (`withoutDefaults` in qr.service — else a partial design update resets the
      omitted fields); an object's own default must be `.prefault({})` for nested defaults to apply. `z.record` needs
      a key schema, and an enum-keyed record that may be incomplete is `z.partialRecord`.
    - Decided not to do (ask before changing): revoke other sessions when two-factor is turned on; hash OAuth client
      secrets. Still open on the server side, not in code:
      `/uploads/` on the custom-domains vhost serves every account's files on every customer host.

25. **Every page is its own download, and the fonts are ours** (26 Dec 2026). `App.tsx` used to import every page,
    so each visitor waited for one 3.2 MB script with the dashboard and admin panel in it. Now:
    - Pages are declared `const X = lazyPage("pages/…/X")` (`lib/lazyPage.tsx`), never imported at the top of `App.tsx`.
      Plain `React.lazy` does not work here: it always suspends once, so prerendering would write an empty page and
      hydration would throw the good one away. `entry-server.tsx` and `main.tsx` await `preloadRoute(path)` before rendering.
    - Anything `App.tsx`, `Navbar`, `Footer` or `MarketingLayout` imports is downloaded by everyone. Keep `lib/api.ts`
      (120 KB) out of them: that is why `getTokenRole` has its own file. A heavy library a page needs only after a
      click belongs in an `import()` inside that page, as the scanner does with jsQR.
    - `prerender.mjs` writes `<link rel="modulepreload">` for each page's own files (from `dist/.vite/manifest.json`) and
      fails the build if a page rendered as a Suspense fallback.
    - After a deploy an open tab asks for file names that are gone. `lib/staleBuild.ts` reloads once (at most once a minute,
      straight from the server: `?from-server=1` keeps the service worker out of that load); if that doesn't help, `PageErrorBoundary` shows "This page didn't load".
      It names no brand because scan pages on customers' domains can show it.
    - The service worker answers a returning visitor from the copy saved on their last visit, so a page added by a deploy is
      unknown to that copy. `components/UnlessOutdated.tsx` wraps "This page doesn't exist" (and the redirect for an unknown
      blog post): it asks the server first, and reloads when the server has the page and a newer build. A new route that
      handles an unknown `:slug` some other way needs the same wrapper.
    - Fonts: `src/fonts.css` + `src/assets/fonts/` (Inter, Bricolage Grotesque, JetBrains Mono; OFL licences beside them).
      They are NOT preloaded, on purpose: measured on a phone over a slow line, preloading delayed the first paint by 0.8 s.
      Until they arrive text shows in "Inter Fallback" / "Bricolage Fallback" (the device's Arial or Roboto resized to match,
      end of `fonts.css`, second in the lists in `tailwind.config.js`), so nothing jumps; re-measure those if a font changes.
      Under `/assets/` because custom domains serve nothing else. The rupee sign has its own tiny files — read the header
      of `fonts.css` before regenerating. The vhosts' CSP still allows fonts.googleapis.com / fonts.gstatic.com: unused
      now, and safe to drop once this build has been live for a while (cached copies of the old one still ask for them).

26. **The first screen must be visible without waiting for scripts** (27 Dec 2026). Google times a page by when its largest
    text shows (LCP). `Reveal` (`components/marketing/ui.tsx`) used to start everything at `opacity-0`, so 46 public pages
    hid their heading until React ran. Now it hides only what starts below the screen, after React has started. Don't start
    first-screen content at opacity 0, in a class or a keyframe (`rise` in tailwind.config.js slides without fading).
    Its trigger is the block's top edge, not a share of its height: with `threshold: 0.15` a block taller than about six
    screens never appeared, which left the Privacy Policy blank on phones.
    - **A `.js` file outside /assets/ is cached for a year under its name** (`immutable`, browsers and Cloudflare), so an edit
      to it never reaches returning visitors. `theme-init.js` is therefore served as `/assets/theme-init-<hash>.js`
      (`hashedThemeInitPlugin` in vite.config.ts); do the same for any other script added to `public/`.
    - **`theme-init.js` applies the saved theme before the first paint**, by path: `dashboard-theme` under /app,
      `marketing-theme` on the public pages, light on every other app route. A new route outside those two layouts must be
      added to its list. Don't read a stored value while rendering a public page (`useState(() => localStorage…)`): the
      markup then differs from the prerendered HTML and React rebuilds the whole page (error 418). Read it in an effect.
    - **`theme-init.js` also replaces `localStorage` with an in-memory copy when the browser blocks it** (it throws, or is
      null in some in-app browsers); before, those visitors got "This page didn't load" on the public pages. `sessionStorage` is left
      alone on purpose, so keep its uses in try/catch: `lib/staleBuild.ts` relies on the failure to avoid a reload loop.
    - `scripts/page-fingerprint.mjs` decides whether a page changed, for the sitemap's lastmod and IndexNow. It leaves out
      the cookie banner; add anything else that is on every page and says nothing about it.
