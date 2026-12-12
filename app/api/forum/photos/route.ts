import { auth } from "@/auth"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { MAX_INPUT_BYTES, ImageError } from "@/lib/images"
import { BodyTooLargeError, readLimitedForm } from "@/lib/limited-body"
import { enforceRateLimit } from "@/lib/rate-limit"
import { deleteOwnDraft, PostPhotoError, sweepStaleDrafts, uploadPostPhotoDraft } from "@/lib/services/forum-photos"
import { ID_RE } from "@/lib/validation/forum"

const noStore = { "Cache-Control": "no-store" }
const fail = (status: number, message: string) => Response.json({ ok: false, message }, { status, headers: noStore })

/** Aynı site dışından gelen istekleri (CSRF) reddet: Origin varsa Host ile eşleşmeli. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin")
  if (!origin) return true
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"))
  } catch {
    return false
  }
}

/** Forum fotoğrafı taslağı yükler (`file`). İletiye bağlama ileti eylemlerinde (`photoIds`) yapılır. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return fail(403, "İstek reddedildi.")
  const user = toAuthzUser((await auth())?.user)
  if (!user) return fail(401, "Fotoğraf eklemek için giriş yapmalısın.")
  if (!can(user, "photo.upload")) return fail(403, "Fotoğraf ekleyebilmek için e-postanı doğrulamış ve güncel onaylarını vermiş olmalısın.")
  const limit = MAX_INPUT_BYTES + 512 * 1024
  if (Number(req.headers.get("content-length") ?? 0) > limit) return fail(413, "Dosya çok büyük (en çok 15 MB).")
  const rl = await enforceRateLimit("photo:upload", user.id)
  if (!rl.ok) return fail(429, rl.message)

  let form: FormData
  try {
    form = await readLimitedForm(req, limit)
  } catch (err) {
    if (err instanceof BodyTooLargeError) return fail(413, "Dosya çok büyük (en çok 15 MB).")
    return fail(400, "İstek okunamadı.")
  }
  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0) return fail(400, "Bir fotoğraf seç.")
  if (file.size > MAX_INPUT_BYTES) return fail(413, "Dosya çok büyük (en çok 15 MB).")

  try {
    await sweepStaleDrafts().catch((err) => console.error("[api/forum/photos] taslak temizliği", err))
    const photo = await uploadPostPhotoDraft(user.id, Buffer.from(await file.arrayBuffer()))
    return Response.json({ ok: true, photo }, { status: 201, headers: noStore })
  } catch (err) {
    if (err instanceof ImageError) return fail(415, err.message)
    if (err instanceof PostPhotoError) return fail(409, err.message)
    console.error("[api/forum/photos]", err)
    return fail(500, "Fotoğraf yüklenemedi. Lütfen daha sonra tekrar dene.")
  }
}

/** Gönderilmemiş kendi taslağını siler (`?id=`). */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, "İstek reddedildi.")
  const user = toAuthzUser((await auth())?.user)
  if (!user) return fail(401, "Giriş yapmalısın.")
  const id = new URL(req.url).searchParams.get("id") ?? ""
  if (!ID_RE.test(id)) return fail(400, "Geçersiz istek.")
  await deleteOwnDraft(user.id, id)
  return Response.json({ ok: true }, { headers: noStore })
}
