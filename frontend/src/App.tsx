import { Children, Suspense, isValidElement, useEffect, useRef, useState, type ReactNode } from "react"
import {
  BrowserRouter, Navigate, Route, Routes, createRoutesFromElements, matchRoutes, useLocation,
} from "react-router-dom"
import { initAnalytics, trackPageView } from "@/lib/analytics"
import { initClarity } from "@/lib/clarity"
import { CONSENT_CHANGED, analyticsAllowedOn, clarityAllowedOn, readConsent } from "@/lib/consent"
import { ConsentBanner } from "@/components/ConsentBanner"
import { MarketingLayout } from "@/components/layout/MarketingLayout"
import { PageErrorBoundary } from "@/components/PageErrorBoundary"
import { getTokenRole } from "@/lib/tokenRole"
import { isLazyPage, lazyPage, type LazyPage } from "@/lib/lazyPage"

/** Redirects already-authenticated users away from guest-only pages (login, signup, etc.) */
function GuestRoute({ children }: { children: React.ReactNode }) {
  if (localStorage.getItem("access_token")) {
    return <Navigate to="/app/dashboard" replace />
  }
  return <>{children}</>
}

/** Ensures the user has ADMIN or SUPER_ADMIN role before rendering admin pages */
function AdminRoute({ children }: { children: React.ReactNode }) {
  const role = getTokenRole()
  if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
    return <Navigate to="/admin/login" replace />
  }
  return <>{children}</>
}

// Each page is its own download (lib/lazyPage.tsx): importing one here at the top
// instead puts it back into the script every visitor waits for.

// Marketing Pages
const HomePage = lazyPage("pages/marketing/HomePage")
const PricingPage = lazyPage("pages/marketing/PricingPage")
const FeaturesPage = lazyPage("pages/marketing/FeaturesPage")
const FAQPage = lazyPage("pages/marketing/FAQPage")
const UseCasesPage = lazyPage("pages/marketing/UseCasesPage")
const APIDocsPage = lazyPage("pages/marketing/APIDocsPage")
const AIAssistantsPage = lazyPage("pages/marketing/AIAssistantsPage")
const AboutPage = lazyPage("pages/marketing/AboutPage")
const BlogPage = lazyPage("pages/marketing/BlogPage")
const BlogPostPage = lazyPage("pages/marketing/BlogPostPage")
const NotFoundPage = lazyPage("pages/marketing/NotFoundPage")
const QRTypePage = lazyPage("pages/marketing/QRTypePage")
const QRTypesHubPage = lazyPage("pages/marketing/QRTypePage", "QRTypesHubPage")
const IndustryPage = lazyPage("pages/marketing/IndustryPage")
const ComparePage = lazyPage("pages/marketing/ComparePage")
const CompareHubPage = lazyPage("pages/marketing/ComparePage", "CompareHubPage")
const ContactPage = lazyPage("pages/marketing/ContactPage")
const PrivacyPage = lazyPage("pages/marketing/PrivacyPage")
const TermsPage = lazyPage("pages/marketing/TermsPage")
const CookiePolicyPage = lazyPage("pages/marketing/CookiePolicyPage")
const GDPRPage = lazyPage("pages/marketing/GDPRPage")
const RefundPolicyPage = lazyPage("pages/marketing/RefundPolicyPage")
const DeliveryPolicyPage = lazyPage("pages/marketing/DeliveryPolicyPage")
const ChangelogPage = lazyPage("pages/marketing/ChangelogPage")
const CareersPage = lazyPage("pages/marketing/CareersPage")
const QRScannerPage = lazyPage("pages/marketing/QRScannerPage")
const DynamicQRPage = lazyPage("pages/marketing/DynamicQRPage")

// Auth Pages
const LoginPage = lazyPage("pages/auth/LoginPage")
const SignupPage = lazyPage("pages/auth/SignupPage")
const ForgotPasswordPage = lazyPage("pages/auth/ForgotPasswordPage")
const ResetPasswordPage = lazyPage("pages/auth/ResetPasswordPage")
const VerifyEmailPage = lazyPage("pages/auth/VerifyEmailPage")
const InviteAcceptPage = lazyPage("pages/auth/InviteAcceptPage")

