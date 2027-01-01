import { useEffect, useId, useRef, useState, type FormEvent } from "react"
import { Link } from "react-router-dom"
import { Check, CircleAlert, Download, Image as ImageIcon } from "lucide-react"
import { SEOMeta } from "@/components/SEOMeta"
import { PageHero } from "@/components/marketing/PageHero"
import { MktButton, MktContainer } from "@/components/marketing/ui"
import { FaqAccordion } from "@/components/marketing/FaqAccordion"
import { GuideSections, faqJsonLd } from "@/components/marketing/GuideContent"
import { Input } from "@/components/ui/input"
import { POSTER_FAQS, POSTER_SECTIONS } from "@/content/upi-poster"
import { trackEvent } from "@/lib/analytics"
import { upiIdProblem } from "@/lib/upi"
import {
  POSTER_COLOURS, POSTER_SIZES, SCAN_LINE, SCAN_LINE_HINDI, downloadPoster, drawPoster, loadPosterFonts,
  type PosterColour, type PosterSize,
} from "@/lib/upiPoster"
import { cn } from "@/lib/utils"

/**
 * /generate/upi-poster — a UPI counter poster to print, made in the browser:
 * nothing typed here is sent anywhere (analytics gets the size, colour and
 * format only). Drawing is in lib/upiPoster.ts, text in content/upi-poster.ts.
 */

const SITE = "https://genxqr.com"
const PATH = "/generate/upi-poster"
const TITLE = "UPI QR Code Poster Maker: Free Printable A4, A5, A6"
const DESCRIPTION =
  "Make a UPI payment poster for your shop counter: your shop name, UPI ID and a QR code any UPI app can scan. Free PDF or image to print, no account needed."

const JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "name": "GenXQR free UPI QR code poster maker",
    "applicationCategory": "UtilitiesApplication",
    "operatingSystem": "Web",
    "url": `${SITE}${PATH}`,
    "description": DESCRIPTION,
    "offers": { "@type": "Offer", "price": "0", "priceCurrency": "INR" },
  },
  faqJsonLd(POSTER_FAQS),
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": SITE },
      { "@type": "ListItem", "position": 2, "name": "Free QR code generator", "item": `${SITE}/generate` },
      { "@type": "ListItem", "position": 3, "name": "UPI poster maker", "item": `${SITE}${PATH}` },
    ],
  },
]

const SIZE_NOTES: Record<PosterSize, string> = { A4: "Wall, shutter", A5: "Counter stand", A6: "Small stand" }

const RADIO =
  "relative flex cursor-pointer items-center gap-2.5 rounded-xl border border-line bg-paper-pure px-3 py-2.5 transition-colors hover:border-accent/40 " +
  "has-[:checked]:border-accent has-[:checked]:bg-accent-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent/50"

function FieldError({ id, children }: { id: string; children: string | null }) {
  if (!children) return null
  return (
    <p id={id} className="mt-1.5 flex items-start gap-1.5 text-sm text-red-700 dark:text-red-300">
      <CircleAlert size={15} className="mt-0.5 shrink-0" role="img" aria-label="Error:" />
      {children}
    </p>
  )
}

