/**
 * What a code's text means: a link, a contact, a Wi-Fi network…
 * Apart from qrDecode.ts so a page can use it without downloading jsQR.
 */

function isURL(text: string): boolean {
  try { new URL(text); return true } catch { return false }
}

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