// Static QR Pages
const StaticGeneratePage = lazyPage("pages/static-qr/StaticGeneratePage")
const UPIPosterPage = lazyPage("pages/marketing/UPIPosterPage")

// Scan / Landing Pages (no layout, public)
const LandingPage = lazyPage("pages/landing/LandingPage")
const PasswordPage = lazyPage("pages/scan/PasswordPage")
const ExpiredPage = lazyPage("pages/scan/ExpiredPage")

// Dashboard Pages
const DashboardLayout = lazyPage("components/layout/DashboardLayout", "DashboardLayout")
const DashboardPage = lazyPage("pages/dashboard/DashboardPage")
const MyQRCodesPage = lazyPage("pages/dashboard/MyQRCodesPage")
const CreateQRPage = lazyPage("pages/dashboard/CreateQRPage")
const QRAnalyticsPage = lazyPage("pages/dashboard/QRAnalyticsPage")
const QRDetailPage = lazyPage("pages/dashboard/QRDetailPage")
const GlobalAnalyticsPage = lazyPage("pages/dashboard/GlobalAnalyticsPage")
const BulkGeneratePage = lazyPage("pages/dashboard/BulkGeneratePage")
const TeamPage = lazyPage("pages/dashboard/TeamPage")
const APIKeysPage = lazyPage("pages/dashboard/APIKeysPage")
const OAuthAuthorizePage = lazyPage("pages/dashboard/OAuthAuthorizePage")
const DomainsPage = lazyPage("pages/dashboard/DomainsPage")
const PlacesPage = lazyPage("pages/dashboard/PlacesPage")
const ActivityPage = lazyPage("pages/dashboard/ActivityPage")
const SsoPage = lazyPage("pages/dashboard/SsoPage")
const ClientsPage = lazyPage("pages/dashboard/ClientsPage")
const ClientReportPage = lazyPage("pages/landing/ClientReportPage")
const BillingPage = lazyPage("pages/dashboard/BillingPage")
const ReferralsPage = lazyPage("pages/dashboard/ReferralsPage")
const SettingsPage = lazyPage("pages/dashboard/SettingsPage")
const UserReportPage = lazyPage("pages/dashboard/UserReportPage")
const SupportPage = lazyPage("pages/dashboard/SupportPage")
const TicketThreadPage = lazyPage("pages/dashboard/TicketThreadPage")
const SmartRoutingPage = lazyPage("pages/dashboard/SmartRoutingPage")
const ABTestPage = lazyPage("pages/dashboard/ABTestPage")
const QRSettingsPage = lazyPage("pages/dashboard/QRSettingsPage")
const WebhooksPage = lazyPage("pages/dashboard/WebhooksPage")

// Admin Pages
const AdminLayout = lazyPage("components/layout/AdminLayout", "AdminLayout")
const AdminLoginPage = lazyPage("pages/admin/AdminLoginPage")
const AdminDashboardPage = lazyPage("pages/admin/AdminDashboardPage")
const AdminUsersPage = lazyPage("pages/admin/AdminUsersPage")
const AdminUserDetailPage = lazyPage("pages/admin/AdminUserDetailPage")
const AdminQRCodesPage = lazyPage("pages/admin/AdminQRCodesPage")
const AdminAnalyticsPage = lazyPage("pages/admin/AdminAnalyticsPage")
const AdminRevenuePage = lazyPage("pages/admin/AdminRevenuePage")
const AdminCouponsPage = lazyPage("pages/admin/AdminCouponsPage")
const AdminReferralsPage = lazyPage("pages/admin/AdminReferralsPage")
const AdminStoragePage = lazyPage("pages/admin/AdminStoragePage")
const AdminAuditPage = lazyPage("pages/admin/AdminAuditPage")
const AdminSubscriptionsPage = lazyPage("pages/admin/AdminSubscriptionsPage")
const AdminPaymentsPage = lazyPage("pages/admin/AdminPaymentsPage")
const AdminAbusePage = lazyPage("pages/admin/AdminAbusePage")
const AdminEmailPage = lazyPage("pages/admin/AdminEmailPage")
const AdminBroadcastPage = lazyPage("pages/admin/AdminBroadcastPage")
const AdminSettingsPage = lazyPage("pages/admin/AdminSettingsPage")
const AdminChangelogPage = lazyPage("pages/admin/AdminChangelogPage")
const AdminCareersPage = lazyPage("pages/admin/AdminCareersPage")
const AdminSupportPage = lazyPage("pages/admin/AdminSupportPage")

