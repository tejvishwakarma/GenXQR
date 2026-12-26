import jsQR from "jsqr"
import { locateCodes, type Point } from "./qrLocate"

// ── Image decoding ─────────────────────────────────────────────────────────────

function isURL(text: string): boolean {
  try { new URL(text); return true } catch { return false }
}

/** ITU-R BT.601 luminance grayscale. Returns a new ImageData. */
function toGrayscale(src: ImageData): ImageData {
  const data = new Uint8ClampedArray(src.data)
  for (let i = 0; i < data.length; i += 4) {
    const l = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2])
    data[i] = l; data[i + 1] = l; data[i + 2] = l
  }
  return new ImageData(data, src.width, src.height)
}

/**
 * Otsu's method: find the optimal global threshold that maximises
 * inter-class variance between dark modules and light background.
 * Works purely on pixel values — no canvas filters, no async, no browser quirks.
 */
function otsuThreshold(grayData: Uint8ClampedArray): number {
  const hist = new Int32Array(256)
  for (let i = 0; i < grayData.length; i += 4) hist[grayData[i]]++

  const total = grayData.length / 4
  let sum = 0
  for (let i = 0; i < 256; i++) sum += i * hist[i]

  let sumB = 0, wB = 0, max = 0, threshold = 128
  for (let i = 0; i < 256; i++) {
    wB += hist[i]
    if (wB === 0) continue
    const wF = total - wB
    if (wF === 0) break
    sumB += i * hist[i]
    const mB = sumB / wB
    const mF = (sum - sumB) / wF
    const between = wB * wF * (mB - mF) ** 2
    if (between > max) { max = between; threshold = i }
  }
  return threshold
}

/** Hard-threshold a grayscale ImageData at `t`. Returns a new ImageData. */
function applyThreshold(gray: ImageData, t: number): ImageData {
  const data = new Uint8ClampedArray(gray.data)
  for (let i = 0; i < data.length; i += 4) {
    const v = data[i] <= t ? 0 : 255
    data[i] = v; data[i + 1] = v; data[i + 2] = v
  }
  return new ImageData(data, gray.width, gray.height)
}

/**
 * Multi-pass QR decode — handles black/white, colored, inverted, and
 * low-contrast QR codes entirely in pixel space (no canvas filters).
 *
 *  Pass 1 — raw RGBA, attemptBoth          → standard QR codes
 *  Pass 2 — luminance grayscale, attemptBoth → colored foreground/background
 *  Pass 3 — Otsu binarization, attemptBoth  → low-contrast / pastel colors
 */
export function decodeImageData(imageData: ImageData): string | null {
  const { width: w, height: h } = imageData

  const p1 = jsQR(imageData.data, w, h, { inversionAttempts: "attemptBoth" })
  if (p1?.data) return p1.data

  const gray = toGrayscale(imageData)
  const p2 = jsQR(gray.data, w, h, { inversionAttempts: "attemptBoth" })
  if (p2?.data) return p2.data

  const threshold = otsuThreshold(gray.data)
  const binary = applyThreshold(gray, threshold)
  const p3 = jsQR(binary.data, w, h, { inversionAttempts: "attemptBoth" })
  return p3?.data ?? null
}

// ── Reading every code in a picture ────────────────────────────────────────────

/** Longest side jsQR is given: its accuracy peaks here, larger only costs time. */
const READ_SIZE = 1024
/** Longest side searched for codes: larger, so a small code in a screenshot still shows. */
const SEARCH_SIZE = 2048
/** Longest side of one code cut out on its own. */
const CROP_SIZE = 640
/** A busy photo can hold many shapes that look like codes: stop once nothing has been read for this long. */
const GIVE_UP_MS = 1500

/**
 * Draws part of a picture at up to `max` pixels a side, blanking what lies outside
 * `outline`. Transparent parts become mid-grey: left clear, their pixels read as
 * black, which hides the black modules of a QR code saved without a background.
 */
function drawPart(img: HTMLImageElement, x: number, y: number, w: number, h: number, max: number, outline?: Point[]) {
  const scale = Math.min(1, max / Math.max(w, h))
  const canvas = document.createElement("canvas")
  canvas.width = Math.max(1, Math.round(w * scale))
  canvas.height = Math.max(1, Math.round(h * scale))
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!
  if (outline) {
    ctx.fillStyle = "#fff"
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.beginPath()
    for (const p of outline) ctx.lineTo((p.x - x) * scale, (p.y - y) * scale)
    ctx.clip()
  }
  ctx.fillStyle = "#808080"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(img, x, y, w, h, 0, 0, canvas.width, canvas.height)
  return { data: ctx.getImageData(0, 0, canvas.width, canvas.height), scale }
}

