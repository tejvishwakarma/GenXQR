import { ArrowRight, Camera, Upload, AlertCircle, CheckCircle2, X, ExternalLink, Copy, FlipHorizontal, Wifi, Phone, Mail, MessageSquare, User, MapPin, Globe, Lock, Eye, EyeOff, Download, FileText, IndianRupee, ClipboardPaste, LoaderCircle } from "lucide-react"
import React, { useRef, useState, useEffect, useCallback } from "react"
import { Link } from "react-router-dom"
import { SEOMeta } from "@/components/SEOMeta"
import { trackEvent } from "@/lib/analytics"
import { MktContainer, MktCard } from "@/components/marketing/ui"
import { PageHero } from "@/components/marketing/PageHero"
import { FaqAccordion } from "@/components/marketing/FaqAccordion"
import { GuideSections, faqJsonLd } from "@/components/marketing/GuideContent"
import { SCANNER_FAQS, SCANNER_SECTIONS } from "@/content/scanner-guide"
import {
  parseQRData,
  type ParsedQR, type ParsedVCard, type ParsedWiFi, type ParsedURL,
  type ParsedSMS, type ParsedTel, type ParsedEmail, type ParsedWhatsApp, type ParsedText, type ParsedUPI,
} from "@/lib/qrParse"

// ── Types ────────────────────────────────────────────────────────────────────

type ScanMode = "idle" | "camera" | "upload"

const SCANNER_JSON_LD = [
  {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    "name": "GenXQR free online QR code scanner",
    "url": "https://genxqr.com/scanner",
    "applicationCategory": "UtilitiesApplication",
    "operatingSystem": "Web",
    "browserRequirements": "Requires a browser with camera access for live scanning; image upload works in any modern browser.",
    "offers": { "@type": "Offer", "price": "0", "priceCurrency": "INR" },
  },
  faqJsonLd(SCANNER_FAQS),
]

/**
 * The part that reads pictures (jsQR), fetched once the page is on screen rather
 * than before: it is most of this page's script. Repeat calls share one download.
 */
const loadReader = () => import("@/lib/qrDecode")
type Reader = Awaited<ReturnType<typeof loadReader>>

const READER_FAILED = "The scanner didn't finish loading. Check your internet connection, then refresh this page."

interface ScanResult {
  text: string
  timestamp: Date
}

const NO_IMAGE_PASTED = "There's no picture on your clipboard. Take a screenshot or copy a picture, then paste again."
const PASTE_BLOCKED = "Your browser didn't let this page read the clipboard. Press Ctrl+V (⌘V on a Mac), or upload the picture instead."

/** One line that tells codes apart. A WiFi password stays hidden, as it is in the details window. */
function summarize(data: ParsedQR): string {
  switch (data.type) {
    case "vcard":    return data.fullName ?? data.org ?? data.phones[0] ?? data.emails[0] ?? "Contact"
    case "wifi":     return data.ssid
    case "url":
    case "whatsapp": return data.url
    case "sms":
    case "tel":      return data.phone
    case "email":    return data.address
    case "upi":      return data.name ? `${data.name} (${data.upiId})` : data.upiId
    case "text":     return data.text
  }
}

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

// ── Local presentational primitive ─────────────────────────────────────────
// Plain <button> (not <MktButton>) — every scanner action here is a client-side
// JS handler (camera control, clipboard, file save), never navigation.

function ActionButton({
  onClick,
  children,
  className = "",
  variant = "outline",
}: {
  onClick: () => void
  children: React.ReactNode
  className?: string
  variant?: "outline" | "primary"
}) {
  const base = "inline-flex items-center justify-center gap-1.5 rounded-full text-sm font-medium h-9 px-4 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
  const variants = {
    outline: "border border-line bg-paper-pure text-ink hover:border-ink/30 hover:shadow-card",
    primary: "bg-accent text-white hover:bg-accent-ink shadow-[0_12px_34px_-12px_rgba(91,75,255,0.65)]",
  }
  return (
    <button type="button" onClick={onClick} className={`${base} ${variants[variant]} ${className}`}>
      {children}
    </button>
  )
}

// ── Result Modal Sub-views ─────────────────────────────────────────────────

function FieldRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-line last:border-0">
      <div className="text-ink-faint mt-0.5 shrink-0">{icon}</div>
      <div className="min-w-0">
        <p className="text-ink-faint text-xs mb-0.5">{label}</p>
        <p className="text-ink text-sm break-words">{value}</p>
      </div>
    </div>
  )
}

function VCardView({ data }: { data: ParsedVCard }) {
  const saveVCF = () => {
    const blob = new Blob([data.raw], { type: "text/vcard" })
    const blobUrl = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = blobUrl
    a.download = `${(data.fullName ?? "contact").replace(/\s+/g, "_")}.vcf`
    a.click()
    URL.revokeObjectURL(blobUrl)
  }
  const initials = (data.fullName ?? "?").split(" ").map(w => w[0]).slice(0, 2).join("").toUpperCase()
  return (
    <div>
      <div className="flex items-center gap-4 mb-5">
        <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center text-white text-xl font-bold shrink-0">
          {initials}
        </div>
        <div>
          {data.fullName && <p className="text-ink text-lg font-semibold leading-tight">{data.fullName}</p>}
          {data.title    && <p className="text-ink-soft text-sm">{data.title}</p>}
          {data.org      && <p className="text-ink-faint text-sm">{data.org}</p>}
        </div>
      </div>
      {data.phones.map((p, i) => <FieldRow key={`p${i}`} icon={<Phone size={14} />} label="Phone" value={p} />)}
      {data.emails.map((e, i) => <FieldRow key={`e${i}`} icon={<Mail size={14} />}  label="Email" value={e} />)}
      {data.address && <FieldRow icon={<MapPin size={14} />}    label="Address" value={data.address} />}
      {data.url     && <FieldRow icon={<Globe size={14} />}     label="Website" value={data.url} />}
      {data.note    && <FieldRow icon={<FileText size={14} />}  label="Note"    value={data.note} />}
      <div className="flex gap-2 mt-4">
        <ActionButton className="flex-1" onClick={() => navigator.clipboard.writeText(data.raw)}>
          <Copy size={14} /> Copy vCard
        </ActionButton>
        <ActionButton className="flex-1" onClick={saveVCF}>
          <Download size={14} /> Save .vcf
        </ActionButton>
      </div>
    </div>
  )
}

function WiFiView({ data }: { data: ParsedWiFi }) {
  const [showPass, setShowPass] = useState(false)
  return (
    <div className="space-y-1">
      <FieldRow icon={<Wifi size={14} />} label="Network (SSID)" value={data.ssid} />
      <FieldRow icon={<Lock size={14} />} label="Security" value={data.security === "nopass" ? "Open (no password)" : data.security} />
      {data.password && (
        <div className="flex items-start gap-3 py-2.5 border-b border-line">
          <div className="text-ink-faint mt-0.5 shrink-0"><Lock size={14} /></div>
          <div className="flex-1 min-w-0">
            <p className="text-ink-faint text-xs mb-0.5">Password</p>
            <p className="text-ink text-sm font-mono break-all">
              {showPass ? data.password : "•".repeat(Math.min(data.password.length, 20))}
            </p>
          </div>
          <button onClick={() => setShowPass(p => !p)} className="text-ink-faint hover:text-ink transition-colors mt-0.5">
            {showPass ? <EyeOff size={14} /> : <Eye size={14} />}
          </button>
        </div>
      )}
      <div className="flex gap-2 mt-4">
        {data.password && (
          <ActionButton className="flex-1" onClick={() => navigator.clipboard.writeText(data.password!)}>
            <Copy size={14} /> Copy Password
          </ActionButton>
        )}
        <ActionButton className="flex-1" onClick={() => navigator.clipboard.writeText(data.ssid)}>
          <Copy size={14} /> Copy SSID
        </ActionButton>
      </div>
    </div>
  )
}

