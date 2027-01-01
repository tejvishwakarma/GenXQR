import { useEffect, useRef, useState, type ReactNode, type ComponentType } from "react"
import { Link } from "react-router-dom"
import { cn } from "@/lib/utils"
import { HERO_QR_ROWS } from "./heroQrMatrix"

// Scoped to the redesigned marketing homepage (v2) — deliberately separate from
// the shared `@/components/ui/*` kit used by the dashboard/admin, and from the
// CVA-based `Button` used app-wide, to avoid touching either.

// ── Container ────────────────────────────────────────────────────────────────
export function MktContainer({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-container px-6 md:px-8", className)}>{children}</div>
}

// ── Finder glyph — the QR corner "eye", recurring structural marker ──────────
export function FinderGlyph({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="2.2" y="2.2" width="19.6" height="19.6" rx="6" stroke="currentColor" strokeWidth="2.6" />
      <rect x="8" y="8" width="8" height="8" rx="2.4" fill="currentColor" />
    </svg>
  )
}

// ── Eyebrow label ─────────────────────────────────────────────────────────────
export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-ink-faint", className)}>
      <FinderGlyph size={13} className="text-accent" />
      {children}
    </span>
  )
}

// ── Scroll reveal — fades + rises content in once as it enters the viewport ──
/**
 * Only for content that starts below the screen. Everything is visible in the
 * prerendered HTML and stays so if it is on screen when React starts: hiding it
 * until then left most pages without their heading for the first seconds on a
 * slow phone, which is also what Google times a page by (LCP), and blank for good
 * if the scripts failed.
 */
export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode
  delay?: number
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<"still" | "waiting" | "revealed">("still")

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let first = true
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1]!
        if (entry.isIntersecting) {
          setState((s) => (s === "waiting" ? "revealed" : s))
          io.disconnect()
        } else if (first) {
          // Hidden while still out of sight, so nobody sees it go.
          if (entry.boundingClientRect.top >= window.innerHeight) setState("waiting")
          else io.disconnect()
        }
        first = false
      },
      // Counted from the block's top edge, not a share of its height: 15% of the
      // Privacy Policy is taller than a phone's screen, so it never appeared there.
      { rootMargin: "0px 0px -15% 0px" },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div
      ref={ref}
      className={cn(
        state === "waiting" && "opacity-0 translate-y-6",
        state === "revealed" && "transition-all duration-700 ease-out opacity-100 translate-y-0",
        className,
      )}
      style={delay && state === "revealed" ? { transitionDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  )
}

// ── Section heading block ─────────────────────────────────────────────────────
export function SectionHead({
  eyebrow,
  title,
  intro,
  align = "left",
  onDark = false,
  className = "",
}: {
  eyebrow: string
  title: ReactNode
  intro?: ReactNode
  align?: "left" | "center"
  onDark?: boolean
  className?: string
}) {
  return (
    <Reveal className={cn(align === "center" ? "text-center mx-auto max-w-2xl" : "max-w-2xl", className)}>
      <Eyebrow className={onDark ? "text-band-fg/60" : ""}>{eyebrow}</Eyebrow>
      <h2 className={cn("mt-4 text-3xl md:text-[2.6rem] leading-[1.05] font-bold font-display tracking-tightest", onDark ? "text-band-fg" : "text-ink")}>
        {title}
      </h2>
      {intro && (
        <p className={cn("mt-4 text-[17px] leading-relaxed", onDark ? "text-band-fg/70" : "text-ink-soft")}>{intro}</p>
      )}
    </Reveal>
  )
}

