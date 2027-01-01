import { Link } from "react-router-dom"
import { BrandLogo } from "@/components/BrandLogo"
import { BrandTile, OWN_BRANDS } from "@/components/ui/brand-tile"
import { SOCIAL_PROFILES } from "@/lib/site"
import { openConsentSettings } from "@/lib/consent"

interface FooterSection {
  title: string
  links: { label: string; href: string }[]
}

/**
 * One entry per column; a column may stack two sections. The main /qr-codes,
 * /use-cases and /compare pages are linked here (since 25 Dec 2026) so they get
 * a link from every public page, as the free tools and legal pages do.
 */
const footerColumns: FooterSection[][] = [
  [
    {
      title: "Product",
      links: [
        { label: "Features", href: "/features" },
        { label: "QR Code Types", href: "/qr-codes" },
        { label: "Compare", href: "/compare" },
        { label: "Pricing", href: "/pricing" },
        { label: "Use Cases", href: "/use-cases" },
        { label: "AI Assistants (MCP)", href: "/ai-assistants" },
        { label: "API Docs", href: "/api-docs" },
        { label: "Changelog", href: "/changelog" },
      ],
    },
    {
      title: "Alternatives",
      links: [
        { label: "QR TIGER Alternative", href: "/compare/qr-tiger" },
        { label: "Uniqode Alternative", href: "/compare/uniqode" },
        { label: "Hovercode Alternative", href: "/compare/hovercode" },
      ],
    },
  ],
  [
    {
      title: "Dynamic QR Codes",
      links: [
        { label: "Menu QR Code", href: "/qr-codes/menu" },
        { label: "PDF QR Code", href: "/qr-codes/pdf" },
        { label: "Google Review QR Code", href: "/qr-codes/google-review" },
        { label: "Dynamic vCard QR Code", href: "/qr-codes/vcard" },
        { label: "Coupon QR Code", href: "/qr-codes/coupon" },
        { label: "Feedback Form QR Code", href: "/qr-codes/form" },
        { label: "Link-in-Bio QR Code", href: "/qr-codes/link-in-bio" },
        { label: "Video QR Code", href: "/qr-codes/video" },
        { label: "Audio QR Code", href: "/qr-codes/mp3" },
      ],
    },
  ],
  [
    {
      title: "Free Tools",
      links: [
        { label: "Free QR Generator", href: "/generate" },
        { label: "URL QR Code", href: "/generate/url" },
        { label: "WiFi QR Code", href: "/generate/wifi" },
        { label: "WhatsApp QR Code", href: "/generate/whatsapp" },
        { label: "Instagram QR Code", href: "/generate/instagram" },
        { label: "UPI QR Code", href: "/generate/upi" },
        { label: "UPI Poster Maker", href: "/generate/upi-poster" },
        { label: "SMS QR Code", href: "/generate/sms" },
        { label: "Phone QR Code", href: "/generate/phone" },
        { label: "vCard QR Code", href: "/generate/vcard" },
        { label: "Email QR Code", href: "/generate/email" },
        { label: "Location QR Code", href: "/generate/location" },
        { label: "YouTube QR Code", href: "/generate/youtube" },
        { label: "Text QR Code", href: "/generate/text" },
      ],
    },
  ],
  [
    {
      title: "Industries",
      links: [
        { label: "Restaurants & Cafes", href: "/use-cases/restaurants" },
        { label: "Kirana Stores", href: "/use-cases/kirana" },
        { label: "Retail Shops", href: "/use-cases/retail" },
        { label: "Events & Weddings", href: "/use-cases/events" },
        { label: "Real Estate", href: "/use-cases/real-estate" },
        { label: "Hotels & Homestays", href: "/use-cases/hotels" },
        { label: "Clinics & Healthcare", href: "/use-cases/healthcare" },
        { label: "Schools & Coaching", href: "/use-cases/education" },
        { label: "Product Packaging", href: "/use-cases/packaging" },
      ],
    },
  ],
  [
    {
      title: "Company",
      links: [
        { label: "About", href: "/about" },
        { label: "FAQ", href: "/faq" },
        { label: "Blog", href: "/blog" },
        { label: "Careers", href: "/careers" },
        { label: "Contact", href: "/contact" },
      ],
    },
    {
      title: "Legal",
      links: [
        { label: "Privacy Policy", href: "/privacy" },
        { label: "Terms of Service", href: "/terms" },
        // Payment-gateway onboarding requires these two to be reachable from the
        // site, not merely to exist — reviewers look for the footer links.
        { label: "Refund & Cancellation", href: "/refund-policy" },
        { label: "Service Delivery", href: "/delivery-policy" },
        { label: "Cookie Policy", href: "/cookie-policy" },
        { label: "GDPR", href: "/gdpr" },
      ],
    },
  ],
]

export function Footer() {
  return (
    <footer className="bg-paper-pure border-t border-line">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-[1.3fr_repeat(5,1fr)] lg:gap-8">
          <div className="col-span-2 max-w-xs lg:col-span-1">
            <Link to="/" className="flex items-center gap-2.5">
              <BrandLogo height={32} />
            </Link>
            <p className="mt-4 text-sm leading-relaxed text-ink-soft">
              The QR platform for business — branded, dynamic, and fully tracked. Made in India, used worldwide.
            </p>
            <ul className="mt-5 flex items-center gap-2.5" aria-label="GenXQR on social media">
              {SOCIAL_PROFILES.map((p) => (
                <li key={p.platform}>
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`GenXQR on ${p.label}`}
                    className="block rounded-lg transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                  >
                    <BrandTile brand={OWN_BRANDS[p.platform]} size={32} />
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {footerColumns.map((sections, i) => (
            // On phones the last column (Company, Legal) is alone on its row, so
            // its two sections sit side by side instead of leaving half empty.
            <div
              key={sections[0].title}
              className={i === footerColumns.length - 1
                ? "col-span-2 grid grid-cols-2 gap-x-6 items-start lg:col-span-1 lg:block lg:space-y-10"
                : "space-y-10"}
            >
              {sections.map((section) => (
                <div key={section.title}>
                  <div className="text-sm font-semibold text-ink">{section.title}</div>
                  <ul className="mt-4 space-y-2.5">
                    {section.links.map((l) => (
                      <li key={l.label}>
                        <Link to={l.href} className="text-sm text-ink-soft hover:text-ink transition-colors">{l.label}</Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-line pt-8">
          <div className="flex flex-col sm:flex-row items-center gap-x-4 gap-y-2">
            <p className="text-sm text-ink-faint">© {new Date().getFullYear()} GenXQR. All rights reserved.</p>
            <button type="button" onClick={openConsentSettings} className="text-sm text-ink-faint hover:text-ink underline underline-offset-2 transition-colors">
              Cookie settings
            </button>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-live animate-pulse" />
            <span className="text-ink-faint text-xs">All systems operational</span>
          </div>
        </div>
      </div>
    </footer>
  )
}
