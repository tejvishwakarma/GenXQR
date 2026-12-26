/**
 * Finds where the QR codes are in a picture, so each can be read on its own.
 *
 * jsQR reads one code and expects it to be the only one: given two, it pairs a
 * corner of one with corners of the other and reports nothing at all. Every QR
 * code has the same square "finder" mark in three corners, so this looks for
 * those marks, groups them into threes that could be one code, and returns the
 * outline of each. A wrong group costs one failed read; it never invents a code.
 *
 * Pure pixel maths (no DOM), so it can be run outside a browser.
 */

export interface Point { x: number; y: number }

/** A possible code: its outline, quiet zone included, and the marks it was built from. */
export interface CodeArea {
  /** Four corners in order around the code. */
  outline: Point[]
  /** Finder marks used. Once a code is read, other areas sharing its marks are wrong. */
  marks: number[]
}

interface FinderMark extends Point { module: number; hits: number }

/** More marks than this is texture (a mesh, a halftone print), not a sheet of codes. */
const MAX_MARKS = 160

/**
 * Bradley's adaptive threshold: a pixel is dark when it is clearly darker than
 * the average around it. One threshold for the whole picture loses the codes in
 * the shadowed half of a photo. Expects RGBA; returns 1 for dark, 0 for light.
 */
function binarize(rgba: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const stride = w + 1
  const sums = new Float64Array(stride * (h + 1))
  const luma = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const l = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]
      luma[y * w + x] = l
      row += luma[y * w + x]
      sums[(y + 1) * stride + x + 1] = sums[y * stride + x + 1] + row
    }
  }
  const dark = new Uint8Array(w * h)
  const r = Math.max(8, Math.round(Math.max(w, h) / 16))
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1)
      const sum = sums[y1 * stride + x1] - sums[y0 * stride + x1] - sums[y1 * stride + x0] + sums[y0 * stride + x0]
      const mean = sum / ((x1 - x0) * (y1 - y0))
      dark[y * w + x] = luma[y * w + x] < mean * 0.9 ? 1 : 0
    }
  }
  return dark
}

/** Do five runs have a finder mark's 1:1:3:1:1 proportions? Returns the module size, or 0. */
function finderModule(a: number, b: number, c: number, d: number, e: number): number {
  const m = (a + b + c + d + e) / 7
  if (m < 1) return 0
  const near = m * 0.6 + 0.5
  return Math.abs(a - m) <= near && Math.abs(b - m) <= near && Math.abs(d - m) <= near &&
    Math.abs(e - m) <= near && Math.abs(c - 3 * m) <= near * 2 ? m : 0
}

/**
 * Measures the five runs through (x, y) along one direction, starting inside the
 * middle square. Returns the module size and how far the true centre is from here.
 */
function crossCheck(
  dark: Uint8Array, w: number, h: number, x: number, y: number, dx: number, dy: number, ink: number,
): { module: number; offset: number } | null {
  const arm = (sign: number): [number, number, number] | null => {
    const runs: [number, number, number] = [0, 0, 0]
    let px = x + (sign > 0 ? dx : 0), py = y + (sign > 0 ? dy : 0)
    for (let k = 0; k < 3; k++) {
      const want = k === 1 ? 1 - ink : ink
      while (px >= 0 && py >= 0 && px < w && py < h && dark[py * w + px] === want) {
        runs[k]++
        px += sign * dx
        py += sign * dy
      }
      if (runs[k] === 0) return null
    }
    return runs
  }
  const back = arm(-1), fwd = arm(1)
  if (!back || !fwd) return null
  const module = finderModule(back[2], back[1], back[0] + fwd[0], fwd[1], fwd[2])
  return module ? { module, offset: (fwd[0] - back[0]) / 2 } : null
}

function findMarks(dark: Uint8Array, w: number, h: number, ink: number): FinderMark[] {
  const marks: FinderMark[] = []
  const runs = [0, 0, 0, 0, 0]
  for (let y = 0; y < h; y++) {
    runs.fill(0)
    let colour = 1 - ink, length = 0
    for (let x = 0; x <= w; x++) {
      const v = x < w ? dark[y * w + x] : 1 - colour
      if (v === colour) { length++; continue }
      runs.shift()
      runs.push(length)
      // A run of ink just ended, so the last five runs are ink-gap-ink-gap-ink.
      if (colour === ink && finderModule(runs[0], runs[1], runs[2], runs[3], runs[4])) {
        const cx = Math.round(x - runs[4] - runs[3] - runs[2] / 2)
        const down = crossCheck(dark, w, h, cx, y, 0, 1, ink)
        if (down) {
          const cy = Math.round(y + down.offset)
          const across = crossCheck(dark, w, h, cx, cy, 1, 0, ink)
          if (across && across.module < down.module * 1.6 && down.module < across.module * 1.6) {
            addMark(marks, cx + across.offset, cy, (across.module + down.module) / 2)
          }
        }
      }
      colour = v
      length = 1
    }
  }
  return marks.filter((m) => m.hits > 1 || m.module < 2)
}

