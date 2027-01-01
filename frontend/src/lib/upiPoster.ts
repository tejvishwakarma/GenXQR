import qrcodeGenerator from "qrcode-generator"
import { saveBlob } from "@/lib/saveBlob"
import { upiPayLink } from "@/lib/upi"

/**
 * The printable UPI counter poster (/generate/upi-poster), drawn on a canvas:
 * one function for the preview, the PNG and the PDF, so what people see is what
 * they print.
 *
 * Plain words only. The UPI, BHIM and payment-app logos may not be reproduced
 * without written permission from NPCI or the app (BHIM UPI brand guidelines,
 * 2026), and every UPI app reads the code without them. The lines follow what
 * those guidelines ask of a printed UPI code: the shop's name, "Scan & pay with
 * any UPI app", "UPI ID:" before the ID, and the month it was made.
 */

/** Millimetres. The A sizes share one shape, so one layout fits all three. */
export const POSTER_SIZES = {
  A4: { width: 210, height: 297 },
  A5: { width: 148, height: 210 },
  A6: { width: 105, height: 148 },
} as const
export type PosterSize = keyof typeof POSTER_SIZES

/** The band behind the shop's name. "plain" leaves it white, to save ink. */
export const POSTER_COLOURS = {
  indigo: { label: "Indigo", band: "#2E2596" },
  green: { label: "Green", band: "#0B5D3B" },
  maroon: { label: "Maroon", band: "#7A1B2D" },
  black: { label: "Black", band: "#14131A" },
  plain: { label: "Plain, saves ink", band: null },
} as const
export type PosterColour = keyof typeof POSTER_COLOURS

export interface Poster {
  shop: string
  /** A checked UPI ID, or "" while there isn't one: the code's place stays empty. */
  upiId: string
  colour: PosterColour
  hindi: boolean
}

export const SCAN_LINE = "Scan & pay with any UPI app"
export const SCAN_LINE_HINDI = "किसी भी UPI ऐप से स्कैन करके पेमेंट करें"

const DISPLAY = '"Bricolage Grotesque", "Noto Sans Devanagari", "Nirmala UI", system-ui, sans-serif'
const MONO = '"JetBrains Mono", ui-monospace, monospace'

/** Loads the poster's fonts: a canvas draws with whatever is there at that moment. */
export async function loadPosterFonts(shop: string): Promise<void> {
  await Promise.all([
    document.fonts.load(`800 40px ${DISPLAY}`, SCAN_LINE + shop),
    document.fonts.load(`600 40px ${MONO}`),
  ]).catch(() => undefined)
}

/** The largest size, up to `max`, at which `text` fits in `width`. */
function fitSize(ctx: CanvasRenderingContext2D, text: string, font: (size: number) => string, width: number, max: number): number {
  ctx.font = font(max)
  const measured = ctx.measureText(text).width
  return measured <= width ? max : (max * width) / measured
}

/** One line, or two of similar length where that lets a long name print larger. */
function nameLines(ctx: CanvasRenderingContext2D, name: string, font: (size: number) => string, width: number, max: number): { lines: string[]; size: number } {
  const single = fitSize(ctx, name, font, width, max)
  const words = name.split(/\s+/)
  if (single > max * 0.72 || words.length < 2) return { lines: [name], size: single }
  let best = { lines: [name], size: single }
  for (let i = 1; i < words.length; i++) {
    const lines = [words.slice(0, i).join(" "), words.slice(i).join(" ")]
    const size = Math.min(...lines.map((line) => fitSize(ctx, line, font, width, max * 0.72)))
    if (size > best.size) best = { lines, size }
  }
  return best
}

