import { lazy, useState, type ComponentType, type ReactElement } from "react"
import { recoverFromMissingChunk } from "./staleBuild"

/**
 * Every page as its own download.
 *
 * All pages used to be imported at the top of App.tsx, so somebody opening the
 * scanner on a phone first downloaded the dashboard, the admin panel, the charts
 * and the PDF writer: 3.2 MB of script before anything on the page worked.
 *
 * Plain React.lazy is not enough here. It always suspends once, even for a
 * module that has already arrived, which would make renderToString write the
 * fallback into the prerendered HTML and make hydration throw that HTML away. A
 * page from lazyPage() renders straight away once preload() has resolved, so
 * entry-server.tsx and main.tsx preload the route first and render the same tree.
 */
const MODULES = import.meta.glob<Record<string, ComponentType>>([
  "../pages/**/*Page.tsx",
  "!../pages/landing/templates/**",
  "../components/layout/DashboardLayout.tsx",
  "../components/layout/AdminLayout.tsx",
])

export interface LazyPage {
  (): ReactElement
  /** Downloads the page's code. Safe to call repeatedly; a failure can be retried. */
  preload: () => Promise<unknown>
  /** Path from the frontend root: the page's key in Vite's build manifest. */
  file: string
}

/**
 * @param file path under src/, without the extension: "pages/marketing/HomePage"
 * @param exportName for a component that is not the file's default export
 */
export function lazyPage(file: string, exportName = "default"): LazyPage {
  const importModule = MODULES[`../${file}.tsx`]
  // Thrown while App.tsx loads, so a mistyped path stops the build (prerender)
  // and the dev server rather than waiting for somebody to open that page.
  if (!importModule) throw new Error(`lazyPage: src/${file}.tsx not found (see the patterns in lib/lazyPage.tsx)`)

  let Loaded: ComponentType | null = null
  let pending: Promise<{ default: ComponentType }> | null = null

  const load = () => {
    pending ??= importModule().then(
      (module) => {
        Loaded = module[exportName]
        return { default: Loaded }
      },
      (error: unknown) => {
        pending = null
        throw error
      },
    )
    return pending
  }

  const Suspending = lazy(() => load().catch(recoverFromMissingChunk))

  function Page() {
    // Chosen once per mount: swapping one for the other on a later render would
    // remount the page and lose whatever had been typed into it.
    const [Component] = useState<ComponentType>(() => Loaded ?? Suspending)
    return <Component />
  }
  Page.preload = load
  Page.file = `src/${file}.tsx`
  return Page
}

export function isLazyPage(type: unknown): type is LazyPage {
  return typeof type === "function" && "preload" in type && "file" in type
}