function URLView({ data }: { data: ParsedURL }) {
  const [copied, setCopied] = useState(false)
  const copy = () => { navigator.clipboard.writeText(data.url); setCopied(true); setTimeout(() => setCopied(false), 2000) }
  let domain = ""
  try { domain = new URL(data.url).hostname } catch { domain = data.url }
  return (
    <div>
      <div className="bg-paper rounded-xl p-4 mb-4 border border-line">
        <p className="text-ink-faint text-xs mb-1">{domain}</p>
        <p className="text-ink text-sm font-mono break-all">{data.url}</p>
      </div>
      <div className="flex gap-2">
        <ActionButton className="flex-1" onClick={copy}>
          <Copy size={14} /> {copied ? "Copied!" : "Copy URL"}
        </ActionButton>
        <ActionButton className="flex-1" onClick={() => window.open(data.url, "_blank", "noopener,noreferrer")}>
          <ExternalLink size={14} /> Open
        </ActionButton>
      </div>
    </div>
  )
}

function SMSView({ data }: { data: ParsedSMS }) {
  const href = `sms:${data.phone}${data.body ? `?body=${encodeURIComponent(data.body)}` : ""}`
  return (
    <div className="space-y-1">
      <FieldRow icon={<Phone size={14} />}         label="Phone Number" value={data.phone} />
      {data.body && <FieldRow icon={<MessageSquare size={14} />} label="Message" value={data.body} />}
      <div className="mt-4">
        <ActionButton className="w-full" onClick={() => { window.location.href = href }}>
          <MessageSquare size={14} /> Send SMS
        </ActionButton>
      </div>
    </div>
  )
}

function TelView({ data }: { data: ParsedTel }) {
  return (
    <div>
      <div className="bg-paper rounded-xl p-5 mb-4 border border-line text-center">
        <p className="text-ink text-2xl font-mono tracking-wider">{data.phone}</p>
      </div>
      <ActionButton className="w-full" onClick={() => { window.location.href = `tel:${data.phone}` }}>
        <Phone size={14} /> Call
      </ActionButton>
    </div>
  )
}

function UPIView({ data }: { data: ParsedUPI }) {
  return (
    <div className="space-y-1">
      <FieldRow icon={<IndianRupee size={14} />} label="UPI ID" value={data.upiId} />
      {data.name && <FieldRow icon={<User size={14} />} label="Pay to" value={data.name} />}
      {data.amount && <FieldRow icon={<IndianRupee size={14} />} label="Amount" value={`₹${data.amount}`} />}
      {data.note && <FieldRow icon={<FileText size={14} />} label="Note" value={data.note} />}
      <ActionButton className="w-full mt-3" onClick={() => { window.location.href = data.url }}>
        <IndianRupee size={14} /> Pay with UPI app
      </ActionButton>
    </div>
  )
}

function EmailView({ data }: { data: ParsedEmail }) {
  const qs = [
    data.subject ? `subject=${encodeURIComponent(data.subject)}` : "",
    data.body    ? `body=${encodeURIComponent(data.body)}` : "",
  ].filter(Boolean).join("&")
  const href = `mailto:${data.address}${qs ? `?${qs}` : ""}`
  return (
    <div className="space-y-1">
      <FieldRow icon={<Mail size={14} />}           label="Email Address" value={data.address} />
      {data.subject && <FieldRow icon={<FileText size={14} />}      label="Subject" value={data.subject} />}
      {data.body    && <FieldRow icon={<MessageSquare size={14} />} label="Body"    value={data.body} />}
      <div className="mt-4">
        <ActionButton className="w-full" onClick={() => { window.location.href = href }}>
          <Mail size={14} /> Compose Email
        </ActionButton>
      </div>
    </div>
  )
}

function WAppView({ data }: { data: ParsedWhatsApp }) {
  return (
    <div className="space-y-1">
      {data.phone   && <FieldRow icon={<Phone size={14} />}         label="Phone"   value={`+${data.phone}`} />}
      {data.message && <FieldRow icon={<MessageSquare size={14} />} label="Message" value={data.message} />}
      <div className="mt-4">
        <ActionButton className="w-full" onClick={() => window.open(data.url, "_blank", "noopener,noreferrer")}>
          <ExternalLink size={14} /> Open in WhatsApp
        </ActionButton>
      </div>
    </div>
  )
}

