/**
 * Thin API client. All requests go through here so auth headers,
 * base URL, and error handling are centralised.
 */
import { getAttribution } from "@/lib/attribution"
import { getPendingReferral } from "@/lib/referralLink"
import { setWorkspaceOwnerId, workspaceHeader } from "@/lib/workspace"
import { queryClient } from "@/lib/queryClient"

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? ""

/**
 * Returns the base origin to embed inside QR codes.
 * When VITE_PUBLIC_BASE_URL is set (e.g. "https://192.168.1.15:5173") that value
 * is used so scans work from any device on the local network.  Falls back to
 * window.location.origin for production / default dev usage.
 */
export function getQrBaseUrl(): string {
  return (import.meta.env.VITE_PUBLIC_BASE_URL as string | undefined)?.replace(/\/$/, "") || window.location.origin
}

/**
 * THE URL a code's image encodes. A code on a verified custom domain uses the
 * server's scanUrl (https://qr.brand.com/r/<slug>); otherwise this origin, so
 * VITE_PUBLIC_BASE_URL still works for LAN testing. Never build /r/<slug> elsewhere.
 */
export function scanUrlOf(qr: Pick<QRCode, "slug" | "scanUrl" | "customDomain">): string {
  if (qr.customDomain?.status === "active" && qr.scanUrl) return qr.scanUrl
  return `${getQrBaseUrl()}/r/${qr.slug}`
}

/**
 * /login, coming back here afterwards when "here" is a dashboard page — so a
 * signed-out visitor to e.g. the AI-app consent page (/app/oauth/authorize)
 * returns to it after signing in.
 */
function loginUrl(): string {
  const here = window.location.pathname + window.location.search
  // The dashboard's own guard may already have moved to /login?next=…: keep that.
  if (window.location.pathname === "/login") return here
  return here.startsWith("/app/") ? `/login?next=${encodeURIComponent(here)}` : "/login"
}

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = "ApiError"
    this.status = status
  }
}

const IMPERSONATION_STORAGE_KEY = "impersonation_context"

interface ImpersonationContext {
  adminAccessToken: string
  adminUser: AuthUser
  targetUser: AuthUser
  startedAt: string
  expiresInSeconds: number
}

function getStoredUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem("user")
    return raw ? (JSON.parse(raw) as AuthUser) : null
  } catch {
    return null
  }
}

export function clearClientSession(): void {
  localStorage.removeItem("access_token")
  localStorage.removeItem("user")
  localStorage.removeItem(IMPERSONATION_STORAGE_KEY)
  setWorkspaceOwnerId(null)
  // Cached server data is not per-user — drop it with the session.
  queryClient.clear()
}

/**
 * Leaves a deleted account for the homepage, as a full page load: that empties
 * the cached data, so the next account signed in to on this tab never sees it.
 * Not clearClientSession() + navigate(): Settings is still on screen, would ask
 * for its data again without a session, and that 401 sends people to /login.
 */
export function leaveDeletedAccount(): void {
  localStorage.removeItem("access_token")
  localStorage.removeItem("user")
  setWorkspaceOwnerId(null)
  window.location.replace("/")
}

/**
 * Drops everything the dashboard holds about the account being left: cached
 * server data (query keys are not per-user) and the selected team workspace.
 * Without it an admin saw their own plan and codes on the customer's dashboard.
 *
 * Call it AFTER swapping the access token, so anything still on screen that
 * asks again asks as the new account. The admin panel's own queries stay: its
 * page is still mounted while the dashboard loads, and would ask for its data
 * as the customer and be refused.
 */
function dropAccountData(): void {
  setWorkspaceOwnerId(null)
  queryClient.removeQueries({ predicate: (q) => !String(q.queryKey[0]).startsWith("admin") })
}

export function startImpersonationSession(params: {
  token: string
  targetUser: AuthUser
  expiresInSeconds: number
}): void {
  const adminAccessToken = localStorage.getItem("access_token")
  const adminUser = getStoredUser()

  if (!adminAccessToken || !adminUser) {
    throw new Error("Cannot impersonate without an active admin session")
  }

  const context: ImpersonationContext = {
    adminAccessToken,
    adminUser,
    targetUser: params.targetUser,
    startedAt: new Date().toISOString(),
    expiresInSeconds: params.expiresInSeconds,
  }

  localStorage.setItem(IMPERSONATION_STORAGE_KEY, JSON.stringify(context))
  localStorage.setItem("access_token", params.token)
  localStorage.setItem("user", JSON.stringify(params.targetUser))
  dropAccountData()
}

function getImpersonationContext(): ImpersonationContext | null {
  try {
    const raw = localStorage.getItem(IMPERSONATION_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ImpersonationContext>
    if (
      typeof parsed.adminAccessToken !== "string"
      || typeof parsed.expiresInSeconds !== "number"
      || !parsed.adminUser
      || !parsed.targetUser
    ) {
      return null
    }
    return parsed as ImpersonationContext
  } catch {
    return null
  }
}

export function isImpersonatingSessionActive(): boolean {
  return getImpersonationContext() !== null
}

export function stopImpersonationSession(): boolean {
  const context = getImpersonationContext()
  if (!context) return false
  localStorage.setItem("access_token", context.adminAccessToken)
  localStorage.setItem("user", JSON.stringify(context.adminUser))
  localStorage.removeItem(IMPERSONATION_STORAGE_KEY)
  dropAccountData()
  return true
}

// ─── Silent token refresh ─────────────────────────────────────────────────────
// Deduplicated: if multiple concurrent requests fail with 401, only one refresh
// call is made and all waiters share the result.

let _refreshPromise: Promise<string | null> | null = null

async function silentRefresh(): Promise<string | null> {
  if (_refreshPromise) return _refreshPromise
  _refreshPromise = fetch(`${BASE_URL}/api/auth/refresh`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
  })
    .then(async (r) => {
      if (!r.ok) return null
      const body = (await r.json()) as { data: { accessToken: string } }
      const token = body.data.accessToken
      localStorage.setItem("access_token", token)
      return token
    })
    .catch(() => null)
    .finally(() => { _refreshPromise = null })
  return _refreshPromise
}

async function parseErrorBody(res: Response): Promise<string> {
  const fallback = `Request failed (${res.status})`
  try {
    const body = await res.clone().json() as { message?: string; error?: string; details?: Record<string, string[]> }
    if (body.message) return body.message
    // Check field-level details before the generic `error` string — the
    // backend's Zod validation errors always set error: "Validation failed"
    // alongside details, so checking `error` first meant the specific field
    // message (e.g. "FB Pixel ID must be numeric") was never reachable.
    if (body.details) {
      const first = Object.values(body.details).flat()[0]
      if (first) return first
    }
    if (body.error) return body.error
  } catch { /* ignore parse errors */ }
  return fallback
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    credentials: "include",
    ...init,
    // X-Workspace-Id: the selected team workspace (lib/workspace.ts). Routes
    // that are personal-only (billing, API keys, …) ignore it.
    headers: { "Content-Type": "application/json", ...workspaceHeader(), ...init?.headers },
  })

  // 401 on a protected route: attempt silent token refresh, then retry once.
  // Only hard-redirect to /login if the refresh also fails.
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    if (isImpersonatingSessionActive()) {
      const restored = stopImpersonationSession()
      if (restored) {
        window.location.href = "/admin"
        throw new ApiError(401, "Impersonation session expired. Returned to admin session.")
      }
      clearClientSession()
      window.location.href = loginUrl()
      throw new ApiError(401, "Session expired. Please log in again.")
    }

    const newToken = await silentRefresh()
    if (newToken) {
      const retryRes = await fetch(`${BASE_URL}${path}`, {
        credentials: "include",
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...workspaceHeader(),
          ...(init?.headers as Record<string, string> | undefined),
          Authorization: `Bearer ${newToken}`,
        },
      })
      if (retryRes.ok) return retryRes.json() as Promise<T>
      if (retryRes.status === 401) {
        clearClientSession()
        window.location.href = loginUrl()
        throw new ApiError(401, "Session expired. Please log in again.")
      }
      throw new ApiError(retryRes.status, await parseErrorBody(retryRes))
    }
    // Refresh token also expired — full logout
    clearClientSession()
    window.location.href = loginUrl()
    throw new ApiError(401, "Session expired. Please log in again.")
  }

  if (!res.ok) {
    throw new ApiError(res.status, await parseErrorBody(res))
  }

  return res.json() as Promise<T>
}

// ─── Auth helpers ─────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string
  email: string
  name: string
  role: "USER" | "ADMIN" | "SUPER_ADMIN"
  avatarUrl?: string | null
  /** 10-digit mobile, collected at first checkout. Null until then. */
  phone?: string | null
}

export interface LoginResponse {
  success: boolean
  /** With two-factor on, no session yet: redeem `challenge` with a code (verifyTwoFactor). */
  data: { accessToken: string; user: AuthUser } | { twoFactorRequired: true; challenge: string }
}

export function login(email: string, password: string, turnstileToken?: string) {
  return apiFetch<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, turnstileToken }),
  })
}

/** The second step of a sign-in: an authenticator or recovery code. `next` = where a Google sign-in started. */
export function verifyTwoFactor(challenge: string, code: string) {
  return apiFetch<{ success: boolean; data: { accessToken: string; user: AuthUser; next: string | null } }>("/api/auth/2fa/verify", {
    method: "POST",
    body: JSON.stringify({ challenge, code }),
  })
}

export interface TwoFactorStatus {
  hasPassword: boolean
  enabled: boolean
  enabledAt: string | null
  recoveryCodesLeft: number
}

export function getTwoFactorStatus() {
  return apiFetch<{ success: boolean; data: TwoFactorStatus }>("/api/auth/2fa", { headers: authHeader() })
}

export function startTwoFactorSetup() {
  return apiFetch<{ success: boolean; data: { secret: string; otpauthUrl: string } }>("/api/auth/2fa/setup", { method: "POST", headers: authHeader() })
}

export function enableTwoFactor(code: string) {
  return apiFetch<{ success: boolean; data: { recoveryCodes: string[] } }>("/api/auth/2fa/enable", { method: "POST", headers: authHeader(), body: JSON.stringify({ code }) })
}

export function disableTwoFactor(code: string, password?: string) {
  return apiFetch<{ success: boolean }>("/api/auth/2fa/disable", { method: "POST", headers: authHeader(), body: JSON.stringify({ code, password }) })
}

export function regenerateRecoveryCodes(code: string) {
  return apiFetch<{ success: boolean; data: { recoveryCodes: string[] } }>("/api/auth/2fa/recovery-codes", { method: "POST", headers: authHeader(), body: JSON.stringify({ code }) })
}

export function resendVerificationEmail(email: string) {
  return apiFetch<{ success: boolean; message: string }>("/api/auth/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email }),
  })
}


/**
 * Exchanges a one-time OAuth code (issued by the Google callback) for an access token.
 * Must be called within 60 seconds of the redirect. Single-use.
 */
export async function exchangeOAuthCode(code: string): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/auth/oauth-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ code }),
  })
  if (!res.ok) {
    throw new Error("OAuth code exchange failed")
  }
  const json = await res.json() as { success: boolean; data: { accessToken: string } }
  return json.data.accessToken
}

export function getCurrentUser() {
  const token = localStorage.getItem("access_token") ?? ""
  return apiFetch<{ success: boolean; data: AuthUser }>("/api/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  })
}

/**
 * Updates the profile fields a user owns.
 *
 * Email is not updatable here — it needs re-verification and a uniqueness check,
 * so it is a separate flow. Pass `phone: null` to clear a stored number.
 */
export function updateProfile(input: { name?: string; phone?: string | null }) {
  return apiFetch<{ success: boolean; data: AuthUser; message: string }>("/api/auth/me", {
    method: "PATCH",
    headers: authHeader(),
    body: JSON.stringify(input),
  })
}

/**
 * Rotates the signed-in user's password.
 *
 * The server revokes every refresh token and issues a fresh pair, so the caller
 * MUST store the returned accessToken: the one in localStorage is about to stop
 * refreshing, and keeping it would sign the user out of the tab they just used to
 * change their password.
 */
export async function changePassword(input: { currentPassword: string; newPassword: string }) {
  const res = await apiFetch<{ success: boolean; data: { accessToken: string }; message: string }>(
    "/api/auth/change-password",
    { method: "POST", headers: authHeader(), body: JSON.stringify(input) },
  )
  if (res.data?.accessToken) {
    localStorage.setItem("access_token", res.data.accessToken)
  }
  return res
}

export async function uploadAvatar(file: File): Promise<{ avatarUrl: string }> {
  let token = localStorage.getItem("access_token") ?? ""
  const form = new FormData()
  form.append("avatar", file)

  const doRequest = (bearerToken: string) =>
    fetch(`${BASE_URL}/api/auth/me/avatar`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${bearerToken}` },
      credentials: "include",
      body: form,
    })

  let res = await doRequest(token)

  if (res.status === 401) {
    const newToken = await silentRefresh()
    if (newToken) {
      res = await doRequest(newToken)
    } else {
      clearClientSession()
      window.location.href = loginUrl()
      throw new ApiError(401, "Session expired. Please log in again.")
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string; error?: string }
    throw new ApiError(res.status, body.message ?? body.error ?? "Avatar upload failed")
  }
  const json = await res.json() as { success: boolean; data: { avatarUrl: string } }
  return json.data
}

export async function removeAvatar(): Promise<void> {
  let token = localStorage.getItem("access_token") ?? ""

  const doRequest = (bearerToken: string) =>
    fetch(`${BASE_URL}/api/auth/me/avatar`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${bearerToken}` },
      credentials: "include",
    })

  let res = await doRequest(token)

  if (res.status === 401) {
    const newToken = await silentRefresh()
    if (newToken) {
      res = await doRequest(newToken)
    } else {
      clearClientSession()
      window.location.href = loginUrl()
      throw new ApiError(401, "Session expired. Please log in again.")
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string; error?: string }
    throw new ApiError(res.status, body.message ?? body.error ?? "Failed to remove avatar")
  }
}

