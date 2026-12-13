import type { CampsiteKind } from "./campsite-types"

/** lib/osm/tags.ts içindeki UNNAMED_CAMPSITE ile aynı (o modül sunucu tarafı; burada istemci güvenli kopya). */
export const UNNAMED_NAME = "İsimsiz kamp alanı"

const isPlaceholderName = (name: string) => {
  const n = name.trim().toLocaleLowerCase("tr")
  return n.startsWith("i̇simsiz kamp") || n.startsWith("isimsiz kamp")
}

/**
 * OSM `name` alanına sıkça not/sayı/dil karışımı girilir ("1", "2 tents", "Место под палатку"...).
 * Bunlar gerçek tesis adı değil; yalnızca bariz çöpü yakalarız (Latin harfli Türkçe/İngilizce adlara dokunmaz).
 * DİKKAT: lib/services/campsites.ts içindeki JUNK_NAME_SQL_RE bu kuralın SQL aynasıdır; birini değiştirirsen ötekini de güncelle.
 */
const JUNK_NAME_PATTERNS: RegExp[] = [
  /^[^\p{L}]*$/u, // yalnızca rakam/noktalama ("1", "1500")
  /(^|[^a-z])(\d+(\s*[-–]\s*\d+)?|one|two|three|four|five|few)\s*(tents?|çadır)($|[^a-z])/i, // "2 tents", "3tents", "for 1-2 tents"
  /not very good|^not sure/i,
  /^(wild camp(ing)?( spot)?|camp(ing)? spot|camp|camping|kamp)$/i, // tek başına genel sözcük
]

const countMatches = (s: string, re: RegExp) => s.match(re)?.length ?? 0

/**
 * Latin dışı yazı (Kiril, Yunan, Arap, CJK...) kuralı: Latin dışı harfler HARFLERİN ÇOĞUNLUĞUNU oluşturuyorsa çöp.
 * Tek bir yabancı sözcük ("Garden Camping - Kamp Alani 500 лир") gerçek tesisi çöp yapmasın diye "çoğunluk" seçildi
 * ("≥3 harfli Latin sözcük yok" kuralı "Camp Место под палатку" gibi karışık notları kaçırırdı). Eşitlikte çöp sayılmaz.
 * SQL aynası: junkFlag (lib/services/campsites.ts).
 */
const isMostlyNonLatin = (n: string) =>
  countMatches(n, /(?![\p{Script=Latin}])\p{L}/gu) > countMatches(n, /\p{Script=Latin}/gu)

/** Anlamlı bir tesis adı olmayan (sayı, çadır notu, ağırlıklı Latin dışı yazı) OSM adı mı? */
export const isLowQualityName = (name: string) => {
  const n = name.trim()
  return JUNK_NAME_PATTERNS.some((re) => re.test(n)) || isMostlyNonLatin(n)
}

export const isUnnamed = (name: string) => isPlaceholderName(name) || isLowQualityName(name)

/** İyelik ekiyle biten birleşik yer adları araya n alır: Konyaaltı'nda, Kuşadası'nda, Kocaeli'nde. */
const POSSESSIVE_PLACE = /(altı|oğlu|ereğlisi|adası|burnu|başı|özü|dağı|hanı|önü|yeri|yüzü|madeni|şehri)$|^(kocaeli|kırklareli|çayeli|yıldızeli|suşehri)$/

/** Bulunma eki: Gevaş'ta, Kaş'ta, Fethiye'de, Seydikemer'de */
export function locative(place: string): string {
  const p = place.trim()
  const lower = p.toLocaleLowerCase("tr")
  if (POSSESSIVE_PLACE.test(lower)) return `${p}'n${/[aıou]$/.test(lower) ? "da" : "de"}`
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
