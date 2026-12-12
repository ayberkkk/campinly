import { revalidateTag } from "next/cache"

import { unstable_update } from "@/auth"
import { can } from "@/lib/authz"
import { getLiveAccountUser } from "@/lib/auth/live-user"
import { BodyTooLargeError, readLimitedForm } from "@/lib/limited-body"
import { enforceRateLimit } from "@/lib/rate-limit"
import { AvatarError, setAvatar } from "@/lib/services/avatar"
import { userTag } from "@/lib/services/profile"
import { AVATAR_MAX_BYTES } from "@/lib/validation/account"

/**
 * Avatar yükleme: `POST /api/account/avatar` (multipart, alan adı `file`). Yanıt: `{ ok: true, url }` (201) ya da
 * `{ ok: false, message }` (400/401/403/413/415/429/500). Kaldırma: `removeAvatarAction` (server action).
 * Örnek hat: app/api/campsites/[slug]/photos/route.ts (Origin denetimi, boyut sınırı, hız sınırı).
 */
const noStore = { "Cache-Control": "no-store" }
const fail = (status: number, message: string) => Response.json({ ok: false, message }, { status, headers: noStore })

function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin")
  if (!origin) return true
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"))
  } catch {
    return false
  }
}

export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "İstek reddedildi.")
  const user = (await getLiveAccountUser())?.user ?? null
  if (!user) return fail(401, "Profil fotoğrafı yüklemek için giriş yapmalısın.")
  if (!can(user, "account.manage")) return fail(403, "Bu işlem için yetkin yok.")

  // Content-Length zorunlu ve sınırlı; gövde akıştan sayılarak okunur (başlık yalan söylese de sınır aşılamaz).
  const lengthHeader = req.headers.get("content-length")
  const declared = lengthHeader === null ? NaN : Number(lengthHeader)
  if (!Number.isFinite(declared) || declared <= 0) return fail(411, "İstek boyutu belirtilmeli.")
  const limit = AVATAR_MAX_BYTES + 512 * 1024
  if (declared > limit) return fail(413, "Dosya çok büyük (en çok 5 MB).")

  const rl = await enforceRateLimit("account:avatar", user.id)
  if (!rl.ok) return fail(429, rl.message)

  let form: FormData
  try {
    form = await readLimitedForm(req, limit)
  } catch (err) {
    if (err instanceof BodyTooLargeError) return fail(413, "Dosya çok büyük (en çok 5 MB).")
    return fail(400, "İstek okunamadı.")
  }
  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0) return fail(400, "Bir fotoğraf seç.")
  if (file.size > AVATAR_MAX_BYTES) return fail(413, "Dosya çok büyük (en çok 5 MB).")

  try {
    const res = await setAvatar(user.id, Buffer.from(await file.arrayBuffer()))
    // Route handler'da updateTag yok: { expire: 0 } = bayat içerik sunulmaz, sonraki istek yeniden üretir.
    revalidateTag(userTag(user.id), { expire: 0 })
    try {
      await unstable_update({}) // jetondaki picture'ı hemen yenile (başlıktaki avatar)
    } catch (err) {
      console.error("[api/account/avatar] oturum tazelenemedi", err instanceof Error ? err.message : err)
    }
    return Response.json({ ok: true, url: res.url }, { status: 201, headers: noStore })
  } catch (err) {
    if (err instanceof AvatarError) return fail(415, err.message)
    console.error("[api/account/avatar]", err)
    return fail(500, "Profil fotoğrafı yüklenemedi. Lütfen daha sonra tekrar dene.")
  }
}
