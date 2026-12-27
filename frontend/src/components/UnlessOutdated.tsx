import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { Loader2 } from "lucide-react"
import { mayBeOutdated, reloadIfOutdated } from "@/lib/staleBuild"

const never = () => () => {}

/**
 * For what a visitor sees when a page doesn't exist: checks first that it isn't
 * just this copy of the site that is too old to know the page.
 *
 * The service worker answers a returning visitor from the copy saved on their
 * last visit. Right after a deploy, somebody opening a page added in it was told
 * "This page doesn't exist" until they reloaded (seen live on 27 Dec 2026).
 *
 * The prerendered 404.html comes from the server, so nothing is checked while
 * hydrating it: the first render has to match that markup.
 */
export function UnlessOutdated({ children }: { children: ReactNode }) {
  const hydrating = useSyncExternalStore(never, () => false, () => true)
  const [checking, setChecking] = useState(() => !hydrating && mayBeOutdated())

  useEffect(() => {
    if (!checking) return
    let mounted = true
    // Doesn't resolve when the page is about to reload, so the loader stays up.
    reloadIfOutdated().then(() => {
      if (mounted) setChecking(false)
    })
    return () => {
      mounted = false
    }
  }, [checking])

  if (!checking) return children
  return (
    <div className="flex min-h-[60vh] items-center justify-center gap-3 text-ink-soft" aria-busy="true">
      <Loader2 size={20} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
      <p role="status">Loading the page…</p>
    </div>
  )
}
