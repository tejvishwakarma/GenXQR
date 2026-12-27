/**
 * A hash of a prerendered page's content, to tell whether the page changed since
 * the last build: generate-sitemap.mjs for lastmod, indexnow.mjs for what to submit.
 *
 * What differs between builds without the page saying anything new is left out.
 */
import crypto from "node:crypto"

export function pageFingerprint(html) {
  const content = html
    // How many preload links there are depends on how the code was split.
    .replace(/<link rel="modulepreload"[^>]*>\s*/g, "")
    // The cookie banner (components/ConsentBanner.tsx), the same on every page: it
    // comes first in #root, and the page itself starts at React's <!--$--> marker.
    .replace(/<div role="dialog" aria-labelledby="consent-title"[\s\S]*?<\/div>(?=<!--\$-->)/, "")
    .replace(/\/assets\/theme-init-\w+\.js/, "/theme-init.js")
    .replace(/\/assets\/[^"')\s]+/g, "")
  return crypto.createHash("sha256").update(content).digest("hex")
}