/** Lets the browser paint and answer clicks between two pieces of work. */
function pause(): Promise<void> {
  const { scheduler } = globalThis as { scheduler?: { yield?: () => Promise<void> } }
  return scheduler?.yield ? scheduler.yield() : new Promise((resolve) => setTimeout(resolve))
}

/** Top to bottom, then left to right, so a list of codes follows the picture. */
function inReadingOrder(codes: { text: string; outline: Point[] }[]): string[] {
  const placed = codes.map(({ text, outline }) => {
    const xs = outline.map((p) => p.x), ys = outline.map((p) => p.y)
    const top = Math.min(...ys), bottom = Math.max(...ys)
    return { text, x: Math.min(...xs), y: (top + bottom) / 2, reach: (bottom - top) / 2 }
  }).sort((a, b) => a.y - b.y)
  const rows: (typeof placed)[] = []
  for (const code of placed) {
    const row = rows[rows.length - 1]
    if (row && code.y - row[0].y < row[0].reach) row.push(code)
    else rows.push([code])
  }
  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x).map((code) => code.text))
}

/**
 * Reads every QR code in a picture. The whole picture is read first, exactly as
 * before; then each code found by `locateCodes` is cut out and read on its own,
 * which is what makes pictures with several codes work. Codes with the same
 * contents are returned once.
 */
export async function readCodes(img: HTMLImageElement): Promise<string[]> {
  const width = img.naturalWidth, height = img.naturalHeight
  if (!width || !height) return []

  const whole = decodeImageData(drawPart(img, 0, 0, width, height, READ_SIZE).data)
  await pause()

  const { data: search, scale } = drawPart(img, 0, 0, width, height, SEARCH_SIZE)
  const areas = locateCodes(search.data, search.width, search.height)
  await pause()

  const codes: { text: string; outline: Point[] }[] = []
  const used = new Set<number>()
  let lastRead = performance.now()
  let lastPause = lastRead
  for (const area of areas) {
    if (area.marks.some((m) => used.has(m))) continue
    if (performance.now() - lastRead > GIVE_UP_MS) break

    const outline = area.outline.map((p) => ({ x: p.x / scale, y: p.y / scale }))
    const xs = outline.map((p) => p.x), ys = outline.map((p) => p.y)
    const x = Math.max(0, Math.floor(Math.min(...xs))), y = Math.max(0, Math.floor(Math.min(...ys)))
    const w = Math.min(width, Math.ceil(Math.max(...xs))) - x, h = Math.min(height, Math.ceil(Math.max(...ys))) - y
    const text = decodeImageData(drawPart(img, x, y, w, h, CROP_SIZE, outline).data)
    if (text) {
      area.marks.forEach((m) => used.add(m))
      if (!codes.some((c) => c.text === text)) codes.push({ text, outline })
      lastRead = performance.now()
    }
    if (performance.now() - lastPause > 50) {
      await pause()
      lastPause = performance.now()
    }
  }

  const texts = inReadingOrder(codes)
  return whole && !texts.includes(whole) ? [whole, ...texts] : texts
}

// ── QR content parsing ──────────────────────────────────────────────────────────

export interface ParsedVCard {
  type: "vcard"
  fullName?: string
  phones: string[]
  emails: string[]
  org?: string
  title?: string
  address?: string
  url?: string
  note?: string
  raw: string
}
export interface ParsedWiFi   { type: "wifi";     ssid: string; password?: string; security: "WPA" | "WEP" | "nopass"; hidden?: boolean }
export interface ParsedURL    { type: "url";      url: string }
export interface ParsedSMS    { type: "sms";      phone: string; body?: string }
export interface ParsedTel    { type: "tel";      phone: string }
export interface ParsedEmail  { type: "email";    address: string; subject?: string; body?: string }
export interface ParsedWhatsApp { type: "whatsapp"; phone: string; message?: string; url: string }
export interface ParsedText  { type: "text";     text: string }
export interface ParsedUPI   { type: "upi";      upiId: string; name?: string; amount?: string; note?: string; url: string }
export type ParsedQR = ParsedVCard | ParsedWiFi | ParsedURL | ParsedSMS | ParsedTel | ParsedEmail | ParsedWhatsApp | ParsedUPI | ParsedText

/** vCard text values escape backslash, comma, semicolon and newlines with a backslash (RFC 2426 / 6350). */
function vcardUnescape(v: string): string {
  return v.replace(/\\([\\,;nN])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c))
}

