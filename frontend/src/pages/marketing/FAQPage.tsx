import { useState } from "react"
import { Link } from "react-router-dom"
import {
  ArrowRight, MessageCircle,
  QrCode, BarChart3, IndianRupee, ShieldCheck, Rocket,
  Plug,
} from "lucide-react"
import { SEOMeta } from "@/components/SEOMeta"
import { PageHero } from "@/components/marketing/PageHero"
import { FaqAccordion } from "@/components/marketing/FaqAccordion"
import { MktContainer, MktButton, IconTile } from "@/components/marketing/ui"
import { cn } from "@/lib/utils"

// ─── JSON-LD schema ───────────────────────────────────────────────────────────
// Deliverable 8: FAQPage + SoftwareApplication
// Selecting highest-value questions across all categories for featured snippets.

const FAQ_JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "GenXQR",
    "applicationCategory": "BusinessApplication",
    "operatingSystem": "Web",
    "url": "https://genxqr.com",
    "offers": [
      {
        "@type": "Offer",
        "name": "Free Plan",
        "price": "0",
        "priceCurrency": "INR",
        "description": "12 static QR code types: URL, WiFi, WhatsApp, Instagram, UPI, SMS, phone, vCard, email, location, YouTube and plain text. No credit card required.",
      },
      {
        "@type": "Offer",
        "name": "Starter",
        "price": "299",
        "priceCurrency": "INR",
        "description": "50 dynamic QR codes, full scan analytics by city and device, scheduled expiry, CSV export.",
      },
      {
        "@type": "Offer",
        "name": "Pro",
        "price": "799",
        "priceCurrency": "INR",
        "description": "150 QR codes, unlimited scans, A/B testing, smart routing, team seats, REST API, webhook events.",
      },
      {
        "@type": "Offer",
        "name": "Business",
        "price": "2499",
        "priceCurrency": "INR",
        "description": "1,000 QR codes, unlimited scans, bulk generation, white-label, priority support.",
      },
      {
        "@type": "Offer",
        "name": "Agency",
        "price": "5999",
        "priceCurrency": "INR",
        "description": "Manage up to 15 clients, each with its own QR codes, brand and custom domain; agency-branded client reports.",
      },
    ],
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": "Does GenXQR work with Zapier, Make or n8n?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. GenXQR has its own apps for Zapier and Make — in beta, added through the invite links on the API docs page (genxqr.com/api-docs, Integrations). They trigger on every scan (with location, device, OS and browser) and on new, updated or deleted codes, and can create a code, change its destination, switch it on or off, or delete it. n8n works with GenXQR through its built-in Webhook and HTTP Request nodes, no install needed. All of them need the Pro plan or higher and an API key from your dashboard (API Keys).",
        },
      },
      {
        "@type": "Question",
        "name": "What is the difference between static and dynamic QR codes?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "A static QR code has the destination permanently encoded — once printed, it cannot be changed. A dynamic QR code contains a short redirect link you can update at any time without reprinting. Dynamic codes also track every scan with city, device, and time data. Use static for permanent content; use dynamic for menus, campaigns, packaging, and anything that may change. Dynamic QR codes are available on GenXQR from ₹299/month.",
        },
      },
      {
        "@type": "Question",
        "name": "Can I edit a QR code after it has been printed?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes — if it is a dynamic QR code. With GenXQR, you can change the destination URL, swap the PDF, or redirect to a new offer at any time from your dashboard. The change goes live in under one second. The printed QR code image never needs to change. This works on menus, packaging, flyers, banners, and any other printed or digital material.",
        },
      },
      {
        "@type": "Question",
        "name": "Is GenXQR free?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. GenXQR's free static QR generator needs no account at all — go to genxqr.com/generate, pick a type, and download a PNG. No credit card and the codes never expire. Dynamic QR codes with full scan analytics start at ₹299/month on the Starter plan.",
        },
      },
      {
        "@type": "Question",
        "name": "How do I track who scanned my QR code?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "GenXQR tracks every scan on dynamic QR codes automatically — no setup required. Your dashboard shows the exact timestamp, city, country, device type, operating system, and browser for every scan, updated in real time. You can filter by date range and export up to the 10,000 most recent scans per QR code to CSV. No app is required for the person scanning. Scan analytics are available from the Starter plan at ₹299/month.",
        },
      },
      {
        "@type": "Question",
        "name": "Does GenXQR work in India?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes — GenXQR is built specifically for India. Pricing is in INR from ₹299/month. Payments accept UPI, debit cards, credit cards, and net banking via Cashfree. Scan analytics cover Indian cities across every state. Support is available in Indian Standard Time (IST).",
        },
      },
      {
        "@type": "Question",
        "name": "What payment methods does GenXQR accept?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "GenXQR accepts UPI, debit cards, credit cards, and net banking via Cashfree — India's payment gateway. All payments are in Indian Rupees (INR). You can choose monthly or yearly billing. Yearly plans save up to 20% compared to monthly. A PDF invoice for every payment can be downloaded from Billing in your dashboard.",
        },
      },
      {
        "@type": "Question",
        "name": "How many QR code types does GenXQR support?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "GenXQR supports 20 QR content types: URL, PDF, Video, Multi-Link (social page), Social Media, vCard (contact card), Image Gallery, Business Info, App Download, MP3, Restaurant Menu, WiFi, WhatsApp, Instagram, Facebook, Coupon, UPI Payment, Google Review, Event, and Lead / Feedback Form.",
        },
      },
      {
        "@type": "Question",
        "name": "Is GenXQR secure?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "Yes. GenXQR uses HTTPS on every connection, bcrypt password hashing, short-lived JWT authentication with HttpOnly refresh cookies, and rate limiting on sign-in and API endpoints. QR codes can be password-protected and set to expire after a date or scan limit. For each scan we record the scanner's IP address, approximate location looked up from it (city, region, country), device type, OS, browser, and referrer — never names, email addresses, or GPS location. All data is stored on servers we operate and secure.",
        },
      },
    ],
  },
]

