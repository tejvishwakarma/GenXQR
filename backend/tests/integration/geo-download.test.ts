import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import * as maxmind from "maxmind"
import { afterEach, describe, expect, it, vi } from "vitest"
import { env } from "../../src/config/env.js"
import { downloadGeoDatabase } from "../../src/services/geo.service.js"

/**
 * GeoLite2 now comes from MaxMind itself (licence key, SHA-256 verified)
 * instead of an unofficial GitHub mirror with no checksum (audit, 24 Oct 2026).
 * MaxMind is stubbed: these check the pipeline, not the network.
 *
 * Use synthetic data even when deploy.sh runs in the production checkout.
 * Never package the live file or change its timestamp (used by weekly refresh).
 */
const LIVE_DB = path.join(process.cwd(), "data", "GeoLite2-City.mmdb")

/** Minimal MMDB v2 fixture. One 24-bit node maps IPv4 to a fictional country. */
function cityFixture(): Buffer {
  // Inline MMDB strings use the 0x40 type tag and a length below 29 bytes.
  const str = (value: string) => [0x40 + value.length, ...Buffer.from(value)]
  return Buffer.from([
    0, 0, 17, 0, 0, 17, // Both branches point past one node and the 16-byte separator.
    ...Buffer.alloc(16),
    0xe1, ...str("country"), 0xe1, ...str("iso_code"), ...str("ZZ"),
    0xab, 0xcd, 0xef, ...Buffer.from("MaxMind.com"),
    0xe9, // Metadata map with nine entries.
    ...str("binary_format_major_version"), 0xa1, 2,
    ...str("binary_format_minor_version"), 0xa0,
    ...str("build_epoch"), 0x04, 2, 0x65, 0x92, 0, 0x80,
    ...str("database_type"), ...str("GeoLite2-City"),
    ...str("description"), 0xe1, ...str("en"), ...str("Synthetic test data"),
    ...str("ip_version"), 0xa1, 4,
    ...str("languages"), 0x01, 4, ...str("en"),
    ...str("node_count"), 0xc1, 1,
    ...str("record_size"), 0xa1, 24,
  ])
}

function tempTarget(): string {
  return path.join(fs.mkdtempSync(path.join(os.tmpdir(), "geo-target-")), "GeoLite2-City.mmdb")
}

function withCredentials() {
  const before = { id: env.MAXMIND_ACCOUNT_ID, key: env.MAXMIND_LICENSE_KEY }
  ;(env as Record<string, unknown>).MAXMIND_ACCOUNT_ID = "123456"
  ;(env as Record<string, unknown>).MAXMIND_LICENSE_KEY = "test_key"
  return () => {
    ;(env as Record<string, unknown>).MAXMIND_ACCOUNT_ID = before.id
    ;(env as Record<string, unknown>).MAXMIND_LICENSE_KEY = before.key
  }
}

/** A GeoLite2-City_<date>.tar.gz built the way MaxMind ships it. */
function buildArchive(): Buffer {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "geo-test-"))
  const release = path.join(dir, "GeoLite2-City_20261020")
  fs.mkdirSync(release)
  fs.writeFileSync(path.join(release, "GeoLite2-City.mmdb"), cityFixture())
  // MaxMind's archives carry the release's build time, which tar keeps on extract.
  const built = new Date("2026-09-01T00:00:00Z")
  fs.utimesSync(path.join(release, "GeoLite2-City.mmdb"), built, built)
  execFileSync("tar", ["-czf", path.join(dir, "a.tar.gz"), "-C", dir, "GeoLite2-City_20261020"])
  const buf = fs.readFileSync(path.join(dir, "a.tar.gz"))
  fs.rmSync(dir, { recursive: true, force: true })
  return buf
}

function stubMaxMind(archive: Buffer, checksum: string, seen: string[]) {
  vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input)
    seen.push(String((init?.headers as Record<string, string> | undefined)?.Authorization ?? ""))
    if (url.endsWith("suffix=tar.gz.sha256")) return new Response(`${checksum}  GeoLite2-City_20261020.tar.gz\n`)
    if (url.endsWith("suffix=tar.gz")) return new Response(archive)
    return new Response("not found", { status: 404 })
  })
}

describe("GeoLite2 download from MaxMind", () => {
  let restore: (() => void) | null = null
  afterEach(() => {
    vi.unstubAllGlobals()
    restore?.()
    restore = null
  })

  it("should install a verified release, authenticating as the account", async () => {
    restore = withCredentials()
    const archive = buildArchive()
    const seen: string[] = []
    stubMaxMind(archive, createHash("sha256").update(archive).digest("hex"), seen)
    const target = tempTarget()
    const liveBefore = fs.statSync(LIVE_DB, { throwIfNoEntry: false })?.mtimeMs

    await downloadGeoDatabase(target)

    expect(fs.statSync(LIVE_DB, { throwIfNoEntry: false })?.mtimeMs, "the test touched the live database").toBe(liveBefore)
    const reader = await maxmind.open<maxmind.CityResponse>(target)
    expect(reader.get("192.0.2.1")?.country?.iso_code).toBe("ZZ")
    expect(seen).toHaveLength(2)
    // Stamped with the install time, not the archive's: the weekly age check
    // must count from our download.
    expect(Date.now() - fs.statSync(target).mtimeMs).toBeLessThan(60_000)
    expect(seen.every((h) => h === `Basic ${Buffer.from("123456:test_key").toString("base64")}`)).toBe(true)
    fs.rmSync(path.dirname(target), { recursive: true, force: true })
  })

  it("should refuse a download that fails its checksum, leaving the current file alone", async () => {
    restore = withCredentials()
    const target = tempTarget()
    fs.writeFileSync(target, "current release")
    stubMaxMind(Buffer.from("not really a database"), "0".repeat(64), [])
    await expect(downloadGeoDatabase(target)).rejects.toThrow(/SHA-256/)
    expect(fs.readFileSync(target, "utf8")).toBe("current release")
    // Only the installed file is left: no half-written temp folders.
    expect(fs.readdirSync(path.dirname(target))).toEqual(["GeoLite2-City.mmdb"])
    fs.rmSync(path.dirname(target), { recursive: true, force: true })
  })

  it("should not run without MaxMind credentials", async () => {
    const before = { id: env.MAXMIND_ACCOUNT_ID, key: env.MAXMIND_LICENSE_KEY }
    ;(env as Record<string, unknown>).MAXMIND_ACCOUNT_ID = ""
    restore = () => { (env as Record<string, unknown>).MAXMIND_ACCOUNT_ID = before.id }
    const target = tempTarget()
    await expect(downloadGeoDatabase(target)).rejects.toThrow(/MAXMIND/)
    fs.rmSync(path.dirname(target), { recursive: true, force: true })
  })
})