export interface RegisterResponse {
  success: boolean
  message: string
  data: { id: string; email: string; name: string }
}

export function register(name: string, email: string, password: string, turnstileToken?: string) {
  return apiFetch<RegisterResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      name, email, password, turnstileToken,
      attribution: getAttribution() ?? undefined,
      // From a referral link (lib/referralLink); the server decides if it counts.
      referralCode: getPendingReferral() ?? undefined,
    }),
  })
}

export interface NotificationPreferences {
  scanMilestoneAlerts: boolean
  weeklyAnalyticsDigest: boolean
  billingReminders: boolean
  productUpdates: boolean
  gettingStartedTips: boolean
}

export interface NotificationPreferencesResponse {
  success: boolean
  data: { notifications: NotificationPreferences }
  message?: string
}

export function getNotificationPreferences() {
  const token = localStorage.getItem("access_token") ?? ""
  return apiFetch<NotificationPreferencesResponse>("/api/auth/preferences", {
    headers: { Authorization: `Bearer ${token}` },
  })
}

export function updateNotificationPreferences(notifications: NotificationPreferences) {
  const token = localStorage.getItem("access_token") ?? ""
  return apiFetch<NotificationPreferencesResponse>("/api/auth/preferences", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ notifications }),
  })
}

export function forgotPassword(email: string) {
  return apiFetch<{ success: boolean; message: string }>("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  })
}

export function resetPassword(token: string, password: string) {
  return apiFetch<{ success: boolean; message: string }>("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  })
}

export function deleteAccount(password?: string) {
  const token = localStorage.getItem("access_token") ?? ""
  return apiFetch<{ success: boolean; message: string }>("/api/auth/me", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
    // OAuth-only accounts send no password; the server requires a fresh-reauth
    // grant instead (finding #4) and answers 403 "reauth_required" without one.
    body: JSON.stringify(password ? { password } : {}),
  })
}

/**
 * Starts a fresh Google re-authentication for account deletion (OAuth-only
 * accounts). Returns the consent URL to navigate to; on return the callback has
 * minted a short-lived delete grant and redirects to /app/settings?reauth=delete.
 */
export function startDeleteReauth() {
  const token = localStorage.getItem("access_token") ?? ""
  return apiFetch<{ success: boolean; data: { url: string } }>("/api/auth/reauth/google", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  })
}

// ─── Notifications ────────────────────────────────────────────────────────────

export type NotificationType = "SYSTEM" | "FEATURE" | "BILLING" | "LIMIT" | "TEAM"

export interface AppNotification {
  id:        string
  type:      NotificationType
  title:     string
  body:      string
  actionUrl: string | null
  isRead:    boolean
  readAt:    string | null
  createdAt: string
}

export interface NotificationList {
  items:  AppNotification[]
  total:  number
  unread: number
}

export function getNotifications(limit = 20, offset = 0) {
  return apiFetch<{ success: boolean; data: NotificationList }>(
    `/api/notifications?limit=${limit}&offset=${offset}`,
    { headers: authHeader() },
  )
}

export function getUnreadNotificationCount() {
  return apiFetch<{ success: boolean; data: { count: number } }>(
    "/api/notifications/unread-count",
    { headers: authHeader() },
  )
}

export function markNotificationRead(id: string) {
  return apiFetch<{ success: boolean; data: AppNotification }>(`/api/notifications/${id}/read`, {
    method: "PATCH",
    headers: authHeader(),
  })
}

export function markAllNotificationsRead() {
  return apiFetch<{ success: boolean; data: { markedRead: number } }>("/api/notifications/read-all", {
    method: "PATCH",
    headers: authHeader(),
  })
}

export function deleteNotification(id: string) {
  return apiFetch<{ success: boolean; message: string }>(`/api/notifications/${id}`, {
    method: "DELETE",
    headers: authHeader(),
  })
}

export function clearReadNotifications() {
  return apiFetch<{ success: boolean; data: { deleted: number } }>("/api/notifications/clear-read", {
    method: "DELETE",
    headers: authHeader(),
  })
}

export function clearAllNotifications() {
  return apiFetch<{ success: boolean; data: { deleted: number } }>("/api/notifications", {
    method: "DELETE",
    headers: authHeader(),
  })
}

export function adminBroadcastNotification(params: {
  segment:   string
  type:      NotificationType
  title:     string
  body:      string
  actionUrl?: string
}) {
  return adminFetch<{ success: boolean; data: { created: number } }>("/admin-api/notifications/broadcast", {
    method: "POST",
    body: JSON.stringify(params),
  })
}

// ─── Admin API ────────────────────────────────────────────────────────────────

export { getTokenRole } from "@/lib/tokenRole"

function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const token = localStorage.getItem("access_token") ?? ""
  return apiFetch<T>(path, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
  })
}

// Admin — Dashboard
export interface AdminRecentSignup {
  id: string; name: string; email: string; createdAt: string
  subscription: { plan: { name: string; displayName: string } } | null
}
export interface AdminMetrics {
  totalUsers: number
  /** Paid plans in force (incl. cancelled at period end). */
  activeSubscriptions: number
  /** Trials that have not ended. */
  trialSubscriptions: number
  totalQRCodes: number
  scansToday: number
  totalScans: number
  mrr: number
  storageGB: number
  recentSignups: AdminRecentSignup[]
}
export const fetchAdminDashboard = () =>
  adminFetch<{ success: boolean; data: AdminMetrics }>("/admin-api/dashboard")

// Admin — System Health (SUPER_ADMIN only)
export interface SystemHealthProbe { status: "up" | "down"; latencyMs: number | null }
export interface SystemHealth {
  overall: "healthy" | "degraded" | "down"
  database: SystemHealthProbe
  redis: SystemHealthProbe
  queue: { status: "up" | "down"; waiting: number; active: number; failed: number; delayed: number }
  process: {
    uptimeSec: number
    memoryMB: { rss: number; heapUsed: number; heapTotal: number }
    nodeVersion: string
    environment: string
  }
  checkedAt: string
}
export const fetchAdminSystemHealth = () =>
  adminFetch<{ success: boolean; data: SystemHealth }>("/admin-api/system-health")

// Admin — Users
export interface AdminUser {
  id: string; name: string; email: string; role: string
  emailVerified: boolean; createdAt: string; lastLoginAt: string | null
  subscription: { status: string; plan: { name: string }; state: SubscriptionState } | null
  _count: { qrCodes: number }
  /** Sign-up country, else last sign-in country; code "ZZ" = unknown. */
  country: { code: string; name: string | null }
}
/** Where a user was located. `ip` is present only for SUPER_ADMIN; countryCode null = not looked up yet, "ZZ" = unknown. */
export interface AdminUserPlace {
  ip?: string | null
  countryCode: string | null; country: string | null; region: string | null; city: string | null
}
export interface AdminUserDetail extends Omit<AdminUser, "country"> {
  avatarUrl: string | null; googleId: string | null; updatedAt: string
  /** Set while two-factor sign-in is on. */
  twoFactorEnabledAt: string | null
  /** Mobile number given at checkout or in Settings (10 digits, India). */
  phone: string | null
  subscription: {
    status: string; trialEndsAt: string | null
    currentPeriodStart: string; currentPeriodEnd: string; cancelAtPeriodEnd: boolean
    codesPauseAt: string | null; lapsedAt: string | null
    plan: { name: string; displayName: string }
    state: SubscriptionState
  } | null
  invoices: { id: string; amount: number; currency: string; status: string; planName: string; createdAt: string }[]
  _count: { qrCodes: number; apiKeys: number }
  /** First-touch attribution; all null when not recorded. */
  signupSource: string | null; signupMedium: string | null; signupCampaign: string | null
  signupContent: string | null; signupTerm: string | null; signupReferrer: string | null
  signupLandingPath: string | null; firstTouchAt: string | null
  location: { signup: AdminUserPlace; lastLogin: AdminUserPlace }
}
export type AdminMeta = { total: number; page: number; limit: number; pages: number }
export type AdminPlanName = "FREE" | "STARTER" | "PRO" | "BUSINESS" | "AGENCY" | "ENTERPRISE"

export const fetchAdminUsers = (page = 1, limit = 20, q = "", country = "") =>
  adminFetch<{ success: boolean; data: AdminUser[]; meta: AdminMeta }>(
    `/admin-api/users?page=${page}&limit=${limit}${q ? `&q=${encodeURIComponent(q)}` : ""}${country ? `&country=${country}` : ""}`,
  )
export const fetchAdminUser = (id: string) =>
  adminFetch<{ success: boolean; data: AdminUserDetail }>(`/admin-api/users/${id}`)
export const updateAdminUser = (id: string, body: { role?: string; name?: string }) =>
  adminFetch<{ success: boolean; data: AdminUser }>(`/admin-api/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  })
export const deleteAdminUser = (id: string) =>
  adminFetch<{ success: boolean; message: string }>(`/admin-api/users/${id}`, { method: "DELETE" })
/** noExpiry: the plan never ends (test/partner accounts, e.g. Zapier's reviewers). */
export const changeAdminUserPlan = (id: string, planName: AdminPlanName, noExpiry = false) =>
  adminFetch<{ success: boolean; data: { userId: string; plan: { name: AdminPlanName; displayName: string } } }>(
    `/admin-api/users/${id}/plan`,
    {
      method: "PATCH",
      body: JSON.stringify({ planName, ...(noExpiry && { noExpiry }) }),
    },
  )

/** A period end set by an admin's "never expires" (backend subscription-state NO_EXPIRY_YEAR). */
export const isNoExpiry = (iso: string | null | undefined): boolean => !!iso && new Date(iso).getUTCFullYear() >= 2099
export const impersonateUser = (id: string) =>
  adminFetch<{ success: boolean; data: { token: string; expiresInSeconds: number } }>(
    `/admin-api/users/${id}/impersonate`,
    { method: "POST" },
  )
export const changeAdminUserPassword = (id: string, password: string) =>
  adminFetch<{ success: boolean; message: string }>(`/admin-api/users/${id}/password`, {
    method: "POST",
    body: JSON.stringify({ password }),
  })
/** Turn off a user's two-factor sign-in (SUPER_ADMIN; lost phone and recovery codes). */
export const resetAdminUserTwoFactor = (id: string) =>
  adminFetch<{ success: boolean; message: string }>(`/admin-api/users/${id}/reset-2fa`, { method: "POST" })
export const verifyAdminUserEmail = (id: string) =>
  adminFetch<{ success: boolean; message: string }>(`/admin-api/users/${id}/verify-email`, {
    method: "POST",
  })

// Admin — QR Codes
export interface AdminQRCode {
  id: string; name: string; slug: string; type: string; category: string
  isActive: boolean; scanCount: number; createdAt: string
  /** Set when an admin force-deactivated it — only an admin can switch it back on. */
  disabledByAdminAt: string | null
  user: { id: string; name: string; email: string } | null
}
export const fetchAdminQRCodes = (page = 1, limit = 20, q = "") =>
  adminFetch<{ success: boolean; data: AdminQRCode[]; meta: AdminMeta }>(
    `/admin-api/qr-codes?page=${page}&limit=${limit}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
  )
export const deactivateAdminQR = (id: string) =>
  adminFetch<{ success: boolean; message: string }>(`/admin-api/qr-codes/${id}/deactivate`, { method: "PATCH" })
export const reactivateAdminQR = (id: string) =>
  adminFetch<{ success: boolean; message: string }>(`/admin-api/qr-codes/${id}/reactivate`, { method: "PATCH" })
export const deleteAdminQR = (id: string) =>
  adminFetch<{ success: boolean; message: string }>(`/admin-api/qr-codes/${id}`, { method: "DELETE" })

// Admin — Analytics
export interface TrendPoint { date: string; count: number }
export interface StaticQRTypeStat { type: string; count: number }
export interface StaticQRStats { series: StaticQRTypeStat[]; total: number; days: number }
export interface RevenueTrendPoint { date: string; amount: number }
export interface PlanBreakdownEntry { planName: string; displayName: string; count: number }

export const fetchAdminSignups = (days = 30) =>
  adminFetch<{ success: boolean; data: TrendPoint[] }>(`/admin-api/analytics/signups?days=${days}`)
export interface SignupSourceRow { key: string; signups: number; paidUsers: number; revenue: number }
export interface SignupSources { days: number; groupBy: "source" | "campaign"; rows: SignupSourceRow[] }
export const fetchAdminSignupSources = (days = 30, groupBy: "source" | "campaign" = "source") =>
  adminFetch<{ success: boolean; data: SignupSources }>(
    `/admin-api/analytics/signup-sources?days=${days}&groupBy=${groupBy}`,
  )
export interface UserCountryRow {
  countryCode: string; country: string | null
  users: number; trialing: number; paidUsers: number; revenue: number
}
export interface UserCityRow { city: string; region: string | null; countryCode: string; country: string | null; users: number }
export interface UserCountries { days: number | "all"; totalUsers: number; rows: UserCountryRow[]; cities: UserCityRow[] }
export const fetchAdminUserCountries = (days: number | "all" = 30) =>
  adminFetch<{ success: boolean; data: UserCountries }>(`/admin-api/analytics/user-countries?days=${days}`)
/** One row per day: `date` plus a count per country code, "OTHER" and "ZZ" (unknown). */
export type SignupsByCountryPoint = { date: string } & Record<string, number | string>
export interface SignupsByCountry { days: number; countries: { code: string; name: string | null }[]; series: SignupsByCountryPoint[] }
export const fetchAdminSignupsByCountry = (days = 30) =>
  adminFetch<{ success: boolean; data: SignupsByCountry }>(`/admin-api/analytics/signups-by-country?days=${days}`)
