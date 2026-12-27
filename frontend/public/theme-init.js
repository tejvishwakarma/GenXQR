/**
 * Sets the theme class and text direction BEFORE React mounts, so the page never
 * flashes the wrong theme on first paint.
 *
 * This lives as an external file (served from 'self'), NOT inline, on purpose:
 * it is the only script that stood between the site and a strict Content-Security
 * -Policy. With it external, script-src can drop 'unsafe-inline' entirely — a
 * stronger control than a nonce, because the page then allows no inline script
 * at all. It is a tiny, same-origin, cacheable file, and being a blocking
 * <script src> in <head> it still runs before first paint.
 *
 * Do NOT re-inline this, and do NOT re-add 'unsafe-inline' to script-src to make
 * an inline version work — that would undo the hardening this file exists for.
 *
 * It also says whether to show the cookie banner that is in a prerendered page's
 * HTML (components/ConsentBanner.tsx), for the same reason: it must be known
 * before the first paint.
 *
 * And it stands in for localStorage where the browser refuses it, because it runs
 * before anything that reads it.
 *
 * Pages load it as /assets/theme-init-<hash>.js (vite.config.ts), so an edit here
 * reaches visitors in spite of the year-long caching.
 */
(function () {
  // With site data blocked, reading window.localStorage throws; in some apps'
  // built-in browsers it is null. The app uses it in too many places to guard each,
  // and one miss replaced the whole page with an error. This copy lasts until the
  // page is left. Not for sessionStorage: lib/staleBuild.ts must see that it can't
  // remember a reload, or it would reload forever.
  var storage = null
  try {
    storage = window.localStorage
  } catch (e) {
    // Blocked
  }
  if (!storage) {
    var data = new Map()
    var memory = {
      getItem: function (key) {
        return data.has(String(key)) ? data.get(String(key)) : null
      },
      setItem: function (key, value) {
        data.set(String(key), String(value))
      },
      removeItem: function (key) {
        data.delete(String(key))
      },
      clear: function () {
        data.clear()
      },
      key: function (index) {
        return Array.from(data.keys())[index] || null
      },
      get length() {
        return data.size
      },
    }
    try {
      Object.defineProperty(window, "localStorage", { value: memory, configurable: true })
    } catch (e) {
      // Nothing more to try: the page then behaves as it did without this.
    }
  }

  try {
    // Theme — light is the default; only go dark if the user explicitly chose it.
    // The dashboard (hooks/useTheme.ts) and the public pages (layout/Navbar.tsx) each
    // save their own choice. Pages with neither layout have no theme button and
    // nothing that would take the class off again, so they start light.
    var path = location.pathname
    var key = "marketing-theme"
    if (/^\/app(\/|$)/.test(path)) key = "dashboard-theme"
    else if (/^\/(admin|login|signup|forgot-password|reset-password|verify-email|invite|l|r)(\/|$)/.test(path)) key = ""
    document.documentElement.classList.toggle("dark", !!key && localStorage.getItem(key) === "dark")

    // RTL language direction
    var lang = localStorage.getItem("GenXQR_lang") || ""
    var rtlCodes = ["ar", "he", "fa", "ur", "ps", "sd", "ug", "yi"]
    if (lang && rtlCodes.indexOf(lang) !== -1) {
      document.documentElement.dir = "rtl"
      document.documentElement.lang = lang
    } else if (lang) {
      document.documentElement.lang = lang
    }

    // No cookie choice saved yet (KEY in src/lib/consent.ts)
    if (!localStorage.getItem("genxqr_consent")) {
      document.documentElement.setAttribute("data-ask-consent", "")
    }
  } catch (e) {
    // A theme flash is a far smaller problem than a script error before the app loads.
  }
})()
