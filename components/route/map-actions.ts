"use server"

import { checkReadRateLimit } from "@/lib/api-read"
import { provinceAt, provinceAtSchema } from "@/lib/services/province-at"

export type PickedProvince =
  | { ok: true; slug: string; name: string }
  | { ok: false; reason: "outside" | "limit" | "error"; message: string }

const OUTSIDE = { ok: false, reason: "outside", message: "Burası Türkiye sınırları dışında." } as const

/** Koordinatın ili: hem haritada seçim hem "Konumumdan başla". Koordinat saklanmaz, günlüğe yazılmaz. */
export async function provinceAtAction(input: { lat: number; lng: number }): Promise<PickedProvince> {
  const parsed = provinceAtSchema.safeParse(input)
  if (!parsed.success) return OUTSIDE
  try {
    if (await checkReadRateLimit()) return { ok: false, reason: "limit", message: "Çok fazla istek. Biraz sonra tekrar dene." }
    const hit = await provinceAt(parsed.data.lat, parsed.data.lng)
    return hit ? { ok: true, ...hit } : OUTSIDE
  } catch (err) {
    console.error("[rota/il]", err instanceof Error ? err.name : "error")
    return { ok: false, reason: "error", message: "İl şu an bulunamadı. Tekrar dene." }
  }
}
