import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

/**
 * deploy.sh runs scripts/gen-test-env.mjs on the production server, with the
 * live DATABASE_URL and REDIS_URL. The suite truncates that database and flushes
 * that Redis DB before every test, so the file must never name the live ones.
 */
const SCRIPT = path.resolve("scripts/gen-test-env.mjs")
const LIVE_DB = "postgresql://genxqr:db_pw@127.0.0.1:5432/genxqr?schema=public"

let dir: string

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "gen-test-env-"))
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

/** Runs the script in an empty folder. Only `vars` are set: CI has its own TEST_* values. */
function generate(vars: Record<string, string>) {
  const { status } = spawnSync(process.execPath, [SCRIPT], { cwd: dir, env: vars, encoding: "utf8" })
  const file = path.join(dir, ".env.test")
  const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null
  const read = (key: string) => text?.match(new RegExp(`^${key}="([^"]*)"`, "m"))?.[1]
  return { status, written: text !== null, dbUrl: read("DATABASE_URL"), redisUrl: read("REDIS_URL") }
}

describe("gen-test-env", () => {
  it("keeps live Redis credentials out of deployment test files", () => {
    const out = generate({ DATABASE_URL: LIVE_DB, REDIS_URL: "redis://:secret@localhost:6379", GENXQR_PRIVATE_TEST_REDIS: "1" })
    expect(out.redisUrl).toBe("redis://127.0.0.1:1/15")
    expect(out.dbUrl).toContain("/genxqr_test?")
    expect(fs.statSync(path.join(dir, ".env.test")).mode & 0o777).toBe(0o600)
  })

  it.each([
    ["redis://:pw@127.0.0.1:6379", "redis://:pw@127.0.0.1:6379/15"],
    ["redis://:pw@127.0.0.1:6379/", "redis://:pw@127.0.0.1:6379/15"],
    ["redis://:pw@127.0.0.1:6379/0", "redis://:pw@127.0.0.1:6379/15"],
    ["rediss://app:pw@cache.example.com:6380/2?family=4", "rediss://app:pw@cache.example.com:6380/15?family=4"],
  ])("should move a live Redis url to DB 15: %s", (live, expected) => {
    const out = generate({ DATABASE_URL: LIVE_DB, REDIS_URL: live })
    expect(out.redisUrl).toBe(expected)
    expect(out.dbUrl).toBe("postgresql://genxqr:db_pw@127.0.0.1:5432/genxqr_test?schema=public")
  })

  it("should replace a file that holds an old password", () => {
    generate({ DATABASE_URL: LIVE_DB, REDIS_URL: "redis://:old_pw@127.0.0.1:6379" })
    expect(generate({ DATABASE_URL: LIVE_DB, REDIS_URL: "redis://:new_pw@127.0.0.1:6379" }).redisUrl).toBe("redis://:new_pw@127.0.0.1:6379/15")
  })

  it("should write nothing when it cannot tell the Redis DB apart", () => {
    const out = generate({ DATABASE_URL: LIVE_DB, REDIS_URL: "redis://:pw@127.0.0.1:6379/live" })
    expect(out.status).toBe(1)
    expect(out.written).toBe(false)
  })

  it("should keep the DB number of a url made for tests", () => {
    const TEST_DATABASE_URL = "postgresql://genxqr:pw@localhost:5432/genxqr_test"
    expect(generate({ TEST_DATABASE_URL, TEST_REDIS_URL: "redis://localhost:6379/3" }).redisUrl).toBe("redis://127.0.0.1:6379/3")
    expect(generate({ TEST_DATABASE_URL, TEST_REDIS_URL: "redis://localhost:6379" }).redisUrl).toBe("redis://127.0.0.1:6379/15")
  })
})