function TextView({ data }: { data: ParsedText }) {
  const [copied, setCopied] = useState(false)
  const copy = () => { navigator.clipboard.writeText(data.text); setCopied(true); setTimeout(() => setCopied(false), 2000) }
  return (
    <div>
      <div className="bg-paper rounded-xl p-4 mb-4 border border-line max-h-48 overflow-y-auto">
        <p className="text-ink text-sm font-mono break-all whitespace-pre-wrap">{data.text}</p>
      </div>
      <ActionButton className="w-full" onClick={copy}>
        <Copy size={14} /> {copied ? "Copied!" : "Copy Text"}
      </ActionButton>
    </div>
  )
}

// ── Scan Result Modal ──────────────────────────────────────────────────────

const TYPE_CONFIG: Record<ParsedQR["type"], { label: string; icon: React.ReactNode; color: string }> = {
  vcard:    { label: "Contact Card",  icon: <User size={18} />,          color: "text-blue-500"    },
  wifi:     { label: "Wi-Fi Network", icon: <Wifi size={18} />,          color: "text-cyan-500"    },
  url:      { label: "URL",           icon: <Globe size={18} />,         color: "text-violet-500"  },
  sms:      { label: "SMS",           icon: <MessageSquare size={18} />, color: "text-emerald-500" },
  tel:      { label: "Phone Number",  icon: <Phone size={18} />,         color: "text-teal-500"    },
  email:    { label: "Email",         icon: <Mail size={18} />,          color: "text-amber-500"   },
  whatsapp: { label: "WhatsApp",      icon: <MessageSquare size={18} />, color: "text-green-500"   },
  upi:      { label: "UPI Payment",   icon: <IndianRupee size={18} />,   color: "text-emerald-600" },
  text:     { label: "Plain Text",    icon: <FileText size={18} />,      color: "text-ink-faint"   },
}

// The free generator for the kind of code just scanned, so the offer matches
// what the visitor is looking at.
const MAKE_YOUR_OWN: Record<ParsedQR["type"], { label: string; href: string }> = {
  vcard:    { label: "Make your own vCard QR code",    href: "/generate/vcard" },
  wifi:     { label: "Make your own WiFi QR code",     href: "/generate/wifi" },
  url:      { label: "Make your own QR code",          href: "/generate/url" },
  sms:      { label: "Make your own SMS QR code",      href: "/generate/sms" },
  tel:      { label: "Make your own phone QR code",    href: "/generate/phone" },
  email:    { label: "Make your own email QR code",    href: "/generate/email" },
  whatsapp: { label: "Make your own WhatsApp QR code", href: "/generate/whatsapp" },
  upi:      { label: "Make your own UPI QR code",      href: "/generate/upi" },
  text:     { label: "Make your own text QR code",     href: "/generate/text" },
}