/** Splits a structured vCard value (like ADR) on its UNescaped semicolons. */
function vcardParts(v: string): string[] {
  return v.split(/(?<!\\);/).map((p) => vcardUnescape(p).trim())
}

function parseVCard(raw: string): ParsedVCard {
  const field = (re: RegExp) => { const m = re.exec(raw); return m ? vcardUnescape(m[1].trim()) : undefined }
  const phones: string[] = []
  const emails: string[] = []
  let m: RegExpExecArray | null
  const telRe = /^TEL[^:\r\n]*:(.+)$/gm
  while ((m = telRe.exec(raw)) !== null) phones.push(m[1].trim())
  const emlRe = /^EMAIL[^:\r\n]*:(.+)$/gm
  while ((m = emlRe.exec(raw)) !== null) emails.push(m[1].trim())
  const addrM = /^ADR[^:\r\n]*:(.+)$/m.exec(raw)
  const address = addrM ? vcardParts(addrM[1]).filter(Boolean).join(", ") : undefined
  return {
    type: "vcard",
    fullName: field(/^FN:(.+)$/m),
    phones, emails,
    org:   field(/^ORG:(.+)$/m),
    title: field(/^TITLE:(.+)$/m),
    address,
    url:   field(/^URL:(.+)$/im),
    note:  field(/^NOTE:(.+)$/m),
    raw,
  }
}

function parseWiFi(raw: string): ParsedWiFi {
  // Values escape backslash, ; , : and " with a backslash (the ZXing WIFI:
  // format), so P:pa\;ss is the password "pa;ss", not "pa" plus a new field.
  const get = (key: string) => {
    const m = new RegExp(`[;:]${key}:((?:\\\\.|[^;\\\\])*)`, "i").exec(raw)
    return m ? m[1].replace(/\\(.)/g, "$1").trim() : undefined
  }
  const sec = (get("T") ?? "nopass").toUpperCase()
  return {
    type: "wifi",
    ssid: get("S") ?? "Unknown",
    password: get("P") || undefined,
    security: (sec === "WPA" || sec === "WEP" ? sec : "nopass") as ParsedWiFi["security"],
    hidden: get("H")?.toLowerCase() === "true",
  }
}

function parseSMS(raw: string): ParsedSMS {
  if (/^smsto:/i.test(raw)) {
    const inner = raw.replace(/^smsto:/i, "")
    const idx = inner.indexOf(":")
    return idx === -1
      ? { type: "sms", phone: inner.trim() }
      : { type: "sms", phone: inner.slice(0, idx).trim(), body: inner.slice(idx + 1).trim() }
  }
  const inner = raw.replace(/^sms:/i, "")
  const q = inner.indexOf("?")
  if (q === -1) return { type: "sms", phone: inner.trim() }
  return { type: "sms", phone: inner.slice(0, q).trim(), body: new URLSearchParams(inner.slice(q + 1)).get("body") ?? undefined }
}

function parseMailto(raw: string): ParsedEmail {
  const inner = raw.replace(/^mailto:/i, "")
  const q = inner.indexOf("?")
  if (q === -1) return { type: "email", address: inner.trim() }
  const params = new URLSearchParams(inner.slice(q + 1))
  return { type: "email", address: inner.slice(0, q).trim(), subject: params.get("subject") ?? undefined, body: params.get("body") ?? undefined }
}

export function parseQRData(text: string): ParsedQR {
  const t = text.trim()
  if (/^BEGIN:VCARD/i.test(t)) return parseVCard(t)
  if (/^WIFI:/i.test(t))        return parseWiFi(t)
  if (/^(sms:|smsto:)/i.test(t)) return parseSMS(t)
  if (/^tel:/i.test(t))          return { type: "tel", phone: t.replace(/^tel:/i, "").trim() }
  if (/^mailto:/i.test(t))       return parseMailto(t)
  if (/^upi:\/\/pay\?/i.test(t)) {
    // NPCI's UPI payment link: pa = UPI ID, pn = name, am = amount, tn = note.
    const q = new URLSearchParams(t.slice(t.indexOf("?") + 1))
    const upiId = q.get("pa")
    if (upiId) return { type: "upi", upiId, name: q.get("pn") ?? undefined, amount: q.get("am") ?? undefined, note: q.get("tn") ?? undefined, url: t }
  }
  if (/^https?:\/\/wa\.me\//i.test(t)) {
    try {
      const u = new URL(t)
      return { type: "whatsapp", phone: u.pathname.replace(/^\//, ""), message: u.searchParams.get("text") ?? undefined, url: t }
    } catch { /* fallthrough */ }
  }
  if (isURL(t)) return { type: "url", url: t }
  return { type: "text", text: t }
}
