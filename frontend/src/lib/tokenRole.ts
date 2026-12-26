/**
 * Decode the role claim from the stored JWT (client-side only, no verification).
 * Verification is enforced by the server on every request.
 */
export function getTokenRole(): "USER" | "ADMIN" | "SUPER_ADMIN" | null {
  const token = localStorage.getItem("access_token")
  if (!token) return null
  try {
    const [, payload] = token.split(".")
    const decoded = JSON.parse(atob(payload)) as { role?: string }
    const role = decoded.role
    if (role === "ADMIN" || role === "SUPER_ADMIN" || role === "USER") return role
    return null
  } catch {
    return null
  }
}
