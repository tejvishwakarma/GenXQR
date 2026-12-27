import { afterAll, beforeEach } from "vitest"
import { prisma } from "../src/db/prisma.js"
import { redis } from "../src/redis/client.js"

// ─── Safety guard ──────────────────────────────────────────────────────────────
// This file TRUNCATES TABLES. vitest.config.ts already refuses to start unless
// .env.test points at genxqr_test, but that check lives in the parent process;
// re-assert it here inside the worker, immediately before anything destructive
// can run. If someone ever points DATABASE_URL at a real database, this throws
// rather than deleting their data.

const dbUrl = process.env["DATABASE_URL"] ?? ""
if (!/\/genxqr_test(\?|$)/.test(dbUrl)) {
  throw new Error(
    `tests/setup.ts refuses to run against a non-test database. ` +
      `DATABASE_URL must target genxqr_test, got: ${dbUrl.replace(/:[^:@]+@/, ":****@")}`,
  )
}
if (process.env["NODE_ENV"] !== "test") {
  throw new Error(`NODE_ENV must be "test" when running the test suite, got: ${process.env["NODE_ENV"]}`)
}

// ─── Per-test isolation ────────────────────────────────────────────────────────

/**
 * Tables NOT cleared between tests:
 *  - `plans` is reference data, seeded once per run by tests/helpers/factories.ts
 *    (subscriptions FK into it, and re-seeding per test would be pure overhead).
 *  - `_prisma_migrations` is Prisma's own bookkeeping; truncating it would make
 *    the next `migrate deploy` try to replay every migration.
 */
const PRESERVED_TABLES = new Set(["plans", "_prisma_migrations"])

let cachedTableList: string | null = null

/**
 * Discovers the table list from Postgres rather than hardcoding it, so a new
 * model added to schema.prisma is cleaned automatically instead of silently
 * leaking rows between tests until someone remembers to update a list here.
 * A single TRUNCATE ... CASCADE over all tables is also materially faster than
 * per-table deletes, which matters when it runs before every test.
 */
async function getTruncatableTables(): Promise<string> {
  if (cachedTableList) return cachedTableList

  const rows = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  `
  const tables = rows
    .map((r) => r.tablename)
    .filter((t) => !PRESERVED_TABLES.has(t))

  if (tables.length === 0) {
    throw new Error(
      "No truncatable tables found in the test database — has `prisma migrate deploy` been run against genxqr_test?",
    )
  }

  cachedTableList = tables.map((t) => `"${t}"`).join(", ")
  return cachedTableList
}

/**
 * TRUNCATE needs an ACCESS EXCLUSIVE lock on every table, and while it waits,
 * Postgres queues every NEW query on those tables behind it. Routes do
 * fire-and-forget writes after responding (audit log, webhook delivery rows,
 * limit alerts), so the previous test's stragglers can still be mid-flight:
 * their next statement queues behind the waiting TRUNCATE, the TRUNCATE waits on
 * them — a deadlock Postgres reports (40P01), or a stall long enough to time
 * the hook out. Observed on the unmodified suite too (1–2 random timeouts per
 * full run), so this is a harness problem, not a product one.
 *
 * A short lock_timeout keeps the TRUNCATE from holding the queue: it gives up,
 * the stragglers finish, and the retry succeeds.
 */
export async function truncateAll(): Promise<void> {
  const tables = await getTruncatableTables()
  for (let attempt = 1; ; attempt++) {
    try {
      await prisma.$transaction([
        prisma.$executeRawUnsafe(`SET LOCAL lock_timeout = '1s'`),
        prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`),
      ])
      return
    } catch (err) {
      // 55P03 lock_not_available (lock_timeout), 40P01 deadlock_detected
      const msg = String((err as Error)?.message ?? err)
      const retryable = /55P03|40P01|lock timeout|deadlock/i.test(msg)
      if (!retryable || attempt >= 10) throw err
      await new Promise((r) => setTimeout(r, 200 * attempt))
    }
  }
}

// Verify the socket and process identity before deleting any test keys.
async function clearRedis(): Promise<void> {
  const id = process.env["GENXQR_TEST_ID"]
  if (!id || !redis.options.path || redis.options.path !== process.env["GENXQR_TEST_SOCKET"] ||
      !(await redis.info("server")).split(/\r?\n/).includes("run_id:" + id)) {
    throw new Error("Refusing to reset a non-test Redis instance")
  }
  let cursor = "0"
  do {
    const [next, keys] = await redis.scan(cursor, "COUNT", 1000)
    if (keys.length > 0) await redis.del(...keys)
    cursor = next
  } while (cursor !== "0")
}

beforeEach(async () => {
  await truncateAll()

  // Clear rate-limiter counters between tests. authLimiter allows only 10
  // requests per 15 minutes per IP, and every test hits the same loopback IP,
  // so without this the 11th login attempt in a run would start 429-ing and
  // tests would fail depending on execution order.
  // Safe because .env.test pins Redis to logical DB 15 (see gen-test-env.mjs).
  await clearRedis()
})

afterAll(async () => {
  await prisma.$disconnect()
  redis.disconnect()
})
