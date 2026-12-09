/** Hassas işlemler (şifresiz hesabı silme) için "yakın zamanda giriş yapmış" denetimi. Saf: edge/istemcide de güvenli. */
export const RECENT_AUTH_MS = 10 * 60 * 1000

export function isRecentAuth(authAt: number | null | undefined, now = Date.now()): boolean {
  if (!authAt || !Number.isFinite(authAt)) return false
  return now - authAt <= RECENT_AUTH_MS && authAt <= now + 60_000
}
