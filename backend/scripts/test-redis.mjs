// One test run, one Redis process. No TCP listener, persisted keys or shared credentials.
import { spawn } from "node:child_process"
import { mkdtemp, rm } from "node:fs/promises"
import { once } from "node:events"
import { setTimeout as sleep } from "node:timers/promises"
import { Redis } from "ioredis"

const dir = await mkdtemp("/tmp/genxqr-redis-")
const socket = dir + "/redis.sock"
let server, tests, interrupted = false
const running = child => child?.pid && child.exitCode === null && child.signalCode === null
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    interrupted = true
    if (running(tests)) tests.kill("SIGTERM")
  })
}
try {
  server = spawn("redis-server", [
    "--bind", "127.0.0.1", "--port", "0", "--unixsocket", socket, "--unixsocketperm", "700",
    "--dir", dir, "--appendonly", "no", "--save", "", "--databases", "1",
    "--maxmemory", "128mb", "--maxmemory-policy", "noeviction", "--loglevel", "warning",
  ], { env: { PATH: process.env.PATH }, stdio: ["ignore","ignore","inherit"] })
  server.on("error", () => console.error("The test runner requires redis-server on PATH"))
  server.on("exit", () => { if (running(tests)) tests.kill("SIGTERM") })
  let id
  for (let i = 0; i < 100 && running(server) && !interrupted; i++) {
    await sleep(50)
    const probe = new Redis({ path: socket, lazyConnect: true, retryStrategy: () => null })
    probe.on("error", () => {})
    try {
      await probe.connect()
      id = (await probe.info("server")).match(/^run_id:([a-f0-9]{40})/m)?.[1]
      if (id) break
    } catch { /* socket not ready yet */ } finally { probe.disconnect() }
  }
  if (!id || interrupted || !running(server)) throw new Error("Disposable Redis did not start")
  const env = { ...process.env, REDIS_URL: socket, GENXQR_TEST_SOCKET: socket, GENXQR_TEST_ID: id }
  delete env.TEST_REDIS_URL
  tests = spawn(process.execPath, ["node_modules/vitest/vitest.mjs", ...process.argv.slice(2)], { env, stdio: "inherit" })
  const [code] = await once(tests, "exit")
  process.exitCode = interrupted || !running(server) ? 1 : (code ?? 1)
} finally {
  if (running(server)) {
    const stopped = once(server, "exit")
    server.kill("SIGTERM")
    await stopped
  }
  await rm(dir, { recursive: true, force: true })
}