function ScrollToTop() {
  const location = useLocation()

  useEffect(() => {
    // Opened at a section (/api-docs#integrations-mcp): stay there, not at the top.
    const section = window.location.hash ? document.getElementById(window.location.hash.slice(1)) : null
    if (section) section.scrollIntoView()
    else window.scrollTo({ top: 0, left: 0, behavior: "auto" })
  }, [location.pathname])

  return null
}

/**
 * Reports a GA4 page view on every route change.
 *
 * Lives inside BrowserRouter because it needs useLocation. Both init and the
 * first page view happen here rather than in main.tsx, so the initial view is
 * recorded with the same shape as every later one.
 *
 * The report is deferred to the next frame: React Router updates the URL before
 * the new route's SEOMeta has set document.title, so sending immediately would
 * attribute the new path to the previous page's title.
 */
function AnalyticsTracker() {
  const location = useLocation()

  // Load each tracker only with consent and only where it may run
  // (lib/consent.ts); re-checked on every route change and consent change.
  const [consentVersion, setConsentVersion] = useState(0)
  const lastTracked = useRef<string | null>(null)
  useEffect(() => {
    const bump = () => setConsentVersion((v) => v + 1)
    window.addEventListener(CONSENT_CHANGED, bump)
    return () => window.removeEventListener(CONSENT_CHANGED, bump)
  }, [])

  useEffect(() => {
    const consent = readConsent()
    if (consent?.analytics && analyticsAllowedOn(location.pathname)) initAnalytics()
    if (consent?.recordings && clarityAllowedOn(location.pathname)) initClarity()

    // trackPageView is a no-op until GA has loaded; once it has, admin and scan
    // pages reached in the same tab are still not reported.
    if (!analyticsAllowedOn(location.pathname)) return
    const path = `${location.pathname}${location.search}`
    if (path === lastTracked.current) return // a consent change on the same page
    const frame = requestAnimationFrame(() => {
      if (!window.gtag) return
      lastTracked.current = path
      trackPageView(path)
    })
    return () => cancelAnimationFrame(frame)
  }, [location.pathname, location.search, consentVersion])

  return null
}

