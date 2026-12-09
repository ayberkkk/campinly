import Link from "next/link"
import { connection } from "next/server"

import { auth } from "@/auth"
import { CampStatusButtons } from "@/components/campsite/camp-status-buttons"
import { toAuthzUser } from "@/lib/auth/session-user"
import { getCampStatus } from "@/lib/services/camp-status"

/** Kullanıcıya özel; önbelleğe alınan sayfanın içinde Suspense ile akar. */
export async function CampStatus({ id, slug }: { id: string; slug: string }) {
  await connection()
  const user = toAuthzUser((await auth())?.user)
  if (!user) {
    return (
      <p className="text-sm text-muted-foreground">
        Buraya gittin mi? <Link href={`/giris?callbackUrl=${encodeURIComponent(`/kamp/${slug}`)}`} className="font-medium text-primary underline underline-offset-4">Giriş yap</Link>, işaretle ve favorilerine ekle.
      </p>
    )
  }
  const s = await getCampStatus(user.id, id)
  return <CampStatusButtons slug={slug} favorite={s.favorite} stayed={s.stayed} />
}