// ── Button — route-aware: "#anchor" hrefs stay plain <a>, real paths use <Link> ─
type MktButtonProps = {
  children: ReactNode
  href?: string
  variant?: "accent" | "ink" | "outline" | "outlineOnDark" | "ghost"
  size?: "md" | "lg"
  className?: string
  onClick?: () => void
  /**
   * Renders a real <button> instead of a link. Without this the component always
   * produced an <a href="#">, so using it inside a form gave a control that could
   * never submit — which is exactly how the contact form ended up inert.
   */
  type?: "button" | "submit"
  disabled?: boolean
}
export function MktButton({ children, href = "#", variant = "accent", size = "md", className = "", onClick, type, disabled }: MktButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 font-medium rounded-full transition-all duration-200 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
  const sizes = { md: "h-11 px-5 text-sm", lg: "h-[52px] px-7 text-[15px]" }
  const variants = {
    accent: "bg-accent text-white hover:bg-accent-ink shadow-[0_12px_34px_-12px_rgba(91,75,255,0.65)]",
    ink: "bg-ink text-paper hover:bg-ink/90",
    outline: "border border-line bg-paper-pure text-ink hover:border-ink/30 hover:shadow-card",
    outlineOnDark: "border border-white/20 bg-transparent text-band-fg hover:border-white/40 hover:bg-white/5",
    ghost: "text-ink hover:bg-ink/[0.05]",
  }
  const classes = cn(base, sizes[size], variants[variant], className)

  // A form control has to be a button, and must come before the href fallback:
  // href defaults to "#", so an unset href would otherwise win.
  if (type) {
    return (
      <button type={type} onClick={onClick} disabled={disabled} className={cn(classes, "disabled:opacity-60 disabled:cursor-not-allowed")}>
        {children}
      </button>
    )
  }

  if (href.startsWith("#")) {
    return (
      <a href={href} onClick={onClick} className={classes}>
        {children}
      </a>
    )
  }
  return (
    <Link to={href} onClick={onClick} className={classes}>
      {children}
    </Link>
  )
}

// ── Generic content card — feature/value/use-case grids across inner pages ──
export function MktCard({
  children,
  className = "",
  interactive = true,
}: {
  children: ReactNode
  className?: string
  interactive?: boolean
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-line bg-paper-pure p-6",
        interactive && "transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lift hover:border-ink/10",
        className,
      )}
    >
      {children}
    </div>
  )
}

// ── Coloured icon swatch — one of a curated tint palette, light/dark aware ───
const ICON_TINTS = {
  violet: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  blue: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
  emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
  red: "bg-red-500/10 text-red-600 dark:text-red-400",
  purple: "bg-purple-500/10 text-purple-600 dark:text-purple-400",
  cyan: "bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
  pink: "bg-pink-500/10 text-pink-600 dark:text-pink-400",
  indigo: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
  rose: "bg-rose-500/10 text-rose-600 dark:text-rose-400",
  orange: "bg-orange-500/10 text-orange-600 dark:text-orange-400",
  teal: "bg-teal-500/10 text-teal-600 dark:text-teal-400",
} as const
export type IconTint = keyof typeof ICON_TINTS

export function IconTile({
  icon: Icon,
  tint = "violet",
  size = "md",
  className = "",
}: {
  icon: ComponentType<{ size?: number; className?: string }>
  tint?: IconTint
  size?: "sm" | "md"
  className?: string
}) {
  const dim = size === "sm" ? "w-10 h-10" : "w-12 h-12"
  return (
    <span className={cn("inline-grid place-items-center shrink-0 rounded-xl border border-line", dim, ICON_TINTS[tint], className)}>
      <Icon size={size === "sm" ? 18 : 22} />
    </span>
  )
}

// ── Signature: editorial branded QR art ───────────────────────────────────────
/**
 * The hero's QR code. It is a REAL code — visitors on a QR company's homepage
 * will point a phone at it — and opens the free generator, tagged
 * utm_source=hero_qr. The matrix is generated by scripts/generate-hero-qr.mjs
 * at error correction H, which is what lets the brand mark cover the centre.
 * Keep that mark inside LOGO_MODULES and away from the finder eyes, or the
 * code stops scanning; re-check with a phone (or jsQR) after any change here.
 */
