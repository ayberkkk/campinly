/**
 * callbackUrl yalnızca site içi yol olabilir (open redirect önlemi):
 * "/" ile başlamalı, "//" veya "/\" ile başlamamalı, kontrol karakteri / ters eğik çizgi içermemeli.
 */
export function safeCallbackUrl(raw: unknown, fallback = "/"): string {
  if (typeof raw !== "string") return fallback
  const v = raw.trim()
  if (!v.startsWith("/") || v.startsWith("//") || v.startsWith("/\\")) return fallback
  if (v.length > 2000) return fallback
  for (let i = 0; i < v.length; i++) {
    const c = v.charCodeAt(i)
    if (c < 0x20 || c === 0x7f || c === 0x5c) return fallback
  }
  return v
}
