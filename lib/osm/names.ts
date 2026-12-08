import { slugify } from "@/lib/slug"

/** Türkçe isim karşılaştırması için anahtar: "Şanlıurfa İli" -> "sanliurfa". */
export function nameKey(input: string): string {
  return slugify(input.replace(/\b(il[ie]?|province|belediyesi|ilçesi|district)\b$/iu, "").trim(), 120)
}

/** Bilinen takma adlar (OSM'de farklı yazılan il adları) -> seed'deki adın nameKey'i. */
export const PROVINCE_ALIASES: Record<string, string> = {
  afyon: "afyonkarahisar",
  "afyon-karahisar": "afyonkarahisar",
  "icel": "mersin",
  "k-maras": "kahramanmaras",
  "maras": "kahramanmaras",
  "kahraman-maras": "kahramanmaras",
  urfa: "sanliurfa",
  antep: "gaziantep",
  "izmit": "kocaeli",
  "adapazari": "sakarya",
  "k-kale": "kirikkale",
}

/** OSM `ISO3166-2` ("TR-07") veya `ref` ("07") etiketinden plaka kodu; yoksa null. */
export function plateFromTags(tags: Record<string, string> | undefined): number | null {
  if (!tags) return null
  const iso = tags["ISO3166-2"]
  const m = iso ? /^TR-(\d{1,2})$/.exec(iso.trim()) : null
  if (m) return Number(m[1])
  const ref = tags["ref"] ?? tags["ref:TR"]
  if (ref && /^\d{1,2}$/.test(ref.trim())) return Number(ref.trim())
  return null
}

/** Eşleşme için aday isimler (öncelik sırasıyla). */
export function candidateNames(tags: Record<string, string> | undefined): string[] {
  if (!tags) return []
  return [tags["name:tr"], tags["name"], tags["official_name"], tags["official_name:tr"], tags["alt_name"]]
    .filter((v): v is string => Boolean(v))
    .flatMap((v) => v.split(";"))
    .map((v) => v.trim())
    .filter(Boolean)
}

export function resolveProvincePlate(
  tags: Record<string, string> | undefined,
  byKey: Map<string, number>,
  validPlates: Set<number>,
): number | null {
  const plate = plateFromTags(tags)
  if (plate !== null && validPlates.has(plate)) return plate
  for (const n of candidateNames(tags)) {
    const k = nameKey(n)
    const hit = byKey.get(k) ?? byKey.get(PROVINCE_ALIASES[k] ?? "")
    if (hit !== undefined) return hit
  }
  return null
}