const ROUTES = (
  <>
    {/* Auth Pages (no layout) — redirect to dashboard if already logged in */}
    <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
    <Route path="/signup" element={<GuestRoute><SignupPage /></GuestRoute>} />
    <Route path="/forgot-password" element={<GuestRoute><ForgotPasswordPage /></GuestRoute>} />
    <Route path="/reset-password" element={<GuestRoute><ResetPasswordPage /></GuestRoute>} />
    <Route path="/verify-email" element={<GuestRoute><VerifyEmailPage /></GuestRoute>} />
    <Route path="/invite/:token" element={<InviteAcceptPage />} />

    {/* Marketing Layout */}
    <Route element={<MarketingLayout />}>
      <Route path="/" element={<HomePage />} />
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/features" element={<FeaturesPage />} />
      <Route path="/dynamic-qr" element={<DynamicQRPage />} />
      <Route path="/faq" element={<FAQPage />} />
      <Route path="/use-cases" element={<UseCasesPage />} />
      <Route path="/use-cases/:slug" element={<IndustryPage />} />
      <Route path="/api-docs" element={<APIDocsPage />} />
      <Route path="/ai-assistants" element={<AIAssistantsPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/blog" element={<BlogPage />} />
      <Route path="/blog/:slug" element={<BlogPostPage />} />
      <Route path="/contact" element={<ContactPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />
      <Route path="/cookie-policy" element={<CookiePolicyPage />} />
      <Route path="/gdpr" element={<GDPRPage />} />
      <Route path="/refund-policy" element={<RefundPolicyPage />} />
      <Route path="/delivery-policy" element={<DeliveryPolicyPage />} />
      <Route path="/changelog" element={<ChangelogPage />} />
      <Route path="/careers" element={<CareersPage />} />
      <Route path="/scanner" element={<QRScannerPage />} />
      <Route path="/generate" element={<StaticGeneratePage />} />
      <Route path="/generate/url" element={<StaticGeneratePage />} />
      <Route path="/generate/wifi" element={<StaticGeneratePage />} />
      <Route path="/generate/whatsapp" element={<StaticGeneratePage />} />
      <Route path="/generate/instagram" element={<StaticGeneratePage />} />
      <Route path="/generate/upi" element={<StaticGeneratePage />} />
      <Route path="/generate/upi-poster" element={<UPIPosterPage />} />
      <Route path="/generate/sms" element={<StaticGeneratePage />} />
      <Route path="/generate/phone" element={<StaticGeneratePage />} />
      <Route path="/generate/vcard" element={<StaticGeneratePage />} />
      <Route path="/generate/email" element={<StaticGeneratePage />} />
      <Route path="/generate/location" element={<StaticGeneratePage />} />
      <Route path="/generate/youtube" element={<StaticGeneratePage />} />
      <Route path="/generate/text" element={<StaticGeneratePage />} />
      <Route path="/qr-codes" element={<QRTypesHubPage />} />
      <Route path="/qr-codes/:slug" element={<QRTypePage />} />
      <Route path="/compare" element={<CompareHubPage />} />
      <Route path="/compare/:slug" element={<ComparePage />} />
    </Route>

    {/* Dashboard Layout */}
    <Route path="/app" element={<DashboardLayout />}>
      <Route index element={<Navigate to="/app/dashboard" replace />} />
      <Route path="dashboard" element={<DashboardPage />} />
      <Route path="qr-codes" element={<MyQRCodesPage />} />
      <Route path="create" element={<CreateQRPage />} />
      <Route path="qr/:id" element={<QRDetailPage />} />
      <Route path="qr/:id/analytics" element={<QRAnalyticsPage />} />
      <Route path="qr/:id/edit" element={<CreateQRPage />} />
      <Route path="qr/:id/smart-routing" element={<SmartRoutingPage />} />
      <Route path="qr/:id/ab-test" element={<ABTestPage />} />
      <Route path="qr/:id/settings" element={<QRSettingsPage />} />
      <Route path="analytics" element={<GlobalAnalyticsPage />} />
      <Route path="places" element={<PlacesPage />} />
      <Route path="bulk-generate" element={<BulkGeneratePage />} />
      <Route path="team" element={<TeamPage />} />
      <Route path="api-keys" element={<APIKeysPage />} />
      <Route path="oauth/authorize" element={<OAuthAuthorizePage />} />
      <Route path="webhooks" element={<WebhooksPage />} />
      <Route path="domains" element={<DomainsPage />} />
      <Route path="activity" element={<ActivityPage />} />
      <Route path="sso" element={<SsoPage />} />
      <Route path="clients" element={<ClientsPage />} />
      <Route path="billing" element={<BillingPage />} />
      <Route path="referrals" element={<ReferralsPage />} />
      <Route path="settings" element={<SettingsPage />} />
      <Route path="report" element={<UserReportPage />} />
      <Route path="support" element={<SupportPage />} />
      <Route path="support/:id" element={<TicketThreadPage />} />
    </Route>

    {/* QR Landing / Scan pages (public, no layout) */}
    {/* An agency's share report: the agency's brand, never GenXQR's. */}
    <Route path="/l/report/:token" element={<ClientReportPage />} />
    <Route path="/l/:slug" element={<LandingPage />} />
    <Route path="/r/:slug/password" element={<PasswordPage />} />
    <Route path="/r/:slug/expired" element={<ExpiredPage />} />

    {/* Admin login (no layout, no auth guard — role is checked after login) */}
    <Route path="/admin/login" element={<AdminLoginPage />} />

    {/* Admin Panel (AdminLayout + AdminRoute guard) */}
    <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
      <Route index element={<AdminDashboardPage />} />
      <Route path="users" element={<AdminUsersPage />} />
      <Route path="users/:id" element={<AdminUserDetailPage />} />
      <Route path="qr-codes" element={<AdminQRCodesPage />} />
      <Route path="analytics" element={<AdminAnalyticsPage />} />
      <Route path="revenue" element={<AdminRevenuePage />} />
      <Route path="coupons" element={<AdminCouponsPage />} />
      <Route path="referrals" element={<AdminReferralsPage />} />
      <Route path="storage" element={<AdminStoragePage />} />
      <Route path="abuse" element={<AdminAbusePage />} />
      <Route path="email" element={<AdminEmailPage />} />
      <Route path="broadcast" element={<AdminBroadcastPage />} />
      <Route path="settings" element={<AdminSettingsPage />} />
      <Route path="changelog" element={<AdminChangelogPage />} />
      <Route path="careers" element={<AdminCareersPage />} />
      <Route path="audit" element={<AdminAuditPage />} />
      <Route path="subscriptions" element={<AdminSubscriptionsPage />} />
      <Route path="payments" element={<AdminPaymentsPage />} />
      <Route path="support" element={<AdminSupportPage />} />
    </Route>

    {/* Catch-all: a real 404 page (prerendered to dist/404.html and served
        with a 404 status by nginx) instead of silently redirecting home. */}
    <Route element={<MarketingLayout />}>
      <Route path="*" element={<NotFoundPage />} />
    </Route>
  </>
)

const ROUTE_OBJECTS = createRoutesFromElements(ROUTES)

/** The lazy pages in a route's element, including one inside a guard (<GuestRoute>). */
function lazyPagesIn(node: ReactNode): LazyPage[] {
  return Children.toArray(node).flatMap((child) => {
    if (!isValidElement<{ children?: ReactNode }>(child)) return []
    return [...(isLazyPage(child.type) ? [child.type] : []), ...lazyPagesIn(child.props.children)]
  })
}

/** The layout and page a path will show, read from the route table itself. */
export function pagesFor(pathname: string): LazyPage[] {
  return (matchRoutes(ROUTE_OBJECTS, pathname) ?? []).flatMap((match) => lazyPagesIn(match.route.element))
}

export function preloadRoute(pathname: string): Promise<unknown> {
  return Promise.all(pagesFor(pathname).map((page) => page.preload()))
}

/**
 * Starts downloading a page when somebody points at, touches or tabs to a link to
 * it, so it is usually there by the time the click lands. Failures are ignored:
 * the click tries again and reports them.
 */
function usePreloadOnIntent() {
  useEffect(() => {
    const onIntent = (event: Event) => {
      const link = event.target instanceof Element ? event.target.closest("a") : null
      if (link?.href && link.origin === window.location.origin) preloadRoute(link.pathname).catch(() => {})
    }
    const events = ["pointerover", "touchstart", "focusin"] as const
    events.forEach((name) => document.addEventListener(name, onIntent, { passive: true }))
    return () => events.forEach((name) => document.removeEventListener(name, onIntent))
  }, [])
}

/**
 * Every route in the app, without a router around them.
 *
 * Split out from App so the prerender step can render the same tree inside a
 * StaticRouter (see entry-server.tsx). Keeping one definition is the point: a
 * second copy of the route table would drift, and the failure mode is a page
 * that prerenders to the catch-all redirect while working fine in the browser.
 */
export function AppRoutes() {
  const { pathname } = useLocation()

  return (
    <>
      <ScrollToTop />
      <AnalyticsTracker />
      <ConsentBanner />
      <PageErrorBoundary path={pathname}>
        <Suspense fallback={<div className="min-h-screen" aria-busy="true" />}>
          <Routes>{ROUTES}</Routes>
        </Suspense>
      </PageErrorBoundary>
    </>
  )
}

function App() {
  usePreloadOnIntent()

  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
