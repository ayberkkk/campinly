import { can } from "@/lib/authz"
import { ImageError, MAX_INPUT_BYTES, storeImage } from "@/lib/images"
import { BodyTooLargeError, readLimitedForm } from "@/lib/limited-body"
import { enforceRateLimit } from "@/lib/rate-limit"
import { getLiveActor } from "@/lib/services/admin/actor"
import { publicUrl } from "@/lib/storage/url"

/** Blog görseli: `POST /api/blog/photo` (multipart, `file`), yalnızca admin. Yanıt: `{ ok, key, url, width, height }`. Hat: app/api/account/avatar ile aynı. */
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
  const actor = await getLiveActor()
  if (!actor || !can(actor, "site.content.edit")) return fail(403, "Bu işlem için yetkin yok.")
  const declared = Number(req.headers.get("content-length") ?? NaN)
  if (!Number.isFinite(declared) || declared <= 0) return fail(411, "İstek boyutu belirtilmeli.")
  const limit = MAX_INPUT_BYTES + 512 * 1024
  if (declared > limit) return fail(413, "Dosya çok büyük (en çok 15 MB).")
  const rl = await enforceRateLimit("admin:action", actor.id)
  if (!rl.ok) return fail(429, rl.message)
  let form: FormData
  try {
    form = await readLimitedForm(req, limit)
  } catch (err) {
    return err instanceof BodyTooLargeError ? fail(413, "Dosya çok büyük (en çok 15 MB).") : fail(400, "İstek okunamadı.")
  }
  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0) return fail(400, "Bir fotoğraf seç.")
  try {
    const s = await storeImage(Buffer.from(await file.arrayBuffer()), "blog")
    return Response.json({ ok: true, key: s.storageKey, url: publicUrl(s.storageKey), width: s.width, height: s.height }, { status: 201, headers: noStore })
  } catch (err) {
    if (err instanceof ImageError) return fail(415, err.message)
    console.error("[api/blog/photo]", err)
    return fail(500, "Fotoğraf yüklenemedi. Biraz sonra tekrar dene.")
  }
}