/** Draws the poster over the whole canvas, whose shape must be an A size's. */
export function drawPoster(canvas: HTMLCanvasElement, poster: Poster, madeOn: Date): void {
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  const mm = canvas.width / 210 // laid out as an A4 sheet, then scaled
  const centre = canvas.width / 2
  const text = 180 * mm
  const { band } = POSTER_COLOURS[poster.colour]
  const bandHeight = 66 * mm
  const display = (size: number) => `800 ${size}px ${DISPLAY}`

  ctx.fillStyle = "#ffffff"
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (band) {
    ctx.fillStyle = band
    ctx.fillRect(0, 0, canvas.width, bandHeight)
  }

  // The name and the scan line, centred together in the band.
  ctx.fillStyle = band ? "#ffffff" : "#14131A"
  ctx.textAlign = "center"
  ctx.textBaseline = "middle"
  const name = nameLines(ctx, poster.shop.trim().replace(/\s+/g, " ") || "Your shop name", display, text, 19 * mm)
  const scanSize = fitSize(ctx, SCAN_LINE, display, text, 10.5 * mm)
  const hindiSize = poster.hindi ? fitSize(ctx, SCAN_LINE_HINDI, display, text, 8.5 * mm) : 0
  const rows = [
    ...name.lines.map((line) => ({ line, size: name.size, height: name.size * 1.1 })),
    { line: SCAN_LINE, size: scanSize, height: scanSize * 1.55 },
    ...(poster.hindi ? [{ line: SCAN_LINE_HINDI, size: hindiSize, height: hindiSize * 1.45 }] : []),
  ]
  const tall = rows.reduce((sum, row) => sum + row.height, 0)
  // A long name with both lines is taller than the band: shrink all of it together.
  const squeeze = Math.min(1, (bandHeight - 10 * mm) / tall)
  let y = (bandHeight - tall * squeeze) / 2
  for (const row of rows) {
    ctx.font = display(row.size * squeeze)
    ctx.fillText(row.line, centre, y + (row.height * squeeze) / 2)
    y += row.height * squeeze
  }

  // The code, with the four empty squares on every side that scanners need.
  const top = bandHeight + (band ? 2 : -4) * mm
  const box = 192 * mm
  if (poster.upiId) {
    const qr = qrcodeGenerator(0, "Q")
    qr.addData(upiPayLink({ upiId: poster.upiId, name: poster.shop }))
    qr.make()
    const count = qr.getModuleCount()
    const unit = Math.floor(box / (count + 8)) // whole pixels: no blurred edges
    const left = Math.round(centre - (count * unit) / 2)
    const start = Math.round(top + (box - count * unit) / 2)
    ctx.fillStyle = "#000000"
    for (let row = 0; row < count; row++) {
      for (let col = 0; col < count; col++) {
        if (qr.isDark(row, col)) ctx.fillRect(left + col * unit, start + row * unit, unit, unit)
      }
    }
  } else {
    const inset = 20 * mm
    ctx.strokeStyle = "#A5A3B0"
    ctx.lineWidth = 0.8 * mm
    ctx.setLineDash([4 * mm, 3 * mm])
    ctx.strokeRect(centre - box / 2 + inset, top + inset, box - inset * 2, box - inset * 2)
    ctx.setLineDash([])
    ctx.fillStyle = "#5C5A66"
    ctx.font = display(8 * mm)
    ctx.fillText("Your QR code appears here", centre, top + box / 2)
  }

  // The UPI ID in letters, to check or to type in, then the month it was made.
  const idLine = `UPI ID: ${poster.upiId || "yourshop@bank"}`
  ctx.fillStyle = poster.upiId ? "#14131A" : "#5C5A66"
  const mono = (size: number) => `600 ${size}px ${MONO}`
  ctx.font = mono(fitSize(ctx, idLine, mono, text, 9.5 * mm))
  ctx.fillText(idLine, centre, 272 * mm)
  ctx.fillStyle = "#5C5A66"
  ctx.textAlign = "right"
  ctx.font = mono(3.6 * mm)
  ctx.fillText(`${String(madeOn.getMonth() + 1).padStart(2, "0")}/${madeOn.getFullYear()}`, 195 * mm, 287 * mm)
}

const DOTS_PER_INCH = 300

/** The poster as a file, at 300 dots per inch of the chosen paper size. */
export async function downloadPoster(poster: Poster, size: PosterSize, format: "pdf" | "png"): Promise<void> {
  const { width, height } = POSTER_SIZES[size]
  const canvas = document.createElement("canvas")
  canvas.width = Math.round((width / 25.4) * DOTS_PER_INCH)
  canvas.height = Math.round((height / 25.4) * DOTS_PER_INCH)
  await loadPosterFonts(poster.shop)
  drawPoster(canvas, poster, new Date())

  const slug = poster.shop.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")
  const filename = `upi-poster-${slug ? `${slug}-` : ""}${size.toLowerCase()}.${format}`
  if (format === "png") {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"))
    if (!blob) throw new Error("The browser could not make the image")
    saveBlob(blob, filename)
    return
  }
  const { default: jsPDF } = await import("jspdf")
  const pdf = new jsPDF({ unit: "mm", format: [width, height], orientation: "portrait" })
  // JPEG goes into the PDF as it is; a PNG this size takes a phone many seconds to repack.
  pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, width, height)
  saveBlob(pdf.output("blob"), filename)
}
