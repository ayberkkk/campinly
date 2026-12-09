import { revalidateTag } from "next/cache"

import { auth } from "@/auth"
import { can } from "@/lib/authz"
import { toAuthzUser } from "@/lib/auth/session-user"
import { prisma } from "@/lib/db"
import { MAX_INPUT_BYTES } from "@/lib/images"
import { enforceRateLimit } from "@/lib/rate-limit"
import { campsiteTag } from "@/lib/services/campsites"
import { userTag } from "@/lib/services/profile"
import { ImageError, PhotoLimitError, uploadUserPhoto } from "@/lib/services/photos"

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

export async function POST(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  if (!sameOrigin(req)) return fail(403, "İstek reddedildi.")
  const session = await auth()
  const user = toAuthzUser(session?.user)
  if (!user) return fail(401, "Fotoğraf eklemek için giriş yapmalısın.")
  if (!can(user, "photo.upload")) return fail(403, "Fotoğraf ekleyebilmek için e-postanı doğrulamış ve güncel onaylarını vermiş olmalısın.")

  const { slug } = await ctx.params
  if (!/^[a-z0-9-]{1,200}$/.test(slug)) return fail(404, "Kamp alanı bulunamadı.")
  const camp = await prisma.campsite.findFirst({ where: { slug, status: "PUBLISHED" }, select: { id: true, slug: true } })
  if (!camp) return fail(404, "Kamp alanı bulunamadı.")

  const declared = Number(req.headers.get("content-length") ?? 0)
  if (declared > MAX_INPUT_BYTES + 512 * 1024) return fail(413, "Dosya çok büyük (en çok 15 MB).")

  const rl = await enforceRateLimit("photo:upload", user.id)
  if (!rl.ok) return fail(429, rl.message)

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return fail(400, "İstek okunamadı.")
  }
  const file = form.get("file")
  if (!(file instanceof File) || file.size === 0) return fail(400, "Bir fotoğraf seç.")
  if (file.size > MAX_INPUT_BYTES) return fail(413, "Dosya çok büyük (en çok 15 MB).")
  const caption = typeof form.get("caption") === "string" ? (form.get("caption") as string) : ""

  try {
    const r = await uploadUserPhoto({ campsiteId: camp.id, userId: user.id, input: Buffer.from(await file.arrayBuffer()), caption })
    if (r.status === "PUBLISHED") {
      revalidateTag(campsiteTag(camp.slug), "max")
      revalidateTag(userTag(user.id), "max") // profil sayacı / rozet
    }
    return Response.json({ ok: true, id: r.id, status: r.status }, { status: 201, headers: noStore })
  } catch (err) {
    if (err instanceof ImageError) return fail(415, err.message)
    if (err instanceof PhotoLimitError) return fail(409, err.message)
    console.error("[api/photos]", err)
    return fail(500, "Fotoğraf yüklenemedi. Lütfen daha sonra tekrar dene.")
  }
}