// ─── FAQ data ─────────────────────────────────────────────────────────────────
// Deliverable 4 + 7: Full copy rewrite across 6 categories — 24 questions total (referral + coupon questions added 22 Oct 2026).
// Benefit-led answers, India-first examples, INR pricing, no jargon.
// False claims corrected: bcrypt (not Argon2id), retention = while subscribed + 3 months after lapse (subscription-expiry.service).

type FAQCategory = {
  id: string
  label: string
  icon: React.ReactNode
  items: { q: string; a: string }[]
}

const faqCategories: FAQCategory[] = [
  {
    id: "getting-started",
    label: "Getting started",
    icon: <Rocket size={16} />,
    items: [
      {
        q: "What is GenXQR?",
        a: "GenXQR is a QR code platform for Indian businesses. Create static QR codes (free, no account) or dynamic QR codes (editable after printing, with scan analytics). Supports 20 QR types — URL, WiFi, WhatsApp, vCard, PDF, menu, coupon, UPI payment, Google review, events, lead forms and more. Plans start at ₹299/month. The free plan lets you create static QR codes with no expiry and no credit card required.",
      },
      {
        q: "Is GenXQR free?",
        a: "Yes. For static QR codes (12 types, including URL, WhatsApp, WiFi, Instagram, UPI and vCard) you don't even need an account — no credit card, no expiry: go to genxqr.com/generate, pick a type, customise the colour and style, and download a 600px PNG. Dynamic QR codes with full scan analytics and editing after print start at ₹299/month on the Starter plan; smart routing is available from Pro.",
      },
      {
        q: "Do I need to download anything?",
        a: "No. GenXQR is entirely web-based. QR generation, preview, customisation, and analytics all run in your browser — on desktop or mobile. The person scanning your QR code also needs no app.",
      },
      {
        q: "Does GenXQR work in India?",
        a: "Yes — GenXQR is built specifically for India. Pricing is in INR from ₹299/month. Payments accept UPI, debit cards, credit cards, and net banking via Cashfree. Scan analytics cover Indian cities across every state. Support is available in Indian Standard Time (IST).",
      },
    ],
  },
  {
    id: "qr-codes",
    label: "QR codes",
    icon: <QrCode size={16} />,
    items: [
      {
        q: "What is the difference between static and dynamic QR codes?",
        a: "A static QR code has the destination permanently encoded — once printed, it cannot be changed. A dynamic QR code contains a short redirect you can update any time without reprinting. Dynamic codes also track every scan with city, device, OS, and time data. Use static for content that never changes (WiFi password, phone number); use dynamic for menus, campaigns, packaging, and events. Dynamic QR codes start at ₹299/month on GenXQR.",
      },
      {
        q: "Can I edit a QR code after it has been printed?",
        a: "Yes — if it is a dynamic QR code. From your dashboard, change the destination URL, swap the PDF, or update the offer at any time. The change goes live in under one second. The printed QR image never needs to change. This works on restaurant menus, product packaging, event badges, flyers, banners, business cards, and signboards.",
      },
      {
        q: "How many QR types does GenXQR support?",
        a: "GenXQR supports 20 QR content types: URL, PDF, Video, Multi-Link social page, Social Media, vCard (contact card), Image Gallery, Business Info, App Download, MP3, Restaurant Menu, WiFi, WhatsApp, Instagram, Facebook, Coupon, UPI Payment, Google Review, Event, and Lead / Feedback Form.",
      },
      {
        q: "How do I create a QR code for a restaurant menu?",
        a: "Create a dynamic QR code and set the destination to your menu URL — your own website, a PDF on Google Drive, or a Zomato/Swiggy page. Print it on table tents or wall holders. When the menu changes — prices, availability, specials — update the destination from your dashboard in seconds. Every table's QR updates instantly, no reprint. Starter plan starts at ₹299/month.",
      },
      {
        q: "Can I add my logo to a QR code?",
        a: "Yes — on paid plans. The QR editor lets you upload a logo image that appears in the centre of the QR code. You can control the size and margin. Logo upload is available on the Starter plan (₹299/month) and above. The free static generator on genxqr.com/generate does not include logo upload.",
      },
      {
        q: "What download formats are available?",
        a: "The free generator at genxqr.com/generate downloads a 600px PNG — ready for print and digital use. On paid plans, the full QR editor downloads PNG, JPEG, and WebP, plus SVG and editable vector PDF for vector-quality export suitable for large-format printing.",
      },
    ],
  },
  {
    id: "analytics",
    label: "Analytics",
    icon: <BarChart3 size={16} />,
    items: [
      {
        q: "How do I track who scanned my QR code?",
        a: "GenXQR tracks every scan on dynamic QR codes automatically — no setup needed. Your dashboard shows the timestamp, city, country, device type (mobile/tablet/desktop), OS, and browser for every scan, updated in real time. Filter by date range and export up to the 10,000 most recent scans per QR code to CSV. No app is required for the person scanning. Scan analytics are included from the Starter plan at ₹299/month.",
      },
      {
        q: "Can I see scans for each place where my QR code is printed?",
        a: "Yes. Add your places in Places — a name such as Millennium City Centre Metro, and optionally a location ID, city, address and map pin — and give each place its own QR code. One printed image cannot tell which of its copies was scanned, so a separate code per place is what makes per-place counts possible. Pick the place when you create a code, tick existing codes with “Assign codes” on the Places page, use “Copy to other places” to make one copy per place in one go, or add a place column to a bulk upload. Analytics then shows scans per place, and each code's scan log lists every scan with its exact date and time.",
      },
      {
        q: "What scan data does GenXQR collect?",
        a: "For each scan we record: timestamp, IP address, country, region, city, and approximate coordinates (all looked up from the IP address, not GPS), device type (mobile/tablet/desktop), operating system (iOS/Android/Windows/macOS), browser, the full user-agent string, and the referring page if the browser sends one. We do not collect GPS location, names, email addresses, or phone numbers from the person scanning. In your dashboard, API and CSV exports, IP addresses are shown with the last part hidden (for example 203.0.113.x). Scan data is stored on servers we operate and secure.",
      },
      {
        q: "How long is analytics data retained?",
        a: "Scan history is kept for as long as your plan or trial is active, on every plan — there is no per-plan history limit. If the plan ends and the account moves to Free, the history is kept for 3 more months and then deleted (raw scans, daily totals and per-code counts). Your QR codes are not deleted — they stay paused and can be renewed. While the data is kept, the most recent 10,000 scans per QR code can be exported to CSV.",
      },
    ],
  },
  {
    id: "integrations",
    label: "Integrations",
    icon: <Plug size={16} />,
    items: [
      {
        q: "Does GenXQR work with Zapier, Make or n8n?",
        a: "Yes. GenXQR has its own apps for Zapier and Make — in beta, added through the invite links on the API docs page (genxqr.com/api-docs, Integrations). They trigger on every scan (with location, device, OS and browser) and on new, updated or deleted codes, and can create a code, change its destination, switch it on or off, or delete it. n8n works with GenXQR through its built-in Webhook and HTTP Request nodes, no install needed. All of them need the Pro plan or higher and an API key from your dashboard (API Keys).",
      },
    ],
  },
  {
    id: "pricing",
    label: "Plans & pricing",
    icon: <IndianRupee size={16} />,
    items: [
      {
        q: "What plans does GenXQR offer?",
        a: "Free (₹0): static QR codes, no credit card. Starter (₹299/month): 50 dynamic QR codes, 5,000 scans/month, full analytics, CSV export. Pro (₹799/month): 150 QR codes, unlimited scans, A/B testing, smart routing, 5 team seats, REST API, webhooks. Business (₹2,499/month): 1,000 QR codes, unlimited scans, 20 team seats, bulk generation, white-label. Agency (₹5,999/month): manage up to 15 clients, each with its own QR codes, brand and custom domain, sharing 5,000 QR codes that you split between them, with unlimited scans, plus client reports under your agency's brand. Enterprise (₹9,999/month): custom limits, up to 50 clients, dedicated support. Yearly billing saves up to 20%.",
      },
      {
        q: "What happens if I use up my monthly scans?",
        a: "Pro, Business, Agency and Enterprise have unlimited scans, so this only applies to Starter (5,000 a month). On Starter, your QR codes stop redirecting until your scan count resets or you upgrade — people who scan them see a \"scan limit reached\" page, or the code's fallback URL if you set one. Each device counts once per code every 4 hours, so people re-opening your code do not use up your allowance (they still appear in your analytics). The month runs from your plan's start date (a plan that started on the 17th resets on the 17th), and yearly plans get the monthly allowance each month. We email you at 80% and 100% of your allowance.",
      },
      {
        q: "Can my team work on the same QR codes?",
        a: "Yes — on Pro (5 seats) and Business (20 seats); seats include yours. Invite people by email into your workspace. Admins can create, edit, switch on/off and delete your codes, view analytics and manage members; Editors can create, edit and switch codes on/off but not delete them; Viewers can see codes and analytics only. Codes created in your workspace belong to you and count against your plan. Billing, API keys and webhooks stay with the owner.",
      },
      {
        q: "What payment methods does GenXQR accept?",
        a: "GenXQR accepts UPI, debit cards, credit cards, and net banking — all in Indian Rupees (INR) via Cashfree. You can choose monthly or yearly billing. A PDF invoice for every payment can be downloaded from Billing in your dashboard. No foreign transaction fees — everything is priced and billed in INR.",
      },
      {
        q: "Can I cancel anytime?",
        a: "Yes. Cancel at any time from Billing in your dashboard — no penalties, no questions. Your account stays active until the end of the current billing period. After that it reverts to the free plan and your QR codes are paused (not deleted); scan history is kept for 3 months after that, then deleted. Reactivate any time by upgrading again.",
      },
      {
        q: "Do you have a referral programme?",
        a: "Yes. Every account has a personal invite link under Refer & earn in your dashboard. When a friend signs up through it and makes their first paid purchase, you each get 20% of what they paid as GenXQR credit. The credit becomes usable 15 days after the purchase and is applied automatically at your next checkout, up to the full price. It can't be withdrawn as cash. Only a friend's first purchase counts, and you can refer each person once. Full rules are in our Terms of Service, section 4.",
      },
      {
        q: "How do coupon codes work?",
        a: "Enter the code at checkout on the Billing page, or open a coupon link, which remembers the code for 30 days and applies it when you check out. Each code has its own terms: which plans and billing cycles it works on, when it expires, and how many times it can be used. By default, a code can be used once per account. If a code covers the whole price, your plan is activated without any payment. GenXQR credit, if you have any, is applied after the coupon.",
      },
      {
        q: "Do you offer refunds?",
        a: "We offer a 7-day money-back guarantee on new subscriptions. If you are not satisfied within the first 7 days, contact us and we will issue a full refund. After 7 days, payments are non-refundable — but you can cancel to stop future charges.",
      },
    ],
  },
  {
    id: "security",
    label: "Security & privacy",
    icon: <ShieldCheck size={16} />,
    items: [
      {
        q: "Is GenXQR secure?",
        a: "Yes. All connections use HTTPS. Passwords are hashed with bcrypt (cost factor 12). Authentication uses short-lived (15-minute) JWT access tokens, renewed by a refresh token kept in an HttpOnly cookie that JavaScript cannot read. Sign-in and API endpoints are rate-limited. QR codes can be password-protected and set to expire automatically after a date or scan count. We follow OWASP Top 10 security practices.",
      },
      {
        q: "Where is my data stored?",
        a: "All GenXQR data — your account, QR codes, and scan analytics — is stored on servers we operate and secure. Every connection to them uses HTTPS.",
      },
      {
        q: "What data does GenXQR collect from people who scan QR codes?",
        a: "When someone scans a GenXQR dynamic QR code, we record: the timestamp, the IP address, city, region, country, and approximate coordinates (derived from the IP address), device type, OS, browser, the full user-agent string, and the referring page if one is sent. We do not record the scanner's name, email, phone number, or exact GPS location. IP addresses are shown to you with the last part hidden.",
      },
    ],
  },
]

