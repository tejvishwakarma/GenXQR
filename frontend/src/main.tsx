import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from './lib/queryClient'
import { HelmetProvider } from 'react-helmet-async'
import './fonts.css'
import './index.css'
import App, { preloadRoute } from './App.tsx'
import { captureAttribution } from './lib/attribution'
import { captureCouponLink } from './lib/couponLink'
import { captureReferralLink } from './lib/referralLink'
import { recoverFromMissingChunk, tidyAddress } from './lib/staleBuild'

tidyAddress()

// Before the first render, not in an effect: the sign-up page builds its Google
// link during render, so a visitor landing straight on /signup?utm_source=…
// would otherwise get a link without the campaign. Only the landing URL matters
// — in-app navigation never carries a new campaign — so once per load is right.
captureAttribution()
captureCouponLink()
captureReferralLink()

const tree = (
  <StrictMode>
    <HelmetProvider>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </HelmetProvider>
  </StrictMode>
)

/**
 * Head tags written into the HTML by the prerender (or the index.html
 * fallback) carry data-seo-static. They exist for crawlers that do not run
 * JavaScript. Once React renders, <SEOMeta> emits the page's tags again — and
 * react-helmet-async on React 19 renders them as elements that React hoists,
 * rather than adopting what is already in <head> — so leaving the static ones
 * produced two titles, two descriptions and two canonicals on every page (seen
 * in Search Console's rendered HTML). Removing them first leaves one set.
 * JSON-LD is marked too: SEOMeta adds it again from an effect (measured: two
 * ld+json blocks per page before this).
 */
function removeStaticHeadTags() {
  document.head.querySelectorAll('[data-seo-static]').forEach((el) => el.remove())
}

const container = document.getElementById('root')!

/**
 * Hydrate a prerendered page; mount fresh everywhere else.
 *
 * scripts/prerender.mjs writes real markup into #root for the 23 public routes,
 * while every other URL — /login, /app/*, /admin/*, /r/:slug/password — is served
 * the empty SPA shell. Both cases have to work from this one entry point.
 *
 * The distinction matters for what the visitor sees. createRoot on a container
 * that already has children DISCARDS them and renders from scratch, so a
 * prerendered page would paint its content and then have it thrown away and
 * rebuilt — a flash on exactly the pages the prerendering exists to make fast.
 * hydrateRoot adopts the existing DOM instead.
 *
 * The first render must match the prerendered markup: where they differ, React
 * throws the whole page away and builds it again (error 418). So a public page
 * reads localStorage — theme, logged-in state — in an effect, never while rendering.
 */
function start() {
  removeStaticHeadTags()
  if (container.hasChildNodes()) {
    hydrateRoot(container, tree)
  } else {
    createRoot(container).render(tree)
  }
}

/**
 * The page's own code first, then render. The prerendered page is on screen in
 * the meantime, and hydrating before the code is here would swap it for a blank
 * fallback (see lib/lazyPage.tsx).
 *
 * If it can't be downloaded even after a reload, a prerendered page is left as
 * it is: still readable, and its links work. Anywhere else there is nothing on
 * screen yet, so render and let the error boundary say what happened.
 */
preloadRoute(window.location.pathname)
  .catch(recoverFromMissingChunk)
  .then(start, () => {
    if (!container.hasChildNodes()) return start()
    // Nothing will answer the cookie banner's buttons, so don't leave it there.
    document.documentElement.removeAttribute("data-ask-consent")
  })