export function QrArt({ className = "" }: { className?: string }) {
  const N = HERO_QR_ROWS.length
  const cell = 5
  const pad = cell * 2
  const dim = N * cell + pad * 2
  // The centre square cleared for the mark: 9×9 of 1681 modules (~5%), well
  // inside the ~30% H can recover.
  const LOGO_MODULES = 9
  const logoStart = (N - LOGO_MODULES) / 2

  const inFinder = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= N - 7 && y < 7) || (x < 7 && y >= N - 7)
  const inLogo = (x: number, y: number) =>
    x >= logoStart && x < logoStart + LOGO_MODULES && y >= logoStart && y < logoStart + LOGO_MODULES

  // One path rather than ~800 <rect>s: this SVG is in the prerendered homepage HTML.
  const inset = 0.35
  const size = cell - inset * 2
  let d = ""
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (HERO_QR_ROWS[y][x] !== "1" || inFinder(x, y) || inLogo(x, y)) continue
      d += `M${pad + x * cell + inset} ${pad + y * cell + inset}h${size}v${size}h-${size}z`
    }
  }

  const eye = (cx: number, cy: number, key: string, paint: string) => (
    <g key={key}>
      <rect
        x={pad + cx * cell + cell * 0.5}
        y={pad + cy * cell + cell * 0.5}
        width={cell * 6}
        height={cell * 6}
        rx={cell * 1.6}
        fill="none"
        stroke={paint}
        strokeWidth={cell}
      />
      <rect
        x={pad + (cx + 2) * cell}
        y={pad + (cy + 2) * cell}
        width={cell * 3}
        height={cell * 3}
        rx={cell * 0.75}
        fill={paint}
      />
    </g>
  )
  const eyes = (paint: string) => [eye(0, 0, "tl", paint), eye(N - 7, 0, "tr", paint), eye(0, N - 7, "bl", paint)]

  const logoX = pad + logoStart * cell
  const logoMid = logoX + (cell * LOGO_MODULES) / 2

  /*
   * Decoration, all of it scan-safe (checked by decoding screenshots taken
   * across the animation): the beam and its trail are translucent; the lit
   * modules under the beam stay dark violet on white; the sheen is a faint
   * white glint; the viewfinder brackets sit OUTSIDE the code. Everything
   * animated stops for prefers-reduced-motion (global rule in index.css, and
   * each animation ends invisible). Keyframes: .mkt-qr-* in index.css.
   */
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${dim} ${dim}`} className={className} role="img" aria-label="QR code that opens the free GenXQR generator">
        <defs>
          <linearGradient id="mktEyeGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6C5CFF" />
            <stop offset="100%" stopColor="#2E2596" />
          </linearGradient>
          <linearGradient id="mktLit" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#4433E0" />
            <stop offset="50%" stopColor="#5B4BFF" />
            <stop offset="100%" stopColor="#4433E0" />
          </linearGradient>
          <linearGradient id="mktBeamTrail" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5B4BFF" stopOpacity="0" />
            <stop offset="100%" stopColor="#5B4BFF" stopOpacity="0.09" />
          </linearGradient>
          <linearGradient id="mktBeamLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#7C6CFF" stopOpacity="0" />
            <stop offset="15%" stopColor="#7C6CFF" stopOpacity="1" />
            <stop offset="85%" stopColor="#7C6CFF" stopOpacity="1" />
            <stop offset="100%" stopColor="#7C6CFF" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="mktMaskBand" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#000" />
            <stop offset="50%" stopColor="#FFF" />
            <stop offset="100%" stopColor="#000" />
          </linearGradient>
          <linearGradient id="mktSheen" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="mktLogoGlow">
            <stop offset="0%" stopColor="#5B4BFF" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#5B4BFF" stopOpacity="0" />
          </radialGradient>
          <filter id="mktBlur" x="-10%" y="-200%" width="120%" height="500%">
            <feGaussianBlur stdDeviation="1.6" />
          </filter>
          {/* The band of modules "lit" by the beam: moves with it. */}
          <mask id="mktBeamMask" maskUnits="userSpaceOnUse" x="0" y="0" width={dim} height={dim}>
            <rect className="mkt-qr-scan" x="0" y="-8" width={dim} height="14" fill="url(#mktMaskBand)" />
          </mask>
          {/* Beam and sheen skip the finder eyes: the beam's glow over an eye's
              white ring broke its 1:1:3:1:1 ratio, the one frame in 32 that
              stopped decoding (tested 20 Oct 2026). */}
          <mask id="mktNoEyes" maskUnits="userSpaceOnUse" x="0" y="0" width={dim} height={dim}>
            <rect x="0" y="0" width={dim} height={dim} fill="#FFF" />
            {([[0, 0], [N - 7, 0], [0, N - 7]] as const).map(([ex, ey]) => (
              <rect key={`${ex}-${ey}`} x={pad + (ex - 1) * cell} y={pad + (ey - 1) * cell} width={cell * 9} height={cell * 9} rx={cell * 2} fill="#000" />
            ))}
          </mask>
          <clipPath id="mktBoard">
            <rect x="0" y="0" width={dim} height={dim} rx="22" />
          </clipPath>
        </defs>

        <g clipPath="url(#mktBoard)">
          <rect x="0" y="0" width={dim} height={dim} fill="#FFFFFF" />
          <path d={d} fill="#14131A" />
          <path d={d} fill="url(#mktLit)" mask="url(#mktBeamMask)" />
          {/* No gloss on the eyes: a white highlight over them (tried 20 Oct 2026)
              lightened the finder patterns enough that jsQR failed every frame. */}
          {eyes("url(#mktEyeGrad)")}

          {/* Centre mark, with a slow glow behind its glyph */}
          <rect
            x={logoX + cell * 0.5}
            y={logoX + cell * 0.5}
            width={cell * (LOGO_MODULES - 1)}
            height={cell * (LOGO_MODULES - 1)}
            rx={cell * 1.6}
            fill="#14131A"
          />
          <circle className="mkt-qr-breathe" cx={logoMid} cy={logoMid} r={cell * 3.2} fill="url(#mktLogoGlow)" />
          <g transform={`translate(${logoX + cell * 2.5}, ${logoX + cell * 2.5})`}>
            <FinderGlyph size={cell * 4} className="text-accent" />
          </g>

          {/* Scan beam: translucent trail above a glowing line */}
          <g mask="url(#mktNoEyes)">
          <g className="mkt-qr-scan">
            <rect x="0" y="-26" width={dim} height="26" fill="url(#mktBeamTrail)" />
            <rect x="0" y="-2.5" width={dim} height="5" fill="url(#mktBeamLine)" opacity="0.35" filter="url(#mktBlur)" />
            <rect x="0" y="-0.5" width={dim} height="1" fill="url(#mktBeamLine)" opacity="0.85" />
          </g>

          {/* Occasional glint across the card */}
          <rect className="mkt-qr-sheen" x="-70" y="-20" width="46" height={dim + 40} fill="url(#mktSheen)" transform={`skewX(-18)`} />
          </g>

          {/* Hairline rim, so the white card reads as a surface */}
          <rect x="0.5" y="0.5" width={dim - 1} height={dim - 1} rx="21.5" fill="none" stroke="#14131A" strokeOpacity="0.06" />
        </g>
      </svg>

      {/* Viewfinder brackets — outside the code, so they never touch the quiet zone. */}
      {/* --mx/--my: which way each bracket closes in on the "lock-on" beat. */}
      {([
        ["-left-3 -top-3 border-l-2 border-t-2 rounded-tl-xl", "4px", "4px"],
        ["-right-3 -top-3 border-r-2 border-t-2 rounded-tr-xl", "-4px", "4px"],
        ["-left-3 -bottom-3 border-l-2 border-b-2 rounded-bl-xl", "4px", "-4px"],
        ["-right-3 -bottom-3 border-r-2 border-b-2 rounded-br-xl", "-4px", "-4px"],
      ] as const).map(([pos, mx, my]) => (
        <span
          key={pos}
          aria-hidden="true"
          className={cn("mkt-qr-bracket pointer-events-none absolute h-9 w-9 border-accent/60", pos)}
          style={{ "--mx": mx, "--my": my } as React.CSSProperties}
        />
      ))}
    </div>
  )
}