function addMark(marks: FinderMark[], x: number, y: number, module: number): void {
  for (const m of marks) {
    if (Math.hypot(m.x - x, m.y - y) < Math.max(m.module, module) * 2) {
      m.x = (m.x * m.hits + x) / (m.hits + 1)
      m.y = (m.y * m.hits + y) / (m.hits + 1)
      m.module = (m.module * m.hits + module) / (m.hits + 1)
      m.hits++
      return
    }
  }
  marks.push({ x, y, module, hits: 1 })
}

/**
 * In every QR code a line of alternating single modules, the timing pattern, joins
 * neighbouring marks. Marks found in lines of text, or in two different codes, have
 * no such line, and checking for it is far cheaper than a failed read.
 * `side` says which side of the line A→B the code is on: 1 clockwise, -1 the other.
 */
function joinedByTiming(dark: Uint8Array, w: number, h: number, A: FinderMark, B: FinderMark, side: 1 | -1): boolean {
  const length = Math.hypot(B.x - A.x, B.y - A.y)
  const module = (A.module + B.module) / 2
  const dx = (B.x - A.x) / length, dy = (B.y - A.y) / length
  const expected = length / module - 8
  const step = module / 4
  for (const inset of [3, 2.5, 3.5]) { // the line is 3 modules in; allow for a tilted photo
    const x0 = A.x - dy * side * inset * module, y0 = A.y + dx * side * inset * module
    let last = -1, run = 0, single = 0, runs = 0
    for (let d = module * 3.5; d <= length - module * 3.5; d += step) {
      const x = Math.round(x0 + dx * d), y = Math.round(y0 + dy * d)
      const v = x >= 0 && y >= 0 && x < w && y < h ? dark[y * w + x] : 0
      if (v === last) {
        run += step
        if (run > module * 6) break // blank space: not inside one code
        continue
      }
      if (last !== -1) {
        runs++
        if (run > module * 0.4 && run < module * 1.8) single++
      }
      last = v
      run = step
    }
    if (single >= expected * 0.6 && runs <= expected * 1.5 + 1) return true
  }
  return false
}

/** Every trio of marks shaped like one code: a right angle with two equal, joined sides. */
function groupMarks(
  dark: Uint8Array, w: number, h: number, marks: FinderMark[], firstId: number,
): { area: CodeArea; score: number }[] {
  const out: { area: CodeArea; score: number }[] = []
  for (let a = 0; a < marks.length; a++) {
    const A = marks[a]
    const alongTop: number[] = [], alongLeft: number[] = []
    for (let b = 0; b < marks.length; b++) {
      const B = marks[b]
      if (b === a || Math.max(A.module, B.module) > Math.min(A.module, B.module) * 1.5) continue
      // Finder centres are 14 modules apart in the smallest QR code, 170 in the largest.
      const modules = Math.hypot(B.x - A.x, B.y - A.y) / ((A.module + B.module) / 2)
      if (modules < 10 || modules > 190) continue
      if (joinedByTiming(dark, w, h, A, B, 1)) alongTop.push(b)
      if (joinedByTiming(dark, w, h, A, B, -1)) alongLeft.push(b)
    }
    for (const b of alongTop) {
      for (const c of alongLeft) {
        const B = marks[b], C = marks[c]
        const ux = B.x - A.x, uy = B.y - A.y, vx = C.x - A.x, vy = C.y - A.y
        const u = Math.hypot(ux, uy), v = Math.hypot(vx, vy)
        const skew = Math.abs(ux * vx + uy * vy) / (u * v)
        const uneven = Math.abs(u - v) / Math.max(u, v)
        if (skew > 0.34 || uneven > 0.3 || ux * vy - uy * vx <= 0) continue

        const module = (A.module + B.module + C.module) / 3
        // From the centres out to the code's edge is 3.5 modules; the rest is quiet zone.
        const pad = module * 5.5
        const at = (i: number, j: number): Point => ({
          x: A.x + ux * i + vx * j + ((ux / u) * (i ? 1 : -1) + (vx / v) * (j ? 1 : -1)) * pad,
          y: A.y + uy * i + vy * j + ((uy / u) * (i ? 1 : -1) + (vy / v) * (j ? 1 : -1)) * pad,
        })
        out.push({
          area: { outline: [at(0, 0), at(1, 0), at(1, 1), at(0, 1)], marks: [firstId + a, firstId + b, firstId + c] },
          // Squarest first; between equals, the smaller (marks of one code sit closest).
          score: skew + uneven + (u + v) / (module * 400),
        })
      }
    }
  }
  return out
}

/** Areas that may each hold one QR code, most likely first. Expects RGBA pixels. */
export function locateCodes(rgba: Uint8ClampedArray, w: number, h: number): CodeArea[] {
  const dark = binarize(rgba, w, h)
  const found: { area: CodeArea; score: number }[] = []
  let firstId = 0
  for (const ink of [1, 0]) { // dark-on-light, then inverted
    const marks = findMarks(dark, w, h, ink).sort((p, q) => q.hits / q.module - p.hits / p.module).slice(0, MAX_MARKS)
    found.push(...groupMarks(dark, w, h, marks, firstId))
    firstId += marks.length
  }
  return found.sort((p, q) => p.score - q.score).map((f) => f.area)
}
