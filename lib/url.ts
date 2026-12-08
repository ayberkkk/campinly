/**
 * Güvenli dış bağlantı denetimi (istemciden de import edilebilir; Node/DOM bağımsız).
 * Yalnızca http/https; kullanıcı adı/parola (userinfo) içeren, boşluklu veya ana makinesiz adresler reddedilir.
 * Döndürülen değer `URL#toString()` çıktısıdır (normalleşmiş); geçersizse null.
 */
export function safeHttpUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") return null
  const v = raw.trim()
  if (!v || v.length > 2000 || /[\s\u0000-\u001f]/.test(v)) return null
  let u: URL
  try {
    u = new URL(v)
  } catch {
    return null
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null
  if (u.username || u.password) return null
  if (!u.hostname || !u.hostname.includes(".")) return null
  return u.toString()
}
