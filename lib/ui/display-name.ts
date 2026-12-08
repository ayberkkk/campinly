import type { CampsiteKind } from "./campsite-types"

/** lib/osm/tags.ts içindeki UNNAMED_CAMPSITE ile aynı (o modül sunucu tarafı; burada istemci güvenli kopya). */
export const UNNAMED_NAME = "İsimsiz kamp alanı"

export const isUnnamed = (name: string) => name.trim().toLocaleLowerCase("tr").startsWith("i̇simsiz kamp") || name.trim().toLocaleLowerCase("tr").startsWith("isimsiz kamp")

/** Bulunma eki: Gevaş'ta, Kaş'ta, Fethiye'de, Seydikemer'de */
export function locative(place: string): string {
  const p = place.trim()
  const lower = p.toLocaleLowerCase("tr")
  const vowels = lower.match(/[aeıioöuü]/g)
  const last = vowels?.[vowels.length - 1] ?? "e"
  const back = "aıou".includes(last)
  const voiceless = /[çfhkpsşt]$/.test(lower)
  return `${p}'${voiceless ? "t" : "d"}${back ? "a" : "e"}`
}

/**
 * Görünen ad. OSM'de adı olmayan kamplar için "Seydikemer'de kamp alanı" gibi yer + tür etiketi üretir;
 * dürüstlük için `unnamed: true` döner ve arayüz bunu küçük bir "adı kayıtlı değil" notuyla işaretler.
 */
export function campTitle(c: { name: string; kind: CampsiteKind; district?: { name: string } | null; province?: { name: string } | null }): {
  title: string
  unnamed: boolean
} {
  if (!isUnnamed(c.name)) return { title: c.name, unnamed: false }
  const place = c.district?.name ?? c.province?.name
  const kind = c.kind === "CARAVAN_SITE" ? "karavan alanı" : "kamp alanı"
  return { title: place ? `${locative(place)} ${kind}` : UNNAMED_NAME, unnamed: true }
}
