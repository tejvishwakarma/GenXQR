/**
 * What to do when a page's code can't be downloaded.
 *
 * The usual cause is a deploy: file names contain a hash of their contents, the
 * build empties dist/ first, and a tab opened before the deploy still asks for
 * the old names. A reload gets the new ones.
 */
const RELOADED_AT = "genxqr_chunk_reload"
const RELOAD_GAP_MS = 60_000
const WORKER_WAIT_MS = 10_000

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
 * Lets a newer service worker take over first. The old one answers navigations
 * with the old app shell, so reloading before it is replaced changes nothing.
 */
async function waitForNewWorker(): Promise<void> {
  const registration = await navigator.serviceWorker?.getRegistration()
  if (!registration) return
  await registration.update()
  if (!registration.installing && !registration.waiting) return
  await new Promise<void>((resolve) => {
    navigator.serviceWorker.addEventListener("controllerchange", () => resolve(), { once: true })
    setTimeout(resolve, WORKER_WAIT_MS)
  })
}

/**
 * Reloads the page, at most once a minute; otherwise rethrows, for the error
 * boundary in App.tsx. Offline, a reload would only make things worse.
 */
export async function recoverFromMissingChunk(error: unknown): Promise<never> {
  if (typeof window === "undefined" || !navigator.onLine || !mayReload()) throw error
  await waitForNewWorker().catch(() => {})
  window.location.reload()
  // Nothing to show: the reload replaces the page.
  return new Promise<never>(() => {})
}
