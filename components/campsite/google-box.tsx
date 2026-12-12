import { connection } from "next/server"

import { GoogleBoxClient } from "@/components/campsite/google-box-client"
import { SectionHeading } from "@/components/campsite/detail-sections"
import { prisma } from "@/lib/db"
import { isGoogleConfigured } from "@/lib/services/google-places"

/**
 * Google kutusu (aşama g). Bayrak kapalıysa ya da kampın `googlePlaceId` değeri yoksa HİÇ çizilmez.
 * Kullanıcı tıklayana kadar Google'a istek gitmez. Haritada/listede/JSON-LD'de Google verisi yoktur.
 */
export async function GoogleBox({ id }: { id: string }) {
  if (!isGoogleConfigured()) return null
  await connection()
  const row = await prisma.campsite.findFirst({ where: { id, status: "PUBLISHED" }, select: { googlePlaceId: true } })
  if (!row?.googlePlaceId) return null
  return (
    <section aria-labelledby="google-baslik">
      <SectionHeading id="google-baslik">Google&apos;da ne diyorlar?</SectionHeading>
      <GoogleBoxClient campsiteId={id} />
    </section>
  )
}
