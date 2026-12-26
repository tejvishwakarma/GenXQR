/**
 * A brand's logo on its colour, and the brands GenXQR itself links to.
 *
 * Apart from social-icon.tsx because the footer is on every public page: it needs
 * three logos, not the thirty that file holds.
 */
import { siFacebook, siInstagram, type SimpleIcon } from "simple-icons"

// LinkedIn was removed from simple-icons — use the official SVG path directly
const LINKEDIN_PATH =
  "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136" +
  " 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85" +
  " 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063" +
  "-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925" +
  " 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0" +
  " .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24" +
  " 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"

export type Brand = { si?: SimpleIcon; path?: string; bg: string; fg: string }

export const OWN_BRANDS = {
  instagram:  { si: siInstagram,  bg: "linear-gradient(135deg,#f09433,#dc2743,#bc1888)", fg: "#fff" },
  facebook:   { si: siFacebook,   bg: "#1877F2", fg: "#fff" },
  linkedin:   { path: LINKEDIN_PATH, bg: "#0A66C2", fg: "#fff" },
} satisfies Record<string, Brand>

/** Without a brand: a globe, for websites and platforms we have no logo for. */
export function BrandTile({ brand: entry, size = 28 }: { brand?: Brand; size?: number }) {
  const pad    = Math.max(4, Math.round(size * 0.2))
  const iSize  = size - pad * 2
  const radius = Math.round(size * 0.26)
  const svgPath = entry?.si?.path ?? entry?.path
  const fg = entry?.fg ?? "#fff"

  return (
    <div
      style={{
        width: size, height: size, minWidth: size,
        background: entry?.bg ?? "#6366f1",
        borderRadius: radius,
        display: "flex", alignItems: "center", justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {svgPath ? (
        // Official brand SVG
        <svg
          viewBox="0 0 24 24"
          width={iSize}
          height={iSize}
          fill={fg}
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden
        >
          <path d={svgPath} />
        </svg>
      ) : (
        // Globe outline for "website" and unknown platforms
        <svg
          viewBox="0 0 24 24"
          width={iSize}
          height={iSize}
          fill="none"
          stroke={fg}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="2" y1="12" x2="22" y2="12" />
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
        </svg>
      )}
    </div>
  )
}
