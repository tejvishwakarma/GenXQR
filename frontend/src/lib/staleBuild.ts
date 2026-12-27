/**
 * What to do when the copy of the site in this browser is older than the one on
 * the server, which happens to anybody who was here before a deploy:
 *
 * - A page's code can't be downloaded. File names contain a hash of their
 *   contents, the build empties dist/ first, and a tab opened before the deploy
 *   still asks for the old names (recoverFromMissingChunk).
 * - A page added by the deploy looks like one that doesn't exist, because the
 *   service worker answers with the old copy (reloadIfOutdated).
 *
 * A reload gets the new version.
 */
const RELOADED_AT = "genxqr_chunk_reload"
const RELOAD_GAP_MS = 60_000
/** Added to the end of the address for one load; vite.config.ts has the same text. */
const FROM_SERVER = "from-server=1"
const SERVER_WAIT_MS = 5_000

/** False when a reload just happened, or when that can't be remembered: never loop. */
function mayReload(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED_AT)) < RELOAD_GAP_MS) return false
    sessionStorage.setItem(RELOADED_AT, String(Date.now()))
    return true
  } catch {
    return false
  }
}

/**
 * Loads the page again from the server. The service worker would answer with the
 * old copy until its replacement has downloaded every file, which takes a phone
 * longer than anybody waits, so the address asks it to stay out of this one load
 * (navigateFallbackDenylist in vite.config.ts).
 *
 * Never resolves: there is nothing left to show, the new page replaces this one.
 */
function reloadFromServer(): Promise<never> {
  const { pathname, search, hash } = window.location
  if (navigator.serviceWorker?.controller) {
    window.location.replace(`${pathname}${search}${search ? "&" : "?"}${FROM_SERVER}${hash}`)
  } else {
    window.location.reload()
  }
  return new Promise<never>(() => {})
}

/** Takes the marker off the address again. Call before anything reads the address. */
export function tidyAddress(): void {
  const { pathname, search, hash } = window.location
  if (!search.endsWith(FROM_SERVER)) return
  window.history.replaceState(window.history.state, "", pathname + search.slice(0, -FROM_SERVER.length - 1) + hash)
}

/**
 * Reloads the page, at most once a minute; otherwise rethrows, for the error
 * boundary in App.tsx. Offline, a reload would only make things worse.
 */
export async function recoverFromMissingChunk(error: unknown): Promise<never> {
  if (typeof window === "undefined" || !navigator.onLine || !mayReload()) throw error
  return reloadFromServer()
}

/** Only a service worker serves an old copy; without one the page came from the server. */
export function mayBeOutdated(): boolean {
  return typeof window !== "undefined" && navigator.onLine && Boolean(navigator.serviceWorker?.controller)
}

/**
 * True when the server has a page at this address, built from other code than the
 * code running here. Every page names the entry script, and its name changes with
 * every change to the site. A script's fetch() is not a navigation, so the service
 * worker lets it through to the server.
 */
async function serverHasNewerPage(): Promise<boolean> {
  const entry = document.querySelector('script[type="module"][src^="/assets/"]')?.getAttribute("src")
  if (!entry) return false
  const response = await fetch(window.location.pathname, {
    cache: "no-store",
    signal: AbortSignal.timeout(SERVER_WAIT_MS),
  })
  return response.ok && !(await response.text()).includes(entry)
}

/**
 * For an address this copy of the site doesn't know. Reloads when a newer copy
 * does (at most once a minute); resolves when the page really doesn't exist, or
 * when the server can't be asked.
 */
export async function reloadIfOutdated(): Promise<void> {
  const outdated = await serverHasNewerPage().catch(() => false)
  if (outdated && mayReload()) await reloadFromServer()
}
