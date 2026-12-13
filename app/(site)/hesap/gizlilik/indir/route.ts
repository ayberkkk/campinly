import { getLiveAccountUser } from "@/lib/auth/live-user"
import { can } from "@/lib/authz"
import { enforceRateLimit } from "@/lib/rate-limit"
import { exportFilename, exportUserData } from "@/lib/services/account"

/**
 * Arayüzde bağlantısı yok (kullanıcı kararı, 2026-12-13); kopya isteyen üyeye destek bu adresi gönderir.
 * KVKK veri indirme: oturum sahibinin kendi verisi, anında JSON (`Content-Disposition: attachment`).
 * Oturum zorunlu (kimlik YALNIZCA oturumdan; sorgu parametresi yok), `no-store`, hız sınırı account:export (5/saat).
 */
const baseHeaders = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
const fail = (status: number, message: string, extra: Record<string, string> = {}) =>
  Response.json({ ok: false, message }, { status, headers: { ...baseHeaders, ...extra } })

export async function GET(req: Request) {
  // Başka sitenin tetiklediği (çapraz site) isteği reddet; adres çubuğu/bağlantı (none, same-origin) ve eski tarayıcılar (başlık yok) geçer.
  if (req.headers.get("sec-fetch-site") === "cross-site") return fail(403, "İstek reddedildi.")
  const user = (await getLiveAccountUser())?.user ?? null
  if (!user) return fail(401, "Verilerini indirmek için giriş yapmalısın.")
  if (!can(user, "account.manage")) return fail(403, "Bu işlem için yetkin yok.")

  const rl = await enforceRateLimit("account:export", user.id)
  if (!rl.ok) return fail(429, rl.message, { "Retry-After": String(rl.retryAfterSec) })

  try {
    const data = await exportUserData(user.id)
    if (!data) return fail(404, "Hesap bulunamadı.")
    return new Response(JSON.stringify(data, null, 2), {
      status: 200,
      headers: {
        ...baseHeaders,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${exportFilename()}"`,
      },
    })
  } catch (err) {
    console.error("[hesap/gizlilik/indir]", err)
    return fail(500, "Veriler hazırlanamadı. Lütfen daha sonra tekrar dene.")
  }
}
