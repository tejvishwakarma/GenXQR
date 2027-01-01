import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import crypto from 'crypto'
import fs from 'fs'
import path from 'path'

/**
 * Emits dist/app-shell.html: a byte-for-byte copy of the built index.html.
 *
 * index.html is later overwritten with the prerendered homepage
 * (scripts/prerender.mjs), so the empty shell that app routes (/app, /admin,
 * /login, …) boot from needs its own file. Emitted during the bundle — not
 * copied afterwards — so vite-plugin-pwa sees it and precaches it for the
 * service worker's navigateFallback.
 */
function appShellPlugin(): Plugin {
  // The SSR build (`vite build --ssr src/entry-server.tsx`, used by the
  // prerender) has no index.html by design — only the client build emits one.
  let isSsrBuild = false
  return {
    name: "genxqr-app-shell",
    enforce: "post",
    configResolved(config) {
      isSsrBuild = Boolean(config.build.ssr)
    },
    generateBundle(_options, bundle) {
      if (isSsrBuild) return
      const index = bundle["index.html"]
      if (!index || index.type !== "asset") {
        throw new Error("genxqr-app-shell: index.html missing from the bundle")
      }
      this.emitFile({ type: "asset", fileName: "app-shell.html", source: index.source })
    },
  }
}

/**
 * Serves public/theme-init.js as /assets/theme-init-<hash of its contents>.js.
 *
 * The server and Cloudflare keep every .js file for a year (`immutable` in
 * deploy/*.conf), so an edit under an unchanged name never reaches anybody who
 * has visited before. The plain /theme-init.js stays in dist/ for pages cached
 * before a deploy. Runs before appShellPlugin, which copies index.html.
 */
function hashedThemeInitPlugin(): Plugin {
  return {
    name: "genxqr-hashed-theme-init",
    enforce: "post",
    apply: (_config, env) => env.command === "build" && !env.isSsrBuild,
    generateBundle(_options, bundle) {
      const index = bundle["index.html"]
      const plain = 'src="/theme-init.js"'
      if (!index || index.type !== "asset" || !String(index.source).includes(plain)) {
        throw new Error("genxqr-hashed-theme-init: index.html does not load /theme-init.js")
      }
      const source = fs.readFileSync(path.resolve(__dirname, "public/theme-init.js"), "utf8")
      const hash = crypto.createHash("sha256").update(source).digest("hex").slice(0, 8)
      const fileName = `assets/theme-init-${hash}.js`
      this.emitFile({ type: "asset", fileName, source })
      index.source = String(index.source).replace(plain, `src="/${fileName}"`)
    },
  }
}

/** Pages somebody can open without an account. */
const PUBLIC_PAGE = /^src\/pages\/(marketing|static-qr|auth)\//

/**
 * Keeps the service worker's precache to the public pages.
 *
 * It downloads everything on its list in the background on a first visit. With
 * every page in one script there was no choice; now the dashboard and the admin
 * panel are separate files, and most visitors never open either. They are
 * fetched when opened, and kept by the browser's own cache like any asset.
 */
function precachePublicPages<T extends { url: string }>(entries: T[]) {
  type Chunk = { file: string; css?: string[]; imports?: string[]; dynamicImports?: string[]; isEntry?: boolean; isDynamicEntry?: boolean }
  const manifest: Record<string, Chunk> = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'dist/.vite/manifest.json'), 'utf8'),
  )
  const keep = new Set<string>()
  const add = (key: string) => {
    const chunk = manifest[key]
    if (!chunk || keep.has(chunk.file)) return
    keep.add(chunk.file)
    chunk.css?.forEach((file) => keep.add(file))
    chunk.imports?.forEach(add)
  }
  for (const [key, chunk] of Object.entries(manifest)) {
    if (chunk.isEntry) add(key)
    if (!chunk.isDynamicEntry || !PUBLIC_PAGE.test(key)) continue
    add(key)
    // What the page loads later, such as the scanner's QR reader.
    chunk.dynamicImports?.forEach(add)
  }
  const wanted = ({ url }: T) =>
    !url.startsWith('assets/') || keep.has(url) || /-latin-[\w-]{8}\.woff2$/.test(url) || url.startsWith('assets/theme-init-')
  return { manifest: entries.filter(wanted), warnings: [] }
}

const pwaConfig = VitePWA({
  registerType: 'autoUpdate',
  // Use the manifest.json we provide in public/
  manifest: false,
  includeAssets: ['favicon.svg', 'favicon-32x32.png', 'apple-touch-icon.png', 'robots.txt'],
  workbox: {
    maximumFileSizeToCacheInBytes: 5242880, // 5 MiB
    // Cache static QR generator + scanner routes for offline use
    // app-shell.html, not index.html: index.html is the prerendered HOMEPAGE
    // (scripts/prerender.mjs), and serving it for app routes would flash
    // homepage markup before React replaced it.
    navigateFallback: '/app-shell.html',
    // Server paths a browser can NAVIGATE to must not get the app shell. /v1/
    // is the OAuth sign-in for AI apps (/v1/oauth/authorize): served the shell,
    // it showed the app's 404 to anyone who had visited the site before.
    navigateFallbackDenylist: [
      /^\/api\//,
      /^\/admin-api\//,
      /^\/r\//,
      /^\/uploads\//,
      /^\/v1\//,
      /^\/\.well-known\//,
      /^\/health$/,
      /^\/widget\.js$/,
      // One load that has to come from the server: src/lib/staleBuild.ts.
      /[?&]from-server=1$/,
    ],
    globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
    // The QR frame library (~2.6 MB of SVGs and fonts, public/frames) is
    // fetched on demand in the dashboard — never precached for every visitor.
    globIgnores: ['frames/**'],
    manifestTransforms: [precachePublicPages],
    // No runtime caching of API responses. The rule that was here
    // (/^\/api\/public\//) never matched — Workbox tests a RegExp against the
    // full URL (https://…), not the path — so nothing was ever cached, and the
    // docs that said "/api network-first, 5 min" were wrong (audit, 23 Oct 2026).
    // It is not "fixed" on purpose: /api/public/qr now serves the content of a
    // password-protected code once unlocked, which must not sit in Cache Storage
    // on a shared device. (Before that, pentest finding #11 had already narrowed
    // it from every non-admin GET, which cached one account's JSON for the next.)
  },
  devOptions: {
    // Disable SW in dev to avoid stale cache confusion
    enabled: false,
  },
})