export default function UPIPosterPage() {
  const [shop, setShop] = useState("")
  const [upiId, setUpiId] = useState("")
  const [size, setSize] = useState<PosterSize>("A4")
  const [colour, setColour] = useState<PosterColour>("indigo")
  const [hindi, setHindi] = useState(false)
  // Errors wait until a field has been left, or a download was tried.
  const [checked, setChecked] = useState({ shop: false, upiId: false })
  const [busy, setBusy] = useState<"pdf" | "png" | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const shopRef = useRef<HTMLInputElement>(null)
  const upiRef = useRef<HTMLInputElement>(null)
  const ids = useId()

  const upiProblem = upiIdProblem(upiId)
  const shopProblem = shop.trim() ? null : "Enter your shop's name, as customers know it."
  const shopError = checked.shop ? shopProblem : null
  const upiError = checked.upiId ? upiProblem : null

  useEffect(() => {
    let live = true
    const draw = () => {
      if (live && canvasRef.current) drawPoster(canvasRef.current, { shop, upiId: upiProblem ? "" : upiId.trim(), colour, hindi }, new Date())
    }
    draw()
    void loadPosterFonts(shop).then(draw)
    return () => { live = false }
  }, [shop, upiId, upiProblem, colour, hindi])

  const download = async (format: "pdf" | "png") => {
    setMessage(null)
    setChecked({ shop: true, upiId: true })
    if (shopProblem) return shopRef.current?.focus()
    if (upiProblem) return upiRef.current?.focus()
    setBusy(format)
    try {
      await downloadPoster({ shop, upiId: upiId.trim(), colour, hindi }, size, format)
      setMessage({ ok: true, text: `Your ${size} poster is downloaded. Pay yourself ₹1 with it before you put it up.` })
      trackEvent("upi_poster_download", { size, format, colour, hindi })
    } catch {
      setMessage({ ok: false, text: "The poster could not be made on this device. Try the other format or a smaller size." })
    } finally {
      setBusy(null)
    }
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void download("pdf")
  }

  return (
    <div className="pb-8">
      <SEOMeta title={TITLE} description={DESCRIPTION} url={PATH} jsonLd={JSON_LD} />

      <PageHero
        eyebrow="Free UPI poster maker"
        title={<>UPI QR code poster <span className="text-accent">for your shop counter</span></>}
        intro="Type your shop's name and UPI ID, and print a poster that Google Pay, PhonePe, Paytm, BHIM or any other UPI app can scan. Free, with no account."
        className="pb-10 md:pb-12"
      />

      <MktContainer>
        <div className="mx-auto grid max-w-5xl items-start gap-8 lg:grid-cols-[1fr_minmax(0,24rem)] lg:gap-12">
          <form onSubmit={onSubmit} noValidate className="rounded-[24px] border border-line bg-paper-pure p-6 md:p-8">
            <div>
              <label htmlFor={`${ids}-shop`} className="label-text">Shop name</label>
              <Input
                ref={shopRef}
                id={`${ids}-shop`}
                name="organization"
                autoComplete="organization"
                maxLength={60}
                className="h-12 text-base"
                value={shop}
                onChange={(e) => setShop(e.target.value)}
                onBlur={() => shop && setChecked((c) => ({ ...c, shop: true }))}
                aria-invalid={!!shopError}
                aria-describedby={shopError ? `${ids}-shop-error` : undefined}
              />
              <FieldError id={`${ids}-shop-error`}>{shopError}</FieldError>
            </div>

            <div className="mt-5">
              <label htmlFor={`${ids}-upi`} className="label-text">UPI ID</label>
              <p id={`${ids}-upi-hint`} className="mb-1.5 text-sm text-ink-soft">It looks like yourshop@okhdfcbank. Find it in your UPI app&rsquo;s profile.</p>
              <Input
                ref={upiRef}
                id={`${ids}-upi`}
                name="upi-id"
                autoComplete="off"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="h-12 text-base"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                onBlur={() => upiId && setChecked((c) => ({ ...c, upiId: true }))}
                aria-invalid={!!upiError}
                aria-describedby={`${ids}-upi-hint${upiError ? ` ${ids}-upi-error` : ""}`}
              />
              <FieldError id={`${ids}-upi-error`}>{upiError}</FieldError>
            </div>

            <fieldset className="mt-6">
              <legend className="label-text">Paper size</legend>
              <div className="grid grid-cols-3 gap-2">
                {(Object.keys(POSTER_SIZES) as PosterSize[]).map((s) => (
                  <label key={s} className={cn(RADIO, "flex-col items-start gap-0.5")}>
                    <input type="radio" name="size" value={s} checked={size === s} onChange={() => setSize(s)} className="sr-only" />
                    <span className="font-semibold text-ink">{s}</span>
                    <span className="text-xs text-ink-soft">{SIZE_NOTES[s]}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-6">
              <legend className="label-text">Colour</legend>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(POSTER_COLOURS) as PosterColour[]).map((c) => (
                  <label key={c} className={RADIO}>
                    <input type="radio" name="colour" value={c} checked={colour === c} onChange={() => setColour(c)} className="sr-only" />
                    <span className="h-4 w-4 shrink-0 rounded-full border border-ink/20" style={{ background: POSTER_COLOURS[c].band ?? "#ffffff" }} aria-hidden="true" />
                    <span className="text-sm text-ink">{POSTER_COLOURS[c].label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="mt-6 flex cursor-pointer items-start gap-3">
              <input type="checkbox" checked={hindi} onChange={(e) => setHindi(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-accent" />
              <span className="text-sm text-ink">
                Add the line in Hindi
                <span lang="hi" className="mt-0.5 block text-ink-soft">{SCAN_LINE_HINDI}</span>
              </span>
            </label>

            <div className="mt-7 flex flex-wrap gap-3">
              <MktButton type="submit" variant="accent" size="lg" disabled={busy !== null}>
                <Download size={18} aria-hidden="true" /> {busy === "pdf" ? "Making the PDF…" : "Download PDF"}
              </MktButton>
              <MktButton type="button" variant="outline" size="lg" disabled={busy !== null} onClick={() => void download("png")}>
                <ImageIcon size={18} aria-hidden="true" /> {busy === "png" ? "Making the image…" : "Download image"}
              </MktButton>
            </div>
            <p role="status" className={cn("mt-4 min-h-6 text-sm", message && !message.ok ? "text-red-700 dark:text-red-300" : "text-ink")}>
              {message && <>{message.ok && <Check size={15} className="mr-1 inline text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}{message.text}</>}
            </p>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              Made in your browser: your UPI ID isn&rsquo;t sent to us. Customers type the amount. Just want the code on its own? Use the{" "}
              <Link to="/generate/upi" className="text-accent underline underline-offset-2 hover:text-accent-ink">UPI QR code generator</Link>.
            </p>
          </form>

          <div className="mx-auto w-full max-w-sm lg:sticky lg:top-24">
            <h2 className="mb-3 text-sm font-medium text-ink-soft">Preview, {size}</h2>
            <canvas
              ref={canvasRef}
              width={840}
              height={1188}
              role="img"
              aria-label={`Poster with ${shop.trim() || "your shop name"}, “${SCAN_LINE}”${upiProblem ? " and a space for the QR code" : `, a QR code and UPI ID ${upiId.trim()}`}`}
              className="block h-auto w-full rounded-md border border-line bg-white shadow-lift"
            />
          </div>
        </div>

        <GuideSections sections={POSTER_SECTIONS} className="mt-20" />

        <section className="mx-auto mt-16 max-w-3xl">
          <h2 className="mb-6 text-2xl font-bold text-ink">Questions</h2>
          <FaqAccordion items={POSTER_FAQS} />
        </section>

        <section className="mx-auto mt-16 max-w-3xl rounded-[24px] border border-line bg-paper-pure px-6 py-10 text-center">
          <h2 className="font-display text-2xl font-bold text-ink md:text-3xl">Need a payment code you can change later?</h2>
          <p className="mx-auto mt-3 max-w-xl text-ink-soft">
            For flyers and invoices, a UPI payment page opens from the phone&rsquo;s camera, counts scans and can be edited after printing. UPI apps&rsquo; own scanners don&rsquo;t read it, so keep this poster at the counter.
          </p>
          <div className="mt-6 flex justify-center">
            <MktButton href="/signup" variant="outline" size="lg">Try it free for 14 days</MktButton>
          </div>
        </section>
      </MktContainer>
    </div>
  )
}
