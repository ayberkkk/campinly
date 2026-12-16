import Link from "next/link"
import { Suspense } from "react"
import { connection } from "next/server"
import { BadgeCheck, Store } from "lucide-react"

import { auth } from "@/auth"
import { isCampsiteOwner } from "@/lib/services/campsite-claim"

/** Başlık şeridindeki sakin işaret: simge + metin (renkten bağımsız). Sahip kimliği hiçbir yerde gösterilmez. */
export function VerifiedOwnerChip() {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/30 bg-card px-3 text-sm font-semibold text-primary">
      <BadgeCheck className="size-4" aria-hidden="true" />
      Doğrulanmış işletme
    </span>
  )
}

/** Yalnızca bu kampın doğrulanmış işletmecisine görünür (kişiye özel; önbelleğe alınan sayfada Suspense ile akar). */
async function OwnerLink({ slug }: { slug: string }) {
  await connection()
  const userId = (await auth())?.user?.id
  if (!userId) return null
  if (!(await isCampsiteOwner(slug, userId))) return null
  return (
    <Link href={`/kamp/${slug}/bilgi`} className="prose-link inline-flex min-h-11 items-center gap-1.5 font-semibold">
      <Store aria-hidden="true" className="size-4" />
      Bu kamp senin — bilgiyi güncelle
    </Link>
  )
}

/**
 * "Bilgiyi tamamla" kutusunun altında ince satır. Sahipsiz kampta sahiplenme daveti (oturum gerekmez, giriş yönlendirmesi hedef sayfada);
 * sahipli kampta yalnızca "doğrulanmış" notu, sahibine ek olarak güncelleme bağlantısı.
 */
export function OwnerLine({ slug, verifiedOwner }: { slug: string; verifiedOwner: boolean }) {
  if (!verifiedOwner) {
    return (
      <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
        <span>Buranın işletmecisi misin?</span>
        <Link href={`/kamp/${slug}/isletme`} className="prose-link inline-flex min-h-11 items-center font-semibold">
          Sahiplen
        </Link>
      </p>
    )
  }
  return (
    <div className="mt-2 flex min-h-11 flex-wrap items-center gap-x-4 text-sm text-muted-foreground">
      <p className="inline-flex items-center gap-1.5">
        <BadgeCheck className="size-4 text-primary" aria-hidden="true" />
        Bu alanın işletmecisi doğrulandı.
      </p>
      <Suspense fallback={null}>
        <OwnerLink slug={slug} />
      </Suspense>
    </div>
  )
}
