/**
 * Asserts that no account ever sees data another account loaded in the same tab:
 * an admin impersonating a customer (and coming back), or someone who deletes
 * their account and signs in with another.
 *
 * Query keys are not per-user (["subscription"], ["qr-codes"]…), so whatever
 * one account loaded is served to the next until it goes stale. In January 2027
 * an admin looking at a Pro customer saw their own Enterprise usage that way.
 *
 * Runs the real session functions and query client, against every query key
 * found in the source.
 *
 * Run: pnpm account-data:check
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { createServer } from "vite"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

let failures = 0
const check = (ok, label, detail = "") => {
  console.log(ok ? `  ok   ${label}` : `  FAIL ${label}${detail ? `: ${detail}` : ""}`)
  if (!ok) failures++
}

// ─── Every query key the app uses, split by who it belongs to ────────────────
const isAdminFile = (file) => /[\\/](pages|components)[\\/]admin[\\/]|AdminLayout\.tsx$/.test(file)
const keys = { admin: new Set(), account: new Set() }
const endsSessionByHand = []
for (const entry of fs.readdirSync(path.join(root, "src"), { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !/\.tsx?$/.test(entry.name)) continue
  const file = path.join(entry.parentPath, entry.name)
  const source = fs.readFileSync(file, "utf8")
  for (const [, key] of source.matchAll(/queryKey:\s*\[\s*"([^"]+)"/g)) {
    keys[isAdminFile(file) ? "admin" : "account"].add(key)
  }
  if (source.includes('removeItem("access_token")')) endsSessionByHand.push(entry.name)
}

// ─── Just enough browser for lib/api.ts ──────────────────────────────────────
const store = new Map()
const localStorage = {
  getItem: (k) => store.get(k) ?? null,
  setItem: (k, v) => void store.set(k, String(v)),
  removeItem: (k) => void store.delete(k),
}
globalThis.localStorage = localStorage
let loadedPage = null
globalThis.window = {
  localStorage,
  location: { origin: "http://localhost", pathname: "/", search: "", href: "", replace: (url) => { loadedPage = url } },
}

const server = await createServer({
  root,
  configFile: false,
  logLevel: "error",
  server: { middlewareMode: true },
  resolve: { alias: { "@": path.resolve(root, "src") } },
  optimizeDeps: { noDiscovery: true, include: [] },
})

try {
  const api = await server.ssrLoadModule("/src/lib/api.ts")
  const { queryClient } = await server.ssrLoadModule("/src/lib/queryClient.ts")
  const { getWorkspaceOwnerId, setWorkspaceOwnerId } = await server.ssrLoadModule("/src/lib/workspace.ts")

  const admin = { id: "admin-1", email: "admin@example.com", name: "Admin", role: "SUPER_ADMIN" }
  const customer = { id: "user-1", email: "user@example.com", name: "Customer", role: "USER" }

  /** As if this account had just opened every page of the dashboard. */
  const loadAs = (who, set) => { for (const key of set) queryClient.setQueryData([key, "page"], who) }
  const leftOver = (set) => [...set].filter((key) => queryClient.getQueryData([key, "page"]) !== undefined)

  console.log(`${keys.account.size} dashboard keys, ${keys.admin.size} admin keys`)
  check(keys.account.has("billing-usage-dashboard") && keys.account.size > 20, "the dashboard's query keys were found")
  check(keys.admin.has("admin"), "the admin panel's query keys were found")

  localStorage.setItem("access_token", "admin-token")
  localStorage.setItem("user", JSON.stringify(admin))

  console.log("\nSTART")
  loadAs("admin", keys.account)
  loadAs("admin", keys.admin)
  setWorkspaceOwnerId("team-the-admin-had-open")
  api.startImpersonationSession({ token: "customer-token", targetUser: customer, expiresInSeconds: 900 })
  check(localStorage.getItem("access_token") === "customer-token", "requests go out as the customer")
  check(leftOver(keys.account).length === 0, "none of the admin's own dashboard data is left", leftOver(keys.account).join(", "))
  check(getWorkspaceOwnerId() === null, "the admin's selected team workspace is not sent along")
  // The admin page is still on screen while the dashboard loads. Dropping its
  // data would make it ask again, as the customer, and be refused.
  check(leftOver(keys.admin).length === keys.admin.size, "the admin panel's data is kept")

  console.log("\nSTOP")
  loadAs("customer", keys.account)
  setWorkspaceOwnerId("team-the-customer-is-in")
  check(api.stopImpersonationSession() === true, "the admin session is restored")
  check(localStorage.getItem("access_token") === "admin-token", "requests go out as the admin again")
  check(leftOver(keys.account).length === 0, "none of the customer's data is left", leftOver(keys.account).join(", "))
  check(getWorkspaceOwnerId() === null, "the customer's team workspace is not sent along")

  console.log("\nSTOP WHEN NOT IMPERSONATING")
  loadAs("admin", keys.account)
  check(api.stopImpersonationSession() === false, "reports that there was nothing to stop")
  check(leftOver(keys.account).length === keys.account.size, "leaves the current account's data alone")

  console.log("\nSIGN OUT")
  setWorkspaceOwnerId("some-team")
  api.clearClientSession()
  check(localStorage.getItem("access_token") === null && localStorage.getItem("user") === null, "the session is gone")
  check(leftOver(keys.account).length === 0, "no data is left", leftOver(keys.account).join(", "))
  check(getWorkspaceOwnerId() === null, "no team workspace is left selected")

  console.log("\nACCOUNT DELETED")
  localStorage.setItem("access_token", "deleted-token")
  localStorage.setItem("user", JSON.stringify(customer))
  setWorkspaceOwnerId("some-team")
  api.leaveDeletedAccount?.()
  check(localStorage.getItem("access_token") === null && localStorage.getItem("user") === null, "the session is gone")
  check(getWorkspaceOwnerId() === null, "no team workspace is left selected")
  // The cached data lives in the page, so only loading a new one empties it.
  check(loadedPage === "/", "the homepage is loaded as a new page", `got ${loadedPage}`)

  console.log("\nNO OTHER WAY OUT")
  // AdminLoginPage only undoes its own sign-in, when the account isn't an admin.
  const others = endsSessionByHand.filter((f) => f !== "api.ts" && f !== "AdminLoginPage.tsx")
  check(others.length === 0, "sessions are only ended by the functions checked above", others.join(", "))
} finally {
  await server.close()
}

console.log(`\n${failures === 0 ? "✓ no data crosses between accounts" : `✗ ${failures} problem(s)`}`)
process.exit(failures === 0 ? 0 : 1)
