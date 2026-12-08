import { MAPPED_FIELDS, type MappedCampsite } from "./tags"

/** Kilitlenebilen ek alanlar (MAPPED_FIELDS dışında). */
export const EXTRA_LOCKABLE = ["location", "provinceId", "districtId", "nearSea", "forested"] as const

export function isLocked(lockedFields: readonly string[], field: string): boolean {
  return lockedFields.includes(field)
}

/**
 * Var olan kayıtla OSM'den eşlenen alanları karşılaştırır; yalnızca DEĞİŞEN ve KİLİTLİ OLMAYAN
 * alanları döndürür (PLAN §3.2). Saf fonksiyon.
 */
export function diffMapped(
  existing: Partial<Record<keyof MappedCampsite, unknown>>,
  mapped: MappedCampsite,
  lockedFields: readonly string[],
): Partial<MappedCampsite> {
  const out: Record<string, unknown> = {}
  for (const f of MAPPED_FIELDS) {
    if (isLocked(lockedFields, f)) continue
    if (existing[f] !== mapped[f]) out[f] = mapped[f]
  }
  return out as Partial<MappedCampsite>
}

/** Anahtar sırasından bağımsız JSON eşitliği (osmTags karşılaştırması). */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null"
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`
  const o = value as Record<string, unknown>
  return `{${Object.keys(o)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${stableStringify(o[k])}`)
    .join(",")}}`
}

/**
 * Benzersiz slug üretir: önce taban, sonra taban-il, son olarak taban-{tür}{osmId}.
 * `taken` kümesine seçileni ekler.
 */
export function allocateSlug(
  base: string,
  taken: Set<string>,
  opts: { provinceSlug?: string | null; osmType: "node" | "way" | "relation"; osmId: bigint | number },
): string {
  const root = base || "kamp-alani"
  const candidates = [root, opts.provinceSlug ? `${root}-${opts.provinceSlug}` : null, `${root}-${opts.osmType[0]}${opts.osmId}`].filter((c): c is string => Boolean(c))
  const pick = candidates.find((c) => !taken.has(c)) ?? `${candidates.at(-1)}-${taken.size}`
  taken.add(pick)
  return pick
}