// https://vite.dev/config/
export default defineConfig({
  // TS2769: VitePWA returns Plugin[] typed against the pnpm-store vite instance.
  // vite.config.ts resolves 'vite' against the hoisted root node_modules/vite.
  // Both are vite@7.3.1 — the mismatch is an artefact of pnpm's virtual store layout.
  // Safe to cast; runtime behaviour is identical.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  plugins: [react(), hashedThemeInitPlugin(), appShellPlugin(), ...(pwaConfig as unknown as any[])],
  ssr: {
    // Bundle these rather than leaving them as bare imports in the SSR output.
    //
    // The prerender step (scripts/prerender.mjs) runs the SSR bundle in Node.
    // Vite externalises dependencies there, emitting `import { svg2pdf } from
    // "svg2pdf.js"` — but svg2pdf.js is CommonJS, and Node cannot resolve a
    // named export from CJS, so the import throws before a single route renders.
    // Bundling it lets Vite do the interop at build time.
    //
    // Pages are split now (lib/lazyPage.tsx), so prerendering no longer loads the
    // dashboard's PDF export, but the second reason below still stands.
    //
    // `true` bundles every dependency instead of leaving bare imports for Node
    // to resolve at runtime. Two reasons, both hit while building this:
    //
    //  1. Node cannot import a named export from a CommonJS module, so an
    //     externalised `import { svg2pdf } from "svg2pdf.js"` threw before a
    //     single route rendered.
    //  2. Externalised react and react-dom/server were resolved separately at
    //     runtime and Node picked up two copies of React — "Invalid hook call"
    //     on all 23 routes. This is the same pnpm virtual-store hazard that
    //     resolve.dedupe below handles for the client build; dedupe only affects
    //     bundling, so it cannot help an import Vite left external.
    //
    // Bundling costs a second or two of build time on throwaway output and makes
    // both classes of failure impossible rather than something to chase one
    // package at a time.
    noExternal: true,
  },
  build: {
    // Which file each page was built into: scripts/prerender.mjs preloads a
    // page's own code, precachePublicPages (above) picks what to cache.
    manifest: true,
    rollupOptions: {
      output: {
        // All icons in one file. Left alone, every icon two pages share becomes
        // its own file, and the homepage asks for 30 of them; together they are
        // about 17 KB.
        manualChunks: (id) => (id.includes('/lucide-react/dist/esm/') ? 'icons' : undefined),
      },
    },
  },
  server: {
    host: true, // expose on LAN so mobile devices can connect
    proxy: {
      "/api": {
        target: "http://localhost:4000",
        changeOrigin: true,
        secure: false,
        // "/api-docs" is a frontend marketing page (React Router), not a backend
        // route — the naive "/api" prefix match would otherwise swallow it too.
        // Only forward exact "/api" or "/api/..." paths to the backend.
        bypass(req) {
          const url = req.url ?? ""
          if (url !== "/api" && !url.startsWith("/api/")) return "/index.html"
          return null
        },
      },
      "/admin-api": { target: "http://localhost:4000", changeOrigin: true, secure: false },
      "/r":         {
        target: "http://localhost:4000",
        changeOrigin: true,
        secure: false,
        // Sub-paths like /r/:slug/expired and /r/:slug/password are frontend
        // SPA routes — don't proxy them, let React Router handle them.
        bypass(req) {
          const parts = (req.url ?? "").split("/").filter(Boolean)
          // parts[0] === "r", parts[1] === slug, parts[2] === "expired"|"password"
          if (parts.length > 2) return "/index.html"
          return null
        },
      },
      "/uploads":   { target: "http://localhost:4000", changeOrigin: true, secure: false },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    // Force Vite to bundle exactly one copy of React, preventing the
    // "Invalid hook call" error caused by pnpm hoisting react into both
    // root node_modules and frontend/node_modules simultaneously.
    // Do NOT add react-router / react-router-dom here. Deduping them broke the
    // CLIENT build on the production server, where pnpm's layout differs from a
    // dev machine's:
    //
    //   Rollup failed to resolve import "react-router-dom" from
    //   ".../.pnpm/react-router-dom@7.15.1_.../react-router-dom/dist/index.mjs"
    //
    // — the package failing to resolve itself. It built cleanly locally, so the
    // breakage only appeared on deploy.
    //
    // They were added while chasing two copies of the router context during
    // prerendering ("useLocation() may be used only in the context of a
    // <Router>"). That was actually fixed by importing StaticRouter from
    // react-router-dom, the same specifier every component uses; the dedupe was
    // belt-and-braces and is not needed.
    dedupe: ["react", "react-dom", "@tanstack/react-query"],
  },
})