export const fetchAdminScans = (days = 30) =>
  adminFetch<{ success: boolean; data: TrendPoint[] }>(`/admin-api/analytics/scans?days=${days}`)
export const fetchAdminStaticQRStats = (days = 30) =>
  adminFetch<{ success: boolean; data: StaticQRStats }>(`/admin-api/analytics/static-qr?days=${days}`)
export const fetchAdminRevenueTrend = (days = 90) =>
  adminFetch<{ success: boolean; data: RevenueTrendPoint[] }>(`/admin-api/analytics/revenue-trend?days=${days}`)
export const fetchAdminPlanBreakdown = () =>
  adminFetch<{ success: boolean; data: PlanBreakdownEntry[] }>("/admin-api/analytics/plan-breakdown")


// Admin — Revenue
export interface AdminRevenue {
  mrr: number; arr: number
  /** All-time refunded, in rupees. MRR/ARR above are already net of refunds. */
  refundedTotal: number
  invoices: { id: string; amount: number; refundedAmount: number; currency: string; status: string; planName: string; billingCycle: string; createdAt: string; user: { id: string; name: string; email: string } }[]
}
export const fetchAdminRevenue = (page = 1, limit = 20) =>
  adminFetch<{ success: boolean; data: AdminRevenue; meta: AdminMeta }>(
    `/admin-api/revenue?page=${page}&limit=${limit}`,
  )

// Admin — Storage
export interface AdminStorage {
  totalBytes: number; totalGB: number
  byType: { type: string; count: number; bytes: number }[]
  topQRsByStorage: { qrId: string; bytes: number }[]
}
export const fetchAdminStorage = () =>
  adminFetch<{ success: boolean; data: AdminStorage }>("/admin-api/storage")
export const cleanupOrphans = () =>
  adminFetch<{ success: boolean; data: { deleted: number } }>("/admin-api/storage/cleanup-orphans", { method: "POST" })

// Admin — Audit
export interface AuditEntry {
  id: string
  action: string
  category: string
  entityId: string | null
  entityType: string | null
  metadata: unknown
  /** Absent unless the caller is SUPER_ADMIN (users' IPs are super-admin only). */
  ip?: string | null
  userAgent: string | null
  createdAt: string
  user: { id: string; name: string; email: string } | null
}

export interface AuditFilters {
  q?: string
  category?: string
  userId?: string
  userEmail?: string
  dateFrom?: string
  dateTo?: string
  ip?: string
}

export const fetchAdminAudit = (page = 1, limit = 20, filters: AuditFilters = {}) => {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (filters.q)         params.set("q",         filters.q)
  if (filters.category)  params.set("category",  filters.category)
  if (filters.userId)    params.set("userId",     filters.userId)
  if (filters.userEmail) params.set("userEmail",  filters.userEmail)
  if (filters.dateFrom)  params.set("dateFrom",   filters.dateFrom)
  if (filters.dateTo)    params.set("dateTo",     filters.dateTo)
  if (filters.ip)        params.set("ip",         filters.ip)
  return adminFetch<{ success: boolean; data: AuditEntry[]; meta: AdminMeta }>(
    `/admin-api/audit?${params.toString()}`,
  )
}

// Admin — Subscriptions
/** What a subscription is doing (backend subscription-state.ts) — show this, not the raw status. */
export type SubscriptionStateKey = "trial" | "paid" | "cancelling" | "notice" | "ending" | "free" | "other"
export interface SubscriptionState { key: SubscriptionStateKey; date: string | null; wasTrial: boolean }
export interface AdminSubscription {
  id: string; status: string; trialEndsAt: string | null
  currentPeriodStart: string; currentPeriodEnd: string; cancelAtPeriodEnd: boolean
  codesPauseAt: string | null; lapsedAt: string | null
  state: SubscriptionState
  createdAt: string; updatedAt: string
  plan: { name: string; displayName: string; priceMonthlyINR: number }
  user: { id: string; name: string; email: string }
  lastReminder: { reminderType: string; sentAt: string; status: string } | null
}
export const fetchAdminSubscriptions = (page = 1, limit = 20, state = "", plan = "") =>
  adminFetch<{ success: boolean; data: AdminSubscription[]; meta: AdminMeta }>(
    `/admin-api/subscriptions?page=${page}&limit=${limit}${state ? `&state=${state}` : ""}${plan ? `&plan=${plan}` : ""}`,
  )

export interface SendRemindersResult {
  sent: number; skipped: number; failed: number
  results: { subscriptionId: string; status: string; error?: string }[]
}
export const sendRenewalReminders = (subscriptionIds: string[]) =>
  adminFetch<{ success: boolean } & SendRemindersResult>(
    "/admin-api/subscriptions/send-reminders",
    { method: "POST", body: JSON.stringify({ subscriptionIds }) },
  )

export const sendUserPaymentReminder = (userId: string) =>
  adminFetch<{ success: boolean; message: string }>(
    `/admin-api/users/${userId}/send-reminder`,
    { method: "POST" },
  )

// Admin — Payments
export interface AdminRefund { amountPaise: number; reason: string | null; source: string; createdAt: string }
export interface AdminPayment {
  id: string; amount: number; refundedAmount: number; refundedAt: string | null; currency: string; status: string
  planName: string; billingCycle: string; periodStart: string; periodEnd: string
  createdAt: string; cashfreePaymentId: string | null; cashfreeOrderId: string | null
  user: { id: string; name: string; email: string }
  refunds: AdminRefund[]
}
export const fetchAdminPayments = (page = 1, limit = 20, status = "") =>
  adminFetch<{ success: boolean; data: AdminPayment[]; meta: AdminMeta }>(
    `/admin-api/payments?page=${page}&limit=${limit}${status ? `&status=${status}` : ""}`,
  )
/** Record a refund against an invoice (SUPER_ADMIN). amountPaise = paise to refund. */
export const recordAdminRefund = (invoiceId: string, body: { amountPaise: number; reason: string; revokeAccess: boolean }) =>
  adminFetch<{ success: boolean }>(`/admin-api/payments/${invoiceId}/refund`, { method: "POST", body: JSON.stringify(body) })

// Admin — Abuse
export interface AbuseReport {
  id: string
  reason: string
  url: string | null
  reportedBy: string | null
  isResolved: boolean
  adminNotes: string | null
  resolvedAt: string | null
  resolvedBy: string | null
  createdAt: string
  qrCode: { id: string; name: string; slug: string; isActive: boolean; userId: string | null }
  reporter: { id: string; name: string; email: string } | null
  qrOwner: { id: string; name: string; email: string } | null
  resolvedByUser: { id: string; name: string; email: string } | null
}
export interface BlocklistEntry {
  id: string; type: string; value: string; reason: string | null
  addedBy: string | null; isActive: boolean; createdAt: string
  blockCount: number; isPermanent: boolean
}
export const fetchAbuseReports = (page = 1, limit = 20, resolved?: boolean) =>
  adminFetch<{ success: boolean; data: AbuseReport[]; meta: AdminMeta }>(
    `/admin-api/abuse/reports?page=${page}&limit=${limit}${resolved !== undefined ? `&resolved=${resolved}` : ""}`,
  )
export const resolveAbuseReport = (id: string, adminNotes?: string) =>
  adminFetch<{ success: boolean }>(`/admin-api/abuse/reports/${id}/resolve`, {
    method: "POST", body: JSON.stringify({ adminNotes }),
  })
export const fetchUnresolvedAbuseCount = () =>
  adminFetch<{ success: boolean; meta: AdminMeta }>("/admin-api/abuse/reports?page=1&limit=1&resolved=false")
    .then((r) => r.meta.total)
export const fetchBlocklist = (page = 1, limit = 20, type = "") =>
  adminFetch<{ success: boolean; data: BlocklistEntry[]; meta: AdminMeta }>(
    `/admin-api/abuse/blocklist?page=${page}&limit=${limit}${type ? `&type=${type}` : ""}`,
  )
export const addToBlocklist = (type: string, value: string, reason?: string) =>
  adminFetch<{ success: boolean; data: BlocklistEntry }>("/admin-api/abuse/blocklist", {
    method: "POST", body: JSON.stringify({ type, value, reason }),
  })
export const removeFromBlocklist = (id: string) =>
  adminFetch<{ success: boolean }>(`/admin-api/abuse/blocklist/${id}`, { method: "DELETE" })

// User — Abuse Reports
export type ReportReason = "SPAM" | "PHISHING" | "INAPPROPRIATE" | "COPYRIGHT" | "ILLEGAL" | "OTHER"

export interface MyQRReport {
  id: string
  reason: string
  isResolved: boolean
  adminNotes: string | null
  resolvedAt: string | null
  createdAt: string
  qrCode: { id: string; name: string; slug: string; isActive: boolean }
}