function MakeYourOwnLink({ type, placement, className = "" }: { type: ParsedQR["type"]; placement: "modal" | "card"; className?: string }) {
  const { label, href } = MAKE_YOUR_OWN[type]
  return (
    <Link
      to={href}
      // Only the kind of code is recorded, never what it contains.
      onClick={() => trackEvent("scanner_make_own_click", { qr_type: type, placement })}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full bg-accent-soft px-4 h-10 text-sm font-medium text-accent-ink dark:text-ink hover:bg-accent hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${className}`}
    >
      {label} <ArrowRight size={14} />
    </Link>
  )
}

function ScanResultModal({ result, onClose, onClear }: { result: ScanResult; onClose: () => void; onClear: () => void }) {
  const parsed = parseQRData(result.text)
  const { label, icon, color } = TYPE_CONFIG[parsed.type]

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-ink/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-paper-pure border border-line p-6 max-h-[85vh] overflow-y-auto shadow-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <div className={`flex items-center gap-2 font-semibold ${color}`}>
            {icon}
            <span>{label}</span>
          </div>
          <button
            onClick={onClose}
            className="text-ink-faint hover:text-ink transition-colors p-1 rounded-lg hover:bg-ink/5"
          >
            <X size={18} />
          </button>
        </div>

        {/* Type-specific content */}
        {parsed.type === "vcard"    && <VCardView data={parsed} />}
        {parsed.type === "wifi"     && <WiFiView  data={parsed} />}
        {parsed.type === "url"      && <URLView   data={parsed} />}
        {parsed.type === "sms"      && <SMSView   data={parsed} />}
        {parsed.type === "tel"      && <TelView   data={parsed} />}
        {parsed.type === "email"    && <EmailView data={parsed} />}
        {parsed.type === "whatsapp" && <WAppView  data={parsed} />}
        {parsed.type === "upi"      && <UPIView   data={parsed} />}
        {parsed.type === "text"     && <TextView  data={parsed} />}

        <MakeYourOwnLink type={parsed.type} placement="modal" className="mt-3 w-full" />

        {/* Footer */}
        <div className="mt-5 pt-4 border-t border-line flex items-center justify-between">
          <p className="text-ink-faint text-xs">Scanned at {result.timestamp.toLocaleTimeString()}</p>
          <button onClick={onClear} className="text-xs text-ink-faint hover:text-red-500 transition-colors">
            Clear &amp; Scan Again
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function QRScannerPage() {
  const [mode, setMode] = useState<ScanMode>("idle")
  const [results, setResults] = useState<ScanResult[]>([])
  /** Which result the details window shows; null when it is closed. */
  const [openIndex, setOpenIndex] = useState<number | null>(null)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment")
  const [dragOver, setDragOver] = useState(false)

  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const rafRef = useRef<number | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  // Prevents the RAF loop continuing after a result or stop
  const scanningRef = useRef(false)
  // Goes up with every scan, so a slow picture can't replace the result of a later one
  const scanIdRef = useRef(0)
  const outcomeRef = useRef<HTMLDivElement>(null)
  const readerRef = useRef<Reader | null>(null)

  // Have it ready before anybody scans. If this fails, the scan itself retries and says so.
  useEffect(() => {
    loadReader().catch(() => {})
  }, [])

  // ── Camera ────────────────────────────────────────────────────────────────

  const stopCamera = useCallback(() => {
    scanningRef.current = false
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  // Runs inside the RAF loop — reads a frame from the live video into canvas and decodes.
  const tickScan = useCallback(() => {
    if (!scanningRef.current) return

    const video = videoRef.current
    const canvas = canvasRef.current

    // Wait until the video has real dimensions (readyState ≥ HAVE_CURRENT_DATA)
    const reader = readerRef.current
    if (!reader || !video || !canvas || video.readyState < 2 || video.videoWidth === 0) {
      rafRef.current = requestAnimationFrame(tickScan)
      return
    }

    const ctx = canvas.getContext("2d", { willReadFrequently: true })
    if (!ctx) return

    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    ctx.drawImage(video, 0, 0)

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)
    const decoded = reader.decodeImageData(imageData)

    if (decoded) {
      setResults([{ text: decoded, timestamp: new Date() }])
      setOpenIndex(0)
      stopCamera()
      setMode("idle")
      return
    }

    rafRef.current = requestAnimationFrame(tickScan)
  }, [stopCamera])

  const startCamera = useCallback(async (facing: "environment" | "user") => {
    stopCamera()
    scanIdRef.current++
    setReading(false)
    setError(null)
    setResults([])

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Your browser does not support camera access. Try Chrome or Firefox over HTTPS.")
      return
    }

    try {
      readerRef.current = await loadReader()
    } catch {
      setError(READER_FAILED)
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })

      const video = videoRef.current
      if (!video) { stream.getTracks().forEach((t) => t.stop()); return }

      streamRef.current = stream
      video.srcObject = stream

      // Wait for the video to be ready to play before starting the scan loop
      await new Promise<void>((resolve, reject) => {
        video.onloadedmetadata = () => {
          video.play().then(resolve).catch(reject)
        }
        video.onerror = () => reject(new Error("Video element error"))
        // Timeout safety — if metadata never fires within 8s, abort
        setTimeout(() => reject(new Error("Camera timed out. Try refreshing.")), 8000)
      })

      setMode("camera")
      scanningRef.current = true
      rafRef.current = requestAnimationFrame(tickScan)
    } catch (err) {
      stopCamera()
      const msg = err instanceof Error ? err.message : String(err)
      if (msg.match(/permission|denied|not allowed/i)) {
        setError("Camera permission denied. Please allow camera access in your browser settings and refresh.")
      } else if (msg.match(/timeout/i)) {
        setError(msg)
      } else {
        setError(`Could not start camera: ${msg}`)
      }
    }
  }, [stopCamera, tickScan])

  // Restart camera when facing mode changes (only while already in camera mode)
  useEffect(() => {
    if (mode === "camera") startCamera(facingMode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [facingMode])

  // Cleanup on unmount
  useEffect(() => () => stopCamera(), [stopCamera])

  const handleEnableCamera = () => startCamera(facingMode)

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"))
  }

  // ── Upload and paste ──────────────────────────────────────────────────────

  const readImage = useCallback(async (file: Blob) => {
    if (!file.type.startsWith("image/")) {
      setError("Please upload a valid image file (PNG, JPG, WEBP).")
      return
    }
    stopCamera()
    const id = ++scanIdRef.current
    setMode("upload")
    setError(null)
    setResults([])
    setOpenIndex(null)
    setReading(true)

    let texts: string[] = []
    let failure = "No QR code found in this image. Try a clearer or higher-resolution photo."
    const reader = await loadReader().catch(() => null)
    if (!reader) {
      failure = READER_FAILED
    } else {
      try {
        texts = await reader.readCodes(await loadImage(file))
      } catch {
        failure = "Could not load the image. The file may be corrupt."
      }
    }
    if (id !== scanIdRef.current) return

    setReading(false)
    if (texts.length === 0) {
      setError(failure)
      return
    }
    const timestamp = new Date()
    setResults(texts.map((text) => ({ text, timestamp })))
    // One code opens at once; with several, the person picks from the list.
    if (texts.length === 1) setOpenIndex(0)
    setMode("idle")
  }, [stopCamera])

  // Ctrl+V / ⌘V anywhere on the page
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (e.target instanceof Element && e.target.closest("input, textarea, [contenteditable]")) return
      const image = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith("image/"))
      if (image) readImage(image)
      else setError(NO_IMAGE_PASTED)
    }
    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
  }, [readImage])

  const handlePasteButton = async () => {
    if (!navigator.clipboard?.read) {
      setError(PASTE_BLOCKED)
      return
    }
    try {
      for (const item of await navigator.clipboard.read()) {
        const type = item.types.find((t) => t.startsWith("image/"))
        if (type) {
          readImage(await item.getType(type))
          return
        }
      }
      setError(NO_IMAGE_PASTED)
    } catch (err) {
      // Chrome also throws when the clipboard is empty; only a refusal needs the other message.
      setError(err instanceof DOMException && err.name === "NotAllowedError" ? PASTE_BLOCKED : NO_IMAGE_PASTED)
    }
  }

  // A paste works from anywhere on this long page, so bring its outcome into view.
  useEffect(() => {
    if (reading || error || results.length > 1) outcomeRef.current?.scrollIntoView({ block: "nearest" })
  }, [reading, error, results])

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) readImage(file)
    e.target.value = ""
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) readImage(file)
  }

  // ── Actions ───────────────────────────────────────────────────────────────

  const handleClear = () => {
    scanIdRef.current++
    setReading(false)
    setResults([])
    setError(null)
    setOpenIndex(null)
    stopCamera()
    setMode("idle")
  }

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="pb-24 md:pb-32">
      <SEOMeta
        title="QR Code Scanner Online — Free, Camera or Image"
        description="Scan any QR code in your browser with your phone or laptop camera, or by choosing an image. Free, no app or sign-up, and the image never leaves your device."
        url="/scanner"
        jsonLd={SCANNER_JSON_LD}
      />

      <PageHero
        eyebrow="Scanner"
        title={
          <>
            QR Code Scanner <span className="text-accent">Online</span>
          </>
        }
        intro="Scan any QR code free, with your camera or from an image. No app and no sign-up."
      />

      <MktContainer>
        <div className="grid md:grid-cols-2 gap-8">

          {/* ── Camera panel ── */}
          <MktCard interactive={false} className="p-0 overflow-hidden">
            <div className="min-h-[400px] h-full flex flex-col items-center justify-center relative bg-paper">

              {/* Live video */}
              <video
                ref={videoRef}
                className="absolute inset-0 w-full h-full object-cover"
                style={{ display: mode === "camera" ? "block" : "none" }}
                autoPlay
                muted
                playsInline
              />

              {/* Scan overlay */}
              {mode === "camera" && (
                <>
                  <div className="absolute inset-0 bg-ink/30 pointer-events-none" />
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-52 h-52 pointer-events-none">
                    <div className="absolute top-0 left-0 w-8 h-8 border-t-[3px] border-l-[3px] border-accent rounded-tl-lg" />
                    <div className="absolute top-0 right-0 w-8 h-8 border-t-[3px] border-r-[3px] border-accent rounded-tr-lg" />
                    <div className="absolute bottom-0 left-0 w-8 h-8 border-b-[3px] border-l-[3px] border-accent rounded-bl-lg" />
                    <div className="absolute bottom-0 right-0 w-8 h-8 border-b-[3px] border-r-[3px] border-accent rounded-br-lg" />
                    <div className="absolute top-1/2 left-0 right-0 h-0.5 bg-accent shadow-[0_0_12px_rgba(91,75,255,0.8)] animate-pulse" />
                  </div>
                  <div className="absolute bottom-4 left-0 right-0 flex justify-center gap-3 z-10">
                    <ActionButton onClick={handleFlipCamera}>
                      <FlipHorizontal size={14} /> Flip
                    </ActionButton>
                    <ActionButton onClick={handleClear}>
                      <X size={14} /> Stop
                    </ActionButton>
                  </div>
                </>
              )}

              {/* Idle state */}
              {mode !== "camera" && (
                <>
                  <div className="z-10 mx-6 flex flex-col items-center rounded-3xl border-2 border-line px-6 py-8 text-center">
                    <Camera className="text-ink-faint mb-4" size={48} />
                    <h3 className="text-ink font-medium mb-2">Use your camera</h3>
                    <p className="text-ink-soft text-sm mb-6 max-w-xs">
                      Point your camera at a QR code to scan it in real time.
                    </p>
                    <ActionButton variant="primary" className="h-12 px-8" onClick={handleEnableCamera}>
                      Enable Camera
                    </ActionButton>
                  </div>
                </>
              )}

              {/* Hidden canvas for frame decoding */}
              <canvas ref={canvasRef} className="hidden" />
            </div>
          </MktCard>

          {/* ── Right panel: upload + result ── */}
          <div className="min-w-0 space-y-6 flex flex-col">

            {/* Upload dropzone */}
            <MktCard interactive={false} className="p-6 flex-1 flex flex-col">
              <h3 className="text-ink font-semibold mb-4 flex items-center gap-2">
                <Upload size={18} className="text-accent" />
                Upload or Paste an Image
              </h3>
              <div
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => e.key === "Enter" && fileInputRef.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-2xl flex-1 flex flex-col items-center justify-center p-8 text-center cursor-pointer transition-colors ${
                  dragOver
                    ? "border-accent bg-accent-soft"
                    : "border-line hover:border-accent/50 hover:bg-paper"
                }`}
              >
                <div className="w-12 h-12 rounded-full bg-paper border border-line flex items-center justify-center mb-4">
                  <Upload size={20} className="text-ink-faint" />
                </div>
                <p className="text-ink font-medium mb-1">Click to upload</p>
                <p className="text-ink-faint text-sm">or drag and drop a QR code image</p>
                <p className="text-ink-faint text-xs mt-4 opacity-70">Supports PNG, JPG, WEBP, GIF</p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
              <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
                <ActionButton onClick={handlePasteButton}>
                  <ClipboardPaste size={14} /> Paste Image
                </ActionButton>
                <p className="hidden [@media(hover:hover)]:block text-ink-faint text-xs">
                  or press Ctrl+V (⌘V on a Mac)
                </p>
              </div>
            </MktCard>

            {/* Outcome: error, progress, result(s), or the empty state */}
            <div ref={outcomeRef} className="scroll-mt-24 scroll-mb-6 flex flex-col gap-6">
              <p role="status" className="sr-only">
                {reading ? "Reading image" : results.length === 1 ? "1 QR code found" : results.length > 1 ? `${results.length} QR codes found` : ""}
              </p>

              {error && (
                <MktCard interactive={false} className="p-6 border-red-500/30 bg-red-500/5 flex items-start gap-3">
                  <AlertCircle className="text-red-500 mt-0.5 shrink-0" size={20} />
                  <p role="alert" className="text-red-600 dark:text-red-400 text-sm">{error}</p>
                </MktCard>
              )}

              {reading ? (
                <MktCard interactive={false} className="p-6 flex flex-col items-center justify-center text-center">
                  <LoaderCircle className="text-accent mb-3 animate-spin motion-reduce:animate-none" size={32} />
                  <h3 className="text-ink-soft font-medium">Reading image…</h3>
                  <p className="text-ink-faint text-sm mt-1">Looking for every QR code in the picture.</p>
                </MktCard>
              ) : results.length > 1 ? (
                <MktCard interactive={false} className="p-6 border-accent/30">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="flex items-center gap-2 font-semibold text-sm text-ink">
                      <CheckCircle2 size={16} className="text-emerald-500" />
                      {results.length} QR Codes Found
                    </h3>
                    <button onClick={handleClear} aria-label="Clear results" className="text-ink-faint hover:text-ink transition-colors">
                      <X size={16} />
                    </button>
                  </div>
                  <ul className="max-h-80 overflow-y-auto divide-y divide-line">
                    {results.map((r, i) => {
                      const parsed = parseQRData(r.text)
                      const { label, icon, color } = TYPE_CONFIG[parsed.type]
                      return (
                        <li key={r.text} className="flex items-center gap-3 py-3">
                          <span className={`shrink-0 ${color}`}>{icon}</span>
                          <div className="min-w-0 flex-1">
                            <p className="text-ink text-sm font-medium">{label}</p>
                            <p className="text-ink-faint text-xs font-mono truncate">{summarize(parsed)}</p>
                          </div>
                          <ActionButton className="shrink-0" onClick={() => setOpenIndex(i)}>
                            View<span className="sr-only"> code {i + 1}, {label}</span>
                          </ActionButton>
                        </li>
                      )
                    })}
                  </ul>
                </MktCard>
              ) : results.length === 1 ? (
                <MktCard interactive={false} className="p-6 border-accent/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className={`flex items-center gap-2 font-semibold text-sm ${TYPE_CONFIG[parseQRData(results[0].text).type].color}`}>
                      <CheckCircle2 size={16} className="text-emerald-500" />
                      <span className="text-ink">{TYPE_CONFIG[parseQRData(results[0].text).type].label} Decoded</span>
                    </div>
                    <button onClick={handleClear} aria-label="Clear result" className="text-ink-faint hover:text-ink transition-colors">
                      <X size={16} />
                    </button>
                  </div>
                  <p className="text-ink-faint text-xs font-mono truncate">{summarize(parseQRData(results[0].text))}</p>
                  <ActionButton className="w-full" onClick={() => setOpenIndex(0)}>
                    View Result Details
                  </ActionButton>
                  <MakeYourOwnLink type={parseQRData(results[0].text).type} placement="card" className="w-full" />
                </MktCard>
              ) : !error && (
                <MktCard interactive={false} className="p-6 opacity-60 flex flex-col items-center justify-center text-center py-6">
                  <AlertCircle className="text-ink-faint mb-3" size={32} />
                  <h3 className="text-ink-soft font-medium">No Code Detected</h3>
                  <p className="text-ink-faint text-sm mt-1">Scan, upload or paste a QR code to see the result here.</p>
                </MktCard>
              )}
            </div>
          </div>
        </div>
      </MktContainer>

      <MktContainer>
        <GuideSections sections={SCANNER_SECTIONS} className="mt-20" />
        <section className="mt-16 max-w-3xl mx-auto">
          <h2 className="text-2xl font-bold text-ink mb-6">QR code scanner questions</h2>
          <FaqAccordion items={SCANNER_FAQS} />
        </section>
      </MktContainer>

      {/* Result modal — opens automatically for a single code, dismissible without clearing */}
      {openIndex !== null && results[openIndex] && (
        <ScanResultModal
          result={results[openIndex]}
          onClose={() => setOpenIndex(null)}
          onClear={handleClear}
        />
      )}
    </div>
  )
}