// ─── Page component ───────────────────────────────────────────────────────────

export default function FAQPage() {
  const [activeCategory, setActiveCategory] = useState<string>("getting-started")

  return (
    <>
      {/*
        Deliverable 1: SEO title (55 chars) — target keyword: "qr code generator"
        Deliverable 2: Meta description (156 chars) — benefit-led with CTA
        Deliverable 8: JSON-LD — FAQPage + SoftwareApplication
      */}
      <SEOMeta
        title="FAQ — Dynamic QR Codes, Scan Analytics & Billing"
        description="Every GenXQR question answered — dynamic vs static QR codes, scan analytics, plans from ₹299/month, data security, and billing. Free plan, no credit card needed."
        url="/faq"
        jsonLd={FAQ_JSON_LD}
      />

      {/* ── Hero ─────────────────────────────────────────────────────────────── */}
      {/*
        Deliverable 3: H1 rewrite — differs from title tag, benefit-led
        Deliverable 6: 3 A/B variants
          Variant A (active): "Every question about QR codes and GenXQR, answered"
          Variant B: "Your Questions About QR Codes. Our Honest Answers."
          Variant C: "Stop Googling. Everything About GenXQR Is Right Here."
      */}
      <PageHero
        eyebrow="Help & FAQ"
        title={<>Every question about QR codes and GenXQR, answered</>}
        intro={
          // Deliverable 4: Subheading — benefit-led, replaces generic copy
          <>
            20 questions across 5 categories — getting started, QR types, analytics,
            pricing, and security. If it's not here,{" "}
            <Link to="/contact" className="text-accent hover:text-accent-ink underline underline-offset-2">
              ask us directly →
            </Link>
          </>
        }
        actions={
          // Deliverable 5: Hero CTAs — primary + secondary
          // Deliverable 9: Internal links
          <>
            <MktButton href="/generate" variant="accent" size="lg">
              Create Your First QR Code — Free
              <ArrowRight size={16} />
            </MktButton>
            <MktButton href="/pricing" variant="outline" size="lg">
              See all plans from ₹299/month
            </MktButton>
          </>
        }
      />

      <section className="pb-20 md:pb-28 bg-paper">
        <MktContainer className="max-w-4xl">

          {/* ── Category nav tabs ─────────────────────────────────────────────── */}
          {/* Deliverable 10 fix: QR Tiger has a search bar; we add category tabs
              as the navigation layer — faster than scrolling through 24 questions */}
          <div className="flex flex-wrap gap-2 justify-center mb-10">
            {faqCategories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-sm font-medium transition-all",
                  activeCategory === cat.id
                    ? "bg-accent-soft text-accent border-accent/30"
                    : "border-line text-ink-soft hover:text-ink hover:border-ink/20",
                )}
              >
                {cat.icon}
                {cat.label}
              </button>
            ))}
          </div>

          {/* ── FAQ list ─────────────────────────────────────────────────────── */}
          {/* Deliverable 4: All answers rewritten — benefit-led, India-first, jargon removed */}
          {/* False claims corrected: bcrypt (not Argon2id), retention = while subscribed + 3 months after lapse */}
          {/* Every category is in the HTML; the tabs only show/hide them. This
              replaces a separate screen-reader-only copy of all answers, which
              screen readers read twice and crawlers saw as duplicate text. */}
          {faqCategories.map((cat) => (
            <div key={cat.id} hidden={cat.id !== activeCategory} className="mb-8">
              <h2 className="flex items-center gap-2 font-display font-semibold text-lg text-ink mb-4">
                <span className="w-1.5 h-5 rounded-full bg-accent" />
                {cat.label}
              </h2>
              <FaqAccordion items={cat.items} />
            </div>
          ))}

          {/* ── Browse all categories strip ──────────────────────────────────── */}
          <div className="flex flex-wrap gap-2 justify-center">
            {faqCategories
              .filter((cat) => cat.id !== activeCategory)
              .map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line text-xs text-ink-faint hover:text-ink-soft hover:border-ink/20 transition-all"
                >
                  {cat.icon}
                  See {cat.label} questions →
                </button>
              ))}
          </div>

        </MktContainer>
      </section>

      {/* ── Still have questions? ─────────────────────────────────────────────── */}
      {/* Deliverable 9: Internal links — /contact, /features, /dynamic-qr */}
      <section className="py-20 md:py-24 bg-paper-pure border-y border-line">
        <MktContainer>
          <div className="mx-auto max-w-2xl rounded-[28px] border border-line bg-paper p-8 md:p-10 text-center shadow-card">
            <IconTile icon={MessageCircle} tint="violet" className="mx-auto" />
            <h2 className="mt-5 text-2xl md:text-3xl font-bold font-display tracking-tightest text-ink">
              Still have a question?
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-soft max-w-md mx-auto">
              If your question isn't here, reach out directly. We respond to every message
              — usually within a few hours during Indian business hours.
            </p>
            <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
              <MktButton href="/contact" variant="accent" size="lg">
                Ask us your question
                <ArrowRight size={15} />
              </MktButton>
              <MktButton href="/features" variant="outline" size="lg">
                Explore all features
              </MktButton>
            </div>

            {/* Quick reference internal links */}
            <div className="mt-8 pt-6 border-t border-line flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-ink-faint">
              <Link to="/generate" className="hover:text-accent transition-colors">
                Free QR generator →
              </Link>
              <Link to="/dynamic-qr" className="hover:text-accent transition-colors">
                How dynamic QR works →
              </Link>
              <Link to="/pricing" className="hover:text-accent transition-colors">
                View pricing →
              </Link>
              <Link to="/use-cases" className="hover:text-accent transition-colors">
                Use cases by industry →
              </Link>
            </div>
          </div>
        </MktContainer>
      </section>
    </>
  )
}