export function submitAbuseReport(payload: { qrSlug?: string; qrId?: string; reason: ReportReason; details?: string }) {
  return apiFetch<{ success: boolean; message: string }>("/api/report", {
    method: "POST",
    headers: { ...authHeader(), "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  })
}

export function getMyQRReports() {
  return apiFetch<{ success: boolean; data: MyQRReport[] }>("/api/report/my-qrs", {
    headers: authHeader(),
  })
}

// Admin — Email Logs
export interface EmailLogEntry {
  id: string; to: string; subject: string; template: string
  status: string; error: string | null; provider: string; sentAt: string
}
export const fetchEmailLogs = (page = 1, limit = 20, status = "", q = "") =>
  adminFetch<{ success: boolean; data: EmailLogEntry[]; meta: AdminMeta }>(
    `/admin-api/email/logs?page=${page}&limit=${limit}${status ? `&status=${status}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
  )
export const sendBroadcast = (subject: string, body: string, segment: string, testEmail?: string, bodyFormat: "text" | "html" = "text") =>
  adminFetch<{ success: boolean; sent: number; total?: number; preview?: boolean }>("/admin-api/email/broadcast", {
    method: "POST", body: JSON.stringify({ subject, body, segment, testEmail, bodyFormat }),
  })

// Admin — Platform Settings
export const fetchPlatformSettings = () =>
  adminFetch<{ success: boolean; data: Record<string, string> }>("/admin-api/settings")
export const updatePlatformSettings = (updates: Record<string, string>) =>
  adminFetch<{ success: boolean; data: Record<string, string> }>("/admin-api/settings", {
    method: "PATCH", body: JSON.stringify(updates),
  })

// Admin — Support Tickets
export interface SupportTicket {
  id: string; subject: string; status: string; priority: string
  /** What the customer picked: "billing" | "technical" | "feature_request" | "other". */
  category: string
  assignedTo: string | null; createdAt: string; updatedAt: string
  resolvedAt: string | null
  user: { id: string; name: string; email: string }
}
export interface SupportTicketDetail extends SupportTicket {
  messages?: AdminTicketMessage[]
  message: string; adminNotes: string | null
}
export const fetchSupportTickets = (page = 1, limit = 20, status = "", priority = "", q = "") =>
  adminFetch<{ success: boolean; data: SupportTicket[]; meta: AdminMeta }>(
    `/admin-api/support/tickets?page=${page}&limit=${limit}${status ? `&status=${status}` : ""}${priority ? `&priority=${priority}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
  )
export interface AdminTicketMessage {
  id: string
  body: string
  isStaff: boolean
  createdAt: string
  /** Present on staff replies so the team can see who answered. */
  author: { name: string } | null
}

export const replyToTicketAsAdmin = (id: string, body: string) =>
  adminFetch<{ success: boolean; data: AdminTicketMessage }>(
    `/admin-api/support/tickets/${id}/messages`,
    { method: "POST", body: JSON.stringify({ body }) },
  )

export const fetchSupportTicket = (id: string) =>
  adminFetch<{ success: boolean; data: SupportTicketDetail }>(`/admin-api/support/tickets/${id}`)
export const updateSupportTicket = (id: string, data: Partial<{ status: string; priority: string; assignedTo: string; adminNotes: string }>) =>
  adminFetch<{ success: boolean; data: SupportTicketDetail }>(`/admin-api/support/tickets/${id}`, {
    method: "PATCH", body: JSON.stringify(data),
  })
/** Returns count of OPEN tickets for the admin sidebar badge */
export const fetchOpenSupportTicketCount = (): Promise<number> =>
  adminFetch<{ success: boolean; data: { count: number } }>("/admin-api/support/tickets/count")
    .then((res) => res.data.count)

// ─── Contact-form messages (admin) ────────────────────────────────────────────
// Messages from the public contact form (no account needed), stored since 17 Nov 2026.

export type ContactMessageStatus = "NEW" | "REPLIED" | "CLOSED"
export interface ContactMessageSummary {
  id: string; name: string; email: string
  /** general | sales | technical | billing */
  category: string
  subject: string; message: string; status: ContactMessageStatus
  repliedAt: string | null; createdAt: string
  _count: { replies: number }
}
export interface ContactReplyEntry { id: string; body: string; createdAt: string; author: { name: string } | null }
export interface ContactMessageDetail extends Omit<ContactMessageSummary, "_count"> {
  adminNotes: string | null; updatedAt: string
  replies: ContactReplyEntry[]
  /** A GenXQR account with the same address, if there is one. */
  account: { id: string; name: string } | null
}
export const fetchContactMessages = (page = 1, limit = 20, status = "", q = "") =>
  adminFetch<{ success: boolean; data: ContactMessageSummary[]; meta: AdminMeta }>(
    `/admin-api/support/contact?page=${page}&limit=${limit}${status ? `&status=${status}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
  )
export const fetchContactMessage = (id: string) =>
  adminFetch<{ success: boolean; data: ContactMessageDetail }>(`/admin-api/support/contact/${id}`)
export const replyToContactMessage = (id: string, body: string) =>
  adminFetch<{ success: boolean; data: ContactReplyEntry }>(`/admin-api/support/contact/${id}/replies`, {
    method: "POST", body: JSON.stringify({ body }),
  })
export const updateContactMessage = (id: string, data: Partial<{ status: ContactMessageStatus; adminNotes: string }>) =>
  adminFetch<{ success: boolean }>(`/admin-api/support/contact/${id}`, { method: "PATCH", body: JSON.stringify(data) })
export const deleteContactMessage = (id: string) =>
  adminFetch<{ success: boolean }>(`/admin-api/support/contact/${id}`, { method: "DELETE" })
/** NEW contact messages, added to the Support badge in the admin sidebar. */
export const fetchNewContactMessageCount = (): Promise<number> =>
  adminFetch<{ success: boolean; data: { count: number } }>("/admin-api/support/contact/count")
    .then((res) => res.data.count)

// ─── Job Postings ─────────────────────────────────────────────────────────────

export type JobStatus = "OPEN" | "PAUSED" | "FILLED" | "CLOSED"

export interface JobPosting {
  id:          string
  title:       string
  department:  string | null
  location:    string | null
  type:        string
  description: string
  status:      JobStatus
  postedAt:    string
  updatedAt:   string
}

export interface CreateJobInput {
  title:       string
  department?: string
  location?:   string
  type:        string
  description: string
  status?:     JobStatus
}

/** Public: fetch only OPEN jobs for the careers page */
export const fetchPublicJobs = () =>
  apiFetch<{ success: boolean; data: JobPosting[] }>("/api/careers/jobs")

/** Admin: fetch ALL jobs regardless of status */
export const fetchAdminJobs = () =>
  adminFetch<{ success: boolean; data: JobPosting[] }>("/admin-api/careers/jobs")

/** Admin: create a new job posting */
export const createJob = (data: CreateJobInput) =>
  adminFetch<{ success: boolean; data: JobPosting }>("/admin-api/careers/jobs", {
    method: "POST", body: JSON.stringify(data),
  })

/** Admin: update a job posting (any field including status) */
export const updateJob = (id: string, data: Partial<CreateJobInput>) =>
  adminFetch<{ success: boolean; data: JobPosting }>(`/admin-api/careers/jobs/${id}`, {
    method: "PATCH", body: JSON.stringify(data),
  })

/** Admin: permanently delete a job posting */
export const deleteJob = (id: string) =>
  adminFetch<{ success: boolean }>(`/admin-api/careers/jobs/${id}`, { method: "DELETE" })

// ─── Job Applications ─────────────────────────────────────────────────────────

export type ApplicationStatus = "NEW" | "REVIEWING" | "SHORTLISTED" | "REJECTED" | "HIRED"

export interface JobApplication {
  id:          string
  jobTitle:    string
  name:        string
  email:       string
  phone:       string | null
  linkedin:    string | null
  experience:  string | null
  cvFilename:  string
  coverLetter: string
  status:      ApplicationStatus
  notes:       string | null
  createdAt:   string
  job:         { id: string; title: string; status: string } | null
}

export interface ApplicationsResponse {
  success: boolean
  data:    JobApplication[]
  meta:    { total: number; page: number; limit: number; pages: number }
}

export const fetchAdminApplications = (page = 1, status = "", q = "") =>
  adminFetch<ApplicationsResponse>(
    `/admin-api/careers/applications?page=${page}&limit=20${status ? `&status=${status}` : ""}${q ? `&q=${encodeURIComponent(q)}` : ""}`,
  )

export const updateApplication = (id: string, data: { status?: ApplicationStatus; notes?: string }) =>
  adminFetch<{ success: boolean; data: JobApplication }>(`/admin-api/careers/applications/${id}`, {
    method: "PATCH", body: JSON.stringify(data),
  })

export const deleteApplication = (id: string) =>
  adminFetch<{ success: boolean }>(`/admin-api/careers/applications/${id}`, { method: "DELETE" })

/** Count of NEW (unreviewed) applications — drives sidebar + tab badge */
export const fetchNewApplicationCount = (): Promise<number> =>
  adminFetch<{ success: boolean; data: { count: number } }>("/admin-api/careers/applications/count")
    .then((r) => r.data.count)

/**
 * Returns the URL to download the CV for a given application.
 * The admin must be authenticated — the browser sends the session cookie automatically
 * when navigating to this URL, so we just use window.open() / an <a> href.
 */
export const getCvDownloadUrl = (applicationId: string): string =>
  `/admin-api/careers/applications/${applicationId}/cv`

// ─── QR Types ─────────────────────────────────────────────────────────────────

export interface QRFile {
  id: string
  fileType: string
  fileName: string
  fileUrl: string
  mimeType: string
  sizeBytes: number
  uploadedAt: string
}

export interface QRDesign {
  primaryColor: string
  secondaryColor: string
  backgroundColor: string
  dotStyle: string
  cornerSquareStyle: string
  cornerDotStyle: string
  gradientEnabled: boolean
  gradientType: string | null
  gradientColor1: string | null
  gradientColor2: string | null
  logoUrl: string | null
  logoSize: number
  logoMargin: number
  hideBackgroundDots: boolean
  frameStyle: string | null
  frameText: string | null
  frameColor: string | null
  /** Text per field of a library frame (see lib/frames); null when none edited. */
  frameFields: Partial<Record<string, string>> | null
  foregroundColor: string
}

export interface QRCode {
  id: string
  name: string
  type: string
  category: string
  slug: string
  tags: string[]
  isActive: boolean
  scanCount: number
  isPasswordProtected: boolean
  activeFrom: string | null
  activeUntil: string | null
  scanLimit: number | null
  fallbackUrl: string | null
  abTestEnabled: boolean
  abTestSplitPct: number
  fbPixelId: string | null
  gaId: string | null
  gtmId: string | null
  linkedinPartnerId?: string | null
  tiktokPixelId?: string | null
  createdAt: string
  updatedAt: string
  lastScannedAt: string | null
  /** The account's own domain this code prints with; null = genxqr.com. */
  customDomainId?: string | null
  customDomain?: { hostname: string; status: string } | null
  /** Where the code is printed (Places). */
  placeId?: string | null
  place?: PlaceSummary | null
  /** The folder it is filed in (Folders). */
  folderId?: string | null
  folder?: { id: string; name: string } | null
  /** Server-built scan URL (custom domain when verified). Use scanUrlOf(). */
  scanUrl?: string
  content: { data: Record<string, unknown> } | null
  design: QRDesign | null
  files: QRFile[]
}

export interface ListQRsResponse {
  success: boolean
  data: QRCode[]
  pagination: {
    total: number
    page: number
    limit: number
    totalPages: number
    hasNext: boolean
    hasPrev: boolean
  }
}

export interface UploadedFileInfo {
  tempUrl: string
  fileName: string
  mimeType: string
  sizeBytes: number
  fileType: string
}

export interface CreateQRPayload {
  name: string
  type: string
  category: "DYNAMIC" | "STATIC"
  /** Omit on create for the account default; null = genxqr.com. */
  customDomainId?: string | null
  /** The place it is printed for; null = none. */
  placeId?: string | null
  /** The folder it is filed in; null = none. */
  folderId?: string | null
  content: { data: Record<string, unknown> }
  design?: {
    primaryColor?: string
    backgroundColor?: string
    dotStyle?: string
    cornerSquareStyle?: string
    cornerDotStyle?: string
    frameStyle?: string
    frameText?: string
    /**
     * Must be `frameColor` — that is the field name in the Prisma model and in
     * createQRSchema. This was previously declared as `frameBgColor`, which
     * meant the payload matched the (wrong) type, compiled cleanly, and was
     * then silently stripped by Zod as an unknown key. The colour never
     * persisted and the reader fell back to a default.
     */
    frameColor?: string
    /** Library frames only: edited text per field id ("cta", "brand"…). */
    frameFields?: Partial<Record<string, string>> | null
    logoUrl?: string
    logoSize?: number
  }
  tags?: string[]
  uploadedFiles?: UploadedFileInfo[]
  isPasswordProtected?: boolean
  password?: string
  settings?: {
    activeFrom?: string | null
    activeUntil?: string | null
    scanLimit?: number | null
    fallbackUrl?: string | null
    password?: string
    fbPixelId?: string | null
    gaId?: string | null
    gtmId?: string | null
    linkedinPartnerId?: string | null
    tiktokPixelId?: string | null
  }
}

// ─── QR helpers ───────────────────────────────────────────────────────────────

function authHeader(): Record<string, string> {
  const token = localStorage.getItem("access_token") ?? ""
  // Also used for raw fetch() calls (uploads, downloads), so it carries the
  // workspace header too.
  return { Authorization: `Bearer ${token}`, ...workspaceHeader() }
}

export function createQR(payload: CreateQRPayload) {
  return apiFetch<{ success: boolean; data: QRCode }>("/api/qr", {
    method: "POST",
    headers: authHeader(),
    body: JSON.stringify(payload),
  })
}

export function listQRs(params?: { page?: number; limit?: number; search?: string; placeId?: string; folderId?: string; status?: "active" | "inactive" }) {
  const query = new URLSearchParams()
  if (params?.page != null) query.set("page", String(params.page))
  if (params?.limit != null) query.set("limit", String(params.limit))
  if (params?.search) query.set("search", params.search)
  if (params?.placeId) query.set("placeId", params.placeId)
  if (params?.status) query.set("status", params.status)
  if (params?.folderId) query.set("folderId", params.folderId)
  const qs = query.toString() ? `?${query.toString()}` : ""
  return apiFetch<ListQRsResponse>(`/api/qr${qs}`, { headers: authHeader() })
}

export function getQR(id: string) {
  return apiFetch<{ success: boolean; data: QRCode }>(`/api/qr/${id}`, {
    headers: authHeader(),
  })
}

/**
 * Download the QR code as an SVG file.
 * Fetches the SVG bytes from the server and triggers a browser file download.
 */
export async function downloadQRSvg(id: string, name: string): Promise<void> {
  const token = localStorage.getItem("access_token")
  const res = await fetch(`/api/qr/${id}/download?format=svg`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) throw new Error("Download failed")
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${name.replace(/[^a-z0-9_-]/gi, "_").slice(0, 64) || "qr"}.svg`
  a.click()
  URL.revokeObjectURL(url)
}

export function updateQR(id: string, payload: Partial<CreateQRPayload>) {
  return apiFetch<{ success: boolean; data: QRCode }>(`/api/qr/${id}`, {
    method: "PUT",
    headers: authHeader(),
    body: JSON.stringify(payload),
  })
}

export function deleteQR(id: string) {
  return apiFetch<{ success: boolean; message: string }>(`/api/qr/${id}`, {
    method: "DELETE",
    headers: authHeader(),
  })
}

export function toggleQR(id: string) {
  return apiFetch<{ success: boolean; data: { isActive: boolean } }>(`/api/qr/${id}/toggle`, {
    method: "PATCH",
    headers: authHeader(),
  })
}

export function duplicateQR(id: string) {
  return apiFetch<{ success: boolean; data: QRCode }>(`/api/qr/${id}/duplicate`, {
    method: "POST",
    headers: authHeader(),
  })
}

export async function uploadFile(
  file: File,
  type: "pdf" | "video" | "mp3" | "image"
): Promise<UploadedFileInfo> {
  const formData = new FormData()
  formData.append("file", file)
  const res = await fetch(`${BASE_URL}/api/upload/${type}`, {
    method: "POST",
    credentials: "include",
    // No Content-Type — let the browser set multipart/form-data with boundary
    headers: authHeader(),
    body: formData,
  })
  if (!res.ok) {
    let message = `Upload failed (${res.status})`
    try {
      const body = await res.clone().json() as { message?: string; error?: string }
      if (body.message) message = body.message
      else if (body.error) message = body.error
    } catch { /* ignore parse errors */ }
    throw new ApiError(res.status, message)
  }
  const json = await res.json() as { success: boolean; data: UploadedFileInfo }
  return json.data
}

// ─── Public QR (no auth, for landing pages) ───────────────────────────────────

export interface PublicQRFile {
  id: string
  fileType: string
  fileName: string
  fileUrl: string
  mimeType: string
}

export interface PublicQRData {
  id: string
  type: string
  name: string
  slug: string
  isActive: boolean
  content: Record<string, unknown>
  design: Record<string, unknown>
  files: PublicQRFile[]
  /** Whose name this page carries. Optional so an older cached response renders. */
  branding?: ResolvedBranding
  /** Set (with isActive false, and no content) when the code cannot be served now. */
  unavailableReason?: "deactivated" | "expired" | "limit" | "blocked"
}

/**
 * Whose branding a scanner-facing page shows.
 *
 * There is no "none" mode on purpose. These pages ask a stranger to trust them —
 * the password gate asks for a secret — and an unattributed page asking for a
 * password is what Search Console classified as deceptive. White-label moves the
 * identity from GenXQR to the customer; it never removes it. An account with
 * whiteLabel but no brand name configured resolves to "genxqr".
 *
 * The plan name is never sent: these endpoints are public, so returning the tier
 * would leak what a customer pays to anyone holding a slug from a printed poster.
 */
export interface ResolvedBranding {
  mode: "genxqr" | "custom"
  name: string | null
  logoUrl: string | null
  /** The owner's logo for the top of the scan landing page (any paid plan), whatever the mode. */
  pageLogoUrl?: string | null
}

export const GENXQR_BRANDING: ResolvedBranding = { mode: "genxqr", name: null, logoUrl: null, pageLogoUrl: null }

/**
 * Branding for the pages that must not receive QR content — the password gate
 * and the expired notice. Always resolves; never rejects on an unknown slug.
 */
export async function getPublicBranding(slug: string): Promise<ResolvedBranding> {
  try {
    const res = await apiFetch<{ success: boolean; data: ResolvedBranding }>(
      `/api/public/branding/${slug}`,
    )
    return res.data ?? GENXQR_BRANDING
  } catch {
    // A branding lookup must never stop someone reaching the content they
    // scanned for.
    return GENXQR_BRANDING
  }
}

export interface BrandingSettings {
  brandName: string | null
  brandLogoUrl: string | null
  /** Whether the plan lets the brand NAME replace GenXQR's (white-label, Business+). */
  whiteLabelEnabled: boolean
  /** Whether the plan shows the logo at the top of scan pages (any paid plan). */
  scanPageLogoEnabled: boolean
}

export function getBrandingSettings() {
  return apiFetch<{ success: boolean; data: BrandingSettings }>("/api/branding", {
    headers: authHeader(),
  })
}

export function updateBrandingSettings(input: { brandName?: string | null; brandLogoUrl?: string | null }) {
  return apiFetch<{ success: boolean; data: BrandingSettings; message: string }>("/api/branding", {
    method: "PATCH",
    headers: authHeader(),
    body: JSON.stringify(input),
  })
}

/** `access`: the short-lived token a correct QR password hands over (/l/<slug>?access=…). */
/** The scan page's .ics for an EVENT code (opens in Apple Calendar / Outlook). */
export function eventCalendarUrl(slug: string, access?: string | null): string {
  return `${import.meta.env.VITE_API_URL ?? ""}/api/public/qr/${slug}/calendar.ics${access ? `?access=${encodeURIComponent(access)}` : ""}`
}

/** An answer to a FORM code's form, from its scan page. */
export function submitFormResponse(slug: string, answers: Record<string, string>, access?: string | null, turnstileToken?: string) {
  const qs = access ? `?access=${encodeURIComponent(access)}` : ""
  return apiFetch<{ success: boolean }>(`/api/public/qr/${slug}/responses${qs}`, {
    method: "POST",
    body: JSON.stringify({ answers, turnstileToken }),
  })
}

export interface FormResponseRow {
  id: string
  data: Array<{ id: string; label: string; value: string }>
  createdAt: string
}

export function getFormResponses(qrId: string, page = 1) {
  return apiFetch<{ success: boolean; data: FormResponseRow[]; pagination: { page: number; total: number; totalPages: number } }>(
    `/api/qr/${qrId}/responses?page=${page}`, { headers: authHeader() },
  )
}

export function deleteFormResponse(qrId: string, responseId: string) {
  return apiFetch<{ success: boolean }>(`/api/qr/${qrId}/responses/${responseId}`, { method: "DELETE", headers: authHeader() })
}

/** Downloads every response as CSV. */
export async function downloadFormResponsesCsv(qrId: string, name: string): Promise<void> {
  const res = await fetch(`${import.meta.env.VITE_API_URL ?? ""}/api/qr/${qrId}/responses/csv`, { headers: authHeader(), credentials: "include" })
  if (!res.ok) throw new Error("Could not download the responses.")
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement("a")
  a.href = url
  a.download = `${name.replace(/[^a-z0-9_-]/gi, "_")}-responses.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function getPublicQR(slug: string, access?: string | null) {
  const qs = access ? `?access=${encodeURIComponent(access)}` : ""
  return apiFetch<{ success: boolean; data: PublicQRData }>(`/api/public/qr/${slug}${qs}`)
}

export interface PublicChangelogEntry {
  version: string
  date: string
  title: string
  items: string[]
  icon?: string
}

export interface PublicCareerRole {
  title: string
  type: string
  desc: string
}

export interface PublicSiteContentResponse {
  success: boolean
  data: {
    changelog: PublicChangelogEntry[]
    careers: PublicCareerRole[]
  }
}

export function fetchPublicSiteContent() {
  return apiFetch<PublicSiteContentResponse>("/api/public/site-content")
}

export function verifyQRPassword(slug: string, password: string) {
  return apiFetch<{ success: boolean; data: { destination: string } }>(`/r/${slug}/password`, {
    method: "POST",
    body: JSON.stringify({ password }),
  })
}

// ─── Analytics ────────────────────────────────────────────────────────────────

export interface ScanTimelinePoint { date: string; count: number }
export interface GeoBreakdown { country: string; countryCode: string | null; count: number }
export interface DeviceBreakdown { deviceType: string; count: number }
export interface OSBreakdown { os: string; count: number }
export interface BrowserBreakdown { browser: string; count: number }
export interface LocationBreakdown {
  city: string
  region: string | null
  country: string | null
  countryCode: string | null
  count: number
}
export interface RecentScan {
  id: string
  scannedAt: string
  ip: string
  country: string | null
  countryCode: string | null
  city: string | null
  region: string | null
  deviceType: string
  os: string | null
  browser: string | null
  referrer: string | null
}

/** Subject values the public contact form may send; mirrors the server enum. */
export type ContactCategory = "general" | "sales" | "technical" | "billing"

export interface ContactMessage {
  firstName: string
  lastName: string
  email: string
  category: ContactCategory
  message: string
  /** Honeypot — must stay empty. Bots that fill every field give themselves away. */
  company?: string
}

/**
 * Public contact form. No auth: anyone browsing the marketing site can use it,
 * which is why the server rate-limits it per IP.
 */
export function sendContactMessage(body: ContactMessage, turnstileToken?: string) {
  return apiFetch<{ success: boolean }>("/api/support/contact", {
    method: "POST",
    body: JSON.stringify({ ...body, turnstileToken }),
  })
}

export interface QRAnalytics {
  /** Every scan, repeats from the same device included. */
  totalScans: number
  /** One per device per dedup window — the old "scans" figure. */
  uniqueScans: number
  scansToday: number
  scansThisWeek: number
  scansThisMonth: number
  timeline: ScanTimelinePoint[]
  byDevice: DeviceBreakdown[]
  byOS: OSBreakdown[]
  byBrowser: BrowserBreakdown[]
  byCountry: GeoBreakdown[]
  byCity: LocationBreakdown[]
  recentScans: RecentScan[]
}

export function getQRAnalytics(qrId: string, days = 30) {
  return apiFetch<{ success: boolean; data: QRAnalytics }>(
    `/api/analytics/${qrId}?days=${days}`,
    { headers: authHeader() },
  )
}

export interface GlobalAnalytics {
  /** Every scan, repeats from the same device included. */
  totalScans: number
  /** One per device per dedup window — the old "scans" figure. */
  uniqueScans: number
  scansToday: number
  scansThisWeek: number
  scansThisMonth: number
  totalQRs: number
  activeQRs: number
  timeline: ScanTimelinePoint[]
  byDevice: DeviceBreakdown[]
  byOS: OSBreakdown[]
  byBrowser: BrowserBreakdown[]
  byCountry: GeoBreakdown[]
  /** With a place filter: scans at that place per code, all time. */
  topQRs: Array<{ id: string; name: string; type: string; scanCount: number; isActive: boolean }>
  /** Places by scans in the period (no place filter only). */
  byPlace: Array<PlaceSummary & { count: number }>
  /** The place these figures are for, when filtered. */
  place: PlaceSummary | null
}

export function getGlobalAnalytics(days = 30, placeId?: string) {
  return apiFetch<{ success: boolean; data: GlobalAnalytics }>(
    `/api/analytics/global?days=${days}${placeId ? `&placeId=${encodeURIComponent(placeId)}` : ""}`,
    { headers: authHeader() },
  )
}

export interface ScanLogEntry extends RecentScan {
  isUnique: boolean
  placeName: string | null
}

/** One page of a code's scans, newest first; from/to are instants (ISO). */
export function getScanLog(qrId: string, params: { page: number; limit?: number; from?: string; to?: string }) {
  const q = new URLSearchParams({ page: String(params.page), limit: String(params.limit ?? 25) })
  if (params.from) q.set("from", params.from)
  if (params.to) q.set("to", params.to)
  return apiFetch<{ success: boolean; data: ScanLogEntry[]; pagination: { total: number; page: number; limit: number; totalPages: number } }>(
    `/api/analytics/${qrId}/scans?${q.toString()}`,
    { headers: authHeader() },
  )
}

// ─── Places ───────────────────────────────────────────────────────────────────

/** What a code carries about its place. */
export interface PlaceSummary {
  id: string
  name: string
  /** The account's own location ID, e.g. a store code. */
  code: string | null
  city: string | null
}

export interface Place extends PlaceSummary {
  address: string | null
  lat: number | null
  lng: number | null
  createdAt: string
  updatedAt: string
}

export interface PlaceWithStats extends Place {
  codeCount: number
  totalScans: number
  /** Scans in the `days` asked for. */
  scansInRange: number
}

export interface PlaceInput {
  name: string
  code?: string | null
  address?: string | null
  city?: string | null
  lat?: number | null
  lng?: number | null
}

export function getPlaces(days = 30) {
  return apiFetch<{ success: boolean; data: PlaceWithStats[] }>(`/api/places?days=${days}`, { headers: authHeader() })
}

export function createPlace(body: PlaceInput) {
  return apiFetch<{ success: boolean; data: Place }>("/api/places", { method: "POST", headers: authHeader(), body: JSON.stringify(body) })
}

export function updatePlace(id: string, body: Partial<PlaceInput>) {
  return apiFetch<{ success: boolean; data: Place }>(`/api/places/${id}`, { method: "PATCH", headers: authHeader(), body: JSON.stringify(body) })
}

export function deletePlace(id: string) {
  return apiFetch<{ success: boolean }>(`/api/places/${id}`, { method: "DELETE", headers: authHeader() })
}

/** Put codes at a place or take them off it; returns the ids that changed. */
export function setPlaceCodes(id: string, body: { add?: string[]; remove?: string[] }) {
  return apiFetch<{ success: boolean; data: { added: string[]; removed: string[] } }>(`/api/places/${id}/codes`, {
    method: "PUT",
    headers: authHeader(),
    body: JSON.stringify(body),
  })
}

// ─── AI apps (OAuth for the MCP server) ──────────────────────────────────────

export function getOAuthRequest(id: string) {
  return apiFetch<{ success: boolean; data: { clientName: string; redirectHost: string; onThisDevice: boolean; impersonates: string | null; planAllows: boolean } }>(`/api/oauth/requests/${id}`, { headers: authHeader() })
}

/** Approve or decline; returns where to send the browser (back to the app). */
export function answerOAuthRequest(id: string, approve: boolean) {
  return apiFetch<{ success: boolean; data: { redirect: string } }>(`/api/oauth/requests/${id}`, { method: "POST", headers: authHeader(), body: JSON.stringify({ approve }) })
}

export interface OAuthConnection {
  clientId: string
  name: string
  connectedAt: string
  lastUsedAt: string | null
}

export function getOAuthConnections() {
  return apiFetch<{ success: boolean; data: OAuthConnection[] }>("/api/oauth/connections", { headers: authHeader() })
}

export function revokeOAuthConnection(clientId: string) {
  return apiFetch<{ success: boolean }>(`/api/oauth/connections/${encodeURIComponent(clientId)}`, { method: "DELETE", headers: authHeader() })
}

// ─── Design templates ─────────────────────────────────────────────────────────

/** A saved QR design: the same fields a code's design takes. */
export interface DesignTemplate {
  id: string
  name: string
  design: {
    primaryColor?: string; backgroundColor?: string; secondaryColor?: string
    dotStyle?: string; cornerSquareStyle?: string
    frameStyle?: string | null; frameText?: string | null; frameColor?: string | null
    frameFields?: Record<string, string> | null
    logoUrl?: string | null; logoSize?: number
  }
  createdAt: string
  updatedAt: string
}

export function getDesignTemplates() {
  return apiFetch<{ success: boolean; data: DesignTemplate[] }>("/api/design-templates", { headers: authHeader() })
}

export function createDesignTemplate(name: string, design: DesignTemplate["design"]) {
  return apiFetch<{ success: boolean; data: DesignTemplate }>("/api/design-templates", { method: "POST", headers: authHeader(), body: JSON.stringify({ name, design }) })
}

export function deleteDesignTemplate(id: string) {
  return apiFetch<{ success: boolean }>(`/api/design-templates/${id}`, { method: "DELETE", headers: authHeader() })
}

// ─── Folders ──────────────────────────────────────────────────────────────────

export interface Folder {
  id: string
  name: string
  codeCount: number
  createdAt: string
  updatedAt: string
}

export function getFolders() {
  return apiFetch<{ success: boolean; data: Folder[] }>("/api/folders", { headers: authHeader() })
}

export function createFolder(name: string) {
  return apiFetch<{ success: boolean; data: Folder }>("/api/folders", { method: "POST", headers: authHeader(), body: JSON.stringify({ name }) })
}

export function renameFolder(id: string, name: string) {
  return apiFetch<{ success: boolean; data: Folder }>(`/api/folders/${id}`, { method: "PATCH", headers: authHeader(), body: JSON.stringify({ name }) })
}

/** The folder goes; its codes stay, in no folder. */
export function deleteFolder(id: string) {
  return apiFetch<{ success: boolean }>(`/api/folders/${id}`, { method: "DELETE", headers: authHeader() })
}

/** File codes in a folder, or take them out (null). Returns the ids that moved. */
export function moveToFolder(ids: string[], folderId: string | null) {
  return apiFetch<{ success: boolean; data: { moved: string[] } }>("/api/folders/move", {
    method: "POST",
    headers: authHeader(),
    body: JSON.stringify({ ids, folderId }),
  })
}

/** One active copy of a code per place. Places past the plan's QR limit come back in `failed`. */
export function copyQRToPlaces(id: string, placeIds: string[]) {
  return apiFetch<{ success: boolean; data: { created: QRCode[]; failed: Array<{ placeId: string; placeName: string; error: string }> } }>(
    `/api/qr/${id}/copy-to-places`,
    { method: "POST", headers: authHeader(), body: JSON.stringify({ placeIds }) },
  )
}

/**
 * Downloads scan data as a CSV file and triggers a browser download.
 */
export async function downloadScanCSV(qrId: string, qrName: string): Promise<void> {
  const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? ""
  const token = localStorage.getItem("access_token") ?? ""
  const res = await fetch(`${BASE_URL}/api/analytics/${qrId}/csv`, {
    credentials: "include",
    // authHeader carries the workspace too: without it a team member's export 404'd.
    headers: { ...authHeader(), Authorization: `Bearer ${token}` },
  })
  if (!res.ok) throw new Error(`CSV export failed (${res.status})`)
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${qrName.replace(/[^a-zA-Z0-9_-]/g, "_")}_scans.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// ─── Smart Routing ────────────────────────────────────────────────────────────

export interface SmartRoutingRule {
  id: string
  qrId: string
  priority: number
  conditionType: "device" | "time" | "geo" | "language"
  conditionValue: Record<string, unknown>
  targetUrl: string
  isActive: boolean
  createdAt: string
}

export interface SmartRoutePayload {
  conditionType: "device" | "time" | "geo" | "language"
  conditionValue: Record<string, unknown>
  targetUrl: string
  priority: number
  isActive?: boolean
}

export function getSmartRoutes(qrId: string) {
  return apiFetch<{ success: boolean; data: SmartRoutingRule[] }>(
    `/api/qr/${qrId}/smart-routes`,
    { headers: authHeader() },
  )
}

export function createSmartRoute(qrId: string, payload: SmartRoutePayload) {
  return apiFetch<{ success: boolean; data: SmartRoutingRule }>(
    `/api/qr/${qrId}/smart-routes`,
    { method: "POST", headers: { ...authHeader(), "Content-Type": "application/json" }, body: JSON.stringify(payload) },
  )
}

export function updateSmartRoute(qrId: string, ruleId: string, payload: SmartRoutePayload) {
  return apiFetch<{ success: boolean; data: SmartRoutingRule }>(
    `/api/qr/${qrId}/smart-routes/${ruleId}`,
    { method: "PUT", headers: { ...authHeader(), "Content-Type": "application/json" }, body: JSON.stringify(payload) },
  )
}

export function deleteSmartRoute(qrId: string, ruleId: string) {
  return apiFetch<{ success: boolean }>(
    `/api/qr/${qrId}/smart-routes/${ruleId}`,
    { method: "DELETE", headers: authHeader() },
  )
}

// ─── A/B Testing ─────────────────────────────────────────────────────────────

export interface ABVariant {
  id: string
  qrId: string
  name: string
  targetUrl: string
  splitPct: number
  scanCount: number
  createdAt: string
}

export interface ABVariantPayload {
  name: string
  targetUrl: string
  splitPct: number
}

export function getABVariants(qrId: string) {
  return apiFetch<{ success: boolean; data: ABVariant[] }>(
    `/api/qr/${qrId}/ab-variants`,
    { headers: authHeader() },
  )
}

export function createABVariant(qrId: string, payload: ABVariantPayload) {
  return apiFetch<{ success: boolean; data: ABVariant }>(
    `/api/qr/${qrId}/ab-variants`,
    { method: "POST", headers: { ...authHeader(), "Content-Type": "application/json" }, body: JSON.stringify(payload) },
  )
}

export function updateABVariant(qrId: string, variantId: string, payload: ABVariantPayload) {
  return apiFetch<{ success: boolean; data: ABVariant }>(
    `/api/qr/${qrId}/ab-variants/${variantId}`,
    { method: "PUT", headers: { ...authHeader(), "Content-Type": "application/json" }, body: JSON.stringify(payload) },
  )
}

export function deleteABVariant(qrId: string, variantId: string) {
  return apiFetch<{ success: boolean }>(
    `/api/qr/${qrId}/ab-variants/${variantId}`,
    { method: "DELETE", headers: authHeader() },
  )
}

export function patchABTestSettings(qrId: string, abTestEnabled: boolean, abTestSplitPct: number) {
  return apiFetch<{ success: boolean; data: { id: string; abTestEnabled: boolean; abTestSplitPct: number } }>(
    `/api/qr/${qrId}/ab-test`,
    {
      method: "PATCH",
      headers: { ...authHeader(), "Content-Type": "application/json" },
      body: JSON.stringify({ abTestEnabled, abTestSplitPct }),
    },
  )
}

// ─── Pixel / Tracking ─────────────────────────────────────────────────────────

export interface PixelSettings {
  fbPixelId?: string | null
  gaId?: string | null
  gtmId?: string | null
  linkedinPartnerId?: string | null
  tiktokPixelId?: string | null
}

export function updatePixelSettings(qrId: string, pixels: PixelSettings) {
  return apiFetch<{ success: boolean }>(
    `/api/qr/${qrId}`,
    {
      method: "PUT",
      headers: { ...authHeader(), "Content-Type": "application/json" },
      body: JSON.stringify({ settings: pixels }),
    },
  )
}

// ─── Billing ──────────────────────────────────────────────────────────────────

export type PlanName = "FREE" | "STARTER" | "PRO" | "BUSINESS" | "AGENCY" | "ENTERPRISE"
export type SubscriptionStatus = "ACTIVE" | "CANCELLED" | "PAST_DUE" | "TRIALING" | "PAUSED"

export interface PlanLimits {
  dynamicQRLimit: number
  scanLimitPerMonth: number
  fileStorageGB: number
  teamSeatsLimit: number
  apiCallsLimit: number
  bulkGeneration: boolean
  apiAccess: boolean
  customDomains: boolean
  whiteLabel: boolean
  prioritySupport: boolean
  abTesting: boolean
  smartRouting: boolean
  qrExpiry: boolean
  premiumFrames: boolean
  scanPageLogo: boolean
  /** The team activity log + export (Pro+). Security history is on every plan. */
  activityLog: boolean
  /** Single sign-on with Google Workspace / Microsoft Entra ID (Business+). */
  sso: boolean
  /** Export QR images + codes.csv to Google Drive (Business+). */
  driveExport: boolean
  /** How many clients the account can manage (Agency 15, Enterprise 50). */
  agencyClientsLimit: number
}

export interface Plan {
  id: string
  name: PlanName
  displayName: string
  priceMonthlyINR: number
  priceYearlyINR: number
  priceMonthlyUSD: number
  priceYearlyUSD: number
  dynamicQRLimit: number
  scanLimit: number
  fileStorageGB: number
  teamSeatsLimit: number
  apiCallsLimit: number
  features: Record<string, unknown>
  limits: PlanLimits
}

export interface SubscriptionInfo {
  planName: PlanName
  limits: PlanLimits
  isTrialing: boolean
  trialEndsAt: string | null
  subscriptionStatus: SubscriptionStatus
  /** Dynamic codes switched off because the plan lapsed; payment resumes them. */
  pausedCodes: number
  /** One-time notice deadline for accounts already lapsed at launch; null otherwise. */
  codesPauseAt: string | null
  subscription: {
    id: string
    status: SubscriptionStatus
    planId: string
    planName: PlanName
    planDisplayName: string
    trialEndsAt: string | null
    currentPeriodStart: string
    currentPeriodEnd: string
    cancelAtPeriodEnd: boolean
  }
}

export interface Invoice {
  id: string
  cashfreePaymentId: string | null
  cashfreeOrderId: string | null
  amount: number // paise
  currency: string
  status: string
  planName: PlanName
  billingCycle: string
  periodStart: string
  periodEnd: string
  createdAt: string
}

export interface BillingUsage {
  planName: PlanName
  qrCodes: { used: number; limit: number }
  /** resetsAt: when the enforced monthly scan count resets (plan-anchored). */
  scans: { used: number; limit: number; resetsAt?: string }
  storageGB: { used: number; limit: number }
  apiCalls: { used: number; limit: number }
}

/**
 * What the backend returns to start a Cashfree checkout. The amount is priced
 * server-side and echoed here for display only — it is never sent back.
 */
/** A coupon left nothing to pay: the plan was granted, there is no payment step. */
export interface FreeCheckout {
  free: true
  orderId: string
  planName: PlanName
  billingCycle: "monthly" | "yearly"
  amount: 0
  currency: "INR"
}

export type CheckoutResult = CheckoutSession | FreeCheckout

export interface CheckoutSession {
  free?: false
  paymentSessionId: string   // handed to the Cashfree JS SDK
  orderId: string            // our order id; used to verify on return
  mode: "sandbox" | "production"
  amount: number             // rupees
  currency: string
  planName: PlanName
  billingCycle: "monthly" | "yearly"
}

/** Result of asking the backend to confirm an order after checkout. */
export interface VerifyPaymentResult {
  success: boolean
  status: "activated" | "already_processed" | "not_paid"
  orderStatus?: string
  error?: string
}

export function getPlans() {
  return apiFetch<{ success: boolean; data: Plan[] }>("/api/billing/plans")
}

export function getSubscription() {
  return apiFetch<{ success: boolean; data: SubscriptionInfo }>("/api/billing/subscription", {
    headers: authHeader(),
  })
}

/**
 * For public pages: the signed-in visitor's subscription, or null when signed
 * out, the session can't be renewed, or anything fails. Unlike apiFetch it never
 * clears the session or redirects to /login, which would throw a visitor off a
 * public page because an old token was left in this browser.
 */
export async function getSubscriptionQuietly(): Promise<SubscriptionInfo | null> {
  const get = (token: string) =>
    fetch(`${BASE_URL}/api/billing/subscription`, {
      credentials: "include",
      headers: { Authorization: `Bearer ${token}` },
    })
  try {
    const token = localStorage.getItem("access_token")
    if (!token) return null
    let res = await get(token)
    if (res.status === 401) {
      const fresh = await silentRefresh()
      if (!fresh) return null
      res = await get(fresh)
    }
    if (!res.ok) return null
    const body = (await res.json()) as { data?: SubscriptionInfo }
    return body.data ?? null
  } catch {
    return null
  }
}

export function getBillingUsage() {
  return apiFetch<{ success: boolean; data: BillingUsage }>("/api/billing/usage", {
    headers: authHeader(),
  })
}

export function getInvoices() {
  return apiFetch<{ success: boolean; data: Invoice[] }>("/api/billing/invoices", {
    headers: authHeader(),
  })
}

export async function downloadInvoice(invoiceId: string, invoiceNumber: string): Promise<void> {
  const token = localStorage.getItem("access_token") ?? ""
  const res = await fetch(`/api/billing/invoices/${invoiceId}/download`, {
    headers: { Authorization: `Bearer ${token}` },
    credentials: "include",
  })
  if (!res.ok) {
    // Surface the server's own message. It distinguishes cases the user needs to
    // tell apart — notably a 503 meaning "the PDF renderer is down, your payment
    // is fine" versus a generic failure, which "please try again" actively
    // misrepresents since retrying will not help.
    let message = "Failed to download invoice"
    try {
      const body = (await res.clone().json()) as { error?: string }
      if (body?.error) message = body.error
    } catch {
      // Non-JSON body (e.g. an nginx error page) — keep the default.
    }
    throw new ApiError(res.status, message)
  }
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${invoiceNumber}.pdf`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function createPaymentOrder(
  planName: PlanName,
  billingCycle: "monthly" | "yearly",
  phone?: string,
  couponCode?: string,
) {
  return apiFetch<{ success: boolean; data: CheckoutResult }>("/api/billing/create-order", {
    method: "POST",
    headers: authHeader(),
    // Only the code travels. The server prices it — sending an amount here would
    // be ignored, and relying on one would be a bug waiting to happen.
    body: JSON.stringify({
      planName,
      billingCycle,
      ...(phone ? { phone } : {}),
      ...(couponCode ? { couponCode } : {}),
    }),
  })
}

/**
 * Asks the backend to confirm a Cashfree order after the browser returns from
 * checkout. Only the order id is sent — the backend re-reads the order from
 * Cashfree, so nothing here can assert that a payment succeeded.
 *
 * This is for fast feedback only. Cashfree's webhook activates the subscription
 * independently, so a user who closes the tab still gets what they paid for.
 */
export function verifyPayment(orderId: string) {
  return apiFetch<VerifyPaymentResult>("/api/billing/verify-payment", {
    method: "POST",
    headers: authHeader(),
    body: JSON.stringify({ orderId }),
  })
}

// ─── Coupons ──────────────────────────────────────────────────────────────────

/** What a coupon is worth for a specific plan and cycle. All amounts in paise. */
/** The full checkout total from the server (POST /api/billing/quote). */
export interface CheckoutPricing {
  listPaise: number
  coupon: CouponQuote | null
  creditAvailablePaise: number
  creditAppliedPaise: number
  finalPaise: number
  isFree: boolean
}

export function getCheckoutQuote(body: { planName: PlanName; billingCycle: "monthly" | "yearly"; couponCode?: string }) {
  return apiFetch<{ success: boolean; data: CheckoutPricing; couponError?: string }>("/api/billing/quote", {
    method: "POST",
    headers: authHeader(),
    body: JSON.stringify(body),
  })
}

/** GenXQR credit (referral rewards), in paise. */
export interface CreditBalance {
  availablePaise: number
  pendingPaise: number
  nextAvailableAt: string | null
}

export function getCreditBalance() {
  return apiFetch<{ success: boolean; data: CreditBalance }>("/api/billing/credit", { headers: authHeader() })
}

export type ReferralStatus = "signed_up" | "pending" | "credited" | "cancelled"

export interface ReferralSummary {
  code: string
  rewardPercent: number
  holdDays: number
  balance: CreditBalance
  referrals: Array<{ id: string; friend: string; joinedAt: string; status: ReferralStatus; rewardPaise: number | null; availableAt: string | null }>
  referredBy: { status: ReferralStatus; rewardPaise: number | null; availableAt: string | null } | null
  history: Array<{ id: string; amountPaise: number; kind: "REFERRAL_REWARD" | "REDEMPTION" | "ADJUSTMENT"; availableAt: string; voidedAt: string | null; note: string | null; createdAt: string }>
}

export function getReferralSummary() {
  return apiFetch<{ success: boolean; data: ReferralSummary }>("/api/referrals/me", { headers: authHeader() })
}

export interface AdminReferral {
  id: string
  createdAt: string
  status: ReferralStatus
  qualifyingOrderId: string | null
  qualifyingAmountPaise: number | null
  rewardPaise: number | null
  qualifiedAt: string | null
  availableAt: string | null
  cancelledAt: string | null
  cancelReason: string | null
  referrer: { id: string; email: string; name: string }
  /** Null when the friend has since deleted their account. */
  referee: { id: string; email: string; name: string } | null
}

export function fetchAdminReferrals(status?: ReferralStatus) {
  return adminFetch<{ success: boolean; data: AdminReferral[] }>(`/admin-api/referrals${status ? `?status=${status}` : ""}`)
}

export function cancelAdminReferral(id: string, reason: string) {
  return adminFetch<{ success: boolean; message: string }>(`/admin-api/referrals/${id}/cancel`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  })
}

export interface CouponQuote {
  code: string
  couponId: string
  originalPaise: number
  discountPaise: number
  /** 0 when the coupon leaves nothing to pay. */
  finalPaise: number
  /** True when the plan is granted without a payment. */
  isFree: boolean
}

/**
 * Prices a coupon for preview.
 *
 * Resolves to `{ success: false, error }` for an ordinary rejection (unknown,
 * expired, already used) — that is a normal outcome, not an exception. It only
 * throws on a transport or server fault.
 *
 * The figure returned here comes from the same server-side function that prices
 * the real order, so what is previewed is what is charged.
 */
export function validateCoupon(input: {
  code: string
  planName: PlanName
  billingCycle: "monthly" | "yearly"
}) {
  return apiFetch<{ success: boolean; data?: CouponQuote; error?: string }>(
    "/api/billing/validate-coupon",
    { method: "POST", headers: authHeader(), body: JSON.stringify(input) },
  )
}

// ─── Admin: coupons ───────────────────────────────────────────────────────────

export type CouponDiscountType = "PERCENTAGE" | "FIXED"

export interface AdminCoupon {
  id: string
  code: string
  description: string | null
  discountType: CouponDiscountType
  /** Whole percent for PERCENTAGE; paise for FIXED. */
  discountValue: number
  maxDiscountPaise: number | null
  minOrderPaise: number | null
  applicablePlans: PlanName[]
  applicableCycles: string[]
  maxRedemptions: number | null
  maxRedemptionsPerUser: number
  redemptionCount: number
  validFrom: string | null
  validUntil: string | null
  isActive: boolean
  createdAt: string
  /** Worked example so percentage and fixed codes can be compared at a glance. */
  examplePaiseOffProMonthly: number
  _count?: { redemptions: number }
}

/** Field set accepted by create and update. Amounts in paise. */
export interface AdminCouponInput {
  code: string
  description?: string | null
  discountType: CouponDiscountType
  discountValue: number
  maxDiscountPaise?: number | null
  minOrderPaise?: number | null
  applicablePlans?: PlanName[]
  applicableCycles?: string[]
  maxRedemptions?: number | null
  maxRedemptionsPerUser?: number
  validFrom?: string | null
  validUntil?: string | null
  isActive?: boolean
}

export const fetchAdminCoupons = (includeInactive = true) =>
  adminFetch<{ success: boolean; data: AdminCoupon[] }>(
    `/admin-api/coupons?includeInactive=${includeInactive}`,
  )

export const createAdminCoupon = (input: AdminCouponInput) =>
  adminFetch<{ success: boolean; data: AdminCoupon }>("/admin-api/coupons", {
    method: "POST",
    body: JSON.stringify(input),
  })

export const updateAdminCoupon = (id: string, input: AdminCouponInput) =>
  adminFetch<{ success: boolean; data: AdminCoupon }>(`/admin-api/coupons/${id}`, {
    method: "PUT",
    body: JSON.stringify(input),
  })

export const deleteAdminCoupon = (id: string) =>
  adminFetch<{ success: boolean; message: string }>(`/admin-api/coupons/${id}`, {
    method: "DELETE",
  })

export function cancelSubscription() {
  return apiFetch<{ success: boolean; message: string }>("/api/billing/cancel", {
    method: "POST",
    headers: authHeader(),
  })
}

export function downgradeSubscription(planName: PlanName) {
  return apiFetch<{ success: boolean; message: string }>("/api/billing/downgrade", {
    method: "POST",
    headers: authHeader(),
    body: JSON.stringify({ planName }),
  })
}

// ─── Team ────────────────────────────────────────────────────────────────────

export type TeamRole = "admin" | "editor" | "viewer"

export interface TeamMember {
  id: string
  name: string
  email: string
  role: TeamRole
  joined: string
  lastActive: string | null
  /** Beyond the plan's seats (e.g. after a downgrade): kept on the team, no access until a seat frees up. */
  suspended?: boolean
}

export interface TeamPendingInvite {
  id: string
  email: string
  role: TeamRole
  invitedAt: string
  lastSentAt: string
  resendCount: number
}

export interface TeamOverview {
  members: TeamMember[]
  pendingInvites: TeamPendingInvite[]
  /** null for Editors/Viewers, who are not shown the roster. */
  seats: {
    used: number
    limit: number
  } | null
  /** True for Editors/Viewers: members and invites are withheld by the server. */
  restricted: boolean
  teamName: string
  ownerName: string
  /** Owner of the team shown (the selected workspace's owner). */
  ownerId: string
  /** The caller's role in it; "owner" in your own workspace. */
  myRole: "owner" | TeamRole
}

/** Server-side role in a workspace (backend workspace.service.ts). */
export type WorkspaceRole = "OWNER" | "ADMIN" | "EDITOR" | "VIEWER"

export interface WorkspaceSummary {
  ownerId: string
  name: string
  ownerName: string
  role: WorkspaceRole
  /** False when the owner's plan no longer includes team seats (or, for a client, no longer covers it). */
  available: boolean
  /** personal · a team you belong to · a client of an agency you work in */
  kind?: "personal" | "team" | "client"
  /** For a client: the agency's account id. */
  agencyId?: string
}

export interface TeamInvitePreview {
  owner: {
    name: string
    email: string
  }
  invite: {
    email: string
    role: TeamRole
    invitedAt: string
  }
}

export function getTeamOverview() {
  return apiFetch<{ success: boolean; data: TeamOverview }>("/api/team", {
    headers: authHeader(),
  })
}

export function sendTeamInvite(email: string, role: TeamRole) {
  return apiFetch<{ success: boolean; message: string; data: TeamPendingInvite }>("/api/team/invites", {
    method: "POST",
    headers: authHeader(),
    body: JSON.stringify({ email, role }),
  })
}

export function resendTeamInvite(inviteId: string) {
  return apiFetch<{ success: boolean; message: string; data: TeamPendingInvite }>(`/api/team/invites/${inviteId}/resend`, {
    method: "POST",
    headers: authHeader(),
  })
}

export function cancelTeamInvite(inviteId: string) {
  return apiFetch<{ success: boolean; message: string }>(`/api/team/invites/${inviteId}`, {
    method: "DELETE",
    headers: authHeader(),
  })
}

export function getTeamInvitePreview(token: string) {
  return apiFetch<{ success: boolean; data: TeamInvitePreview }>(`/api/team/invites/token/${encodeURIComponent(token)}`)
}

export function acceptTeamInvite(token: string) {
  return apiFetch<{ success: boolean; message: string; data: { owner: { id: string; name: string; email: string }; role: TeamRole } }>(
    `/api/team/invites/token/${encodeURIComponent(token)}/accept`,
    {
      method: "POST",
      headers: authHeader(),
    },
  )
}

/** Workspaces the user can switch to — personal first. (This route ignores the workspace header.) */
export function listWorkspaces() {
  return apiFetch<{ success: boolean; data: WorkspaceSummary[] }>("/api/team/workspaces", {
    headers: authHeader(),
  })
}

export function changeTeamMemberRole(userId: string, role: TeamRole) {
  return apiFetch<{ success: boolean; data: { userId: string; role: TeamRole } }>(`/api/team/members/${userId}/role`, {
    method: "PATCH",
    headers: authHeader(),
    body: JSON.stringify({ role }),
  })
}

/** Leave another owner's team. */
export function leaveTeam(ownerId: string) {
  return apiFetch<{ success: boolean; message: string }>(`/api/team/memberships/${ownerId}`, {
    method: "DELETE",
    headers: authHeader(),
  })
}

export function removeTeamMember(userId: string) {
  return apiFetch<{ success: boolean; message: string }>(`/api/team/members/${userId}`, {
    method: "DELETE",
    headers: authHeader(),
  })
}


// ─── API Keys ─────────────────────────────────────────────────────────────────

export interface ApiKeyRecord {
  id: string
  name: string
  prefix: string
  lastUsedAt: string | null
  callCount: number
  isActive: boolean
  expiresAt: string | null
  createdAt: string
  /** Only present on initial creation response */
  rawKey?: string
}

export function listApiKeys() {
  return apiFetch<{ success: boolean; data: ApiKeyRecord[] }>("/api/apikeys", {
    headers: authHeader(),
  })
}

export function createApiKey(name: string, expiresInDays?: number) {
  return apiFetch<{ success: boolean; data: ApiKeyRecord }>("/api/apikeys", {
    method: "POST",
    headers: authHeader(),
    body: JSON.stringify({ name, expiresInDays }),
  })
}

export function revokeApiKey(id: string) {
  return apiFetch<{ success: boolean; message: string }>(`/api/apikeys/${id}/revoke`, {
    method: "PATCH",
    headers: authHeader(),
  })
}

export function deleteApiKey(id: string) {
  return apiFetch<{ success: boolean; message: string }>(`/api/apikeys/${id}`, {
    method: "DELETE",
    headers: authHeader(),
  })
}

// ─── Webhooks ─────────────────────────────────────────────────────────────────

export interface WebhookRecord {
  id: string
  name: string
  url: string
  events: string[]
  isActive: boolean
  createdAt: string
  deliveryCount: number
}

export interface WebhookDelivery {
  id: string
  event: string
  statusCode: number | null
  success: boolean
  attemptedAt: string
  responseBody: string | null
}

export function listWebhooks() {
  return apiFetch<{ success: boolean; data: WebhookRecord[] }>("/api/webhooks", {
    headers: authHeader(),
  })
}

export function getWebhookSecret(id: string) {
  return apiFetch<{ success: boolean; data: { secret: string } }>(`/api/webhooks/${id}/secret`, {
    headers: authHeader(),
  })
}

export function getWebhookEvents() {
  return apiFetch<{ success: boolean; data: string[] }>("/api/webhooks/events", {
    headers: authHeader(),
  })
}

export function createWebhook(name: string, url: string, events: string[]) {
  return apiFetch<{ success: boolean; data: WebhookRecord & { secret: string } }>("/api/webhooks", {
    method: "POST",
    headers: authHeader(),
    body: JSON.stringify({ name, url, events }),
  })
}

export function updateWebhook(id: string, patch: { name?: string; url?: string; events?: string[]; isActive?: boolean }) {
  return apiFetch<{ success: boolean; data: WebhookRecord }>(`/api/webhooks/${id}`, {
    method: "PATCH",
    headers: authHeader(),
    body: JSON.stringify(patch),
  })
}

export function deleteWebhook(id: string) {
  return apiFetch<{ success: boolean; message: string }>(`/api/webhooks/${id}`, {
    method: "DELETE",
    headers: authHeader(),
  })
}

export function testWebhook(id: string) {
  return apiFetch<{ success: boolean; data: { success: boolean; statusCode: number | null } }>(`/api/webhooks/${id}/test`, {
    method: "POST",
    headers: authHeader(),
  })
}

export function getWebhookDeliveries(id: string) {
  return apiFetch<{ success: boolean; data: WebhookDelivery[] }>(`/api/webhooks/${id}/deliveries`, {
    headers: authHeader(),
  })
}

// ─── Bulk Generation ──────────────────────────────────────────────────────────

export interface BulkResult {
  row: number
  name: string
  url: string
  status: "created" | "error"
  qrId?: string
  slug?: string
  error?: string
}

export interface BulkUploadResponse {
  results: BulkResult[]
  summary: { total: number; created: number; failed: number }
}

export function getBulkTemplate(): string {
  const base = (import.meta.env.VITE_API_URL as string | undefined) ?? ""
  return `${base}/api/bulk/template`
}

export async function uploadBulkCSV(file: File): Promise<{ success: boolean; data: BulkUploadResponse }> {
  const base = (import.meta.env.VITE_API_URL as string | undefined) ?? ""
  const form = new FormData()
  form.append("file", file)
  let token = localStorage.getItem("access_token") ?? ""
  let res = await fetch(`${base}/api/bulk/csv`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    credentials: "include",
    body: form,
  })

  if (res.status === 401) {
    const refreshed = await silentRefresh()
    if (refreshed) {
      token = refreshed
      res = await fetch(`${base}/api/bulk/csv`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
        body: form,
      })
    }
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string; error?: string }
    throw new ApiError(res.status, body.message ?? body.error ?? "Bulk upload failed")
  }
  return res.json()
}

export async function downloadBulkZip(results: BulkResult[]): Promise<void> {
  const base = (import.meta.env.VITE_API_URL as string | undefined) ?? ""
  let token = localStorage.getItem("access_token") ?? ""
  let res = await fetch(`${base}/api/bulk/download`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    credentials: "include",
    body: JSON.stringify({ results }),
  })

  if (res.status === 401) {
    const refreshed = await silentRefresh()
    if (refreshed) {
      token = refreshed
      res = await fetch(`${base}/api/bulk/download`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        credentials: "include",
        body: JSON.stringify({ results }),
      })
    }
  }

  if (!res.ok) throw new ApiError(res.status, "ZIP download failed")
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = "GenXQR_bulk.zip"
  a.click()
  URL.revokeObjectURL(url)
}

// ─── Google Drive ─────────────────────────────────────────────────────────────

export function getDriveStatus() {
  return apiFetch<{ success: boolean; data: { connected: boolean; folderId: string | null } }>("/api/gdrive/status", {
    headers: authHeader(),
  })
}

export function getDriveAuthUrl() {
  return apiFetch<{ success: boolean; data: { url: string } }>("/api/gdrive/auth-url", {
    headers: authHeader(),
  })
}

export function disconnectDrive() {
  return apiFetch<{ success: boolean; message: string }>("/api/gdrive/disconnect", {
    method: "POST",
    headers: authHeader(),
  })
}

export type DriveExportFormat = "png" | "svg" | "pdf"
export interface DriveExportSession {
  exportId: string
  folderUrl: string
  files: Array<{ qrId: string; fileName: string }>
}

/** Starts a Drive export of the caller's OWN codes (Business+): folder + codes.csv. Personal, no workspace header. */
export async function startDriveExport(qrIds: string[], format: DriveExportFormat) {
  const res = await apiFetch<{ success: boolean; data: DriveExportSession }>("/api/gdrive/export/start", {
    method: "POST",
    headers: authHeader(),
    body: JSON.stringify({ qrIds, format }),
  })
  return res.data
}

/** Sends one code's image into its export's folder (lib/driveExport.ts). */
export async function uploadDriveExportFile(exportId: string, qrId: string, file: Blob): Promise<void> {
  const send = (token: string) => {
    const form = new FormData()
    form.append("file", file, "qr")
    return fetch(`${BASE_URL}/api/gdrive/export/${encodeURIComponent(exportId)}/files/${encodeURIComponent(qrId)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      credentials: "include",
      body: form,
    })
  }
  let res = await send(localStorage.getItem("access_token") ?? "")
  if (res.status === 401) {
    const fresh = await silentRefresh()
    if (!fresh) throw new ApiError(401, "Session expired. Please log in again.")
    res = await send(fresh)
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({})) as { message?: string; error?: string }
    throw new ApiError(res.status, body.message ?? body.error ?? "Upload to Drive failed")
  }
}

// ─── User Support Tickets ─────────────────────────────────────────────────────

export type SupportTicketCategory = "billing" | "technical" | "feature_request" | "other"

export interface MyTicket {
  id: string
  subject: string
  /** What the customer wrote. Selected for them, unlike the internal adminNotes. */
  message: string
  category: string
  status: string
  priority: string
  resolvedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateTicketInput {
  subject: string
  message: string
  category: SupportTicketCategory
}

export function createSupportTicket(input: CreateTicketInput) {
  return apiFetch<{ success: boolean; message: string; data: MyTicket & { shortId: string } }>(
    "/api/support/tickets",
    {
      method: "POST",
      headers: authHeader(),
      body: JSON.stringify(input),
    },
  )
}

/** One entry in a support conversation, as the customer sees it. */
export interface TicketMessage {
  id: string
  body: string
  /** True for a support reply. The staff member's identity is not exposed. */
  isStaff: boolean
  createdAt: string
}

export interface MyTicketThread {
  id: string
  subject: string
  status: string
  category: string
  priority: string
  resolvedAt: string | null
  createdAt: string
  messages: TicketMessage[]
}

export function getMyTicket(id: string) {
  return apiFetch<{ success: boolean; data: MyTicketThread }>(
    `/api/support/tickets/${id}`,
    { headers: authHeader() },
  )
}

export function replyToTicket(id: string, body: string) {
  return apiFetch<{ success: boolean; data: TicketMessage }>(
    `/api/support/tickets/${id}/messages`,
    { method: "POST", headers: authHeader(), body: JSON.stringify({ body }) },
  )
}

/**
 * Reopens a resolved ticket. Deliberately separate from replying: a reply must not
 * silently pull finished work back into the queue. CLOSED is terminal and the
 * server refuses it.
 */
export function reopenTicket(id: string) {
  return apiFetch<{ success: boolean; data: { id: string; status: string; resolvedAt: string | null } }>(
    `/api/support/tickets/${id}/reopen`,
    { method: "POST", headers: authHeader() },
  )
}

export function listMyTickets(page = 1, limit = 10) {
  return apiFetch<{ success: boolean; data: MyTicket[]; meta: { total: number; page: number; limit: number; pages: number } }>(
    `/api/support/tickets?page=${page}&limit=${limit}`,
    { headers: authHeader() },
  )
}







// ─── Custom domains ────────────────────────────────────────────────────────────

export interface CustomDomain {
  id: string
  hostname: string
  /** unverified (the TXT record proving ownership isn't in DNS yet) · pending (waiting for DNS / HTTPS) · active · failed */
  status: "unverified" | "pending" | "active" | "failed"
  /** The TXT record that proves ownership, while the domain is unverified. */
  dns?: { name: string; value: string } | null
  sslStatus: string | null
  verificationErrors: string[] | null
  isDefault: boolean
  createdAt: string
  activatedAt: string | null
  lastCheckedAt: string | null
  codeCount: number
}

export interface CustomDomainList {
  domains: CustomDomain[]
  /** How many the plan allows (0 = not on this plan). */
  limit: number
  /** The hostname customers CNAME to. */
  target: string | null
  /** False until the platform's domain provider is configured. */
  available: boolean
}

export const getCustomDomains = () =>
  apiFetch<{ success: boolean; data: CustomDomainList }>("/api/domains", { headers: authHeader() })
export const addCustomDomain = (hostname: string) =>
  apiFetch<{ success: boolean; data: CustomDomain }>("/api/domains", { method: "POST", headers: authHeader(), body: JSON.stringify({ hostname }) })
export const checkCustomDomain = (id: string) =>
  apiFetch<{ success: boolean; data: CustomDomain }>(`/api/domains/${id}/check`, { method: "POST", headers: authHeader() })
export const setDefaultCustomDomain = (id: string | null) =>
  apiFetch<{ success: boolean }>("/api/domains/default", { method: "PUT", headers: authHeader(), body: JSON.stringify({ id }) })
export const removeCustomDomain = (id: string) =>
  apiFetch<{ success: boolean; data: { codesMoved: number } }>(`/api/domains/${id}`, { method: "DELETE", headers: authHeader() })

// ─── Activity log ──────────────────────────────────────────────────────────────

/** security: your own sign-ins and credentials (every plan) · team: the workspace's changes (Pro+, owner/admin) */
export type ActivityScope = "security" | "team"

export type ActivityActor =
  | { kind: "user"; id: string; name: string | null; email: string }
  /** GenXQR staff acting on your account at your request */
  | { kind: "support" }
  | { kind: "deleted" }

export interface ActivityEntry {
  id: string
  createdAt: string
  action: string
  category: string
  actor: ActivityActor
  entityType: string | null
  entityId: string | null
  metadata: Record<string, unknown> | null
  /** Masked (203.0.113.x) */
  ip: string
  /** "Chrome on macOS" */
  device: string | null
}

export interface ActivityFilters {
  category?: string
  actorId?: string
  /** ISO timestamps */
  from?: string
  to?: string
}

function activityQuery(filters: ActivityFilters, extra: Record<string, string | number> = {}): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries({ ...filters, ...extra })) if (v !== undefined && v !== "") q.set(k, String(v))
  const s = q.toString()
  return s ? `?${s}` : ""
}

export const getActivity = (scope: ActivityScope, filters: ActivityFilters, page = 1, limit = 50) =>
  apiFetch<{ success: boolean; data: { items: ActivityEntry[]; total: number; page: number; limit: number } }>(
    `/api/activity/${scope}${activityQuery(filters, { page, limit })}`,
    { headers: authHeader() },
  )

export const getActivityActors = () =>
  apiFetch<{ success: boolean; data: { id: string; name: string | null; email: string }[] }>("/api/activity/team/actors", { headers: authHeader() })

/** Downloads up to 10,000 matching entries as CSV. */
export async function downloadActivityCsv(scope: ActivityScope, filters: ActivityFilters): Promise<void> {
  const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) ?? ""
  const res = await fetch(`${BASE_URL}/api/activity/${scope}/export${activityQuery(filters)}`, {
    credentials: "include",
    headers: authHeader(),
  })
  if (!res.ok) throw new Error(`Export failed (${res.status})`)
  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `genxqr-${scope === "team" ? "activity-log" : "security-history"}-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// ─── Single sign-on ────────────────────────────────────────────────────────────

export type SsoProvider = "google" | "microsoft"

export interface SsoConnection {
  domain: string
  provider: SsoProvider
  verified: boolean
  /** Microsoft: the company's directory has been linked. */
  tenantLinked: boolean
  defaultRole: "EDITOR" | "VIEWER"
  enforced: boolean
  /** People at the domain can sign in with it now. */
  ready: boolean
  dns: { type: "TXT"; name: string; value: string }
}

export interface SsoSettings {
  /** The plan includes SSO. */
  available: boolean
  /** Which providers this server is set up for. */
  providers: Record<SsoProvider, boolean>
  connection: SsoConnection | null
}

export const getSsoSettings = () =>
  apiFetch<{ success: boolean; data: SsoSettings }>("/api/sso", { headers: authHeader() })
export const saveSsoConnection = (input: { domain: string; provider: SsoProvider; defaultRole: "EDITOR" | "VIEWER" }) =>
  apiFetch<{ success: boolean; data: SsoConnection }>("/api/sso", { method: "PUT", headers: authHeader(), body: JSON.stringify(input) })
export const verifySsoDomain = () =>
  apiFetch<{ success: boolean; data: SsoConnection }>("/api/sso/verify", { method: "POST", headers: authHeader() })
/** Microsoft: returns the sign-in page that links the company's directory. */
export const linkSsoDirectory = () =>
  apiFetch<{ success: boolean; data: { url: string } }>("/api/sso/link", { method: "POST", headers: authHeader() })
export const setSsoEnforced = (enforced: boolean) =>
  apiFetch<{ success: boolean; data: { settings: SsoConnection; sessionsEnded: number } }>("/api/sso/enforce", { method: "PUT", headers: authHeader(), body: JSON.stringify({ enforced }) })
export const deleteSsoConnection = () =>
  apiFetch<{ success: boolean }>("/api/sso", { method: "DELETE", headers: authHeader() })
/** "Sign in with SSO": the company's sign-in page for this email. */
export const startSsoLogin = (email: string) =>
  apiFetch<{ success: boolean; data: { url: string } }>("/api/auth/sso/start", { method: "POST", body: JSON.stringify({ email }) })

// ─── Agency: clients ───────────────────────────────────────────────────────────

export interface AgencyClientCaps {
  maxCodes: number
  maxScansPerMonth: number
  maxDomains: number
  maxStorageGB: number
}

export interface AgencyClientFeatures {
  abTesting: boolean
  smartRouting: boolean
  bulkGeneration: boolean
}

export interface AgencyClient {
  id: string
  /** Switch to this workspace to work on the client's codes. */
  workspaceId: string
  name: string
  caps: AgencyClientCaps
  features: AgencyClientFeatures
  brandName: string | null
  brandLogoUrl: string | null
  usage: { codes: number; domains: number; scansThisMonth: number }
  /** False when the plan no longer covers this client (its codes are paused). */
  active: boolean
  reportToken: string | null
  createdAt: string
}

export interface AgencyClientList {
  clients: AgencyClient[]
  /** The plan's pool; null when the plan has no clients. */
  pool: { clients: number; codes: number; scansPerMonth: number; domains: number; storageGB: number } | null
}

export const getAgencyClients = () =>
  apiFetch<{ success: boolean; data: AgencyClientList }>("/api/agency/clients", { headers: authHeader() })
export const createAgencyClient = (input: { name: string; features?: Partial<AgencyClientFeatures> } & AgencyClientCaps) =>
  apiFetch<{ success: boolean }>("/api/agency/clients", { method: "POST", headers: authHeader(), body: JSON.stringify(input) })
export const updateAgencyClient = (id: string, input: Partial<AgencyClientCaps> & { name?: string; features?: Partial<AgencyClientFeatures>; brandName?: string | null; brandLogoUrl?: string | null }) =>
  apiFetch<{ success: boolean }>(`/api/agency/clients/${id}`, { method: "PATCH", headers: authHeader(), body: JSON.stringify(input) })
export const deleteAgencyClient = (id: string) =>
  apiFetch<{ success: boolean }>(`/api/agency/clients/${id}`, { method: "DELETE", headers: authHeader() })
/** Switch the share-report link on (a new link each time) or off. */
export const setAgencyClientReport = (id: string, enabled: boolean) =>
  apiFetch<{ success: boolean; data: { reportToken: string | null } }>(`/api/agency/clients/${id}/report`, { method: "PUT", headers: authHeader(), body: JSON.stringify({ enabled }) })

export interface ClientReport {
  agency: { name: string; logoUrl: string | null }
  client: { name: string; logoUrl: string | null }
  days: number
  generatedAt: string
  totals: { scans: number; uniqueScans: number; codes: number; activeCodes: number }
  timeline: Array<{ date: string; scans: number }>
  topCodes: Array<{ name: string; scans: number }>
  countries: Array<{ country: string; scans: number }>
  devices: Array<{ device: string; scans: number }>
}

/** The public share report (no sign-in). */
export const getClientReport = (token: string, days: number) =>
  apiFetch<{ success: boolean; data: ClientReport }>(`/api/public/report/${encodeURIComponent(token)}?days=${days}`)

